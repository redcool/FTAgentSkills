#!/usr/bin/env node
/**
 * create-project-brain.mjs — 零依赖 FT 联邦工作室「项目内嵌记忆大脑」一键初始化脚本（Node 18+）。
 *
 * 严格对齐 SimpleFileBrain/ProjectManager/FT联邦多项目工作室架构规范v2.md（项目内嵌方案）：
 * 1. 在 <target>/<ProjectName>/SimpleFileBrain/ 生成标准化子项目大脑（5 席编组：执行PM/策划/艺术/研发/测试），
 *    作为游戏项目仓库的组成目录（零额外 GitHub 仓管理负担，私有化直接对项目仓操作即可，严防嵌套 .git 子模块！）；
 * 2. 内置「跨层单口网关」纪律：本项目仅由 PM_Ops_<Prj> 与中台 SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md 通信，严禁子项目 Agent 直接打扰中台 4 席；
 * 3. 严格幂等：已存在文件默认跳过不覆写，严禁任何物理删除。
 *
 * 用法：
 *   node create-project-brain.mjs --target <workspace-dir> --project FeiTuGameWorld
 *                                 [--label "废土中的正义"] [--port 5171] [--dry-run]
 */

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function formatLocalDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseArgs(argv) {
  const opts = {
    target: '',
    project: '',
    label: '',
    port: '',
    overwrite: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) opts.target = path.resolve(argv[++i]);
    else if (a === '--project' && argv[i + 1]) opts.project = argv[++i].trim();
    else if (a === '--label' && argv[i + 1]) opts.label = argv[++i].trim();
    else if (a === '--port' && argv[i + 1]) opts.port = argv[++i].trim();
    else if (a === '--overwrite') opts.overwrite = true;
    else if (a === '--dry-run') opts.dryRun = true;
  }
  if (!opts.target || !opts.project) {
    throw new Error(
      '用法：node create-project-brain.mjs --target <工作区> --project <项目名> [--label "<中文名>"] [--port 5171] [--dry-run]'
    );
  }
  if (!/^[A-Za-z0-9_-]+$/.test(opts.project)) {
    throw new Error(`--project 仅允许字母/数字/下划线/短横线，收到：${opts.project}`);
  }
  if (!opts.label) opts.label = opts.project;
  return opts;
}

async function ensureFile(filePath, content, { overwrite, dryRun }, summary) {
  const existed = existsSync(filePath);
  if (existed && !overwrite) {
    summary.skipped.push(filePath);
    return;
  }
  if (!dryRun) {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, 'utf8');
  }
  summary.created.push(filePath);
}

async function ensureDir(dirPath, { dryRun }) {
  if (!dryRun) {
    await mkdir(dirPath, { recursive: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const brainRel = `${opts.project}/SimpleFileBrain`;
  const brainDir = path.join(opts.target, opts.project, 'SimpleFileBrain');
  const today = formatLocalDate();

  const roles = [
    {
      id: `PM_Ops_${opts.project}`,
      short: '执行PM',
      label: `${opts.label}·执行PM`,
      inbox: `inbox-PM_Ops_${opts.project}.md`,
      sync: `Agent同步状态-执行PM.md`,
      duty: `统筹「${opts.label}」内部 5 席调度、逐项验收评分/SWOT、本项目仓库（含代码与 ${brainRel}/）单口 Git 提推，并作为本项目**唯一出口**对接中台执行 PM（../../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md）。`,
    },
    {
      id: `Designer_${opts.project}`,
      short: '策划',
      label: `${opts.label}·策划`,
      inbox: `inbox-Designer_${opts.project}.md`,
      sync: `Agent同步状态-策划.md`,
      duty: `专注「${opts.label}」玩法系统、关卡、数值表、叙事任务与 MiniMax H3 试玩切片设计（落盘于 ${brainRel}/GameDesign/）；零商业二进制入 Git。`,
    },
    {
      id: `Art_${opts.project}`,
      short: '艺术',
      label: `${opts.label}·艺术`,
      inbox: `inbox-Art_${opts.project}.md`,
      sync: `Agent同步状态-艺术.md`,
      duty: `统筹「${opts.label}」整体视觉风格、UI/HUD、Shader/VFX、立绘与本项目专属低模/Forma 试作（规范落盘于 ${brainRel}/ArtDirection/）；如需沉淀通用资产入 SharedAssets/，须经本项目执行 PM 转报中台执行 PM 交 AssetDev 入库。`,
    },
    {
      id: `Dev_${opts.project}`,
      short: '研发',
      label: `${opts.label}·研发`,
      inbox: `inbox-Dev_${opts.project}.md`,
      sync: `Agent同步状态-研发.md`,
      duty: `专注「${opts.label}」运行期研发、自测与引擎同步，严守 WebGL2 保底、--no-commercial 零 404 回退、Windows .bat CRLF 换行符与单口 Git 纪律。`,
    },
    {
      id: `QA_${opts.project}`,
      short: '测试',
      label: `${opts.label}·测试`,
      inbox: `inbox-QA_${opts.project}.md`,
      sync: `Agent同步状态-测试.md`,
      duty: `专注「${opts.label}」独立双视口 WebGL2 实机体验测试、回归用例与商业零泄漏发行门禁（报告落盘于 ${brainRel}/QA/reports/）；只测不改业务代码。`,
    },
  ];

  const summary = {
    ok: true,
    dryRun: opts.dryRun,
    project: opts.project,
    label: opts.label,
    brainRel,
    brainDir,
    roles: roles.map((r) => r.id),
    created: [],
    skipped: [],
    nestedGitForbidden: true,
  };

  const dirs = [
    brainDir,
    path.join(brainDir, 'Agent_Inbox'),
    path.join(brainDir, 'Human_AI_Sync_Info', 'meetings'),
    path.join(brainDir, 'GameDesign'),
    path.join(brainDir, 'ArtDirection'),
    path.join(brainDir, 'QA', 'reports'),
    path.join(brainDir, 'QA', 'release-checklists'),
    path.join(brainDir, 'MemoryArchive'),
    ...roles.map((r) => path.join(brainDir, 'Human_AI_Sync_Info', 'agents', r.id)),
  ];
  for (const d of dirs) {
    await ensureDir(d, opts);
  }

  await ensureFile(
    path.join(brainDir, '.gitignore'),
    `# 严禁商业资产、临时产物、运行态调度文件与软删除目录入仓
.trash/
tmp/
*.tmp
Agent_Inbox/auto-driver-state.json
Agent_Inbox/auto-driver-command.json
*.glb
*.fbx
*.unitypackage
*.mp4
*.wav
*.ogg
*.mp3
*.psd
*.blend
`,
    opts,
    summary
  );

  await ensureFile(
    path.join(brainDir, 'Readme.md'),
    `# ${brainRel} — 「${opts.label}」项目内嵌记忆大脑

> **架构依据**：[FT联邦多项目工作室架构规范v2.md](../../SimpleFileBrain/ProjectManager/FT联邦多项目工作室架构规范v2.md)（项目内嵌方案）  
> **建立日期**：${today}  
> **所属项目根目录**：\`../\`${opts.port ? `（默认一键启动端口：\`${opts.port}\`）` : ''}  
> **共享中台大脑**：\`../../SimpleFileBrain/\`（只读复用 1~7 号根规范、\`docsRules/\`、\`WorldLore/\` 与中台公共规范库）

## 核心协作纪律
1. **项目代码与大脑一体（零额外仓）**：本目录直接作为项目仓库组成部分随项目版本同仓提交，客户端打包（\`dist-web/\`）自动排除本目录；如需私有化，直接将本项目仓库设为 Private 即可；严禁在本目录内再建嵌套 \`.git\`！
2. **中台单口网关与结项向上回传（防撕裂防失联铁律）**：本项目 5 席内部工单/会议/工作列表一律留在 \`${brainRel}/\` 内自驱闭环；**项目 Agent 严禁直接联系中台 4 席（WorldWriter / FTEngineMaster / AssetDev / ToolsDev）**，所有跨项目共性需求统一交由本项目 **\`PM_Ops_${opts.project}\`** 向中台 **\`../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md\`** 提报分单；每轮里程碑结项（\`GOAL_SATISFIED\`）前，\`PM_Ops_${opts.project}\` **必须**向中台 \`inbox-PM_Ops.md\` 投递结项战报（版本号、commit、QA 结果及待转中台需求清单），并由调度器自动回调兜底。
3. **工单全生命周期与三件套继承**：严格遵循中台 \`4 通用工单.txt\`、\`ProjectManager/通用工单全生命周期流转规范.md\`（派单通知 → 开工/受阻标 \`BLOCKED\` → 完工自评转 \`REVIEWING\` → 发起人独立验收/打分 SWOT/合格 \`≥80\` 置 \`DONE\` 或不合格退回 \`DISPATCHED\`，连驳 \`≥2\` 次熔断升级）、\`6 通用agent会议.md\` 与 \`7 通用工作列表.md\`，每日 0 点由联邦归档脚本幂等归档至 \`MemoryArchive/YYYY/MM/W1~W5/\`。
`,
    opts,
    summary
  );

  const roleRows = roles
    .map((r) => `| \`${r.id}\` | ${r.label} | Antigravity | \`${r.inbox}\` | \`${r.sync}\` |`)
    .join('\n');

  await ensureFile(
    path.join(brainDir, 'Agent_Inbox', 'README.md'),
    `# 项目工单总线协议 — 「${opts.label}」（\`${opts.project}\`）

> 继承中台 \`../../../SimpleFileBrain/Agent_Inbox/README.md\`（独立工单 v2.1 / 7 行引用 / 5Why+SWOT / \`7 通用工作列表.md\`）。

## 本项目 5 席标准编组

| 角色 ID | 名称 | 平台 | 收件箱 | 同步档案 |
| --- | --- | --- | --- | --- |
${roleRows}

## 跨层路由规则
- **项目内部**：工单单文件存 \`${brainRel}/Human_AI_Sync_Info/agents/<RoleId>/\`，收件箱仅写 7 行引用；严格执行「派单 → 完工自评（\`REVIEWING\`）→ 发起人验收评分/SWOT（\`≥80\` 置 \`DONE\`，不达标退回 \`DISPATCHED\`，连驳 \`≥2\` 次升级熔断）」；由 \`PM_Ops_${opts.project}\` 统筹验收、调度 \`QA_${opts.project}\` 与本项目单口 Git 提推。
- **求助中台与结项回传**：任何需要引擎/资产/世界观/工具支持的诉求，先报 \`PM_Ops_${opts.project}\`，由其汇总投递至 \`../../../SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md\`；每轮里程碑 \`GOAL_SATISFIED\` 结项前，\`PM_Ops_${opts.project}\` 必须向中台 \`inbox-PM_Ops.md\` 投递结项战报与中台需求清单。
`,
    opts,
    summary
  );

  const boardRows = roles
    .map((r) => `| \`${r.id}\` | ${r.label} | 休眠待命 | 待首单激活 | \`${r.inbox}\` |`)
    .join('\n');

  await ensureFile(
    path.join(brainDir, 'Agent_Inbox', 'board.md'),
    `# 项目看板 — 「${opts.label}」（\`${opts.project}\`）

> 维护者：\`PM_Ops_${opts.project}\` · 建立日期：${today} · 所属项目仓：\`../../\`

## 1. 5 席小队状态表

| 角色 ID | 名称 | 当前状态 | 当前主线任务 | 收件箱 |
| --- | --- | --- | --- | --- |
${boardRows}

## 2. 本项目工单追踪表

| 工单号 | 状态 | 发起 → 接收 | 优先级 | 摘要 |
| --- | --- | --- | --- | --- |
| （待首单建档） | - | - | - | - |
`,
    opts,
    summary
  );

  for (const r of roles) {
    await ensureFile(
      path.join(brainDir, 'Agent_Inbox', r.inbox),
      `# 收件箱 — ${r.label}（\`${r.id}\`）

> 归属项目：\`${opts.project}\`（内嵌大脑 \`${brainRel}/\`）  
> 协议说明：见 \`./README.md\` 与中台 \`../../../SimpleFileBrain/4 通用工单.txt\`（严禁抄正文，仅写 7 行引用）。  
> 跨层红线：严禁直接给中台 4 席发工单；需要引擎/资产/世界观/工具支持请统一报 \`PM_Ops_${opts.project}\` 转中台 \`PM_Ops\` 分单。

（已建档待命，按需激活随时开工）
`,
      opts,
      summary
    );

    await ensureFile(
      path.join(brainDir, 'Human_AI_Sync_Info', r.sync),
      `# Agent 同步记录 — ${r.label}（\`${r.id}\`）

> 遵循 \`../../../SimpleFileBrain/docsRules/Agent工作纪律.md\`（含第 17 条 .bat CRLF、第 18 条 FT 联邦中台网关与第 19 条编辑前重读）与 \`Agent代码工程纪律.md\`。  
> 所属项目大脑：\`${brainRel}/\` · 项目看板：\`../Agent_Inbox/board.md\`

## 1. 岗位职责
- ${r.duty}

## 2. 里程碑与工作日志
- **${today}**：完成 FT 联邦项目内嵌大脑建档，待命随时激活开工。
`,
      opts,
      summary
    );
  }

  await ensureFile(
    path.join(brainDir, 'GameDesign', 'Readme.md'),
    `# 「${opts.label}」项目策划目录\n\n> 归属 \`Designer_${opts.project}\` 独占维护。新增本项目策划案与 H3 切片规范统一落盘本目录，中台通用圣经见 \`../../../SimpleFileBrain/GameDesign/\`。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'ArtDirection', 'Readme.md'),
    `# 「${opts.label}」项目艺术与视觉目录\n\n> 归属 \`Art_${opts.project}\` 维护（视觉风格、UI/HUD、Shader/VFX、角色与场景造型规范）。严禁二进制媒体进 Git（大文件放本地 \`../../../SharedAssets/\`）。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'QA', 'Readme.md'),
    `# 「${opts.label}」项目测试与发行门禁目录\n\n> 归属 \`QA_${opts.project}\` 维护，遵循中台 \`../../../SimpleFileBrain/QA/全工作室通用刁钻测试与发行检查表.md\`。\n`,
    opts,
    summary
  );
  await ensureFile(
    path.join(brainDir, 'Human_AI_Sync_Info', 'meetings', 'INDEX.md'),
    `# 「${opts.label}」项目圆桌会议热索引\n\n| 日期 | 会议主题 | 发起人 | 状态 |\n| --- | --- | --- | --- |\n`,
    opts,
    summary
  );

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main().catch((err) => {
  process.stderr.write(`初始化项目大脑失败：${err.message}\n`);
  process.exitCode = 1;
});
