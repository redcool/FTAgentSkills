#!/usr/bin/env node
/**
 * archive-daily-memory.mjs — 零 Token 消耗的日级精细长期记忆增量归档脚本（Node 18+ 零依赖）。
 *
 * 功能：
 * 1. 扫描 <studio>/SimpleFileBrain/Human_AI_Sync_Info/*.md（以及 Agent_Inbox/board.md 与当日夜班日志）。
 * 2. 与最近一次历史日归档（MemoryArchive/daily/human_ai_sync_info_*）逐文件比对 SHA-256：
 *    - 仅拷贝当日发生真实变更的新文件/改动文件，避免无改动天重复拷贝膨胀仓库；
 *    - 若当日全部文件零变更，跳过建目录并明确输出 skipped-no-changes。
 * 3. 输出至 <studio>/SimpleFileBrain/MemoryArchive/daily/human_ai_sync_info_YYYY-MM-DD/ 并自动生成 MANIFEST.md。
 * 4. 严格只增不删，绝不物理删除任何历史归档文件。
 *
 * 用法：
 *   node archive-daily-memory.mjs --target <studio-dir> [--date YYYY-MM-DD] [--full] [--dry-run]
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function formatLocalDate(dateObject) {
  const year = dateObject.getFullYear();
  const month = String(dateObject.getMonth() + 1).padStart(2, '0');
  const day = String(dateObject.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    dateString: formatLocalDate(new Date()),
    fullSnapshot: false,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--target' && argv[index + 1]) {
      parsed.targetDirectory = path.resolve(argv[index + 1]);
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
    throw new Error('用法：node archive-daily-memory.mjs --target <工作室根目录> [--date YYYY-MM-DD] [--full] [--dry-run]');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.dateString)) {
    throw new Error(`日期格式必须为 YYYY-MM-DD，收到：${parsed.dateString}`);
  }
  return parsed;
}

function computeSha256(bufferOrString) {
  return createHash('sha256').update(bufferOrString).digest('hex');
}

async function loadLatestPreviousHashes(dailyRootDirectory, currentDateString) {
  const previousHashes = new Map();
  if (!existsSync(dailyRootDirectory)) {
    return { latestArchiveName: null, previousHashes };
  }

  const entries = await readdir(dailyRootDirectory, { withFileTypes: true });
  const archiveDirectories = entries
    .filter((entry) => entry.isDirectory() && /^human_ai_sync_info_\d{4}-\d{2}-\d{2}$/.test(entry.name))
    .map((entry) => entry.name)
    .filter((name) => name < `human_ai_sync_info_${currentDateString}`)
    .sort();

  // 按时间正序叠加全部历史归档哈希，确保增量归档也能准确记住每个文件的最新已归档指纹
  for (const directoryName of archiveDirectories) {
    const directoryPath = path.join(dailyRootDirectory, directoryName);
    const files = await readdir(directoryPath, { withFileTypes: true });
    for (const file of files) {
      if (!file.isFile() || file.name === 'MANIFEST.md') continue;
      const content = await readFile(path.join(directoryPath, file.name));
      previousHashes.set(file.name, computeSha256(content));
    }
  }

  const latestArchiveName = archiveDirectories.length > 0 ? archiveDirectories[archiveDirectories.length - 1] : null;
  return { latestArchiveName, previousHashes };
}

async function collectCandidateFiles(brainDirectory, dateString) {
  const candidates = [];
  const syncDirectory = path.join(brainDirectory, 'Human_AI_Sync_Info');
  if (existsSync(syncDirectory)) {
    const entries = await readdir(syncDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        candidates.push({
          archiveFileName: entry.name,
          sourceRelativePath: `Human_AI_Sync_Info/${entry.name}`,
          sourceAbsolutePath: path.join(syncDirectory, entry.name),
        });
      }
    }
  }

  const boardPath = path.join(brainDirectory, 'Agent_Inbox', 'board.md');
  if (existsSync(boardPath)) {
    candidates.push({
      archiveFileName: '_board.md',
      sourceRelativePath: 'Agent_Inbox/board.md',
      sourceAbsolutePath: boardPath,
    });
  }

  const nightLogName = `夜班-${dateString}.md`;
  const nightLogPath = path.join(brainDirectory, 'ProjectManager', nightLogName);
  if (existsSync(nightLogPath)) {
    candidates.push({
      archiveFileName: nightLogName,
      sourceRelativePath: `ProjectManager/${nightLogName}`,
      sourceAbsolutePath: nightLogPath,
    });
  }

  return candidates.sort((first, second) => first.archiveFileName.localeCompare(second.archiveFileName));
}

async function runDailyArchive() {
  const config = parseArguments(process.argv.slice(2));
  const brainDirectory = path.join(config.targetDirectory, 'SimpleFileBrain');
  if (!existsSync(brainDirectory)) {
    throw new Error(`未找到群体记忆目录：${brainDirectory}`);
  }

  const dailyRootDirectory = path.join(brainDirectory, 'MemoryArchive', 'daily');
  const archiveFolderName = `human_ai_sync_info_${config.dateString}`;
  const destinationDirectory = path.join(dailyRootDirectory, archiveFolderName);

  const { latestArchiveName, previousHashes } = await loadLatestPreviousHashes(
    dailyRootDirectory,
    config.dateString
  );
  const candidates = await collectCandidateFiles(brainDirectory, config.dateString);

  const changedFiles = [];
  const unchangedFiles = [];

  for (const candidate of candidates) {
    const contentBuffer = await readFile(candidate.sourceAbsolutePath);
    const sha256 = computeSha256(contentBuffer);
    const previousHash = previousHashes.get(candidate.archiveFileName);
    const isChanged = config.fullSnapshot || !previousHash || previousHash !== sha256;

    if (isChanged) {
      changedFiles.push({ ...candidate, contentBuffer, sha256, bytes: contentBuffer.length });
    } else {
      unchangedFiles.push(candidate.archiveFileName);
    }
  }

  if (changedFiles.length === 0) {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'skipped-no-changes',
          date: config.dateString,
          comparedAgainst: latestArchiveName,
          unchangedCount: unchangedFiles.length,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  if (!config.dryRun) {
    await mkdir(destinationDirectory, { recursive: true });
    for (const file of changedFiles) {
      await writeFile(path.join(destinationDirectory, file.archiveFileName), file.contentBuffer);
    }

    const rows = changedFiles
      .map(
        (file) =>
          `| \`${file.archiveFileName}\` | \`${file.sourceRelativePath}\` | ${file.bytes} B | \`${file.sha256.slice(0, 12)}\` |`
      )
      .join('\n');

    const manifestMarkdown = `# 日级精细记忆归档清单（${config.dateString}）

> 归档模式：${config.fullSnapshot ? '全量快照（--full）' : '增量去重快照'} · 对照基线：${latestArchiveName || '首次归档（全量基线）'}  
> 当日变更归档：**${changedFiles.length}** 份 · 未变更跳过：**${unchangedFiles.length}** 份

| 归档文件 | 来源路径（相对 \`SimpleFileBrain/\`） | 字节数 | SHA-256（前 12 位） |
| --- | --- | ---: | --- |
${rows}
`;
    await writeFile(path.join(destinationDirectory, 'MANIFEST.md'), manifestMarkdown, 'utf8');
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        status: config.dryRun ? 'planned-archive' : 'archived',
        date: config.dateString,
        archiveDirectory: destinationDirectory,
        comparedAgainst: latestArchiveName,
        archivedCount: changedFiles.length,
        unchangedSkippedCount: unchangedFiles.length,
        archivedFiles: changedFiles.map((file) => file.archiveFileName),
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
