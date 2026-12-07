#!/usr/bin/env node
/**
 * create-worklist.mjs — 零依赖 FT 多 Agent 工作室「串行工作列表」一键建表脚本（Node 18+）。
 *
 * 严格对齐 SimpleFileBrain/7 通用工作列表.md：
 * 1. 在 <target>/SimpleFileBrain/Human_AI_Sync_Info/agents/<to>/ 生成单文件串行工作列表：
 *    <to>_YYYY-MM-DD_<主题>工作列表.md（重名自动追加 _<主工单号>）
 * 2. 内置 5 态流转（[PENDING] / [IN_PROGRESS] / [REVIEWING] / [DONE] / [CHANGES_REQUESTED]）
 *    与「做一项 → 验一项 → 推一项」逐项评分/SWOT 模板，天然兼容 archive-daily-memory.mjs 0 点归档。
 * 3. 输出可直接粘贴到 inbox-<to>.md 的 7 行极简引用通知。
 *
 * 用法：
 *   node create-worklist.mjs --target <studio-dir> --to FTEngineMaster --title "引擎剩余模块自驱" \
 *                            --items "W1:traversal-optics-kit,W2:procedural-assets,W3:vfx-runtime" \
 *                            [--ticket T-YYYYMMDD-NNN] [--from PM] [--reviewer PM_Ops] [--priority P1] [--dry-run]
 */

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function formatLocalDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatLocalTime(d = new Date()) {
  const pad = (x) => String(x).padStart(2, '0');
  return `${formatLocalDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sanitizeSegment(raw, maxLen = 36) {
  let s = String(raw || '未命名')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\[\]【】()（）,，、;；·\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) s = '未命名';
  if (s.length > maxLen) s = s.slice(0, maxLen).replace(/_+$/g, '');
  return s || '未命名';
}

function parseItems(raw) {
  return String(raw || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((entry, idx) => {
      const colonIdx = entry.indexOf(':');
      if (colonIdx > 0) {
        return {
          id: entry.slice(0, colonIdx).trim(),
          title: entry.slice(colonIdx + 1).trim(),
        };
      }
      return {
        id: `W${idx + 1}`,
        title: entry,
      };
    });
}

function parseArgs(argv) {
  const opts = {
    target: '',
    to: '',
    title: '',
    items: [],
    ticket: '',
    from: 'PM',
    reviewer: 'PM_Ops',
    priority: 'P1',
    date: formatLocalDate(),
    overwrite: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) opts.target = path.resolve(argv[++i]);
    else if (a === '--to' && argv[i + 1]) opts.to = argv[++i].trim();
    else if (a === '--title' && argv[i + 1]) opts.title = argv[++i].trim();
    else if (a === '--items' && argv[i + 1]) opts.items = parseItems(argv[++i]);
    else if (a === '--ticket' && argv[i + 1]) opts.ticket = argv[++i].trim();
    else if (a === '--from' && argv[i + 1]) opts.from = argv[++i].trim();
    else if (a === '--reviewer' && argv[i + 1]) opts.reviewer = argv[++i].trim();
    else if (a === '--priority' && argv[i + 1]) opts.priority = argv[++i].trim();
    else if (a === '--date' && argv[i + 1]) opts.date = argv[++i].trim();
    else if (a === '--overwrite') opts.overwrite = true;
    else if (a === '--dry-run') opts.dryRun = true;
  }
  if (!opts.target || !opts.to || !opts.title || opts.items.length === 0) {
    throw new Error(
      '用法：node create-worklist.mjs --target <工作区> --to <AgentId> --title "<主题>" --items "W1:任务1,W2:任务2" [--ticket T-YYYYMMDD-NNN] [--from PM] [--reviewer PM_Ops] [--priority P1] [--dry-run]'
    );
  }
  if (!opts.ticket) {
    opts.ticket = `T-${opts.date.replace(/-/g, '')}-WL1`;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const agentDir = path.join(opts.target, 'SimpleFileBrain', 'Human_AI_Sync_Info', 'agents', opts.to);
  const titleSlug = sanitizeSegment(opts.title.endsWith('工作列表') ? opts.title : `${opts.title}工作列表`, 40);

  let fileName = `${opts.to}_${opts.date}_${titleSlug}.md`;
  let filePath = path.join(agentDir, fileName);

  if (existsSync(filePath) && !opts.overwrite) {
    fileName = `${opts.to}_${opts.date}_${titleSlug}_${sanitizeSegment(opts.ticket, 24)}.md`;
    filePath = path.join(agentDir, fileName);
  }

  const nowStr = formatLocalTime();
  const checklist = opts.items.map((it) => `- [ ] \`${it.id}\` ${it.title}（\`[PENDING]\`）`).join('\n');
  const sections = opts.items
    .map(
      (it) => `### [PENDING] ${it.id} | ${it.title}
- **目标版本 / 产出路径**：\`（待补充或由执行人明确）\`
- **任务范围**：（明确本子项交付物、边界红线与单测/实机验收标准）
- **完成时间**：\`（执行人完工后填写）\`
- **完成度 [0-100]**：\`（验收人 ${opts.reviewer} 评分）\`
- **交付回执**：\`（执行人填写产出清单与自测数据）\`
- **验收评价（SWOT / 未通过原因）**：\`（待 ${opts.reviewer} 填写 4 行 SWOT 或打回原因）\``
    )
    .join('\n\n');

  const md = `<!-- ft-ticket-id: ${opts.ticket} -->
<!-- ft-worklist: serial-self-driving -->
# 工作列表（串行自驱）：${opts.title}

## 基本信息
- **主工单号**：\`${opts.ticket}\`
- **执行 agent（to）**：\`${opts.to}\`
- **发起人（from）**：\`${opts.from}\`（逐项验收官：\`${opts.reviewer}\`）
- **优先级**：\`${opts.priority}\`
- **创建时间**：\`${nowStr}\`
- **当前整体状态**：\`[DISPATCHED]\`（遵循 \`SimpleFileBrain/7 通用工作列表.md\`：每次只攻当前第一条未完成子项）

## 进度总览（每次状态变更同步勾选）
${checklist}

---

## 串行子工单列表（严格按序：优先返修 \`[CHANGES_REQUESTED]\`，其次推进第一条 \`[PENDING]\`）

${sections}
`;

  const relTicketFile = `SimpleFileBrain/Human_AI_Sync_Info/agents/${opts.to}/${fileName}`;
  const inboxNotice = `### [DISPATCHED] ${opts.ticket} | [工作列表自驱] ${opts.title}（${opts.items[0].id}~${opts.items[opts.items.length - 1].id}）
- **from**: ${opts.from}
- **to**: ${opts.to}
- **priority**: ${opts.priority}
- **created**: ${nowStr}
- **ticket_file**: \`${relTicketFile}\`
- **reply**: （串行工作列表自驱：每次仅完成当前第一条未完成子项 \`Wk\` 后报审，通过后自动推进下一项）`;

  if (!opts.dryRun) {
    await mkdir(agentDir, { recursive: true });
    await writeFile(filePath, md, 'utf8');
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        dryRun: opts.dryRun,
        ticket: opts.ticket,
        fileName,
        filePath,
        relTicketFile,
        itemCount: opts.items.length,
        inboxNotice,
      },
      null,
      2
    )}\n`
  );
}

main().catch((err) => {
  process.stderr.write(`建工作列表失败：${err.message}\n`);
  process.exitCode = 1;
});
