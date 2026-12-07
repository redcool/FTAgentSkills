#!/usr/bin/env node
/**
 * create-meeting.mjs — 零依赖 FT 多 Agent 工作室「圆桌会议」一键建室脚本（Node 18+）。
 *
 * 作用：
 * 1. 在 <target>/SimpleFileBrain/Meetings/ 生成标准圆桌会议纪要 .md：
 *    - 会议议题与已知约束（主持人提出）
 *    - 各参会 Agent 轮流观点区（按发言顺序预留）
 *    - 5Why 深度追问区 + SWOT 横向方案比选区（对齐 5 问题解决方法论.txt）
 *    - 最终决议书与下游独立工单清单（对齐 4 通用工单.txt）
 * 2. 自动维护 SimpleFileBrain/Meetings/INDEX.md 会议总索引（幂等不重名）。
 *
 * 用法：
 *   node create-meeting.mjs --target <studio-dir> --topic "<议题>" \
 *                           --participants "WorldWriter,GameDesigner" \
 *                           [--host PM] [--date YYYY-MM-DD] [--mode auto-exec|review-first]
 */

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function formatLocalDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sanitizeTopic(raw, maxLen = 40) {
  let s = String(raw || '未命名议题')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\[\]【】()（）,，、;；·\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) s = '未命名议题';
  if (s.length > maxLen) s = s.slice(0, maxLen).replace(/_+$/g, '');
  return s || '未命名议题';
}

function parseArgs(argv) {
  const opts = {
    target: '',
    topic: '',
    participants: [],
    host: 'PM',
    date: formatLocalDate(),
    mode: 'auto-exec',
    overwrite: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) opts.target = path.resolve(argv[++i]);
    else if (a === '--topic' && argv[i + 1]) opts.topic = argv[++i].trim();
    else if (a === '--participants' && argv[i + 1]) {
      opts.participants = argv[++i]
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    } else if (a === '--host' && argv[i + 1]) opts.host = argv[++i].trim();
    else if (a === '--date' && argv[i + 1]) opts.date = argv[++i].trim();
    else if (a === '--mode' && argv[i + 1]) opts.mode = argv[++i].trim();
    else if (a === '--overwrite') opts.overwrite = true;
  }
  if (!opts.target || !opts.topic || opts.participants.length === 0) {
    throw new Error(
      '用法：node create-meeting.mjs --target <工作区> --topic "<议题>" --participants "RoleA,RoleB" [--host PM] [--date YYYY-MM-DD]'
    );
  }
  return opts;
}

async function rebuildIndex(meetingsDir) {
  const entries = (await readdir(meetingsDir, { withFileTypes: true }))
    .filter((e) => e.isFile() && /^会议-\d{8}-.+\.md$/.test(e.name))
    .sort((a, b) => b.name.localeCompare(a.name));

  const rows = [];
  for (const e of entries) {
    const content = await readFile(path.join(meetingsDir, e.name), 'utf8');
    const titleMatch = /^#\s+(.+)$/m.exec(content);
    const statusMatch = /\*\*会议状态\*\*：\s*(.+)$/m.exec(content);
    const partMatch = /\*\*参会角色\*\*：\s*(.+)$/m.exec(content);
    const datePart = e.name.slice(3, 11);
    const dateFormatted = `${datePart.slice(0, 4)}-${datePart.slice(4, 6)}-${datePart.slice(6, 8)}`;
    rows.push(
      `| \`${dateFormatted}\` | [${titleMatch ? titleMatch[1].trim() : e.name}](./${e.name}) | ${
        partMatch ? partMatch[1].trim() : '-'
      } | ${statusMatch ? statusMatch[1].trim() : '进行中'} |`
    );
  }

  const indexContent = `# 工作室圆桌会议总索引（\`SimpleFileBrain/Meetings/\`）

> 会议协议详查 [Readme.md](./Readme.md)。所有跨部门脑暴、设计对齐与 5Why/SWOT 决议均沉淀于此目录。

| 日期 | 会议主题 | 参会角色 | 状态 |
| --- | --- | --- | --- |
${rows.join('\n')}
`;
  await writeFile(path.join(meetingsDir, 'INDEX.md'), indexContent, 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const meetingsDir = path.join(opts.target, 'SimpleFileBrain', 'Meetings');
  await mkdir(meetingsDir, { recursive: true });

  const compactDate = opts.date.replace(/-/g, '');
  const slug = sanitizeTopic(opts.topic);
  const fileName = `会议-${compactDate}-${slug}.md`;
  const filePath = path.join(meetingsDir, fileName);

  if (!existsSync(filePath) || opts.overwrite) {
    const participantSections = opts.participants
      .map(
        (roleId, idx) => `## ${idx + 2}. \`${roleId}\` 观点（第 ${idx + 1} 顺位发言）

> 请 \`${roleId}\` 通读上方议题与前序发言后，在此写下本部门核心观点、硬约束与建议（短句直给，不写空话）。

- **核心观点与边界**：（待 \`${roleId}\` 发言）
- **对前序观点的回应 / 补充**：（待 \`${roleId}\` 发言）
- **落地建议**：（待 \`${roleId}\` 发言）`
      )
      .join('\n\n---\n\n');

    const nextSec = opts.participants.length + 2;
    const md = `# 工作室圆桌会议：${opts.topic}

- **会议日期**：\`${opts.date}\`
- **主持人**：\`${opts.host}\`
- **参会角色**：\`${opts.host}\` + ${opts.participants.map((r) => `\`${r}\``).join(' + ')}
- **执行模式**：\`${opts.mode === 'auto-exec' ? '方案 B（达成一致后直转落地详案，再供人类试玩反馈迭代）' : '方案 A（先呈决议待人类拍板）'}\`
- **会议状态**：\`[OPEN · 讨论中]\`

---

## 1. 会议议题、目标与硬约束（主持人 \`${opts.host}\` 提出）

- **背景与目标**：（主持人填写）
- **不可违背的硬约束**：（主持人填写）
- **核心讨论问题（最多 5 条）**：
  1. ...

---

${participantSections}

---

## ${nextSec}. 5Why 深度追问 & SWOT 综合方案比选（对齐 \`5 问题解决方法论.txt\`）

### ${nextSec}.1 丰田 5Why 追问（针对本次最容易踩坑的核心体验风险）
1. Why 1：...
2. Why 2：...
3. Why 3（根因与解法）：...

### ${nextSec}.2 SWOT 横向比选（核心路线二选一或融合）
| 方案 | 优势 (S) | 劣势 (W) | 机会 (O) | 威胁 (T) |
| --- | --- | --- | --- | --- |
| 方案 A | ... | ... | ... | ... |
| 方案 B | ... | ... | ... | ... |

---

## ${nextSec + 1}. 会议最终决议与落地工单（主持人 / \`PM_Ops\` 收口）

- **最终综合决议**：（待全部参会角色发言完毕后收敛定案）
- **下游落地独立工单**：（对齐 \`4 通用工单.txt\`，列出 \`ticket_file\` 路径）
- **留待人类试玩反馈的迭代观察点**：（列 2~3 个明早试玩最值得关注的手感/节奏点）
`;
    await writeFile(filePath, md, 'utf8');
  }

  await rebuildIndex(meetingsDir);
  process.stdout.write(
    `${JSON.stringify({ ok: true, fileName, filePath, participants: opts.participants }, null, 2)}\n`
  );
}

main().catch((err) => {
  process.stderr.write(`建会失败：${err.message}\n`);
  process.exitCode = 1;
});
