#!/usr/bin/env node
/**
 * wait-and-wake.mjs — 通用定时条件巡检唤醒程序（纯 Node.js ESM，零外部依赖）。
 * 默认每 5s 检查一次、最长等待 5 分钟（300s），满足全部指定条件后自动执行
 * `start-driver`（原子写 auto-driver-command.json 并验消费回执）或
 * `wake-agent`（调用同目录 notify-agent.mjs），支持 --detached / --list / --cancel / --dry-run。
 */

import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SCRIPT_PATH = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_PATH);
const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const splitCsv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function atomicWriteText(filePath, content) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmpPath, content, 'utf8');
  for (let n = 1; n <= 6; n += 1) {
    try { await rename(tmpPath, filePath); return; } catch (err) {
      if (n < 6 && err && RETRY_CODES.has(err.code)) { await sleep(20 * n); continue; }
      await unlink(tmpPath).catch((uErr) => { if (uErr && uErr.code !== 'ENOENT') process.stderr.write(`[wait-and-wake] tmp cleanup failed: ${uErr.message}\n`); });
      throw err;
    }
  }
}

export async function ensureGitignoreForStateDir(studioRoot, stateDir) {
  const brainDir = path.join(studioRoot, 'SimpleFileBrain');
  const gitignorePath = path.join(brainDir, '.gitignore');
  if (!fs.existsSync(gitignorePath)) return;
  const rel = path.relative(brainDir, stateDir).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
  const rule = rel.startsWith('Agent_Inbox/tmp') ? 'Agent_Inbox/tmp/' : `${rel.replace(/\/+$/, '')}/`;
  const raw = await readFile(gitignorePath, 'utf8');
  if (raw.split(/\r?\n/).some((ln) => ln.trim() === rule || ln.trim() === 'Agent_Inbox/tmp/')) return;
  await atomicWriteText(gitignorePath, `${raw.replace(/\s*$/, '')}\n${rule}\n`);
}

export function resolveStudioRoot(explicitTarget) {
  if (explicitTarget) return path.resolve(explicitTarget);
  let cur = path.resolve(process.cwd());
  for (let i = 0; i < 6; i += 1) {
    if (fs.existsSync(path.join(cur, 'SimpleFileBrain', 'Agent_Inbox'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return path.resolve(process.cwd());
}

const STR_FLAGS = {
  '--target': 'target', '--state-dir': 'stateDir', '--watch-id': 'watchId', '--cancel': 'cancelId',
  '--ticket-file': 'ticketFile', '--action': 'action', '--project': 'project', '--mission': 'mission',
  '--mode': 'mode', '--initiator': 'initiator', '--role': 'role', '--to': 'role', '--message': 'message',
  '--md': 'mdPath', '--conversation': 'conversation', '--notify-script': 'notifyScript', '--on-timeout-inbox': 'onTimeoutInbox',
};
const NUM_FLAGS = { '--interval': 'intervalSec', '--max-wait': 'maxWaitSec', '--confirm-sec': 'confirmSec', '--max-conc': 'maxConc' };
const CSV_FLAGS = { '--wait-slot-idle': 'waitSlotIdle', '--wait-ticket-done': 'waitTicketDone', '--tickets': 'tickets', '--roles': 'roles' };
const ARR_FLAGS = { '--wait-file': 'waitFiles', '--wait-git-clean': 'waitGitClean' };

export function parseArgs(argv) {
  const cfg = {
    target: '', stateDir: '', watchId: '', cancelId: '', intervalSec: 5, maxWaitSec: 300, confirmSec: 8,
    waitSlotIdle: [], waitTicketDone: [], waitFiles: [], waitGitClean: [], ticketFile: '',
    action: '', project: '', tickets: [], roles: [], mission: '', mode: 'day', maxConc: 1,
    initiator: 'PM', role: '', message: '', mdPath: '', conversation: '', notifyScript: '',
    onTimeoutInbox: '', detached: false, list: false, dryRun: false, help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    if (t === '--help' || t === '-h') cfg.help = true;
    else if (t === '--detached') cfg.detached = true;
    else if (t === '--list') cfg.list = true;
    else if (t === '--dry-run') cfg.dryRun = true;
    else if (t === '--json') continue;
    else if (STR_FLAGS[t] || NUM_FLAGS[t] || CSV_FLAGS[t] || ARR_FLAGS[t]) {
      if (i + 1 >= argv.length) throw new Error(`参数 ${t} 缺少值`);
      const v = argv[++i];
      if (STR_FLAGS[t]) cfg[STR_FLAGS[t]] = t === '--mission' || t === '--message' ? v : v.trim();
      else if (NUM_FLAGS[t]) cfg[NUM_FLAGS[t]] = Number(v);
      else if (CSV_FLAGS[t]) cfg[CSV_FLAGS[t]].push(...splitCsv(v));
      else cfg[ARR_FLAGS[t]].push(v.trim());
    } else {
      throw new Error(`未知参数：${t}`);
    }
  }
  cfg.studioRoot = resolveStudioRoot(cfg.target);
  cfg.resolvedStateDir = cfg.stateDir ? path.resolve(cfg.stateDir) : path.join(cfg.studioRoot, 'SimpleFileBrain', 'Agent_Inbox', 'tmp', 'wait-and-wake');
  if (!Number.isFinite(cfg.intervalSec) || cfg.intervalSec < 0.02) throw new Error('--interval 须 >= 0.02 秒');
  if (!Number.isFinite(cfg.maxWaitSec) || cfg.maxWaitSec < 0.05) throw new Error('--max-wait 须 >= 0.05 秒');
  if (!Number.isFinite(cfg.confirmSec) || cfg.confirmSec < 0) throw new Error('--confirm-sec 须 >= 0 秒');
  cfg.maxConc = Math.max(1, Math.min(4, Math.floor(Number(cfg.maxConc) || 1)));
  return cfg;
}

const resolveInboxDir = (studioRoot, project) => {
  const p = String(project || '').trim();
  return !p || p.toLowerCase() === 'core' ? path.join(studioRoot, 'SimpleFileBrain', 'Agent_Inbox') : path.join(studioRoot, p, 'SimpleFileBrain', 'Agent_Inbox');
};

async function checkSlotIdle(studioRoot, slotName) {
  const statePath = path.join(resolveInboxDir(studioRoot, slotName), 'auto-driver-state.json');
  if (!fs.existsSync(statePath)) return { type: 'slot-idle', target: slotName, met: true, detail: 'state-missing' };
  try {
    const data = JSON.parse(await readFile(statePath, 'utf8'));
    const active = Array.isArray(data.activeDispatches) ? data.activeDispatches.length : 0;
    return { type: 'slot-idle', target: slotName, met: data.status !== 'RUNNING' && active === 0, detail: `${data.status || 'UNKNOWN'}/active=${active}` };
  } catch (err) {
    return { type: 'slot-idle', target: slotName, met: false, detail: `read-error:${err.message}` };
  }
}

async function collectTicketFiles(studioRoot, project, explicitFile) {
  const files = [];
  if (explicitFile) files.push(path.isAbsolute(explicitFile) ? explicitFile : path.resolve(studioRoot, explicitFile));
  const dirs = [path.join(studioRoot, 'SimpleFileBrain', 'Agent_Inbox')];
  if (project && project.toLowerCase() !== 'core') dirs.push(resolveInboxDir(studioRoot, project));
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const n of await readdir(dir)) if (/^inbox-.*\.md$/i.test(n)) files.push(path.join(dir, n));
  }
  const agentsDir = path.join(studioRoot, 'SimpleFileBrain', 'Human_AI_Sync_Info', 'agents');
  if (fs.existsSync(agentsDir)) {
    for (const rd of await readdir(agentsDir)) {
      const fullRd = path.join(agentsDir, rd);
      const st = await stat(fullRd).catch((err) => ({ isDirectory: () => false, errCode: err.code }));
      if (!st.isDirectory()) continue;
      for (const m of await readdir(fullRd)) if (m.endsWith('.md')) files.push(path.join(fullRd, m));
    }
  }
  return [...new Set(files)];
}

async function checkTicketDone(studioRoot, project, ticketId, explicitFile) {
  const tid = escapeRe(ticketId);
  const inboxRe = new RegExp(`^###\\s*\\[DONE\\]\\s+${tid}\\b`, 'm');
  const titleRe = new RegExp(`^#\\s*工单[：:]\\s*\`?${tid}\`?`, 'm');
  const statusRe = /^-\s*\*\*status\*\*[：:]\s*`?\[DONE\]`?/im;
  for (const fp of await collectTicketFiles(studioRoot, project, explicitFile)) {
    try {
      const txt = await readFile(fp, 'utf8');
      if (inboxRe.test(txt) || (titleRe.test(txt) && statusRe.test(txt))) {
        return { type: 'ticket-done', target: ticketId, met: true, detail: path.relative(studioRoot, fp) };
      }
    } catch (err) {
      if (err && err.code !== 'ENOENT') process.stderr.write(`[wait-and-wake] read ${fp} skipped: ${err.message}\n`);
    }
  }
  return { type: 'ticket-done', target: ticketId, met: false, detail: 'not-done' };
}

async function checkFileReady(studioRoot, filePath) {
  const full = path.isAbsolute(filePath) ? filePath : path.resolve(studioRoot, filePath);
  try {
    const st = await stat(full);
    return { type: 'file', target: filePath, met: st.isFile() && st.size > 0, detail: `size=${st.size}` };
  } catch (err) {
    return { type: 'file', target: filePath, met: false, detail: err.code || err.message };
  }
}

async function checkGitClean(studioRoot, repoPath) {
  const full = path.isAbsolute(repoPath) ? repoPath : path.resolve(studioRoot, repoPath);
  try {
    const { stdout } = await execFileAsync('git', ['-C', full, 'status', '--porcelain'], { timeout: 5000, windowsHide: true, encoding: 'utf8' });
    const dirty = stdout.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    return { type: 'git-clean', target: repoPath, met: dirty === 0, detail: `dirty=${dirty}` };
  } catch (err) {
    return { type: 'git-clean', target: repoPath, met: false, detail: `git-err:${err.message}` };
  }
}

export async function evaluateConditions(cfg) {
  const checks = [];
  for (const s of cfg.waitSlotIdle) checks.push(await checkSlotIdle(cfg.studioRoot, s));
  for (const t of cfg.waitTicketDone) checks.push(await checkTicketDone(cfg.studioRoot, cfg.project, t, cfg.ticketFile));
  for (const f of cfg.waitFiles) checks.push(await checkFileReady(cfg.studioRoot, f));
  for (const r of cfg.waitGitClean) checks.push(await checkGitClean(cfg.studioRoot, r));
  return { allMet: checks.length > 0 && checks.every((c) => c.met), checks };
}

function buildPlannedAction(cfg) {
  if (cfg.action === 'start-driver') {
    const proj = cfg.project && cfg.project.toLowerCase() !== 'core' ? cfg.project : '';
    const commandFile = path.join(resolveInboxDir(cfg.studioRoot, proj), 'auto-driver-command.json');
    return {
      action: 'start-driver', commandFile,
      payload: {
        cmdId: `cmd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        createdAt: Date.now(), action: 'START', project: proj, initiator: cfg.initiator || 'PM',
        mission: cfg.mission || `wait-and-wake 自动点火 (${proj || 'core'})`,
        mode: cfg.mode === 'night' ? 'night' : 'day', priorityFilter: 'ALL',
        ticketIds: cfg.tickets, roles: cfg.roles, maxConcurrency: cfg.maxConc,
      },
    };
  }
  if (cfg.action === 'wake-agent') {
    const script = cfg.notifyScript ? path.resolve(cfg.notifyScript) : path.join(SCRIPT_DIR, 'notify-agent.mjs');
    const args = [script, '--target', cfg.studioRoot, '--to', cfg.role, '--async'];
    if (cfg.tickets[0]) args.push('--ticket', cfg.tickets[0]);
    if (cfg.conversation) args.push('--conversation', cfg.conversation);
    const md = cfg.mdPath || (cfg.project && cfg.project.toLowerCase() !== 'core'
      ? path.join(cfg.project, 'SimpleFileBrain', 'Agent_Inbox', `inbox-${cfg.role}.md`) : '');
    if (md) args.push('--md', md);
    return { action: 'wake-agent', script, role: cfg.role, project: cfg.project, message: cfg.message, args };
  }
  throw new Error(`不支持的 --action：${cfg.action}`);
}

async function executeAction(cfg) {
  const plan = buildPlannedAction(cfg);
  if (plan.action === 'start-driver') {
    await atomicWriteText(plan.commandFile, `${JSON.stringify(plan.payload, null, 2)}\n`);
    const deadline = Date.now() + Math.round(cfg.confirmSec * 1000);
    let receipt = { consumed: false, consumedAt: 0, result: null };
    while (Date.now() <= deadline) {
      try {
        const cur = JSON.parse(await readFile(plan.commandFile, 'utf8'));
        if (cur && cur.cmdId === plan.payload.cmdId && cur.consumedAt) {
          receipt = { consumed: true, consumedAt: cur.consumedAt, result: cur.result || null };
          break;
        }
      } catch (err) { receipt.lastReadError = err.message; }
      if (Date.now() >= deadline) break;
      await sleep(Math.min(250, Math.max(40, deadline - Date.now())));
    }
    return { action: 'start-driver', cmdId: plan.payload.cmdId, commandFile: plan.commandFile, receipt };
  }
  const env = Object.assign({}, process.env);
  if (cfg.message) env.FT_WAKE_MESSAGE = cfg.message;
  const { stdout, stderr } = await execFileAsync(process.execPath, plan.args, { cwd: cfg.studioRoot, env, timeout: 15000, windowsHide: true, encoding: 'utf8' });
  let output;
  try { output = JSON.parse(stdout.trim()); } catch (err) { output = { raw: stdout.trim(), parseNote: err.message }; }
  return { action: 'wake-agent', role: cfg.role, output, stderr: stderr.trim() };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (err) { return Boolean(err && err.code === 'EPERM'); }
}

async function appendTimeoutInbox(inboxPath, studioRoot, watchId, detail) {
  const full = path.isAbsolute(inboxPath) ? inboxPath : path.resolve(studioRoot, inboxPath);
  const prev = fs.existsSync(full) ? await readFile(full, 'utf8') : '# 收件箱\n';
  if (prev.includes(watchId)) return false;
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const block = `\n### [INFO] ${watchId} | wait-and-wake 等待超时未触发\n- **from**: wait-and-wake\n- **created**: ${nowStr}\n- **detail**: ${detail}\n`;
  await atomicWriteText(full, `${prev.replace(/\s*$/, '')}\n${block}`);
  return true;
}

async function handleList(cfg) {
  const watches = [];
  if (fs.existsSync(cfg.resolvedStateDir)) {
    for (const n of (await readdir(cfg.resolvedStateDir)).filter((f) => f.endsWith('.json')).sort()) {
      try {
        const rec = JSON.parse(await readFile(path.join(cfg.resolvedStateDir, n), 'utf8'));
        watches.push(Object.assign(rec, { alive: isPidAlive(rec.pid) }));
      } catch (err) {
        watches.push({ file: n, status: 'CORRUPT', error: err.message });
      }
    }
  }
  return { ok: true, stateDir: cfg.resolvedStateDir, count: watches.length, watches };
}

async function handleCancel(cfg) {
  const stateFile = path.join(cfg.resolvedStateDir, `${cfg.cancelId}.json`);
  if (!fs.existsSync(stateFile)) throw new Error(`未找到守候任务：${cfg.cancelId}`);
  const rec = JSON.parse(await readFile(stateFile, 'utf8'));
  let terminated = false;
  if (isPidAlive(rec.pid) && rec.pid !== process.pid) {
    try { process.kill(rec.pid, 'SIGTERM'); terminated = true; } catch (err) {
      if (!err || err.code !== 'ESRCH') throw err;
    }
  }
  await atomicWriteText(stateFile, `${JSON.stringify(Object.assign({}, rec, { status: 'CANCELLED', cancelledAt: Date.now(), updatedAt: Date.now() }), null, 2)}\n`);
  return { ok: true, watchId: cfg.cancelId, status: 'CANCELLED', pid: rec.pid || 0, terminated, stateFile };
}

export async function runCli(argv) {
  const cfg = parseArgs(argv);
  if (cfg.help) {
    process.stdout.write('用法: node wait-and-wake.mjs --wait-slot-idle <core|prj> [--wait-ticket-done <id>] [--wait-file <p>] [--wait-git-clean <repo>] --action <start-driver|wake-agent> [--interval 5] [--max-wait 300] [--detached] [--list] [--cancel <id>] [--dry-run]\n');
    return 0;
  }
  if (cfg.list) { process.stdout.write(`${JSON.stringify(await handleList(cfg), null, 2)}\n`); return 0; }
  if (cfg.cancelId) { process.stdout.write(`${JSON.stringify(await handleCancel(cfg), null, 2)}\n`); return 0; }
  if (!cfg.waitSlotIdle.length && !cfg.waitTicketDone.length && !cfg.waitFiles.length && !cfg.waitGitClean.length) {
    throw new Error('至少指定一个等待条件（--wait-slot-idle / --wait-ticket-done / --wait-file / --wait-git-clean）');
  }
  if (cfg.action !== 'start-driver' && cfg.action !== 'wake-agent') throw new Error('必须指定 --action start-driver 或 --action wake-agent');
  if (cfg.action === 'wake-agent' && !cfg.role) throw new Error('--action wake-agent 必须指定 --role <roleId>');
  if (cfg.dryRun) {
    const evalRes = await evaluateConditions(cfg);
    process.stdout.write(`${JSON.stringify({ ok: true, dryRun: true, allMet: evalRes.allMet, conditions: evalRes.checks, plannedAction: buildPlannedAction(cfg) }, null, 2)}\n`);
    return 0;
  }

  const watchId = cfg.watchId || `ww_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const stateFile = path.join(cfg.resolvedStateDir, `${watchId}.json`);
  await mkdir(cfg.resolvedStateDir, { recursive: true });
  await ensureGitignoreForStateDir(cfg.studioRoot, cfg.resolvedStateDir);

  if (cfg.detached) {
    const childArgs = [SCRIPT_PATH];
    for (let i = 0; i < argv.length; i += 1) {
      if (argv[i] === '--detached') continue;
      if (argv[i] === '--watch-id') { i += 1; continue; }
      childArgs.push(argv[i]);
    }
    childArgs.push('--watch-id', watchId);
    const child = spawn(process.execPath, childArgs, { cwd: cfg.studioRoot, detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    if (!fs.existsSync(stateFile)) {
      await atomicWriteText(stateFile, `${JSON.stringify({ watchId, pid: child.pid, status: 'WATCHING', action: cfg.action, startedAt: Date.now(), updatedAt: Date.now(), intervalSec: cfg.intervalSec, maxWaitSec: cfg.maxWaitSec, checks: [] }, null, 2)}\n`);
    }
    process.stdout.write(`${JSON.stringify({ ok: true, watchId, pid: child.pid, stateFile, intervalSec: cfg.intervalSec, maxWaitSec: cfg.maxWaitSec }, null, 2)}\n`);
    return 0;
  }
  const startedAt = Date.now();
  const deadline = startedAt + Math.round(cfg.maxWaitSec * 1000);
  let cancelled = false;
  const onTerm = () => { cancelled = true; };
  process.once('SIGTERM', onTerm);
  process.once('SIGINT', onTerm);
  const saveState = (patch) => atomicWriteText(stateFile, `${JSON.stringify(Object.assign({ watchId, pid: process.pid, action: cfg.action, startedAt, updatedAt: Date.now(), intervalSec: cfg.intervalSec, maxWaitSec: cfg.maxWaitSec }, patch), null, 2)}\n`);
  let round = 0;
  let lastEval = { allMet: false, checks: [] };
  while (!cancelled) {
    round += 1;
    lastEval = await evaluateConditions(cfg);
    await saveState({ status: 'WATCHING', round, checks: lastEval.checks });
    if (lastEval.allMet) {
      const actionResult = await executeAction(cfg);
      const out = { ok: true, watchId, status: 'TRIGGERED', round, triggeredAt: Date.now(), checks: lastEval.checks, actionResult, stateFile };
      await saveState({ status: 'TRIGGERED', round, triggeredAt: out.triggeredAt, checks: lastEval.checks, actionResult });
      process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
      return 0;
    }
    if (Date.now() >= deadline) break;
    await sleep(Math.min(Math.round(cfg.intervalSec * 1000), Math.max(10, deadline - Date.now())));
  }
  if (cancelled) {
    await saveState({ status: 'CANCELLED', round, cancelledAt: Date.now(), checks: lastEval.checks });
    process.stdout.write(`${JSON.stringify({ ok: false, watchId, status: 'CANCELLED', round, stateFile }, null, 2)}\n`);
    return 2;
  }
  const summary = lastEval.checks.map((c) => `${c.type}:${c.target}=${c.met ? 'OK' : c.detail}`).join('; ');
  if (cfg.onTimeoutInbox) await appendTimeoutInbox(cfg.onTimeoutInbox, cfg.studioRoot, watchId, `等待 ${cfg.maxWaitSec}s 超时（${summary}）`);
  const out = { ok: false, watchId, status: 'TIMEOUT', round, timedOutAt: Date.now(), checks: lastEval.checks, stateFile };
  await saveState({ status: 'TIMEOUT', round, timedOutAt: out.timedOutAt, checks: lastEval.checks });
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) {
  runCli(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((err) => {
    process.stderr.write(`${JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })}\n`);
    process.exitCode = 1;
  });
}
