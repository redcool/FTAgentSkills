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
import {
  buildFallbackReleaseAsset,
  findWorkingExecutableInDir,
  getPreferredExecutableNames,
  probeNativeCliTools,
  resolveToolsDir,
  runSetupNativeCliTools,
  selectReleaseAsset,
} from './setup-native-cli-tools.mjs';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));

test('1. scripts/*.mjs 全量脚本通过 node --check 语法校验', () => {
  const mjsFiles = fs
    .readdirSync(scriptsDir)
    .filter((name) => name.endsWith('.mjs'))
    .sort();
  assert.ok(mjsFiles.includes('setup-dsh-and-remote.mjs'));
  assert.ok(mjsFiles.includes('setup-mcp-and-bridges.mjs'));
  assert.ok(mjsFiles.includes('setup-native-cli-tools.mjs'));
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
  assert.equal(checkJson.tools.length, 7);
  assert.equal(checkJson.tools.some((t) => t.id === 'git'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'node'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'python'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'ffmpeg'), true);
  assert.equal(checkJson.tools.some((t) => t.id === 'tortoisegit'), true);
  const toktxTool = checkJson.tools.find((t) => t.id === 'toktx');
  const astcTool = checkJson.tools.find((t) => t.id === 'astcenc');
  assert.ok(toktxTool && toktxTool.required === false, 'toktx 必须为可选（不阻断基础环境）');
  assert.ok(astcTool && astcTool.required === false, 'astcenc 必须为可选（不阻断基础环境）');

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
  assert.ok(text.includes('toktx'));
  assert.ok(text.includes('astcenc'));
  assert.ok(text.includes('tools-bin'));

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

test('10. summarize-memory.mjs（v2.1）：可重复跑同名原子覆盖 + 人类手注保护槽 + [PINNED] 零衰变 + 渐进遗忘曲线 + 子项目同步', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-mem-v21-'));
  try {
    const coreArchive = path.join(tmpDir, 'SimpleFileBrain', 'MemoryArchive');
    const w1Tools = path.join(coreArchive, '2026', '12', 'W1', 'agents', 'ToolsDev');
    const w2Tools = path.join(coreArchive, '2026', '12', 'W2', 'agents', 'ToolsDev');
    const w2Meetings = path.join(coreArchive, '2026', '12', 'W2', 'meetings');
    const w2Flows = path.join(coreArchive, '2026', '12', 'W2', 'flow_logs');
    fs.mkdirSync(w1Tools, { recursive: true });
    fs.mkdirSync(w2Tools, { recursive: true });
    fs.mkdirSync(w2Meetings, { recursive: true });
    fs.mkdirSync(w2Flows, { recursive: true });

    // T-6 (2026-12-05, W1): 应进入 _ACTIVE_MEMORY_VIEW 的 T-3~T-7 折叠区，且其 [PINNED] 零衰减
    fs.writeFileSync(
      path.join(w1Tools, 'ToolsDev_2026-12-05_初始基线搭建.md'),
      [
        '# 工单 T-20261205-001：初始基线搭建 v0.0.1.0',
        '- [PINNED] 严禁任何物理删除，废旧文件统一移入 .trash/',
        '- **W（技术债）**：首批脚本暂缺跨平台回归测试',
        '- **实测**：12/12 PASS',
      ].join('\n'),
      'utf8'
    );

    // T-1 (2026-12-10, W2): 应进入 T-0~T-2 高保真详版区
    fs.writeFileSync(
      path.join(w2Tools, 'ToolsDev_2026-12-10_流程日志落地.md'),
      [
        '# 工单 T-20261210-007：流程日志自动落盘 v0.0.6.1',
        '- [PINNED] 决策#45 人类拍板：全工作室每日流程日志 0 Token 自动落盘',
        '- **交付回执**：全量 82/82 PASS，推送 `8851728`',
        '- **W（技术债）**：暂未在 Web UI 内置流程日志筛选器',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(w2Meetings, '会议_2026-12-10_PM_核心渲染路线圆桌评审.md'),
      [
        '# 圆桌会议 M-20261210-001：核心渲染路线评审',
        '- **状态**：`[RESOLVED]` 5/5 全票通过立项',
        '- **【强制修正】** 统一采用 ORM 通道布局',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(w2Flows, '流程日志-2026-12-10.md'),
      [
        '# 工作室流程运行日志 — 2026-12-10',
        '- `13:23:46` [中台·停机] 驱动 ad_d056e1d8 结束 GOAL_SATISFIED：Phase Stage 1~3 收官',
      ].join('\n'),
      'utf8'
    );

    // 同步搭建 1 个子项目内嵌大脑（DemoGame/SimpleFileBrain）
    const subAgentDir = path.join(tmpDir, 'DemoGame', 'SimpleFileBrain', 'MemoryArchive', '2026', '12', 'W2', 'agents', 'Dev_DemoGame');
    fs.mkdirSync(path.join(tmpDir, 'DemoGame', 'SimpleFileBrain', 'Agent_Inbox'), { recursive: true });
    fs.mkdirSync(subAgentDir, { recursive: true });
    fs.writeFileSync(
      path.join(subAgentDir, 'Dev_DemoGame_2026-12-10_首关战斗闭环.md'),
      '# 工单 T-DG-20261210-001：首关战斗闭环 v0.1.0\n- [PINNED] 主角移动速度锁定 6.2m/s\n- **实测**：24/24 PASS\n',
      'utf8'
    );

    // 首次运行（--scope all --date 2026-12-11 --project all --json）
    const out1 = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'summarize-memory.mjs'),
        '--target',
        tmpDir,
        '--scope',
        'all',
        '--date',
        '2026-12-11',
        '--project',
        'all',
        '--json',
      ],
      { encoding: 'utf8' }
    );
    const json1 = JSON.parse(out1);
    assert.equal(json1.ok, true);
    assert.equal(json1.brainsCount, 2, '应覆盖中台 + 1 个子项目内嵌大脑');

    const daily10 = path.join(coreArchive, '2026', '12', 'W2', 'daily_summary', '日摘要_2026-12-10.md');
    const weeklyW2 = path.join(coreArchive, '2026', '12', 'W2', 'weekly_summary', '_StudioSummary_2026-12_W2.md');
    const roleW2 = path.join(coreArchive, '2026', '12', 'W2', 'weekly_summary', 'ToolsDev_2026-12_W2.md');
    const monthly12 = path.join(coreArchive, '2026', '12', 'MONTHLY-SUMMARY_2026-12.md');
    const activeView = path.join(coreArchive, '_ACTIVE_MEMORY_VIEW.md');
    const subView = path.join(tmpDir, 'DemoGame', 'SimpleFileBrain', 'MemoryArchive', '_ACTIVE_MEMORY_VIEW.md');

    for (const p of [daily10, weeklyW2, roleW2, monthly12, activeView, subView]) {
      assert.equal(fs.existsSync(p), true, `应生成派生摘要：${p}`);
    }

    const viewText1 = fs.readFileSync(activeView, 'utf8');
    // [0] [PINNED] 永不遗忘（包含 T-6 的老 [PINNED]）
    assert.ok(viewText1.includes('严禁任何物理删除'));
    assert.ok(viewText1.includes('决策#45'));
    // [1] T-0~T-2 详版含 2026-12-10（T-1），[2] T-3~T-7 折叠区含 2026-12-05（T-6）
    const sec1Idx = viewText1.indexOf('## [1] 近 2 日高保真记忆');
    const sec2Idx = viewText1.indexOf('## [2] 近期折叠记忆');
    const sec3Idx = viewText1.indexOf('## [3] 历史周摘要索引');
    assert.ok(sec1Idx > 0 && sec2Idx > sec1Idx && sec3Idx > sec2Idx);
    const sec1Body = viewText1.slice(sec1Idx, sec2Idx);
    const sec2Body = viewText1.slice(sec2Idx, sec3Idx);
    assert.ok(sec1Body.includes('2026-12-10'), 'T-1 应出现在 T-0~T-2 详版区');
    assert.ok(!sec1Body.includes('2026-12-05'), 'T-6 不应出现在 T-0~T-2 详版区');
    assert.ok(sec2Body.includes('2026-12-05'), 'T-6 应折叠在 T-3~T-7 区');

    // 验证月摘要与子项目摘要
    const monthText = fs.readFileSync(monthly12, 'utf8');
    assert.ok(monthText.includes('2026-12_W1'));
    assert.ok(monthText.includes('2026-12_W2'));
    assert.ok(monthText.includes('严禁任何物理删除'), '月摘要必须继承 [PINNED] 零衰变');
    assert.ok(fs.readFileSync(subView, 'utf8').includes('主角移动速度锁定 6.2m/s'));

    // 往周摘要和滑动视图写入人类手注保护槽，并追加 T-0 (2026-12-11) 原档后重跑覆盖
    const customHumanNote = '<!-- HUMAN_PINNED_NOTES_START -->\n- 人类手注：本周优先保底引擎渲染质量，绝不允许回退！\n<!-- HUMAN_PINNED_NOTES_END -->';
    fs.writeFileSync(
      weeklyW2,
      fs.readFileSync(weeklyW2, 'utf8').replace(/<!-- HUMAN_PINNED_NOTES_START -->[\s\S]*?<!-- HUMAN_PINNED_NOTES_END -->/, customHumanNote),
      'utf8'
    );
    fs.writeFileSync(
      path.join(w2Tools, 'ToolsDev_2026-12-11_记忆系统v21.md'),
      '# 工单 T-20261211-002：记忆系统 v2.1 落地 v1.2.0.6\n- **交付回执**：全量 11/11 PASS\n',
      'utf8'
    );

    execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'summarize-memory.mjs'),
        '--target',
        tmpDir,
        '--scope',
        'all',
        '--date',
        '2026-12-11',
        '--project',
        'all',
      ],
      { encoding: 'utf8' }
    );

    const weeklyW2After = fs.readFileSync(weeklyW2, 'utf8');
    assert.ok(weeklyW2After.includes('T-20261211-002'), '重复运行后同名周摘要应覆盖刷新吸收新原档');
    assert.ok(weeklyW2After.includes('人类手注：本周优先保底引擎渲染质量'), '覆盖重算后必须原样无损保留人类手注保护槽');
    // 零 .tmp 残留
    const leftoverTmp = fs
      .readdirSync(path.dirname(weeklyW2))
      .filter((name) => name.includes('.tmp.'));
    assert.equal(leftoverTmp.length, 0, '原子覆盖不得遗留 .tmp 临时文件');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('11. 防套娃正交隔离：archive-daily-memory.mjs 严格排除派生摘要与 _ACTIVE_MEMORY_VIEW.md，Day 1→Day 3 零嵌套', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-antiloop-'));
  try {
    const syncDir = path.join(tmpDir, 'SimpleFileBrain', 'Human_AI_Sync_Info');
    fs.mkdirSync(syncDir, { recursive: true });
    // 故意在热区放置一份误拷的派生视图和摘要文件名，验证 archive-daily-memory.mjs 绝对排除
    fs.writeFileSync(path.join(syncDir, '_ACTIVE_MEMORY_VIEW.md'), '# 派生视图绝不可入档\n', 'utf8');
    fs.writeFileSync(path.join(syncDir, 'MONTHLY-SUMMARY_2026-12.md'), '# 月摘要绝不可入档\n', 'utf8');
    fs.writeFileSync(path.join(syncDir, '日摘要_2026-12-09.md'), '# 日摘要绝不可入档\n', 'utf8');

    // Day 1 (2026-12-09)
    fs.writeFileSync(path.join(syncDir, 'Agent同步状态-工具开发.md'), '# ToolsDev Day1\n- **核心交付**：DAY1_UNIQUE_TOKEN_AAA\n', 'utf8');
    execFileSync(
      process.execPath,
      [path.join(scriptsDir, 'archive-daily-memory.mjs'), '--target', tmpDir, '--date', '2026-12-09'],
      { encoding: 'utf8' }
    );
    execFileSync(
      process.execPath,
      [path.join(scriptsDir, 'summarize-memory.mjs'), '--target', tmpDir, '--scope', 'all', '--date', '2026-12-09'],
      { encoding: 'utf8' }
    );

    // Day 2 (2026-12-10)：热区写入 Day 2 纯新内容
    fs.writeFileSync(path.join(syncDir, 'Agent同步状态-工具开发.md'), '# ToolsDev Day2\n- **核心交付**：DAY2_UNIQUE_TOKEN_BBB\n', 'utf8');
    const archDay2 = JSON.parse(
      execFileSync(
        process.execPath,
        [path.join(scriptsDir, 'archive-daily-memory.mjs'), '--target', tmpDir, '--date', '2026-12-10'],
        { encoding: 'utf8' }
      )
    );
    // 确认 3 份伪装派生文件均未进入 writtenFiles
    assert.equal(
      archDay2.writtenFiles.some((f) => /_ACTIVE_MEMORY_VIEW|MONTHLY-SUMMARY|日摘要_/.test(f)),
      false,
      'archive-daily-memory.mjs 必须排除所有派生摘要与 _ACTIVE_MEMORY_VIEW.md'
    );

    execFileSync(
      process.execPath,
      [path.join(scriptsDir, 'summarize-memory.mjs'), '--target', tmpDir, '--scope', 'all', '--date', '2026-12-10'],
      { encoding: 'utf8' }
    );

    // 验证 Day 2 日摘要只包含 Day 2，绝不把 Day 1 正文套娃塞进 Day 2 日摘要
    const day2SummaryPath = path.join(
      tmpDir,
      'SimpleFileBrain',
      'MemoryArchive',
      '2026',
      '12',
      'W2',
      'daily_summary',
      '日摘要_2026-12-10.md'
    );
    const day2Text = fs.readFileSync(day2SummaryPath, 'utf8');
    assert.ok(day2Text.includes('DAY2_UNIQUE_TOKEN_BBB'));
    assert.equal(day2Text.includes('DAY1_UNIQUE_TOKEN_AAA'), false, 'Day 2 日摘要严禁嵌套 Day 1 正文');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('12. setup-native-cli-tools.mjs 跨平台 Release 资产匹配与 SIMD 优先级（纯离线确定性）', () => {
  const ktxAssets = [
    { name: 'KTX-Software-4.4.2-Windows-x64.exe', browser_download_url: 'https://example.invalid/win-x64.exe', size: 6417024 },
    { name: 'KTX-Software-4.4.2-Windows-arm64.exe', browser_download_url: 'https://example.invalid/win-arm64.exe', size: 6177000 },
    { name: 'KTX-Software-4.4.2-Darwin-arm64.pkg', browser_download_url: 'https://example.invalid/mac-arm64.pkg', size: 6785000 },
    { name: 'KTX-Software-4.4.2-Darwin-x86_64.pkg', browser_download_url: 'https://example.invalid/mac-x64.pkg', size: 7030000 },
    { name: 'KTX-Software-4.4.2-Linux-x86_64.tar.bz2', browser_download_url: 'https://example.invalid/lin-x64.tar.bz2', size: 7030000 },
  ];
  const astcAssets = [
    { name: 'astcenc-5.7.1-windows-x64.zip', browser_download_url: 'https://example.invalid/astc-win-x64.zip', size: 1662000 },
    { name: 'astcenc-5.7.1-macos-universal.zip', browser_download_url: 'https://example.invalid/astc-mac.zip', size: 1066000 },
    { name: 'astcenc-5.7.1-linux-x64.zip', browser_download_url: 'https://example.invalid/astc-lin-x64.zip', size: 3635000 },
  ];

  assert.equal(selectReleaseAsset('toktx', ktxAssets, 'win32', 'x64')?.archiveType, 'nsis-exe');
  assert.equal(selectReleaseAsset('toktx', ktxAssets, 'darwin', 'arm64')?.name, 'KTX-Software-4.4.2-Darwin-arm64.pkg');
  assert.equal(selectReleaseAsset('toktx', ktxAssets, 'linux', 'x64')?.archiveType, 'tar-bz2');
  assert.equal(selectReleaseAsset('astcenc', astcAssets, 'win32', 'x64')?.archiveType, 'zip');
  assert.equal(selectReleaseAsset('astcenc', astcAssets, 'darwin', 'arm64')?.name, 'astcenc-5.7.1-macos-universal.zip');
  assert.equal(selectReleaseAsset('astcenc', astcAssets, 'linux', 'x64')?.name, 'astcenc-5.7.1-linux-x64.zip');

  // SIMD 优先级：x64 优先 avx2 > sse4.1 > sse2 > 通用；arm64 优先 neon
  assert.deepEqual(getPreferredExecutableNames('astcenc', 'win32', 'x64'), [
    'astcenc-avx2.exe',
    'astcenc-sse4.1.exe',
    'astcenc-sse2.exe',
    'astcenc.exe',
  ]);
  assert.deepEqual(getPreferredExecutableNames('astcenc', 'linux', 'arm64'), [
    'astcenc-neon',
    'astcenc',
  ]);

  const fallbackWin = buildFallbackReleaseAsset('astcenc', 'win32', 'x64');
  assert.match(fallbackWin.name, /^astcenc-.*-windows-x64\.zip$/);
  assert.equal(fallbackWin.archiveType, 'zip');
});

test('13. setup-native-cli-tools.mjs --dry-run / --check 与 tools-bin 隔离探测及幂等跳过（零外网依赖）', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-skill-native-cli-'));
  try {
    const toolsBinDir = path.join(tmpDir, 'tools-bin');

    // 13.1 CLI --install --dry-run --json 严格零磁盘写入、零外网请求
    const dryOut = execFileSync(
      process.execPath,
      [
        path.join(scriptsDir, 'setup-native-cli-tools.mjs'),
        '--install',
        '--dry-run',
        '--json',
        '--tools-dir',
        toolsBinDir,
        '--tools',
        'toktx,astcenc',
      ],
      { encoding: 'utf8' }
    );
    const dryJson = JSON.parse(dryOut);
    assert.equal(dryJson.ok, true);
    assert.equal(dryJson.mode, 'install');
    assert.equal(dryJson.dryRun, true);
    assert.equal(dryJson.toolsDirHasGit, false);
    assert.equal(dryJson.actions.length, 2);
    assert.equal(dryJson.actions.every((a) => a.status === 'planned-dry-run'), true);
    assert.equal(fs.existsSync(toolsBinDir), false, '--dry-run 不得在磁盘创建 tools-bin/');

    // 13.2 在临时 tools-bin/ 构造模拟二进制 + 注入 mock verifier，验证优先选中 avx2 且二次 --install 幂等跳过
    const ext = process.platform === 'win32' ? '.exe' : '';
    const toktxDir = path.join(toolsBinDir, 'toktx');
    const astcDir = path.join(toolsBinDir, 'astcenc');
    fs.mkdirSync(toktxDir, { recursive: true });
    fs.mkdirSync(astcDir, { recursive: true });
    fs.writeFileSync(path.join(toktxDir, `toktx${ext}`), 'stub', 'utf8');
    fs.writeFileSync(path.join(astcDir, `astcenc-sse4.1${ext}`), 'stub', 'utf8');
    fs.writeFileSync(path.join(astcDir, `astcenc-avx2${ext}`), 'stub', 'utf8');

    const mockVerifier = (exePath) => {
      const base = path.basename(exePath).toLowerCase();
      if (base.startsWith('toktx')) return { ok: true, version: 'toktx v4.4.2' };
      if (base.includes('avx2')) return { ok: true, version: 'astcenc 5.7.1 (avx2)' };
      if (base.includes('sse4.1')) return { ok: true, version: 'astcenc 5.7.1 (sse4.1)' };
      return { ok: false, version: '' };
    };

    const bestAstc = findWorkingExecutableInDir('astcenc', astcDir, process.platform, 'x64', mockVerifier);
    assert.ok(bestAstc);
    assert.equal(bestAstc.simdVariant, 'avx2');

    const probe = probeNativeCliTools({
      toolsDir: toolsBinDir,
      platform: process.platform,
      arch: 'x64',
      verifier: mockVerifier,
      includePath: false,
    });
    assert.equal(probe.toolsDirHasGit, false);
    assert.equal(probe.tools.toktx.installed, true);
    assert.equal(probe.tools.toktx.source, 'tools-bin');
    assert.equal(probe.tools.astcenc.installed, true);
    assert.equal(probe.tools.astcenc.simdVariant, 'avx2');

    // 模拟已安装状态下跑 --install：应全部 skipped-existing 且产出零盘符 manifest
    const idempotentRun = await runSetupNativeCliTools({
      mode: 'install',
      toolsDir: toolsBinDir,
      platform: process.platform,
      arch: 'x64',
      verifier: mockVerifier,
      includePath: false,
    });
    assert.equal(idempotentRun.ok, true);
    assert.equal(idempotentRun.allInstalled, true);
    assert.equal(idempotentRun.actions.every((a) => a.status === 'skipped-existing'), true);
    assert.equal(idempotentRun.manifestWritten, true);

    const manifestRaw = fs.readFileSync(path.join(toolsBinDir, 'tools-bin-manifest.json'), 'utf8');
    assert.equal(/[A-Za-z]:\\/.test(manifestRaw), false, 'tools-bin-manifest.json 不得含本机盘符');

    // 验证环境变量 FT_TOOLS_BIN_DIR 解析优先级
    assert.equal(
      resolveToolsDir({ env: { FT_TOOLS_BIN_DIR: toolsBinDir } }),
      path.resolve(toolsBinDir)
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
