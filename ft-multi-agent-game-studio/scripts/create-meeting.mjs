#!/usr/bin/env node
/**
 * create-meeting.mjs — 零依赖 FT 多 Agent 工作室「通用圆桌会议」一键建会脚本（Node 18+）。
 *
 * 严格对齐 SimpleFileBrain/6 通用agent会议.md（方案 2：群体会议目录 + 周目录归档）：
 * 1. 在 <target>/SimpleFileBrain/Human_AI_Sync_Info/meetings/ 生成单文件会议纪要：
 *    会议_YYYY-MM-DD_<发起人>_<议题>.md（重名自动追加 _<会议ID>）
 * 2. 内置 5 大核心段（发起人 / 议题 / 发言列表(各带 5Why+SWOT) / 结论列表(每人最优方案) / 发起人最终选定最优解）+ 3 项防呆护栏。
 * 3. 自动维护 SimpleFileBrain/Human_AI_Sync_Info/meetings/INDEX.md 索引。
 *
 * 用法：
 *   node create-meeting.mjs --target <studio-dir> --topic "<议题>" \
 *                           --participants "WorldWriter,GameDesigner" \
 *                           [--host PM] [--date YYYY-MM-DD] [--id M-YYYYMMDD-001]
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

function formatLocalTime(d = new Date()) {
  const pad = (x) => String(x).padStart(2, '0');
  return `${formatLocalDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sanitizeSegment(raw, maxLen = 40) {
  let s = String(raw || '未命名')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\[\]【】()（）,，、;；·\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) s = '未命名';
  if (s.length > maxLen) s = s.slice(0, maxLen).replace(/_+$/g, '');
  return s || '未命名';
}

function parseArgs(argv) {
  const opts = {
    target: '',
    topic: '',
    participants: [],
    host: 'PM',
    date: formatLocalDate(),
    meetingId: '',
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
    else if (a === '--id' && argv[i + 1]) opts.meetingId = argv[++i].trim();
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
    .filter((e) => e.isFile() && /^会议_.+\.md$/.test(e.name))
    .sort((a, b) => b.name.localeCompare(a.name));

  const rows = [];
  for (const e of entries) {
    const content = await readFile(path.join(meetingsDir, e.name), 'utf8');
    const titleMatch = /^#\s+(.+)$/m.exec(content);
    const statusMatch = /\*\*会议状态\*\*：\s*(.+)$/m.exec(content);
    const hostMatch = /\*\*发起人\*\*：\s*(.+)$/m.exec(content);
    const dateMatch = /^会议_(\d{4}-\d{2}-\d{2})_/.exec(e.name);
    rows.push(
      `| \`${dateMatch ? dateMatch[1] : '-'}\` | [${titleMatch ? titleMatch[1].trim() : e.name}](./${e.name}) | ${
        hostMatch ? hostMatch[1].trim() : '-'
      } | ${statusMatch ? statusMatch[1].trim() : '[OPEN]'} |`
    );
  }

  const indexContent = `# 群体圆桌会议热索引（\`Human_AI_Sync_Info/meetings/\`）

> 规范详见 [6 通用agent会议.md](../../6%20通用agent会议.md)。每日 0 点后由 \`archive-daily-memory.mjs\` 自动 1:1 幂等归档至 \`MemoryArchive/YYYY/MM/W1~W5/meetings/\`。

| 日期 | 会议主题 | 发起人 | 状态 |
| --- | --- | --- | --- |
${rows.join('\n')}
`;
  await writeFile(path.join(meetingsDir, 'INDEX.md'), indexContent, 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const meetingsDir = path.join(opts.target, 'SimpleFileBrain', 'Human_AI_Sync_Info', 'meetings');
  await mkdir(meetingsDir, { recursive: true });

  const compactDate = opts.date.replace(/-/g, '');
  const existingToday = (await readdir(meetingsDir)).filter((n) => n.startsWith(`会议_${opts.date}_`));
  const meetingId = opts.meetingId || `M-${compactDate}-${String(existingToday.length + 1).padStart(3, '0')}`;
  const hostSlug = sanitizeSegment(opts.host, 24);
  const topicSlug = sanitizeSegment(opts.topic, 40);

  let fileName = `会议_${opts.date}_${hostSlug}_${topicSlug}.md`;
  let filePath = path.join(meetingsDir, fileName);

  if (existsSync(filePath) && !opts.overwrite) {
    // 检查是否同一会议编号，非同一会议则按重名规则追加会议ID
    const existingText = await readFile(filePath, 'utf8');
    if (!existingText.includes(`ft-meeting-id: ${meetingId}`) && opts.meetingId) {
      fileName = `会议_${opts.date}_${hostSlug}_${topicSlug}_${meetingId}.md`;
      filePath = path.join(meetingsDir, fileName);
    }
  }

  if (!existsSync(filePath) || opts.overwrite) {
    const speeches = opts.participants
      .map(
        (roleId) => `### 第 1 轮 · \`${roleId}\`
- **核心观点与边界**：（待 \`${roleId}\` 通读上方议题与前序发言后填写）
- **丰田 5Why 深度追问**：（针对本次最容易踩坑的核心风险追问 3~5 步）
- **SWOT 横向分析**：
  - S（优势）：... | W（不足）：... | O（机会）：... | T（风险）：...`
      )
      .join('\n\n');

    const proposals = opts.participants
      .map((roleId) => `- **\`${roleId}\` 最佳方案**：（待 \`${roleId}\` 给出 1~3 条最合适的可执行方案）`)
      .join('\n');

    const md = `<!-- ft-meeting-id: ${meetingId} -->
# 会议：${opts.topic}

## 基本信息
- **会议编号**：\`${meetingId}\`
- **发起人**：\`${opts.host}\`
- **参会名单（发言顺序）**：\`${opts.host}\` → ${opts.participants.map((r) => `\`${r}\``).join(' → ')}
- **会议状态**：\`[OPEN]\`
- **轮次上限**：\`最多 2 轮\`

## 1. 发起人
\`${opts.host}\`（发起时间：\`${formatLocalTime()}\`）

## 2. 议题
- **要解决什么 / 讨论什么**：${opts.topic}
- **不可违背的硬约束**：（发起人填写）
- **核心聚焦问题（≤5 条）**：
  1. ...

## 3. 发言列表（轮流追加，每人带 5Why + SWOT，严禁篡改他人原文）

${speeches}

## 4. 结论列表（每人必须给出自己认为最合适的解决方案）
${proposals}

## 5. 发起人最终选定最优解（综合 5Why + SWOT 拍板）
- **综合 5Why / SWOT 对比**：（待全部参会者发言完毕后，由 \`${opts.host}\` 综合比选）
- **最终拍板最优解**：（待定案）
- **下游落地映射表（对齐 \`4 通用工单.txt\`）**：

| 下游独立工单 \`ticket_file\` | 负责人 | 人类试玩观察点 |
| --- | --- | --- |
| （待填写） | - | - |
`;
    await writeFile(filePath, md, 'utf8');
  }

  await rebuildIndex(meetingsDir);
  process.stdout.write(
    `${JSON.stringify({ ok: true, meetingId, fileName, filePath, participants: opts.participants }, null, 2)}\n`
  );
}

main().catch((err) => {
  process.stderr.write(`建会失败：${err.message}\n`);
  process.exitCode = 1;
});
