# FT 联邦多项目工作室架构（`v1.2.0.0` · 多引擎老项目 + `SimpleMCPServer` 同级装配）

1. **中台（`<workspace>/SimpleFileBrain/`）**：顶层总控 `PM` + **中台执行 `PM_Ops`（唯一跨层网关）** + 4 席全项目共享专家（`WorldWriter` / `FTEngineMaster` / `AssetDev` / `ToolsDev`）。
2. **多引擎 MCP 同级装配区（`<workspace>/mcp/`）**：按 `SimpleMCPServer` 官方同级相对路径约定平铺部署 `SimpleMCPServer/`（`http://127.0.0.1:45678/mcp-stream`，内置 `unreal5/` 与 `src/blender/`）、`SimpleMCPBridge_Unity/`（`../SimpleMCPBridge_Unity`）、`SimpleMCPBridge_Godot/`（`../SimpleMCPBridge_Godot`）与可选 `SimpleAIBrain/`（`../SimpleAIBrain`），既防根目录被 `dsh-remote` 误扫为游戏仓，又 100% 满足相对路径约定。
3. **项目（`<workspace>/<ProjectName>/SimpleFileBrain/`，内嵌于新/老项目仓一体管理）**：
   - 标准 5 席（`PM_Ops_<Prj>` / `Designer_<Prj>` / `Art_<Prj>` / `Dev_<Prj>` / `QA_<Prj>`）+ **`ProjectProfile.md` 项目画像一页纸真源**，原生支持 `threejs` / `unity` / `ue` / `godot` / `hybrid`，严禁嵌套 `.git`，不破坏既有老项目源码与 Git 历史；
   - **引擎隔离与防盲改红线**：Unity 严禁放入 `Assets/`；UE 置于 `.uproject` 同级严禁放入 `Content/`；Godot 自动生成 `<Project>/SimpleFileBrain/.gdignore`；`.unity`/`.prefab`/`.asset`/`.uasset`/`.umap`/`.tscn` 一律经 `SimpleMCPServer` + 对应 Bridge 或编辑器脚本操作；
   - **老项目最小变更与原型沙盒**：`--legacy` 强制执行「先补复现测试再 Minimal Diff 修复」；`--proto-sandbox` 配对 `prototypes/threejs-*` 高速验证核心玩法后再回迁主引擎。
4. **跨层防撕裂铁律**：项目 Agent 严禁直接联系中台 4 席；所有跨项目共性需求统一由本项目 `PM_Ops_<Prj>` 提报至中台 `SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md`，由中台 `PM_Ops` 去重排优分单并回传。
5. **工单 v3.1 与项目自玩挑毛病闭环**：
   - **工单 v3.1**：完工移交验收前须补齐 `目标者自评 [0-100]`（含短板自检）与 `下一步工作建议（Next Plan）`；`PM_Ops` 验收达标（`≥ 80`）后执行「归档提交 → 评估 `Next Plan` → 续派下一单或单点停机」三步续推；
   - **自玩挑毛病闭环**：每个可玩里程碑由 `QA_<Prj>` + `Designer_<Prj>` + `Art_<Prj>` 联合自动化/实机自玩并记录手感/视觉/规则缺陷回流 `Dev_<Prj>` 打磨，再呈交人类试玩。
6. **一键脚手架**：
   - `node ./scripts/setup-mcp-and-bridges.mjs --target <dir> --bridges auto|all|none|<csv> [--engines <csv>] [--with-aibrain] [--dry-run] [--json]`
   - `node ./scripts/create-project-brain.mjs --target <dir> --project <Prj> [--engine threejs|unity|ue|godot|hybrid] [--legacy] [--proto-sandbox]`
   - `node ./scripts/bootstrap-studio.mjs --target <dir> --studio <Name> --engines unity,threejs --games LegacyGame:unity,ProtoWeb:threejs --mcp-bridges all [--skip-threejs-core]`
   - `node ./scripts/spawn-studio-sessions.mjs --target <dir> --project <Prj> [--dry-run]`
