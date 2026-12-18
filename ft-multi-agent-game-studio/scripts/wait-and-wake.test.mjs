// wait-and-wake.test.mjs — 通用定时条件巡检唤醒程序全量零依赖自动化单测（node:test）

import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { atomicWriteText, evaluateConditions, parseArgs } from './wait-and-wake.mjs';

const execFileAsync = promisify(execFile);
const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const waitScript = path.join(scriptsDir, 'wait-and-wake.mjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeTempStudio(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(root, 'SimpleFileBrain', 'Agent_Inbox'), { recursive: true });
  fs.mkdirSync(path.join(root, 'SimpleFileBrain', 'Human_AI_Sync_Info', 'agents', 'ToolsDev'), { recursive: true });
  fs.writeFileSync(path.join(root, 'SimpleFileBrain', '.gitignore'), 'Agent_Inbox/auto-driver-state.json\n*.tmp\n', 'utf8');
  return root;
}

test('1. 质量门禁：wait-and-wake.mjs <= 380 行、0 空 catch、通过 node --check 且参数解析默认 5s/300s', () => {
  const src = fs.readFileSync(waitScript, 'utf8');
  const lineCount = src.split(/\r?\n/).length;
  assert.ok(lineCount <= 380, `wait-and-wake.mjs 行数 ${lineCount} 超出 380L 上限`);
  const emptyCatches = src.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g) || [];
  assert.equal(emptyCatches.length, 0, '严禁存在空 catch 块');
  execFileSync(process.execPath, ['--check', waitScript], { stdio: 'pipe' });

  const cfg = parseArgs(['--wait-slot-idle', 'core', '--action', 'start-driver']);
  assert.equal(cfg.intervalSec, 5);
  assert.equal(cfg.maxWaitSec, 300);
  assert.deepEqual(cfg.waitSlotIdle, ['core']);
});

test('2. --wait-slot-idle + --action start-driver：槽位从 RUNNING 转空闲后原子写入指令并校验消费回执', async () => {
  const root = makeTempStudio('ww-slot-');
  const inboxDir = path.join(root, 'SimpleFileBrain', 'Agent_Inbox');
  const statePath = path.join(inboxDir, 'auto-driver-state.json');
  const cmdPath = path.join(inboxDir, 'auto-driver-command.json');
  fs.writeFileSync(statePath, JSON.stringify({
    status: 'RUNNING',
    activeDispatches: [{ roleId: 'ToolsDev', ticketId: 'T-1' }],
  }), 'utf8');

  try {
    const childPromise = execFileAsync(process.execPath, [
      waitScript,
      '--target', root,
      '--wait-slot-idle', 'core',
      '--action', 'start-driver',
      '--project', 'core',
      '--tickets', 'T-NEXT-001,T-NEXT-002',
      '--mission', '夜班续跑测试',
      '--mode', 'night',
      '--max-conc', '2',
      '--initiator', 'PM_Ops',
      '--interval', '0.05',
      '--max-wait', '4',
      '--confirm-sec', '1.5',
    ], { encoding: 'utf8', windowsHide: true });

    // 180ms 后模拟槽位空闲
    await sleep(180);
    await atomicWriteText(statePath, JSON.stringify({ status: 'STOPPED_BY_HUMAN', activeDispatches: [] }));

    // 模拟 dsh-remote 消费 auto-driver-command.json 并回写 consumedAt + result.ok
    for (let i = 0; i < 40; i += 1) {
      if (fs.existsSync(cmdPath)) {
        const cmd = JSON.parse(fs.readFileSync(cmdPath, 'utf8'));
        if (cmd.cmdId && !cmd.consumedAt) {
          cmd.consumedAt = Date.now();
          cmd.result = { ok: true, action: 'START', runId: 'ad_mock_01', status: 'RUNNING' };
          await atomicWriteText(cmdPath, JSON.stringify(cmd, null, 2));
          break;
        }
      }
      await sleep(50);
    }

    const { stdout } = await childPromise;
    const res = JSON.parse(stdout);
    assert.equal(res.ok, true);
    assert.equal(res.status, 'TRIGGERED');
    assert.equal(res.actionResult.action, 'start-driver');
    assert.equal(res.actionResult.receipt.consumed, true);
    assert.equal(res.actionResult.receipt.result.ok, true);
    assert.equal(res.actionResult.receipt.result.runId, 'ad_mock_01');

    const writtenCmd = JSON.parse(fs.readFileSync(cmdPath, 'utf8'));
    assert.deepEqual(writtenCmd.ticketIds, ['T-NEXT-001', 'T-NEXT-002']);
    assert.equal(writtenCmd.mode, 'night');
    assert.equal(writtenCmd.maxConcurrency, 2);
    assert.equal(writtenCmd.initiator, 'PM_Ops');

    // 验证自动写入 SimpleFileBrain/.gitignore 防污染 Git
    const gi = fs.readFileSync(path.join(root, 'SimpleFileBrain', '.gitignore'), 'utf8');
    assert.ok(gi.includes('Agent_Inbox/tmp/'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('3. 组合条件（--wait-ticket-done + --wait-file + --wait-git-clean）+ --action wake-agent', async () => {
  const root = makeTempStudio('ww-combo-');
  const repoDir = path.join(root, 'DemoRepo');
  fs.mkdirSync(repoDir, { recursive: true });
  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: repoDir, stdio: 'pipe' });
  fs.writeFileSync(path.join(repoDir, 'a.txt'), 'init\n', 'utf8');
  execFileSync('git', ['add', 'a.txt'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: repoDir, stdio: 'pipe' });
  // 先制造脏文件
  fs.writeFileSync(path.join(repoDir, 'dirty.txt'), 'temp\n', 'utf8');

  const inboxFile = path.join(root, 'SimpleFileBrain', 'Agent_Inbox', 'inbox-ToolsDev.md');
  fs.writeFileSync(inboxFile, '### [DISPATCHED] T-20261218-999 | 联调测试\n- **to**: ToolsDev\n', 'utf8');
  const readyFile = path.join(root, 'artifact.ok');
  fs.writeFileSync(readyFile, '', 'utf8'); // 0 字节不满足

  // Mock notify-agent.mjs
  const mockNotify = path.join(root, 'mock-notify.mjs');
  const notifyLog = path.join(root, 'notify-called.json');
  fs.writeFileSync(mockNotify, [
    'import fs from "node:fs";',
    `fs.writeFileSync(${JSON.stringify(notifyLog)}, JSON.stringify({ argv: process.argv.slice(2), msg: process.env.FT_WAKE_MESSAGE || "" }));`,
    'process.stdout.write(JSON.stringify({ status: "notified-async", ok: true }) + "\\n");',
  ].join('\n'), 'utf8');

  try {
    const runPromise = execFileAsync(process.execPath, [
      waitScript,
      '--target', root,
      '--wait-ticket-done', 'T-20261218-999',
      '--wait-file', 'artifact.ok',
      '--wait-git-clean', 'DemoRepo',
      '--action', 'wake-agent',
      '--role', 'PM_Ops',
      '--tickets', 'T-20261218-999',
      '--message', '三项条件已全满足，请验收',
      '--notify-script', mockNotify,
      '--interval', '0.06',
      '--max-wait', '6',
    ], { encoding: 'utf8', windowsHide: true });

    await sleep(160);
    // 依次满足 3 个条件
    fs.writeFileSync(readyFile, 'READY_CONTENT\n', 'utf8');
    fs.unlinkSync(path.join(repoDir, 'dirty.txt'));
    await sleep(100);
    await atomicWriteText(inboxFile, '### [DONE] T-20261218-999 | 联调测试\n- **to**: ToolsDev\n');

    const { stdout } = await runPromise;
    const res = JSON.parse(stdout);
    assert.equal(res.ok, true);
    assert.equal(res.status, 'TRIGGERED');
    assert.equal(res.checks.length, 3);
    assert.ok(res.checks.every((c) => c.met));
    assert.equal(res.actionResult.action, 'wake-agent');
    assert.equal(res.actionResult.output.status, 'notified-async');

    const called = JSON.parse(fs.readFileSync(notifyLog, 'utf8'));
    assert.ok(called.argv.includes('--to') && called.argv.includes('PM_Ops'));
    assert.ok(called.argv.includes('--ticket') && called.argv.includes('T-20261218-999'));
    assert.equal(called.msg, '三项条件已全满足，请验收');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('4. 超时保护（--max-wait）+ 幂等写入 --on-timeout-inbox + 非零退出码', async () => {
  const root = makeTempStudio('ww-timeout-');
  const inboxPath = path.join(root, 'SimpleFileBrain', 'Agent_Inbox', 'inbox-PM_Ops.md');
  fs.writeFileSync(inboxPath, '# 收件箱\n', 'utf8');

  try {
    let failedErr = null;
    try {
      await execFileAsync(process.execPath, [
        waitScript,
        '--target', root,
        '--watch-id', 'ww_timeout_case',
        '--wait-file', 'never-created.bin',
        '--action', 'wake-agent',
        '--role', 'PM_Ops',
        '--on-timeout-inbox', inboxPath,
        '--interval', '0.05',
        '--max-wait', '0.2',
      ], { encoding: 'utf8', windowsHide: true });
    } catch (err) {
      failedErr = err;
    }
    assert.ok(failedErr, '超时必须返回非零退出码');
    assert.equal(failedErr.code, 1);
    const out = JSON.parse(failedErr.stdout);
    assert.equal(out.ok, false);
    assert.equal(out.status, 'TIMEOUT');
    const md = fs.readFileSync(inboxPath, 'utf8');
    assert.ok(md.includes('### [INFO] ww_timeout_case'));
    assert.equal((md.match(/ww_timeout_case/g) || []).length, 1);

    // 用相同 watchId 重跑一次验证幂等不重复追加
    let failedErr2 = null;
    try {
      await execFileAsync(process.execPath, [
        waitScript,
        '--target', root,
        '--watch-id', 'ww_timeout_case',
        '--wait-file', 'never-created.bin',
        '--action', 'wake-agent',
        '--role', 'PM_Ops',
        '--on-timeout-inbox', inboxPath,
        '--interval', '0.05',
        '--max-wait', '0.1',
      ], { encoding: 'utf8', windowsHide: true });
    } catch (err) {
      failedErr2 = err;
    }
    assert.ok(failedErr2);
    const md2 = fs.readFileSync(inboxPath, 'utf8');
    assert.equal((md2.match(/### \[INFO\] ww_timeout_case/g) || []).length, 1, '相同 watchId 超时提示必须幂等去重');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('5. --detached 后台拉起 -> --list 查看 -> --cancel 温和终止全生命周期（零僵尸进程）', async () => {
  const root = makeTempStudio('ww-detach-');
  let spawnedPid = 0;
  try {
    const { stdout: startOut } = await execFileAsync(process.execPath, [
      waitScript,
      '--target', root,
      '--wait-file', 'never-appears.txt',
      '--action', 'wake-agent',
      '--role', 'PM_Ops',
      '--interval', '0.2',
      '--max-wait', '30',
      '--detached',
    ], { encoding: 'utf8', windowsHide: true });
    const started = JSON.parse(startOut);
    assert.equal(started.ok, true);
    assert.ok(started.watchId && started.pid > 0);
    assert.equal(started.intervalSec, 0.2);
    assert.equal(started.maxWaitSec, 30);
    spawnedPid = started.pid;

    await sleep(250);

    const { stdout: listOut } = await execFileAsync(process.execPath, [
      waitScript, '--target', root, '--list',
    ], { encoding: 'utf8', windowsHide: true });
    const listed = JSON.parse(listOut);
    assert.equal(listed.ok, true);
    assert.equal(listed.count, 1);
    assert.equal(listed.watches[0].watchId, started.watchId);
    assert.equal(listed.watches[0].status, 'WATCHING');
    assert.equal(listed.watches[0].alive, true);

    const { stdout: cancelOut } = await execFileAsync(process.execPath, [
      waitScript, '--target', root, '--cancel', started.watchId,
    ], { encoding: 'utf8', windowsHide: true });
    const cancelled = JSON.parse(cancelOut);
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.status, 'CANCELLED');
    assert.equal(cancelled.terminated, true);

    await sleep(250);
    const { stdout: listOut2 } = await execFileAsync(process.execPath, [
      waitScript, '--target', root, '--list',
    ], { encoding: 'utf8', windowsHide: true });
    const listed2 = JSON.parse(listOut2);
    assert.equal(listed2.watches[0].status, 'CANCELLED');
    assert.equal(listed2.watches[0].alive, false, '取消后后台进程必须已退出，禁止留僵尸进程');
    spawnedPid = 0;
  } finally {
    if (spawnedPid > 0) {
      try { process.kill(spawnedPid, 'SIGTERM'); } catch (err) {
        if (err && err.code !== 'ESRCH') throw err;
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('6. --dry-run 零副作用检查与独立工单 .md [DONE] 状态识别', async () => {
  const root = makeTempStudio('ww-dry-');
  const ticketDoc = path.join(root, 'SimpleFileBrain', 'Human_AI_Sync_Info', 'agents', 'ToolsDev', 'ToolsDev_2026-12-18_demo.md');
  fs.writeFileSync(ticketDoc, '# 工单：`T-20261218-888`\n\n## 状态\n- **status**: `[DONE]`\n', 'utf8');
  try {
    const { stdout } = await execFileAsync(process.execPath, [
      waitScript,
      '--target', root,
      '--wait-ticket-done', 'T-20261218-888',
      '--wait-slot-idle', 'core',
      '--action', 'start-driver',
      '--project', 'FeiTuCart',
      '--dry-run',
    ], { encoding: 'utf8', windowsHide: true });
    const res = JSON.parse(stdout);
    assert.equal(res.ok, true);
    assert.equal(res.dryRun, true);
    assert.equal(res.allMet, true);
    assert.equal(res.plannedAction.action, 'start-driver');
    assert.equal(res.plannedAction.payload.project, 'FeiTuCart');

    // dry-run 严禁创建命令文件或状态目录
    assert.equal(fs.existsSync(path.join(root, 'SimpleFileBrain', 'Agent_Inbox', 'tmp', 'wait-and-wake')), false);
    assert.equal(fs.existsSync(res.plannedAction.commandFile), false);

    // 直接 API 检查
    const evalRes = await evaluateConditions(parseArgs(['--target', root, '--wait-ticket-done', 'T-20261218-888']));
    assert.equal(evalRes.allMet, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
