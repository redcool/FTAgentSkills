#!/usr/bin/env node
/**
 * setup-dsh-and-remote.mjs — FT Studio Step 1 + Step 2 零依赖一体化装配脚本（Node 18+）。
 *
 * 职责：
 *   Step 1：检测本机 dsh（https://github.com/deepseek-ai/deepseek-harness）与 ag/agy CLI
 *           安装与登录就绪线索；若缺失或未完成账号登录/API Key 授权，输出结构化
 *           humanActionRequired 清单，明确提示 Agent 暂停等待人类操作。
 *   Step 2：将 dsh-remote（https://github.com/redcool/dsh-remote-ngrok.git）幂等装配到
 *           单根目录 <studio_root>/dsh-remote/，按需安装 npm 依赖，无损幂等合并
 *           config.json（保留既有 token/密码/密钥），并输出 AG Web 总控台启动指引。
 *
 * 用法：
 *   node scripts/setup-dsh-and-remote.mjs --target <studio_root> [--port 3200]
 *                                         [--skip-clone] [--skip-npm-install]
 *                                         [--dry-run] [--json]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const DSH_REPO_URL = 'https://github.com/deepseek-ai/deepseek-harness';
export const DSH_REMOTE_REPO_URL = 'https://github.com/redcool/dsh-remote-ngrok.git';

function normalizePathKey(p) {
  return path.resolve(String(p || '')).replace(/[\\/]+$/, '').toLowerCase();
}

function sanitizeStudioId(rawName) {
  const cleaned = String(rawName || 'Studio')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'Studio';
}

export function parseArguments(argv) {
  const opts = {
    targetDirectory: '',
    port: 3200,
    configFile: '',
    skipClone: false,
    skipNpmInstall: false,
    dryRun: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--target' && argv[i + 1]) {
      opts.targetDirectory = path.resolve(argv[++i]);
    } else if (token === '--port' && argv[i + 1]) {
      const p = Number(argv[++i]);
      if (Number.isInteger(p) && p >= 1024 && p <= 65535) opts.port = p;
    } else if (token === '--config-file' && argv[i + 1]) {
      opts.configFile = path.resolve(argv[++i]);
    } else if (token === '--skip-clone') {
      opts.skipClone = true;
    } else if (token === '--skip-npm-install') {
      opts.skipNpmInstall = true;
    } else if (token === '--dry-run') {
      opts.dryRun = true;
    } else if (token === '--json') {
      opts.json = true;
    }
  }
  if (!opts.targetDirectory) {
    throw new Error('缺少必填参数：--target <studio_root>');
  }
  return opts;
}

function probeExecutable(candidates, versionArgs = ['--version']) {
  const isWin = process.platform === 'win32';
  const locator = isWin ? 'where' : 'which';
  for (const name of candidates) {
    let resolvedPath = '';
    if (path.isAbsolute(name)) {
      if (existsSync(name)) resolvedPath = name;
    } else {
      try {
        const out = execFileSync(locator, [name], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
          timeout: 3000,
        }).trim();
        if (out) resolvedPath = out.split(/\r?\n/)[0].trim();
      } catch {
        // not in PATH
      }
    }
    if (!resolvedPath) continue;
    let version = '';
    try {
      const vOut = execFileSync(resolvedPath, versionArgs, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 4000,
      }).trim();
      version = vOut.split(/\r?\n/)[0].trim().slice(0, 80);
    } catch {
      version = 'detected';
    }
    return { installed: true, command: name, path: resolvedPath, version };
  }
  return { installed: false, command: candidates[0] || '', path: '', version: '' };
}

export function detectRuntimeStatus(env = process.env, homeDir = os.homedir()) {
  const isWin = process.platform === 'win32';
  const localAppData = env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');

  // 1. 检测 dsh（deepseek-harness）
  const dshProbe = probeExecutable(isWin ? ['dsh.exe', 'dsh.cmd', 'dsh'] : ['dsh'], ['--version']);
  const dshHomeCandidates = [
    env.DSH_HOME || '',
    path.join(homeDir, '.dsh'),
  ].filter(Boolean);
  const dshHomeFound = dshHomeCandidates.find((d) => existsSync(d)) || '';
  const dshHasConfigClue = Boolean(
    dshHomeFound &&
      ['config.json', 'settings.json', 'auth.json', 'credentials.json'].some((f) => existsSync(path.join(dshHomeFound, f)))
  );
  const dshHasApiKeyEnv = Boolean(env.DEEPSEEK_API_KEY || env.OPENAI_API_KEY || env.ANTHROPIC_API_KEY);
  const dshLoginReady = Boolean(dshProbe.installed && (dshHasConfigClue || dshHasApiKeyEnv));

  // 2. 检测 Antigravity CLI（agy / ag）
  const agyCandidates = isWin
    ? [
        'agy.exe',
        'agy.cmd',
        'agy',
        path.join(localAppData, 'agy', 'bin', 'agy.exe'),
        path.join(homeDir, 'AppData', 'Local', 'agy', 'bin', 'agy.exe'),
      ]
    : ['agy', 'antigravity'];
  const agyProbe = probeExecutable(agyCandidates, ['--version']);
  const agyHomeDir = path.join(homeDir, '.gemini', 'antigravity-cli');
  const agDesktopDir = path.join(homeDir, '.gemini', 'antigravity');
  const agyHasProfileClue = Boolean(
    existsSync(agyHomeDir) || existsSync(agDesktopDir) || Boolean(env.ANTIGRAVITY_LS_ADDRESS)
  );
  const agyLoginReady = Boolean(agyProbe.installed && agyHasProfileClue);

  const humanActionRequired = [];
  if (!dshProbe.installed) {
    humanActionRequired.push({
      id: 'install-dsh',
      tool: 'dsh',
      severity: 'recommended',
      mustPauseForHuman: true,
      reason: '未检测到 dsh（deepseek-harness），如需使用 DSH Agent 运行时请由人类安装并完成 API Key 登录。',
      installUrl: DSH_REPO_URL,
      commands: [
        `# 参考官方仓库安装 dsh：${DSH_REPO_URL}`,
        'npm install -g @deepseek-ai/dsh   # 或按官方文档安装',
        'dsh                               # 首次运行按提示完成模型与 API Key 配置',
      ],
    });
  } else if (!dshLoginReady) {
    humanActionRequired.push({
      id: 'login-dsh',
      tool: 'dsh',
      severity: 'action-required',
      mustPauseForHuman: true,
      reason: '已检测到 dsh，但未发现本机配置或 API Key 就绪线索，请人类手动运行 dsh 完成登录/Key 配置。',
      installUrl: DSH_REPO_URL,
      commands: ['dsh   # 在终端完成账号登录或配置 API Key 后通知 Agent 继续'],
    });
  }

  if (!agyProbe.installed) {
    humanActionRequired.push({
      id: 'install-agy',
      tool: 'agy',
      severity: 'required-for-ag-web',
      mustPauseForHuman: true,
      reason: '未检测到 Antigravity CLI（agy），Web 版 AG 控制台与批量会话拉起依赖 agy CLI。',
      installUrl: 'https://antigravity.google',
      commands: [
        '# 请安装 Antigravity Desktop / CLI（agy）并确保 agy 在 PATH 中',
        'agy login   # 或打开 Antigravity 桌面客户端完成账号登录',
      ],
    });
  } else if (!agyLoginReady) {
    humanActionRequired.push({
      id: 'login-agy',
      tool: 'agy',
      severity: 'action-required',
      mustPauseForHuman: true,
      reason: '已检测到 agy CLI，但未发现 ~/.gemini/antigravity* 登录配置目录，请人类完成账号登录。',
      installUrl: 'https://antigravity.google',
      commands: ['agy login   # 完成后在终端确认 agy models 可正常返回再通知 Agent 继续'],
    });
  }

  return {
    dsh: {
      installed: dshProbe.installed,
      path: dshProbe.path,
      version: dshProbe.version,
      homeDir: dshHomeFound,
      loginClueReady: dshLoginReady,
    },
    agy: {
      installed: agyProbe.installed,
      path: agyProbe.path,
      version: agyProbe.version,
      profileDir: existsSync(agyHomeDir) ? agyHomeDir : (existsSync(agDesktopDir) ? agDesktopDir : ''),
      loginClueReady: agyLoginReady,
    },
    needsHumanPause: humanActionRequired.length > 0,
    humanActionRequired,
  };
}

/**
 * 无损幂等合并 dsh-remote config.json：
 * - 完整保留用户既有 proxy_password / ngrok_token / ngrok_host / projects / extra_dirs / hidden_conversations 等密钥与配置；
 * - 确保默认工作区与工作室指向 studioRoot，且 inbox_dir 指向 <studioRoot>/SimpleFileBrain/Agent_Inbox。
 */
export function mergeDshRemoteConfig(existingConfig, { studioRoot, studioId, studioName, port = 3200 }) {
  const base = existingConfig && typeof existingConfig === 'object' && !Array.isArray(existingConfig)
    ? JSON.parse(JSON.stringify(existingConfig))
    : {};
  const resolvedRoot = path.resolve(String(studioRoot));
  const rootKey = normalizePathKey(resolvedRoot);
  const finalName = String(studioName || path.basename(resolvedRoot) || 'FTStudio').trim();
  const finalId = sanitizeStudioId(studioId || finalName);

  if (!base.proxy_user) base.proxy_user = 'dsh';
  if (base.proxy_port == null && port && port !== 3200) base.proxy_port = port;

  const ag = base.antigravity && typeof base.antigravity === 'object' && !Array.isArray(base.antigravity)
    ? base.antigravity
    : {};
  base.antigravity = ag;

  if (ag.default_mode == null) ag.default_mode = 'bypass';
  const expectedInboxDir = path.join(resolvedRoot, 'SimpleFileBrain', 'Agent_Inbox');
  if (!ag.inbox_dir) ag.inbox_dir = expectedInboxDir;

  const extraDirs = Array.isArray(ag.extra_dirs) ? ag.extra_dirs.slice() : [];
  if (!extraDirs.some((d) => normalizePathKey(d) === rootKey)) {
    extraDirs.unshift(resolvedRoot);
  }
  ag.extra_dirs = extraDirs;

  const workspaces = Array.isArray(ag.workspaces) ? ag.workspaces.slice() : [];
  let matchedWs = workspaces.find((w) => w && w.cwd && normalizePathKey(w.cwd) === rootKey);
  if (!matchedWs) {
    matchedWs = { id: finalId, name: finalName, cwd: resolvedRoot };
    workspaces.push(matchedWs);
  }
  ag.workspaces = workspaces;
  if (!ag.default_workspace) {
    ag.default_workspace = matchedWs.id;
  }

  const projects = Array.isArray(ag.projects) ? ag.projects.slice() : [];
  const hasStudioProject = projects.some(
    (p) => p && (String(p.id).toLowerCase() === matchedWs.id.toLowerCase() || (p.cwd && normalizePathKey(p.cwd) === rootKey))
  );
  if (!hasStudioProject) {
    projects.push({
      id: matchedWs.id,
      name: finalName,
      cwd: resolvedRoot,
    });
  }
  ag.projects = projects;

  return base;
}

function hasExternalDependencies(pkgJsonPath) {
  if (!existsSync(pkgJsonPath)) return false;
  try {
    const parsed = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    const deps = parsed && parsed.dependencies && typeof parsed.dependencies === 'object'
      ? Object.keys(parsed.dependencies)
      : [];
    return deps.length > 0;
  } catch {
    return false;
  }
}

export async function runSetup(options) {
  const studioRoot = path.resolve(options.targetDirectory);
  const studioName = path.basename(studioRoot) || 'FTStudio';
  const studioId = sanitizeStudioId(studioName);
  const dshRemoteDir = path.join(studioRoot, 'dsh-remote');
  const proxyDir = path.join(dshRemoteDir, 'proxy');
  const configFile = options.configFile || path.join(dshRemoteDir, 'config.json');
  const legacyProxyConfigFile = path.join(proxyDir, 'config.json');

  const runtime = detectRuntimeStatus();
  const actions = [];

  // Step 2.1: 幂等克隆 dsh-remote 至 <studio_root>/dsh-remote/
  let cloneStatus = 'planned';
  if (existsSync(path.join(dshRemoteDir, '.git'))) {
    cloneStatus = 'already-cloned';
  } else if (options.skipClone) {
    cloneStatus = 'skipped-by-flag';
  } else if (options.dryRun) {
    cloneStatus = 'planned-dry-run';
  } else {
    await mkdir(studioRoot, { recursive: true });
    try {
      execFileSync('git', ['clone', DSH_REMOTE_REPO_URL, dshRemoteDir], { stdio: 'inherit' });
      cloneStatus = 'cloned';
    } catch (err) {
      cloneStatus = `clone-failed (${err.message})`;
    }
  }
  actions.push({
    step: 'clone-dsh-remote',
    target: dshRemoteDir,
    repoUrl: DSH_REMOTE_REPO_URL,
    status: cloneStatus,
    manualCommand: `git clone ${DSH_REMOTE_REPO_URL} "${dshRemoteDir}"`,
  });

  // Step 2.2: 仅在存在外部依赖且缺 node_modules 时按需 npm install
  const proxyPkgPath = path.join(proxyDir, 'package.json');
  const rootPkgPath = path.join(dshRemoteDir, 'package.json');
  const npmTargetDir = hasExternalDependencies(proxyPkgPath)
    ? proxyDir
    : (hasExternalDependencies(rootPkgPath) ? dshRemoteDir : '');
  let npmStatus = 'not-needed';
  if (npmTargetDir) {
    const nodeModulesDir = path.join(npmTargetDir, 'node_modules');
    if (existsSync(nodeModulesDir) && statSync(nodeModulesDir).isDirectory()) {
      npmStatus = 'already-installed';
    } else if (options.skipNpmInstall) {
      npmStatus = 'skipped-by-flag';
    } else if (options.dryRun) {
      npmStatus = 'planned-dry-run';
    } else {
      const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      try {
        execFileSync(npmBin, ['install', '--no-audit', '--no-fund'], { cwd: npmTargetDir, stdio: 'inherit' });
        npmStatus = 'installed';
      } catch (err) {
        npmStatus = `npm-install-failed (${err.message})`;
      }
    }
  }
  actions.push({
    step: 'npm-install',
    target: npmTargetDir || proxyDir,
    status: npmStatus,
  });

  // Step 2.3: 无损幂等写入/合并 config.json（若 proxy/config.json 已存在则同步合并，严禁覆盖已有密钥）
  let existingCfg = {};
  if (existsSync(configFile)) {
    try {
      existingCfg = JSON.parse(readFileSync(configFile, 'utf8'));
    } catch {
      existingCfg = {};
    }
  }
  const mergedCfg = mergeDshRemoteConfig(existingCfg, {
    studioRoot,
    studioId,
    studioName,
    port: options.port,
  });

  let configStatus = 'planned-dry-run';
  if (!options.dryRun) {
    await mkdir(path.dirname(configFile), { recursive: true });
    await writeFile(configFile, `${JSON.stringify(mergedCfg, null, 2)}\n`, 'utf8');
    configStatus = existsSync(configFile) ? 'merged-and-written' : 'written';

    if (configFile !== legacyProxyConfigFile && existsSync(legacyProxyConfigFile)) {
      try {
        const legacyExisting = JSON.parse(readFileSync(legacyProxyConfigFile, 'utf8'));
        const legacyMerged = mergeDshRemoteConfig(legacyExisting, {
          studioRoot,
          studioId,
          studioName,
          port: options.port,
        });
        await writeFile(legacyProxyConfigFile, `${JSON.stringify(legacyMerged, null, 2)}\n`, 'utf8');
      } catch {
        // 保留用户手工文件不破坏
      }
    }
  }
  actions.push({
    step: 'merge-config',
    configFile,
    status: configStatus,
  });

  const agWebUrl = `http://127.0.0.1:${options.port}/ag`;
  const hubUrl = `http://127.0.0.1:${options.port}/hub`;
  const startCommands = process.platform === 'win32'
    ? [
        `# 方式 A（推荐 · 双击或终端启动含 watchdog 与主桌面交互）：`,
        `"${path.join(dshRemoteDir, 'start_remote_all.bat')}"`,
        `# 方式 B（仅启动本地 AG Web 总控台，不依赖 DSH）：`,
        `set DSH_PROXY_PASSWORD=<你的访问密码> && set DSH_PROXY_PORT=${options.port} && node "${path.join(proxyDir, 'server.js')}"`,
      ]
    : [
        `# 方式 A：bash "${path.join(dshRemoteDir, 'start_remote_all.sh')}"`,
        `# 方式 B（仅启动本地 AG Web 总控台）：`,
        `DSH_PROXY_PASSWORD=<your-password> DSH_PROXY_PORT=${options.port} node "${path.join(proxyDir, 'server.js')}"`,
      ];

  return {
    ok: true,
    dryRun: options.dryRun,
    studioRoot,
    studioId,
    dshRemoteDir,
    configFile,
    port: options.port,
    urls: {
      agWeb: agWebUrl,
      hub: hubUrl,
    },
    runtime,
    actions,
    startCommands,
    configPreview: {
      default_workspace: mergedCfg.antigravity.default_workspace,
      inbox_dir: mergedCfg.antigravity.inbox_dir,
      workspacesCount: mergedCfg.antigravity.workspaces.length,
    },
  };
}

async function main() {
  const opts = parseArguments(process.argv.slice(2));
  const report = await runSetup(opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }

  process.stdout.write(`=== FT Studio Step 1 + Step 2 装配报告（${report.dryRun ? 'DRY-RUN 演练' : '执行'}） ===\n`);
  process.stdout.write(`工作室根目录：${report.studioRoot}\n`);
  process.stdout.write(`dsh-remote 目录：${report.dshRemoteDir}\n`);
  process.stdout.write(`配置文件：${report.configFile}\n\n`);

  process.stdout.write(`[Step 1 运行时与登录检测]\n`);
  process.stdout.write(`  - dsh: ${report.runtime.dsh.installed ? '已安装' : '未安装'} | 登录线索: ${report.runtime.dsh.loginClueReady ? '就绪' : '需人类确认'}\n`);
  process.stdout.write(`  - agy: ${report.runtime.agy.installed ? '已安装' : '未安装'} | 登录线索: ${report.runtime.agy.loginClueReady ? '就绪' : '需人类确认'}\n`);
  if (report.runtime.needsHumanPause) {
    process.stdout.write(`\n⚠️  需要人类完成以下登录/安装步骤（请 Agent 暂停并等待人类确认后再继续）：\n`);
    for (const item of report.runtime.humanActionRequired) {
      process.stdout.write(`  - [${item.tool}] ${item.reason}\n`);
      for (const c of item.commands) process.stdout.write(`      ${c}\n`);
    }
  }

  process.stdout.write(`\n[Step 2 dsh-remote 单目录装配动作]\n`);
  for (const act of report.actions) {
    process.stdout.write(`  - ${act.step}: ${act.status} (${act.target || act.configFile})\n`);
  }

  process.stdout.write(`\n[AG Web 总控台启动与访问]\n`);
  for (const cmd of report.startCommands) process.stdout.write(`  ${cmd}\n`);
  process.stdout.write(`  AG Web 控制台：${report.urls.agWeb}\n`);
  process.stdout.write(`  统一总控台 Hub：${report.urls.hub}\n`);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntrypoint) {
  main().catch((err) => {
    process.stderr.write(`setup-dsh-and-remote 失败：${err.message}\n`);
    process.exitCode = 1;
  });
}
