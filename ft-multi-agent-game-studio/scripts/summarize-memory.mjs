#!/usr/bin/env node
/**
 * summarize-memory.mjs — 记忆系统 v2.1 零 Token 渐进遗忘曲线与可重跑覆盖日/周/月摘要脚本（Node 18+ 零依赖）。
 *
 * 严格遵循《三层文件记忆与 5Why/SWOT 决策方法论规范（v2.1 终稿）》与决策 #52：
 * 1. 不可变事实源（MemoryArchive/YYYY/MM/W#/agents|meetings|flow_logs）永久只读，绝不删改；
 * 2. 派生视图（daily_summary / weekly_summary / MONTHLY-SUMMARY / _ACTIVE_MEMORY_VIEW.md）
 *    全部单跳生成、支持任意重复运行，同名文件一律经同目录 .tmp 临时文件 + 原子 rename 覆盖；
 * 3. 无损保留摘要末尾 `<!-- HUMAN_PINNED_NOTES_START --> ... <!-- HUMAN_PINNED_NOTES_END -->` 人类手注保护槽；
 * 4. 强制继承 `[PINNED]`（人类决策 / 核心红线 / 未清零技术债 W），衰变系数 = 0；
 * 5. 只读滑动视图 `_ACTIVE_MEMORY_VIEW.md` 实施类人脑渐进遗忘曲线：
 *    - `[0]` [PINNED] 永不遗忘清单（衰变 = 0）
 *    - `[1]` T-0 ~ T-2（近 2 天）：保留多数细节
 *    - `[2]` T-3 ~ T-7（3~7 天前）：折叠为「核心结论 + [PINNED] + 原档相对路径」
 *    - `[3]` 周摘要索引与要点（weekly_summary/）
 *    - `[4]` 月摘要索引与要点（MONTHLY-SUMMARY_YYYY-MM.md）
 * 6. 严格排除所有派生摘要与 `_ACTIVE_MEMORY_VIEW.md` 防止套娃滚雪球。
 *
 * 用法：
 *   node summarize-memory.mjs --target <studioRoot> [--scope daily|weekly|monthly|view|all]
 *                             [--date YYYY-MM-DD] [--week YYYY-MM_Wx] [--month YYYY-MM]
 *                             [--project <Prj|core|all>] [--dry-run] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const HUMAN_NOTES_START = '<!-- HUMAN_PINNED_NOTES_START -->';
export const HUMAN_NOTES_END = '<!-- HUMAN_PINNED_NOTES_END -->';
const DEFAULT_HUMAN_NOTES_BLOCK = `${HUMAN_NOTES_START}\n（人类或 PM 可在此手写补充置顶备注，脚本重复覆盖重算时将原样无损保留本区块）\n${HUMAN_NOTES_END}`;

const VALID_SCOPES = new Set(['daily', 'weekly', 'monthly', 'view', 'all']);
const IGNORED_STUDIO_SUBDIRS = new Set([
  '.git',
  '.trash',
  'node_modules',
  'tmp',
  'simplefilebrain',
  'sharedassets',
  'ftagentskills',
  'ftcommontools',
  'ftengine',
  'forma',
  'feitudocsprj',
  'mcp',
  'dsh-remote',
  'vendor',
  'dist',
  'dist-web',
]);

const DERIVED_DIR_NAMES = new Set(['daily_summary', 'weekly_summary']);

export function isDerivedMemoryArtifactName(fileName) {
  const base = path.basename(String(fileName || ''));
  if (!base) return false;
  if (base === '_ACTIVE_MEMORY_VIEW.md') return true;
  if (/^MONTHLY-SUMMARY(?:_[\d-]+)?\.md$/i.test(base)) return true;
  if (/^日摘要_\d{4}-\d{2}-\d{2}\.md$/i.test(base)) return true;
  if (/^_StudioSummary_\d{4}-\d{2}_W\d+\.md$/i.test(base)) return true;
  if (/^.+_摘要_\d{4}-\d{2}-\d{2}\.md$/i.test(base)) return true;
  if (/^.+_\d{4}-\d{2}_W\d+\.md$/i.test(base)) return true;
  return false;
}

function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

export function formatLocalDate(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDateParts(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) {
    throw new Error(`日期格式必须为 YYYY-MM-DD，收到：${dateStr}`);
  }
  const year = m[1];
  const month = m[2];
  const day = m[3];
  const dayNum = Number(day);
  if (dayNum < 1 || dayNum > 31) {
    throw new Error(`非法日期：${dateStr}`);
  }
  const weekNum = Math.ceil(dayNum / 7);
  const weekFolder = `W${weekNum}`;
  return {
    date: `${year}-${month}-${day}`,
    year,
    month,
    day,
    monthKey: `${year}-${month}`,
    weekNum,
    weekFolder,
    weekKey: `${year}-${month}_${weekFolder}`,
  };
}

function dateDiffDays(refDateStr, targetDateStr) {
  const a = parseDateParts(refDateStr);
  const b = parseDateParts(targetDateStr);
  const ta = Date.UTC(Number(a.year), Number(a.month) - 1, Number(a.day));
  const tb = Date.UTC(Number(b.year), Number(b.month) - 1, Number(b.day));
  return Math.round((ta - tb) / 86400000);
}

function toPosix(relPath) {
  return String(relPath || '').replace(/\\/g, '/');
}

function isDirSafe(p) {
  try {
    return Boolean(p && fs.existsSync(p) && fs.statSync(p).isDirectory());
  } catch {
    return false;
  }
}

export function discoverTargetBrains(studioRoot, projectFilter = 'all') {
  const root = path.resolve(studioRoot || process.cwd());
  const all = [];
  const coreDir = path.join(root, 'SimpleFileBrain');
  if (
    isDirSafe(coreDir) &&
    (isDirSafe(path.join(coreDir, 'MemoryArchive')) ||
      isDirSafe(path.join(coreDir, 'Agent_Inbox')) ||
      isDirSafe(path.join(coreDir, 'Human_AI_Sync_Info')))
  ) {
    all.push({
      id: 'core',
      label: '中台（SimpleFileBrain）',
      project: '',
      relativeBrainPath: 'SimpleFileBrain',
      brainDir: coreDir,
      isCore: true,
    });
  }

  const seen = new Set();
  if (isDirSafe(root)) {
    const entries = fs.readdirSync(root, { withFileTypes: true });
    const subs = [];
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const name = ent.name;
      if (!name || name.startsWith('.')) continue;
      const low = name.toLowerCase();
      if (IGNORED_STUDIO_SUBDIRS.has(low) || /^SimpleFileBrain_/i.test(name)) continue;
      if (!/^[A-Za-z0-9_-]+$/.test(name)) continue;
      const embDir = path.join(root, name, 'SimpleFileBrain');
      if (
        !isDirSafe(embDir) ||
        (!isDirSafe(path.join(embDir, 'Agent_Inbox')) && !isDirSafe(path.join(embDir, 'MemoryArchive')))
      ) {
        continue;
      }
      seen.add(low);
      subs.push({
        id: name,
        label: `项目 ${name}（${name}/SimpleFileBrain）`,
        project: name,
        relativeBrainPath: `${name}/SimpleFileBrain`,
        brainDir: embDir,
        isCore: false,
      });
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const m = /^SimpleFileBrain_([A-Za-z0-9_-]+)$/.exec(ent.name);
      if (!m) continue;
      const prj = m[1];
      if (seen.has(prj.toLowerCase())) continue;
      seen.add(prj.toLowerCase());
      subs.push({
        id: prj,
        label: `项目 ${prj}（${ent.name}）`,
        project: prj,
        relativeBrainPath: ent.name,
        brainDir: path.join(root, ent.name),
        isCore: false,
      });
    }
    subs.sort((a, b) => a.project.localeCompare(b.project));
    all.push(...subs);
  }

  const filterRaw = String(projectFilter || 'all').trim();
  if (!filterRaw || filterRaw.toLowerCase() === 'all') return all;
  if (filterRaw.toLowerCase() === 'core' || filterRaw.toLowerCase() === 'simplefilebrain') {
    return all.filter((b) => b.isCore);
  }
  const want = filterRaw.toLowerCase();
  return all.filter((b) => b.id.toLowerCase() === want || b.project.toLowerCase() === want);
}

export function extractHumanPinnedNotes(existingContent) {
  const text = String(existingContent || '');
  const startIdx = text.indexOf(HUMAN_NOTES_START);
  if (startIdx < 0) return '';
  const endIdx = text.indexOf(HUMAN_NOTES_END, startIdx + HUMAN_NOTES_START.length);
  if (endIdx < 0) return '';
  return text.slice(startIdx, endIdx + HUMAN_NOTES_END.length).trim();
}

function sleepSync(ms) {
  try {
    const arr = new Int32Array(new SharedArrayBuffer(4));
    Atomics.wait(arr, 0, 0, Math.max(1, ms));
  } catch {
    const until = Date.now() + Math.max(1, ms);
    while (Date.now() < until) {
      // fallback wait
    }
  }
}

function atomicWriteFileSync(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`
  );
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    const maxAttempts = 6;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        fs.renameSync(tmpPath, targetPath);
        return;
      } catch (err) {
        const code = err && err.code;
        const retryable = code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
        if (!retryable || attempt === maxAttempts) {
          throw err;
        }
        sleepSync(15 * attempt);
      }
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

export function atomicWriteTextPreservingHumanNotes(targetPath, bodyMarkdown, dryRun = false) {
  let humanBlock = DEFAULT_HUMAN_NOTES_BLOCK;
  let existed = false;
  if (fs.existsSync(targetPath)) {
    existed = true;
    try {
      const existing = fs.readFileSync(targetPath, 'utf8');
      const extracted = extractHumanPinnedNotes(existing);
      if (extracted) {
        humanBlock = extracted;
      }
    } catch {}
  }
  const finalContent = `${String(bodyMarkdown || '').trimEnd()}\n\n---\n\n${humanBlock}\n`;
  if (!dryRun) {
    atomicWriteFileSync(targetPath, finalContent);
  }
  return { path: targetPath, existed, bytes: Buffer.byteLength(finalContent, 'utf8') };
}

function cleanInlineText(raw, maxLen = 180) {
  let s = String(raw || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/^[-*+]\s+/, '')
    .replace(/^>\s*/, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\|\s*/, '')
    .replace(/\s*\|$/, '')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > maxLen) {
    s = `${s.slice(0, Math.max(20, maxLen - 1)).trimEnd()}…`;
  }
  return s;
}

function stripTrailingArchiveLink(text) {
  return String(text || '').replace(/（`[^`]+`）\s*$/, '').trim();
}

function isNoiseLine(trimmed) {
  if (!trimmed) return true;
  if (/^[-*_]{3,}$/.test(trimmed)) return true;
  if (/^\|[\s:|-]+\|$/.test(trimmed)) return true;
  if (/^```/.test(trimmed)) return true;
  if (/^<!--/.test(trimmed)) return true;
  if (/^[{}\[\],"]/.test(trimmed)) return true;
  return false;
}

function uniquePush(arr, item, maxCount = 50) {
  const val = String(item || '').trim();
  if (!val) return;
  if (arr.length >= maxCount) return;
  const norm = val.toLowerCase().replace(/\s+/g, ' ');
  for (const existing of arr) {
    if (existing.toLowerCase().replace(/\s+/g, ' ') === norm) return;
  }
  arr.push(val);
}

function extractRecordDate(kind, agentFolder, fileName) {
  if (kind === 'agent') {
    const pref = `${agentFolder}_`;
    if (fileName.startsWith(pref) && fileName.endsWith('.md')) {
      const rest = fileName.slice(pref.length, -3);
      const tMatch = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(rest);
      if (tMatch) return { date: tMatch[1], subtype: 'ticket', slug: tMatch[2] };
      const dMatch = /^(?:(.+)_)?(\d{4}-\d{2}-\d{2})$/.exec(rest);
      if (dMatch) {
        const slug = dMatch[1] || '';
        const subtype =
          agentFolder === '_Shared' && slug === 'board'
            ? 'board'
            : agentFolder === 'PM' && slug === '夜班决策'
              ? 'night-log'
              : 'sync';
        return { date: dMatch[2], subtype, slug };
      }
    }
    const leg = /^(\d{4}-\d{2}-\d{2})(?:-(.+))?\.md$/.exec(fileName);
    if (leg) return { date: leg[1], subtype: 'sync', slug: leg[2] || '' };
    const anyDate = /(20\d{2}-\d{2}-\d{2})/.exec(fileName);
    if (anyDate) return { date: anyDate[1], subtype: 'ticket', slug: fileName.replace(/\.md$/i, '') };
    return null;
  }
  if (kind === 'meeting' || kind === 'flow_log') {
    const dm = /(20\d{2}-\d{2}-\d{2})/.exec(fileName);
    if (!dm) return null;
    return { date: dm[1], subtype: kind, slug: fileName.replace(/\.md$/i, '') };
  }
  return null;
}

function parseRawMarkdownSignals(record, rawContent) {
  const text = String(rawContent || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  let title = '';
  const ticketIds = [];
  const versions = [];
  const commits = [];
  const decisions = [];
  const passMetrics = [];
  const pinnedItems = [];
  const techDebtsW = [];
  const highlights = [];

  let inFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!title && /^#\s+(.+)$/.test(trimmed)) {
      title = cleanInlineText(trimmed.replace(/^#\s+/, ''), 120);
    }
    if (isNoiseLine(trimmed)) continue;

    // 显式 [PINNED] 条目（衰变 = 0）
    if (/\[PINNED\]/i.test(trimmed)) {
      uniquePush(pinnedItems, cleanInlineText(trimmed, 190), 20);
    }

    // 人类决策 / 铁律 / 红线（仅抓取高信号定义行，排除样板工单指令行）
    if (
      /决策\s*#\d+/.test(trimmed) &&
      /(拍板|批准|定案|落地|升级|收官|立项|闭环|原则|规则)/.test(trimmed) &&
      !/^[-*]?\s*\*\*(发起角色|Next Plan|W（|T（|完成度)\*\*/.test(trimmed) &&
      !/将本独立工单置|填写\s*`?目标者自评/.test(trimmed) &&
      trimmed.length <= 260
    ) {
      uniquePush(pinnedItems, cleanInlineText(trimmed, 180), 12);
    }

    // 写实技术债 W / 局限抽取
    if (
      /^[-*]\s*\*\*W[\s（(]/.test(trimmed) ||
      /^[-*]\s*W[（(][^）)]+[）)][:：]/.test(trimmed) ||
      /未清零技术债|遗留技术债|技术债\s*[:：]/.test(trimmed)
    ) {
      const cleanedW = cleanInlineText(trimmed, 190);
      if (cleanedW.length >= 10 && !/写实技术债|至少\s*1\s*条|严守纪律/.test(cleanedW)) {
        uniquePush(techDebtsW, cleanedW, 10);
      }
    }

    // 流程日志高信号事件（过滤旧版残留 JSON 碎片行）
    if (record.kind === 'flow_log') {
      if (/"tempMaterializedSample"|"writtenTicketsSample"/.test(trimmed)) continue;
      if (/\[(中台|.+?)·(停机|熔断|上报|回传|启动|回执)\]/.test(trimmed) || /\[归档·(完成|失败)\]/.test(trimmed)) {
        uniquePush(highlights, cleanInlineText(trimmed, 175), 18);
      }
      continue;
    }

    // 圆桌会议决议 / 总体结论
    if (record.kind === 'meeting') {
      if (
        /^[-*]\s*\*\*(状态|表决结果|总体结论|收敛时间)\*\*/.test(trimmed) ||
        /^>\s*\*\*收敛时间\*\*/.test(trimmed) ||
        /^\d+\.\s+\*\*Why\s/.test(trimmed) ||
        /^[-*]\s*\*\*【/.test(trimmed)
      ) {
        uniquePush(highlights, cleanInlineText(trimmed, 180), 12);
      }
      continue;
    }

    // 独立工单 / 同步档案关键成果摘要
    if (
      /^-\s*\*\*(交付回执|自评分数|完成度|当前状态|状态)\*\*/.test(trimmed) ||
      /^-\s*\[x\]\s*\*\*/i.test(trimmed) ||
      /^\d+\.\s+\*\*闭环\s+`?T-/.test(trimmed) ||
      /^-\s+\*\*(全量单测|实测|语法|双视口|验证与交接|核心交付)\*\*/.test(trimmed)
    ) {
      const cleaned = cleanInlineText(trimmed, 180);
      if (cleaned.length >= 12) {
        uniquePush(highlights, cleaned, 12);
      }
    }
  }

  // 全局正则抽取工单号 / 版本号 / 实测通过率 / 决策号 / commit
  for (const m of text.matchAll(/\b((?:T|R|P|M)-(?:[A-Z]+-)?20\d{6}-\d{3,})\b/g)) {
    uniquePush(ticketIds, m[1], 30);
  }
  for (const m of text.matchAll(/\b(v\d+\.\d+\.\d+(?:\.\d+)?)\b/g)) {
    uniquePush(versions, m[1], 20);
  }
  for (const m of text.matchAll(/(决策\s*#\d+)/g)) {
    uniquePush(decisions, m[1].replace(/\s+/g, ''), 20);
  }
  for (const m of text.matchAll(/(\b\d{1,4}\/\d{1,4}\s*PASS\b)/g)) {
    uniquePush(passMetrics, m[1], 12);
  }
  for (const m of text.matchAll(/(?:推送|提交|commit|基线|v\d+\.\d+\.\d+(?:\.\d+)?)[^`\n]{0,20}`([0-9a-f]{7,10})`/gi)) {
    uniquePush(commits, m[1], 12);
  }

  // 若是工单或会议且 highlights 为空，提取前 3 条实质性非空行兜底
  if (highlights.length === 0 && (record.subtype === 'ticket' || record.kind === 'meeting')) {
    for (const line of lines) {
      const t = line.trim();
      if (isNoiseLine(t) || /^#{1,6}\s+/.test(t)) continue;
      if (t.length < 14) continue;
      if (/^(from|to|priority|created|ticket_file|write_domain)\b/i.test(t.replace(/^[-*\s`]+/, ''))) continue;
      uniquePush(highlights, cleanInlineText(t, 175), 4);
      if (highlights.length >= 4) break;
    }
  }

  return {
    ...record,
    title: title || record.fileName.replace(/\.md$/i, ''),
    ticketIds,
    versions,
    commits,
    decisions,
    passMetrics,
    pinnedItems,
    techDebtsW,
    highlights,
  };
}

function collectImmutableArchiveRecords(brain) {
  const archiveRoot = path.join(brain.brainDir, 'MemoryArchive');
  const records = [];
  if (!isDirSafe(archiveRoot)) return records;

  const yearEntries = fs.readdirSync(archiveRoot, { withFileTypes: true });
  for (const yEnt of yearEntries) {
    if (!yEnt.isDirectory() || !/^\d{4}$/.test(yEnt.name)) continue;
    const yearDir = path.join(archiveRoot, yEnt.name);
    const monthEntries = fs.readdirSync(yearDir, { withFileTypes: true });
    for (const mEnt of monthEntries) {
      if (!mEnt.isDirectory() || !/^\d{2}$/.test(mEnt.name)) continue;
      const monthDir = path.join(yearDir, mEnt.name);
      const weekEntries = fs.readdirSync(monthDir, { withFileTypes: true });
      for (const wEnt of weekEntries) {
        if (!wEnt.isDirectory() || !/^W[1-5]$/.test(wEnt.name)) continue;
        const weekDir = path.join(monthDir, wEnt.name);
        const year = yEnt.name;
        const month = mEnt.name;
        const weekFolder = wEnt.name;
        const weekKey = `${year}-${month}_${weekFolder}`;

        // 1. agents/<Role>/*.md（严格排除 daily_summary / weekly_summary 与派生摘要文件名）
        const agentsRoot = path.join(weekDir, 'agents');
        if (isDirSafe(agentsRoot)) {
          for (const roleEnt of fs.readdirSync(agentsRoot, { withFileTypes: true })) {
            if (!roleEnt.isDirectory() || DERIVED_DIR_NAMES.has(roleEnt.name)) continue;
            const roleDir = path.join(agentsRoot, roleEnt.name);
            for (const fEnt of fs.readdirSync(roleDir, { withFileTypes: true })) {
              if (!fEnt.isFile() || !fEnt.name.endsWith('.md')) continue;
              if (fEnt.name === 'MANIFEST.md' || fEnt.name === 'Readme.md' || fEnt.name === 'INDEX.md') continue;
              if (isDerivedMemoryArtifactName(fEnt.name)) continue;
              const info = extractRecordDate('agent', roleEnt.name, fEnt.name);
              if (!info) continue;
              const absPath = path.join(roleDir, fEnt.name);
              const relFromArchive = toPosix(path.relative(archiveRoot, absPath));
              const content = fs.readFileSync(absPath, 'utf8');
              records.push(
                parseRawMarkdownSignals(
                  {
                    kind: 'agent',
                    subtype: info.subtype,
                    role: roleEnt.name,
                    date: info.date,
                    year,
                    month,
                    monthKey: `${year}-${month}`,
                    weekFolder,
                    weekKey,
                    fileName: fEnt.name,
                    absPath,
                    relFromArchive,
                  },
                  content
                )
              );
            }
          }
        }

        // 2. meetings/*.md
        const meetingsRoot = path.join(weekDir, 'meetings');
        if (isDirSafe(meetingsRoot)) {
          for (const fEnt of fs.readdirSync(meetingsRoot, { withFileTypes: true })) {
            if (!fEnt.isFile() || !fEnt.name.endsWith('.md')) continue;
            if (fEnt.name === 'INDEX.md' || fEnt.name === 'Readme.md' || isDerivedMemoryArtifactName(fEnt.name)) continue;
            const info = extractRecordDate('meeting', '', fEnt.name);
            if (!info) continue;
            const absPath = path.join(meetingsRoot, fEnt.name);
            const relFromArchive = toPosix(path.relative(archiveRoot, absPath));
            const content = fs.readFileSync(absPath, 'utf8');
            records.push(
              parseRawMarkdownSignals(
                {
                  kind: 'meeting',
                  subtype: 'meeting',
                  role: 'Meeting',
                  date: info.date,
                  year,
                  month,
                  monthKey: `${year}-${month}`,
                  weekFolder,
                  weekKey,
                  fileName: fEnt.name,
                  absPath,
                  relFromArchive,
                },
                content
              )
            );
          }
        }

        // 3. flow_logs/流程日志-YYYY-MM-DD.md
        const flowRoot = path.join(weekDir, 'flow_logs');
        if (isDirSafe(flowRoot)) {
          for (const fEnt of fs.readdirSync(flowRoot, { withFileTypes: true })) {
            if (!fEnt.isFile() || !fEnt.name.endsWith('.md') || !fEnt.name.startsWith('流程日志-')) continue;
            if (isDerivedMemoryArtifactName(fEnt.name)) continue;
            const info = extractRecordDate('flow_log', '', fEnt.name);
            if (!info) continue;
            const absPath = path.join(flowRoot, fEnt.name);
            const relFromArchive = toPosix(path.relative(archiveRoot, absPath));
            const content = fs.readFileSync(absPath, 'utf8');
            records.push(
              parseRawMarkdownSignals(
                {
                  kind: 'flow_log',
                  subtype: 'flow_log',
                  role: 'FlowLogs',
                  date: info.date,
                  year,
                  month,
                  monthKey: `${year}-${month}`,
                  weekFolder,
                  weekKey,
                  fileName: fEnt.name,
                  absPath,
                  relFromArchive,
                },
                content
              )
            );
          }
        }
      }
    }
  }

  records.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.kind.localeCompare(b.kind) ||
      a.role.localeCompare(b.role) ||
      a.fileName.localeCompare(b.fileName)
  );
  return records;
}

function collectHotBrainPinnedAnchors(brain) {
  const pinned = [];
  const techDebts = [];

  // 1. 扫描 board.md 中显式 [PINNED] 或人类决策记录
  const boardPath = path.join(brain.brainDir, 'Agent_Inbox', 'board.md');
  if (fs.existsSync(boardPath)) {
    try {
      const lines = fs.readFileSync(boardPath, 'utf8').split(/\r?\n/);
      for (const ln of lines) {
        const t = ln.trim();
        if (isNoiseLine(t)) continue;
        if (/\[PINNED\]/i.test(t)) {
          uniquePush(pinned, `${cleanInlineText(t, 180)}（来源：\`Agent_Inbox/board.md\`）`, 15);
        }
      }
    } catch {}
  }

  // 2. 扫描热区 Human_AI_Sync_Info/*.md 中显式 [PINNED] 标记（绝不整篇复制）
  const syncRoot = path.join(brain.brainDir, 'Human_AI_Sync_Info');
  if (isDirSafe(syncRoot)) {
    try {
      for (const ent of fs.readdirSync(syncRoot, { withFileTypes: true })) {
        if (!ent.isFile() || !ent.name.endsWith('.md') || isDerivedMemoryArtifactName(ent.name)) continue;
        const content = fs.readFileSync(path.join(syncRoot, ent.name), 'utf8');
        for (const ln of content.split(/\r?\n/)) {
          const t = ln.trim();
          if (isNoiseLine(t)) continue;
          if (/\[PINNED\]/i.test(t)) {
            uniquePush(pinned, `${cleanInlineText(t, 180)}（来源：\`Human_AI_Sync_Info/${ent.name}\`）`, 20);
          }
        }
      }
    } catch {}
  }

  return { pinned, techDebts };
}

function buildDailyDigestObject(dateStr, dayRecords) {
  const dp = parseDateParts(dateStr);
  const roles = [];
  const tickets = [];
  const meetings = [];
  const syncFiles = [];
  const flowEvents = [];
  const pinned = [];
  const techDebtsW = [];
  const versions = [];
  const decisions = [];
  const passMetrics = [];

  for (const r of dayRecords) {
    if (r.kind === 'agent' && r.role !== '_Shared') uniquePush(roles, r.role, 30);
    for (const p of r.pinnedItems) uniquePush(pinned, `${p}（\`${r.relFromArchive}\`）`, 20);
    for (const w of r.techDebtsW) uniquePush(techDebtsW, `${w}（\`${r.relFromArchive}\`）`, 15);
    for (const v of r.versions) uniquePush(versions, v, 20);
    for (const dec of r.decisions) uniquePush(decisions, dec, 20);
    for (const pm of r.passMetrics) uniquePush(passMetrics, pm, 12);

    if (r.kind === 'meeting') {
      meetings.push({
        title: r.title,
        rel: r.relFromArchive,
        highlights: r.highlights.slice(0, 4),
      });
    } else if (r.kind === 'flow_log') {
      for (const h of r.highlights.slice(0, 12)) {
        uniquePush(flowEvents, h, 14);
      }
    } else if (r.subtype === 'ticket') {
      tickets.push({
        role: r.role,
        title: r.title,
        ticketIds: r.ticketIds.slice(0, 3),
        versions: r.versions.slice(0, 3),
        passMetrics: r.passMetrics.slice(0, 2),
        highlights: r.highlights.slice(0, 3),
        rel: r.relFromArchive,
      });
    } else {
      syncFiles.push({
        role: r.role,
        title: r.title,
        subtype: r.subtype,
        versions: r.versions.slice(0, 4),
        passMetrics: r.passMetrics.slice(0, 2),
        highlights: r.highlights.slice(0, 3),
        rel: r.relFromArchive,
      });
    }
  }

  const dailySummaryRel = `${dp.year}/${dp.month}/${dp.weekFolder}/daily_summary/日摘要_${dp.date}.md`;
  return {
    ...dp,
    dailySummaryRel,
    recordCount: dayRecords.length,
    roles,
    tickets,
    meetings,
    syncFiles,
    flowEvents,
    pinned,
    techDebtsW,
    versions,
    decisions,
    passMetrics,
    sources: dayRecords.map((r) => r.relFromArchive),
  };
}

function renderDailySummaryMarkdown(brain, digest) {
  const lines = [];
  lines.push(`# 日记忆摘要 — ${digest.date}（${brain.label} · ${digest.weekKey}）`);
  lines.push('');
  lines.push(
    `> **生成方式**：零 Token 单跳结构化提取（仅采当日不可变原档，严禁套娃读取历史摘要） · **覆盖原档**：\`${digest.recordCount}\` 份 · **活跃角色**：${digest.roles.length ? digest.roles.map((r) => `\`${r}\``).join('、') : '（无角色原档）'}`
  );
  if (digest.decisions.length || digest.versions.length || digest.passMetrics.length) {
    const meta = [];
    if (digest.decisions.length) meta.push(`决策：${digest.decisions.slice(0, 8).join(' / ')}`);
    if (digest.versions.length) meta.push(`版本：${digest.versions.slice(0, 8).join(' / ')}`);
    if (digest.passMetrics.length) meta.push(`实测：${digest.passMetrics.slice(0, 5).join(' / ')}`);
    lines.push(`> **当日信号**：${meta.join(' · ')}`);
  }
  lines.push('');

  lines.push('## 1. `[PINNED]` 当日关键决策与永不遗忘事项（衰变 = 0）');
  if (digest.pinned.length > 0) {
    for (const item of digest.pinned.slice(0, 12)) {
      lines.push(`- [PINNED] ${item.replace(/^\[PINNED\]\s*/i, '')}`);
    }
  } else {
    lines.push('- （当日原档未标注新增 `[PINNED]` 项）');
  }
  lines.push('');

  lines.push('## 2. 核心交付、工单与圆桌会议（保留多数细节）');
  if (digest.meetings.length > 0) {
    lines.push('### 圆桌会议');
    for (const m of digest.meetings) {
      lines.push(`- **${m.title}**（原档：\`${m.rel}\`）`);
      for (const h of m.highlights.slice(0, 3)) {
        lines.push(`  - ${h}`);
      }
    }
  }
  if (digest.tickets.length > 0) {
    lines.push('### 当日工单交付');
    for (const tk of digest.tickets.slice(0, 24)) {
      const tags = [];
      if (tk.ticketIds.length) tags.push(tk.ticketIds.join('/'));
      if (tk.versions.length) tags.push(tk.versions.join('/'));
      if (tk.passMetrics.length) tags.push(tk.passMetrics.join('/'));
      const suffix = tags.length ? `〔${tags.join(' · ')}〕` : '';
      lines.push(`- **\`${tk.role}\`** · ${tk.title}${suffix}（原档：\`${tk.rel}\`）`);
      for (const h of tk.highlights.slice(0, 2)) {
        lines.push(`  - ${h}`);
      }
    }
  }
  if (digest.syncFiles.length > 0) {
    lines.push('### 角色同步档案与共享快照');
    for (const sf of digest.syncFiles.slice(0, 20)) {
      const topH = sf.highlights[0] ? `：${sf.highlights[0]}` : '';
      lines.push(`- **\`${sf.role}\`** · ${sf.title}${topH}（原档：\`${sf.rel}\`）`);
    }
  }
  if (digest.flowEvents.length > 0) {
    lines.push('### 当日流程日志关键节点（`FlowLogs`）');
    for (const ev of digest.flowEvents.slice(0, 12)) {
      lines.push(`- ${ev}`);
    }
  }
  if (
    digest.meetings.length === 0 &&
    digest.tickets.length === 0 &&
    digest.syncFiles.length === 0 &&
    digest.flowEvents.length === 0
  ) {
    lines.push('- （当日暂无结构化交付事件）');
  }
  lines.push('');

  lines.push('## 3. 遗留技术债（W）与未关闭风险');
  if (digest.techDebtsW.length > 0) {
    for (const w of digest.techDebtsW.slice(0, 10)) {
      lines.push(`- ${w}`);
    }
  } else {
    lines.push('- （当日原档未记录新增 `W` 技术债）');
  }
  lines.push('');

  lines.push('## 4. 不可变原档溯源索引');
  for (const rel of digest.sources.slice(0, 40)) {
    lines.push(`- \`${rel}\``);
  }
  if (digest.sources.length > 40) {
    lines.push(`- ……共 ${digest.sources.length} 份原档，完整列表见 \`${digest.year}/${digest.month}/${digest.weekFolder}/MANIFEST.md\``);
  }

  return lines.join('\n');
}

function renderRoleWeeklySummaryMarkdown(brain, weekInfo, roleId, roleRecords) {
  const dates = Array.from(new Set(roleRecords.map((r) => r.date))).sort();
  const ticketRecs = roleRecords.filter((r) => r.subtype === 'ticket');
  const syncRecs = roleRecords.filter((r) => r.subtype !== 'ticket');
  const versions = [];
  const passMetrics = [];
  const pinned = [];
  const techDebtsW = [];
  for (const r of roleRecords) {
    for (const v of r.versions) uniquePush(versions, v, 10);
    for (const pm of r.passMetrics) uniquePush(passMetrics, pm, 8);
    for (const p of r.pinnedItems) uniquePush(pinned, p, 8);
    for (const w of r.techDebtsW) uniquePush(techDebtsW, w, 6);
  }

  const lines = [];
  lines.push(`# 角色周记忆摘要 — \`${roleId}\`（${weekInfo.weekKey} · ${brain.label}）`);
  lines.push('');
  lines.push(
    `> **覆盖日期**：${dates[0]} ~ ${dates[dates.length - 1]}（共 ${dates.length} 天 · ${roleRecords.length} 份原档）${versions.length ? ` · **涉及版本**：${versions.slice(0, 6).join(' / ')}` : ''}${passMetrics.length ? ` · **实测**：${passMetrics.slice(0, 4).join(' / ')}` : ''}`
  );
  lines.push('');
  lines.push('## 本周核心交付');
  if (ticketRecs.length > 0) {
    for (const t of ticketRecs.slice(0, 12)) {
      const idTag = t.ticketIds.length ? `\`${t.ticketIds[0]}\` ` : '';
      lines.push(`- \`${t.date}\` ${idTag}${t.title}（\`${t.relFromArchive}\`）`);
    }
  }
  if (syncRecs.length > 0) {
    const latestSync = syncRecs[syncRecs.length - 1];
    lines.push(`- 最新同步快照（\`${latestSync.date}\`）：${latestSync.highlights[0] || latestSync.title}（\`${latestSync.relFromArchive}\`）`);
  }
  if (pinned.length > 0) {
    lines.push('');
    lines.push('## `[PINNED]` 关键决策与红线');
    for (const p of pinned.slice(0, 6)) {
      lines.push(`- [PINNED] ${p.replace(/^\[PINNED\]\s*/i, '')}`);
    }
  }
  if (techDebtsW.length > 0) {
    lines.push('');
    lines.push('## 未清零技术债（W）');
    for (const w of techDebtsW.slice(0, 6)) {
      lines.push(`- ${w}`);
    }
  }
  return lines.join('\n');
}

function buildWeeklyDigestObject(weekKey, weekRecords, dailyDigestsInWeek) {
  const m = /^(\d{4})-(\d{2})_(W[1-5])$/.exec(weekKey);
  const year = m[1];
  const month = m[2];
  const weekFolder = m[3];
  const dates = Array.from(new Set(weekRecords.map((r) => r.date))).sort();
  const byRole = new Map();
  const pinned = [];
  const techDebtsW = [];
  const milestones = [];
  const meetings = [];
  const versions = [];
  const decisions = [];

  for (const r of weekRecords) {
    for (const p of r.pinnedItems) uniquePush(pinned, `${p}（\`${r.relFromArchive}\`）`, 24);
    for (const w of r.techDebtsW) uniquePush(techDebtsW, `${w}（\`${r.relFromArchive}\`）`, 18);
    for (const v of r.versions) uniquePush(versions, v, 20);
    for (const d of r.decisions) uniquePush(decisions, d, 20);
    if (r.kind === 'meeting') {
      meetings.push({ date: r.date, title: r.title, rel: r.relFromArchive, highlight: r.highlights[0] || '' });
      uniquePush(milestones, `\`${r.date}\` [圆桌] ${r.title}（\`${r.relFromArchive}\`）`, 20);
    } else if (r.kind === 'flow_log') {
      for (const h of r.highlights) {
        if (/停机|熔断|上报/.test(h)) {
          uniquePush(milestones, `\`${r.date}\` ${h}（\`${r.relFromArchive}\`）`, 20);
        }
      }
    } else if (r.kind === 'agent') {
      if (!byRole.has(r.role)) byRole.set(r.role, []);
      byRole.get(r.role).push(r);
      if (r.subtype === 'ticket') {
        const tag = r.ticketIds.length ? `\`${r.ticketIds[0]}\` ` : '';
        const ver = r.versions.length ? ` [${r.versions[0]}]` : '';
        uniquePush(milestones, `\`${r.date}\` \`${r.role}\` ${tag}${r.title}${ver}（\`${r.relFromArchive}\`）`, 25);
      }
    }
  }

  const activeRoles = Array.from(byRole.keys())
    .filter((r) => r !== '_Shared')
    .sort();

  const studioSummaryRel = `${year}/${month}/${weekFolder}/weekly_summary/_StudioSummary_${weekKey}.md`;
  return {
    year,
    month,
    monthKey: `${year}-${month}`,
    weekFolder,
    weekKey,
    dates,
    recordCount: weekRecords.length,
    activeRoles,
    byRole,
    pinned,
    techDebtsW,
    milestones,
    meetings,
    versions,
    decisions,
    dailyDigests: dailyDigestsInWeek,
    studioSummaryRel,
  };
}

function renderStudioWeeklySummaryMarkdown(brain, weekDigest) {
  const lines = [];
  const range = weekDigest.dates.length
    ? `${weekDigest.dates[0]} ~ ${weekDigest.dates[weekDigest.dates.length - 1]}`
    : '（无日原档）';
  lines.push(`# 周记忆总摘要 — ${weekDigest.weekKey}（${brain.label}）`);
  lines.push('');
  lines.push(
    `> **覆盖时间段**：${range}（共 ${weekDigest.dates.length} 天 · ${weekDigest.recordCount} 份不可变原档） · **活跃角色**：${weekDigest.activeRoles.length} 席 · **重跑策略**：支持周内/周后随时重复覆盖刷新`
  );
  if (weekDigest.decisions.length || weekDigest.versions.length) {
    lines.push(
      `> **本周关键词**：${[
        weekDigest.decisions.length ? `决策 ${weekDigest.decisions.slice(0, 10).join(' / ')}` : '',
        weekDigest.versions.length ? `版本 ${weekDigest.versions.slice(0, 10).join(' / ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ')}`
    );
  }
  lines.push('');

  lines.push('## 1. `[PINNED]` 本周决策、红线与永不遗忘事项（衰变 = 0）');
  if (weekDigest.pinned.length > 0) {
    for (const p of weekDigest.pinned.slice(0, 15)) {
      lines.push(`- [PINNED] ${p.replace(/^\[PINNED\]\s*/i, '')}`);
    }
  } else {
    lines.push('- （本周原档未标注新增 `[PINNED]` 项）');
  }
  lines.push('');

  lines.push('## 2. 本周核心里程碑与关键交付（单跳汇总）');
  if (weekDigest.milestones.length > 0) {
    for (const ms of weekDigest.milestones.slice(0, 20)) {
      lines.push(`- ${ms}`);
    }
  } else {
    lines.push('- （本周仅含同步档案快照，详见下方角色索引）');
  }
  lines.push('');

  lines.push('## 3. 活跃角色周摘要索引');
  if (weekDigest.activeRoles.length > 0) {
    lines.push('| 角色 | 原档数 | 角色周摘要路径 | 本周要点 |');
    lines.push('| --- | ---: | --- | --- |');
    for (const role of weekDigest.activeRoles) {
      const recs = weekDigest.byRole.get(role) || [];
      const rel = `${weekDigest.year}/${weekDigest.month}/${weekDigest.weekFolder}/weekly_summary/${role}_${weekDigest.weekKey}.md`;
      const ticketCount = recs.filter((r) => r.subtype === 'ticket').length;
      const sample = recs.find((r) => r.subtype === 'ticket') || recs[recs.length - 1];
      const brief = cleanInlineText(sample ? sample.title : '', 64).replace(/\|/g, '/');
      lines.push(`| \`${role}\` | ${recs.length}（含工单 ${ticketCount}） | \`${rel}\` | ${brief} |`);
    }
  } else {
    lines.push('- （本周无活跃角色分档）');
  }
  lines.push('');

  lines.push('## 4. 本周未清零技术债（W）与待办风险');
  if (weekDigest.techDebtsW.length > 0) {
    for (const w of weekDigest.techDebtsW.slice(0, 12)) {
      lines.push(`- ${w}`);
    }
  } else {
    lines.push('- （本周原档未记录新增 `W` 技术债）');
  }
  lines.push('');

  lines.push('## 5. 底层日摘要与圆桌溯源');
  for (const dd of weekDigest.dailyDigests) {
    lines.push(`- \`${dd.date}\`（${dd.recordCount} 份原档）：\`${dd.dailySummaryRel}\``);
  }
  if (weekDigest.meetings.length > 0) {
    for (const m of weekDigest.meetings) {
      lines.push(`- [圆桌] \`${m.date}\` ${m.title}：\`${m.rel}\``);
    }
  }
  lines.push(`- 周原档完整清单：\`${weekDigest.year}/${weekDigest.month}/${weekDigest.weekFolder}/MANIFEST.md\``);

  return lines.join('\n');
}

function buildMonthlyDigestObject(monthKey, weekDigestsInMonth) {
  const [year, month] = monthKey.split('-');
  const pinned = [];
  const techDebtsW = [];
  const majorEvents = [];
  const routineItems = [];
  const versions = [];
  const decisions = [];
  let totalRawRecords = 0;

  for (const wd of weekDigestsInMonth) {
    totalRawRecords += wd.recordCount;
    for (const p of wd.pinned) uniquePush(pinned, p, 24);
    for (const w of wd.techDebtsW) uniquePush(techDebtsW, w, 18);
    for (const v of wd.versions) uniquePush(versions, v, 24);
    for (const d of wd.decisions) uniquePush(decisions, d, 24);

    // 重大事件候选：圆桌会议、含决策号/P0/停机的里程碑优先进入 Top 3~5 详记
    for (const m of wd.meetings) {
      majorEvents.push({
        score: 100,
        title: `[圆桌] ${m.date} · ${m.title}`,
        detail: m.highlight || '已完成跨层圆桌定案并留存完整会议纪要。',
        rel: m.rel,
        weekKey: wd.weekKey,
      });
    }
    for (const ms of wd.milestones) {
      if (ms.includes('[圆桌]')) continue;
      const msClean = stripTrailingArchiveLink(ms);
      const isMajor = /决策#|P0|GOAL_SATISFIED|Phase|v\d+\.\d+\.\d+/.test(msClean);
      if (isMajor && majorEvents.length < 12) {
        majorEvents.push({
          score: /GOAL_SATISFIED|决策#/.test(msClean) ? 90 : 75,
          title: cleanInlineText(msClean, 130),
          detail: `归属周 \`${wd.weekKey}\`，详见周摘要 \`${wd.studioSummaryRel}\` 与对应不可变原档。`,
          rel: wd.studioSummaryRel,
          weekKey: wd.weekKey,
        });
      } else {
        uniquePush(routineItems, `${cleanInlineText(msClean, 120)}（详见 \`${wd.studioSummaryRel}\`）`, 30);
      }
    }
  }

  majorEvents.sort((a, b) => b.score - a.score);
  const topMajor = majorEvents.slice(0, 5);
  for (const extra of majorEvents.slice(5)) {
    uniquePush(routineItems, `${extra.title}（详见 \`${extra.rel}\`）`, 30);
  }

  return {
    year,
    month,
    monthKey,
    monthlySummaryRel: `${year}/${month}/MONTHLY-SUMMARY_${monthKey}.md`,
    weekDigests: weekDigestsInMonth,
    totalRawRecords,
    pinned,
    techDebtsW,
    topMajor,
    routineItems,
    versions,
    decisions,
  };
}

function renderMonthlySummaryMarkdown(brain, md) {
  const lines = [];
  lines.push(`# 月记忆摘要 — ${md.monthKey}（${brain.label}）`);
  lines.push('');
  lines.push(
    `> **覆盖周次**：${md.weekDigests.map((w) => `\`${w.weekFolder}\``).join('、') || '（无）'}（累计 ${md.totalRawRecords} 份不可变原档） · **压缩策略**：重大/关键事件留 3~5 条详记，其余常规事务压缩为 1 句话 + 溯源路径；可随时重跑原子覆盖`
  );
  if (md.decisions.length || md.versions.length) {
    lines.push(
      `> **本月基线**：${[
        md.decisions.length ? `决策 ${md.decisions.slice(0, 12).join(' / ')}` : '',
        md.versions.length ? `版本 ${md.versions.slice(0, 12).join(' / ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ')}`
    );
  }
  lines.push('');

  lines.push('## 1. `[PINNED]` 本月核心决策与不可遗忘基线（衰变 = 0）');
  if (md.pinned.length > 0) {
    for (const p of md.pinned.slice(0, 16)) {
      lines.push(`- [PINNED] ${p.replace(/^\[PINNED\]\s*/i, '')}`);
    }
  } else {
    lines.push('- （本月归档未标注新增 `[PINNED]` 项）');
  }
  lines.push('');

  lines.push('## 2. 重大事件与核心里程碑（3~5 条详记）');
  if (md.topMajor.length > 0) {
    md.topMajor.forEach((ev, idx) => {
      lines.push(`${idx + 1}. **${ev.title}**`);
      lines.push(`   - 要点：${ev.detail}`);
      lines.push(`   - 溯源：\`${ev.rel}\``);
    });
  } else {
    lines.push('- （本月暂无重大事件条目，详见下方周摘要）');
  }
  lines.push('');

  lines.push('## 3. 其余常规交付与事务（一句话压缩 + 溯源）');
  if (md.routineItems.length > 0) {
    for (const item of md.routineItems.slice(0, 20)) {
      lines.push(`- ${item}`);
    }
  } else {
    lines.push('- （本月无额外常规事务条目）');
  }
  lines.push('');

  lines.push('## 4. 本月未清零技术债（W）汇总');
  if (md.techDebtsW.length > 0) {
    for (const w of md.techDebtsW.slice(0, 12)) {
      lines.push(`- ${w}`);
    }
  } else {
    lines.push('- （本月原档未记录新增 `W` 技术债）');
  }
  lines.push('');

  lines.push('## 5. 本月周摘要索引');
  for (const wd of md.weekDigests) {
    const range = wd.dates.length ? `${wd.dates[0]} ~ ${wd.dates[wd.dates.length - 1]}` : '无日档';
    lines.push(
      `- **\`${wd.weekKey}\`**（${range} · ${wd.recordCount} 份原档 · ${wd.activeRoles.length} 席活跃）：\`${wd.studioSummaryRel}\``
    );
  }

  return lines.join('\n');
}

function renderActiveMemoryViewMarkdown(brain, refDateStr, dailyDigests, weekDigests, monthDigests, hotAnchors) {
  const lines = [];
  lines.push(`# 只读滑动记忆视图（\`_ACTIVE_MEMORY_VIEW.md\` · ${brain.label}）`);
  lines.push('');
  lines.push(
    `> **视图基准日**：\`${refDateStr}\` · **记忆公式（v2.1）**：\`[0] [PINNED] 零衰变\` + \`[1] T-0~T-2 详版日摘要\` + \`[2] T-3~T-7 折叠要点\` + \`[3] 周摘要\` + \`[4] 月摘要\``
  );
  lines.push(
    '> **⚠️ 防套娃红线**：本文件为随时可 0 Token 重算的**只读派生视图**，已严格排除出 `archive-daily-memory.mjs` 与 `memory-archive.js` 采集范围，绝不二次入档！所有路径均相对于本大脑的 `MemoryArchive/`。'
  );
  lines.push('');

  // [0] [PINNED] 永不遗忘白名单（全量聚合，衰变 = 0）
  const allPinned = [];
  const allTechDebts = [];
  for (const p of hotAnchors.pinned) uniquePush(allPinned, p, 30);
  for (const dd of [...dailyDigests].reverse()) {
    for (const p of dd.pinned) uniquePush(allPinned, p, 30);
    for (const w of dd.techDebtsW) uniquePush(allTechDebts, w, 15);
  }

  lines.push('## [0] `[PINNED]` 永不遗忘白名单（衰变系数 = 0）');
  if (allPinned.length > 0) {
    for (const p of allPinned.slice(0, 18)) {
      lines.push(`- [PINNED] ${p.replace(/^\[PINNED\]\s*/i, '')}`);
    }
  } else {
    lines.push('- （当前未发现显式 `[PINNED]` 条目；建议将人类拍板决策与核心红线标记 `[PINNED]`）');
  }
  if (allTechDebts.length > 0) {
    lines.push('');
    lines.push('### 未清零技术债（W · 零衰减跟踪）');
    for (const w of allTechDebts.slice(0, 10)) {
      lines.push(`- ${w}`);
    }
  }
  lines.push('');

  // 按距参考日天数切分渐进遗忘窗口
  const recentDetailed = []; // T-0 ~ T-2 (0 <= age <= 2)
  const midFolded = []; // T-3 ~ T-7 (3 <= age <= 7)
  for (const dd of [...dailyDigests].sort((a, b) => b.date.localeCompare(a.date))) {
    const age = dateDiffDays(refDateStr, dd.date);
    if (age >= 0 && age <= 2) {
      recentDetailed.push({ age, dd });
    } else if (age >= 3 && age <= 7) {
      midFolded.push({ age, dd });
    }
  }

  lines.push(`## [1] 近 2 日高保真记忆（\`T-0 ~ T-2\`，相对 \`${refDateStr}\` 保留多数细节）`);
  if (recentDetailed.length > 0) {
    for (const { age, dd } of recentDetailed) {
      lines.push(
        `### ${dd.date}（\`T-${age}\` · ${dd.recordCount} 份原档 · 详版日摘要：\`${dd.dailySummaryRel}\`）`
      );
      if (dd.roles.length) {
        lines.push(`- **活跃角色**：${dd.roles.map((r) => `\`${r}\``).join('、')}`);
      }
      if (dd.decisions.length || dd.versions.length || dd.passMetrics.length) {
        lines.push(
          `- **关键信号**：${[
            dd.decisions.length ? `决策 ${dd.decisions.slice(0, 6).join('/')}` : '',
            dd.versions.length ? `版本 ${dd.versions.slice(0, 6).join('/')}` : '',
            dd.passMetrics.length ? `实测 ${dd.passMetrics.slice(0, 4).join('/')}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}`
        );
      }
      for (const m of dd.meetings.slice(0, 3)) {
        lines.push(`- **[圆桌]** ${m.title}（\`${m.rel}\`）`);
      }
      for (const tk of dd.tickets.slice(0, 8)) {
        const tag = tk.ticketIds.length ? `\`${tk.ticketIds[0]}\` ` : '';
        lines.push(`- **\`${tk.role}\`** ${tag}${tk.title}（\`${tk.rel}\`）`);
      }
      for (const ev of dd.flowEvents.slice(0, 5)) {
        lines.push(`- **流程**：${ev}`);
      }
      if (dd.tickets.length === 0 && dd.meetings.length === 0 && dd.syncFiles.length > 0) {
        for (const sf of dd.syncFiles.slice(0, 4)) {
          lines.push(`- **\`${sf.role}\`** ${sf.highlights[0] || sf.title}（\`${sf.rel}\`）`);
        }
      }
    }
  } else {
    lines.push(`- （距 \`${refDateStr}\` 2 天内暂无已入冷库日原档；当日活跃变更请直读 \`Human_AI_Sync_Info/\` 与活跃收件箱）`);
  }
  lines.push('');

  lines.push(`## [2] 近期折叠记忆（\`T-3 ~ T-7\`，淡化过程细节，仅留核心结论 + \`[PINNED]\` + 原档路径）`);
  if (midFolded.length > 0) {
    for (const { age, dd } of midFolded) {
      const topTitles = [
        ...dd.meetings.map((m) => `[圆桌]${m.title}`),
        ...dd.tickets.slice(0, 3).map((t) => `${t.role}:${t.ticketIds[0] || t.title}`),
      ];
      const coreConclusion =
        topTitles.length > 0
          ? topTitles.slice(0, 4).join('；')
          : `${dd.roles.slice(0, 5).join('、') || '共享'} 同步快照 ${dd.recordCount} 份`;
      const pinNote = dd.pinned.length > 0 ? ` · \`[PINNED]\` ${dd.pinned.length} 条` : '';
      lines.push(
        `- **${dd.date}（\`T-${age}\`）**：${cleanInlineText(coreConclusion, 140)}${pinNote} → 日摘要 \`${dd.dailySummaryRel}\` | 原档索引 \`${dd.year}/${dd.month}/${dd.weekFolder}/MANIFEST.md\``
      );
    }
  } else {
    lines.push('- （`T-3 ~ T-7` 窗口内暂无历史日原档）');
  }
  lines.push('');

  lines.push('## [3] 历史周摘要索引与要点（`weekly_summary/`）');
  if (weekDigests.length > 0) {
    for (const wd of [...weekDigests].sort((a, b) => b.weekKey.localeCompare(a.weekKey))) {
      const range = wd.dates.length ? `${wd.dates[0]}~${wd.dates[wd.dates.length - 1]}` : '无日档';
      const headMs = wd.milestones[0] ? cleanInlineText(wd.milestones[0], 95) : `${wd.activeRoles.length} 席同步归档`;
      lines.push(
        `- **\`${wd.weekKey}\`**（${range} · ${wd.recordCount} 份原档 · ${wd.activeRoles.length} 席）：${headMs} → \`${wd.studioSummaryRel}\``
      );
    }
  } else {
    lines.push('- （暂无周摘要）');
  }
  lines.push('');

  lines.push('## [4] 历史月摘要索引与要点（`MONTHLY-SUMMARY`）');
  if (monthDigests.length > 0) {
    for (const md of [...monthDigests].sort((a, b) => b.monthKey.localeCompare(a.monthKey))) {
      const topNote = md.topMajor[0]
        ? cleanInlineText(md.topMajor[0].title, 95)
        : `涵盖 ${md.weekDigests.length} 周 · ${md.totalRawRecords} 份原档`;
      lines.push(
        `- **\`${md.monthKey}\`**（${md.weekDigests.length} 周 · ${md.totalRawRecords} 份原档）：${topNote} → \`${md.monthlySummaryRel}\``
      );
    }
  } else {
    lines.push('- （暂无月摘要）');
  }

  return lines.join('\n');
}

export function summarizeBrainMemory(brain, options = {}) {
  const scope = String(options.scope || 'all').toLowerCase();
  const refDate = parseDateParts(options.date || formatLocalDate(new Date())).date;
  const filterWeek = String(options.week || '').trim();
  const filterMonth = String(options.month || '').trim();
  const dryRun = Boolean(options.dryRun);
  const archiveRoot = path.join(brain.brainDir, 'MemoryArchive');

  const records = collectImmutableArchiveRecords(brain);
  const hotAnchors = collectHotBrainPinnedAnchors(brain);
  const written = [];

  if (records.length === 0 && !isDirSafe(archiveRoot)) {
    return {
      brain: brain.relativeBrainPath,
      project: brain.project,
      isCore: brain.isCore,
      rawRecordCount: 0,
      writtenCount: 0,
      writtenFiles: [],
      skippedEmpty: true,
    };
  }

  // 分组：按日 / 按周 / 按月
  const byDate = new Map();
  const byWeek = new Map();
  for (const r of records) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
    if (!byWeek.has(r.weekKey)) byWeek.set(r.weekKey, []);
    byWeek.get(r.weekKey).push(r);
  }

  const allDates = Array.from(byDate.keys()).sort();
  const dailyDigests = allDates.map((d) => buildDailyDigestObject(d, byDate.get(d)));
  const dailyByWeek = new Map();
  for (const dd of dailyDigests) {
    if (!dailyByWeek.has(dd.weekKey)) dailyByWeek.set(dd.weekKey, []);
    dailyByWeek.get(dd.weekKey).push(dd);
  }

  const allWeekKeys = Array.from(byWeek.keys()).sort();
  const weekDigests = allWeekKeys.map((wk) =>
    buildWeeklyDigestObject(wk, byWeek.get(wk), dailyByWeek.get(wk) || [])
  );

  const weeksByMonth = new Map();
  for (const wd of weekDigests) {
    if (!weeksByMonth.has(wd.monthKey)) weeksByMonth.set(wd.monthKey, []);
    weeksByMonth.get(wd.monthKey).push(wd);
  }
  const allMonthKeys = Array.from(weeksByMonth.keys()).sort();
  const monthDigests = allMonthKeys.map((mk) => buildMonthlyDigestObject(mk, weeksByMonth.get(mk)));

  // 1. 生成日摘要（daily / all）
  if (scope === 'daily' || scope === 'all') {
    const targetDailies =
      scope === 'daily' && options.explicitDate
        ? dailyDigests.filter((d) => d.date === refDate)
        : filterWeek
          ? dailyDigests.filter((d) => d.weekKey === filterWeek)
          : filterMonth
            ? dailyDigests.filter((d) => d.monthKey === filterMonth)
            : dailyDigests;
    for (const dd of targetDailies) {
      const dest = path.join(archiveRoot, dd.dailySummaryRel);
      const mdText = renderDailySummaryMarkdown(brain, dd);
      const res = atomicWriteTextPreservingHumanNotes(dest, mdText, dryRun);
      written.push({ kind: 'daily', rel: dd.dailySummaryRel, existed: res.existed, bytes: res.bytes });
    }
  }

  // 2. 生成周摘要（weekly / all）
  if (scope === 'weekly' || scope === 'all') {
    const targetWeeks = filterWeek
      ? weekDigests.filter((w) => w.weekKey === filterWeek)
      : filterMonth
        ? weekDigests.filter((w) => w.monthKey === filterMonth)
        : weekDigests;
    for (const wd of targetWeeks) {
      const studioDest = path.join(archiveRoot, wd.studioSummaryRel);
      const studioRes = atomicWriteTextPreservingHumanNotes(
        studioDest,
        renderStudioWeeklySummaryMarkdown(brain, wd),
        dryRun
      );
      written.push({
        kind: 'weekly-studio',
        rel: wd.studioSummaryRel,
        existed: studioRes.existed,
        bytes: studioRes.bytes,
      });

      for (const role of wd.activeRoles) {
        const roleRel = `${wd.year}/${wd.month}/${wd.weekFolder}/weekly_summary/${role}_${wd.weekKey}.md`;
        const roleDest = path.join(archiveRoot, roleRel);
        const roleRes = atomicWriteTextPreservingHumanNotes(
          roleDest,
          renderRoleWeeklySummaryMarkdown(brain, wd, role, wd.byRole.get(role) || []),
          dryRun
        );
        written.push({
          kind: 'weekly-role',
          rel: roleRel,
          existed: roleRes.existed,
          bytes: roleRes.bytes,
        });
      }
    }
  }

  // 3. 生成月摘要（monthly / all）
  if (scope === 'monthly' || scope === 'all') {
    const targetMonths = filterMonth ? monthDigests.filter((m) => m.monthKey === filterMonth) : monthDigests;
    for (const md of targetMonths) {
      const dest = path.join(archiveRoot, md.monthlySummaryRel);
      const res = atomicWriteTextPreservingHumanNotes(dest, renderMonthlySummaryMarkdown(brain, md), dryRun);
      written.push({ kind: 'monthly', rel: md.monthlySummaryRel, existed: res.existed, bytes: res.bytes });
    }
  }

  // 4. 生成只读滑动记忆视图 _ACTIVE_MEMORY_VIEW.md（view / all）
  if (scope === 'view' || scope === 'all') {
    if (records.length > 0 || hotAnchors.pinned.length > 0 || isDirSafe(archiveRoot)) {
      const viewDest = path.join(archiveRoot, '_ACTIVE_MEMORY_VIEW.md');
      const viewMd = renderActiveMemoryViewMarkdown(
        brain,
        refDate,
        dailyDigests,
        weekDigests,
        monthDigests,
        hotAnchors
      );
      const res = atomicWriteTextPreservingHumanNotes(viewDest, viewMd, dryRun);
      written.push({ kind: 'view', rel: '_ACTIVE_MEMORY_VIEW.md', existed: res.existed, bytes: res.bytes });
    }
  }

  return {
    brain: brain.relativeBrainPath,
    project: brain.project,
    isCore: brain.isCore,
    refDate,
    rawRecordCount: records.length,
    daysCount: dailyDigests.length,
    weeksCount: weekDigests.length,
    monthsCount: monthDigests.length,
    writtenCount: written.length,
    writtenFiles: written.map((w) => w.rel),
    writtenDetails: written,
  };
}

export function parseSummarizeArgs(argv) {
  const parsed = {
    targetDirectory: process.cwd(),
    scope: 'all',
    date: formatLocalDate(new Date()),
    explicitDate: false,
    week: '',
    month: '',
    project: 'all',
    dryRun: false,
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--target' && argv[i + 1]) {
      parsed.targetDirectory = path.resolve(argv[++i]);
    } else if (tok === '--scope' && argv[i + 1]) {
      parsed.scope = String(argv[++i]).trim().toLowerCase();
    } else if (tok === '--date' && argv[i + 1]) {
      parsed.date = String(argv[++i]).trim();
      parsed.explicitDate = true;
    } else if (tok === '--week' && argv[i + 1]) {
      parsed.week = String(argv[++i]).trim();
    } else if (tok === '--month' && argv[i + 1]) {
      parsed.month = String(argv[++i]).trim();
    } else if (tok === '--project' && argv[i + 1]) {
      parsed.project = String(argv[++i]).trim();
    } else if (tok === '--dry-run') {
      parsed.dryRun = true;
    } else if (tok === '--json') {
      parsed.json = true;
    }
  }

  if (!VALID_SCOPES.has(parsed.scope)) {
    throw new Error(`--scope 必须为 daily|weekly|monthly|view|all，收到：${parsed.scope}`);
  }
  parseDateParts(parsed.date);
  if (parsed.week && !/^\d{4}-\d{2}_W[1-5]$/.test(parsed.week)) {
    throw new Error(`--week 格式必须为 YYYY-MM_Wx，收到：${parsed.week}`);
  }
  if (parsed.month && !/^\d{4}-\d{2}$/.test(parsed.month)) {
    throw new Error(`--month 格式必须为 YYYY-MM，收到：${parsed.month}`);
  }
  return parsed;
}

export function runSummarizeMemory(options) {
  const opts = {
    targetDirectory: path.resolve(options.targetDirectory || process.cwd()),
    scope: String(options.scope || 'all').toLowerCase(),
    date: options.date || formatLocalDate(new Date()),
    explicitDate: Boolean(options.explicitDate),
    week: String(options.week || '').trim(),
    month: String(options.month || '').trim(),
    project: String(options.project || 'all').trim(),
    dryRun: Boolean(options.dryRun),
  };

  const brains = discoverTargetBrains(opts.targetDirectory, opts.project);
  if (brains.length === 0) {
    throw new Error(`未在目标目录发现匹配的 SimpleFileBrain：${opts.targetDirectory}（project=${opts.project}）`);
  }

  const results = brains.map((b) => summarizeBrainMemory(b, opts));
  const totalWritten = results.reduce((sum, r) => sum + r.writtenCount, 0);
  const totalRawRecords = results.reduce((sum, r) => sum + r.rawRecordCount, 0);

  return {
    ok: true,
    version: 'v2.1',
    targetDirectory: opts.targetDirectory,
    scope: opts.scope,
    date: opts.date,
    week: opts.week || null,
    month: opts.month || null,
    project: opts.project,
    dryRun: opts.dryRun,
    brainsCount: results.length,
    totalRawRecords,
    totalWritten,
    brains: results,
  };
}

function main() {
  const args = parseSummarizeArgs(process.argv.slice(2));
  const report = runSummarizeMemory(args);
  if (args.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(
      `[summarize-memory v2.1] scope=${report.scope} date=${report.date} brains=${report.brainsCount} raw=${report.totalRawRecords} written=${report.totalWritten}${report.dryRun ? ' (dry-run)' : ''}\n`
    );
    for (const b of report.brains) {
      process.stdout.write(
        `  - ${b.brain}: raw=${b.rawRecordCount}, days=${b.daysCount || 0}, weeks=${b.weeksCount || 0}, months=${b.monthsCount || 0}, written=${b.writtenCount}\n`
      );
    }
  }
}

const isDirectEntry =
  process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);
if (isDirectEntry) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`记忆摘要生成失败：${error.message}\n`);
    process.exitCode = 1;
  }
}
