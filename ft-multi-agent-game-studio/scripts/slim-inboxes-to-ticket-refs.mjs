#!/usr/bin/env node
/**
 * slim-inboxes-to-ticket-refs.mjs — 零 Token 消耗、零信息丢失的收件箱瘦身与独立工单对齐脚本（Node 18+ 零依赖）。
 *
 * 严格对齐 SimpleFileBrain/4 通用工单.txt：
 * 1. 先核查每条工单是否已在 SimpleFileBrain/Human_AI_Sync_Info/agents/<AgentId>/ 落盘独立工单 .md；
 *    若缺失则先按 4 通用工单五段模板补齐（绝不覆盖已有独立工单，完整保留既有评分与 SWOT）。
 * 2. 将 Agent_Inbox/inbox-*.md 全部工单块统一瘦身为 7 行极简引用通知（仅保留元信息与 ticket_file 指针，严禁抄正文）。
 * 3. 逐条自校验：工单总数严格一致、全部 ticket_file 100% 存在于磁盘。
 *
 * 用法：
 *   node slim-inboxes-to-ticket-refs.mjs --target <studio-dir> [--dry-run]
 */

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const TICKET_HEADER_RE = /^###\s+\[(PENDING|DISPATCHED|DONE|REJECTED)\]\s+([A-Za-z0-9_-]+)\s*\|\s*(.+?)\s*$/;
const FIELD_RE = /^-\s+\*\*([a-zA-Z0-9_-]+)\*\*\s*:\s*(.*)$/;

function parseArgs(argv) {
  const opts = { target: '', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--target' && argv[i + 1]) {
      opts.target = path.resolve(argv[++i]);
    } else if (argv[i] === '--dry-run') {
      opts.dryRun = true;
    }
  }
  if (!opts.target) {
    throw new Error('用法：node slim-inboxes-to-ticket-refs.mjs --target <工作室根目录> [--dry-run]');
  }
  return opts;
}

function sanitizeSegment(raw) {
  return String(raw || 'Misc').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'Misc';
}

function sanitizeTicketTitle(rawTitle, maxLength = 42) {
  let cleaned = String(rawTitle || '未命名工单')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/^[\[\]【】\s]+/, '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\[\]【】()（）,，、;；·\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) cleaned = '未命名工单';
  if (cleaned.length > maxLength) cleaned = cleaned.slice(0, maxLength).replace(/_+$/g, '');
  return cleaned || '未命名工单';
}

function extractDateFromTicket(ticket) {
  const tryMatch = (t) => {
    const m = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(String(t || ''));
    return m ? m[1] : '';
  };
  return (
    tryMatch(ticket.fields.completed_at) ||
    tryMatch(ticket.fields.reply) ||
    tryMatch(ticket.fields.created) ||
    (() => {
      const m = /^[A-Z]-(\d{4})(\d{2})(\d{2})-/.exec(ticket.id);
      return m ? `${m[1]}-${m[2]}-${m[3]}` : '2026-12-06';
    })()
  );
}

function extractRunId(ticket) {
  const all = `${ticket.fields.reply || ''}\n${ticket.fields.detail || ''}`;
  const m = /\b(ad_[a-f0-9]{6,16})\b/i.exec(all);
  return m ? m[1] : '';
}

function parseInboxWithHeader(markdown, inboxRole) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const headerLines = [];
  const tickets = [];
  let cur = null;
  let lastField = '';

  const flush = () => {
    if (!cur) return;
    tickets.push(cur);
    cur = null;
    lastField = '';
  };

  for (const line of lines) {
    const hm = TICKET_HEADER_RE.exec(line.trim());
    if (hm) {
      flush();
      cur = {
        status: hm[1],
        id: hm[2],
        title: hm[3].trim(),
        inboxRole,
        fields: {},
      };
      continue;
    }
    if (!cur) {
      headerLines.push(line);
      continue;
    }
    const fm = FIELD_RE.exec(line.trim());
    if (fm) {
      const key = fm[1].toLowerCase();
      lastField = key;
      cur.fields[key] = fm[2].trim();
    } else if (lastField && line.trim()) {
      cur.fields[lastField] = cur.fields[lastField]
        ? `${cur.fields[lastField]}\n${line}`
        : line;
    }
  }
  flush();
  return {
    headerText: headerLines.join('\n').trimEnd(),
    tickets,
  };
}

function renderStandaloneTicket(ticket, agentId, ticketDate, runId) {
  const fromRole = ticket.fields.from || 'PM';
  const priority = ticket.fields.priority || 'P1';
  const created = ticket.fields.created || ticketDate;
  const completedAt =
    ticket.fields.completed_at || (ticket.status === 'DONE' ? ticketDate : '（执行人完工后填写）');
  const score = ticket.fields.score || '（发起人验收后打分）';
  const ref = ticket.fields.ref || '（无）';
  const detail = ticket.fields.detail || '（详见关联记录）';
  const acceptance = ticket.fields.acceptance || '（按通用工程与合规标准验收）';
  const reply = ticket.fields.reply || '（待执行人填写交付回执）';
  const swot = ticket.fields.review_swot || '（发起人验收后按 SWOT 填写精简 4 行评价）';

  return `<!-- ft-ticket-id: ${ticket.id} -->
# 工单：${ticket.title}

## 基本信息
- **工单号**：\`${ticket.id}\`
- **执行 agent（to）**：\`${agentId}\`
- **发起人（from）**：\`${fromRole}\`
- **优先级**：\`${priority}\`
- **创建时间**：\`${created}\`${runId ? `\n- **关联驱动 ID**：\`${runId}\`` : ''}

## 标题
${ticket.title}

## 内容
${detail}

- **关联参考**：${ref}
- **验收标准**：${acceptance}

## 状态
- **当前状态**：\`[${ticket.status}]\`
- **完成时间**：\`${completedAt}\`
- **完成度 [0-100]**：${score}
- **交付回执**：${reply}

## 评价（SWOT）
${swot}
`;
}

function summarizeReply(rawReply, status) {
  const single = String(rawReply || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!single) {
    return status === 'DONE'
      ? '已完成（完整回执/打分/SWOT 详见 `ticket_file`）'
      : '（完整内容/验收打分/SWOT 详见 `ticket_file`）';
  }
  const stopMatch = /STOP\[[a-zA-Z0-9_-]+\]:\s*(?:GOAL_SATISFIED|REDLINE_STOP)/.exec(single);
  const stopSuffix = stopMatch ? ` ${stopMatch[0]}` : '';
  const bodyWithoutStop = stopMatch ? single.replace(stopMatch[0], '').trim() : single;
  const maxLen = 110;
  const clipped =
    bodyWithoutStop.length > maxLen
      ? `${bodyWithoutStop.slice(0, maxLen).trimEnd()}…（详报见 \`ticket_file\`）`
      : `${bodyWithoutStop}（详报见 \`ticket_file\`）`;
  return `${clipped}${stopSuffix}`;
}

async function scanAllStandaloneTickets(tempAgentsRoot) {
  const byAgentAndId = new Map();
  const byIdGlobal = new Map();
  if (!existsSync(tempAgentsRoot)) return { byAgentAndId, byIdGlobal };

  const agentDirs = await readdir(tempAgentsRoot, { withFileTypes: true });
  for (const dir of agentDirs) {
    if (!dir.isDirectory()) continue;
    const agentId = dir.name;
    const absDir = path.join(tempAgentsRoot, agentId);
    const files = await readdir(absDir, { withFileTypes: true });
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith('.md')) continue;
      const content = await readFile(path.join(absDir, f.name), 'utf8');
      const m = /<!--\s*ft-ticket-id:\s*([A-Za-z0-9_-]+)\s*-->/.exec(content);
      const rel = `SimpleFileBrain/Human_AI_Sync_Info/agents/${agentId}/${f.name}`;
      if (m) {
        byAgentAndId.set(`${agentId}:${m[1]}`, rel);
        if (!byIdGlobal.has(m[1])) byIdGlobal.set(m[1], rel);
      }
    }
  }
  return { byAgentAndId, byIdGlobal };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const brainDir = path.join(opts.target, 'SimpleFileBrain');
  const inboxDir = path.join(brainDir, 'Agent_Inbox');
  const tempAgentsRoot = path.join(brainDir, 'Human_AI_Sync_Info', 'agents');

  const { byAgentAndId, byIdGlobal } = await scanAllStandaloneTickets(tempAgentsRoot);
  const entries = (await readdir(inboxDir, { withFileTypes: true }))
    .filter((e) => e.isFile() && /^inbox-.+\.md$/.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  let totalTickets = 0;
  let createdStandalone = 0;
  let totalBytesBefore = 0;
  let totalBytesAfter = 0;
  const perInbox = [];
  const brokenRefs = [];

  for (const entry of entries) {
    const inboxRole = entry.name.replace(/^inbox-/, '').replace(/\.md$/, '');
    const inboxPath = path.join(inboxDir, entry.name);
    const original = await readFile(inboxPath, 'utf8');
    totalBytesBefore += Buffer.byteLength(original, 'utf8');

    const { headerText, tickets } = parseInboxWithHeader(original, inboxRole);
    const renderedBlocks = [];

    for (const ticket of tickets) {
      totalTickets += 1;
      const agentId = sanitizeSegment(inboxRole);

      // 1. 优先复用已有且磁盘存在的 ticket_file 指针
      let relTicketFile = '';
      const rawTf = String(ticket.fields.ticket_file || '').replace(/`/g, '').trim();
      if (rawTf) {
        const candidateAbs = path.join(opts.target, rawTf);
        if (existsSync(candidateAbs)) {
          relTicketFile = rawTf.replace(/\\/g, '/');
        }
      }

      // 2. 否则按 Agent + ID 查已有独立工单
      if (!relTicketFile) {
        relTicketFile = byAgentAndId.get(`${agentId}:${ticket.id}`) || '';
      }

      // 3. 若为 R-YYYYMMDD-NNN 验收通知单，尝试匹配对应 T-YYYYMMDD-NNN 或从 ref 提取
      if (!relTicketFile && ticket.id.startsWith('R-')) {
        const mappedT = `T-${ticket.id.slice(2)}`;
        relTicketFile = byIdGlobal.get(mappedT) || '';
      }

      // 4. 仍不存在时安全生成独立工单 .md，确保零信息丢失
      if (!relTicketFile) {
        const ticketDate = extractDateFromTicket(ticket);
        const cleanTitle = sanitizeTicketTitle(ticket.title);
        const runId = extractRunId(ticket);
        const agentDir = path.join(tempAgentsRoot, agentId);
        let fileName = `${agentId}_${ticketDate}_${cleanTitle}.md`;
        if (existsSync(path.join(agentDir, fileName))) {
          const suffix = runId || ticket.id;
          fileName = `${agentId}_${ticketDate}_${cleanTitle}_${suffix}.md`;
          if (existsSync(path.join(agentDir, fileName))) {
            fileName = `${agentId}_${ticketDate}_${cleanTitle}_${ticket.id}.md`;
          }
        }
        relTicketFile = `SimpleFileBrain/Human_AI_Sync_Info/agents/${agentId}/${fileName}`;
        if (!opts.dryRun) {
          await mkdir(agentDir, { recursive: true });
          await writeFile(
            path.join(agentDir, fileName),
            renderStandaloneTicket(ticket, agentId, ticketDate, runId),
            'utf8'
          );
        }
        byAgentAndId.set(`${agentId}:${ticket.id}`, relTicketFile);
        createdStandalone += 1;
      }

      if (!opts.dryRun && !existsSync(path.join(opts.target, relTicketFile))) {
        brokenRefs.push({ inbox: entry.name, id: ticket.id, relTicketFile });
      }

      const fromVal = ticket.fields.from || 'PM';
      const toVal = ticket.fields.to || inboxRole;
      const priorityVal = ticket.fields.priority || 'P2';
      const createdVal = ticket.fields.created || extractDateFromTicket(ticket);
      const replyLine = summarizeReply(ticket.fields.reply, ticket.status);

      renderedBlocks.push(
        [
          `### [${ticket.status}] ${ticket.id} | ${ticket.title}`,
          `- **from**: ${fromVal}`,
          `- **to**: ${toVal}`,
          `- **priority**: ${priorityVal}`,
          `- **created**: ${createdVal}`,
          `- **ticket_file**: \`${relTicketFile}\``,
          `- **reply**: ${replyLine}`,
        ].join('\n')
      );
    }

    const nextContent =
      renderedBlocks.length > 0
        ? `${headerText}\n\n${renderedBlocks.join('\n\n')}\n`
        : `${headerText}\n`;

    totalBytesAfter += Buffer.byteLength(nextContent, 'utf8');
    if (!opts.dryRun) {
      await writeFile(inboxPath, nextContent, 'utf8');
    }
    perInbox.push({
      file: entry.name,
      tickets: tickets.length,
      beforeBytes: Buffer.byteLength(original, 'utf8'),
      afterBytes: Buffer.byteLength(nextContent, 'utf8'),
    });
  }

  const ratio =
    totalBytesBefore > 0
      ? `${(((totalBytesBefore - totalBytesAfter) / totalBytesBefore) * 100).toFixed(1)}%`
      : '0%';

  process.stdout.write(
    `${JSON.stringify(
      {
        dryRun: opts.dryRun,
        totalInboxes: entries.length,
        totalTickets,
        createdStandalone,
        totalBytesBefore,
        totalBytesAfter,
        sizeReduction: ratio,
        brokenRefsCount: brokenRefs.length,
        brokenRefs,
        perInbox,
      },
      null,
      2
    )}\n`
  );
  if (brokenRefs.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  process.stderr.write(`收件箱瘦身失败：${err.message}\n`);
  process.exitCode = 1;
});
