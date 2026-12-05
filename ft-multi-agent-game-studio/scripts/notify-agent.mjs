#!/usr/bin/env node
/**
 * notify-agent.mjs — 跨 Agent「写 md → 唤醒目标 Agent」波浪式协作通知脚本（Node 18+ 零依赖）。
 *
 * 机制：
 * 1. 上游 Agent 把交付说明或工单写入 SimpleFileBrain/Agent_Inbox/inbox-<RoleId>.md（及对应专题 md）；
 * 2. 调用本脚本唤醒目标角色读取目标 md 并开工：
 *    node notify-agent.mjs --target <studio-dir> --to ToolsDev [--conversation <id>] [--ticket T-20261205-016] [--async]
 * 3. 安全护栏：
 *    - 若目标会话当前正处于 RUN_STATE_RUNNING，默认拒绝重复唤醒避免并发写冲突；
 *    - 仅使用官方标准 `agy --resume <id> --mode auto -p <prompt>`；
 *    - 若未定位到已有会话或不在 agy 环境，优雅输出目标 md 路径与标准唤醒提示，不静默失败。
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    toRoleId: '',
    conversationId: '',
    ticketId: '',
    targetMdPath: '',
    asyncMode: false,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--target' && argv[index + 1]) {
      parsed.targetDirectory = path.resolve(argv[index + 1]);
      index += 1;
    } else if (token === '--to' && argv[index + 1]) {
      parsed.toRoleId = argv[index + 1].trim();
      index += 1;
    } else if (token === '--conversation' && argv[index + 1]) {
      parsed.conversationId = argv[index + 1].trim();
      index += 1;
    } else if (token === '--ticket' && argv[index + 1]) {
      parsed.ticketId = argv[index + 1].trim();
      index += 1;
    } else if (token === '--md' && argv[index + 1]) {
      parsed.targetMdPath = argv[index + 1].trim();
      index += 1;
    } else if (token === '--async') {
      parsed.asyncMode = true;
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    }
  }

  if (!parsed.targetDirectory || !parsed.toRoleId) {
    throw new Error('用法：node notify-agent.mjs --target <工作室根目录> --to <RoleId> [--conversation <id>] [--ticket <id>] [--md <path>] [--async] [--dry-run]');
  }
  return parsed;
}

async function resolveConversationByRole(roleId, explicitId) {
  const lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS || '';
  const csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
  const projectId = process.env.ANTIGRAVITY_PROJECT_ID || '';

  if (!lsAddress || !csrfToken) {
    return { conversationId: explicitId || '', runState: 'UNKNOWN', foundVia: explicitId ? 'cli-arg' : 'none' };
  }

  const headers = {
    'Content-Type': 'application/json',
    'Connect-Protocol-Version': '1',
    'x-antigravity-csrf-token': csrfToken,
  };

  if (explicitId) {
    const response = await fetch(`http://${lsAddress}/product.v1.ConversationService/GetConversation`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ conversationId: explicitId }),
    });
    if (!response.ok) {
      throw new Error(`GetConversation 失败 (HTTP ${response.status})`);
    }
    const data = await response.json();
    return {
      conversationId: data.id || explicitId,
      runState: data?.state?.runState || 'UNKNOWN',
      foundVia: 'explicit-id',
    };
  }

  const listBody = { pageSize: 100, includeArchived: false };
  if (projectId) listBody.projectId = projectId;
  const response = await fetch(`http://${lsAddress}/product.v1.ConversationService/ListConversations`, {
    method: 'POST',
    headers,
    body: JSON.stringify(listBody),
  });
  if (!response.ok) {
    throw new Error(`ListConversations 失败 (HTTP ${response.status})`);
  }
  const data = await response.json();
  const roleTag = `ft-role:${roleId}`;

  for (const conversation of data.conversations || []) {
    const metaTags = conversation?.metadata?.tags || [];
    const userTags = conversation?.annotations?.tags || [];
    const title = conversation?.annotations?.title || '';
    if (
      metaTags.includes(roleTag) ||
      userTags.includes(roleTag) ||
      title.includes(`_${roleId}_`)
    ) {
      return {
        conversationId: conversation.id,
        runState: conversation?.state?.runState || 'UNKNOWN',
        foundVia: 'conversation-service-tag',
      };
    }
  }

  return { conversationId: '', runState: 'NOT_FOUND', foundVia: 'none' };
}

async function runNotify() {
  const config = parseArguments(process.argv.slice(2));
  const defaultInbox = `SimpleFileBrain/Agent_Inbox/inbox-${config.toRoleId}.md`;
  const targetMd = config.targetMdPath || defaultInbox;
  const absoluteTargetMd = path.resolve(config.targetDirectory, targetMd);

  if (!existsSync(absoluteTargetMd)) {
    throw new Error(`目标 md 文件不存在：${absoluteTargetMd}`);
  }

  // 验证文件非空，确保已写好通知内容
  const content = await readFile(absoluteTargetMd, 'utf8');
  if (!content.trim()) {
    throw new Error(`目标 md 文件为空：${absoluteTargetMd}`);
  }

  const ticketHint = config.ticketId ? `（重点工单：${config.ticketId}）` : '';
  const wakePrompt = `【波浪协作唤醒】请你立刻阅读 ${targetMd}${ticketHint}，按其中最新 [DISPATCHED] 工单优先级顺序开工；完成后更新你的 Human_AI_Sync_Info 同步档案、回写收件箱为 [DONE] 并通知 inbox-PM.md。`;

  const resolved = await resolveConversationByRole(config.toRoleId, config.conversationId);
  if (resolved.runState === 'RUN_STATE_RUNNING') {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'skipped-busy',
          toRoleId: config.toRoleId,
          conversationId: resolved.conversationId,
          reason: '目标 Agent 当前正在执行任务，已避免并发唤醒冲突',
        },
        null,
        2
      )}\n`
    );
    return;
  }

  if (!resolved.conversationId) {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'manual-required',
          toRoleId: config.toRoleId,
          targetMd,
          reason: '未在本地 ConversationService 匹配到该角色会话 ID（可传 --conversation <id> 或先运行 spawn-studio-sessions.mjs）',
          wakePrompt,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  const agyArgs = ['--resume', resolved.conversationId, '--mode', 'auto', '-p', wakePrompt];
  if (config.dryRun) {
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'planned-notify',
          toRoleId: config.toRoleId,
          conversationId: resolved.conversationId,
          targetMd,
          command: 'agy',
          args: agyArgs,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  // 清除父级 Agent 会话环境变量，避免子进程 agy 误继承当前会话上下文
  const cleanChildEnv = Object.assign({}, process.env);
  for (const key of [
    'ANTIGRAVITY_AGENT',
    'ANTIGRAVITY_CONVERSATION_ID',
    'ANTIGRAVITY_TRAJECTORY_ID',
    'ANTIGRAVITY_SOURCE_METADATA',
    'ANTIGRAVITY_PROJECT_ID',
  ]) {
    delete cleanChildEnv[key];
  }

  if (config.asyncMode) {
    const child = spawn('agy', agyArgs, {
      cwd: config.targetDirectory,
      env: cleanChildEnv,
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    process.stdout.write(
      `${JSON.stringify(
        {
          status: 'notified-async',
          toRoleId: config.toRoleId,
          conversationId: resolved.conversationId,
          pid: child.pid,
          targetMd,
        },
        null,
        2
      )}\n`
    );
    return;
  }

  await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn('agy', agyArgs, {
      cwd: config.targetDirectory,
      env: cleanChildEnv,
      stdio: 'inherit',
    });
    child.on('error', rejectPromise);
    child.on('exit', (code) => {
      if (code === 0) resolvePromise();
      else rejectPromise(new Error(`agy exited with code ${code}`));
    });
  });

  process.stdout.write(
    `${JSON.stringify(
      {
        status: 'notified-completed',
        toRoleId: config.toRoleId,
        conversationId: resolved.conversationId,
        targetMd,
      },
      null,
      2
    )}\n`
  );
}

runNotify().catch((error) => {
  process.stderr.write(`唤醒目标 Agent 失败：${error.message}\n`);
  process.exitCode = 1;
});
