# FT 联邦多项目工作室架构（`v1.2.0.5` · 多引擎老项目 + `SimpleMCPServer` 同级装配）

1. **中台（`<workspace>/SimpleFileBrain/`）**：顶层总控 `PM` + **中台执行 `PM_Ops`（唯一跨层网关）** + 4 席全项目共享专家（`WorldWriter` / `FTEngineMaster` / `AssetDev` / `ToolsDev`）。
2. **多引擎 MCP 同级装配区（`<workspace>/mcp/`）**：按 `SimpleMCPServer` 官方同级相对路径约定平铺部署 `SimpleMCPServer/`（`http://127.0.0.1:45678/mcp-stream`，内置 `unreal5/` 与 `src/blender/`）、`SimpleMCPBridge_Unity/`（`../SimpleMCPBridge_Unity`）、`SimpleMCPBridge_Godot/`（`../SimpleMCPBridge_Godot`）与可选 `SimpleAIBrain/`（`../SimpleAIBrain`），既防根目录被 `dsh-remote` 误扫为游戏仓，又 100% 满足相对路径约定。
3. **项目（`<workspace>/<ProjectName>/SimpleFileBrain/`，内嵌于新/老项目仓一体管理）**：
   - 标准 5 席（`PM_Ops_<Prj>` / `Designer_<Prj>` / `Art_<Prj>` / `Dev_<Prj>` / `QA_<Prj>`）+ **`ProjectProfile.md` 项目画像一页纸真源**，原生支持 `threejs` / `unity` / `ue` / `godot` / `hybrid`，严禁嵌套 `.git`，不破坏既有老项目源码与 Git 历史；
   - **引擎隔离与防盲改红线**：Unity 严禁放入 `Assets/`；UE 置于 `.uproject` 同级严禁放入 `Content/`；Godot 自动生成 `<Project>/SimpleFileBrain/.gdignore`；`.unity`/`.prefab`/`.asset`/`.uasset`/`.umap`/`.tscn` 一律经 `SimpleMCPServer` + 对应 Bridge 或编辑器脚本操作；
   - **老项目最小变更与原型沙盒**：`--legacy` 强制执行「先补复现测试再 Minimal Diff 修复」；`--proto-sandbox` 配对 `prototypes/threejs-*` 高速验证核心玩法后再回迁主引擎。
4. **跨层防撕裂铁律**：项目 Agent 严禁直接联系中台 4 席；所有跨项目共性需求统一由本项目 `PM_Ops_<Prj>` 提报至中台 `SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md`，由中台 `PM_Ops` 去重排优分单并回传。
5. **工单 v3.1、全工作室每日流程日志与项目自玩挑毛病闭环**：
   - **工单 v3.1**：完工移交验收前须补齐 `目标者自评 [0-100]`（含短板自检）与 `下一步工作建议（Next Plan）`；`PM_Ops` 验收达标（`≥ 80`）后执行「归档提交 → 评估 `Next Plan` → 续派下一单或单点停机」三步续推；
   - **全工作室每日流程运行日志（`ProjectManager/FlowLogs/流程日志-YYYY-MM-DD.md`）**：由 `dsh-remote` 零 Token 自动按日落盘，每行记录 1 条关键事件（`- \`HH:MM:SS\` [<作用域>·<动作>] <精炼摘要>`，涵盖调度启动/派单/加单/完工/验收/重试/熔断/停机/回执/子项目回传/中台上报/哨兵唤醒/记忆归档/优雅重载）；子项目事件同步双写至中台总流水账与本项目 `<Project>/SimpleFileBrain/ProjectManager/FlowLogs/流程日志-YYYY-MM-DD.md`，并纳入每日自动归档（零物理删除）；
   - **中台主槽结项自动上报与温和唤醒（Step 6C）**：当顶层 `PM` 发起的中台主槽自治驱动以 `GOAL_SATISFIED` / `REDLINE_STOP` / `LIMIT_REACHED` / `FUSE_TRIPPED` 停机时，`dsh-remote` 自动原子落盘 `[PENDING]` `P-UP-CORE-<runId>`（正常 `P1` / 异常 `P0`）至中台 `inbox-PM.md` 并记 `[中台·上报]`，随后复走空闲哨兵 `isRoleBusy('PM')` + `wokenIds` 单 ID 幂等在 `PM` 空闲时温和唤醒 1 次（忙碌绝不打断、转空闲后自动补醒；`STOPPED_BY_HUMAN` 与子项目槽位绝不误唤醒顶层 `PM`）；
   - **工作流防退化与统一引擎同步基建（决策 #49）**：① **48h 收件箱/总控板零删除滚存瘦身**：`memory-archive.js` 在归档时自动保留活跃收件箱全部未完单与近 48h/近 20 条 `[DONE]`、保留 `board.md` 顶部架构/决策与近 15 条 `[DONE]`，老旧条目幂等滚存至 `MemoryArchive/YYYY/MM/`（零物理删除）；② **85 分反通胀评审基准**：自评与验收以 `85` 分为合格基准线，强制写实暴露短板与技术债（`W`），杜绝习惯性 `98~99` 分通胀；③ **中台分仓写域真并发**：`auto-driver.js` 默认按仓隔离中台写域（`FTEngineMaster→code:ftengine` / `ToolsDev→code:tools` / `AssetDev→assets:sharedassets` / `WorldWriter→lore:worldlore`，支持工单 `write_domain:` 显式覆盖），同时子项目同仓代码任务仍严格互斥；④ **统一引擎同步 CLI**：各游戏项目统一通过 `FTCommonTools/sync-ft-engine/sync-ft-engine.mjs --project <dir>` 基于 `ft-engine.sync.json` 执行依赖自动闭合递归同步、生成 `.ft-engine-sync-lock.json` 与 `--check` 漂移检测，淘汰碎片化手工同步脚本；
   - **自玩挑毛病闭环**：每个可玩里程碑由 `QA_<Prj>` + `Designer_<Prj>` + `Art_<Prj>` 联合自动化/实机自玩并记录手感/视觉/规则缺陷回流 `Dev_<Prj>` 打磨，再呈交人类试玩。
6. **多人 / 多机（Git / SVN）协作与「`SimpleFileBrain` 单一默认 / `SimpleAIBrain` 默认禁用」红线**：
   - **多人/多机 4 条规约**：① 工单/回执号加个人短代号（`T-YYYYMMDD-<user>-NNN`）并优先独立单文件与 `receipts/` 防冲突；② 异时接力直接 `pull/update` 续跑，多人同时并发同一项目须按 Git 分支/SVN 目录隔离（仅 1 位主理人在主干跑 `auto-driver` 与更新 `board.md`）；③ 每次拉取最新代码后先点击「🧠 按身份找回记忆」刷新活会话上下文；④ 商业资产走内网同步且禁写死本机盘符，`.gitignore` 自动排除 `auto-driver-*.json` 与 `*.tmp`。
   - **`SimpleAIBrain` 默认禁用（唯一默认记忆为项目级 `SimpleFileBrain`）**：项目级 `<Project>/SimpleFileBrain/` 已足以满足记忆、每日零 Token 归档与多人协同需求，且 `SimpleMCPServer` 与引擎 Bridge **不依赖 `SimpleAIBrain`**；**严禁 Agent 擅自安装或启用 `SimpleAIBrain`**。仅当用户明确强制开启（`--with-aibrain`）时，方按 5 条护栏生效：① `SimpleFileBrain` 永远是权威真源（SSOT），冲突一律以文件为准并 `memory.edit` 淘汰旧条目；② `.brain.json` / `member-credential.json` / `_pipeline/` 严禁提交入仓；③ 每项目独立 `enroll` 且所有 `memory.save`/`submit_session` 强制带 `project: "<ProjectName>"`；④ 共享结论必先落盘 `SimpleFileBrain/*.md`，`:45678` 离线时优雅降级纯文件不阻塞；⑤ 统一使用 `dsh-remote` `auto-driver` 调度，严禁混启 `_pipeline`。
7. **一键脚手架**：
   - `node ./scripts/setup-mcp-and-bridges.mjs --target <dir> --bridges auto|all|none|<csv> [--engines <csv>] [--with-aibrain] [--dry-run] [--json]`
   - `node ./scripts/create-project-brain.mjs --target <dir> --project <Prj> [--engine threejs|unity|ue|godot|hybrid] [--legacy] [--proto-sandbox]`
   - `node ./scripts/bootstrap-studio.mjs --target <dir> --studio <Name> --engines unity,threejs --games LegacyGame:unity,ProtoWeb:threejs --mcp-bridges all [--skip-threejs-core]`
   - `node ./scripts/spawn-studio-sessions.mjs --target <dir> --project <Prj> [--dry-run]`
