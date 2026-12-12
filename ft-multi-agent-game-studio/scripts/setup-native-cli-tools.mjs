#!/usr/bin/env node
// setup-native-cli-tools.mjs — FT Studio 跨平台离线原生纹理压缩 CLI（toktx + astcenc）零污染一键装配脚本。
// 零第三方 npm 依赖（仅使用 Node 18+ 内置模块与 fetch）。
// 特性：
//   - 默认只读体检（--check），显式传 --install 才下载官方 GitHub Releases 绿色免安装二进制；
//   - 二进制统一隔离落盘至 <studio_root>/tools-bin/<tool>/（永不写入源码 Git 仓，不污染系统 PATH/注册表，tools-bin/.git=False）；
//   - 自动识别 Windows x64/arm64、macOS arm64/x64、Linux x64/arm64，优先探测本机 CPU 可执行的 astcenc SIMD 变体（avx2/sse4.1/sse2/neon）；
//   - 幂等跳过已存在且可执行校验通过的工具；支持 --dry-run / --json / --tools-dir / --tools toktx,astcenc。

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const SUPPORTED_NATIVE_TOOLS = Object.freeze(['toktx', 'astcenc']);

export const NATIVE_CLI_REPOS = Object.freeze({
  toktx: Object.freeze({
    id: 'toktx',
    name: 'KTX-Software (toktx)',
    repo: 'KhronosGroup/KTX-Software',
    releaseApiUrl: 'https://api.github.com/repos/KhronosGroup/KTX-Software/releases/latest',
    releasesPageUrl: 'https://github.com/KhronosGroup/KTX-Software/releases',
    fallbackTag: 'v4.4.2',
    versionArgs: ['--version'],
  }),
  astcenc: Object.freeze({
    id: 'astcenc',
    name: 'ARM ASTC Encoder (astcenc)',
    repo: 'ARM-software/astc-encoder',
    releaseApiUrl: 'https://api.github.com/repos/ARM-software/astc-encoder/releases/latest',
    releasesPageUrl: 'https://github.com/ARM-software/astc-encoder/releases',
    fallbackTag: '5.7.1',
    versionArgs: ['-version'],
  }),
});

/**
 * 解析命令行参数。
 * @param {string[]} argv - 参数数组（不含 node 与脚本路径）。
 * @returns {object} 解析后的配置对象。
 */
export function parseCliArgs(argv) {
  const parsed = {
    mode: 'check',
    dryRun: false,
    json: false,
    force: false,
    toolsDir: '',
    target: '',
    tools: [...SUPPORTED_NATIVE_TOOLS],
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      parsed.help = true;
    } else if (token === '--check') {
      parsed.mode = 'check';
    } else if (token === '--install') {
      parsed.mode = 'install';
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    } else if (token === '--json') {
      parsed.json = true;
    } else if (token === '--force') {
      parsed.force = true;
    } else if (token === '--tools-dir') {
      parsed.toolsDir = argv[++i] || '';
    } else if (token === '--target') {
      parsed.target = argv[++i] || '';
    } else if (token === '--tools') {
      const raw = String(argv[++i] || '');
      const list = raw
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      if (list.length === 0) {
        throw new Error('--tools 不能为空（支持 toktx,astcenc）');
      }
      for (const item of list) {
        if (!SUPPORTED_NATIVE_TOOLS.includes(item)) {
          throw new Error(`不支持的工具名：${item}（仅支持 ${SUPPORTED_NATIVE_TOOLS.join(', ')}）`);
        }
      }
      parsed.tools = [...new Set(list)];
    } else {
      throw new Error(`未识别的命令行参数：${token}`);
    }
  }

  return parsed;
}

/**
 * 推导隔离存放原生二进制的 `<studio_root>/tools-bin` 目录。
 * 优先级：显式 --tools-dir > --target/tools-bin > env.FT_TOOLS_BIN_DIR > 自动推断工作室根/tools-bin。
 * @param {object} [options] - 路径选项。
 * @returns {string} 解析后的绝对路径。
 */
export function resolveToolsDir(options = {}) {
  const env = options.env || process.env;
  if (options.toolsDir) {
    return path.resolve(options.toolsDir);
  }
  if (options.target) {
    return path.resolve(options.target, 'tools-bin');
  }
  if (env && env.FT_TOOLS_BIN_DIR) {
    return path.resolve(env.FT_TOOLS_BIN_DIR);
  }

  // 若脚本位于 <studio_root>/FTAgentSkills/ft-multi-agent-game-studio/scripts/，向上 3 级即为 <studio_root>
  const currentDir = options.scriptDir || path.dirname(fileURLToPath(import.meta.url));
  const candidateStudioRoot = path.resolve(currentDir, '../../..');
  if (
    fs.existsSync(path.join(candidateStudioRoot, 'FTCommonTools')) ||
    fs.existsSync(path.join(candidateStudioRoot, 'SimpleFileBrain'))
  ) {
    return path.join(candidateStudioRoot, 'tools-bin');
  }
  return path.resolve(options.cwd || process.cwd(), 'tools-bin');
}

/**
 * 根据平台与 CPU 架构返回优先探测的二进制文件名列表（astcenc 按 SIMD 指令集由强到弱降级）。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} [platform=process.platform] - Node process.platform。
 * @param {string} [arch=process.arch] - Node process.arch。
 * @returns {string[]} 候选可执行文件名列表。
 */
export function getPreferredExecutableNames(toolId, platform = process.platform, arch = process.arch) {
  const ext = platform === 'win32' ? '.exe' : '';
  if (toolId === 'toktx') {
    return [`toktx${ext}`];
  }
  if (toolId === 'astcenc') {
    if (arch === 'arm64') {
      return [`astcenc-neon${ext}`, `astcenc${ext}`];
    }
    if (platform === 'darwin') {
      return ['astcenc', 'astcenc-avx2', 'astcenc-sse4.1', 'astcenc-sse2', 'astcenc-neon'];
    }
    return [
      `astcenc-avx2${ext}`,
      `astcenc-sse4.1${ext}`,
      `astcenc-sse2${ext}`,
      `astcenc${ext}`,
    ];
  }
  return [];
}

/**
 * 从 GitHub Releases assets 列表中精准挑选匹配当前 OS 与架构的官方安装包。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {Array<{ name: string, browser_download_url: string, size?: number }>} assets - Release 资产列表。
 * @param {string} [platform=process.platform] - 目标平台。
 * @param {string} [arch=process.arch] - 目标架构。
 * @returns {{ name: string, url: string, size: number, archiveType: string } | null} 匹配资产。
 */
export function selectReleaseAsset(toolId, assets, platform = process.platform, arch = process.arch) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const isArm64 = arch === 'arm64';

  const findByRegex = (regex, archiveType) => {
    const match = assets.find((item) => item && typeof item.name === 'string' && regex.test(item.name));
    if (!match) return null;
    return {
      name: match.name,
      url: match.browser_download_url || match.url || '',
      size: Number(match.size || 0),
      archiveType,
    };
  };

  if (toolId === 'astcenc') {
    if (platform === 'win32') {
      return isArm64
        ? findByRegex(/^astcenc-.*-windows-arm64\.zip$/i, 'zip')
        : findByRegex(/^astcenc-.*-windows-x64\.zip$/i, 'zip');
    }
    if (platform === 'darwin') {
      return findByRegex(/^astcenc-.*-macos-universal\.zip$/i, 'zip')
        || findByRegex(/^astcenc-.*-macos.*\.zip$/i, 'zip');
    }
    return isArm64
      ? findByRegex(/^astcenc-.*-linux-arm64\.zip$/i, 'zip')
      : findByRegex(/^astcenc-.*-linux-x64\.zip$/i, 'zip');
  }

  if (toolId === 'toktx') {
    if (platform === 'win32') {
      return isArm64
        ? findByRegex(/^KTX-Software-.*-Windows-arm64\.exe$/i, 'nsis-exe')
        : findByRegex(/^KTX-Software-.*-Windows-x64\.exe$/i, 'nsis-exe');
    }
    if (platform === 'darwin') {
      return isArm64
        ? findByRegex(/^KTX-Software-.*-Darwin-arm64\.pkg$/i, 'macos-pkg')
        : findByRegex(/^KTX-Software-.*-Darwin-x86_64\.pkg$/i, 'macos-pkg');
    }
    return isArm64
      ? findByRegex(/^KTX-Software-.*-Linux-arm64\.tar\.bz2$/i, 'tar-bz2')
      : findByRegex(/^KTX-Software-.*-Linux-x86_64\.tar\.bz2$/i, 'tar-bz2');
  }

  return null;
}

/**
 * 构造无外网访问或 --dry-run 时的确定性兜底官方下载文件名与 URL。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} [platform=process.platform] - 目标平台。
 * @param {string} [arch=process.arch] - 目标架构。
 * @returns {{ tag: string, name: string, url: string, archiveType: string }} 兜底资产信息。
 */
export function buildFallbackReleaseAsset(toolId, platform = process.platform, arch = process.arch) {
  const repoInfo = NATIVE_CLI_REPOS[toolId];
  const tag = repoInfo.fallbackTag;
  const ver = tag.replace(/^v/, '');
  const isArm64 = arch === 'arm64';

  if (toolId === 'astcenc') {
    let suffix = 'linux-x64.zip';
    if (platform === 'win32') suffix = isArm64 ? 'windows-arm64.zip' : 'windows-x64.zip';
    else if (platform === 'darwin') suffix = 'macos-universal.zip';
    else if (isArm64) suffix = 'linux-arm64.zip';
    const name = `astcenc-${ver}-${suffix}`;
    return {
      tag,
      name,
      url: `https://github.com/${repoInfo.repo}/releases/download/${tag}/${name}`,
      archiveType: 'zip',
    };
  }

  let name;
  let archiveType;
  if (platform === 'win32') {
    name = `KTX-Software-${ver}-Windows-${isArm64 ? 'arm64' : 'x64'}.exe`;
    archiveType = 'nsis-exe';
  } else if (platform === 'darwin') {
    name = `KTX-Software-${ver}-Darwin-${isArm64 ? 'arm64' : 'x86_64'}.pkg`;
    archiveType = 'macos-pkg';
  } else {
    name = `KTX-Software-${ver}-Linux-${isArm64 ? 'arm64' : 'x86_64'}.tar.bz2`;
    archiveType = 'tar-bz2';
  }
  return {
    tag,
    name,
    url: `https://github.com/${repoInfo.repo}/releases/download/${tag}/${name}`,
    archiveType,
  };
}

/**
 * 执行可执行文件并读取首行版本输出，验证本机 CPU 可安全运行。
 * @param {string} executablePath - 可执行文件路径或命令名。
 * @param {string[]} args - 版本探测参数。
 * @returns {{ ok: boolean, version: string }} 探测结果。
 */
export function verifyExecutableRuns(executablePath, args) {
  const result = spawnSync(executablePath, args, {
    encoding: 'utf8',
    stdio: 'pipe',
    windowsHide: true,
    timeout: 6000,
  });
  if (result.error || result.status !== 0) {
    return { ok: false, version: '' };
  }
  const combined = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
  const firstLine = combined.split(/\r?\n/).find((line) => line.trim().length > 0) || 'detected';
  return { ok: true, version: firstLine.trim() };
}

/**
 * 递归枚举目录内的所有文件。
 * @param {string} rootDir - 根目录。
 * @param {number} [maxDepth=4] - 最大递归深度。
 * @returns {string[]} 绝对文件路径列表。
 */
function walkFilesSync(rootDir, maxDepth = 4) {
  const found = [];
  if (!fs.existsSync(rootDir)) return found;
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        found.push(fullPath);
      }
    }
  };
  walk(rootDir, 0);
  return found;
}

/**
 * 在指定工具目录内查找首选且可在当前 CPU 上运行的原生可执行文件。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} searchDir - 搜索目录。
 * @param {string} [platform=process.platform] - 平台。
 * @param {string} [arch=process.arch] - 架构。
 * @param {Function} [verifier=verifyExecutableRuns] - 可注入的校验函数（便于离线单测）。
 * @returns {{ executablePath: string, version: string, simdVariant: string | null } | null} 命中结果。
 */
export function findWorkingExecutableInDir(
  toolId,
  searchDir,
  platform = process.platform,
  arch = process.arch,
  verifier = verifyExecutableRuns
) {
  if (!fs.existsSync(searchDir)) return null;
  const preferredNames = getPreferredExecutableNames(toolId, platform, arch);
  const allFiles = walkFilesSync(searchDir, 4);
  const repoInfo = NATIVE_CLI_REPOS[toolId];

  for (const preferred of preferredNames) {
    const lowerTarget = preferred.toLowerCase();
    const candidates = allFiles.filter((filePath) => path.basename(filePath).toLowerCase() === lowerTarget);
    for (const candidatePath of candidates) {
      const check = verifier(candidatePath, repoInfo.versionArgs);
      if (check.ok) {
        const baseName = path.basename(candidatePath, platform === 'win32' ? '.exe' : '');
        const simdMatch = baseName.match(/^astcenc-(.+)$/i);
        return {
          executablePath: candidatePath,
          version: check.version,
          simdVariant: toolId === 'astcenc' ? (simdMatch ? simdMatch[1].toLowerCase() : 'generic') : null,
        };
      }
    }
  }
  return null;
}

/**
 * 从系统 PATH 探测指定可执行命令。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} [platform=process.platform] - 平台。
 * @param {string} [arch=process.arch] - 架构。
 * @param {Function} [verifier=verifyExecutableRuns] - 校验函数。
 * @returns {{ executablePath: string, version: string, simdVariant: string | null } | null} 命中结果。
 */
function findWorkingExecutableInPath(
  toolId,
  platform = process.platform,
  arch = process.arch,
  verifier = verifyExecutableRuns
) {
  const repoInfo = NATIVE_CLI_REPOS[toolId];
  const names = getPreferredExecutableNames(toolId, platform, arch);
  const locator = platform === 'win32' ? 'where.exe' : 'which';

  for (const name of names) {
    const loc = spawnSync(locator, [name], { encoding: 'utf8', stdio: 'pipe', windowsHide: true, timeout: 4000 });
    if (loc.error || loc.status !== 0) continue;
    const resolved = String(loc.stdout || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (!resolved) continue;
    const check = verifier(resolved, repoInfo.versionArgs);
    if (check.ok) {
      const baseName = path.basename(resolved, platform === 'win32' ? '.exe' : '');
      const simdMatch = baseName.match(/^astcenc-(.+)$/i);
      return {
        executablePath: resolved,
        version: check.version,
        simdVariant: toolId === 'astcenc' ? (simdMatch ? simdMatch[1].toLowerCase() : 'generic') : null,
      };
    }
  }
  return null;
}

/**
 * 探测 `<tools-dir>` 与系统 `PATH` 中的原生纹理压缩 CLI 状态。
 * @param {object} [options] - 探测选项。
 * @returns {{ toolsDir: string, toolsDirHasGit: boolean, tools: Record<string, object> }} 探测摘要。
 */
export function probeNativeCliTools(options = {}) {
  const toolsDir = resolveToolsDir(options);
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const toolIds = options.tools || SUPPORTED_NATIVE_TOOLS;
  const verifier = options.verifier || verifyExecutableRuns;
  const includePath = options.includePath !== false;

  const tools = {};
  for (const toolId of toolIds) {
    const toolSubDir = path.join(toolsDir, toolId);
    const localHit = findWorkingExecutableInDir(toolId, toolSubDir, platform, arch, verifier)
      || findWorkingExecutableInDir(toolId, toolsDir, platform, arch, verifier);

    if (localHit) {
      tools[toolId] = {
        id: toolId,
        name: NATIVE_CLI_REPOS[toolId].name,
        installed: true,
        source: 'tools-bin',
        executablePath: localHit.executablePath,
        relativePath: path.relative(toolsDir, localHit.executablePath).replace(/\\/g, '/'),
        version: localHit.version,
        simdVariant: localHit.simdVariant,
        manualUrl: NATIVE_CLI_REPOS[toolId].releasesPageUrl,
      };
      continue;
    }

    const pathHit = includePath ? findWorkingExecutableInPath(toolId, platform, arch, verifier) : null;
    if (pathHit) {
      tools[toolId] = {
        id: toolId,
        name: NATIVE_CLI_REPOS[toolId].name,
        installed: true,
        source: 'path',
        executablePath: pathHit.executablePath,
        relativePath: null,
        version: pathHit.version,
        simdVariant: pathHit.simdVariant,
        manualUrl: NATIVE_CLI_REPOS[toolId].releasesPageUrl,
      };
      continue;
    }

    tools[toolId] = {
      id: toolId,
      name: NATIVE_CLI_REPOS[toolId].name,
      installed: false,
      source: null,
      executablePath: null,
      relativePath: null,
      version: '',
      simdVariant: null,
      manualUrl: NATIVE_CLI_REPOS[toolId].releasesPageUrl,
    };
  }

  return {
    toolsDir,
    toolsDirHasGit: fs.existsSync(path.join(toolsDir, '.git')),
    tools,
  };
}

/**
 * 查找 Windows 本机可用于免管理员解包 NSIS 安装包的 7z.exe。
 * @returns {string | null} 7z 可执行路径。
 */
function find7zExecutable() {
  const pathCheck = spawnSync('where.exe', ['7z.exe'], {
    encoding: 'utf8',
    stdio: 'pipe',
    windowsHide: true,
    timeout: 4000,
  });
  if (!pathCheck.error && pathCheck.status === 0) {
    const first = String(pathCheck.stdout || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  }

  const commonLocations = [
    path.join(process.env.ProgramFiles || '', '7-Zip', '7z.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', '7-Zip', '7z.exe'),
    path.join(process.env.ProgramFiles || '', 'NVIDIA Corporation', 'NVIDIA app', '7z.exe'),
    path.join(process.env.ProgramFiles || '', 'Git', 'mingw64', 'bin', '7z.exe'),
  ].filter(Boolean);

  for (const candidate of commonLocations) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * 查询官方 GitHub Release API 获取最新资产链接；若遇到 API 限流则回退至内置验证版本链接。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} platform - 平台。
 * @param {string} arch - 架构。
 * @returns {Promise<{ tag: string, name: string, url: string, archiveType: string }>} 选定资产。
 */
async function resolveDownloadAsset(toolId, platform, arch) {
  const repoInfo = NATIVE_CLI_REPOS[toolId];
  try {
    const response = await fetch(repoInfo.releaseApiUrl, {
      headers: {
        'User-Agent': 'FTAgentSkills-NativeCliSetup/1.2.0.7',
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      const json = await response.json();
      const matched = selectReleaseAsset(toolId, json.assets, platform, arch);
      if (matched && matched.url) {
        return { tag: json.tag_name || repoInfo.fallbackTag, ...matched };
      }
    }
  } catch {
    // 回退至内置官方 Releases 直链
  }
  return buildFallbackReleaseAsset(toolId, platform, arch);
}

/**
 * 下载文件至本地路径（支持重定向与超时）。
 * @param {string} url - 下载地址。
 * @param {string} destPath - 保存路径。
 * @returns {Promise<number>} 下载字节数。
 */
async function downloadFile(url, destPath) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'FTAgentSkills-NativeCliSetup/1.2.0.7' },
    redirect: 'follow',
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} 下载失败：${url}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  await writeFile(destPath, bytes);
  return bytes.byteLength;
}

/**
 * 将下载归档解包至目标临时目录。
 * @param {string} archivePath - 归档文件路径。
 * @param {string} extractDir - 解包目录。
 * @param {string} archiveType - 归档类型（zip / tar-bz2 / nsis-exe / macos-pkg）。
 * @param {string} platform - 平台。
 * @returns {void}
 */
function extractArchive(archivePath, extractDir, archiveType, platform) {
  fs.mkdirSync(extractDir, { recursive: true });

  if (archiveType === 'zip') {
    // Windows 10/11、macOS、多数 Linux 均内置 tar 支持 .zip；若失败再回退 Expand-Archive / unzip
    const tarRes = spawnSync('tar', ['-xf', archivePath, '-C', extractDir], {
      stdio: 'pipe',
      windowsHide: true,
      timeout: 60000,
    });
    if (!tarRes.error && tarRes.status === 0) return;

    if (platform === 'win32') {
      const psRes = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: 'pipe', windowsHide: true, timeout: 60000 }
      );
      if (!psRes.error && psRes.status === 0) return;
      throw new Error(`解压 ZIP 失败：${psRes.stderr?.toString() || 'Expand-Archive error'}`);
    }

    const unzipRes = spawnSync('unzip', ['-q', '-o', archivePath, '-d', extractDir], {
      stdio: 'pipe',
      timeout: 60000,
    });
    if (unzipRes.error || unzipRes.status !== 0) {
      throw new Error(`解压 ZIP 失败（请确认已安装 tar 或 unzip）`);
    }
    return;
  }

  if (archiveType === 'tar-bz2') {
    const tarRes = spawnSync('tar', ['-xjf', archivePath, '-C', extractDir], {
      stdio: 'pipe',
      timeout: 60000,
    });
    if (tarRes.error || tarRes.status !== 0) {
      throw new Error(`解压 tar.bz2 失败：${tarRes.stderr?.toString() || 'tar error'}`);
    }
    return;
  }

  if (archiveType === 'nsis-exe') {
    const sevenZip = find7zExecutable();
    if (!sevenZip) {
      throw new Error(
        'Windows 免管理员解包 KTX-Software NSIS 安装包需要 7z.exe（未检测到 7-Zip）；请安装 7-Zip（winget install 7zip.7zip）后重试，或手动下载官方安装包提取 bin/toktx.exe 与 bin/ktx.dll 放入 tools-bin/toktx/'
      );
    }
    const res = spawnSync(sevenZip, ['x', '-y', `-o${extractDir}`, archivePath], {
      stdio: 'pipe',
      windowsHide: true,
      timeout: 60000,
    });
    if (res.error || res.status !== 0) {
      throw new Error(`7z 解包 NSIS 失败：${res.stderr?.toString() || '7z error'}`);
    }
    return;
  }

  if (archiveType === 'macos-pkg') {
    const pkgOut = path.join(extractDir, 'pkg-expanded');
    const res = spawnSync('pkgutil', ['--expand-full', archivePath, pkgOut], {
      stdio: 'pipe',
      timeout: 60000,
    });
    if (res.error || res.status !== 0) {
      throw new Error(`macOS pkgutil 解包失败：${res.stderr?.toString() || 'pkgutil error'}`);
    }
    return;
  }

  throw new Error(`不支持的归档类型：${archiveType}`);
}

/**
 * 从解包目录中精选可执行文件与依赖共享库拷贝到 `<tools-dir>/<toolId>/`（剔除数百份无关 HTML 文档，保持目录精简）。
 * @param {'toktx' | 'astcenc'} toolId - 工具标识。
 * @param {string} extractDir - 临时解包目录。
 * @param {string} destToolDir - 目标目录 `<tools-dir>/<toolId>`。
 * @param {string} platform - 平台。
 * @param {string} arch - 架构。
 * @returns {string[]} 已落盘相对文件名列表。
 */
async function stageExtractedBinaries(toolId, extractDir, destToolDir, platform, arch) {
  await mkdir(destToolDir, { recursive: true });
  const allFiles = walkFilesSync(extractDir, 6);
  const copied = [];

  if (toolId === 'toktx') {
    // 仅复制 bin/ 下的工具可执行文件与 ktx 动态库（Windows .dll / Linux .so* / macOS .dylib）
    const allowFile = (filePath) => {
      const base = path.basename(filePath).toLowerCase();
      const rel = path.relative(extractDir, filePath).replace(/\\/g, '/').toLowerCase();
      if (rel.includes('$pluginsdir') || rel.includes('share/doc')) return false;
      if (platform === 'win32') {
        return /^(toktx|ktx|ktxinfo|ktx2check|ktx2ktx2|ktxsc)\.exe$/i.test(base)
          || /^ktx.*\.dll$/i.test(base);
      }
      return /(^|\/)bin\/(toktx|ktx|ktxinfo|ktx2check|ktx2ktx2|ktxsc)$/.test(rel)
        || /(^|\/)lib\/libktx.*\.(so(\.\d+)*|dylib)$/.test(rel);
    };

    for (const src of allFiles) {
      if (!allowFile(src)) continue;
      const isLib = /\.(so(\.\d+)*|dylib)$/i.test(src);
      const subTarget = isLib ? path.join(destToolDir, 'lib', path.basename(src)) : path.join(destToolDir, path.basename(src));
      await mkdir(path.dirname(subTarget), { recursive: true });
      fs.copyFileSync(src, subTarget);
      if (platform !== 'win32' && !isLib) {
        fs.chmodSync(subTarget, 0o755);
      }
      copied.push(path.relative(destToolDir, subTarget).replace(/\\/g, '/'));
    }
    return copied;
  }

  // astcenc：拷贝全部 SIMD 变体二进制，并额外复制一份本机最佳可运行变体为标准名 astcenc(.exe)
  const ext = platform === 'win32' ? '.exe' : '';
  const astcFiles = allFiles.filter((filePath) => {
    const base = path.basename(filePath).toLowerCase();
    if (platform === 'win32') return /^astcenc.*\.exe$/i.test(base);
    return /^astcenc(-avx2|-sse4\.1|-sse2|-neon)?$/i.test(base);
  });

  for (const src of astcFiles) {
    const dst = path.join(destToolDir, path.basename(src));
    fs.copyFileSync(src, dst);
    if (platform !== 'win32') {
      fs.chmodSync(dst, 0o755);
    }
    copied.push(path.basename(dst));
  }

  const best = findWorkingExecutableInDir('astcenc', destToolDir, platform, arch);
  if (best) {
    const canonicalName = `astcenc${ext}`;
    const canonicalPath = path.join(destToolDir, canonicalName);
    if (path.resolve(best.executablePath) !== path.resolve(canonicalPath)) {
      fs.copyFileSync(best.executablePath, canonicalPath);
      if (platform !== 'win32') {
        fs.chmodSync(canonicalPath, 0o755);
      }
      if (!copied.includes(canonicalName)) {
        copied.push(canonicalName);
      }
    }
  }
  return copied;
}

/**
 * 写入零盘符 `<tools-dir>/tools-bin-manifest.json`（只保存相对路径与版本号）。
 * @param {string} toolsDir - tools-bin 根目录。
 * @param {object} probeAfter - 最新探测状态。
 * @returns {Promise<string>} manifest 路径。
 */
async function writeToolsBinManifest(toolsDir, probeAfter) {
  await mkdir(toolsDir, { recursive: true });
  const manifestPath = path.join(toolsDir, 'tools-bin-manifest.json');
  const entries = {};
  for (const [toolId, info] of Object.entries(probeAfter.tools)) {
    entries[toolId] = {
      installed: info.installed,
      source: info.source,
      relativeExecutable: info.relativePath,
      version: info.version,
      simdVariant: info.simdVariant,
    };
  }
  const payload = {
    schemaVersion: 1,
    managedBy: 'FTAgentSkills/setup-native-cli-tools.mjs',
    version: '1.2.0.7',
    platform: process.platform,
    arch: process.arch,
    updatedAt: new Date().toISOString(),
    gitIsolated: !fs.existsSync(path.join(toolsDir, '.git')),
    tools: entries,
  };
  await writeFile(manifestPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return manifestPath;
}

/**
 * 执行原生纹理压缩 CLI 体检或零污染一键装配主流程。
 * @param {object} options - 配置项。
 * @returns {Promise<object>} 结构化结果报告。
 */
export async function runSetupNativeCliTools(options = {}) {
  const mode = options.mode === 'install' ? 'install' : 'check';
  const dryRun = Boolean(options.dryRun);
  const force = Boolean(options.force);
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const toolIds = options.tools || [...SUPPORTED_NATIVE_TOOLS];
  const toolsDir = resolveToolsDir(options);

  const initialProbe = probeNativeCliTools({
    toolsDir,
    tools: toolIds,
    platform,
    arch,
    verifier: options.verifier,
    includePath: options.includePath,
  });

  const actions = [];
  const errors = [];

  if (mode === 'install') {
    for (const toolId of toolIds) {
      const current = initialProbe.tools[toolId];
      if (!force && current && current.installed && current.source === 'tools-bin') {
        actions.push({
          id: toolId,
          status: 'skipped-existing',
          version: current.version,
          relativePath: current.relativePath,
        });
        continue;
      }

      if (dryRun) {
        const planned = buildFallbackReleaseAsset(toolId, platform, arch);
        actions.push({
          id: toolId,
          status: 'planned-dry-run',
          targetDir: path.join(toolsDir, toolId),
          assetName: planned.name,
          downloadUrl: planned.url,
          archiveType: planned.archiveType,
        });
        continue;
      }

      const tempDir = await mkdtemp(path.join(os.tmpdir(), `ft-native-cli-${toolId}-`));
      try {
        const asset = await resolveDownloadAsset(toolId, platform, arch);
        const archivePath = path.join(tempDir, asset.name);
        const extractDir = path.join(tempDir, 'extracted');
        const downloadedBytes = await downloadFile(asset.url, archivePath);
        extractArchive(archivePath, extractDir, asset.archiveType, platform);

        const destToolDir = path.join(toolsDir, toolId);
        const stagedFiles = await stageExtractedBinaries(toolId, extractDir, destToolDir, platform, arch);
        const verified = findWorkingExecutableInDir(toolId, destToolDir, platform, arch);
        if (!verified) {
          throw new Error(`解包后未在 ${destToolDir} 检测到可执行且通过版本校验的 ${toolId}`);
        }

        actions.push({
          id: toolId,
          status: 'installed',
          tag: asset.tag,
          assetName: asset.name,
          downloadedBytes,
          stagedFiles,
          version: verified.version,
          simdVariant: verified.simdVariant,
          relativePath: path.relative(toolsDir, verified.executablePath).replace(/\\/g, '/'),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push({ id: toolId, error: message });
        actions.push({
          id: toolId,
          status: 'failed',
          error: message,
          manualUrl: NATIVE_CLI_REPOS[toolId].releasesPageUrl,
          manualGuide: `请前往 ${NATIVE_CLI_REPOS[toolId].releasesPageUrl} 下载官方发行包，将可执行文件（及 DLL/共享库）放置至 ${path.join(toolsDir, toolId)} 后重新执行 --check。`,
        });
      } finally {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  const finalProbe = (mode === 'install' && !dryRun)
    ? probeNativeCliTools({
        toolsDir,
        tools: toolIds,
        platform,
        arch,
        verifier: options.verifier,
        includePath: options.includePath,
      })
    : initialProbe;

  let manifestPath = null;
  if (mode === 'install' && !dryRun && fs.existsSync(toolsDir)) {
    manifestPath = await writeToolsBinManifest(toolsDir, finalProbe);
  }

  const allInstalled = toolIds.every((id) => Boolean(finalProbe.tools[id]?.installed));
  const ok = mode === 'check' || dryRun ? errors.length === 0 : (errors.length === 0 && allInstalled);

  return {
    ok,
    mode,
    dryRun,
    platform,
    arch,
    toolsDir,
    toolsDirHasGit: finalProbe.toolsDirHasGit,
    allInstalled,
    manifestWritten: Boolean(manifestPath),
    tools: finalProbe.tools,
    actions,
    errors,
  };
}

function printUsage() {
  console.log([
    'FT Studio 原生纹理压缩 CLI（toktx + astcenc）零污染一键装配工具',
    '',
    '用法：',
    '  node setup-native-cli-tools.mjs [--check | --install] [--dry-run] [--json] [--tools-dir <目录>] [--target <studio_root>] [--tools toktx,astcenc] [--force]',
    '',
    '说明：',
    '  - 默认 --check 只读探测 <studio_root>/tools-bin/ 与系统 PATH；',
    '  - --install 从官方 GitHub Releases 绿色解包至 <studio_root>/tools-bin/<tool>/（0 污染源码仓，不改系统 PATH）；',
    '  - --dry-run 零磁盘写入、零网络请求演练下载与落盘计划。',
  ].join('\n'));
}

export async function runCli(argv = process.argv.slice(2)) {
  const args = parseCliArgs(argv);
  if (args.help) {
    printUsage();
    return 0;
  }

  const report = await runSetupNativeCliTools(args);
  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`=== FT Studio 原生纹理压缩 CLI 状态 (${report.platform}/${report.arch} | mode=${report.mode} | dryRun=${report.dryRun}) ===`);
    console.log(`tools-bin 目录: ${report.toolsDir} (gitIsolated=${!report.toolsDirHasGit})`);
    for (const [id, info] of Object.entries(report.tools)) {
      const badge = info.installed ? '[OK]     ' : '[MISSING]';
      const detail = info.installed
        ? `${info.version} (${info.source}${info.simdVariant ? `, simd=${info.simdVariant}` : ''})`
        : `未安装（运行 --install 一键装配，或手工下载：${info.manualUrl}）`;
      console.log(`  ${badge} ${id.padEnd(10)} ${detail}`);
    }
    if (report.errors.length > 0) {
      console.error('\n安装失败明细：');
      for (const err of report.errors) {
        console.error(`  - ${err.id}: ${err.error}`);
      }
    }
  }
  return report.ok ? 0 : 1;
}

const currentFilePath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFilePath)) {
  runCli().then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    console.error(`[setup-native-cli-tools] 执行失败：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
