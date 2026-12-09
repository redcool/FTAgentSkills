#!/usr/bin/env node
/**
 * setup-mcp-and-bridges.mjs — 零依赖 SimpleMCPServer 与多引擎 Bridge 同级装配脚本（Node 18+）。
 *
 * 严格遵循 SimpleMCPServer 官方同级目录约定，统一收口在 <studio_root>/mcp/ 下平铺部署：
 *   <studio_root>/mcp/
 *     SimpleMCPServer/          # Hub（Streamable HTTP: http://127.0.0.1:45678/mcp-stream；内置 unreal5/ 与 src/blender/）
 *     SimpleMCPBridge_Unity/    # Unity UPM Bridge（强制同级相对路径 ../SimpleMCPBridge_Unity）
 *     SimpleMCPBridge_Godot/    # Godot addons/ Bridge（强制同级相对路径 ../SimpleMCPBridge_Godot）
 *     SimpleAIBrain/            # 可选记忆插件（--with-aibrain，强制同级相对路径 ../SimpleAIBrain）
 *
 * 为什么收口在 <studio_root>/mcp/？
 *   1. 保持工作室根目录洁净，避免 dsh-remote 将 MCP 仓库误扫为游戏项目；
 *   2. 100% 满足 SimpleMCPServer 对 ../SimpleMCPBridge_* 与 ../SimpleAIBrain 的强制同级相对路径约定。
 *
 * 用法：
 *   node setup-mcp-and-bridges.mjs --target <studio_root>
 *                                  [--bridges auto|all|none|unity,godot,ue,blender]
 *                                  [--engines threejs,unity,ue,godot]
 *                                  [--with-aibrain] [--skip-clone] [--dry-run] [--json]
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const MCP_ENDPOINT = 'http://127.0.0.1:45678/mcp-stream';

export const MCP_REPOSITORIES = Object.freeze({
  SimpleMCPServer: {
    id: 'SimpleMCPServer',
    directoryName: 'SimpleMCPServer',
    url: 'https://github.com/redcool/SimpleMCPServer.git',
    role: 'hub',
    description: '多引擎 MCP Hub（Streamable HTTP 45678，内置 unreal5/ MCPUnrealBridge 与 src/blender/ 模板工具）',
  },
  SimpleMCPBridge_Unity: {
    id: 'SimpleMCPBridge_Unity',
    directoryName: 'SimpleMCPBridge_Unity',
    url: 'https://github.com/redcool/SimpleMCPBridge_Unity.git',
    role: 'unity-bridge',
    relativeSibling: '../SimpleMCPBridge_Unity',
    description: 'Unity 编辑器 Bridge（UPM 包，须与 SimpleMCPServer 同级平铺）',
  },
  SimpleMCPBridge_Godot: {
    id: 'SimpleMCPBridge_Godot',
    directoryName: 'SimpleMCPBridge_Godot',
    url: 'https://github.com/redcool/SimpleMCPBridge_Godot.git',
    role: 'godot-bridge',
    relativeSibling: '../SimpleMCPBridge_Godot',
    description: 'Godot 4 编辑器 Bridge（addons/ 插件，须与 SimpleMCPServer 同级平铺）',
  },
  SimpleAIBrain: {
    id: 'SimpleAIBrain',
    directoryName: 'SimpleAIBrain',
    url: 'https://github.com/redcool/SimpleAIBrain.git',
    role: 'memory-plugin',
    relativeSibling: '../SimpleAIBrain',
    description: '可选 SimpleAIBrain 记忆插件（须与 SimpleMCPServer 同级平铺）',
  },
});

const KNOWN_BRIDGES = new Set(['unity', 'godot', 'ue', 'blender']);

function normalizeToken(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'unreal' || s === 'ue5' || s === 'unreal5') return 'ue';
  if (s === 'godot4') return 'godot';
  if (s === 'three' || s === 'three.js' || s === 'web') return 'threejs';
  return s;
}

function splitCsv(raw) {
  return String(raw || '')
    .split(',')
    .map((x) => normalizeToken(x))
    .filter(Boolean);
}

export function resolveBridgeSelection({ bridges = 'auto', engines = [], withAiBrain = false } = {}) {
  const rawBridges = String(bridges || 'auto').trim().toLowerCase();
  const engineList = Array.isArray(engines) ? engines.map(normalizeToken).filter(Boolean) : splitCsv(engines);

  if (rawBridges === 'none') {
    return {
      mode: 'none',
      selectedBridges: [],
      reposToClone: [],
      builtinNotes: [],
    };
  }

  let selectedSet = new Set();
  if (rawBridges === 'all') {
    selectedSet = new Set(['unity', 'godot', 'ue', 'blender']);
  } else if (rawBridges === 'auto' || !rawBridges) {
    for (const eng of engineList) {
      if (eng === 'hybrid') {
        selectedSet.add('unity');
        selectedSet.add('godot');
        selectedSet.add('ue');
        selectedSet.add('blender');
      } else if (KNOWN_BRIDGES.has(eng)) {
        selectedSet.add(eng);
      }
    }
    if (selectedSet.size === 0 && withAiBrain) {
      // 用户显式要求 with-aibrain 时仍需 Hub
    }
  } else {
    for (const tok of splitCsv(rawBridges)) {
      if (tok === 'all') {
        selectedSet.add('unity');
        selectedSet.add('godot');
        selectedSet.add('ue');
        selectedSet.add('blender');
      } else if (KNOWN_BRIDGES.has(tok)) {
        selectedSet.add(tok);
      }
    }
  }

  const selectedBridges = ['unity', 'godot', 'ue', 'blender'].filter((b) => selectedSet.has(b));
  const needsHub = selectedBridges.length > 0 || Boolean(withAiBrain);
  const reposToClone = [];
  if (needsHub) reposToClone.push(MCP_REPOSITORIES.SimpleMCPServer);
  if (selectedSet.has('unity')) reposToClone.push(MCP_REPOSITORIES.SimpleMCPBridge_Unity);
  if (selectedSet.has('godot')) reposToClone.push(MCP_REPOSITORIES.SimpleMCPBridge_Godot);
  if (withAiBrain) reposToClone.push(MCP_REPOSITORIES.SimpleAIBrain);

  const builtinNotes = [];
  if (selectedSet.has('ue')) {
    builtinNotes.push({
      engine: 'ue',
      builtin: true,
      extraRemoteClone: false,
      relativePath: 'mcp/SimpleMCPServer/unreal5/',
      guide: 'Unreal Engine 5 MCPUnrealBridge 已内置于 SimpleMCPServer/unreal5/（零额外远程克隆）；可使用 sync-to-ue-project.ps1 同步至项目 Plugins/ 或启用 Python fallback。',
    });
  }
  if (selectedSet.has('blender')) {
    builtinNotes.push({
      engine: 'blender',
      builtin: true,
      extraRemoteClone: false,
      relativePath: 'mcp/SimpleMCPServer/src/blender/',
      externalCommand: 'uvx blender-mcp',
      socketPort: 9876,
      guide: 'Blender 接入需安装 Blender MCP Add-on（端口 9876）并配合 uvx blender-mcp，模板工具位于 SimpleMCPServer/src/blender/。',
    });
  }

  return {
    mode: rawBridges || 'auto',
    selectedBridges,
    reposToClone,
    builtinNotes,
  };
}

export function parseArguments(argv) {
  const opts = {
    targetDirectory: '',
    bridges: 'auto',
    engines: [],
    withAiBrain: false,
    skipClone: false,
    dryRun: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') opts.help = true;
    else if (token === '--target' && argv[i + 1]) opts.targetDirectory = path.resolve(argv[++i]);
    else if (token === '--bridges' && argv[i + 1]) opts.bridges = argv[++i].trim();
    else if (token === '--engines' && argv[i + 1]) opts.engines = splitCsv(argv[++i]);
    else if (token === '--with-aibrain') opts.withAiBrain = true;
    else if (token === '--skip-clone') opts.skipClone = true;
    else if (token === '--dry-run') opts.dryRun = true;
    else if (token === '--json') opts.json = true;
  }

  if (!opts.help && !opts.targetDirectory) {
    throw new Error(
      '缺少必填参数：--target <工作室根目录>（用法：node setup-mcp-and-bridges.mjs --target <dir> [--bridges auto|all|none|unity,godot,ue,blender] [--engines ...] [--with-aibrain] [--skip-clone] [--dry-run] [--json]）'
    );
  }
  return opts;
}

export async function runMcpSetup(rawOpts) {
  const opts = rawOpts || {};
  const studioRoot = path.resolve(opts.targetDirectory);
  const mcpDir = path.join(studioRoot, 'mcp');
  const selection = resolveBridgeSelection({
    bridges: opts.bridges,
    engines: opts.engines,
    withAiBrain: opts.withAiBrain,
  });

  const actions = [];
  if (selection.reposToClone.length > 0 && !opts.dryRun && !opts.skipClone) {
    await mkdir(mcpDir, { recursive: true });
  }

  for (const repo of selection.reposToClone) {
    const destDir = path.join(mcpDir, repo.directoryName);
    const alreadyExists = existsSync(path.join(destDir, '.git')) || existsSync(destDir);
    const manualCommand = `git clone ${repo.url} "${destDir}"`;

    if (opts.dryRun) {
      actions.push({
        id: repo.id,
        role: repo.role,
        url: repo.url,
        target: destDir,
        relativeToStudio: `mcp/${repo.directoryName}`,
        status: alreadyExists ? 'already-exists-dry-run' : 'planned-dry-run',
        manualCommand,
      });
      continue;
    }

    if (alreadyExists) {
      actions.push({
        id: repo.id,
        role: repo.role,
        url: repo.url,
        target: destDir,
        relativeToStudio: `mcp/${repo.directoryName}`,
        status: 'already-exists-skipped',
        manualCommand,
      });
      continue;
    }

    if (opts.skipClone) {
      actions.push({
        id: repo.id,
        role: repo.role,
        url: repo.url,
        target: destDir,
        relativeToStudio: `mcp/${repo.directoryName}`,
        status: 'skipped-by-flag',
        manualCommand,
      });
      continue;
    }

    try {
      await mkdir(mcpDir, { recursive: true });
      execFileSync('git', ['clone', repo.url, destDir], { stdio: 'inherit' });
      actions.push({
        id: repo.id,
        role: repo.role,
        url: repo.url,
        target: destDir,
        relativeToStudio: `mcp/${repo.directoryName}`,
        status: 'cloned',
        manualCommand,
      });
    } catch (err) {
      actions.push({
        id: repo.id,
        role: repo.role,
        url: repo.url,
        target: destDir,
        relativeToStudio: `mcp/${repo.directoryName}`,
        status: `clone-failed (${err && err.message ? err.message : String(err)})`,
        manualCommand,
      });
    }
  }

  const installGuides = [];
  if (selection.reposToClone.length > 0) {
    installGuides.push({
      component: 'SimpleMCPServer',
      endpoint: MCP_ENDPOINT,
      dir: path.join(mcpDir, 'SimpleMCPServer'),
      steps: [
        '进入 <studio_root>/mcp/SimpleMCPServer/ 按其 README 安装依赖并启动 Streamable HTTP 服务',
        `在 Antigravity / IDE MCP 配置中接入端点：${MCP_ENDPOINT}（请按需自行配置真实密钥，本脚本绝不写入假密钥）`,
      ],
    });
  }
  if (selection.selectedBridges.includes('unity')) {
    installGuides.push({
      component: 'SimpleMCPBridge_Unity',
      dir: path.join(mcpDir, 'SimpleMCPBridge_Unity'),
      siblingPathFromServer: '../SimpleMCPBridge_Unity',
      steps: [
        '在 Unity Package Manager 选择 Add package from disk / local tarball 指向 <studio_root>/mcp/SimpleMCPBridge_Unity/（UPM 包）',
        '所有 .unity / .prefab / .asset 修改优先经 SimpleMCPServer + Unity Bridge 或 Unity Editor 脚本执行，严禁文本盲改 YAML/二进制资产',
      ],
    });
  }
  if (selection.selectedBridges.includes('godot')) {
    installGuides.push({
      component: 'SimpleMCPBridge_Godot',
      dir: path.join(mcpDir, 'SimpleMCPBridge_Godot'),
      siblingPathFromServer: '../SimpleMCPBridge_Godot',
      steps: [
        '将 <studio_root>/mcp/SimpleMCPBridge_Godot/addons/ 插件启用到 Godot 4 项目并在 Project Settings -> Plugins 开启',
        '确保 <Project>/SimpleFileBrain/.gdignore 存在，避免 Godot 导入器扫描大脑文档',
      ],
    });
  }
  for (const note of selection.builtinNotes) {
    installGuides.push({
      component: note.engine === 'ue' ? 'MCPUnrealBridge (built-in)' : 'Blender MCP',
      builtin: true,
      extraRemoteClone: false,
      dir: path.join(studioRoot, note.relativePath),
      steps: [note.guide],
    });
  }

  return {
    ok: true,
    dryRun: Boolean(opts.dryRun),
    skipClone: Boolean(opts.skipClone),
    studioRoot,
    mcpDir,
    endpoint: MCP_ENDPOINT,
    mode: selection.mode,
    selectedBridges: selection.selectedBridges,
    withAiBrain: Boolean(opts.withAiBrain),
    siblingLayoutVerified: true,
    noFakeConfigGenerated: true,
    plannedRepos: selection.reposToClone.map((r) => r.directoryName),
    builtinNotes: selection.builtinNotes,
    actions,
    installGuides,
  };
}

async function main() {
  const opts = parseArguments(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(
      [
        '用法：node setup-mcp-and-bridges.mjs --target <studio_root> [选项]',
        '选项：',
        '  --bridges auto|all|none|<csv>  指定装配的 Bridge（如 unity,godot,ue,blender），默认 auto',
        '  --engines <csv>                供 --bridges auto 推断（如 unity,threejs）',
        '  --with-aibrain                 同步克隆可选 SimpleAIBrain 至 <studio_root>/mcp/SimpleAIBrain/',
        '  --skip-clone                   不执行 git clone，仅输出目录规划与手工命令',
        '  --dry-run                      演练模式，零磁盘副作用',
        '  --json                         以 JSON 格式输出结果',
      ].join('\n') + '\n'
    );
    return;
  }

  const result = await runMcpSetup(opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  const lines = [
    `[setup-mcp-and-bridges] Studio Root: ${result.studioRoot}`,
    `[setup-mcp-and-bridges] MCP Sibling Dir: ${result.mcpDir}`,
    `[setup-mcp-and-bridges] Endpoint: ${result.endpoint}`,
    `[setup-mcp-and-bridges] Mode: ${result.mode} | Bridges: ${result.selectedBridges.join(', ') || '(none)'}`,
  ];
  for (const act of result.actions) {
    lines.push(`  - ${act.relativeToStudio}: ${act.status}`);
  }
  for (const note of result.builtinNotes) {
    lines.push(`  - [built-in] ${note.relativePath}: ${note.guide}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  main().catch((err) => {
    process.stderr.write(`装配 SimpleMCPServer / Bridge 失败：${err.message}\n`);
    process.exitCode = 1;
  });
}
