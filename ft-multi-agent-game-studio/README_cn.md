# FT 多 Agent 游戏工作室流程技能包（`ft-multi-agent-game-studio`）

> 来自实战沉淀的小而精 **多 Agent 游戏工作室 Skill + 零依赖一键建站脚手架**。内置完整 `docsRules` 全员纪律与 `Readme.txt` 人机共生规范，自动装配 `SimpleFileBrain`、`FTEngine`、`FTCommonTools` 与本地 `SharedAssets`，并对大体积 `opengame` 提供按需确认拉取机制。

[English README](./README.md) · [Skill 执行手册](./SKILL.md)

---

## 🔗 引用的核心 GitHub 开源仓库

| 工作室目录 | GitHub 仓库地址 | 定位与职责 | 默认拉取策略 |
| --- | --- | --- | --- |
| `FTEngine` | https://github.com/redcool/FTEngine.git | L3 宽基 Three.js（WebGL2 / WebGPU 双轨）组件化引擎构件库 | 默认克隆（离线可传 `--skip-clone`） |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | L1 / L2 零耦合纯逻辑模块库与离线资产构建管线 | 默认克隆（离线可传 `--skip-clone`） |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame 游戏模板与试玩平台基座（包体较大） | **默认不下载**；等人类确认后传 `--with-opengame` 下载，或后续自行 `git clone` |

---

## 🗂️ 生成的新工作室目录结构（`new_studio`）

```text
new_studio/
├── SimpleFileBrain/                  # 复刻现役 SimpleFileBrain 群体记忆结构
│   ├── Readme.txt                    # 内置人机共生说明文件（人类 *.txt / Agent *.md）
│   ├── 人机共享.txt                   # 人类维护的基础路径与 GitHub 引用锚点
│   ├── 工作室工程目录架构.txt          # 人类维护的工作室架构大纲
│   ├── 常用资源.md                    # 核心仓库地址与免费/商业素材索引
│   ├── docsRules/                    # 完整拷贝全员纪律
│   │   ├── Agent工作纪律.md          # 含 11 条工作纪律与跨 Agent 总线规则
│   │   └── Agent代码工程纪律.md      # 架构/命名/测试/安全红线
│   ├── Agent_Inbox/                  # README.md + board.md + 全角色 inbox-*.md
│   ├── Human_AI_Sync_Info/           # 全角色同步状态档案
│   ├── ProjectManager/               # 项目经理目录（排期 / 方案 / 验收记录）
│   ├── EngineDev/                    # 引擎开发规划目录
│   ├── AssetDev/                     # 资产管家目录
│   └── WorldLore/                    # （可选 --with-world-writer）世界观与小说正典目录
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # 本地共享资产池（永不初始化 Git 仓）
├── opengame/                         # （可选，包体较大，默认不下载）https://github.com/nexu-io/opengame.git
└── <GameA>/, <GameB>/ ...            # （可选 --games）独立游戏项目仓库
```

---

## 📦 技能包自身目录结构

```text
ft-multi-agent-game-studio/
├── SKILL.md                               # 标准 Skill 入口（YAML Frontmatter + 执行步骤）
├── README.md                              # 英文介绍
├── README_cn.md                           # 中文介绍（本文件）
├── LICENSE                                # MIT 开源协议
├── templates/
│   └── SimpleFileBrain/
│       ├── Readme.txt                     # 人机共生说明文件模板
│       └── docsRules/
│           ├── Agent工作纪律.md            # 完整 Agent 工作纪律
│           └── Agent代码工程纪律.md        # 完整 Agent 代码工程纪律
├── scripts/
│   ├── bootstrap-studio.mjs               # 零依赖 Node 18+ 一键建站脚本
│   └── spawn-studio-sessions.mjs          # 零依赖一键批量建全员会话脚本（支持 AG 自动去重 + 外部平台降级）
└── references/
    ├── architecture-and-roles.md          # L1/L2/L3/L4 分层、人机记忆规则与扩编三条件铁律
    ├── inbox-bus-protocol.md              # 文件工单总线协议（PENDING/DISPATCHED/DONE/REJECTED）
    └── prompt-pack.md                     # 全角色开箱即用启动口令（含可选 WorldWriter）
```

---

## 🚀 快速上手

### 1. 安装 Skill
将本文件夹复制到任意工程的 `.agents/skills/` 或全局 `~/.agents/skills/` 目录，即可被 **Antigravity / Claude Code / OpenCode / Codex** 等支持 `SKILL.md` 的 Agent 自动识别。

### 2. 一行命令创建 `new_studio`（仅需 Node.js 18+，零第三方依赖）

```bash
# 1）试运行预览将生成的目录、文件与克隆计划（不写入磁盘）
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA,GameB --dry-run

# 2）正式创建新工作室（自动生成完整 SimpleFileBrain + 克隆 FTEngine / FTCommonTools；默认跳过大体积 opengame）
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA,GameB --init-git

# 3）如需专职世界观/小说主笔、游戏策划高手、QA 或确认一并拉取 opengame：
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA --with-world-writer --with-game-designer --with-qa --with-opengame

# 4）离线纯骨架模式（不联网 clone，在 FTEngine / FTCommonTools 生成手动克隆指引）
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --skip-clone
```

### 3. 后续按需手动拉取 `opengame`
若初始化时未传 `--with-opengame`，需要时在 `new_studio/` 根目录执行：

```bash
git clone https://github.com/nexu-io/opengame.git opengame
```

### 4. 一键批量建全员会话（新用户免逐个手建！）
```bash
# 预览待拉起的全员会话清单（不创建）
node scripts/spawn-studio-sessions.mjs --target ./new_studio --dry-run

# 在 Antigravity 内一键批量静默建壳（自动去重、命好名、打好标签、不烧额度）
node scripts/spawn-studio-sessions.mjs --target ./new_studio

# 创建并立即唤醒指定角色直接上岗开工（也可传 --start-all）
node scripts/spawn-studio-sessions.mjs --target ./new_studio --start FTEngineMaster,AssetDev,GameDesigner,QA --model pro
```
*(非 Antigravity 平台自动降级输出 [references/prompt-pack.md](./references/prompt-pack.md) 上岗口令清单。)*

## 开源协议

[MIT](./LICENSE)
