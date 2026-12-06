#!/usr/bin/env node
/**
 * archive-daily-memory.mjs — 零 Token 消耗、严格幂等的长期记忆树状归档脚本（Node 18+ 零依赖）。
 *
 * 严格对齐 SimpleFileBrain/Readme.txt 群体记忆目录树：
 *   SimpleFileBrain/MemoryArchive/
 *   └── YYYY/                          # 年（如 2026）
 *       └── MM/                        # 月（01~12，按需创建）
 *           └── W1~W5/                 # 周（4-5 个周目录，ceil(日/7)）
 *               ├── MANIFEST.md        # 本周归档索引（脚本自动维护）
 *               ├── agents/            # 精细记忆：逐个 Agent 目录（每人每周最多 7 个日 md）
 *               │   ├── PM/
 *               │   │   ├── PM_YYYY-MM-DD.md
 *               │   │   └── PM_夜班决策_YYYY-MM-DD.md
 *               │   ├── ArtDirector/
 *               │   │   └── ArtDirector_YYYY-MM-DD.md
 *               │   ├── AssetDev/
 *               │   └── _Shared/       # 全局共享文档（_Shared_board_YYYY-MM-DD.md 等）
 *               └── weekly_summary/    # 周记忆摘要目录（如 <AgentId>_YYYY-MM_W1.md + _StudioSummary_YYYY-MM_W1.md）
 *
 * 两大核心去重保障（支持任意重复执行，0 副作用）：
 * 1. 目标路径已存在即跳过（默认绝不覆写已归档文件，确保历史只增不改；仅 --overwrite 显式放行）。
 * 2. 跨日内容去重（SHA-256）：与该 Agent 最近一次历史归档指纹完全一致时跳过，避免无改动天重复堆文件（--full 可强制落盘）。
 * 3. 严禁物理删除任何文件或目录。
 *
 * 用法：
 *   node archive-daily-memory.mjs --target <studio-dir> [--date YYYY-MM-DD | --yesterday]
 *                                 [--source-dir <snapshot-dir>] [--full] [--overwrite] [--dry-run]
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
  { match: '美术与TA高手', folder: 'ArtDirector', isPrimary: true },
  { match: '美术', folder: 'ArtDirector', isPrimary: true },
  { match: '艺术', folder: 'ArtDirector', isPrimary: true },
  { match: '工具开发', folder: 'ToolsDev', isPrimary: true },
  { match: '世界观主笔', folder: 'WorldWriter', isPrimary: true },
  { match: '游戏策划高手', folder: 'GameDesigner', isPrimary: true },
  { match: 'QA', folder: 'QA', isPrimary: true },
  { match: '执行PM', folder: 'PM_Ops', isPrimary: true },
  { match: 'PM_Ops', folder: 'PM_Ops', isPrimary: true },
  { match: '项目经理', folder: 'PM', isPrimary: true },
];

function formatLocalDate(dateObject) {
  const year = dateObject.getFullYear();
  const month = String(dateObject.getMonth() + 1).padStart(2, '0');
  const day = String(dateObject.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateString(nowDate = new Date()) {
  const d = new Date(nowDate.getTime());
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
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
    useYesterday: false,
    fullSnapshot: false,
    overwriteExisting: false,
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
    } else if (token === '--yesterday') {
      parsed.useYesterday = true;
    } else if (token === '--full') {
      parsed.fullSnapshot = true;
    } else if (token === '--overwrite') {
      parsed.overwriteExisting = true;
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    }
  }

  if (parsed.useYesterday) {
    parsed.dateString = getYesterdayDateString();
  }

  if (!parsed.targetDirectory) {
    throw new Error(
      '用法：node archive-daily-memory.mjs --target <工作室根目录> [--date YYYY-MM-DD | --yesterday] [--source-dir <快照目录>] [--full] [--overwrite] [--dry-run]'
    );
  }
  parseDateParts(parsed.dateString);
  return parsed;
}

function computeSha256(bufferOrString) {
  return createHash('sha256').update(bufferOrString).digest('hex');
}

function sanitizeSegment(raw) {
  return (
    String(raw || 'Misc')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .trim() || 'Misc'
  );
}

function classifySourceFile(fileName, dateString) {
  if (fileName === '_board.md' || fileName === 'board.md') {
    return {
      agentFolder: '_Shared',
      logicalKey: 'board',
      archiveFileName: `_Shared_board_${dateString}.md`,
    };
  }
  if (/^夜班-\d{4}-\d{2}-\d{2}\.md$/.test(fileName)) {
    return {
      agentFolder: 'PM',
      logicalKey: 'night-log',
      archiveFileName: `PM_夜班决策_${dateString}.md`,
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
            archiveFileName: `${entry.folder}_${dateString}.md`,
          };
        }
        const slug = sanitizeSegment(entry.slug || rawRole);
        return {
          agentFolder: entry.folder,
          logicalKey: `sync-${slug}`,
          archiveFileName: `${entry.folder}_${slug}_${dateString}.md`,
        };
      }
    }
    const customFolder = sanitizeSegment(rawRole);
    return {
      agentFolder: customFolder,
      logicalKey: 'sync',
      archiveFileName: `${customFolder}_${dateString}.md`,
    };
  }

  const baseName = sanitizeSegment(fileName.replace(/\.md$/i, ''));
  return {
    agentFolder: '_Shared',
    logicalKey: `doc-${baseName}`,
    archiveFileName: `_Shared_${baseName}_${dateString}.md`,
  };
}

function extractArchiveFileInfo(agentFolder, fileName) {
  // 新标准格式：<AgentId>_YYYY-MM-DD.md 或 <AgentId>_<slug>_YYYY-MM-DD.md
  const prefixedPrefix = `${agentFolder}_`;
  if (fileName.startsWith(prefixedPrefix) && fileName.endsWith('.md')) {
    const rest = fileName.slice(prefixedPrefix.length, -3);
    const tailDate = /^(?:(.+)_)?(\d{4}-\d{2}-\d{2})$/.exec(rest);
    if (tailDate) {
      const slug = tailDate[1] || '';
      const fileDate = tailDate[2];
      let logicalKey = 'sync';
      if (agentFolder === '_Shared' && slug === 'board') {
        logicalKey = 'board';
      } else if (agentFolder === 'PM' && slug === '夜班决策') {
        logicalKey = 'night-log';
      } else if (slug) {
        logicalKey = agentFolder === '_Shared' ? `doc-${slug}` : `sync-${slug}`;
      }
      return { fileDate, logicalKey };
    }
  }

  // 向下兼容旧版格式：YYYY-MM-DD.md 或 YYYY-MM-DD-<slug>.md
  const legacyMatch = /^(\d{4}-\d{2}-\d{2})(?:-(.+))?\.md$/.exec(fileName);
  if (!legacyMatch) return null;
  const fileDate = legacyMatch[1];
  const suffix = legacyMatch[2] || '';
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

async function scanAgentContainer(containerPath, currentDateString, datedRecords) {
  if (!existsSync(containerPath)) return;
  const agentEntries = await readdir(containerPath, { withFileTypes: true });
  for (const agentEntry of agentEntries) {
    if (!agentEntry.isDirectory()) continue;
    if (agentEntry.name === 'weekly_summary' || agentEntry.name === 'agents') continue;
    const agentPath = path.join(containerPath, agentEntry.name);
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
        // 优先扫描新标准结构 Wk/agents/<AgentId>/，同时向下兼容旧版 Wk/<AgentId>/
        const agentsDir = path.join(weekPath, 'agents');
        if (existsSync(agentsDir)) {
          await scanAgentContainer(agentsDir, currentDateString, datedRecords);
        } else {
          await scanAgentContainer(weekPath, currentDateString, datedRecords);
        }
      }
    }
  }

  datedRecords.sort(
    (a, b) => a.fileDate.localeCompare(b.fileDate) || a.fingerprintKey.localeCompare(b.fingerprintKey)
  );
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

async function ensureWeeklySummaryDirectory(weekDirectory, year, month, weekFolder) {
  const summaryDir = path.join(weekDirectory, 'weekly_summary');
  await mkdir(summaryDir, { recursive: true });
  const readmePath = path.join(summaryDir, 'Readme.md');
  if (!existsSync(readmePath)) {
    const text = `# 周记忆摘要目录（${year}-${month} · ${weekFolder}）

> 严格对齐 \`SimpleFileBrain/Readme.txt\`：存放本周**逐个 Agent 的周记忆摘要**（命名 \`<AgentId>_${year}-${month}_${weekFolder}.md\`，支持全局按角色名或周次直搜）与全工作室总摘要 \`_StudioSummary_${year}-${month}_${weekFolder}.md\`（总文件数 ≥ 活跃 Agent 数）。  
> 规则：每个 Agent 周摘要精简控制在 15~25 行（本周交付 / 版本号 / 踩坑与决策 / 下周待办）；本周零变更的 Agent 记入总表即可，不硬编废话。
`;
    await writeFile(readmePath, text, 'utf8');
  }
}

async function updateWeekManifest(
  weekDirectory,
  year,
  month,
  weekFolder,
  dateString,
  writtenFiles,
  skippedExistingCount,
  skippedUnchangedCount,
  latestArchiveDate,
  fullSnapshot
) {
  const manifestPath = path.join(weekDirectory, 'MANIFEST.md');
  const sectionMarkerStart = `<!-- DAY:${dateString}:START -->`;
  const sectionMarkerEnd = `<!-- DAY:${dateString}:END -->`;

  // 合并当日已在磁盘上的全部归档条目，确保重复补跑新增角色时清单不丢失同日先前条目
  const agentsRoot = path.join(weekDirectory, 'agents');
  const todayItems = [];
  if (existsSync(agentsRoot)) {
    const agentDirs = await readdir(agentsRoot, { withFileTypes: true });
    for (const dir of agentDirs) {
      if (!dir.isDirectory()) continue;
      const files = await readdir(path.join(agentsRoot, dir.name), { withFileTypes: true });
      for (const f of files) {
        if (!f.isFile() || !f.name.endsWith('.md')) continue;
        const info = extractArchiveFileInfo(dir.name, f.name);
        if (!info || info.fileDate !== dateString) continue;
        const abs = path.join(agentsRoot, dir.name, f.name);
        const buf = await readFile(abs);
        todayItems.push({
          rel: `agents/${dir.name}/${f.name}`,
          bytes: buf.length,
          sha12: computeSha256(buf).slice(0, 12),
        });
      }
    }
  }
  todayItems.sort((a, b) => a.rel.localeCompare(b.rel));

  const rows = todayItems
    .map((item) => `| \`${item.rel}\` | ${item.bytes} B | \`${item.sha12}\` |`)
    .join('\n');

  const dayBlock = `${sectionMarkerStart}
## ${dateString}（${fullSnapshot ? '全量快照' : '幂等增量快照'}）

> 对照基线：${latestArchiveDate || '首次归档（全量基线）'} · 当日累计在档：**${todayItems.length}** 份（本次新写入 ${writtenFiles.length} / 已存在跳过 ${skippedExistingCount} / 无变更跳过 ${skippedUnchangedCount}）

| 归档路径（相对 \`${year}/${month}/${weekFolder}/\`） | 字节数 | SHA-256（前 12 位） |
| --- | ---: | --- |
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

> 目录规范（对齐 \`SimpleFileBrain/Readme.txt\`）：  
> - 精细日记忆：\`agents/<AgentId>/<AgentId>_YYYY-MM-DD.md\`（目录缩小范围 + 文件名支持全局直搜，每人每周最多 7 份，已存在默认跳过不覆写）  
> - 周摘要目录：\`weekly_summary/<AgentId>_${year}-${month}_${weekFolder}.md\` + \`weekly_summary/_StudioSummary_${year}-${month}_${weekFolder}.md\`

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
  const agentsRootDirectory = path.join(weekDirectory, 'agents');

  const { latestArchiveDate, previousHashes } = await loadLatestPreviousHashes(
    archiveRootDirectory,
    config.dateString
  );
  const candidates = await collectCandidateFiles(
    brainDirectory,
    config.dateString,
    config.sourceDirectory
  );

  const filesToWrite = [];
  const skippedExisting = [];
  const skippedUnchanged = [];

  for (const candidate of candidates) {
    const destPath = path.join(agentsRootDirectory, candidate.agentFolder, candidate.archiveFileName);
    const relPath = `agents/${candidate.agentFolder}/${candidate.archiveFileName}`;

    // 去重 1：目标日记忆文件已存在则直接跳过（严格幂等，可任意重复运行）
    if (existsSync(destPath) && !config.overwriteExisting) {
      skippedExisting.push(relPath);
      continue;
    }

    const contentBuffer = await readFile(candidate.sourceAbsolutePath);
    const sha256 = computeSha256(contentBuffer);
    const previousHash = previousHashes.get(candidate.fingerprintKey);
    const isChanged = config.fullSnapshot || !previousHash || previousHash !== sha256;

    // 去重 2：相对该 Agent 最近一次历史归档无实质内容变动则跳过
    if (isChanged) {
      filesToWrite.push({ ...candidate, destPath, relPath, contentBuffer, sha256, bytes: contentBuffer.length });
    } else {
      skippedUnchanged.push(relPath);
    }
  }

  if (filesToWrite.length === 0) {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: skippedExisting.length > 0 ? 'skipped-already-archived' : 'skipped-no-changes',
          date: config.dateString,
          weekDirectory,
          comparedAgainst: latestArchiveDate,
          writtenCount: 0,
          skippedExistingCount: skippedExisting.length,
          skippedUnchangedCount: skippedUnchanged.length,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  if (!config.dryRun) {
    await mkdir(agentsRootDirectory, { recursive: true });
    await ensureWeeklySummaryDirectory(weekDirectory, year, month, weekFolder);
    for (const file of filesToWrite) {
      await mkdir(path.dirname(file.destPath), { recursive: true });
      await writeFile(file.destPath, file.contentBuffer);
    }
    await updateWeekManifest(
      weekDirectory,
      year,
      month,
      weekFolder,
      config.dateString,
      filesToWrite,
      skippedExisting.length,
      skippedUnchanged.length,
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
        writtenCount: filesToWrite.length,
        skippedExistingCount: skippedExisting.length,
        skippedUnchangedCount: skippedUnchanged.length,
        writtenFiles: filesToWrite.map((file) => file.relPath),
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
