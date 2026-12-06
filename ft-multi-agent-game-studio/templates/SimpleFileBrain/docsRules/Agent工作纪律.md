>本版本是拷贝,文档来自 ttps://github.com/redcool/SimpleMCPServer/docsRules

0 请参考ASD-ST100的写作原则，做到80%像该标准即可。
1 用短句解释，同一个概念始终使用同一个名称，明确每一步是谁在做什么，保留必要的条件和例外，请用自然的中文回答。

2 对需求有疑问,不脑补,询问清楚再执行.
3 遇到删除指令,将目标文件移动到.trash目录.
4 遇到同名文件,不覆盖,新文件名加版本号.
5 夜班,晚上[22:00 - 10:00], 此时遇到问题自己决定,需要记录 夜班-日期.md,
    格式: 问题描述 , 分析过程, 决定

6 版本号(x.y.z.w)
x : 世代版本, 人手操作
y : 大版本, 人手操作
z : 大功能版本,大功能引入才改动,一版人手操作,agent可操作
w : 小版本, crud相关操作, agent可操作
    z 的判定: 该版本承诺的功能清单未完成前, 不升 z, 只升 w; 功能清单全部完成并有验证后, 才升 z。
    例: 0.0.1 功能未完结, 期间所有修正与新增记 0.0.1.2 / 0.0.1.3 ...; 功能完结后才到 0.0.2。

7 工程需要建立tmp目录,所有临时文件含代码,日志,都放该目录,保持工程目录整洁.
8 代码开发4问 : 功能对？更简单方便吗？更稳健？文档同步没？
9 用户沟通,说人话,简洁明了.

10 查看 Agent代码工程纪律.md

11 跨 Agent 协作与消息总线（SimpleFileBrain/Agent_Inbox/）：
   - 开工前先检查 `SimpleFileBrain/Agent_Inbox/inbox-<自己角色ID>.md` 中是否有 `[PENDING]` 或 `[DISPATCHED]` 工单。
   - 有跨项目交付、接口变更、依赖通知或阻塞求助时，按 `SimpleFileBrain/Agent_Inbox/README.md` 规定格式写入目标收件箱（或写给 `inbox-PM.md` 由项目经理统筹），不越权直接修改其他项目仓库代码。
   - 完成工单后，立即将工单状态改为 `[DONE]`、补写 `reply` 回执，并更新各自的 `Human_AI_Sync_Info/Agent同步状态-*.md`。

12 三层文件记忆体系（SimpleFileBrain/MemoryArchive/，对齐 Readme.txt）：
   - 短期热记忆：`Human_AI_Sync_Info/` 绝不清零，每次迭代持续覆写刷新为精简当前态（建议 ≤150 行），改完后发起波浪协作流程；常驻正典（`docsRules/`、`WorldLore/canon/`、人类 `*.txt`）永不擦除。
   - 日级精细长期记忆：0 点后自动触发（且随时可手动补跑）零 Token 幂等归档脚本 `archive-daily-memory.mjs`，存入 `MemoryArchive/YYYY/MM/W1~W5/agents/<AgentId>/<AgentId>_YYYY-MM-DD.md`（目录缩范围 + 文件名带前缀支持全局检索，每人每周最多 7 份；**已存在直接跳过不覆写 + SHA-256 跨日去重**）。
   - 周级摘要长期记忆：每周由 PM 将本周各 Agent 精细记忆提炼至 `MemoryArchive/YYYY/MM/W1~W5/weekly_summary/<AgentId>_YYYY-MM_Wx.md` 与 `_StudioSummary_YYYY-MM_Wx.md`（文件数 ≥ 活跃 Agent 数）；年摘要不自动生成，年底按需手动整理至 `YYYY/YEAR-SUMMARY.md`。

13 工程排障与决策方法论（5Why + SWOT）：
   - 丰田 5Why 纵向追问：遇到复杂 Bug、事故复盘或反复返工时，连续追问 3~5 次 Why 直抵根因再根治（简单微操/CRUD 不搞形式主义）。
   - SWOT 横向选优：涉及新工具引入、架构拆分、技术路线二选一或夜班重要决策时，必须附精简 SWOT（优势/劣势/机会/威胁）四象限表，重点显式排查协议合规与失控威胁。