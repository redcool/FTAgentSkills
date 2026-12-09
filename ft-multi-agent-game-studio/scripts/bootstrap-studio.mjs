#!/usr/bin/env node
/**
 * bootstrap-studio.mjs — 零依赖 FT 多 Agent 游戏工作室一键脚手架生成器（Node 18+）。
 *
 * 生成目录结构（FT 联邦架构 · 单根目录 + 项目内嵌大脑）：
 *   <target>/
 *     SimpleFileBrain/            # 中台共享大脑（6 席：PM/PM_Ops/WorldWriter/FTEngineMaster/AssetDev/ToolsDev）
 *     dsh-remote/                 # 单根目录远程总控与 AG Web 网关（由 setup-dsh-and-remote.mjs 装配）
 *     FTEngine/                   # https://github.com/redcool/FTEngine.git（默认克隆，支持 --skip-clone）
 *     FTCommonTools/              # https://github.com/redcool/FTCommonTools.git（默认克隆，支持 --skip-clone）
 *     SharedAssets/               # 本地共享资产池（永不初始化 Git 仓，防商业资产误提）
 *     Forma/                      # （可选 --with-forma，浅克隆，GPL-3.0 仅离线使用）
 *     opengame/                   # （可选 --with-opengame，包体较大默认不下载）
 *     <GameA>/
 *       SimpleFileBrain/          # 项目内嵌大脑（5 席：PM_Ops/Designer/Art/Dev/QA，严禁嵌套 .git）
 *
 * 用法：
 *   node bootstrap-studio.mjs --target <dir> [--studio FTStudio] [--games GameA,GameB]
 *                             [--with-forma] [--with-opengame] [--with-world-writer]
 *                             [--with-game-designer] [--with-art-director] [--with-qa]
 *                             [--skip-clone] [--init-git] [--dry-run]
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { runMcpSetup } from './setup-mcp-and-bridges.mjs';

export const STUDIO_GITHUB_REPOSITORIES = Object.freeze({
  FTEngine: {
    directoryName: 'FTEngine',
    url: 'https://github.com/redcool/FTEngine.git',
    cloneByDefault: true,
    description: 'L3 宽基 Three.js（WebGL2 / WebGPU 双轨）组件化引擎构件库',
  },
  FTCommonTools: {
    directoryName: 'FTCommonTools',
    url: 'https://github.com/redcool/FTCommonTools.git',
    cloneByDefault: true,
    description: 'L1 / L2 零引擎耦合纯逻辑模块库与离线资产构建工具链',
  },
  FTAgentSkills: {
    directoryName: 'FTAgentSkills',
    url: 'https://github.com/redcool/FTAgentSkills.git',
    cloneByDefault: false,
    description: '工作室标准 Agent 技能包仓库（含本工作室脚手架与协作规范）',
  },
  dshRemote: {
    directoryName: 'dsh-remote',
    url: 'https://github.com/redcool/dsh-remote-ngrok.git',
    cloneByDefault: false,
    description: '远程手机/Web 总控网关（/hub、/ag、文件记忆交接、工单总线与自治驱动器）',
  },
  SimpleMCPServer: {
    directoryName: 'mcp/SimpleMCPServer',
    url: 'https://github.com/redcool/SimpleMCPServer.git',
    cloneByDefault: false,
    description: '多引擎 MCP Hub（Streamable HTTP http://127.0.0.1:45678/mcp-stream；内置 unreal5/ MCPUnrealBridge 与 src/blender/）',
  },
  SimpleMCPBridge_Unity: {
    directoryName: 'mcp/SimpleMCPBridge_Unity',
    url: 'https://github.com/redcool/SimpleMCPBridge_Unity.git',
    cloneByDefault: false,
    description: 'Unity 编辑器 Bridge（UPM 包，须与 SimpleMCPServer 同级平铺在 mcp/ 下）',
  },
  SimpleMCPBridge_Godot: {
    directoryName: 'mcp/SimpleMCPBridge_Godot',
    url: 'https://github.com/redcool/SimpleMCPBridge_Godot.git',
    cloneByDefault: false,
    description: 'Godot 4 编辑器 Bridge（addons/ 插件，须与 SimpleMCPServer 同级平铺在 mcp/ 下）',
  },
  SimpleAIBrain: {
    directoryName: 'mcp/SimpleAIBrain',
    url: 'https://github.com/redcool/SimpleAIBrain.git',
    cloneByDefault: false,
    description: '可选 SimpleAIBrain 记忆插件（须与 SimpleMCPServer 同级平铺在 mcp/ 下）',
  },
  Forma: {
    directoryName: 'Forma',
    url: 'https://github.com/wrong-nebula/forma.git',
    cloneByDefault: false,
    description: 'Rust 轻量无头硬表面 3D 建模 CLI/MCP（GPL-3.0：仅限 AssetDev 离线产出 .glb 与四视图预览，严禁嵌入游戏/引擎运行期）',
  },
  opengame: {
    directoryName: 'opengame',
    url: 'https://github.com/nexu-io/opengame.git',
    cloneByDefault: false,
    description: 'OpenGame 模板与试玩平台基座（包体较大，默认不自动下载，待用户确认后下载或自行 pull）',
  },
  SimpleMCPServerDocs: {
    directoryName: 'mcp/SimpleMCPServer',
    url: 'https://github.com/redcool/SimpleMCPServer',
    cloneByDefault: false,
    description: 'docsRules 工程纪律与多引擎 MCP Hub 上游参考仓库（兼容旧别名）',
  },
});

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const skillRootDirectory = path.resolve(scriptDirectory, '..');
const templateBrainDirectory = path.join(skillRootDirectory, 'templates', 'SimpleFileBrain');

function normalizeEngineToken(raw) {
  const s = String(raw || 'threejs').trim().toLowerCase();
  if (!s || s === 'three' || s === 'three.js' || s === 'web') return 'threejs';
  if (s === 'unreal' || s === 'ue5' || s === 'unreal5') return 'ue';
  if (s === 'godot4') return 'godot';
  return s;
}

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    studioName: 'FTStudio',
    rawGames: [],
    games: [],
    gameSpecs: [],
    engines: ['threejs'],
    mcpBridges: 'auto',
    withMcp: false,
    withAiBrain: false,
    skipThreejsCore: false,
    withForma: false,
    withOpengame: false,
    withWorldWriter: true,
    withGameDesigner: false,
    withArtDirector: false,
    withQa: false,
    skipClone: false,
    initGit: false,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--target' && argv[index + 1]) {
      parsed.targetDirectory = path.resolve(argv[index + 1]);
      index += 1;
    } else if (token === '--studio' && argv[index + 1]) {
      parsed.studioName = argv[index + 1].trim();
      index += 1;
    } else if (token === '--engines' && argv[index + 1]) {
      const list = argv[index + 1]
        .split(',')
        .map((x) => normalizeEngineToken(x))
        .filter(Boolean);
      if (list.length > 0) parsed.engines = list;
      index += 1;
    } else if (token === '--mcp-bridges' && argv[index + 1]) {
      parsed.mcpBridges = argv[index + 1].trim();
      index += 1;
    } else if (token === '--with-mcp') {
      parsed.withMcp = true;
    } else if (token === '--with-aibrain') {
      parsed.withAiBrain = true;
    } else if (token === '--skip-threejs-core') {
      parsed.skipThreejsCore = true;
    } else if (token === '--games' && argv[index + 1]) {
      parsed.rawGames = argv[index + 1]
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0 && entry.toLowerCase() !== 'none');
      index += 1;
    } else if (token === '--with-forma') {
      parsed.withForma = true;
    } else if (token === '--with-opengame') {
      parsed.withOpengame = true;
    } else if (token === '--with-world-writer') {
      parsed.withWorldWriter = true;
    } else if (token === '--with-game-designer') {
      parsed.withGameDesigner = true;
    } else if (token === '--with-art-director') {
      parsed.withArtDirector = true;
    } else if (token === '--with-qa') {
      parsed.withQa = true;
    } else if (token === '--skip-clone') {
      parsed.skipClone = true;
    } else if (token === '--init-git') {
      parsed.initGit = true;
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    }
  }

  const defaultEngine = parsed.engines[0] || 'threejs';
  parsed.gameSpecs = parsed.rawGames.map((entry) => {
    const colonIdx = entry.indexOf(':');
    if (colonIdx > 0) {
      return {
        id: entry.slice(0, colonIdx).trim(),
        engine: normalizeEngineToken(entry.slice(colonIdx + 1)),
      };
    }
    return { id: entry, engine: defaultEngine };
  });
  parsed.games = parsed.gameSpecs.map((g) => g.id);

  if (!parsed.targetDirectory) {
    throw new Error('缺少必填参数：--target <新工作室根目录>');
  }
  return parsed;
}

async function writeSafeFile(filePath, content, dryRun, summary) {
  if (dryRun) {
    summary.planned.push(filePath);
    return;
  }
  if (existsSync(filePath)) {
    summary.skipped.push(filePath);
    return;
  }
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content, 'utf8');
  summary.created.push(filePath);
}

async function copyTemplateFileSafe(relativeTemplatePath, destinationPath, dryRun, summary) {
  const sourcePath = path.join(templateBrainDirectory, relativeTemplatePath);
  const content = await readFile(sourcePath, 'utf8');
  await writeSafeFile(destinationPath, content, dryRun, summary);
}

function buildRoleList(games, withWorldWriter, withGameDesigner, withQa, withArtDirector) {
  // FT 联邦中台默认 6 席：PM + PM_Ops（跨层单口网关）+ WorldWriter + FTEngineMaster + AssetDev + ToolsDev
  const coreRoles = [
    {
      id: 'PM',
      label: '项目经理（总控）',
      category: '顶层规划与方向拍板',
      repo: 'SimpleFileBrain/ProjectManager',
      syncFile: 'Agent同步状态-项目经理.md',
    },
    {
      id: 'PM_Ops',
      label: '中台执行PM',
      category: '中台单口跨层网关 / 验收评分 / 单口提推',
      repo: 'SimpleFileBrain/Agent_Inbox',
      syncFile: 'Agent同步状态-执行PM.md',
    },
    {
      id: 'WorldWriter',
      label: '世界观与小说主笔',
      category: 'IP 世界观与小说部',
      repo: 'SimpleFileBrain/WorldLore',
      syncFile: 'Agent同步状态-世界观主笔.md',
    },
    {
      id: 'FTEngineMaster',
      label: 'FT 引擎开发大师',
      category: '运行期引擎部（L1/L2 + L3）',
      repo: 'FTCommonTools + FTEngine',
      syncFile: 'Agent同步状态-FT引擎开发大师.md',
    },
    {
      id: 'AssetDev',
      label: '资产管家',
      category: '资产与离线管线部',
      repo: 'SharedAssets + FTCommonTools(离线管线)',
      syncFile: 'Agent同步状态-资产管家.md',
    },
    {
      id: 'ToolsDev',
      label: '工具开发',
      category: '工程基建 / dsh-remote / 跨端壳部',
      repo: 'dsh-remote + FTCommonTools(门禁与打包壳)',
      syncFile: 'Agent同步状态-工具开发.md',
    },
  ];

  // 兼容旧参数：若显式传 --with-game-designer / --with-art-director / --with-qa 则追加中台共享席位
  if (withGameDesigner) {
    coreRoles.push({
      id: 'GameDesigner',
      label: '游戏策划高手',
      category: '玩法与视频切片策划部',
      repo: 'SimpleFileBrain/GameDesign',
      syncFile: 'Agent同步状态-游戏策划高手.md',
    });
  }

  if (withArtDirector) {
    coreRoles.push({
      id: 'ArtDirector',
      label: '美术与 TA 高手',
      category: '美术与技术美术部',
      repo: 'SimpleFileBrain/ArtDirection',
      syncFile: 'Agent同步状态-美术与TA高手.md',
    });
  }

  if (withQa) {
    coreRoles.push({
      id: 'QA',
      label: '测试与发行高手',
      category: '独立测试与发行门禁部',
      repo: 'SimpleFileBrain/QA',
      syncFile: 'Agent同步状态-QA.md',
    });
  }

  // FT 联邦项目内嵌大脑：各游戏项目自有 5 席落盘在 <Game>/SimpleFileBrain/，中台不再重复膨胀大量项目平铺席位
  void games;
  void withWorldWriter;
  return coreRoles;
}

function buildGitignore() {
  return [
    'tmp/',
    '.trash/',
    'node_modules/',
    '__pycache__/',
    '*.pyc',
    '.DS_Store',
    'Thumbs.db',
    '# 商业资产严禁提交公开 Git 仓库',
    'assets/commercial/',
    'assets/models/synty/',
    'assets/textures/synty/',
    '*.unitypackage',
    '',
  ].join('\n');
}

function buildHumanSharedInfoTxt(studioName) {
  return `# ${studioName} — 开发的基础信息（人机共享，人类维护 *.txt）

## 1 主工作目录与核心公共代码库（GitHub 引用）
- 主工作根目录：当前工作室根目录（全部文档与脚本统一使用相对路径）
- FTCommonTools（L1/L2 公共零件与离线管线）：${STUDIO_GITHUB_REPOSITORIES.FTCommonTools.url}
- FTEngine（L3 宽基组件化引擎构件）：${STUDIO_GITHUB_REPOSITORIES.FTEngine.url}
- FTAgentSkills（工作室 Agent 技能包集合）：${STUDIO_GITHUB_REPOSITORIES.FTAgentSkills.url}
- dsh-remote（手机/Web 远程总控、工单总线与自治驱动网关）：${STUDIO_GITHUB_REPOSITORIES.dshRemote.url}
- SimpleMCPServer（多引擎 MCP Hub，部署于 ./mcp/SimpleMCPServer/，内置 unreal5/ 与 src/blender/）：${STUDIO_GITHUB_REPOSITORIES.SimpleMCPServer.url}
- SimpleMCPBridge_Unity（Unity UPM Bridge，强制同级 ./mcp/SimpleMCPBridge_Unity/）：${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Unity.url}
- SimpleMCPBridge_Godot（Godot addons Bridge，强制同级 ./mcp/SimpleMCPBridge_Godot/）：${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Godot.url}
- SimpleAIBrain（可选记忆插件，强制同级 ./mcp/SimpleAIBrain/）：${STUDIO_GITHUB_REPOSITORIES.SimpleAIBrain.url}
- Forma（Rust 无头硬表面建模，GPL-3.0 仅离线产出 .glb，严禁进运行期）：${STUDIO_GITHUB_REPOSITORIES.Forma.url}
- opengame（模板与试玩基座，包体较大默认按需下载）：${STUDIO_GITHUB_REPOSITORIES.opengame.url}

## 2 本地商业/共享资源信息（严禁提交公开 Git 仓库）
- 本工作区共享资产池：./SharedAssets（由 AssetDev 独占写入，各游戏只读挂载）
- 外部原始素材库（按本机实际路径填写）：（例如 F:\\Assets）
`;
}

function buildHumanArchitectureTxt(studioName, gameSpecs, withWorldWriter, withGameDesigner, withQa, engines = ['threejs']) {
  const gameSection =
    gameSpecs.length > 0
      ? gameSpecs
          .map(
            (g) =>
              `## ${g.id}（引擎：${g.engine}）\n    内嵌项目大脑: ${g.id}/SimpleFileBrain/（含 ProjectProfile.md + 5 席标准编组：PM_Ops_${g.id} / Designer_${g.id} / Art_${g.id} / Dev_${g.id} / QA_${g.id}；严禁嵌套 .git，仅 PM_Ops_${g.id} 对接中台 PM_Ops）`
          )
          .join('\n')
      : '## （待新建或挂接既有老项目时通过 create-project-brain.mjs 补充 <Game>/SimpleFileBrain/）';

  const extraLines = [
    withWorldWriter ? '\n    WorldLore：世界观与小说正典目录（WorldWriter 维护）' : '',
    withGameDesigner ? '\n    GameDesign：玩法切片与数值策划目录（GameDesigner 维护）' : '',
    withQa ? '\n    QA：独立测试报告、刁钻用例与发行检查表目录（QA 维护）' : '',
  ].join('');

  return `# ${studioName} 工作室工程目录架构（FT 联邦架构 v1.2.0.0 · 多引擎支持 + 单根目录 + 项目内嵌大脑）

# 主工作目录（全工作室唯一根目录 <studio_root>）:
    已声明目标引擎：${engines.join(', ')}
    所有核心仓、中台大脑、dsh-remote、mcp/ 与各引擎项目均收敛于同一根目录，全部文档与脚本使用相对路径，便于整体迁移。

# 远程总控与 AG Web 网关
dsh-remote
    ${STUDIO_GITHUB_REPOSITORIES.dshRemote.url}
    单根目录部署于 ./dsh-remote/（由 setup-dsh-and-remote.mjs 自动装配与合并 config.json，提供 /ag 与 /hub）

# 多引擎 MCP Hub 与同级 Bridge（统一收口于 ./mcp/，满足 ../SimpleMCPBridge_* 同级约定且防误扫成游戏项目）
mcp/
    SimpleMCPServer/          ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPServer.url}（Streamable HTTP 45678；内置 unreal5/ 与 src/blender/）
    SimpleMCPBridge_Unity/    ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Unity.url}（Unity UPM Bridge）
    SimpleMCPBridge_Godot/    ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Godot.url}（Godot addons/ Bridge）
    SimpleAIBrain/            ${STUDIO_GITHUB_REPOSITORIES.SimpleAIBrain.url}（可选 --with-aibrain）

# Three.js 原型与公共工具模块（纯 Unity/UE/Godot 工作室可传 --skip-threejs-core 跳过）
FTCommonTools
    ${STUDIO_GITHUB_REPOSITORIES.FTCommonTools.url}
    L1/L2 独立零耦合基础模块、打包排除 SimpleFileBrain/ 与多仓门禁工具链

FTEngine
    ${STUDIO_GITHUB_REPOSITORIES.FTEngine.url}
    L3 宽基 Three.js（WebGL2 / WebGPU）组件化引擎构件库（兼作高风险玩法突破原型沙盒底座）

Forma（可选 --with-forma，GPL-3.0 仅限 AssetDev 离线生成 .glb，严禁进入运行期）
    ${STUDIO_GITHUB_REPOSITORIES.Forma.url}

opengame（可选，包体较大，默认不自动下载，按需传 --with-opengame 或手动 pull）
    ${STUDIO_GITHUB_REPOSITORIES.opengame.url}

SharedAssets（本地共享资产池，永不建 Git 仓）
    AssetDev 唯一写入，游戏项目只读挂载

# 中台群体记忆（FT 联邦 6 席：PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev）
SimpleFileBrain
    人机共享中台记忆中心（人类 *.txt，Agent *.md）
    docsRules：全员工作与代码工程纪律
    Agent_Inbox：中台工单总线与全局看板（PM_Ops 为跨层唯一收发网关）
    Human_AI_Sync_Info：中台各角色同步状态档案
    ProjectManager / EngineDev / AssetDev / WorldLore：中台专题文档${extraLines}

# 游戏项目信息（内嵌 <Game>/SimpleFileBrain/ + ProjectProfile.md）
${gameSection}
`;
}

function buildCommonResourcesMarkdown() {
  return `# 常用外部代码库与资源索引

## 核心开源基座（GitHub 引用）

| 目录名 | GitHub 仓库地址 | 用途说明 | 下载策略 |
| --- | --- | --- | --- |
| \`FTEngine\` | ${STUDIO_GITHUB_REPOSITORIES.FTEngine.url} | L3 宽基 Three.js 组件化引擎构件库（含玩法突破原型沙盒底座） | 默认克隆（纯 Unity/UE/Godot 可传 \`--skip-threejs-core\` 跳过） |
| \`FTCommonTools\` | ${STUDIO_GITHUB_REPOSITORIES.FTCommonTools.url} | L1/L2 零耦合模块与离线资产管线 | 默认克隆（可传 \`--skip-threejs-core\` 跳过） |
| \`FTAgentSkills\` | ${STUDIO_GITHUB_REPOSITORIES.FTAgentSkills.url} | 工作室流程与专项 Agent 技能包集合 | 按需克隆 |
| \`dsh-remote\` | ${STUDIO_GITHUB_REPOSITORIES.dshRemote.url} | 远程管理网关（\`/hub\` \`/ag\` 工单总线、项目内嵌大脑扫描与自治驱动器） | 单根目录 \`./dsh-remote/\`（由 \`setup-dsh-and-remote.mjs\` 自动装配） |
| \`mcp/SimpleMCPServer\` | ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPServer.url} | 多引擎 MCP Hub（\`http://127.0.0.1:45678/mcp-stream\`；内置 \`unreal5/\` 与 \`src/blender/\`） | 由 \`setup-mcp-and-bridges.mjs\` 按需/全量装配至 \`./mcp/\` |
| \`mcp/SimpleMCPBridge_Unity\` | ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Unity.url} | Unity 编辑器 UPM Bridge（与 \`SimpleMCPServer\` 强制同级） | \`--bridges unity\` 或 \`--bridges all\` 自动装配 |
| \`mcp/SimpleMCPBridge_Godot\` | ${STUDIO_GITHUB_REPOSITORIES.SimpleMCPBridge_Godot.url} | Godot 4 \`addons/\` Bridge（与 \`SimpleMCPServer\` 强制同级） | \`--bridges godot\` 或 \`--bridges all\` 自动装配 |
| \`mcp/SimpleAIBrain\` | ${STUDIO_GITHUB_REPOSITORIES.SimpleAIBrain.url} | 可选 SimpleAIBrain 记忆插件（与 \`SimpleMCPServer\` 强制同级） | 传 \`--with-aibrain\` 按需装配 |
| \`Forma\` | ${STUDIO_GITHUB_REPOSITORIES.Forma.url} | Rust 无头硬表面建模（⚠️ \`GPL-3.0\`，**仅限 \`AssetDev\` 离线产出 \`.glb\`，严禁入运行期**） | 按需浅克隆（传 \`--with-forma\` 或 \`git clone --depth 1\`） |
| \`opengame\` | ${STUDIO_GITHUB_REPOSITORIES.opengame.url} | OpenGame 游戏模板与试玩基座（包体较大） | **默认不下载**，确认后传 \`--with-opengame\` 或手动 \`git clone ${STUDIO_GITHUB_REPOSITORIES.opengame.url} opengame\` |

## 常用免费工具与素材参考

- 免费游戏素材：https://kenney.nl/assets 、https://freegamesprites.com/
- 精灵堆叠 / AI 精灵工具：https://github.com/danielwh2/sprite-stacking 、https://github.com/0x0funky/agent-sprite-forge
- 语音合成：https://github.com/breezeblue-ai/breeze-tts.git
- Blender MCP：\`uvx blender-mcp\`（端口 \`9876\`，配合 \`mcp/SimpleMCPServer/src/blender/\`）

## 商业素材红线

> 所有商业资源包仅存本机原始目录并经 \`AssetDev\` 转换入 \`../SharedAssets/\`，严禁提交至任何公开 Git 仓库；所有游戏在缺少本地商业资产时必须自动回退为程序化低模。
`;
}

function buildBoardMarkdown(studioName, roles) {
  const rows = roles
    .map(
      (role) =>
        `| \`${role.id}\` | ${role.label} | ${role.category} | \`${role.repo}\` | 已建档 | \`inbox-${role.id}.md\` |`
    )
    .join('\n');

  return `# ${studioName} — 全局多项目总控看板（PM 维护）

> 群体记忆根：\`../\` · 工单协议：\`./README.md\` · 同步档案：\`../Human_AI_Sync_Info/\`

## 1. 全员角色一览（${roles.length} 席）

| 角色 ID | 名称 | 部门职责 | 主阵地 / 仓库 | 当前状态 | 收件箱 |
| --- | --- | --- | --- | --- | --- |
${rows}

## 2. 核心仓库引用状态

- \`FTEngine\`: ${STUDIO_GITHUB_REPOSITORIES.FTEngine.url}
- \`FTCommonTools\`: ${STUDIO_GITHUB_REPOSITORIES.FTCommonTools.url}
- \`opengame\`: ${STUDIO_GITHUB_REPOSITORIES.opengame.url}（默认不自动下载，按需确认后克隆）

## 3. 活跃跨项目工单

| 工单号 | 状态 | 发起 -> 接收 | 优先级 | 摘要 |
| --- | --- | --- | --- | --- |
| \`T-INIT-001\` | \`[PENDING]\` | Human -> PM | P0 | 完成新工作室首次盘点、确认是否需要下载 opengame 并派发首轮工单 |
`;
}

function buildInboxReadme(roles) {
  const rows = roles
    .map(
      (role) =>
        `| \`${role.id}\` | ${role.label} | \`inbox-${role.id}.md\` | \`${role.syncFile}\` |`
    )
    .join('\n');

  return `# 跨 Agent 文件消息总线规范（\`SimpleFileBrain/Agent_Inbox/\`）

> 遵循 \`../Readme.txt\` 与 \`../docsRules/Agent工作纪律.md\`（第 11 条）：本目录仅存放 \`*.md\` 文件，供人类、桌面 IDE Agent、手机远程网关与异构 Agent 共用。

## 1. 角色 ID 与收件箱映射

| 角色 ID | 名称 | 收件箱文件 | 同步档案（\`Human_AI_Sync_Info/\`） |
| --- | --- | --- | --- |
${rows}

## 2. 工单标准格式

\`\`\`markdown
### [PENDING] T-YYYYMMDD-NNN | 一句话工单标题
- **from**: PM
- **to**: FTEngineMaster
- **priority**: P1
- **created**: YYYY-MM-DD HH:MM
- **ref**: \`FTEngine/\`, \`SimpleFileBrain/ProjectManager/\`
- **detail**: 具体交付范围、约束与上下文。
- **acceptance**: 明确可验证的验收标准（单测全绿 + 浏览器 0 报错 + 文档同步）。
- **reply**: （待接收方完成后填写回执）
\`\`\`

## 3. 防死循环与防冲突红线

1. **禁止网状自动循环**：执行角色发完 \`[PENDING]\` 即止，须经人类或 PM 批准置为 \`[DISPATCHED]\` 后方可执行下游。
2. **单一写入边界**：\`FTEngineMaster\` 独占运行期引擎代码；\`AssetDev\` 独占 \`SharedAssets/\` 写入；各游戏 Agent 严禁修改其他游戏仓库。
3. **开工必读、收工必回**：开工先查自己的 \`inbox-<角色ID>.md\`；完成后立即改 \`[DONE]\`、补写 \`reply\` 并更新 \`Human_AI_Sync_Info/\` 对应同步档案。
`;
}

function cloneRepositorySafe(repoSpec, destinationPath, dryRun, summary, extraCloneArgs = []) {
  if (dryRun) {
    summary.gitClones.push({ name: repoSpec.directoryName, url: repoSpec.url, status: 'planned-clone' });
    return true;
  }
  if (existsSync(path.join(destinationPath, '.git'))) {
    summary.gitClones.push({ name: repoSpec.directoryName, url: repoSpec.url, status: 'already-cloned' });
    return true;
  }
  try {
    execFileSync('git', ['clone', ...extraCloneArgs, repoSpec.url, destinationPath], { stdio: 'inherit' });
    summary.gitClones.push({ name: repoSpec.directoryName, url: repoSpec.url, status: 'cloned' });
    return true;
  } catch (error) {
    summary.gitClones.push({
      name: repoSpec.directoryName,
      url: repoSpec.url,
      status: `clone-failed-fallback (${error.message})`,
    });
    return false;
  }
}

function initializeGitRepository(repoPath) {
  if (existsSync(path.join(repoPath, '.git'))) {
    return 'already-initialized';
  }
  execFileSync('git', ['init', '-b', 'main'], { cwd: repoPath, stdio: 'ignore' });
  execFileSync('git', ['add', '.'], { cwd: repoPath, stdio: 'ignore' });
  try {
    execFileSync('git', ['commit', '-m', 'init(v0.0.1.0): bootstrap studio game repository'], {
      cwd: repoPath,
      stdio: 'ignore',
    });
    return 'initialized-and-committed';
  } catch {
    return 'initialized-uncommitted';
  }
}

async function runBootstrap() {
  const config = parseArguments(process.argv.slice(2));
  const roles = buildRoleList(
    config.games,
    config.withWorldWriter,
    config.withGameDesigner,
    config.withQa,
    config.withArtDirector
  );
  const summary = {
    created: [],
    skipped: [],
    planned: [],
    gitClones: [],
    gitRepos: [],
    deferredRepositories: [],
  };
  const root = config.targetDirectory;

  // 1. SimpleFileBrain：完整复制内置 docsRules 全部纪律文件与 Readme.txt，并生成各标准目录
  await copyTemplateFileSafe(
    'Readme.txt',
    path.join(root, 'SimpleFileBrain', 'Readme.txt'),
    config.dryRun,
    summary
  );
  await copyTemplateFileSafe(
    path.join('docsRules', 'Agent工作纪律.md'),
    path.join(root, 'SimpleFileBrain', 'docsRules', 'Agent工作纪律.md'),
    config.dryRun,
    summary
  );
  await copyTemplateFileSafe(
    path.join('docsRules', 'Agent代码工程纪律.md'),
    path.join(root, 'SimpleFileBrain', 'docsRules', 'Agent代码工程纪律.md'),
    config.dryRun,
    summary
  );
  for (const extraTpl of ['6 通用agent会议.md', '7 通用工作列表.md']) {
    if (existsSync(path.join(templateBrainDirectory, extraTpl))) {
      await copyTemplateFileSafe(
        extraTpl,
        path.join(root, 'SimpleFileBrain', extraTpl),
        config.dryRun,
        summary
      );
    }
  }

  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', '人机共享.txt'),
    buildHumanSharedInfoTxt(config.studioName),
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', '工作室工程目录架构.txt'),
    buildHumanArchitectureTxt(
      config.studioName,
      config.gameSpecs,
      config.withWorldWriter,
      config.withGameDesigner,
      config.withQa,
      config.engines
    ),
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', '常用资源.md'),
    buildCommonResourcesMarkdown(),
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'ProjectManager', 'Readme.md'),
    `# 项目经理目录（${config.studioName}）\n\n存放工作室架构手册、跨项目排期、专项方案与里程碑验收记录。\n`,
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'EngineDev', 'Readme.md'),
    `# 引擎与工具链规划目录（${config.studioName}）\n\n存放 \`FTCommonTools\`（L1/L2）与 \`FTEngine\`（L3）开发计划。\n`,
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'AssetDev', 'Readme.md'),
    `# 资产管家目录（${config.studioName}）\n\n存放本地素材盘点索引、\`SharedAssets\` 规范与离线转换/减面/烘焙文档。\n`,
    config.dryRun,
    summary
  );
  if (config.withWorldWriter) {
    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'WorldLore', 'Readme.md'),
      `# 世界观与小说正典目录（${config.studioName}）\n\n由 \`WorldWriter\` 独占维护：存放正典时间线、人物志、地理志、怪物设定与小说分章手稿；各游戏项目只读引用。\n`,
      config.dryRun,
      summary
    );
  }
  if (config.withGameDesigner) {
    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'GameDesign', 'Readme.md'),
      `# 游戏策划设计中心（${config.studioName}）\n\n由 \`GameDesigner\` 独占维护：存放各游戏可执行切片设计包、数值草案与试玩切片视频提示词；高清关键帧与视频存 \`SharedAssets/design-slices/\`（不入 Git）。\n`,
      config.dryRun,
      summary
    );
  }
  if (config.withArtDirector) {
    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'ArtDirection', 'Readme.md'),
      `# 美术与技术美术中心（${config.studioName}）\n\n由 \`ArtDirector\` 独占维护：存放视觉风格总规范、2D/UI 设计规范、VFX 粒子与轻量风格化 Shader/材质配方；概念图与高清 2D 媒体存 \`SharedAssets/art-concepts/\`（不入 Git）。\n`,
      config.dryRun,
      summary
    );
  }
  if (config.withQa) {
    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'QA', 'Readme.md'),
      `# 测试与发行中心（${config.studioName}）\n\n由 \`QA\` 独占维护（只测不改业务代码）：存放刁钻玩法用例库、实机测试报告、Bug 复现单与跨端发行检查表。\n`,
      config.dryRun,
      summary
    );
  }

  // 2. Agent_Inbox 总线与 Human_AI_Sync_Info 同步档案
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'Agent_Inbox', 'README.md'),
    buildInboxReadme(roles),
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'Agent_Inbox', 'board.md'),
    buildBoardMarkdown(config.studioName, roles),
    config.dryRun,
    summary
  );

  for (const role of roles) {
    const initialTicket =
      role.id === 'PM'
        ? `\n### [PENDING] T-INIT-001 | 完成新工作室首次盘点、确认 opengame 需求并派发首轮工单\n- **from**: Human\n- **to**: PM\n- **priority**: P0\n- **created**: 2026-01-01 00:00\n- **ref**: \`SimpleFileBrain/Agent_Inbox/board.md\`\n- **detail**: 检查 SimpleFileBrain、FTEngine、FTCommonTools、SharedAssets 就绪状态；确认人类是否需要拉取 opengame；刷新看板并派发首轮任务。\n- **acceptance**: \`board.md\` 与 \`Agent同步状态-项目经理.md\` 更新完毕。\n- **reply**: （待完成）\n`
        : '';

    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'Agent_Inbox', `inbox-${role.id}.md`),
      `# 收件箱 — ${role.label}（\`${role.id}\`）\n\n> 协议说明：见 \`./README.md\`\n${initialTicket}`,
      config.dryRun,
      summary
    );
    await writeSafeFile(
      path.join(root, 'SimpleFileBrain', 'Human_AI_Sync_Info', role.syncFile),
      `# Agent 同步记录 — ${role.label}（\`${role.id}\`）\n\n- **部门职责**：${role.category}\n- **主阵地 / 仓库**：\`${role.repo}\`\n- **收件箱**：\`../Agent_Inbox/inbox-${role.id}.md\`\n- **状态**：已建档，等待开工。\n`,
      config.dryRun,
      summary
    );
  }

  // 2.5 MemoryArchive 树状长期记忆归档中心（YYYY/MM/W1~W5/agents/<AgentId>/<AgentId>_YYYY-MM-DD.md + weekly_summary/）
  await writeSafeFile(
    path.join(root, 'SimpleFileBrain', 'MemoryArchive', 'Readme.md'),
    `# 长期文件记忆归档中心（${config.studioName}）\n\n- 精细日记忆：\`YYYY/MM/W1~W5/agents/<AgentId>/<AgentId>_YYYY-MM-DD.md\`（目录缩范围 + 文件名支持全局直搜，每人每周最多 7 份，已存在直接跳过幂等 + SHA-256 跨日去重，严禁物理删除）。\n- \`YYYY/MM/W1~W5/MANIFEST.md\`：零 Token 脚本 \`archive-daily-memory.mjs\` 自动维护的周归档索引。\n- \`YYYY/MM/W1~W5/weekly_summary/\`：每周由 PM 产出的逐角色周摘要（\`<AgentId>_YYYY-MM_Wx.md\` + \`_StudioSummary_YYYY-MM_Wx.md\`）。\n- \`YYYY/YEAR-SUMMARY.md\`：年度摘要不自动生成，年底按需手动压缩全年周摘要。\n`,
    config.dryRun,
    summary
  );

  // 3. SharedAssets 本地公共资产池（严禁初始化为 Git 仓）
  await writeSafeFile(
    path.join(root, 'SharedAssets', 'catalog.json'),
    `${JSON.stringify({ studio: config.studioName, version: '0.0.1.0', assets: [] }, null, 2)}\n`,
    config.dryRun,
    summary
  );
  await writeSafeFile(
    path.join(root, 'SharedAssets', 'CATALOG.md'),
    `# SharedAssets 公共资产总目录（${config.studioName}）\n\n> 唯一写入者：\`AssetDev\`。仅存本机，严禁提交至公开 Git 仓库。\n\n暂无已入库资产。\n`,
    config.dryRun,
    summary
  );
  if (!config.dryRun) {
    for (const subDirectory of ['raw', 'glb', 'textures', 'audio', 'design-slices']) {
      await mkdir(path.join(root, 'SharedAssets', subDirectory), { recursive: true });
    }
  }

  // 4. 核心引擎与公共工具仓库：FTEngine 与 FTCommonTools（纯 Unity/UE/Godot 老项目工作室可传 --skip-threejs-core 跳过）
  if (config.skipThreejsCore) {
    for (const repoKey of ['FTEngine', 'FTCommonTools']) {
      const repoSpec = STUDIO_GITHUB_REPOSITORIES[repoKey];
      summary.gitClones.push({
        name: repoSpec.directoryName,
        url: repoSpec.url,
        status: 'skipped-threejs-core',
      });
    }
  } else {
    for (const repoKey of ['FTEngine', 'FTCommonTools']) {
      const repoSpec = STUDIO_GITHUB_REPOSITORIES[repoKey];
      const repoPath = path.join(root, repoSpec.directoryName);
      let cloned = false;
      if (!config.skipClone) {
        cloned = cloneRepositorySafe(repoSpec, repoPath, config.dryRun, summary);
      } else {
        summary.gitClones.push({
          name: repoSpec.directoryName,
          url: repoSpec.url,
          status: 'skipped-by-flag',
        });
      }

      // 离线或跳过克隆时保留占位说明，方便后续手动克隆
      if (!cloned) {
        await writeSafeFile(
          path.join(repoPath, 'README.md'),
          `# ${repoSpec.directoryName}\n\n${repoSpec.description}\n\n## 拉取官方仓库\n\n\`\`\`bash\ngit clone ${repoSpec.url} ${repoSpec.directoryName}\n\`\`\`\n`,
          config.dryRun,
          summary
        );
      }
    }
  }

  // 4.5 多引擎 MCP Hub 与同级 Bridge 装配（<studio_root>/mcp/）
  const allEnginesForMcp = Array.from(
    new Set([...config.engines, ...config.gameSpecs.map((g) => g.engine)])
  );
  const hasNonThreeEngine = allEnginesForMcp.some((e) =>
    ['unity', 'ue', 'godot', 'blender', 'hybrid'].includes(e)
  );
  const rawBridgesLow = String(config.mcpBridges || 'auto').trim().toLowerCase();
  let mcpSetup = null;
  if (rawBridgesLow !== 'none') {
    const shouldRunMcp =
      rawBridgesLow !== 'auto' || hasNonThreeEngine || config.withMcp || config.withAiBrain;
    if (shouldRunMcp) {
      const effectiveBridges =
        rawBridgesLow === 'auto' && !hasNonThreeEngine && config.withMcp ? 'all' : config.mcpBridges;
      mcpSetup = await runMcpSetup({
        targetDirectory: root,
        bridges: effectiveBridges,
        engines: allEnginesForMcp,
        withAiBrain: config.withAiBrain,
        skipClone: config.skipClone,
        dryRun: config.dryRun,
        json: true,
      });
    }
  }

  // 5. 可选 Forma（GPL-3.0 仅离线使用）与 opengame（包体较大默认不下载）
  const formaSpec = STUDIO_GITHUB_REPOSITORIES.Forma;
  const formaPath = path.join(root, formaSpec.directoryName);
  if (config.withForma) {
    if (!config.skipClone) {
      cloneRepositorySafe(formaSpec, formaPath, config.dryRun, summary, ['--depth', '1']);
    } else {
      summary.gitClones.push({
        name: formaSpec.directoryName,
        url: formaSpec.url,
        status: 'skipped-by-flag',
        licenseWarning: 'GPL-3.0：仅限 AssetDev 离线生成 .glb，严禁嵌入游戏或引擎运行期',
      });
    }
  }

  const opengameSpec = STUDIO_GITHUB_REPOSITORIES.opengame;
  const opengamePath = path.join(root, opengameSpec.directoryName);
  if (config.withOpengame && !config.skipClone) {
    cloneRepositorySafe(opengameSpec, opengamePath, config.dryRun, summary);
  } else {
    summary.deferredRepositories.push({
      name: opengameSpec.directoryName,
      url: opengameSpec.url,
      reason: '包体较大默认跳过；如需使用请确认后运行 --with-opengame 或手动 git clone',
      manualCommand: `git clone ${opengameSpec.url} ${opengameSpec.directoryName}`,
    });
  }

  // 6. 可选初始化各游戏项目仓库目录，并自动生成 FT 联邦项目内嵌大脑 <Game>/SimpleFileBrain/（5 席 + ProjectProfile.md，严禁嵌套 .git）
  const embeddedBrains = [];
  const createBrainScript = path.join(scriptDirectory, 'create-project-brain.mjs');
  for (const gameSpec of config.gameSpecs) {
    const gameId = gameSpec.id;
    const gameEngine = gameSpec.engine;
    const gameDirectory = path.join(root, gameId);
    await writeSafeFile(
      path.join(gameDirectory, 'README.md'),
      `# ${gameId}\n\nL4 独立游戏项目仓库（引擎：\`${gameEngine}\` · 内嵌大脑 \`${gameId}/SimpleFileBrain/\` · 项目画像见 \`${gameId}/SimpleFileBrain/ProjectProfile.md\`）。\n`,
      config.dryRun,
      summary
    );
    await writeSafeFile(path.join(gameDirectory, '.gitignore'), buildGitignore(), config.dryRun, summary);
    if (existsSync(createBrainScript)) {
      const brainArgs = [
        createBrainScript,
        '--target',
        root,
        '--project',
        gameId,
        '--label',
        gameId,
        '--engine',
        gameEngine,
      ];
      if (config.dryRun) brainArgs.push('--dry-run');
      const brainOut = execFileSync(process.execPath, brainArgs, { encoding: 'utf8' });
      try {
        embeddedBrains.push(JSON.parse(brainOut));
      } catch {
        embeddedBrains.push({ project: gameId, engine: gameEngine, brainRel: `${gameId}/SimpleFileBrain`, ok: true });
      }
    }
    if (!config.dryRun) {
      await mkdir(path.join(gameDirectory, 'tmp'), { recursive: true });
      if (config.initGit) {
        summary.gitRepos.push({ name: gameId, status: initializeGitRepository(gameDirectory) });
      }
    }
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        studio: config.studioName,
        targetDirectory: root,
        dryRun: config.dryRun,
        engines: config.engines,
        mcpBridges: config.mcpBridges,
        skipThreejsCore: config.skipThreejsCore,
        withMcp: config.withMcp,
        withAiBrain: config.withAiBrain,
        withForma: config.withForma,
        withOpengame: config.withOpengame,
        withWorldWriter: config.withWorldWriter,
        withGameDesigner: config.withGameDesigner,
        withArtDirector: config.withArtDirector,
        withQa: config.withQa,
        coreRoles: roles.map((r) => r.id),
        roleCount: roles.length,
        mcpSetup,
        embeddedBrains: embeddedBrains.map((b) => ({
          project: b.project,
          engine: b.engine || 'threejs',
          brainRel: b.brainRel,
          gdignoreCreated: Boolean(b.gdignoreCreated),
          roles: b.roles || [],
          nestedGitForbidden: true,
        })),
        createdCount: summary.created.length,
        skippedCount: summary.skipped.length,
        plannedCount: summary.planned.length,
        gitClones: summary.gitClones,
        deferredRepositories: summary.deferredRepositories,
        gitRepos: summary.gitRepos,
      },
      null,
      2
    )}\n`
  );
}

runBootstrap().catch((error) => {
  process.stderr.write(`工作室初始化失败：${error.message}\n`);
  process.exitCode = 1;
});
