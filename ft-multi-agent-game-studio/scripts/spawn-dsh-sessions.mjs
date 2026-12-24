#!/usr/bin/env node
/**
 * spawn-dsh-sessions.mjs — 零依赖 FT 工作室 DSH 侧全员会话一键批量拉起工具（Node 18+）。
 *
 * 对齐 Antigravity 侧 spawn-studio-sessions.mjs，经本机 dsh web 原生 RPC（127.0.0.1:3080）：
 * 1. 解析 SimpleFileBrain/Agent_Inbox/README.md（或 <Project>/SimpleFileBrain/Agent_Inbox/README.md）
 *    中的 DSH 平台角色表（传 --all-platforms 或 --roles 可覆盖，支持全 DSH 工作室）。
 * 2. 经 Cookie 换票调用 session/list 幂等去重，已存在角色直接跳过绝不重复建壳。
 * 3. 调用 workspace/create + session/create + session/rename 创建 DSH Web 侧边栏原生可见 standard 会话；
 *    默认安全静默建壳（0 Token），传 --start R1,R2 或 --start-all 发送上岗口令，--model 绑定模型。
 * 4. 本机未运行 dsh web 或缺少令牌时优雅降级为 manual-fallback 输出上岗口令 JSON 清单。
 */

import crypto from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const DEFAULT_DSH_URL = 'http://127.0.0.1:3080';

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    projectName: '',
    rolesFilter: null,
    allPlatforms: false,
    startRoles: new Set(),
    startAll: false,
    model: '',
    dshUrl: (process.env.DSH_PROXY_TARGET || DEFAULT_DSH_URL).replace(/\/+$/, ''),
    dshToken: '',
    dshTokenFile: '',
    includeSelf: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    const next = argv[i + 1];
    if (tok === '--target' && next) { parsed.targetDirectory = path.resolve(next); i += 1; }
    else if (tok === '--project' && next) { parsed.projectName = next.trim(); i += 1; }
    else if (tok === '--roles' && next) { parsed.rolesFilter = next.split(',').map((s) => s.trim()).filter(Boolean); i += 1; }
    else if (tok === '--all-platforms') { parsed.allPlatforms = true; }
    else if (tok === '--start' && next) { next.split(',').map((s) => s.trim()).filter(Boolean).forEach((r) => parsed.startRoles.add(r)); i += 1; }
    else if (tok === '--start-all') { parsed.startAll = true; }
    else if (tok === '--model' && next) { parsed.model = next.trim(); i += 1; }
    else if (tok === '--dsh-url' && next) { parsed.dshUrl = next.trim().replace(/\/+$/, ''); i += 1; }
    else if (tok === '--dsh-token' && next) { parsed.dshToken = next.trim(); i += 1; }
    else if (tok === '--dsh-token-file' && next) { parsed.dshTokenFile = path.resolve(next); i += 1; }
    else if (tok === '--include-self') { parsed.includeSelf = true; }
    else if (tok === '--dry-run') { parsed.dryRun = true; }
  }
  if (!parsed.targetDirectory) throw new Error('缺少必填参数：--target <工作室根目录>');
  return parsed;
}

async function loadRolesFromInboxReadme(targetDirectory, projectName = '') {
  const candidates = projectName
    ? [
        path.join(targetDirectory, projectName, 'SimpleFileBrain', 'Agent_Inbox', 'README.md'),
        path.join(targetDirectory, `SimpleFileBrain_${projectName}`, 'Agent_Inbox', 'README.md'),
      ]
    : [path.join(targetDirectory, 'SimpleFileBrain', 'Agent_Inbox', 'README.md')];
  const readmePath = candidates.find((p) => existsSync(p)) || candidates[0];
  if (!existsSync(readmePath)) throw new Error(`未找到角色总线协议文件：${readmePath}`);

  const markdown = await readFile(readmePath, 'utf8');
  const roles = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 4 || cells[0].startsWith('---') || /Role ID|角色 ID/i.test(cells[0])) continue;
    const roleId = cells[0].replace(/`/g, '').trim();
    if (!roleId) continue;
    const hasPlatform = cells.length >= 5;
    roles.push({
      id: roleId,
      label: cells[1].trim(),
      platform: hasPlatform ? cells[2].trim() : 'DSH',
      inboxFile: (hasPlatform ? cells[3] : cells[2]).replace(/`/g, '').trim(),
      syncFile: (hasPlatform ? cells[4] : cells[3]).replace(/`/g, '').trim(),
    });
  }
  if (roles.length === 0) throw new Error(`未能从 ${readmePath} 解析出任何角色行`);
  return { readmePath, roles };
}

function buildRoleOnboardingPrompt(role, projectName = '') {
  if (projectName) {
    const brainRel = `${projectName}/SimpleFileBrain`;
    return `你好！你是子项目「${projectName}」专职「${role.label}」（角色 ID：${role.id}）。请先阅读中台 SimpleFileBrain/docsRules/（Agent工作纪律.md 与 Agent代码工程纪律.md）及本项目内嵌大脑 ${brainRel}/Readme.md、${brainRel}/Agent_Inbox/board.md 与 ${brainRel}/Human_AI_Sync_Info/${role.syncFile}，然后检查并执行 ${brainRel}/Agent_Inbox/${role.inboxFile} 中的 [DISPATCHED] 工单。跨层需求统一提报本项目 PM_Ops_${projectName} 转中台 SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md 排优分单。`;
  }
  return `你好！你是本工作室专职「${role.label}」（角色 ID：${role.id}）。请先按顺序阅读 SimpleFileBrain/Readme.txt、SimpleFileBrain/docsRules/、SimpleFileBrain/Agent_Inbox/board.md 与 SimpleFileBrain/Human_AI_Sync_Info/${role.syncFile}，然后检查并执行 SimpleFileBrain/Agent_Inbox/${role.inboxFile} 中的 [DISPATCHED] 工单；完工后回写 ${role.inboxFile} 为 [DONE]、更新同步档案并向 inbox-PM_Ops.md 汇报验收。`;
}

function resolveWorkspaceDir(targetDirectory, projectName) {
  if (projectName) {
    const projDir = path.join(targetDirectory, projectName);
    if (existsSync(projDir) && statSync(projDir).isDirectory()) return projDir;
  }
  return targetDirectory;
}

async function resolveDshToken(config) {
  if (config.dshToken) return { token: config.dshToken, source: 'cli-arg' };
  const envToken = String(process.env.DSH_PROXY_DSH_TOKEN || '').trim();
  if (envToken) return { token: envToken, source: 'env:DSH_PROXY_DSH_TOKEN' };
  const fileCandidates = [
    config.dshTokenFile,
    path.join(config.targetDirectory, 'dsh-remote', 'proxy', 'dsh_token.txt'),
    path.resolve(config.targetDirectory, '..', 'dsh-remote', 'proxy', 'dsh_token.txt'),
  ].filter(Boolean);
  for (const cand of fileCandidates) {
    if (!existsSync(cand)) continue;
    const content = (await readFile(cand, 'utf8')).trim();
    if (content) return { token: content, source: cand };
  }
  return { token: '', source: '' };
}

function normalizePathKey(p) {
  const resolved = path.resolve(String(p || '')).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function createDshRpcClient(dshUrl, token) {
  let cachedCookie = '';

  async function ensureCookie(forceRefresh = false) {
    if (cachedCookie && !forceRefresh) return cachedCookie;
    const res = await fetch(`${dshUrl}/?token=${encodeURIComponent(token)}`, { method: 'GET', redirect: 'manual' });
    const pair = (res.headers.get('set-cookie') || '').split(';')[0].trim();
    if ((res.status === 303 || res.status === 302 || res.status === 200) && pair) {
      cachedCookie = pair;
      return cachedCookie;
    }
    throw new Error(`DSH Web 换票失败（HTTP ${res.status}），请检查 dsh_token 是否为当前运行实例令牌`);
  }

  async function callRpc(method, args = {}, retried = false) {
    const cookie = await ensureCookie(retried);
    const rpcId = `spawn_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const res = await fetch(`${dshUrl}/api/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } }),
    });
    if (res.status === 401 && !retried) {
      cachedCookie = '';
      return callRpc(method, args, true);
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (parseErr) {
      throw new Error(`DSH Web RPC ${method} 响应非 JSON（HTTP ${res.status}）：${parseErr.message}`);
    }
    if (!res.ok || !json || !json.result) throw new Error(`DSH Web RPC ${method} HTTP ${res.status}: ${text.slice(0, 200)}`);
    if (!json.result.ok) {
      const rerr = json.result.error || {};
      throw new Error(String(rerr.message || rerr.code || `DSH Web RPC ${method} 失败`));
    }
    return json.result.value;
  }

  return { ensureCookie, callRpc };
}

function findExistingDshSessionForRole(sessions, role, workspaceDir) {
  const wsKey = normalizePathKey(workspaceDir);
  const roleIdLow = role.id.toLowerCase();
  const labelLow = role.label.toLowerCase();
  const taggedId = `_${roleIdLow}_`;
  const taggedLabel = `_${labelLow}_`;
  const boundaryRe = new RegExp(`(^|[^a-z0-9])${roleIdLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');

  for (const item of sessions) {
    if (!item || item.archived) continue;
    const itemId = String(item.sessionId || item.id || '').trim();
    if (!itemId) continue;
    const projVals = (item.projections && item.projections.values) || {};
    const title = String(item.title || projVals.title || '').trim();
    const titleLow = title.toLowerCase();
    const itemCwd = item.workspacePath || item.cwd || projVals.workingDirectory || (item.workspace && item.workspace.path) || '';
    const sameWorkspace = !itemCwd || normalizePathKey(itemCwd) === wsKey;
    if (titleLow && (titleLow.includes(taggedId) || boundaryRe.test(title))) {
      return { sessionId: itemId, title, workspaceId: item.workspaceId || '' };
    }
    if (sameWorkspace && titleLow && (titleLow === labelLow || titleLow.includes(taggedLabel))) {
      return { sessionId: itemId, title, workspaceId: item.workspaceId || '' };
    }
  }
  return null;
}

async function resolveModelSelection(client, rawModel) {
  const s = String(rawModel || '').trim();
  if (!s || s === 'dsh-default' || s === 'dsh-web') return null;
  const sep = s.indexOf('::');
  if (sep > 0) return { provider: s.slice(0, sep).trim(), model: s.slice(sep + 2).trim() };
  const cat = await client.callRpc('session/modelCatalog', {});
  for (const g of (Array.isArray(cat && cat.groups) ? cat.groups : [])) {
    if (!g || !g.id || !Array.isArray(g.models)) continue;
    for (const m of g.models) {
      if (m && (m.id === s || m.name === s)) return { provider: String(g.id), model: String(m.id) };
    }
  }
  return (cat && cat.default && cat.default.provider) ? { provider: String(cat.default.provider), model: s } : null;
}

async function runSpawner() {
  const config = parseArguments(process.argv.slice(2));
  const { roles: allRoles } = await loadRolesFromInboxReadme(config.targetDirectory, config.projectName);
  const workspaceDir = resolveWorkspaceDir(config.targetDirectory, config.projectName);
  const selectedRoles = allRoles.filter((role) => {
    if (config.rolesFilter) return config.rolesFilter.includes(role.id);
    if (!config.includeSelf && role.id === 'PM' && !config.allPlatforms) return false;
    return config.allPlatforms || /dsh/i.test(role.platform);
  });
  const skippedOtherPlatforms = allRoles
    .filter((r) => !selectedRoles.some((s) => s.id === r.id))
    .map((r) => ({ roleId: r.id, platform: r.platform }));

  const emitFallback = (reason) => {
    const rolesPlan = selectedRoles.map((role) => ({
      roleId: role.id,
      title: `_${role.id}_ ${role.label}`,
      platform: role.platform,
      workspaceDir,
      prompt: buildRoleOnboardingPrompt(role, config.projectName),
    }));
    process.stdout.write(`${JSON.stringify({
      mode: 'manual-fallback',
      dshUrl: config.dshUrl,
      workspaceDir,
      dryRun: config.dryRun,
      reason,
      processedCount: rolesPlan.length,
      roles: rolesPlan,
      skippedOtherPlatforms,
    }, null, 2)}\n`);
  };

  const tokenInfo = await resolveDshToken(config);
  if (!tokenInfo.token) {
    emitFallback('未找到 dsh web 令牌（请传 --dsh-token / --dsh-token-file 或设置 DSH_PROXY_DSH_TOKEN），已降级输出上岗口令清单');
    return;
  }

  const client = createDshRpcClient(config.dshUrl, tokenInfo.token);
  let existingSessions = [];
  try {
    await client.ensureCookie(false);
    const listVal = await client.callRpc('session/list', { _request: {} });
    existingSessions = Array.isArray(listVal && listVal.items) ? listVal.items : [];
  } catch (connErr) {
    emitFallback(`无法连接 dsh web (${config.dshUrl})：${connErr.message}，已降级输出上岗口令清单`);
    return;
  }

  let workspaceId = '';
  let modelSelection = null;
  if (!config.dryRun && selectedRoles.some((r) => !findExistingDshSessionForRole(existingSessions, r, workspaceDir))) {
    const wsVal = await client.callRpc('workspace/create', { request: { path: workspaceDir } });
    workspaceId = String(wsVal && wsVal.workspace && wsVal.workspace.workspaceId || '').trim();
    if (!workspaceId) throw new Error(`DSH Web workspace/create 未返回 workspaceId（path=${workspaceDir}）`);
    if (config.model) modelSelection = await resolveModelSelection(client, config.model);
  }

  const results = [];
  for (const role of selectedRoles) {
    const title = `_${role.id}_ ${role.label}`;
    const shouldStart = config.startAll || config.startRoles.has(role.id);
    const existing = findExistingDshSessionForRole(existingSessions, role, workspaceDir);
    if (existing) {
      results.push({ roleId: role.id, title: existing.title || title, status: 'skipped-already-exists', sessionId: existing.sessionId });
      continue;
    }
    if (config.dryRun) {
      results.push({ roleId: role.id, title, status: shouldStart ? 'planned-create-and-start' : 'planned-create-idle', workspaceDir, model: config.model || 'dsh-default' });
      continue;
    }
    const created = await client.callRpc('session/create', { request: { workspaceId } });
    const sessionId = String(created && created.sessionId || '').trim();
    if (!sessionId) throw new Error(`DSH Web session/create 未返回 sessionId（role=${role.id}）`);
    const renamed = await client.callRpc('session/rename', { request: { sessionId, title } });
    const finalTitle = (renamed && renamed.title) ? String(renamed.title) : title;
    let appliedModel = 'dsh-default';
    if (modelSelection) {
      await client.callRpc('session/selectModel', { request: { sessionId, provider: modelSelection.provider, model: modelSelection.model } });
      appliedModel = `${modelSelection.provider}::${modelSelection.model}`;
    }
    if (shouldStart) {
      await client.callRpc('session/prompt', {
        request: { requestId: `spawn_${crypto.randomUUID()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: buildRoleOnboardingPrompt(role, config.projectName) }] },
      });
    }
    results.push({ roleId: role.id, title: finalTitle, status: shouldStart ? 'created-and-started' : 'created-idle', sessionId, workspaceId, model: appliedModel });
  }

  process.stdout.write(`${JSON.stringify({
    mode: 'dsh-web-rpc',
    dshUrl: config.dshUrl,
    workspaceDir,
    workspaceId: workspaceId || '(dry-run-or-existing)',
    dryRun: config.dryRun,
    processedCount: results.length,
    results,
    skippedOtherPlatforms,
  }, null, 2)}\n`);
}

runSpawner().catch((error) => {
  process.stderr.write(`批量拉起 DSH 工作室会话失败：${error.message}\n`);
  process.exitCode = 1;
});
