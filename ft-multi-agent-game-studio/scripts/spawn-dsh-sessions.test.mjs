import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCRIPT_PATH = path.join(__dirname, 'spawn-dsh-sessions.mjs');

function createFixtureStudio() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ft-spawn-dsh-'));
  const cartBrain = path.join(tmp, 'FeiTuCart', 'SimpleFileBrain', 'Agent_Inbox');
  mkdirSync(cartBrain, { recursive: true });
  writeFileSync(
    path.join(cartBrain, 'README.md'),
    [
      '# 项目工单总线协议 — FeiTuCart',
      '',
      '| 角色 ID | 名称 | 平台 | 收件箱 | 同步档案 |',
      '| --- | --- | --- | --- | --- |',
      '| `PM_Ops_FeiTuCart` | 废土狂飙·执行PM | DSH | `inbox-PM_Ops_FeiTuCart.md` | `Agent同步状态-执行PM.md` |',
      '| `Designer_FeiTuCart` | 废土狂飙·策划 | DSH | `inbox-Designer_FeiTuCart.md` | `Agent同步状态-策划.md` |',
      '| `Art_FeiTuCart` | 废土狂飙·艺术 | DSH | `inbox-Art_FeiTuCart.md` | `Agent同步状态-艺术.md` |',
      '| `Dev_FeiTuCart` | 废土狂飙·研发 | DSH | `inbox-Dev_FeiTuCart.md` | `Agent同步状态-研发.md` |',
      '| `QA_FeiTuCart` | 废土狂飙·测试 | DSH | `inbox-QA_FeiTuCart.md` | `Agent同步状态-测试.md` |',
    ].join('\n'),
    'utf8'
  );
  return tmp;
}

function startMockDshServer(initialSessions = []) {
  const calls = [];
  const sessions = initialSessions.map((s) => ({ ...s }));
  let nextSeq = 100;
  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && urlObj.pathname === '/') {
      if (urlObj.searchParams.get('token') === 'test-token-ok') {
        res.writeHead(303, { 'set-cookie': 'dsh_sid=mock_cookie_1; Path=/; HttpOnly', location: '/' });
        res.end();
        return;
      }
      res.writeHead(401);
      res.end('unauthorized');
      return;
    }
    if (req.method === 'POST' && urlObj.pathname.startsWith('/api/')) {
      if ((req.headers.cookie || '') !== 'dsh_sid=mock_cookie_1') {
        res.writeHead(401);
        res.end('need cookie');
        return;
      }
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        const method = urlObj.pathname.slice(5);
        const args = (body.payload && body.payload.args) || {};
        calls.push({ method, args });

        const reply = (value) => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ result: { ok: true, value } }));
        };

        if (method === 'session/list') {
          reply({ items: sessions });
          return;
        }
        if (method === 'workspace/create') {
          reply({ workspace: { workspaceId: 'ws_cart_1', path: args.request.path } });
          return;
        }
        if (method === 'session/create') {
          nextSeq += 1;
          const sid = `dsh_sess_${nextSeq}`;
          sessions.push({ id: sid, title: sid, workspaceId: args.request.workspaceId, workspacePath: '' });
          reply({ sessionId: sid, agentPreset: 'standard' });
          return;
        }
        if (method === 'session/rename') {
          const hit = sessions.find((s) => s.id === args.request.sessionId);
          if (hit) hit.title = args.request.title;
          reply({ title: args.request.title });
          return;
        }
        if (method === 'session/selectModel') {
          reply({ selected: args.request });
          return;
        }
        if (method === 'session/prompt') {
          reply({ accepted: true, requestId: args.request.requestId });
          return;
        }
        res.writeHead(404);
        res.end('unknown method');
      });
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        calls,
        sessions,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('1. spawn-dsh-sessions.mjs 静态门禁：语法、<=380行、0空catch、0硬编码盘符', () => {
  execFileSync(process.execPath, ['--check', SCRIPT_PATH], { stdio: 'pipe' });
  const src = readFileSync(SCRIPT_PATH, 'utf8');
  const lineCount = src.split(/\r?\n/).length;
  assert.ok(lineCount <= 380, `期望 <=380 行，实际 ${lineCount}`);
  assert.equal(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(src), false, '禁止空 catch 块');
  assert.equal(/[A-Za-z]:\\/.test(src), false, '禁止硬编码盘符路径');
});

test('2. DSH Web RPC 端到端：--dry-run 零写副作用、幂等去重、静默建壳、二次重跑全跳过', async () => {
  const tmp = createFixtureStudio();
  const cartDir = path.join(tmp, 'FeiTuCart');
  const mock = await startMockDshServer([
    { sessionId: 'dsh_existing_dev', cwd: cartDir, projections: { values: { title: 'Dev_FeiTuCart', workingDirectory: cartDir } } },
  ]);
  try {
    // 2A. dry-run：不触发 workspace/create 或 session/create
    const { stdout: dryOut } = await execFileAsync(process.execPath, [
      SCRIPT_PATH,
      '--target', tmp,
      '--project', 'FeiTuCart',
      '--dsh-url', mock.url,
      '--dsh-token', 'test-token-ok',
      '--dry-run',
    ], { encoding: 'utf8' });
    const dryJson = JSON.parse(dryOut);
    assert.equal(dryJson.mode, 'dsh-web-rpc');
    assert.equal(dryJson.dryRun, true);
    assert.equal(dryJson.processedCount, 5);
    assert.equal(dryJson.results.filter((r) => r.status === 'skipped-already-exists').length, 1);
    assert.equal(dryJson.results.filter((r) => r.status === 'planned-create-idle').length, 4);
    assert.equal(mock.calls.some((c) => c.method === 'session/create'), false);

    // 2B. 正式静默建壳：补齐 4 席，0 次 session/prompt
    const { stdout: runOut } = await execFileAsync(process.execPath, [
      SCRIPT_PATH,
      '--target', tmp,
      '--project', 'FeiTuCart',
      '--dsh-url', mock.url,
      '--dsh-token', 'test-token-ok',
    ], { encoding: 'utf8' });
    const runJson = JSON.parse(runOut);
    assert.equal(runJson.mode, 'dsh-web-rpc');
    assert.equal(runJson.results.filter((r) => r.status === 'skipped-already-exists').length, 1);
    assert.equal(runJson.results.filter((r) => r.status === 'created-idle').length, 4);
    assert.equal(mock.calls.filter((c) => c.method === 'session/prompt').length, 0);

    // 2C. 再次执行：5/5 全部幂等跳过
    const { stdout: run2Out } = await execFileAsync(process.execPath, [
      SCRIPT_PATH,
      '--target', tmp,
      '--project', 'FeiTuCart',
      '--dsh-url', mock.url,
      '--dsh-token', 'test-token-ok',
    ], { encoding: 'utf8' });
    const run2Json = JSON.parse(run2Out);
    assert.equal(run2Json.results.filter((r) => r.status === 'skipped-already-exists').length, 5);
  } finally {
    await mock.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('3. --start + --model 仅对指定角色发上岗口令并选模型，离线/无令牌优雅降级 manual-fallback', async () => {
  const tmp = createFixtureStudio();
  const mock = await startMockDshServer([]);
  try {
    const { stdout } = await execFileAsync(process.execPath, [
      SCRIPT_PATH,
      '--target', tmp,
      '--project', 'FeiTuCart',
      '--roles', 'Dev_FeiTuCart,QA_FeiTuCart',
      '--start', 'QA_FeiTuCart',
      '--model', 'litellm::deepseek-v4',
      '--dsh-url', mock.url,
      '--dsh-token', 'test-token-ok',
    ], { encoding: 'utf8' });
    const json = JSON.parse(stdout);
    assert.equal(json.processedCount, 2);
    const devRow = json.results.find((r) => r.roleId === 'Dev_FeiTuCart');
    const qaRow = json.results.find((r) => r.roleId === 'QA_FeiTuCart');
    assert.equal(devRow.status, 'created-idle');
    assert.equal(qaRow.status, 'created-and-started');
    assert.equal(qaRow.model, 'litellm::deepseek-v4');
    assert.equal(mock.calls.filter((c) => c.method === 'session/selectModel').length, 2);
    assert.equal(mock.calls.filter((c) => c.method === 'session/prompt').length, 1);

    // 无令牌优雅降级
    const { stdout: fbOut } = await execFileAsync(process.execPath, [
      SCRIPT_PATH,
      '--target', tmp,
      '--project', 'FeiTuCart',
      '--dsh-url', 'http://127.0.0.1:1',
    ], { encoding: 'utf8', env: { ...process.env, DSH_PROXY_DSH_TOKEN: '' } });
    const fbJson = JSON.parse(fbOut);
    assert.equal(fbJson.mode, 'manual-fallback');
    assert.equal(fbJson.processedCount, 5);
    assert.match(fbJson.roles[0].prompt, /FeiTuCart/);
  } finally {
    await mock.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
