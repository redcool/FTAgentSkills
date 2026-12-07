# 通用 Agent 串行工作列表协议（对齐 `SimpleFileBrain/7 通用工作列表.md`）

> 适用场景：同一 Agent 前后强依赖的串行多步任务（如引擎多模块演进、分阶段重构、工具链连续升级）。  
> 与独立工单（`4 通用工单.txt`）和单文件圆桌会议（`6 通用agent会议.md`）构成工作室协作三件套。

## 核心状态机（做一项 → 验一项 → 推一项）
1. **存放路径**：`SimpleFileBrain/Human_AI_Sync_Info/agents/<to>/<to>_YYYY-MM-DD_<主题>工作列表.md`（原生兼容 `archive-daily-memory.mjs` 0 点 1:1 归档至 `MemoryArchive/YYYY/MM/W1~W5/agents/<to>/`）。
2. **五态流转**：`[PENDING]` → `[IN_PROGRESS]` → `[REVIEWING]` → `[DONE]` / `[CHANGES_REQUESTED]`。
3. **严禁跳序**：执行 Agent 每次被唤醒只做当前第一条 `[CHANGES_REQUESTED]`（优先返修）或 `[PENDING]` 子项 `Wk`；完成后填回执置 `[REVIEWING]` 并向 `PM_Ops`/发起人发 7 行提审通知。
4. **逐项验收**：验收人复测该子项，PASS 写 `[0-100]` 分与精简 4 行 SWOT、置 `[DONE]`（按需单口 Git 提交）并唤醒目标 Agent 推进 `W(k+1)`；FAIL 置 `[CHANGES_REQUESTED]` 写清原因原地返修（单子项连驳超 2 次升级 `PM`/人类）。
5. **一键建表脚本**：
   ```bash
   node ./scripts/create-worklist.mjs --target <studio-dir> --to <AgentId> \
     --title "<主题>" --items "W1:子项1,W2:子项2" [--ticket T-YYYYMMDD-NNN] [--dry-run]
   ```
