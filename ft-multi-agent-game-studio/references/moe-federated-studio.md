# FT 联邦多项目工作室架构（兼容跳转指针）

> 本架构规范已正式统一命名为 **[ft-federated-studio.md](./ft-federated-studio.md)**（FT 联邦多项目工作室架构）；本文件仅作历史路径兼容保留（严禁物理删除）。

1. **中台（`<workspace>/SimpleFileBrain/`）**：顶层总控 `PM` + **中台执行 `PM_Ops`（唯一跨层网关）** + 4 席全项目共享专家（`WorldWriter` / `FTEngineMaster` / `AssetDev` / `ToolsDev`）。
2. **项目（`<workspace>/<ProjectName>/SimpleFileBrain/`，内嵌于项目仓一体管理）**：标准 5 席（`PM_Ops_<Prj>` / `Designer_<Prj>` / `Art_<Prj>` / `Dev_<Prj>` / `QA_<Prj>`），无需维护额外 GitHub 仓库（私有化直接对项目仓操作），严禁嵌套 `.git`，打包客户端时自动排除 `SimpleFileBrain/`。
3. **跨层防撕裂铁律**：项目 Agent 严禁直接联系中台 4 席；所有跨项目共性需求统一由本项目 `PM_Ops_<Prj>` 提报至中台 `SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md`，由中台 `PM_Ops` 去重排优分单并回传。
4. **一键脚手架**：
   - `node ./scripts/create-project-brain.mjs --target <dir> --project <Prj>`
   - `node ./scripts/spawn-studio-sessions.mjs --target <dir> --project <Prj> [--dry-run]`
