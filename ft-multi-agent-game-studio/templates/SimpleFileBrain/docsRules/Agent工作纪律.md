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

11 跨 Agent 协作、双 PM 分层与独立工单 `.md` 规范（SimpleFileBrain/Agent_Inbox/，对齐 `4 通用工单.txt`）：
   - 开工前先检查 `SimpleFileBrain/Agent_Inbox/inbox-<自己角色ID>.md` 中是否有 `[PENDING]` 或 `[DISPATCHED]` 通知，并按需参考人类大纲 `1 人机共享.txt`、`3 废土宇宙工程目录架构.txt`、`4 通用工单.txt`、`5 问题解决方法论.txt`（严禁修改人类 `*.txt`）。
   - **独立工单单一真源（严禁到处抄正文）**：每张工单必须作为独立 `.md` 文件存放在目标 Agent 自己的临时记忆目录 `SimpleFileBrain/Human_AI_Sync_Info/agents/<AgentId>/<AgentId>_YYYY-MM-DD_<工单标题>.md`（重名时在标题后追加 `_<驱动ID>` 或 `_<工单号>`）；`inbox-<角色ID>.md` 仅追加 1 条轻量通知与 `ticket_file` 引用，不再复制粘贴完整工单正文！
   - 工作室采用双 PM 分层：`PM`（顶层规划 PM）负责与人类轻量沟通、方向规划与大波次拆解；`PM_Ops`（执行层 PM，独立身份与记忆）专职接管自治驱动回唤、复测验收、单口 Git 提推与收口战报。
   - 支持 Agent 间直接派单，严格落实「谁派发，谁验收，必须给评价」：接收方完工后在独立工单 `.md` 补写 `完成时间` 与 `交付回执` 并更新通知为 `[DONE]`；发起人验收后必须在独立工单 `.md` 给出 `[0-100]` 完成度评分与精简 4 行 SWOT 评语，不越权直接修改其他项目仓库代码。

12 三层文件记忆体系与会话沉淀（SimpleFileBrain/MemoryArchive/，对齐 `Readme.txt` 与 `1 人机共享.txt` 第 5 条）：
   - **会话共识必须沉淀入 `.md`**：会话上下文有严格上限，每个 Agent 都有独立身份 ID，凡在会话中与人类达成的需求、决策与偏好，必须提炼核心摘要更新到自己的 `Human_AI_Sync_Info/Agent同步状态-*.md`。
   - 短期热记忆：`Human_AI_Sync_Info/` 绝不清零，包含各 Agent 持续覆写刷新的 `Agent同步状态-*.md`（建议 ≤150 行）、独立工单目录 `Human_AI_Sync_Info/agents/<AgentId>/` 以及群体圆桌会议目录 `Human_AI_Sync_Info/meetings/`（单文件一次 I/O）；常驻正典（`docsRules/`、`WorldLore/canon/`、人类 `*.txt`）永不擦除。
   - 日级精细长期记忆、工单与会议归档：0 点后自动触发（且随时可手动补跑）零 Token 幂等归档脚本 `archive-daily-memory.mjs`，自动把日记忆与独立工单归档到 `MemoryArchive/YYYY/MM/W1~W5/agents/<AgentId>/`，同时把群体圆桌会议 1:1 归档到 `MemoryArchive/YYYY/MM/W1~W5/meetings/`（与 `agents/`、`weekly_summary/` 并列成周目录三件套；**已存在直接跳过不覆写 + SHA-256 跨日去重**）。
   - 周级摘要长期记忆：每周由 PM 将本周各 Agent 精细记忆提炼至 `MemoryArchive/YYYY/MM/W1~W5/weekly_summary/<AgentId>_YYYY-MM_Wx.md` 与 `_StudioSummary_YYYY-MM_Wx.md`（文件数 ≥ 活跃 Agent 数）；年摘要不自动生成，年底按需手动整理至 `YYYY/YEAR-SUMMARY.md`。

13 工程排障与决策方法论（对齐 `5 问题解决方法论.txt`：5Why + SWOT）：
   - 丰田 5Why 纵向追问：遇到复杂 Bug、事故复盘或反复返工时，连续追问 3~5 次 Why 直抵根因再根治（简单微操/CRUD 不搞形式主义）。
   - SWOT 横向选优与工单评价：涉及新工具引入、架构拆分、技术路线二选一、夜班重要决策及工单验收评价时，必须附精简 SWOT（优势/劣势/机会/威胁）对比，重点显式排查协议合规与失控威胁。

14 OpenGame + Three.js 项目架构与一键试玩规范（对齐 `1 人机共享.txt` 第 4 条）：
   - 所有 OpenGame + Three.js 游戏工程须遵循 `ProjectManager/OpenGame+ThreeJS统一工程目录与一键启动规范.md`：项目根目录必配 `startGame.bat`（双击即可按专属错峰端口启动本地服并打开浏览器体验当前版本），并统一 `src/`、`content/data/`、`tools/`、`tests/`、`vendor/FTCommonTools/` 与 `.gitignore` 商业资产隔离规则；Unity / UE 项目沿用各自官方规范。

15 跨部门圆桌会议规范、空闲协作授权与人机共生迭代循环（对齐 `6 通用agent会议.md`）：
   - **空闲协作授权（人类 2026-12-07 授权）**：只要目标 Agent 当前处于空闲态（`busy: false`），`PM` / `PM_Ops` 可随时发起跨部门沟通或圆桌会议（自动避开忙碌中会话，绝不打断人类与该 Agent 的实时交流）。
   - **单文件群体圆桌流程（方案 2）**：任何 Agent 均可发起会议，在 `Human_AI_Sync_Info/meetings/会议_YYYY-MM-DD_<发起人>_<议题>.md` 建单文件并向参会者发 7 行收件箱通知 → 轮流追加带 **5Why + SWOT** 的发言与个人最佳方案（严禁覆盖他人原文，最多 2 轮）→ 发起人综合 5Why + SWOT 拍板最优解并直转独立工单落地（默认方案 B），0 点后自动 1:1 归档至 `MemoryArchive/YYYY/MM/W1~W5/meetings/`。

16. **串行工作列表自驱规范（对齐 `7 通用工作列表.md`）**：
   - 对于同一 Agent 前后强依赖的串行多步任务（如引擎多模块演进、分阶段重构），统一采用单文件**「串行工作列表（Worklist `.md`）」**存放在 `Human_AI_Sync_Info/agents/<to>/<to>_YYYY-MM-DD_<主题>工作列表.md`（0 点自动 1:1 归档至周目录）。
   - **做一项 → 验一项 → 推一项**：执行 Agent 每次被唤醒只攻克第一条 `[CHANGES_REQUESTED]` 或 `[PENDING]` 子项 `Wk`，完工后置 `[REVIEWING]` 并通知发起人 / `PM_Ops`；验收通过写 `[0-100]` 评分与精简 4 行 SWOT、置 `[DONE]` 后唤醒推进 `W(k+1)`，未通过置 `[CHANGES_REQUESTED]` 写清原因原地返修（单子项连驳超 2 次升级 `PM`/人类）。严禁跳序连做与擅自 `git commit/push`。

17. **Windows 批处理脚本（`startGame.bat` 等 `.bat` / `.cmd`）必须使用 `CRLF` 换行符**：
   - Windows `cmd.exe` 对 Unix `LF`（`\n`）换行的 `.bat` / `.cmd` 文件会出现解析异常或直接无法运行。
   - 凡新建或修改任何 `.bat` / `.cmd` 脚本（含各项目根目录 `startGame.bat`），**一律强制保存为 `CRLF`（`\r\n`）换行符（UTF-8 无 BOM + `chcp 65001`）**，严禁写入裸 `LF`；并在项目 `.gitattributes` 中建议锁定 `*.bat text eol=crlf` 与 `*.cmd text eol=crlf` 防止跨端或工具改写回 `LF`，`QA` 验收与发版门禁必查此项。

18. **FT 联邦多项目架构、中台 `PM_Ops` 单口网关与项目内嵌大脑（对齐 `ProjectManager/FT联邦多项目工作室架构规范v2.md`）**：
   - **中台 4 席**（`WorldWriter` / `FTEngineMaster` / `AssetDev` / `ToolsDev`）共用中台记忆 `SimpleFileBrain/`；**各项目 5 席**（`执行PM` / `策划` / `艺术` / `研发` / `测试`）使用内嵌于项目根目录的 **`<项目名>/SimpleFileBrain/`**（直接随项目自身 Git 仓统一管理与私有化，**严禁内嵌 `.git` 子模块**，客户端发版打包自动排除 `SimpleFileBrain/`），支持按需激活或全项目并行零锁冲突运行。
   - **跨层单口网关防撕裂铁律**：项目 Agent 严禁直接给中台 4 席派单或拉会！所有跨项目共性需求必须由本项目 `执行PM` 统一提报至中台 **`PM_Ops`**（`SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md`），由中台 `PM_Ops` 去重、合单、排优后再分派给中台 4 席并回传结果；项目间默认零直接通信（允许按需只读查阅兄弟项目大脑，但优先读中台大脑）。

19. **编辑共享或跨轮文件前的即时重读纪律（防 `target content not found` 报错）**：
   - 对多 Agent 共享文件（`board.md`、`inbox-*.md`、会议 `.md`、工作列表 `.md`、`README.md`）或跨轮修改的任意文件调用 `edit_file` 前，**必须先即时 `read_file` 目标行段核对最新原文与空白**，严禁凭历史上下文记忆盲改。

20. **视觉第一关亲检红线**：
   - 凡涉及 3D 模型、2D 画像/图标、UI 改版、特效、渲染管线或实机 QA 交付，验收前**必须使用高分辨率读图亲自审验展板、实机截图或抽帧视频**，发现穿帮、糊图、破面、临时占位图直接打回重做，严禁只看文字汇报放行。

21. **绝禁关闭人类浏览器红线**：
   - 任何自动化测试、录屏、抓图或调试脚本必须使用独立临时浏览器配置目录与专属端口，**绝对严禁执行全局 `taskkill /IM chrome.exe` 或关闭人类正在使用的浏览器窗口**。

22. **商业资产与防下载器拦截规范**：
   - 本地商业资产统一归口 `SharedAssets/`（永不初始化 `.git`），Web 音频统一封装为 `.ftaud`（单流 OggS+OpusHead）确保运行期 `rawAudioExtRequests === 0` 防 IDM 等下载工具弹窗拦截；面向策划/人类的 Excel 数据表统一保存为 `UTF-8 with BOM + CRLF` 格式保证双击零乱码。