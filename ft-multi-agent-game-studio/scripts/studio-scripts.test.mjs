// studio-scripts.test.mjs — FTAgentSkills (ft-multi-agent-game-studio v1.2.0.0) 零依赖全套自动化测试。
// 覆盖：
//   1. scripts/*.mjs 全量 node --check 语法校验；
//   2. preflight-env.ps1 PowerShell Parser 零语法错误校验 + 实跑 -CheckOnly -Json / -DryRun -Install / -SkipTortoiseGit；
//   3. preflight-env.sh 严格纯 LF 校验 + TortoiseGit 跳过说明与基础语法结构校验；
//   4. setup-dsh-and-remote.mjs --dry-run --json 与临时目录 config.json 无损幂等合并（不丢既有 token/密码）；
//   5. bootstrap-studio.mjs --target <tmp> --studio DemoStudio --games GameA,GameB --skip-clone 验证：
//      中台 PM_Ops 6 席、GameA/SimpleFileBrain & GameB/SimpleFileBrain 内嵌生成、无嵌套 .git、SharedAssets 无 .git、opengame 默认不下载；
//   6. setup-mcp-and-bridges.mjs --dry-run --json 验证 unity / all / ue / none 同级平铺规划与零副作用；
//   7. create-project-brain.mjs --engine unity --legacy --proto-sandbox 验证老项目零破坏挂接与 ProjectProfile.md；
//   8. create-project-brain.mjs --engine godot --legacy 验证自动生成 .gdignore 与 Godot Bridge 指引；
//   9. bootstrap-studio.mjs 多引擎按游戏分派 + --mcp-bridges all + --skip-threejs-core + 全包零旧术语残留校验。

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
  assert.ok(mjsFiles.includes('setup-mcp-and-bridges.mjs'));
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

test('6. setup-mcp-and-bridges.mjs --dry-run --json 校验 unity / all / ue / none 同级平铺规划且零副作用', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-mcp-'));
  try {
    const scriptPath = path.join(scriptsDir, 'setup-mcp-and-bridges.mjs');
    const expectedMcpDir = path.join(tmpDir, 'mcp');

    // 6.1 --bridges unity：仅规划 SimpleMCPServer + SimpleMCPBridge_Unity 同级于 <root>/mcp/
    const unityJson = JSON.parse(
      execFileSync(
        process.execPath,
        [scriptPath, '--target', tmpDir, '--bridges', 'unity', '--dry-run', '--json'],
        { encoding: 'utf8' }
      )
    );
    assert.equal(unityJson.ok, true);
    assert.equal(unityJson.dryRun, true);
    assert.equal(unityJson.mcpDir, expectedMcpDir);
    assert.equal(unityJson.endpoint, 'http://127.0.0.1:45678/mcp-stream');
    assert.equal(unityJson.siblingLayoutVerified, true);
    assert.equal(unityJson.noFakeConfigGenerated, true);
    assert.deepEqual(unityJson.plannedRepos, ['SimpleMCPServer', 'SimpleMCPBridge_Unity']);
    assert.equal(
      unityJson.actions.every((a) => path.dirname(a.target) === expectedMcpDir),
      true,
      '所有 MCP 仓库必须严格同级平铺在 <root>/mcp/ 下'
    );

    // 6.2 --bridges all：规划 SimpleMCPServer + SimpleMCPBridge_Unity + SimpleMCPBridge_Godot + 内置 ue/blender 指引
    const allJson = JSON.parse(
      execFileSync(
        process.execPath,
        [scriptPath, '--target', tmpDir, '--bridges', 'all', '--dry-run', '--json'],
        { encoding: 'utf8' }
      )
    );
    assert.deepEqual(allJson.plannedRepos, [
      'SimpleMCPServer',
      'SimpleMCPBridge_Unity',
      'SimpleMCPBridge_Godot',
    ]);
    assert.equal(allJson.builtinNotes.some((n) => n.engine === 'ue' && n.extraRemoteClone === false), true);
    assert.equal(allJson.builtinNotes.some((n) => n.engine === 'blender' && n.socketPort === 9876), true);

    // 6.3 --bridges ue：仅规划 SimpleMCPServer，标明内置 unreal5/ 零额外远程克隆
    const ueJson = JSON.parse(
      execFileSync(
        process.execPath,
        [scriptPath, '--target', tmpDir, '--bridges', 'ue', '--dry-run', '--json'],
        { encoding: 'utf8' }
      )
    );
    assert.deepEqual(ueJson.plannedRepos, ['SimpleMCPServer']);
    const ueNote = ueJson.builtinNotes.find((n) => n.engine === 'ue');
    assert.ok(ueNote);
    assert.equal(ueNote.builtin, true);
    assert.equal(ueNote.extraRemoteClone, false);
    assert.equal(ueNote.relativePath, 'mcp/SimpleMCPServer/unreal5/');

    // 6.4 --bridges none：零克隆干净退出
    const noneJson = JSON.parse(
      execFileSync(
        process.execPath,
        [scriptPath, '--target', tmpDir, '--bridges', 'none', '--dry-run', '--json'],
        { encoding: 'utf8' }
      )
    );
    assert.equal(noneJson.ok, true);
    assert.deepEqual(noneJson.plannedRepos, []);
    assert.deepEqual(noneJson.selectedBridges, []);

    // 零磁盘副作用
    assert.equal(fs.existsSync(expectedMcpDir), false, 'dry-run 不得在磁盘创建 mcp/ 目录');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('7. create-project-brain.mjs --engine unity --legacy --proto-sandbox 无侵入挂接模拟老项目且不改动既有文件', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-unity-legacy-'));
  try {
    const projectDir = path.join(tmpDir, 'LegacyUnity');
    const playerScriptPath = path.join(projectDir, 'Assets', 'Scripts', 'Player.cs');
    const versionFilePath = path.join(projectDir, 'ProjectSettings', 'ProjectVersion.txt');
    const origPlayerContent = 'using UnityEngine;\npublic class Player : MonoBehaviour { public int Hp = 100; }\n';
    const origVersionContent = 'm_EditorVersion: 2022.3.42f1\n';

    fs.mkdirSync(path.dirname(playerScriptPath), { recursive: true });
    fs.mkdirSync(path.dirname(versionFilePath), { recursive: true });
    fs.writeFileSync(playerScriptPath, origPlayerContent, 'utf8');
    fs.writeFileSync(versionFilePath, origVersionContent, 'utf8');

    const out = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'create-project-brain.mjs'),
        '--target',
        tmpDir,
        '--project',
        'LegacyUnity',
        '--engine',
        'unity',
        '--legacy',
        '--proto-sandbox',
      ],
      { encoding: 'utf8' }
    );
    const json = JSON.parse(out);
    assert.equal(json.engine, 'unity');
    assert.equal(json.legacy, true);
    assert.equal(json.protoSandbox, true);

    const embDir = path.join(projectDir, 'SimpleFileBrain');
    const profilePath = path.join(embDir, 'ProjectProfile.md');
    assert.equal(fs.existsSync(profilePath), true, '必须生成 ProjectProfile.md');
    assert.equal(fs.existsSync(path.join(embDir, '.git')), false, '严禁在内嵌大脑内创建嵌套 .git');
    assert.equal(fs.existsSync(path.join(projectDir, 'Assets', 'SimpleFileBrain')), false, 'Unity 严禁放进 Assets/');

    const profileMd = fs.readFileSync(profilePath, 'utf8');
    assert.ok(profileMd.includes('SimpleMCPBridge_Unity'));
    assert.ok(profileMd.includes('http://127.0.0.1:45678/mcp-stream'));
    assert.ok(profileMd.includes('Assets/'));
    assert.ok(profileMd.includes('Minimal Diff'));
    assert.ok(profileMd.includes('prototypes/threejs-*'));
    assert.ok(profileMd.includes('.unity'));
    assert.ok(profileMd.includes('.prefab'));

    const devSyncMd = fs.readFileSync(path.join(embDir, 'Human_AI_Sync_Info', 'Agent同步状态-研发.md'), 'utf8');
    assert.ok(devSyncMd.includes('Unity'));
    assert.equal(devSyncMd.includes('startGame.bat'), false, 'Unity 项目研发职责不应硬编码 WebGL2 startGame.bat');

    // 老项目既有文件必须逐字节纹丝不动
    assert.equal(fs.readFileSync(playerScriptPath, 'utf8'), origPlayerContent);
    assert.equal(fs.readFileSync(versionFilePath, 'utf8'), origVersionContent);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('8. create-project-brain.mjs --engine godot --legacy 自动生成 .gdignore 与 Godot Bridge 指引', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-godot-legacy-'));
  try {
    const out = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'create-project-brain.mjs'),
        '--target',
        tmpDir,
        '--project',
        'LegacyGodot',
        '--engine',
        'godot',
        '--legacy',
      ],
      { encoding: 'utf8' }
    );
    const json = JSON.parse(out);
    assert.equal(json.engine, 'godot');
    assert.equal(json.legacy, true);

    const embDir = path.join(tmpDir, 'LegacyGodot', 'SimpleFileBrain');
    const gdignorePath = path.join(embDir, '.gdignore');
    assert.equal(fs.existsSync(gdignorePath), true, 'Godot 项目必须自动生成 SimpleFileBrain/.gdignore');
    assert.equal(fs.existsSync(path.join(embDir, '.git')), false);

    const profileMd = fs.readFileSync(path.join(embDir, 'ProjectProfile.md'), 'utf8');
    assert.ok(profileMd.includes('SimpleMCPBridge_Godot'));
    assert.ok(profileMd.includes('.gdignore'));
    assert.ok(profileMd.includes('.tscn'));
    assert.ok(profileMd.includes('http://127.0.0.1:45678/mcp-stream'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('9. bootstrap-studio.mjs 支持多引擎分派、--mcp-bridges all、--skip-threejs-core 且全包对外文档零旧术语残留', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-multi-engine-'));
  try {
    const out = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'bootstrap-studio.mjs'),
        '--target',
        tmpDir,
        '--studio',
        'MultiStudio',
        '--engines',
        'unity,threejs',
        '--games',
        'LegacyGame:unity,ProtoGame:threejs',
        '--mcp-bridges',
        'all',
        '--skip-threejs-core',
        '--skip-clone',
      ],
      { encoding: 'utf8' }
    );
    const json = JSON.parse(out);
    assert.equal(json.studio, 'MultiStudio');
    assert.equal(json.skipThreejsCore, true);
    assert.deepEqual(json.engines, ['unity', 'threejs']);

    // 按游戏分引擎生成 ProjectProfile.md
    const legacyProfile = fs.readFileSync(
      path.join(tmpDir, 'LegacyGame', 'SimpleFileBrain', 'ProjectProfile.md'),
      'utf8'
    );
    assert.ok(legacyProfile.includes('`unity`'));
    assert.ok(legacyProfile.includes('SimpleMCPBridge_Unity'));

    const protoProfile = fs.readFileSync(
      path.join(tmpDir, 'ProtoGame', 'SimpleFileBrain', 'ProjectProfile.md'),
      'utf8'
    );
    assert.ok(protoProfile.includes('`threejs`'));

    // 规划 <root>/mcp/ 同级全部 Bridge
    assert.ok(json.mcpSetup);
    assert.equal(json.mcpSetup.mcpDir, path.join(tmpDir, 'mcp'));
    assert.equal(json.mcpSetup.siblingLayoutVerified, true);
    assert.equal(json.mcpSetup.noFakeConfigGenerated, true);
    assert.deepEqual(json.mcpSetup.plannedRepos, [
      'SimpleMCPServer',
      'SimpleMCPBridge_Unity',
      'SimpleMCPBridge_Godot',
    ]);

    // --skip-threejs-core 不克隆也不创建 FTEngine / FTCommonTools
    assert.equal(fs.existsSync(path.join(tmpDir, 'FTEngine')), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'FTCommonTools')), false);

    // 架构与资源文档体现 mcp/ 同级布局
    const archTxt = fs.readFileSync(path.join(tmpDir, 'SimpleFileBrain', '工作室工程目录架构.txt'), 'utf8');
    assert.ok(archTxt.includes('mcp/'));
    assert.ok(archTxt.includes('SimpleMCPServer'));
    const resMd = fs.readFileSync(path.join(tmpDir, 'SimpleFileBrain', '常用资源.md'), 'utf8');
    assert.ok(resMd.includes('setup-mcp-and-bridges.mjs'));
    assert.ok(resMd.includes('SimpleMCPBridge_Unity'));

    // 全包对外文档与脚本零旧术语残留检查
    const skillRoot = path.dirname(scriptsDir);
    const forbiddenTerm = new RegExp(`\\b${['M', 'o', 'E'].join('')}\\b`, 'i');
    const filesToAudit = [
      path.join(skillRoot, 'SKILL.md'),
      path.join(skillRoot, 'README_cn.md'),
      path.join(skillRoot, 'README.md'),
      path.join(skillRoot, 'references', 'ft-federated-studio.md'),
      ...fs
        .readdirSync(scriptsDir)
        .filter((f) => f.endsWith('.mjs'))
        .map((f) => path.join(scriptsDir, f)),
    ];
    for (const filePath of filesToAudit) {
      const content = fs.readFileSync(filePath, 'utf8');
      assert.equal(
        forbiddenTerm.test(content),
        false,
        `检测到未清理的旧术语残留：${path.relative(skillRoot, filePath)}`
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
