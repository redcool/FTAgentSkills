// studio-scripts.test.mjs — FTAgentSkills (ft-multi-agent-game-studio v1.1.0.0) 零依赖全套自动化测试。
// 覆盖：
//   1. scripts/*.mjs 全量 node --check 语法校验；
//   2. preflight-env.ps1 PowerShell Parser 零语法错误校验 + 实跑 -CheckOnly -Json / -DryRun -Install / -SkipTortoiseGit；
//   3. preflight-env.sh 严格纯 LF 校验 + TortoiseGit 跳过说明与基础语法结构校验；
//   4. setup-dsh-and-remote.mjs --dry-run --json 与临时目录 config.json 无损幂等合并（不丢既有 token/密码）；
//   5. bootstrap-studio.mjs --target <tmp> --studio DemoStudio --games GameA,GameB --skip-clone 验证：
//      中台 PM_Ops 6 席、GameA/SimpleFileBrain & GameB/SimpleFileBrain 内嵌生成、无嵌套 .git、SharedAssets 无 .git、opengame 默认不下载。

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { mergeDshRemoteConfig, runSetup } from './setup-dsh-and-remote.mjs';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));

test('1. scripts/*.mjs 全量脚本通过 node --check 语法校验', () => {
  const mjsFiles = fs
    .readdirSync(scriptsDir)
    .filter((name) => name.endsWith('.mjs'))
    .sort();
  assert.ok(mjsFiles.includes('setup-dsh-and-remote.mjs'));
  assert.ok(mjsFiles.includes('bootstrap-studio.mjs'));
  assert.ok(mjsFiles.includes('create-project-brain.mjs'));
  for (const fileName of mjsFiles) {
    const fullPath = path.join(scriptsDir, fileName);
    execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
  }
});

test('2. preflight-env.ps1 通过 PowerShell Parser 零语法错，且实跑 -CheckOnly -Json 与 -DryRun -Install（含 -SkipTortoiseGit）', () => {
  const ps1Path = path.join(scriptsDir, 'preflight-env.ps1');
  assert.equal(fs.existsSync(ps1Path), true);
  if (process.platform !== 'win32') return;

  // PowerShell AST Parser 零语法错校验
  const parseOut = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${ps1Path.replace(/'/g, "''")}',[ref]$t,[ref]$e);if($e.Count -gt 0){$e|ForEach-Object{$_.Message};exit 1};Write-Output 'PS_PARSE_OK'`,
    ],
    { encoding: 'utf8' }
  );
  assert.match(parseOut, /PS_PARSE_OK/);

  // 实跑 -CheckOnly -Json
  const checkOut = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1Path, '-CheckOnly', '-Json'],
    { encoding: 'utf8' }
  );
  const checkJson = JSON.parse(checkOut);
  assert.equal(checkJson.platform, 'windows');
  assert.equal(checkJson.mode, 'check-only');
  assert.equal(Array.isArray(checkJson.tools), true);
  assert.equal(checkJson.tools.length, 5);
  assert.equal(checkJson.tools.some((t) => t.id === 'git'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'node'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'python'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'ffmpeg'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'tortoisegit'), true);

  // 实跑 -DryRun -Install -SkipTortoiseGit -Json（零副作用）
  const dryOut = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1Path, '-Install', '-DryRun', '-SkipTortoiseGit', '-Json'],
    { encoding: 'utf8' }
  );
  const dryJson = JSON.parse(dryOut);
  assert.equal(dryJson.mode, 'install');
  assert.equal(dryJson.dryRun, true);
  assert.equal(dryJson.skipTortoiseGit, true);
  const tgTool = dryJson.tools.find((t) => t.id === 'tortoisegit');
  assert.ok(tgTool);
  assert.equal(tgTool.status, 'skipped');
  assert.equal(tgTool.required, false);
});

test('3. preflight-env.sh 严格纯 LF（无 CRLF）并包含 TortoiseGit 自动跳过与跨平台包管理逻辑', () => {
  const shPath = path.join(scriptsDir, 'preflight-env.sh');
  assert.equal(fs.existsSync(shPath), true);
  const rawBuf = fs.readFileSync(shPath);
  assert.equal(rawBuf.includes(0x0d), false, 'preflight-env.sh 必须严格为纯 LF，禁止包含 CR (\\r)');

  const text = rawBuf.toString('utf8');
  assert.ok(text.startsWith('#!/usr/bin/env bash\n'));
  assert.ok(text.includes('skipped (Windows-only GUI; use your preferred Git CLI/GUI)'));
  assert.ok(text.includes('brew'));
  assert.ok(text.includes('apt-get'));
  assert.ok(text.includes('dnf'));
  assert.ok(text.includes('--dry-run'));
  assert.ok(text.includes('--json'));

  // 若本机存在 bash（WSL / Git Bash / macOS / Linux），通过 stdin 执行 bash -n 语法校验（避免 Windows 路径反斜杠转义差异）
  try {
    execFileSync('bash', ['-n'], { input: rawBuf, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      throw err;
    }
  }
});

test('4. setup-dsh-and-remote.mjs 支持 --dry-run --json 并在临时目录无损幂等合并 config.json', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-dsh-remote-'));
  try {
    const studioRoot = path.join(tmpDir, 'MyStudio');
    fs.mkdirSync(studioRoot, { recursive: true });

    // 4.1 CLI --dry-run --json 零副作用
    const dryOut = execFileSync(
      process.execPath,
      [path.join(scriptsDir, 'setup-dsh-and-remote.mjs'), '--target', studioRoot, '--port', '3200', '--dry-run', '--json'],
      { encoding: 'utf8' }
    );
    const dryJson = JSON.parse(dryOut);
    assert.equal(dryJson.ok, true);
    assert.equal(dryJson.dryRun, true);
    assert.equal(dryJson.dshRemoteDir, path.join(studioRoot, 'dsh-remote'));
    assert.equal(dryJson.urls.agWeb, 'http://127.0.0.1:3200/ag');
    assert.equal(dryJson.urls.hub, 'http://127.0.0.1:3200/hub');
    assert.equal(fs.existsSync(path.join(studioRoot, 'dsh-remote', 'config.json')), false, 'dry-run 不得写文件');

    // 4.2 预先写入含用户既有 token/密钥的 config.json，验证无损幂等合并
    const dshRemoteDir = path.join(studioRoot, 'dsh-remote');
    fs.mkdirSync(dshRemoteDir, { recursive: true });
    const cfgPath = path.join(dshRemoteDir, 'config.json');
    fs.writeFileSync(
      cfgPath,
      JSON.stringify(
        {
          proxy_user: 'custom_user',
          proxy_password: 'SUPER_SECRET_PASSWORD',
          ngrok_token: 'EXISTING_NGROK_TOKEN_123',
          ngrok_host: 'my-fixed.ngrok-free.dev',
          antigravity: {
            default_model: 'gemini-pro',
            workspaces: [{ id: 'otherWs', name: 'Other', cwd: path.join(tmpDir, 'Other') }],
            projects: [{ id: 'OtherRole', name: 'OtherRole', cwd: path.join(tmpDir, 'Other') }],
          },
        },
        null,
        2
      ),
      'utf8'
    );

    const run1 = await runSetup({
      targetDirectory: studioRoot,
      port: 3200,
      configFile: cfgPath,
      skipClone: true,
      skipNpmInstall: true,
      dryRun: false,
      json: true,
    });
    assert.equal(run1.ok, true);
    const merged1 = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.equal(merged1.proxy_password, 'SUPER_SECRET_PASSWORD', '不得丢失已有 proxy_password');
    assert.equal(merged1.ngrok_token, 'EXISTING_NGROK_TOKEN_123', '不得丢失已有 ngrok_token');
    assert.equal(merged1.ngrok_host, 'my-fixed.ngrok-free.dev', '不得丢失已有 ngrok_host');
    assert.equal(merged1.proxy_user, 'custom_user', '不得覆盖已有 proxy_user');
    assert.equal(merged1.antigravity.default_model, 'gemini-pro', '不得丢失已有 default_model');
    assert.equal(merged1.antigravity.workspaces.length, 2);
    assert.equal(
      merged1.antigravity.workspaces.some((w) => path.resolve(w.cwd) === path.resolve(studioRoot)),
      true
    );

    // 二次运行严格幂等（workspaces 与 projects 不重复增长）
    await runSetup({
      targetDirectory: studioRoot,
      port: 3200,
      configFile: cfgPath,
      skipClone: true,
      skipNpmInstall: true,
      dryRun: false,
      json: true,
    });
    const merged2 = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.equal(merged2.antigravity.workspaces.length, 2);
    assert.equal(merged2.antigravity.projects.length, merged1.antigravity.projects.length);

    // 纯函数单元测试 mergeDshRemoteConfig
    const fresh = mergeDshRemoteConfig({}, { studioRoot, studioId: 'MyStudio', studioName: 'MyStudio', port: 3200 });
    assert.equal(fresh.antigravity.default_workspace, 'MyStudio');
    assert.equal(fresh.antigravity.inbox_dir, path.join(studioRoot, 'SimpleFileBrain', 'Agent_Inbox'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5. bootstrap-studio.mjs 生成中台 FT 联邦 6 席(含 PM_Ops)与内嵌 <Game>/SimpleFileBrain/、无嵌套 .git 且默认不下载 opengame', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-bootstrap-'));
  try {
    const out = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'bootstrap-studio.mjs'),
        '--target',
        tmpDir,
        '--studio',
        'DemoStudio',
        '--games',
        'GameA,GameB',
        '--with-forma',
        '--skip-clone',
      ],
      { encoding: 'utf8' }
    );
    const json = JSON.parse(out);
    assert.equal(json.studio, 'DemoStudio');
    assert.equal(json.withForma, true);
    assert.equal(json.withOpengame, false);

    // 1. 中台 6 席包含 PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev
    for (const coreId of ['PM', 'PM_Ops', 'WorldWriter', 'FTEngineMaster', 'AssetDev', 'ToolsDev']) {
      assert.equal(json.coreRoles.includes(coreId), true, `缺少中台核心席位 ${coreId}`);
      assert.equal(fs.existsSync(path.join(tmpDir, 'SimpleFileBrain', 'Agent_Inbox', `inbox-${coreId}.md`)), true);
    }

    // 2. GameA/SimpleFileBrain/ 与 GameB/SimpleFileBrain/ 均已生成 5 席，且严禁嵌套 .git
    for (const game of ['GameA', 'GameB']) {
      const embDir = path.join(tmpDir, game, 'SimpleFileBrain');
      assert.equal(fs.existsSync(path.join(embDir, 'Agent_Inbox', 'README.md')), true);
      assert.equal(fs.existsSync(path.join(embDir, 'Agent_Inbox', `inbox-PM_Ops_${game}.md`)), true);
      assert.equal(fs.existsSync(path.join(embDir, 'Agent_Inbox', `inbox-Dev_${game}.md`)), true);
      assert.equal(fs.existsSync(path.join(embDir, 'Human_AI_Sync_Info', 'Agent同步状态-研发.md')), true);
      assert.equal(fs.existsSync(path.join(embDir, '.git')), false, `${game}/SimpleFileBrain 不得存在嵌套 .git`);
    }

    // 3. SharedAssets 无 .git，opengame 默认不下载
    assert.equal(fs.existsSync(path.join(tmpDir, 'SharedAssets', 'catalog.json')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'SharedAssets', '.git')), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'opengame')), false);

    // 4. 架构大纲与常用资源索引包含 dsh-remote 与项目内嵌大脑
    const archTxt = fs.readFileSync(path.join(tmpDir, 'SimpleFileBrain', '工作室工程目录架构.txt'), 'utf8');
    assert.ok(archTxt.includes('dsh-remote'));
    assert.ok(archTxt.includes('GameA/SimpleFileBrain/'));
    assert.ok(archTxt.includes('GameB/SimpleFileBrain/'));
    const resMd = fs.readFileSync(path.join(tmpDir, 'SimpleFileBrain', '常用资源.md'), 'utf8');
    assert.ok(resMd.includes('setup-dsh-and-remote.mjs'));
    assert.ok(resMd.includes('--with-forma'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
