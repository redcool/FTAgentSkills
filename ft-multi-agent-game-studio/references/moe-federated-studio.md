# MoE 联邦多项目工作室架构（中台 4 席 + 中台执行 PM 单口网关 + 子项目 5 席独立大脑）

1. **中台（`SimpleFileBrain/`）**：顶层总控 `PM` + **中台执行 `PM_Ops`（唯一跨层网关）** + 4 席全项目共享专家（`WorldWriter` / `FTEngineMaster` / `AssetDev` / `ToolsDev`）。
2. **子项目（`SimpleFileBrain_<ProjectName>/`，每项目独立本地 Git 仓）**：标准 5 席（`PM_Ops_<Prj>` / `Designer_<Prj>` / `Art_<Prj>` / `Dev_<Prj>` / `QA_<Prj>`），默认休眠（0 算力消耗），按需稀疏激活 1~N 个项目并发零写锁冲突。
3. **跨层防撕裂铁律**：子项目 Agent 严禁直接联系中台 4 席；所有跨项目共性需求统一由本项目 `PM_Ops_<Prj>` 提报至中台 `SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md`，由中台 `PM_Ops` 去重排优分单并回传。
4. **一键脚手架**：
   - `node ./scripts/create-project-brain.mjs --target <dir> --project <Prj> --init-git`
   - `node ./scripts/spawn-studio-sessions.mjs --target <dir> --project <Prj> [--dry-run]`
