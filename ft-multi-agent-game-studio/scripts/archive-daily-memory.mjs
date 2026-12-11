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
 *               ├── agents/            # 精细记忆：逐个 Agent 目录（日记忆 + 独立工单）
 *               │   ├── PM/
 *               │   │   ├── PM_YYYY-MM-DD.md
 *               │   │   └── PM_夜班决策_YYYY-MM-DD.md
 *               │   ├── ArtDirector/
 *               │   │   └── ArtDirector_YYYY-MM-DD.md
 *               │   ├── AssetDev/
 *               │   └── _Shared/       # 全局共享文档（_Shared_board_YYYY-MM-DD.md 等）
 *               ├── meetings/          # 群体圆桌会议单文件（1:1 归档自 Human_AI_Sync_Info/meetings/）
 *               └── weekly_summary/    # 周记忆摘要目录（如 <AgentId>_YYYY-MM_W1.md + _StudioSummary_YYYY-MM_W1.md）
 *
 * 两大核心去重保障（支持任意重复执行，0 副作用）：
 * 1. 目标路径已存在即跳过（默认绝不覆写已归档文件，确保历史只增不改；仅 --overwrite 显式放行）。
 * 2. 跨日内容去重（SHA-256）：与该 Agent 最近一次历史归档指纹完全一致时跳过，避免无改动天重复堆文件（--full 可强制落盘）。
 * 3. 严禁物理删除任何文件或目录。
 *
 * 用法：
 *   node archive-daily-memory.mjs --target <studio-dir> [--date YYYY-MM-DD | --yesterday]
 *                                 [--source-dir <snapshot-dir>] [--full] [--overwrite]
 *                                 [--materialize-temp-tickets] [--no-tickets | --tickets-only] [--dry-run]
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
    archiveTickets: true,
    ticketsOnly: false,
    materializeTempTickets: false,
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
    } else if (token === '--no-tickets') {
      parsed.archiveTickets = false;
    } else if (token === '--tickets-only') {
      parsed.ticketsOnly = true;
      parsed.archiveTickets = true;
    } else if (token === '--materialize-temp-tickets') {
      parsed.materializeTempTickets = true;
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
  // 新标准格式：<AgentId>_YYYY-MM-DD.md、<AgentId>_<slug>_YYYY-MM-DD.md 或工单 <AgentId>_YYYY-MM-DD_<title>.md
  const prefixedPrefix = `${agentFolder}_`;
  if (fileName.startsWith(prefixedPrefix) && fileName.endsWith('.md')) {
    const rest = fileName.slice(prefixedPrefix.length, -3);
    const ticketStyle = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(rest);
    if (ticketStyle) {
      return {
        fileDate: ticketStyle[1],
        logicalKey: `ticket-${ticketStyle[2]}`,
      };
    }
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

const EXCLUDED_DERIVED_DIRS = new Set(['daily_summary', 'weekly_summary', 'agents', 'meetings', 'flow_logs']);

function isDerivedMemoryArtifactName(fileName) {
  const base = path.basename(String(fileName || ''));
  if (!base) return false;
  if (base === '_ACTIVE_MEMORY_VIEW.md') return true;
  if (/^MONTHLY-SUMMARY(?:_[\d-]+)?\.md$/i.test(base)) return true;
  if (/^日摘要_\d{4}-\d{2}-\d{2}\.md$/i.test(base)) return true;
  if (/^_StudioSummary_\d{4}-\d{2}_W\d+\.md$/i.test(base)) return true;
  if (/^.+_摘要_\d{4}-\d{2}-\d{2}\.md$/i.test(base)) return true;
  return false;
}

async function scanAgentContainer(containerPath, currentDateString, datedRecords) {
  if (!existsSync(containerPath)) return;
  const agentEntries = await readdir(containerPath, { withFileTypes: true });
  for (const agentEntry of agentEntries) {
    if (!agentEntry.isDirectory()) continue;
    if (EXCLUDED_DERIVED_DIRS.has(agentEntry.name)) continue;
    const agentPath = path.join(containerPath, agentEntry.name);
    const files = await readdir(agentPath, { withFileTypes: true });
    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith('.md')) continue;
      if (isDerivedMemoryArtifactName(file.name)) continue;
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
      if (
        !entry.isFile() ||
        !entry.name.endsWith('.md') ||
        entry.name === 'MANIFEST.md' ||
        isDerivedMemoryArtifactName(entry.name)
      ) {
        continue;
      }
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
      if (entry.isFile() && entry.name.endsWith('.md') && !isDerivedMemoryArtifactName(entry.name)) {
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

  // 合并当日已在磁盘上的全部归档条目（含 agents/ 与 meetings/），确保清单完整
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
  const meetingsRoot = path.join(weekDirectory, 'meetings');
  if (existsSync(meetingsRoot)) {
    const mFiles = await readdir(meetingsRoot, { withFileTypes: true });
    for (const f of mFiles) {
      if (!f.isFile() || !f.name.endsWith('.md') || f.name === 'INDEX.md') continue;
      const dm = /(\d{4}-\d{2}-\d{2})/.exec(f.name);
      if (!dm || dm[1] !== dateString) continue;
      const abs = path.join(meetingsRoot, f.name);
      const buf = await readFile(abs);
      todayItems.push({
        rel: `meetings/${f.name}`,
        bytes: buf.length,
        sha12: computeSha256(buf).slice(0, 12),
      });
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

function sanitizeTicketTitle(rawTitle, maxLength = 42) {
  let cleaned = String(rawTitle || '未命名工单')
    // 去除表情与装饰符号
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    // 去除开头重复优先级标签括号（保留正文关键词）
    .replace(/^[\[\]【】\s]+/, '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\[\]【】()（）,，、;；·\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) cleaned = '未命名工单';
  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength).replace(/_+$/g, '');
  }
  return cleaned || '未命名工单';
}

function extractDateFromTicket(ticket) {
  const tryMatch = (text) => {
    const m = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(String(text || ''));
    return m ? m[1] : '';
  };
  const fromCompleted = tryMatch(ticket.fields.completed_at);
  if (fromCompleted) return fromCompleted;
  const fromReply = tryMatch(ticket.fields.reply);
  if (fromReply) return fromReply;
  const fromCreated = tryMatch(ticket.fields.created);
  if (fromCreated) return fromCreated;
  const idMatch = /^T-(\d{4})(\d{2})(\d{2})-/.exec(ticket.ticketId);
  if (idMatch) return `${idMatch[1]}-${idMatch[2]}-${idMatch[3]}`;
  return formatLocalDate(new Date());
}

function extractRunIdFromTicket(ticket) {
  const combined = `${ticket.fields.reply || ''}\n${ticket.fields.detail || ''}\n${ticket.rawBlock || ''}`;
  const m = /\b(ad_[a-f0-9]{6,16})\b/i.exec(combined);
  return m ? m[1] : '';
}

function parseInboxTickets(markdown, inboxRoleId) {
  const lines = String(markdown || '').split(/\r?\n/);
  const tickets = [];
  let current = null;
  let currentField = '';

  const flush = () => {
    if (!current) return;
    current.rawBlock = current.rawLines.join('\n').trim();
    tickets.push(current);
    current = null;
    currentField = '';
  };

  for (const line of lines) {
    const headerMatch = /^###\s+\[(PENDING|DISPATCHED|DONE|REJECTED)\]\s+(T-\d{8}-\d{3,})\s*\|\s*(.+)$/.exec(
      line.trim()
    );
    if (headerMatch) {
      flush();
      current = {
        status: headerMatch[1],
        ticketId: headerMatch[2],
        title: headerMatch[3].trim(),
        inboxRoleId,
        fields: {},
        rawLines: [line],
      };
      continue;
    }
    if (!current) continue;
    current.rawLines.push(line);
    const fieldMatch = /^-\s+\*\*([a-zA-Z0-9_]+)\*\*:\s*(.*)$/.exec(line);
    if (fieldMatch) {
      currentField = fieldMatch[1].trim();
      current.fields[currentField] = fieldMatch[2].trim();
    } else if (currentField && line.trim()) {
      current.fields[currentField] = `${current.fields[currentField]}\n${line}`;
    }
  }
  flush();
  return tickets;
}

async function scanExistingTicketIdsInDir(agentDir) {
  const idToFile = new Map();
  if (!existsSync(agentDir)) return idToFile;
  const entries = await readdir(agentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const abs = path.join(agentDir, entry.name);
    const content = await readFile(abs, 'utf8');
    const marker = /<!--\s*ft-ticket-id:\s*(T-\d{8}-\d{3,})\s*-->/.exec(content);
    if (marker) {
      idToFile.set(marker[1], entry.name);
    }
  }
  return idToFile;
}

function renderArchivedTicketMarkdown(ticket, agentId, ticketDate, runId) {
  const fromRole = ticket.fields.from || 'PM';
  const priority = ticket.fields.priority || 'P1';
  const created = ticket.fields.created || ticketDate;
  const completedAt = ticket.fields.completed_at || (ticket.status === 'DONE' ? ticketDate : '（待完成）');
  const score = ticket.fields.score || '（待验收打分 0-100）';
  const ref = ticket.fields.ref || '（无）';
  const detail = ticket.fields.detail || '（见原收件箱记录）';
  const acceptance = ticket.fields.acceptance || '（按通用工程与合规标准验收）';
  const reply = ticket.fields.reply || '（待接收方填写交付回执）';
  const reviewSwot = ticket.fields.review_swot || '（待发起人验收后按 SWOT 填写评价与建议）';

  return `<!-- ft-ticket-id: ${ticket.ticketId} -->
# 工单：${ticket.title}

## agent
\`${agentId}\`（发起人：\`${fromRole}\` · 工单号：\`${ticket.ticketId}\` · 优先级：\`${priority}\`${runId ? ` · 驱动 ID：\`${runId}\`` : ''}）

## 标题
${ticket.title}

## 内容
${detail}

- **关联参考**：${ref}
- **验收标准**：${acceptance}
- **来源通知**：\`SimpleFileBrain/Agent_Inbox/inbox-${ticket.inboxRoleId}.md\`

## 状态
- **当前状态**：\`[${ticket.status}]\`
- **创建时间**：\`${created}\`
- **完成时间**：\`${completedAt}\`
- **完成度 [0-100]**：${score}
- **交付回执**：${reply}

## 评价（SWOT）
${reviewSwot}
`;
}

async function materializeStandaloneTicketsToTemp(brainDirectory, config) {
  const inboxDir = path.join(brainDirectory, 'Agent_Inbox');
  const tempAgentsRoot = path.join(brainDirectory, 'Human_AI_Sync_Info', 'agents');
  if (!existsSync(inboxDir)) {
    return { materializedCount: 0, skippedExistingCount: 0, materializedSample: [] };
  }

  const inboxEntries = await readdir(inboxDir, { withFileTypes: true });
  const materialized = [];
  let skippedExistingCount = 0;
  const dirTicketCache = new Map();

  for (const entry of inboxEntries) {
    if (!entry.isFile()) continue;
    const inboxMatch = /^inbox-(.+)\.md$/.exec(entry.name);
    if (!inboxMatch) continue;
    const inboxRoleId = inboxMatch[1];
    const markdown = await readFile(path.join(inboxDir, entry.name), 'utf8');
    const tickets = parseInboxTickets(markdown, inboxRoleId);

    for (const ticket of tickets) {
      const agentId = sanitizeSegment(inboxRoleId);
      const ticketDate = extractDateFromTicket(ticket);
      const agentDir = path.join(tempAgentsRoot, agentId);

      if (!dirTicketCache.has(agentDir)) {
        dirTicketCache.set(agentDir, await scanExistingTicketIdsInDir(agentDir));
      }
      const idToFile = dirTicketCache.get(agentDir);
      const existingFileName = idToFile.get(ticket.ticketId);
      if (existingFileName && !config.overwriteExisting) {
        skippedExistingCount += 1;
        continue;
      }

      const cleanTitle = sanitizeTicketTitle(ticket.title);
      const runId = extractRunIdFromTicket(ticket);
      const baseName = `${agentId}_${ticketDate}_${cleanTitle}`;
      let targetFileName = existingFileName || `${baseName}.md`;

      if (!existingFileName) {
        const defaultPath = path.join(agentDir, targetFileName);
        const claimed = Array.from(idToFile.values()).includes(targetFileName);
        if (existsSync(defaultPath) || claimed) {
          const suffix = runId || ticket.ticketId;
          targetFileName = `${baseName}_${suffix}.md`;
          const secondaryPath = path.join(agentDir, targetFileName);
          if (existsSync(secondaryPath) || Array.from(idToFile.values()).includes(targetFileName)) {
            targetFileName = `${baseName}_${ticket.ticketId}.md`;
          }
        }
      }

      const destPath = path.join(agentDir, targetFileName);
      const content = renderArchivedTicketMarkdown(ticket, agentId, ticketDate, runId);
      if (!config.dryRun) {
        await mkdir(agentDir, { recursive: true });
        await writeFile(destPath, content, 'utf8');
      }
      idToFile.set(ticket.ticketId, targetFileName);
      materialized.push(`Human_AI_Sync_Info/agents/${agentId}/${targetFileName}`);
    }
  }

  return {
    materializedCount: materialized.length,
    skippedExistingCount,
    materializedSample: materialized.slice(0, 12),
  };
}

async function archiveStandaloneTempTickets(brainDirectory, archiveRootDirectory, config) {
  const tempAgentsRoot = path.join(brainDirectory, 'Human_AI_Sync_Info', 'agents');
  if (!existsSync(tempAgentsRoot)) {
    return { writtenTickets: [], skippedExistingTickets: 0, touchedWeeks: new Set(), seenIds: new Set() };
  }

  const writtenTickets = [];
  let skippedExistingTickets = 0;
  const touchedWeeks = new Set();
  const seenIds = new Set();

  const agentDirs = await readdir(tempAgentsRoot, { withFileTypes: true });
  for (const agentEntry of agentDirs) {
    if (!agentEntry.isDirectory() || EXCLUDED_DERIVED_DIRS.has(agentEntry.name)) continue;
    const agentId = agentEntry.name;
    const srcAgentDir = path.join(tempAgentsRoot, agentId);
    const files = await readdir(srcAgentDir, { withFileTypes: true });

    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith('.md') || isDerivedMemoryArtifactName(file.name)) continue;
      const absSrc = path.join(srcAgentDir, file.name);
      const rawBuf = await readFile(absSrc);
      const text = rawBuf.toString('utf8');
      const idMatch = /<!--\s*ft-ticket-id:\s*(T-\d{8}-\d{3,})\s*-->/.exec(text);
      if (idMatch) seenIds.add(`${agentId}:${idMatch[1]}`);

      const info = extractArchiveFileInfo(agentId, file.name);
      const ticketDate = (info && info.fileDate) || config.dateString;
      const { year, month, weekFolder } = parseDateParts(ticketDate);
      const weekDirectory = path.join(archiveRootDirectory, year, month, weekFolder);
      const destAgentDir = path.join(weekDirectory, 'agents', agentId);
      const destPath = path.join(destAgentDir, file.name);

      if (existsSync(destPath) && !config.overwriteExisting) {
        skippedExistingTickets += 1;
        continue;
      }

      if (!config.dryRun) {
        await mkdir(destAgentDir, { recursive: true });
        await ensureWeeklySummaryDirectory(weekDirectory, year, month, weekFolder);
        await writeFile(destPath, rawBuf);
      }
      writtenTickets.push(`${year}/${month}/${weekFolder}/agents/${agentId}/${file.name}`);
      touchedWeeks.add(`${year}|${month}|${weekFolder}|${ticketDate}`);
    }
  }

  return { writtenTickets, skippedExistingTickets, touchedWeeks, seenIds };
}

async function archiveCompletedTickets(brainDirectory, archiveRootDirectory, config) {
  // 优先直接从临时记忆 Human_AI_Sync_Info/agents/<AgentId>/*.md 1:1 归档独立工单文件
  const tempRes = await archiveStandaloneTempTickets(brainDirectory, archiveRootDirectory, config);
  const inboxDir = path.join(brainDirectory, 'Agent_Inbox');
  if (!existsSync(inboxDir)) {
    return {
      writtenTickets: tempRes.writtenTickets,
      skippedExistingTickets: tempRes.skippedExistingTickets,
      touchedWeeks: tempRes.touchedWeeks,
    };
  }

  const inboxEntries = await readdir(inboxDir, { withFileTypes: true });
  const writtenTickets = [...tempRes.writtenTickets];
  let skippedExistingTickets = tempRes.skippedExistingTickets;
  const touchedWeeks = new Set(tempRes.touchedWeeks);
  const dirTicketCache = new Map();

  for (const entry of inboxEntries) {
    if (!entry.isFile()) continue;
    const inboxMatch = /^inbox-(.+)\.md$/.exec(entry.name);
    if (!inboxMatch) continue;
    const inboxRoleId = inboxMatch[1];
    const markdown = await readFile(path.join(inboxDir, entry.name), 'utf8');
    const tickets = parseInboxTickets(markdown, inboxRoleId);

    for (const ticket of tickets) {
      if (ticket.status !== 'DONE' && ticket.status !== 'REJECTED') continue;
      const agentId = sanitizeSegment(inboxRoleId);
      if (tempRes.seenIds.has(`${agentId}:${ticket.ticketId}`)) continue;
      const ticketDate = extractDateFromTicket(ticket);
      const { year, month, weekFolder } = parseDateParts(ticketDate);
      const weekDirectory = path.join(archiveRootDirectory, year, month, weekFolder);
      const agentDir = path.join(weekDirectory, 'agents', agentId);

      if (!dirTicketCache.has(agentDir)) {
        dirTicketCache.set(agentDir, await scanExistingTicketIdsInDir(agentDir));
      }
      const idToFile = dirTicketCache.get(agentDir);
      const existingFileName = idToFile.get(ticket.ticketId);

      if (existingFileName && !config.overwriteExisting) {
        skippedExistingTickets += 1;
        continue;
      }

      const cleanTitle = sanitizeTicketTitle(ticket.title);
      const runId = extractRunIdFromTicket(ticket);
      const baseName = `${agentId}_${ticketDate}_${cleanTitle}`;
      let targetFileName = existingFileName || `${baseName}.md`;

      // 重名判定：仅当同名文件已存在且属于「不同工单」时，在标题后追加驱动 ID（或工单号）防撞名
      if (!existingFileName) {
        const defaultPath = path.join(agentDir, targetFileName);
        const claimedByOtherInRun = Array.from(idToFile.values()).includes(targetFileName);
        if (existsSync(defaultPath) || claimedByOtherInRun) {
          const suffix = runId || ticket.ticketId;
          targetFileName = `${baseName}_${suffix}.md`;
          const secondaryPath = path.join(agentDir, targetFileName);
          if (
            existsSync(secondaryPath) ||
            Array.from(idToFile.values()).includes(targetFileName)
          ) {
            targetFileName = `${baseName}_${ticket.ticketId}.md`;
          }
        }
      }

      const destPath = path.join(agentDir, targetFileName);
      const content = renderArchivedTicketMarkdown(ticket, agentId, ticketDate, runId);
      const relDisplay = `${year}/${month}/${weekFolder}/agents/${agentId}/${targetFileName}`;

      if (!config.dryRun) {
        await mkdir(agentDir, { recursive: true });
        await ensureWeeklySummaryDirectory(weekDirectory, year, month, weekFolder);
        await writeFile(destPath, content, 'utf8');
      }
      idToFile.set(ticket.ticketId, targetFileName);
      writtenTickets.push(relDisplay);
      touchedWeeks.add(`${year}|${month}|${weekFolder}|${ticketDate}`);
    }
  }

  return { writtenTickets, skippedExistingTickets, touchedWeeks };
}

async function archiveGroupMeetings(brainDirectory, archiveRootDirectory, config) {
  const srcDir = path.join(brainDirectory, 'Human_AI_Sync_Info', 'meetings');
  if (!existsSync(srcDir)) {
    return { writtenMeetings: [], skippedExistingMeetings: 0, touchedWeeks: new Set() };
  }
  const entries = await readdir(srcDir, { withFileTypes: true });
  const writtenMeetings = [];
  let skippedExistingMeetings = 0;
  const touchedWeeks = new Set();

  for (const entry of entries) {
    if (
      !entry.isFile() ||
      !entry.name.endsWith('.md') ||
      entry.name === 'INDEX.md' ||
      entry.name === 'Readme.md' ||
      isDerivedMemoryArtifactName(entry.name)
    ) {
      continue;
    }
    const dm = /(\d{4}-\d{2}-\d{2})/.exec(entry.name);
    const meetingDate = dm ? dm[1] : config.dateString;
    const { year, month, weekFolder } = parseDateParts(meetingDate);
    const weekDir = path.join(archiveRootDirectory, year, month, weekFolder);
    const destDir = path.join(weekDir, 'meetings');
    const destPath = path.join(destDir, entry.name);

    if (existsSync(destPath) && !config.overwriteExisting) {
      skippedExistingMeetings += 1;
      continue;
    }
    const buf = await readFile(path.join(srcDir, entry.name));
    if (!config.dryRun) {
      await mkdir(destDir, { recursive: true });
      await ensureWeeklySummaryDirectory(weekDir, year, month, weekFolder);
      await writeFile(destPath, buf);
    }
    writtenMeetings.push(`${year}/${month}/${weekFolder}/meetings/${entry.name}`);
    touchedWeeks.add(`${year}|${month}|${weekFolder}|${meetingDate}`);
  }

  return { writtenMeetings, skippedExistingMeetings, touchedWeeks };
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

  let tempMaterializeRes = null;
  if (config.materializeTempTickets) {
    tempMaterializeRes = await materializeStandaloneTicketsToTemp(brainDirectory, config);
  }

  let latestArchiveDate = null;
  const filesToWrite = [];
  const skippedExisting = [];
  const skippedUnchanged = [];

  if (!config.ticketsOnly) {
    const prev = await loadLatestPreviousHashes(archiveRootDirectory, config.dateString);
    latestArchiveDate = prev.latestArchiveDate;
    const candidates = await collectCandidateFiles(
      brainDirectory,
      config.dateString,
      config.sourceDirectory
    );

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
      const previousHash = prev.previousHashes.get(candidate.fingerprintKey);
      const isChanged = config.fullSnapshot || !previousHash || previousHash !== sha256;

      // 去重 2：相对该 Agent 最近一次历史归档无实质内容变动则跳过
      if (isChanged) {
        filesToWrite.push({ ...candidate, destPath, relPath, contentBuffer, sha256, bytes: contentBuffer.length });
      } else {
        skippedUnchanged.push(relPath);
      }
    }

    if (filesToWrite.length > 0 && !config.dryRun) {
      await mkdir(agentsRootDirectory, { recursive: true });
      await ensureWeeklySummaryDirectory(weekDirectory, year, month, weekFolder);
      for (const file of filesToWrite) {
        await mkdir(path.dirname(file.destPath), { recursive: true });
        await writeFile(file.destPath, file.contentBuffer);
      }
    }
  }

  let ticketResult = { writtenTickets: [], skippedExistingTickets: 0, touchedWeeks: new Set() };
  if (config.archiveTickets) {
    ticketResult = await archiveCompletedTickets(brainDirectory, archiveRootDirectory, config);
  }
  const meetingResult = await archiveGroupMeetings(brainDirectory, archiveRootDirectory, config);

  if (!config.dryRun) {
    if (filesToWrite.length > 0) {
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
    const extraWeeks = new Set([...ticketResult.touchedWeeks, ...meetingResult.touchedWeeks]);
    for (const token of extraWeeks) {
      const [ty, tm, tw, td] = token.split('|');
      const twDir = path.join(archiveRootDirectory, ty, tm, tw);
      await updateWeekManifest(
        twDir,
        ty,
        tm,
        tw,
        td,
        [...ticketResult.writtenTickets, ...meetingResult.writtenMeetings],
        ticketResult.skippedExistingTickets + meetingResult.skippedExistingMeetings,
        0,
        latestArchiveDate,
        config.fullSnapshot
      );
    }
  }

  const totalWritten =
    filesToWrite.length +
    ticketResult.writtenTickets.length +
    meetingResult.writtenMeetings.length +
    (tempMaterializeRes ? tempMaterializeRes.materializedCount : 0);
  process.stdout.write(
    `${JSON.stringify(
      {
        status:
          totalWritten === 0
            ? skippedExisting.length +
              ticketResult.skippedExistingTickets +
              meetingResult.skippedExistingMeetings +
              (tempMaterializeRes ? tempMaterializeRes.skippedExistingCount : 0) >
              0
              ? 'skipped-already-archived'
              : 'skipped-no-changes'
            : config.dryRun
              ? 'planned-archive'
              : 'archived',
        date: config.dateString,
        weekDirectory,
        comparedAgainst: latestArchiveDate,
        writtenCount: filesToWrite.length,
        skippedExistingCount: skippedExisting.length,
        skippedUnchangedCount: skippedUnchanged.length,
        tempMaterializedTicketsCount: tempMaterializeRes ? tempMaterializeRes.materializedCount : 0,
        tempSkippedTicketsCount: tempMaterializeRes ? tempMaterializeRes.skippedExistingCount : 0,
        writtenTicketsCount: ticketResult.writtenTickets.length,
        skippedExistingTicketsCount: ticketResult.skippedExistingTickets,
        writtenMeetingsCount: meetingResult.writtenMeetings.length,
        skippedExistingMeetingsCount: meetingResult.skippedExistingMeetings,
        writtenFiles: filesToWrite.map((file) => file.relPath),
        writtenMeetings: meetingResult.writtenMeetings,
        tempMaterializedSample: tempMaterializeRes ? tempMaterializeRes.materializedSample : [],
        writtenTicketsSample: ticketResult.writtenTickets.slice(0, 12),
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
