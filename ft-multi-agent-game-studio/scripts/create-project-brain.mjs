#!/usr/bin/env node
/**
 * create-project-brain.mjs — 零依赖 FT 联邦工作室「项目内嵌记忆大脑」一键初始化脚本（Node 18+）。
 *
 * 严格对齐 FT 联邦多项目工作室架构规范（v1.2.0.0 多引擎与老项目无侵入支持）：
 * 1. 在 <target>/<ProjectName>/SimpleFileBrain/ 生成标准化子项目大脑（5 席编组：执行PM/策划/艺术/研发/测试），
 *    作为游戏项目仓库的组成目录（零额外 GitHub 仓管理负担，严防嵌套 .git 子模块！）；
 * 2. 原生支持 threejs / unity / ue / godot / hybrid 多引擎与 --legacy 老项目维护模式 + --proto-sandbox Three.js 原型沙盒，
 *    自动生成一页纸真源 ProjectProfile.md；Godot / Hybrid 自动落盘 .gdignore 防编辑器导入器扫描；
 * 3. 内置「跨层单口网关」纪律：本项目仅由 PM_Ops_<Prj> 与中台 SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md 通信；
 * 4. 严格幂等与零破坏：挂接已有老项目目录时绝不修改任何既有源码/配置/.git，严禁任何物理删除。
 *
 * 用法：
 *   node create-project-brain.mjs --target <workspace-dir> --project LegacyGame
 *                                 [--label "中文名"] [--engine threejs|unity|ue|godot|hybrid]
 *                                 [--legacy] [--proto-sandbox] [--port 5171] [--dry-run]
 */

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const SUPPORTED_ENGINES = new Set(['threejs', 'unity', 'ue', 'godot', 'hybrid']);

function normalizeEngine(raw) {
  const s = String(raw || 'threejs').trim().toLowerCase();
  if (!s || s === 'three' || s === 'three.js' || s === 'web') return 'threejs';
  if (s === 'unreal' || s === 'ue5' || s === 'unreal5') return 'ue';
  if (s === 'godot4') return 'godot';
  if (SUPPORTED_ENGINES.has(s)) return s;
  throw new Error(`不支持的 --engine 值：${raw}（可选：threejs | unity | ue | godot | hybrid）`);
}

function formatLocalDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseArgs(argv) {
  const opts = {
    target: '',
    project: '',
    label: '',
    port: '',
    engine: 'threejs',
    legacy: false,
    protoSandbox: false,
    overwrite: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) opts.target = path.resolve(argv[++i]);
    else if (a === '--project' && argv[i + 1]) opts.project = argv[++i].trim();
    else if (a === '--label' && argv[i + 1]) opts.label = argv[++i].trim();
    else if (a === '--port' && argv[i + 1]) opts.port = argv[++i].trim();
    else if (a === '--engine' && argv[i + 1]) opts.engine = normalizeEngine(argv[++i]);
    else if (a === '--legacy') opts.legacy = true;
    else if (a === '--proto-sandbox') opts.protoSandbox = true;
    else if (a === '--overwrite') opts.overwrite = true;
    else if (a === '--dry-run') opts.dryRun = true;
  }
  if (!opts.target || !opts.project) {
    throw new Error(
      '用法：node create-project-brain.mjs --target <工作区> --project <项目名> [--label "<中文名>"] [--engine threejs|unity|ue|godot|hybrid] [--legacy] [--proto-sandbox] [--port 5171] [--dry-run]'
    );
  }
  if (!/^[A-Za-z0-9_-]+$/.test(opts.project)) {
    throw new Error(`--project 仅允许字母/数字/下划线/短横线，收到：${opts.project}`);
  }
  if (!opts.label) opts.label = opts.project;
  return opts;
}

function getEngineSpec(engine) {
  switch (engine) {
    case 'unity':
      return {
        id: 'unity',
        displayName: 'Unity',
        versionPlaceholder: 'Unity 2022.3 LTS / Unity 6（请按 ProjectSettings/ProjectVersion.txt 填写精确版本号）',
        isolationRule: '**严禁放进 `Assets/`**！`SimpleFileBrain/` 必须位于 Unity 工程根目录（与 `Assets/`、`Packages/`、`ProjectSettings/` 同级），避免触发 `.meta` 污染与资源管线重导入。',
        binaryGuardrail: '`.unity`、`.prefab`、`.asset`、`.mat`、`.controller` 等序列化/YAML/二进制资产**严禁纯文本盲改**，必须通过 `SimpleMCPServer` + `SimpleMCPBridge_Unity` 或 Unity Editor C# 脚本安全操作。',
        mcpBridgeRel: '../../mcp/SimpleMCPBridge_Unity/',
        mcpSetupSummary: '将 `../../mcp/SimpleMCPBridge_Unity/`（UPM 包）接入 Unity Package Manager，并连接 `SimpleMCPServer`（`http://127.0.0.1:45678/mcp-stream`）。',
        verifyCommands: [
          'Unity Batchmode 编译与 EditMode / PlayMode 测试（`Unity -batchmode -quit -projectPath . -runTests -testPlatform EditMode`）',
          '经 `SimpleMCPServer` + `SimpleMCPBridge_Unity` 拉取 Console 报错清零核验与场景健康检查',
        ],
        devDuty: (label, brainRel, legacy) =>
          `专注「${label}」Unity C# 运行期/编辑器脚本研发与自测${legacy ? '（老项目维护严守 Minimal Diff 最小变更与先补复现测试再修复）' : ''}；严禁文本盲改 \`.unity\`/\`.prefab\`/\`.asset\`，场景与预制体变更一律走 \`SimpleMCPServer\` + \`SimpleMCPBridge_Unity\` 或 Editor 脚本，严守单口 Git 纪律。`,
        qaDuty: (label, brainRel) =>
          `专注「${label}」Unity EditMode/PlayMode 自动化回归、场景实机验测与发行打包体检（报告落盘于 \`${brainRel}/QA/reports/\`）；只测不改业务代码。`,
        artDuty: (label, brainRel) =>
          `统筹「${label}」Unity 视觉风格、URP/HDRP Shader、UI/UGUI/UIToolkit 与材质规范（规范落盘于 \`${brainRel}/ArtDirection/\`）；大体积原始商业素材存本机 \`../../../SharedAssets/\`，严禁违规商业资产入公开 Git。`,
      };
    case 'ue':
      return {
        id: 'ue',
        displayName: 'Unreal Engine (UE5)',
        versionPlaceholder: 'Unreal Engine 5.x（请按 *.uproject 的 EngineAssociation 填写精确版本号）',
        isolationRule: '**放 `.uproject` 同级根目录，严禁放进 `Content/`**！避免污染 Cooked 资产与 UAsset 引用链。',
        binaryGuardrail: '`.uasset`、`.umap` 等二进制资产**严禁文本编辑或盲改**，一律通过 `SimpleMCPServer` 内置 `unreal5/`（`MCPUnrealBridge` C++ 插件 / Python fallback）或官方编辑器命令行操作。',
        mcpBridgeRel: '../../mcp/SimpleMCPServer/unreal5/',
        mcpSetupSummary: '使用 `../../mcp/SimpleMCPServer/unreal5/` 内置 `MCPUnrealBridge`（`sync-to-ue-project.ps1` 同步至 `Plugins/` 或启用 Python fallback，零额外远程克隆），接入 `http://127.0.0.1:45678/mcp-stream`。',
        verifyCommands: [
          'UnrealBuildTool / Automation Tests 编译与自动化校验（`UnrealEditor-Cmd.exe <Project>.uproject -ExecCmds="Automation RunTests ..."`）',
          '经 `SimpleMCPServer` + `MCPUnrealBridge` 核验日志无 Error、蓝图/关卡资产校验通过',
        ],
        devDuty: (label, brainRel, legacy) =>
          `专注「${label}」UE C++ / Python / 蓝图接口研发与构建自测${legacy ? '（老项目维护严守 Minimal Diff 最小变更与先补复现测试再修复）' : ''}；严禁盲改 \`.uasset\`/\`.umap\`，一律通过 \`SimpleMCPServer/unreal5/\`（\`MCPUnrealBridge\`）或编辑器脚本操作，严守单口 Git 纪律。`,
        qaDuty: (label, brainRel) =>
          `专注「${label}」UE Automation Test、关卡实机体验测试、内存/帧率与发行打包门禁检查（报告落盘于 \`${brainRel}/QA/reports/\`）；只测不改业务代码。`,
        artDuty: (label, brainRel) =>
          `统筹「${label}」UE 视觉风格、Material/Niagara VFX、UMG UI 与灯光规范（规范落盘于 \`${brainRel}/ArtDirection/\`）；原始商用包存本机 \`../../../SharedAssets/\`，严禁入公开 Git。`,
      };
    case 'godot':
      return {
        id: 'godot',
        displayName: 'Godot 4',
        versionPlaceholder: 'Godot 4.x（请按 project.godot 的 config/features 填写精确版本号）',
        isolationRule: '`SimpleFileBrain/` 放于 `project.godot` 同级根目录，且**自动落盘 `<Project>/SimpleFileBrain/.gdignore`** 空文件，防止 Godot 资源导入器扫描大脑文档。',
        binaryGuardrail: '`.tscn`、`.tres`、`.scn`、`.res` 等场景/资源文件修改优先通过 `SimpleMCPServer` + `SimpleMCPBridge_Godot` 或 Godot 编辑器脚本操作，严禁破坏 UID/ExtResource 引用。',
        mcpBridgeRel: '../../mcp/SimpleMCPBridge_Godot/',
        mcpSetupSummary: '将 `../../mcp/SimpleMCPBridge_Godot/addons/` 启用至 Godot 4 项目并接入 `SimpleMCPServer`（`http://127.0.0.1:45678/mcp-stream`）。',
        verifyCommands: [
          'Godot 无头脚本校验与单元测试（`godot --headless --quit --path .` / GUT 测试）',
          '经 `SimpleMCPServer` + `SimpleMCPBridge_Godot` 校验场景树、信号绑定与无报错运行',
        ],
        devDuty: (label, brainRel, legacy) =>
          `专注「${label}」Godot GDScript/C# 研发与无头自测${legacy ? '（老项目维护严守 Minimal Diff 最小变更与先补复现测试再修复）' : ''}；场景/资源修改优先通过 \`SimpleMCPServer\` + \`SimpleMCPBridge_Godot\` 执行，保持 \`${brainRel}/.gdignore\` 完好并严守单口 Git 纪律。`,
        qaDuty: (label, brainRel) =>
          `专注「${label}」Godot 无头脚本/GUT 回归、实机体验测试与导出包门禁检查（报告落盘于 \`${brainRel}/QA/reports/\`）；只测不改业务代码。`,
        artDuty: (label, brainRel) =>
          `统筹「${label}」Godot 视觉风格、GDShader、Control UI 与动画规范（规范落盘于 \`${brainRel}/ArtDirection/\`）；原始商业素材存本机 \`../../../SharedAssets/\`，严禁入公开 Git。`,
      };
    case 'hybrid':
      return {
        id: 'hybrid',
        displayName: 'Hybrid（多引擎主工程 + Three.js 玩法突破原型）',
        versionPlaceholder: '主引擎（Unity / UE / Godot）版本 + Three.js Web 原型（请按主工程实际配置填写精确版本）',
        isolationRule: '主工程遵循对应引擎根目录隔离（Unity 严禁进 `Assets/`；UE 严禁进 `Content/`；Godot 保留 `<Project>/SimpleFileBrain/.gdignore`）；Web 玩法原型隔离于 `prototypes/threejs-*/` 目录，严禁污染主工程源码树。',
        binaryGuardrail: '主工程 `.unity`/`.prefab`/`.asset`/`.uasset`/`.umap`/`.tscn` 一律经 `SimpleMCPServer` + 对应 Bridge 或编辑器脚本操作；Three.js 原型沙盒负责快速验证玩法机制、数值与相机手感后再回迁主工程。',
        mcpBridgeRel: '../../mcp/SimpleMCPServer/ + ../../mcp/SimpleMCPBridge_*',
        mcpSetupSummary: '按主工程引擎接入 `SimpleMCPServer`（`http://127.0.0.1:45678/mcp-stream`）及对应 `../../mcp/SimpleMCPBridge_*` 或 `../../mcp/SimpleMCPServer/unreal5/`。',
        verifyCommands: [
          '主引擎编译/测试命令（按 Unity / UE / Godot 实际命令补齐）',
          'Three.js 原型沙盒校验（`node --check` / `node --test` / 无头浏览器 0 报错验证）',
        ],
        devDuty: (label, brainRel, legacy) =>
          `专注「${label}」主引擎研发与 \`prototypes/threejs-*\` 玩法突破原型验证${legacy ? '（主工程老项目维护严守 Minimal Diff 最小变更与先补复现测试再修复）' : ''}；主工程二进制/场景资产严禁文本盲改，一律走 \`SimpleMCPServer\` + 对应 Bridge，严守单口 Git 纪律。`,
        qaDuty: (label, brainRel) =>
          `专注「${label}」主引擎回归与 Three.js 原型沙盒实机体验验证及商业零泄漏门禁（报告落盘于 \`${brainRel}/QA/reports/\`）；只测不改业务代码。`,
        artDuty: (label, brainRel) =>
          `统筹「${label}」主引擎视觉风格与 Three.js 原型视觉基准对齐、UI/HUD、Shader/VFX 规范（规范落盘于 \`${brainRel}/ArtDirection/\`）；大体积原始商业素材存本机 \`../../../SharedAssets/\`，严禁入公开 Git。`,
      };
    case 'threejs':
    default:
      return {
        id: 'threejs',
        displayName: 'Three.js (WebGL2 / WebGPU)',
        versionPlaceholder: 'Three.js (WebGL2 保底 + WebGPU 可选，零构建 ESM)',
        isolationRule: '`SimpleFileBrain/` 位于项目根目录，前端打包壳（`dist-web/`）自动排除本目录；严禁在 `SimpleFileBrain/` 内建嵌套 `.git`。',
        binaryGuardrail: '如需对 3D 资产进行离线处理或 Blender 联动，优先通过 `SimpleMCPServer`（`src/blender/` + `uvx blender-mcp`）或 `AssetDev` 离线管线执行；严禁商业二进制入公开 Git。',
        mcpBridgeRel: '../../mcp/SimpleMCPServer/（按需：Blender / 跨引擎原型联动）',
        mcpSetupSummary: '纯 Three.js 项目默认零需外部编辑器 Bridge；如需 Blender 资产或跨引擎验证，可按需启动 `SimpleMCPServer`（`http://127.0.0.1:45678/mcp-stream`）。',
        verifyCommands: [
          '`node --check` 全量源码语法校验 + `node --test` 全量单测',
          '`FTCommonTools` 商业零泄漏门禁（`gate`）与无头 Chromium 双视口（`1280×800` + `390×844`）0 报错实测',
        ],
        devDuty: (label, brainRel, legacy) =>
          `专注「${label}」运行期研发、自测与引擎同步${legacy ? '（老项目维护严守 Minimal Diff 最小变更与先补复现测试再修复）' : ''}，严守 WebGL2 保底、\`--no-commercial\` 零 404 回退、Windows \`.bat\` CRLF 换行符与单口 Git 纪律。`,
        qaDuty: (label, brainRel) =>
          `专注「${label}」独立双视口 WebGL2 实机体验测试、回归用例与商业零泄漏发行门禁（报告落盘于 \`${brainRel}/QA/reports/\`）；只测不改业务代码。`,
        artDuty: (label, brainRel) =>
          `统筹「${label}」整体视觉风格、UI/HUD、Shader/VFX、立绘与本项目专属低模/Forma 试作（规范落盘于 \`${brainRel}/ArtDirection/\`）；如需沉淀通用资产入 \`SharedAssets/\`，须经本项目执行 PM 转报中台执行 PM 交 \`AssetDev\` 入库。`,
      };
  }
}

function buildProjectProfileMarkdown(opts, engineSpec, brainRel, today) {
  const modeLabel = opts.legacy
    ? '老项目维护模式（Legacy Maintenance · 严守 Minimal Diff + 先补复现测试再修复）'
    : '新建 MVP 推进模式';
  const protoLine = opts.protoSandbox || opts.engine === 'hybrid'
    ? '已启用 — 在本项目 `prototypes/threejs-*/` 独立沙盒快速验证玩法/相机/数值原型，验证通过后再回迁主引擎（严禁污染主工程源码）'
    : '按需启用（需要做高风险玩法突破时可在 `prototypes/threejs-*/` 建独立沙盒）';
  const verifyBullets = engineSpec.verifyCommands.map((c) => `- ${c}`).join('\n');

  return `# ProjectProfile — 「${opts.label}」（\`${opts.project}\`）项目画像真源

> 建立日期：${today} · 维护者：\`PM_Ops_${opts.project}\` / \`Dev_${opts.project}\` · 内嵌大脑：\`${brainRel}/\`

## 1. 引擎与项目模式
- **引擎类型**：\`${engineSpec.id}\`（${engineSpec.displayName}）
- **精确版本**：${engineSpec.versionPlaceholder}
- **项目模式**：${modeLabel}${opts.port ? `\n- **默认本地调试端口**：\`${opts.port}\`` : ''}
- **Three.js 玩法突破原型沙盒**：${protoLine}

## 2. 目录隔离红线（零侵入老项目铁律）
- ${engineSpec.isolationRule}
- **严禁嵌套 \`.git\`**：\`${brainRel}/\` 是本项目仓库的自然组成目录，绝不单独 \`git init\`。
- **老项目零破坏承诺**：挂接既有仓库时仅新增 \`${brainRel}/\`，绝不改动老项目原有目录结构、构建脚本与既有源码。
${opts.legacy ? '- **老项目最小变更纪律（Minimal Diff）**：任何修复/迭代先补最小可复现用例或诊断日志，锁定最小改动面后再修改业务代码，避免连带重构破坏线上存量功能。\n' : ''}
## 3. 二进制与序列化场景资产防盲改护栏
- ${engineSpec.binaryGuardrail}
- 涉及 \`.unity\` / \`.prefab\` / \`.asset\` / \`.uasset\` / \`.umap\` / \`.tscn\` 等资产的修改，统一优先通过 \`SimpleMCPServer\` + 对应 Bridge 或编辑器脚本完成并留存验证证据。

## 4. SimpleMCPServer 与 Bridge 接入指引
- **Streamable HTTP 端点**：\`http://127.0.0.1:45678/mcp-stream\`
- **同级 Bridge 相对路径**：\`${engineSpec.mcpBridgeRel}\`
- **接入说明**：${engineSpec.mcpSetupSummary}
- **统一装配命令**（在工作室根目录执行）：\`node FTAgentSkills/ft-multi-agent-game-studio/scripts/setup-mcp-and-bridges.mjs --target . --bridges ${engineSpec.id === 'threejs' ? 'auto' : (engineSpec.id === 'hybrid' ? 'all' : engineSpec.id)}\`
- **记忆系统默认策略（\`SimpleAIBrain\` 默认禁用）**：本项目默认**仅使用 \`${brainRel}/\`（项目级 \`SimpleFileBrain\`）**作为唯一记忆真源，**默认禁用 \`SimpleAIBrain\`**（\`SimpleMCPServer\` 与引擎 Bridge 不依赖它）。仅当人类显式强制开启（\`--with-aibrain\`）时，才按 5 条护栏启用：\`${brainRel}/\` 始终为权威真源（SSOT），冲突一律以文件为准并 \`memory.edit\` 淘汰旧条目；独立 \`enroll\` 严禁提交 \`.brain.json\`，调用 \`memory.save\` / \`memory.submit_session\` **强制携带 \`project: "${opts.project}"\`**；\`:45678\` 离线时优雅降级纯文件不阻塞，严禁混启 \`_pipeline\` 与 \`auto-driver\`。

## 5. 编译、测试与验证门禁
${verifyBullets}
- **多人 / 多机同步**：工单号带个人短代号（如 \`T-YYYYMMDD-<user>-NNN\`），并发开发按分支/目录隔离（单人主理主干 \`board.md\`），每次 \`git pull\` / \`svn update\` 后开工先点「🧠 按身份找回记忆」刷新活会话上下文。
- 完工必须执行「工单 v3.1 自评 + \`Next Plan\`」并经 \`PM_Ops_${opts.project}\` 独立验收与单口提推。
`;
}

async function ensureFile(filePath, content, { overwrite, dryRun }, summary) {
  const existed = existsSync(filePath);
  if (existed && !overwrite) {
    summary.skipped.push(filePath);
    return false;
  }
  if (!dryRun) {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, 'utf8');
  }
  summary.created.push(filePath);
  return true;
}

async function ensureDir(dirPath, { dryRun }) {
  if (!dryRun) {
    await mkdir(dirPath, { recursive: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const engineSpec = getEngineSpec(opts.engine);
  const brainRel = `${opts.project}/SimpleFileBrain`;
  const brainDir = path.join(opts.target, opts.project, 'SimpleFileBrain');
  const today = formatLocalDate();

  const roles = [
    {
      id: `PM_Ops_${opts.project}`,
      short: '执行PM',
      label: `${opts.label}·执行PM`,
      inbox: `inbox-PM_Ops_${opts.project}.md`,
      sync: `Agent同步状态-执行PM.md`,
      duty: `统筹「${opts.label}」（\`${engineSpec.displayName}\`）内部 5 席调度、逐项验收评分/SWOT/Next Plan、本项目仓库（含代码与 ${brainRel}/）单口 Git 提推，并作为本项目**唯一出口**对接中台执行 PM（../../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md）。`,
    },
    {
      id: `Designer_${opts.project}`,
      short: '策划',
      label: `${opts.label}·策划`,
      inbox: `inbox-Designer_${opts.project}.md`,
      sync: `Agent同步状态-策划.md`,
      duty: `专注「${opts.label}」玩法系统、关卡、数值表、叙事任务与 MiniMax H3 试玩切片设计（落盘于 ${brainRel}/GameDesign/${opts.protoSandbox || opts.engine === 'hybrid' ? '；支持规划 prototypes/threejs-* 快速玩法原型切片' : ''}）；零商业二进制入 Git。`,
    },
    {
      id: `Art_${opts.project}`,
      short: '艺术',
      label: `${opts.label}·艺术`,
      inbox: `inbox-Art_${opts.project}.md`,
      sync: `Agent同步状态-艺术.md`,
      duty: engineSpec.artDuty(opts.label, brainRel),
    },
    {
      id: `Dev_${opts.project}`,
      short: '研发',
      label: `${opts.label}·研发`,
      inbox: `inbox-Dev_${opts.project}.md`,
      sync: `Agent同步状态-研发.md`,
      duty: engineSpec.devDuty(opts.label, brainRel, opts.legacy),
    },
    {
      id: `QA_${opts.project}`,
      short: '测试',
      label: `${opts.label}·测试`,
      inbox: `inbox-QA_${opts.project}.md`,
      sync: `Agent同步状态-测试.md`,
      duty: engineSpec.qaDuty(opts.label, brainRel),
    },
  ];

  const needsGdignore = opts.engine === 'godot' || opts.engine === 'hybrid';
  const summary = {
    ok: true,
    dryRun: opts.dryRun,
    project: opts.project,
    label: opts.label,
    engine: opts.engine,
    legacy: opts.legacy,
    protoSandbox: Boolean(opts.protoSandbox || opts.engine === 'hybrid'),
    brainRel,
    brainDir,
    projectProfile: path.join(brainDir, 'ProjectProfile.md'),
    gdignoreCreated: false,
    roles: roles.map((r) => r.id),
    created: [],
    skipped: [],
    nestedGitForbidden: true,
  };

  const dirs = [
    brainDir,
    path.join(brainDir, 'Agent_Inbox'),
    path.join(brainDir, 'Human_AI_Sync_Info', 'meetings'),
    path.join(brainDir, 'GameDesign'),
    path.join(brainDir, 'ArtDirection'),
    path.join(brainDir, 'QA', 'reports'),
    path.join(brainDir, 'QA', 'release-checklists'),
    path.join(brainDir, 'MemoryArchive'),
    ...roles.map((r) => path.join(brainDir, 'Human_AI_Sync_Info', 'agents', r.id)),
  ];
  for (const d of dirs) {
    await ensureDir(d, opts);
  }

  await ensureFile(
    path.join(brainDir, '.gitignore'),
    `# 严禁商业资产、凭据、临时产物、运行态调度文件与软删除目录入仓
.trash/
tmp/
*.tmp
.brain.json
member-credential.json
_pipeline/
Agent_Inbox/auto-driver-state.json
Agent_Inbox/auto-driver-command.json
*.glb
*.fbx
*.unitypackage
*.mp4
*.wav
*.ogg
*.mp3
*.psd
*.blend
`,
    opts,
    summary
  );

  if (needsGdignore) {
    const createdGd = await ensureFile(path.join(brainDir, '.gdignore'), '', opts, summary);
    summary.gdignoreCreated = createdGd || existsSync(path.join(brainDir, '.gdignore'));
  }

  await ensureFile(
    path.join(brainDir, 'ProjectProfile.md'),
    buildProjectProfileMarkdown(opts, engineSpec, brainRel, today),
    opts,
    summary
  );

  await ensureFile(
    path.join(brainDir, 'Readme.md'),
    `# ${brainRel} — 「${opts.label}」项目内嵌记忆大脑

> **架构依据**：[FT联邦多项目工作室架构规范v2.md](../../SimpleFileBrain/ProjectManager/FT联邦多项目工作室架构规范v2.md)（项目内嵌方案）  
> **建立日期**：${today}  
> **项目画像真源**：[ProjectProfile.md](./ProjectProfile.md)（引擎：\`${engineSpec.displayName}\`${opts.legacy ? ' · 老项目维护模式' : ''}${opts.protoSandbox || opts.engine === 'hybrid' ? ' · 含 Three.js 玩法原型沙盒' : ''}）  
> **所属项目根目录**：\`../\`${opts.port ? `（默认一键启动端口：\`${opts.port}\`）` : ''}  
> **共享中台大脑**：\`../../SimpleFileBrain/\`（只读复用 1~7 号根规范、\`docsRules/\`、\`WorldLore/\` 与中台公共规范库）

## 核心协作纪律
1. **项目代码与大脑一体（零额外仓）**：本目录直接作为项目仓库组成部分随项目版本同仓提交，客户端打包自动排除本目录；如需私有化，直接将本项目仓库设为 Private 即可；严禁在本目录内再建嵌套 \`.git\`！
2. **中台单口网关与结项向上回传（防撕裂防失联铁律）**：本项目 5 席内部工单/会议/工作列表一律留在 \`${brainRel}/\` 内自驱闭环；**项目 Agent 严禁直接联系中台 4 席（WorldWriter / FTEngineMaster / AssetDev / ToolsDev）**，所有跨项目共性需求统一交由本项目 **\`PM_Ops_${opts.project}\`** 向中台 **\`../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md\`** 提报分单；每轮里程碑结项（\`GOAL_SATISFIED\`）前，\`PM_Ops_${opts.project}\` **必须**向中台 \`inbox-PM_Ops.md\` 投递结项战报（版本号、commit、QA 结果及待转中台需求清单），并由调度器自动回调兜底。
3. **工单 v3.1 全生命周期与三件套继承**：严格遵循中台 \`4 通用工单.txt\`、\`ProjectManager/通用工单全生命周期流转规范.md\`（派单通知 → 开工/受阻标 \`BLOCKED\` → 完工自评 + \`Next Plan\` 转 \`REVIEWING\` → 发起人独立验收/打分 SWOT/合格 \`≥80\` 置 \`DONE\` 并执行验收后三步续推，不合格退回 \`DISPATCHED\`，连驳 \`≥2\` 次熔断升级）、\`6 通用agent会议.md\` 与 \`7 通用工作列表.md\`，每日 0 点由联邦归档脚本幂等归档至 \`MemoryArchive/YYYY/MM/W1~W5/\`。
`,
    opts,
    summary
  );

  const roleRows = roles
    .map((r) => `| \`${r.id}\` | ${r.label} | Antigravity | \`${r.inbox}\` | \`${r.sync}\` |`)
    .join('\n');

  await ensureFile(
    path.join(brainDir, 'Agent_Inbox', 'README.md'),
    `# 项目工单总线协议 — 「${opts.label}」（\`${opts.project}\`）

> 继承中台 \`../../../SimpleFileBrain/Agent_Inbox/README.md\`（独立工单 v3.1 / 7 行引用 / 5Why+SWOT / \`Next Plan\` / \`7 通用工作列表.md\`）。
> 引擎约束与 MCP 接入见 \`../ProjectProfile.md\`。

## 本项目 5 席标准编组

| 角色 ID | 名称 | 平台 | 收件箱 | 同步档案 |
| --- | --- | --- | --- | --- |
${roleRows}

## 跨层路由规则
- **项目内部**：工单单文件存 \`${brainRel}/Human_AI_Sync_Info/agents/<RoleId>/\`，收件箱仅写 7 行引用；严格执行「派单 → 完工自评 + \`Next Plan\`（\`REVIEWING\`）→ 发起人验收评分/SWOT（\`≥80\` 置 \`DONE\` 并按三步续推，不达标退回 \`DISPATCHED\`，连驳 \`≥2\` 次升级熔断）」；由 \`PM_Ops_${opts.project}\` 统筹验收、调度 \`QA_${opts.project}\` 与本项目单口 Git 提推。
- **求助中台与结项回传**：任何需要引擎/资产/世界观/工具支持的诉求，先报 \`PM_Ops_${opts.project}\`，由其汇总投递至 \`../../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md\`；每轮里程碑 \`GOAL_SATISFIED\` 结项前，\`PM_Ops_${opts.project}\` 必须向中台 \`inbox-PM_Ops.md\` 投递结项战报与中台需求清单。
`,
    opts,
    summary
  );

  const boardRows = roles
    .map((r) => `| \`${r.id}\` | ${r.label} | 休眠待命 | 待首单激活 | \`${r.inbox}\` |`)
    .join('\n');

  await ensureFile(
    path.join(brainDir, 'Agent_Inbox', 'board.md'),
    `# 项目看板 — 「${opts.label}」（\`${opts.project}\`）

> 维护者：\`PM_Ops_${opts.project}\` · 建立日期：${today} · 引擎：\`${engineSpec.displayName}\` · 所属项目仓：\`../../\`

## 1. 5 席小队状态表

| 角色 ID | 名称 | 当前状态 | 当前主线任务 | 收件箱 |
| --- | --- | --- | --- | --- |
${boardRows}

## 2. 本项目工单追踪表

| 工单号 | 状态 | 发起 → 接收 | 优先级 | 摘要 |
| --- | --- | --- | --- | --- |
| （待首单建档） | - | - | - | - |
`,
    opts,
    summary
  );

  for (const r of roles) {
    await ensureFile(
      path.join(brainDir, 'Agent_Inbox', r.inbox),
      `# 收件箱 — ${r.label}（\`${r.id}\`）

> 归属项目：\`${opts.project}\`（内嵌大脑 \`${brainRel}/\` · 画像真源 \`../ProjectProfile.md\`）  
> 协议说明：见 \`./README.md\` 与中台 \`../../../SimpleFileBrain/4 通用工单.txt\`（严禁抄正文，仅写 7 行引用）。  
> 跨层红线：严禁直接给中台 4 席发工单；需要引擎/资产/世界观/工具支持请统一报 \`PM_Ops_${opts.project}\` 转中台 \`PM_Ops\` 分单。

（已建档待命，按需激活随时开工）
`,
      opts,
      summary
    );

    await ensureFile(
      path.join(brainDir, 'Human_AI_Sync_Info', r.sync),
      `# Agent 同步记录 — ${r.label}（\`${r.id}\`）

> 遵循 \`../../../SimpleFileBrain/docsRules/Agent工作纪律.md\` 与 \`Agent代码工程纪律.md\`，并严格遵守本项目 \`../ProjectProfile.md\`（\`${engineSpec.displayName}\` 隔离与防盲改红线）。  
> 所属项目大脑：\`${brainRel}/\` · 项目看板：\`../Agent_Inbox/board.md\`

## 1. 岗位职责
- ${r.duty}

## 2. 里程碑与工作日志
- **${today}**：完成 FT 联邦项目内嵌大脑建档（引擎：\`${engineSpec.id}\`${opts.legacy ? ' · 老项目维护模式' : ''}），待命随时激活开工。
`,
      opts,
      summary
    );
  }

  await ensureFile(
    path.join(brainDir, 'GameDesign', 'Readme.md'),
    `# 「${opts.label}」项目策划目录\n\n> 归属 \`Designer_${opts.project}\` 独占维护。新增本项目策划案与 H3 切片规范统一落盘本目录，中台通用圣经见 \`../../../SimpleFileBrain/GameDesign/\`。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'ArtDirection', 'Readme.md'),
    `# 「${opts.label}」项目艺术与视觉目录\n\n> 归属 \`Art_${opts.project}\` 维护（视觉风格、UI/HUD、Shader/VFX、角色与场景造型规范）。严禁二进制媒体进 Git（大文件放本地 \`../../../SharedAssets/\`）。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'QA', 'Readme.md'),
    `# 「${opts.label}」项目测试与发行门禁目录\n\n> 归属 \`QA_${opts.project}\` 维护，遵循中台 \`../../../SimpleFileBrain/QA/全工作室通用刁钻测试与发行检查表.md\` 与本项目 \`../ProjectProfile.md\`。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'Human_AI_Sync_Info', 'meetings', 'INDEX.md'),
    `# 「${opts.label}」项目圆桌会议热索引\n\n| 日期 | 会议主题 | 发起人 | 状态 |\n| --- | --- | --- | --- |\n`,
    opts,
    summary
  );

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main().catch((err) => {
  process.stderr.write(`初始化项目大脑失败：${err.message}\n`);
  process.exitCode = 1;
});
