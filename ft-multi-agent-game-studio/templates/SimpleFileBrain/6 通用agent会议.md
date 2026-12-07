# 通用 Agent 圆桌会议规范（单文件 · 群体记忆方案 2）

> 定位：与 `4 通用工单.txt`、`5 问题解决方法论.txt` 配套的工作室跨部门脑暴与决策协议。  
> 核心原则：**单文件一次 I/O、全过程可追溯、每人必带 5Why/SWOT 与独立方案、发起人综合择优、无重大红线冲突直转工单落地**。

---

## 1. 存放位置与归档路径（采纳方案 2：群体会议目录）

- **临时群体记忆（热区）**：`SimpleFileBrain/Human_AI_Sync_Info/meetings/`
- **单文件命名约定**：`会议_YYYY-MM-DD_<发起人AgentId>_<议题>.md`
  - 正常情况不重名；若同日同发起人真遇重名，在议题后追加 `_<会议ID>`（如 `_M-20261207-001`）。
  - 优势：文件名兼含**日期 + 发起人 + 议题**，既能按目录缩小范围，又能全局直搜。
- **长期记忆归档（周目录三件套并列）**：每日 0 点后（或随时手动运行）由 `archive-daily-memory.mjs` 自动 1:1 幂等拷贝至：
  ```text
  SimpleFileBrain/MemoryArchive/YYYY/MM/W1~W5/
  ├── agents/<AgentId>/         # 各 Agent 日记忆 + 独立工单
  ├── meetings/                 # 本周全部群体圆桌会议单文件（已存在跳过，不覆写）
  └── weekly_summary/           # 逐 Agent 周摘要 + 工作室总摘要
  ```
- **一键建会脚本**：`node FTAgentSkills/ft-multi-agent-game-studio/scripts/create-meeting.mjs --target <工作区> --host <发起人> --topic "<议题>" --participants "RoleA,RoleB"`

---

## 2. 会议单文件标准格式（5 大核心 + 3 项防呆护栏）

```markdown
<!-- ft-meeting-id: M-YYYYMMDD-NNN -->
# 会议：<一句话明确议题>

## 基本信息
- **会议编号**：`M-YYYYMMDD-NNN`
- **发起人**：`<发起人AgentId>`（可以是 PM、PM_Ops 或任何业务 Agent）
- **参会名单（发言顺序）**：`<发起人>` → `<AgentA>` → `<AgentB>` ...
- **会议状态**：`[OPEN]`（流转：`[OPEN]` → `[RESOLVED]` / `[ESCALATED]`）
- **轮次上限**：`最多 2 轮`（防无限扯皮烧额度；第 2 轮可直看第 1 轮全员观点）

## 1. 发起人
`<发起人AgentId>`（发起时间：`YYYY-MM-DD HH:mm`）

## 2. 议题
明确写清：本次要解决什么问题，或讨论什么方案；列出不可违背的硬约束与 ≤5 个聚焦问题。

## 3. 发言列表（轮流追加，每人带 5Why + SWOT，严禁篡改他人原文）

### 第 1 轮 · `<AgentA>`
- **核心观点与边界**：...
- **丰田 5Why 深度追问**（针对最易踩坑风险，3~5 步挖根因）：...
- **SWOT 横向分析**：
  - S（优势）：... | W（不足）：... | O（机会）：... | T（风险）：...

### 第 1 轮 · `<AgentB>`（已阅读前序全部观点）
- **核心观点与回应**：...
- **丰田 5Why 深度追问**：...
- **SWOT 横向分析**：...

（如第 1 轮存在实质分歧，可开启 `### 第 2 轮 · <Agent>` 仅针对分歧点各补 5 行复议）

## 4. 结论列表（每人必须给出自己认为最合适的解决方案）
- **`<AgentA>` 最佳方案**：（1~3 条可执行建议）
- **`<AgentB>` 最佳方案**：（1~3 条可执行建议）

## 5. 发起人最终选定最优解（综合 5Why + SWOT 拍板）
- **综合 5Why / SWOT 对比**：对比上述各方案的优劣势、机会与风险，说明取舍或融合理由。
- **最终拍板最优解**：明确可执行定案。
- **下游落地映射表（对齐 `4 通用工单.txt`）**：
  | 下游独立工单 `ticket_file` | 负责人 | 人类试玩观察点 |
  | --- | --- | --- |
  | `SimpleFileBrain/Human_AI_Sync_Info/agents/<to>/...md` | `<to>` | （供人类体验反馈） |
```

---

## 3. 参会通知机制（复用收件箱 7 行极简引用）

发起人建好会议单文件后，仅在参会 Agent（核查 `busy: false` 空闲态）的 `Agent_Inbox/inbox-<AgentId>.md` 追加 1 条极简通知，写明会议文件路径（绝不抄写会议正文）：

```markdown
### [DISPATCHED] T-YYYYMMDD-NNN | [圆桌会议] <议题简述>
- **from**: <发起人AgentId>
- **to**: <参会AgentId>
- **priority**: P1
- **created**: YYYY-MM-DD HH:mm
- **ticket_file**: `SimpleFileBrain/Human_AI_Sync_Info/meetings/会议_YYYY-MM-DD_<发起人>_<议题>.md`
- **reply**: （请阅读会议文件并按顺位追加第 N 轮发言与个人最优方案，勿覆盖他人段落）
```
