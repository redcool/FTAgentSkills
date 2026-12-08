# FT 多 Agent 游戏工作室流程技能包（`ft-multi-agent-game-studio` `v1.1.0.0`）

> 来自实战沉淀的小而精 **MoE 联邦多 Agent 游戏工作室 Skill + 零依赖全栈一键建站套件**。用户只需选定 **1 个统一工作室根目录 `<studio_root>`**，即可按「Step 0 跨平台原生体检安装 → Step 1 运行时与登录显式暂停引导 → Step 2 单目录装配 `dsh-remote` + 核心仓 + MoE 中台 6 席与项目内嵌 `<Project>/SimpleFileBrain/` → Step 3 建壳启动 AG Web 总控台」全流程开箱即用。

[English README](./README.md) · [Skill 执行手册](./SKILL.md)

---

## 🔗 引用的核心开源仓库

| 工作室目录 / 工具 | GitHub 仓库地址 | 定位与职责 | 默认拉取策略 |
| --- | --- | --- | --- |
| `dsh-remote` | https://github.com/redcool/dsh-remote-ngrok.git | 单根目录 AG Web 总控台（`/ag`）、`/hub`、工单总线与多项目并行自治驱动器 | 由 `setup-dsh-and-remote.mjs` 装配至 `<studio_root>/dsh-remote/` |
| `FTEngine` | https://github.com/redcool/FTEngine.git | L3 宽基 Three.js（WebGL2 / WebGPU 双轨）组件化引擎构件库 | 默认克隆（离线可传 `--skip-clone`） |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | L1 / L2 纯逻辑模块库、离线资产管线、打包排除 `SimpleFileBrain/` 与 5 仓合规门禁 | 默认克隆（离线可传 `--skip-clone`） |
| `FTAgentSkills` | https://github.com/redcool/FTAgentSkills.git | 工作室标准流程与专项 Agent 技能包仓库 | 按需克隆至工作区或 `~/.agents/skills/` |
| `Forma` | https://github.com/wrong-nebula/forma.git | Rust 轻量无头硬表面 3D 建模（⚠️ `GPL-3.0`，**仅限 `AssetDev` 离线产出 `.glb`，严禁进运行期**） | 按需浅克隆（传 `--with-forma`） |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame 游戏模板与试玩基座（包体较大） | **默认不下载**；等人类确认后传 `--with-opengame` 或后续手动 `git clone` |
| `dsh` | https://github.com/deepseek-ai/deepseek-harness | DeepSeek Harness Agent 运行时 | Step 1 自动体检，引导人类安装与登录 |

---

## 🗂️ 单根目录工作室结构（`<studio_root>`）

```text
<studio_root>/
├── SimpleFileBrain/                  # 中台大脑（MoE 默认 6 席：PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev）
│   ├── Readme.txt                    # 内置人机共生说明文件（人类 *.txt / Agent *.md）
│   ├── 人机共享.txt                   # 人类维护的基础路径与仓库锚点
│   ├── 工作室工程目录架构.txt          # 单根目录与项目内嵌大脑架构大纲
│   ├── 常用资源.md                    # 核心仓库地址与免费/商业素材索引
│   ├── 6 通用agent会议.md             # 单文件圆桌会议规范模板
│   ├── 7 通用工作列表.md              # 串行自驱工作列表规范模板
│   ├── docsRules/                    # Agent工作纪律.md + Agent代码工程纪律.md
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-*.md（PM_Ops 为跨层唯一单口网关）
│   ├── Human_AI_Sync_Info/           # Tier-1 短期热记忆（覆写刷新 <=150 行）
│   ├── MemoryArchive/                # Tier-2 日级精细快照 + Tier-3 周级语义摘要
│   └── ProjectManager / EngineDev / AssetDev / WorldLore
├── dsh-remote/                       # 单根目录远程总控与 AG Web 网关（config.json 无损幂等合并）
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # 本地共享资产池（永不初始化 Git 仓）
├── Forma/                            # （可选 --with-forma）GPL-3.0 仅离线使用
├── opengame/                         # （可选 --with-opengame）大体积模板基座，默认跳过
└── <GameA>/                          # 独立游戏项目仓（由 --games 指定）
    └── SimpleFileBrain/              # 项目内嵌大脑（5 席：执行PM/策划/艺术/研发/测试；严禁嵌套 .git，打包自动排除）
```

---

## 📦 技能包脚本清单（全部零第三方 npm 依赖）

| 脚本 | 职责说明 |
| --- | --- |
| `scripts/preflight-env.ps1` | **Step 0 Windows 原生体检安装**（PS 5.1/7+）：检测 `Git`/`Node >=20`/`Python >=3.10`/`FFmpeg`/`TortoiseGit`（`-SkipTortoiseGit` 可跳过），确认后 `winget` 批量补齐并自动重载注册表 PATH 复测版本 |
| `scripts/preflight-env.sh` | **Step 0 macOS/Linux 原生体检安装**（纯 LF）：检测 `Git`/`Node >=20`/`Python >=3.10`/`FFmpeg`，`TortoiseGit` 自动标注跳过；支持 `brew`/`apt-get`/`dnf` |
| `scripts/setup-dsh-and-remote.mjs` | **Step 1 + Step 2 装配**：检测 `dsh` & `agy` CLI 安装与登录线索并输出 `humanActionRequired` 暂停引导；单根目录克隆装配 `<studio_root>/dsh-remote/` 并无损合并 `config.json` |
| `scripts/bootstrap-studio.mjs` | **Step 2 建站**：生成中台 6 席 `SimpleFileBrain/`、克隆 `FTEngine`/`FTCommonTools`（可选 `--with-forma`/`--with-opengame`）、创建本地 `SharedAssets/`，并为 `--games` 自动生成内嵌 `<Game>/SimpleFileBrain/` |
| `scripts/create-project-brain.mjs` | 独立为任意新游戏项目生成内嵌 `<Project>/SimpleFileBrain/`（5 席标准编组，严禁嵌套 `.git`） |
| `scripts/spawn-studio-sessions.mjs` | **Step 3 批量建壳**：按中台或 `--project <Game>` 批量静默创建去重角色会话（外部平台自动降级打印口令） |
| `scripts/notify-agent.mjs` | 波浪式跨 Agent 唤醒（先写 `.md` 再唤醒目标角色开工） |
| `scripts/archive-daily-memory.mjs` | 零 Token 联邦日级记忆归档（中台 + 全部内嵌项目大脑） |
| `scripts/create-meeting.mjs` / `create-worklist.mjs` | 生成单文件圆桌会议纪要与串行自驱工作列表 |
| `scripts/studio-scripts.test.mjs` | 全套脚本零依赖自动化单测（`node --test ./scripts/studio-scripts.test.mjs`） |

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

# Step 2：单根目录一体化落地 dsh-remote + MoE 中台 6 席 + 游戏内嵌大脑
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --port 3200
node ./scripts/bootstrap-studio.mjs --target ./my_studio --studio MyStudio --games GameA,GameB --init-git

# Step 3：批量建壳并启动 AG Web 总控台（http://127.0.0.1:3200/ag）
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio --project GameA
```

### 运行全套脚本自测

```bash
node --test ./scripts/studio-scripts.test.mjs
```

## 开源协议

[MIT](./LICENSE)
