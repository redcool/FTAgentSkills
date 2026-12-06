#!/usr/bin/env node
/**
 * archive-daily-memory.mjs — 零 Token 消耗的四层树状长期记忆增量归档脚本（Node 18+ 零依赖）。
 *
 * 目录树结构（工作室-人机同步信息-年 / 月 / 周 / Agent）：
 *   SimpleFileBrain/MemoryArchive/
 *   └── YYYY/                          # 年（根部可放手动年度摘要 YEAR-SUMMARY.md）
 *       └── MM/                        # 月（01~12，按需创建）
 *           └── W1~W5/                 # 周（ceil(日/7)，根部放周摘要 WEEK-SUMMARY.md 与周清单 MANIFEST.md）
 *               ├── PM/                # Agent 专属目录（仅当日发生变更才落盘）
 *               │   ├── YYYY-MM-DD.md
 *               │   └── YYYY-MM-DD-夜班决策.md
 *               ├── FTEngineMaster/
 *               ├── ...
 *               └── _Shared/           # 全局共享文档（board.md、工具手册等）
 *
 * 核心特性：
 * 1. 按时间正序扫描全部历史四层归档建立 SHA-256 指纹表，仅拷贝当日真实变更的文件（无变更跳过不建空目录）。
 * 2. 严格只增不删，绝不物理删除任何历史归档文件。
 *
 * 用法：
 *   node archive-daily-memory.mjs --target <studio-dir> [--date YYYY-MM-DD] [--source-dir <snapshot-dir>] [--full] [--dry-run]
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const KNOWN_ROLE_MAP = [
  { match: '废土中的正义RPG', folder: 'FeiTuGamePrj_rpg', isPrimary: true },
  { match: '废土中的正义', folder: 'FeiTuGameWorld', isPrimary: true },
  { match: '废土小队', folder: 'FeiTuTeamPrj', isPrimary: true },
  { match: '废土狂飙', folder: 'FeiTuCart', isPrimary: true },
  { match: '废土要塞', folder: 'FeiTuFortress', isPrimary: true },
  { match: 'FT引擎开发大师', folder: 'FTEngineMaster', isPrimary: true },
  { match: '宽基组件化引擎', folder: 'FTEngineMaster', isPrimary: false, slug: '宽基组件化引擎' },
  { match: '资产管家', folder: 'AssetDev', isPrimary: true },
  { match: '工具开发', folder: 'ToolsDev', isPrimary: true },
  { match: '世界观主笔', folder: 'WorldWriter', isPrimary: true },
  { match: '游戏策划高手', folder: 'GameDesigner', isPrimary: true },
  { match: '美术', folder: 'ArtDirector', isPrimary: true },
  { match: '艺术', folder: 'ArtDirector', isPrimary: true },
  { match: 'QA', folder: 'QA', isPrimary: true },
  { match: '项目经理', folder: 'PM', isPrimary: true },
];

function formatLocalDate(dateObject) {
  const year = dateObject.getFullYear();
  const month = String(dateObject.getMonth() + 1).padStart(2, '0');
  const day = String(dateObject.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateParts(dateString) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) {
    throw new Error(`日期格式必须为 YYYY-MM-DD，收到：${dateString}`);
  }
  const year = match[1];
  const month = match[2];
  const dayNum = Number(match[3]);
  const weekNum = Math.ceil(dayNum / 7);
  return { year, month, day: match[3], weekFolder: `W${weekNum}` };
}

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    sourceDirectory: '',
    dateString: formatLocalDate(new Date()),
    fullSnapshot: false,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--target' && argv[index + 1]) {
      parsed.targetDirectory = path.resolve(argv[index + 1]);
      index += 1;
    } else if (token === '--source-dir' && argv[index + 1]) {
      parsed.sourceDirectory = path.resolve(argv[index + 1]);
      index += 1;
    } else if (token === '--date' && argv[index + 1]) {
      parsed.dateString = argv[index + 1].trim();
      index += 1;
    } else if (token === '--full') {
      parsed.fullSnapshot = true;
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    }
  }

  if (!parsed.targetDirectory) {
    throw new Error('用法：node archive-daily-memory.mjs --target <工作室根目录> [--date YYYY-MM-DD] [--source-dir <快照目录>] [--full] [--dry-run]');
  }
  parseDateParts(parsed.dateString);
  return parsed;
}

function computeSha256(bufferOrString) {
  return createHash('sha256').update(bufferOrString).digest('hex');
}

function sanitizeSegment(raw) {
  return String(raw || 'Misc')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim() || 'Misc';
}

function classifySourceFile(fileName, dateString) {
  if (fileName === '_board.md' || fileName === 'board.md') {
    return {
      agentFolder: '_Shared',
      logicalKey: 'board',
      archiveFileName: `${dateString}-board.md`,
    };
  }
  if (/^夜班-\d{4}-\d{2}-\d{2}\.md$/.test(fileName)) {
    return {
      agentFolder: 'PM',
      logicalKey: 'night-log',
      archiveFileName: `${dateString}-夜班决策.md`,
    };
  }

  const syncMatch = /^Agent同步状态-(.+)\.md$/.exec(fileName);
  if (syncMatch) {
    const rawRole = syncMatch[1].trim();
    for (const entry of KNOWN_ROLE_MAP) {
      if (rawRole === entry.match || rawRole.includes(entry.match)) {
        if (entry.isPrimary) {
          return {
            agentFolder: entry.folder,
            logicalKey: 'sync',
            archiveFileName: `${dateString}.md`,
          };
        }
        const slug = sanitizeSegment(entry.slug || rawRole);
        return {
          agentFolder: entry.folder,
          logicalKey: `sync-${slug}`,
          archiveFileName: `${dateString}-${slug}.md`,
        };
      }
    }
    const customFolder = sanitizeSegment(rawRole);
    return {
      agentFolder: customFolder,
      logicalKey: 'sync',
      archiveFileName: `${dateString}.md`,
    };
  }

  const baseName = sanitizeSegment(fileName.replace(/\.md$/i, ''));
  return {
    agentFolder: '_Shared',
    logicalKey: `doc-${baseName}`,
    archiveFileName: `${dateString}-${baseName}.md`,
  };
}

function extractArchiveFileInfo(agentFolder, fileName) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:-(.+))?\.md$/.exec(fileName);
  if (!match) return null;
  const fileDate = match[1];
  const suffix = match[2] || '';
  let logicalKey = 'sync';
  if (agentFolder === '_Shared' && suffix === 'board') {
    logicalKey = 'board';
  } else if (agentFolder === 'PM' && suffix === '夜班决策') {
    logicalKey = 'night-log';
  } else if (suffix) {
    logicalKey = agentFolder === '_Shared' ? `doc-${suffix}` : `sync-${suffix}`;
  }
  return { fileDate, logicalKey };
}

async function loadLatestPreviousHashes(archiveRootDirectory, currentDateString) {
  const previousHashes = new Map();
  let latestArchiveDate = null;
  if (!existsSync(archiveRootDirectory)) {
    return { latestArchiveDate, previousHashes };
  }

  const datedRecords = [];
  const yearEntries = await readdir(archiveRootDirectory, { withFileTypes: true });
  for (const yearEntry of yearEntries) {
    if (!yearEntry.isDirectory() || !/^\d{4}$/.test(yearEntry.name)) continue;
    const yearPath = path.join(archiveRootDirectory, yearEntry.name);
    const monthEntries = await readdir(yearPath, { withFileTypes: true });
    for (const monthEntry of monthEntries) {
      if (!monthEntry.isDirectory() || !/^\d{2}$/.test(monthEntry.name)) continue;
      const monthPath = path.join(yearPath, monthEntry.name);
      const weekEntries = await readdir(monthPath, { withFileTypes: true });
      for (const weekEntry of weekEntries) {
        if (!weekEntry.isDirectory() || !/^W[1-5]$/.test(weekEntry.name)) continue;
        const weekPath = path.join(monthPath, weekEntry.name);
        const agentEntries = await readdir(weekPath, { withFileTypes: true });
        for (const agentEntry of agentEntries) {
          if (!agentEntry.isDirectory()) continue;
          const agentPath = path.join(weekPath, agentEntry.name);
          const files = await readdir(agentPath, { withFileTypes: true });
          for (const file of files) {
            if (!file.isFile() || !file.name.endsWith('.md')) continue;
            const info = extractArchiveFileInfo(agentEntry.name, file.name);
            if (!info || info.fileDate >= currentDateString) continue;
            datedRecords.push({
              fileDate: info.fileDate,
              fingerprintKey: `${agentEntry.name}/${info.logicalKey}`,
              filePath: path.join(agentPath, file.name),
            });
          }
        }
      }
    }
  }

  datedRecords.sort((a, b) => a.fileDate.localeCompare(b.fileDate) || a.fingerprintKey.localeCompare(b.fingerprintKey));
  for (const rec of datedRecords) {
    const buf = await readFile(rec.filePath);
    previousHashes.set(rec.fingerprintKey, computeSha256(buf));
    if (!latestArchiveDate || rec.fileDate > latestArchiveDate) {
      latestArchiveDate = rec.fileDate;
    }
  }

  return { latestArchiveDate, previousHashes };
}

async function collectCandidateFiles(brainDirectory, dateString, explicitSourceDir) {
  const candidates = [];

  if (explicitSourceDir) {
    if (!existsSync(explicitSourceDir)) {
      throw new Error(`未找到指定来源快照目录：${explicitSourceDir}`);
    }
    const entries = await readdir(explicitSourceDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name === 'MANIFEST.md') continue;
      const cls = classifySourceFile(entry.name, dateString);
      candidates.push({
        ...cls,
        fingerprintKey: `${cls.agentFolder}/${cls.logicalKey}`,
        sourceRelativePath: `snapshot/${entry.name}`,
        sourceAbsolutePath: path.join(explicitSourceDir, entry.name),
      });
    }
    return candidates.sort((a, b) => a.fingerprintKey.localeCompare(b.fingerprintKey));
  }

  const syncDirectory = path.join(brainDirectory, 'Human_AI_Sync_Info');
  if (existsSync(syncDirectory)) {
    const entries = await readdir(syncDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        const cls = classifySourceFile(entry.name, dateString);
        candidates.push({
          ...cls,
          fingerprintKey: `${cls.agentFolder}/${cls.logicalKey}`,
          sourceRelativePath: `Human_AI_Sync_Info/${entry.name}`,
          sourceAbsolutePath: path.join(syncDirectory, entry.name),
        });
      }
    }
  }

  const boardPath = path.join(brainDirectory, 'Agent_Inbox', 'board.md');
  if (existsSync(boardPath)) {
    const cls = classifySourceFile('_board.md', dateString);
    candidates.push({
      ...cls,
      fingerprintKey: `${cls.agentFolder}/${cls.logicalKey}`,
      sourceRelativePath: 'Agent_Inbox/board.md',
      sourceAbsolutePath: boardPath,
    });
  }

  const nightLogName = `夜班-${dateString}.md`;
  const nightLogPath = path.join(brainDirectory, 'ProjectManager', nightLogName);
  if (existsSync(nightLogPath)) {
    const cls = classifySourceFile(nightLogName, dateString);
    candidates.push({
      ...cls,
      fingerprintKey: `${cls.agentFolder}/${cls.logicalKey}`,
      sourceRelativePath: `ProjectManager/${nightLogName}`,
      sourceAbsolutePath: nightLogPath,
    });
  }

  return candidates.sort((a, b) => a.fingerprintKey.localeCompare(b.fingerprintKey));
}

async function updateWeekManifest(weekDirectory, year, month, weekFolder, dateString, changedFiles, unchangedCount, latestArchiveDate, fullSnapshot) {
  const manifestPath = path.join(weekDirectory, 'MANIFEST.md');
  const sectionMarkerStart = `<!-- DAY:${dateString}:START -->`;
  const sectionMarkerEnd = `<!-- DAY:${dateString}:END -->`;

  const rows = changedFiles
    .map(
      (file) =>
        `| \`${file.agentFolder}/${file.archiveFileName}\` | \`${file.sourceRelativePath}\` | ${file.bytes} B | \`${file.sha256.slice(0, 12)}\` |`
    )
    .join('\n');

  const dayBlock = `${sectionMarkerStart}
## ${dateString}（${fullSnapshot ? '全量快照' : '增量去重快照'}）

> 对照基线：${latestArchiveDate || '首次归档（全量基线）'} · 当日变更归档：**${changedFiles.length}** 份 · 未变更跳过：**${unchangedCount}** 份

| 归档路径（相对 \`${year}/${month}/${weekFolder}/\`） | 来源路径（相对 \`SimpleFileBrain/\`） | 字节数 | SHA-256（前 12 位） |
| --- | --- | ---: | --- |
${rows}
${sectionMarkerEnd}`;

  let content = '';
  if (existsSync(manifestPath)) {
    content = await readFile(manifestPath, 'utf8');
    const regex = new RegExp(`${sectionMarkerStart}[\\s\\S]*?${sectionMarkerEnd}`);
    if (regex.test(content)) {
      content = content.replace(regex, dayBlock);
    } else {
      content = `${content.trimEnd()}\n\n${dayBlock}\n`;
    }
  } else {
    content = `# 长期记忆周归档索引（${year}-${month} · ${weekFolder}）

> 目录规范：\`SimpleFileBrain/MemoryArchive/${year}/${month}/${weekFolder}/<AgentId>/YYYY-MM-DD.md\`  
> 本周语义摘要：\`WEEK-SUMMARY.md\`（每周由 \`PM\` 对本周各 Agent 日级精细记忆提炼生成）

${dayBlock}
`;
  }

  await writeFile(manifestPath, content, 'utf8');
}

async function runDailyArchive() {
  const config = parseArguments(process.argv.slice(2));
  const brainDirectory = path.join(config.targetDirectory, 'SimpleFileBrain');
  if (!existsSync(brainDirectory)) {
    throw new Error(`未找到群体记忆目录：${brainDirectory}`);
  }

  const { year, month, weekFolder } = parseDateParts(config.dateString);
  const archiveRootDirectory = path.join(brainDirectory, 'MemoryArchive');
  const weekDirectory = path.join(archiveRootDirectory, year, month, weekFolder);

  const { latestArchiveDate, previousHashes } = await loadLatestPreviousHashes(
    archiveRootDirectory,
    config.dateString
  );
  const candidates = await collectCandidateFiles(
    brainDirectory,
    config.dateString,
    config.sourceDirectory
  );

  const changedFiles = [];
  const unchangedFiles = [];

  for (const candidate of candidates) {
    const contentBuffer = await readFile(candidate.sourceAbsolutePath);
    const sha256 = computeSha256(contentBuffer);
    const previousHash = previousHashes.get(candidate.fingerprintKey);
    const isChanged = config.fullSnapshot || !previousHash || previousHash !== sha256;

    if (isChanged) {
      changedFiles.push({ ...candidate, contentBuffer, sha256, bytes: contentBuffer.length });
    } else {
      unchangedFiles.push(candidate.fingerprintKey);
    }
  }

  if (changedFiles.length === 0) {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'skipped-no-changes',
          date: config.dateString,
          weekDirectory,
          comparedAgainst: latestArchiveDate,
          unchangedCount: unchangedFiles.length,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  if (!config.dryRun) {
    await mkdir(weekDirectory, { recursive: true });
    for (const file of changedFiles) {
      const agentDirectory = path.join(weekDirectory, file.agentFolder);
      await mkdir(agentDirectory, { recursive: true });
      await writeFile(path.join(agentDirectory, file.archiveFileName), file.contentBuffer);
    }
    await updateWeekManifest(
      weekDirectory,
      year,
      month,
      weekFolder,
      config.dateString,
      changedFiles,
      unchangedFiles.length,
      latestArchiveDate,
      config.fullSnapshot
    );
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        status: config.dryRun ? 'planned-archive' : 'archived',
        date: config.dateString,
        weekDirectory,
        comparedAgainst: latestArchiveDate,
        archivedCount: changedFiles.length,
        unchangedSkippedCount: unchangedFiles.length,
        archivedFiles: changedFiles.map((file) => `${file.agentFolder}/${file.archiveFileName}`),
      },
      null,
      2
    )}\n`
  );
}

runDailyArchive().catch((error) => {
  process.stderr.write(`日级记忆归档失败：${error.message}\n`);
  process.exitCode = 1;
});
