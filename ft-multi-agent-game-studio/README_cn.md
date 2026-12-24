# FT 多 Agent 游戏工作室流程技能包（`ft-multi-agent-game-studio` `v1.3.0.0`）

> 来自实战沉淀的小而精 **FT 联邦多 Agent 游戏工作室 Skill + 零依赖全栈一键建站套件**。用户只需选定 **1 个统一工作室根目录 `<studio_root>`**，即可支持 **Three.js 新项目、Unity / Unreal Engine / Godot 既有老项目无侵入维护、Three.js 玩法突破原型沙盒**，并按官方同级目录约定自动装配 `<studio_root>/mcp/`（`SimpleMCPServer` + 多引擎 Bridge），从 Step 0 原生体检安装一路贯通至 AG Web 总控台开箱即用。

[English README](./README.md) · [Skill 执行手册](./SKILL.md)

---

## 🔗 引用的核心开源仓库

| 工作室目录 / 工具 | GitHub 仓库地址 | 定位与职责 | 默认拉取策略 |
| --- | --- | --- | --- |
| `dsh-remote` | https://github.com/redcool/dsh-remote-ngrok.git | 单根目录 AG Web 总控台（`/ag`）、`/hub`、工单总线与多项目并行自治驱动器 | 由 `setup-dsh-and-remote.mjs` 装配至 `<studio_root>/dsh-remote/` |
| `mcp/SimpleMCPServer` | https://github.com/redcool/SimpleMCPServer.git | 多引擎 MCP Hub（`http://127.0.0.1:45678/mcp-stream`；内置 `unreal5/` `MCPUnrealBridge` 与 `src/blender/`） | 由 `setup-mcp-and-bridges.mjs` 按需或 `--mcp-bridges all` 装配至 `<studio_root>/mcp/` |
| `mcp/SimpleMCPBridge_Unity` | https://github.com/redcool/SimpleMCPBridge_Unity.git | Unity UPM Bridge（强制同级 `../SimpleMCPBridge_Unity`） | 涉及 `unity` 或 `--bridges all` 时克隆 |
| `mcp/SimpleMCPBridge_Godot` | https://github.com/redcool/SimpleMCPBridge_Godot.git | Godot 4 `addons/` Bridge（强制同级 `../SimpleMCPBridge_Godot`） | 涉及 `godot` 或 `--bridges all` 时克隆 |
| `mcp/SimpleAIBrain` | https://github.com/redcool/SimpleAIBrain.git | 可选记忆插件（强制同级 `../SimpleAIBrain`） | 按需传 `--with-aibrain` |
| `FTEngine` | https://github.com/redcool/FTEngine.git | **L0 运行期基础内核（`foundation/*`，零 Three.js/DOM）** + **L3 WebGPU/WebGL2 引擎**（VirtualMesh 38B~100B 面、8 叉 BVH、Two-Phase Hi-Z、FT-TSR/FrameGen、WebGL2 2-DC CDLOD/VDM、FTEditor 2.0、FTEngine MCP） | 默认克隆（纯 Unity/UE/Godot 老项目工作室可传 `--skip-threejs-core`） |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | **工作室离线工具链**（Rust `baker-rs` Cluster DAG、KTX2/ASTC、Synty 资产管线、`FTSceneGridIR`、`AssetVault MCP`、`ComplianceGateScanner`、`WebBundlePackager`、`StaticDevServer` + 1 行兼容转发壳） | 默认克隆（纯 Unity/UE/Godot 老项目工作室可传 `--skip-threejs-core`） |
| `FTAgentSkills` | https://github.com/redcool/FTAgentSkills.git | 工作室标准流程与专项 Agent 技能包仓库 | 按需克隆至工作区或 `~/.agents/skills/` |
| `Forma` | https://github.com/wrong-nebula/forma.git | Rust 轻量无头硬表面 3D 建模（⚠️ `GPL-3.0`，**仅限 `AssetDev` 离线产出 `.glb`，严禁进运行期**） | 按需浅克隆（传 `--with-forma`） |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame 游戏模板与试玩基座（包体较大） | **默认不下载**；等人类确认后传 `--with-opengame` 或后续手动 `git clone` |
| `dsh` | https://github.com/deepseek-ai/deepseek-harness | DeepSeek Harness Agent 运行时 | Step 1 自动体检，引导人类安装与登录 |

> 注：**Unreal Engine 5** `MCPUnrealBridge` 已内置于 `mcp/SimpleMCPServer/unreal5/`（零额外远程克隆，提供 `sync-to-ue-project.ps1` 与 Python fallback）；**Blender** 需外部 `uvx blender-mcp` + Blender Add-on（端口 `9876`）配合 `mcp/SimpleMCPServer/src/blender/`。

---

## 🗂️ 单根目录工作室结构（`<studio_root>`）

```text
<studio_root>/
├── SimpleFileBrain/                  # 中台大脑（默认 6 席：PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev）
│   ├── Readme.txt                    # 内置人机共生说明文件（人类 *.txt / Agent *.md）
│   ├── 人机共享.txt                   # 人类维护的基础路径与仓库锚点
│   ├── 工作室工程目录架构.txt          # 单根目录与项目内嵌大脑架构大纲
│   ├── 常用资源.md                    # 核心仓库地址与免费/商业素材索引
│   ├── 6 通用agent会议.md             # 单文件圆桌会议规范模板
│   ├── 7 通用工作列表.md              # 串行自驱工作列表规范模板
│   ├── docsRules/                    # Agent工作纪律.md + Agent代码工程纪律.md
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-*.md（PM_Ops 为跨层唯一单口网关）
│   ├── Human_AI_Sync_Info/           # Tier-1 短期热记忆（覆写刷新 <=150 行）
│   ├── MemoryArchive/                # 记忆系统 v2.1：不可变日原档 + 可重跑覆盖日/周/月摘要 + _ACTIVE_MEMORY_VIEW.md 只读滑动视图
│   └── ProjectManager / EngineDev / AssetDev / WorldLore
├── dsh-remote/                       # 单根目录远程总控与 AG Web 网关（config.json 无损幂等合并）
├── mcp/                              # 多引擎 MCP 同级装配目录（保持根目录洁净并满足 ../SimpleMCPBridge_* 约定）
│   ├── SimpleMCPServer/              # Streamable HTTP http://127.0.0.1:45678/mcp-stream（内置 unreal5/ 与 src/blender/）
│   ├── SimpleMCPBridge_Unity/        # Unity UPM Bridge（同级 ../SimpleMCPBridge_Unity）
│   ├── SimpleMCPBridge_Godot/        # Godot 4 addons/ Bridge（同级 ../SimpleMCPBridge_Godot）
│   └── SimpleAIBrain/                # （可选 --with-aibrain）同级 ../SimpleAIBrain
├── FTEngine/                         # https://github.com/redcool/FTEngine.git（纯非 Three.js 工作室可用 --skip-threejs-core 跳过）
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git（可用 --skip-threejs-core 跳过）
├── SharedAssets/                     # 本地共享资产池（永不初始化 Git 仓）
├── tools-bin/                        # （可选）原生离线纹理压缩 CLI 隔离区（toktx + astcenc；永不初始化 Git 仓）
├── Forma/                            # （可选 --with-forma）GPL-3.0 仅离线使用
├── opengame/                         # （可选 --with-opengame）大体积模板基座，默认跳过
└── <GameA>/                          # 独立游戏项目仓（支持 Three.js / Unity / UE / Godot / Hybrid）
    ├── prototypes/threejs-*/         # （可选 --proto-sandbox）Three.js 玩法突破快速原型沙盒
    └── SimpleFileBrain/              # 项目内嵌大脑（ProjectProfile.md + 5 席；Godot 自动写 .gdignore；严禁嵌套 .git！）
```

---

## 📦 技能包脚本清单（全部零第三方 npm 依赖）

| 脚本 | 职责说明 |
| --- | --- |
| `scripts/preflight-env.ps1` | **Step 0 Windows 原生体检安装**（PS 5.1/7+）：检测 `Git`/`Node >=20`/`Python >=3.10`/`FFmpeg`/`TortoiseGit`（`-SkipTortoiseGit` 可跳过）及可选 `toktx`/`astcenc`（`tools-bin/` + `PATH`，不阻断），确认后 `winget` 批量补齐并自动重载注册表 PATH 复测版本 |
| `scripts/preflight-env.sh` | **Step 0 macOS/Linux 原生体检安装**（纯 LF）：检测 `Git`/`Node >=20`/`Python >=3.10`/`FFmpeg` 及可选 `toktx`/`astcenc`（`tools-bin/` + `PATH`），`TortoiseGit` 自动标注跳过；支持 `brew`/`apt-get`/`dnf` |
| `scripts/setup-native-cli-tools.mjs` | **原生纹理压缩 CLI 零污染装配**：下载/绿色解包官方 `KTX-Software`（`toktx`）与 `ARM astc-encoder`（`astcenc`，自动优选本机可用 SIMD 变体）至外置 `<studio_root>/tools-bin/<tool>/`（0 污染源码仓，幂等跳过，支持 `--check`/`--install`/`--dry-run`/`--json`） |
| `scripts/setup-dsh-and-remote.mjs` | **Step 1 + Step 2 装配**：检测 `dsh` & `agy` CLI 安装与登录线索并输出 `humanActionRequired` 暂停引导；单根目录克隆装配 `<studio_root>/dsh-remote/` 并无损合并 `config.json` |
| `scripts/setup-mcp-and-bridges.mjs` | **多引擎 MCP 同级装配**：按 `--bridges auto\|all\|none\|<csv>` 将 `SimpleMCPServer` 与 `SimpleMCPBridge_Unity`/`Godot`（可选 `SimpleAIBrain`）同级平铺装配至 `<studio_root>/mcp/`，输出端点 `http://127.0.0.1:45678/mcp-stream` 及 UE/Blender 接入指引 |
| `scripts/bootstrap-studio.mjs` | **Step 2 建站**：生成中台 6 席 `SimpleFileBrain/`、按 `--engines`/`--mcp-bridges` 自动装配 `<studio_root>/mcp/`、按需克隆 `FTEngine`/`FTCommonTools`（支持 `--skip-threejs-core`），并为 `--games Name[:engine]` 自动生成内嵌 `<Game>/SimpleFileBrain/` |
| `scripts/create-project-brain.mjs` | 独立为任意新/老游戏项目无侵入挂接 `<Project>/SimpleFileBrain/`（支持 `--engine threejs\|unity\|ue\|godot\|hybrid`、`--legacy`、`--proto-sandbox`；生成 `ProjectProfile.md` 与 Godot `.gdignore`，严禁嵌套 `.git` 且不碰老项目源码） |
| `scripts/spawn-studio-sessions.mjs` / `spawn-dsh-sessions.mjs` | **Step 3 批量建壳**：按中台或 `--project <Game>` 批量静默创建 Antigravity / DSH 去重角色会话（外部平台自动降级打印口令） |
| `scripts/wait-and-wake.mjs` | **条件定时巡检唤醒**：监听槽位空闲/工单完工/文件落盘/Git 干净后自动启动驱动或唤醒目标角色（默认 5s、最长 300s、零依赖） |
| `scripts/notify-agent.mjs` | 波浪式跨 Agent 唤醒（先写 `.md` 再唤醒目标角色开工） |
| `scripts/archive-daily-memory.mjs` | 零 Token 联邦日级记忆归档（中台 + 全部内嵌项目大脑，严格排除派生摘要与 `_ACTIVE_MEMORY_VIEW.md` 防套娃） |
| `scripts/summarize-memory.mjs` | **记忆系统 v2.1 零 Token 渐进遗忘摘要**：单跳重算并 `.tmp` 原子覆盖 `daily_summary/`、`weekly_summary/`、`MM/MONTHLY-SUMMARY_YYYY-MM.md` 与 `_ACTIVE_MEMORY_VIEW.md`（保留 `HUMAN_PINNED_NOTES` 与 `[PINNED]` 零衰变，`T-0~T-2` 详版 / `T-3~T-7` 折叠） |
| `scripts/create-meeting.mjs` / `create-worklist.mjs` | 生成单文件圆桌会议纪要与串行自驱工作列表 |
| `scripts/*.test.mjs` | 全套脚本零依赖自动化单测（**22 项全覆盖**：`node --test ./scripts/*.test.mjs`） |

---

## 🚀 四步快速上手

```powershell
# Step 0（Windows）：先只读体检，确认后再批量幂等安装（自动重载 PATH）
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -CheckOnly -Json
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -Install
```

```bash
# Step 0（macOS / Linux）：先只读体检，确认后再批量安装
bash ./scripts/preflight-env.sh --check-only --json
bash ./scripts/preflight-env.sh --install

# Step 1：体检 dsh 与 agy CLI 登录状态（若返回 needsHumanPause=true，须先等人类登录/配 Key）
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --dry-run --json

# Step 2：单根目录一体化落地 dsh-remote + FT 联邦中台 6 席 + 多引擎 MCP 同级装配 + 游戏内嵌大脑
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --port 3200
node ./scripts/bootstrap-studio.mjs --target ./my_studio --studio MyStudio \
  --engines unity,threejs --games LegacyUnity:unity,ProtoWeb:threejs --mcp-bridges all --init-git

# 或单独给既有 Unity / UE / Godot 老项目无侵入挂接内嵌大脑（零破坏老项目源码与 .git）
node ./scripts/create-project-brain.mjs --target ./my_studio --project LegacyUnity --engine unity --legacy --proto-sandbox
node ./scripts/create-project-brain.mjs --target ./my_studio --project LegacyGodot --engine godot --legacy
node ./scripts/setup-mcp-and-bridges.mjs --target ./my_studio --bridges all --dry-run --json

# Step 3：批量建壳并启动 AG Web 总控台（http://127.0.0.1:3200/ag）
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio --project LegacyUnity
```

---

## 🛡️ 多引擎护栏、第 0 条架构铁律与实战闭环（`v1.3.0.0`）

0. **第 0 条架构总纲与 6 条防耦合铁律**：复杂工程「先想架构 → 模块做独立零件 → 工具/接口串联成 `L0→L6` 单向数据流」；共享 WGSL/布局守 SSOT、策略注册表（`ISpatialCuller`/`IRenderPass`）一行切换、RT 走单调 Generation 版本号、控制律 0 GPU/0 DOM 纯单测、通用引擎层 0 业务假设、浏览器 Module Worker 严禁 bare specifier。
1. **视觉第一关、`.ftaud` 防 IDM 音频与绝禁关人类浏览器**：2D/3D 展板与实机 QA 截图必须高清亲眼目检；Web 音频统一封装 `.ftaud`（`rawAudioExtRequests === 0`）；Excel CSV 守 `UTF-8 with BOM + CRLF`；严禁关闭或 `taskkill` 人类浏览器。
2. **记忆系统 v2.1（渐进遗忘曲线 + 可重跑覆盖摘要）**：日原档永久不可变；随时运行 `node ./scripts/summarize-memory.mjs --target <dir> --scope all` 零 Token 重算日/周/月摘要与只读滑动视图 `_ACTIVE_MEMORY_VIEW.md`（自动保留 `HUMAN_PINNED_NOTES` 手注槽与 `[PINNED]` 零衰变），`archive-daily-memory.mjs` 严格防套娃。
3. **目录隔离与防盲改红线**：Unity 内嵌大脑严禁放进 `Assets/`；UE 必须放 `.uproject` 同级严禁进 `Content/`；Godot 自动写 `<Project>/SimpleFileBrain/.gdignore`。`.unity`/`.prefab`/`.asset`/`.uasset`/`.umap`/`.tscn` 一律经 `SimpleMCPServer` + 对应 Bridge 或编辑器脚本操作，严禁裸文本盲改！
3. **老项目最小变更 + Three.js 原型沙盒**：`--legacy` 强制执行「先补复现测试再 Minimal Diff 修复」；`--proto-sandbox` 允许在 `prototypes/threejs-*` 高速试错核心玩法，验证后再回迁主引擎。
4. **工单 v3.1 闭环**：完工移交验收时必填 `目标者自评 [0-100]`（85 分反通胀基准 + 写实技术债 `W`）与 `下一步工作建议（Next Plan）`；`PM_Ops` 验收达标后执行「归档提交 → 评估 `Next Plan` → 续派下一单或单点停机」三步续推。
5. **项目自玩挑毛病闭环**：每个可玩里程碑由 `QA_<Prj>` + `Designer_<Prj>` + `Art_<Prj>` 执行自动化/实机自玩体验，沉淀手感、视觉与规则缺陷回流 `Dev_<Prj>` 闭环打磨。

### 运行全套脚本自测（11 项零依赖单测）

```bash
node --test ./scripts/studio-scripts.test.mjs
```

## 开源协议

[MIT](./LICENSE)
