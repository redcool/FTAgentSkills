#!/usr/bin/env node
/**
 * spawn-studio-sessions.mjs — 零依赖 FT 多 Agent 工作室全员会话一键拉起工具（Node 18+）。
 *
 * 能力说明：
 * 1. 自动解析 <target>/SimpleFileBrain/Agent_Inbox/README.md 中的全员角色表（支持任意 6~12+ 角色工作室）。
 * 2. 在 Antigravity 环境（检测到 ANTIGRAVITY_LS_ADDRESS 与 ANTIGRAVITY_CSRF_TOKEN）下：
 *    - 先调用 ListConversations 去重（按标签 ft-role:<RoleId> 或标题关键字匹配），避免重复建会话；
 *    - 调用 CreateConversation 批量在当前项目下创建顶层交互会话、命好名、打好标签；
 *    - 默认采用安全静默建壳模式（不消耗额度），传 --start RoleA,RoleB 或 --start-all 可立即发送上岗口令开工。
 * 3. 在非 Antigravity 环境（Claude Code / Codex / OpenCode / DSH）下：
 *    - 自动降级输出各角色开箱即用的上岗口令清单（JSON + 文本），供手动粘贴或外部启动器消费。
 *
 * 用法：
 *   node spawn-studio-sessions.mjs --target <studio-dir> [--project <ProjectName>] [--roles QA,AssetDev]
 *                                  [--start QA | --start-all] [--model pro]
 *                                  [--include-self] [--dry-run]
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

function parseArguments(argv) {
  const parsed = {
    targetDirectory: '',
    projectName: '',
    rolesFilter: null,
    startRoles: new Set(),
    startAll: false,
    model: 'pro',
    includeSelf: false,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--target' && argv[index + 1]) {
      parsed.targetDirectory = path.resolve(argv[index + 1]);
      index += 1;
    } else if (token === '--project' && argv[index + 1]) {
      parsed.projectName = argv[index + 1].trim();
      index += 1;
    } else if (token === '--roles' && argv[index + 1]) {
      parsed.rolesFilter = argv[index + 1]
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
      index += 1;
    } else if (token === '--start' && argv[index + 1]) {
      for (const roleId of argv[index + 1].split(',').map((entry) => entry.trim()).filter(Boolean)) {
        parsed.startRoles.add(roleId);
      }
      index += 1;
    } else if (token === '--start-all') {
      parsed.startAll = true;
    } else if (token === '--model' && argv[index + 1]) {
      parsed.model = argv[index + 1].trim();
      index += 1;
    } else if (token === '--include-self') {
      parsed.includeSelf = true;
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    }
  }

  if (!parsed.targetDirectory) {
    throw new Error('缺少必填参数：--target <工作室根目录>');
  }
  return parsed;
}

/**
 * 从 SimpleFileBrain/Agent_Inbox/README.md 或 <ProjectName>/SimpleFileBrain/Agent_Inbox/README.md 的角色映射表解析全员清单。
 */
async function loadRolesFromInboxReadme(targetDirectory, projectName = '') {
  const candidates = projectName
    ? [
        path.join(targetDirectory, projectName, 'SimpleFileBrain', 'Agent_Inbox', 'README.md'),
        path.join(targetDirectory, `SimpleFileBrain_${projectName}`, 'Agent_Inbox', 'README.md'),
      ]
    : [path.join(targetDirectory, 'SimpleFileBrain', 'Agent_Inbox', 'README.md')];
  const readmePath = candidates.find((p) => existsSync(p)) || candidates[0];
  if (!existsSync(readmePath)) {
    throw new Error(`未找到角色总线协议文件：${readmePath}`);
  }

  const markdown = await readFile(readmePath, 'utf8');
  const roles = [];
  const lines = markdown.split(/\r?\n/);

  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 4) continue;
    if (cells[0].startsWith('---') || /Role ID|角色 ID/i.test(cells[0])) continue;

    const roleId = cells[0].replace(/`/g, '').trim();
    if (!roleId) continue;

    // 兼容 4 列格式（ID | Name | Inbox | Sync）与 5 列格式（ID | Name | Platform | Inbox | Sync）
    const label = cells[1].trim();
    const platform = cells.length >= 5 ? cells[2].trim() : 'Antigravity';
    const inboxFile = (cells.length >= 5 ? cells[3] : cells[2]).replace(/`/g, '').trim();
    const syncFile = (cells.length >= 5 ? cells[4] : cells[3]).replace(/`/g, '').trim();

    roles.push({ id: roleId, label, platform, inboxFile, syncFile });
  }

  if (roles.length === 0) {
    throw new Error(`未能从 ${readmePath} 解析出任何角色行`);
  }
  return roles;
}

function buildRoleOnboardingPrompt(role, projectName = '') {
  if (projectName) {
    const brainRel = `${projectName}/SimpleFileBrain`;
    return `你好！你是子项目「${projectName}」专职「${role.label}」（角色 ID：${role.id}）。请先阅读中台 SimpleFileBrain/docsRules/（Agent工作纪律.md 含第17条 .bat CRLF 与第18条中台PM单口网关）及本项目内嵌大脑 ${brainRel}/Readme.md、${brainRel}/Agent_Inbox/board.md 与 ${brainRel}/Human_AI_Sync_Info/${role.syncFile}，然后检查并执行 ${brainRel}/Agent_Inbox/${role.inboxFile} 中的 [DISPATCHED] 工单。严禁直接给中台 4 席发工单——任何需要引擎/资产/世界观/工具支持的跨层需求，统一提报本项目 PM_Ops_${projectName} 转中台 SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md 排优分单。`;
  }
  const baseHeader = `你好！你是本工作室专职「${role.label}」（角色 ID：${role.id}）。`;
  const commonRead = `请先按顺序阅读 SimpleFileBrain/Readme.txt、SimpleFileBrain/docsRules/（Agent工作纪律.md 与 Agent代码工程纪律.md）、SimpleFileBrain/Agent_Inbox/board.md 与 SimpleFileBrain/Human_AI_Sync_Info/${role.syncFile} 中的必读清单，然后检查并执行 SimpleFileBrain/Agent_Inbox/${role.inboxFile} 中的 [DISPATCHED] 工单。`;

  const roleExtras = {
    PM: '你负责轻量常驻总控：决策沟通、发起跨部门工作流、调度 QA 验收与全工作区 Git 提交/版本纪律治理，不直接改业务功能代码。',
    FTEngineMaster: '你专注运行期引擎内核（FTCommonTools L1/L2 与 FTEngine L3），守住 WebGL2 保底与 WebGPU 增强双轨契约，确保单测全绿与浏览器 0 报错。',
    AssetDev: '你是 SharedAssets/ 唯一写入者与离线资产管线（Blender / 减面 / Forma 离线建模）负责人；严禁任何商业资产提交公开 Git 仓，严禁将 GPL-3.0 的 Forma 嵌入任何运行期代码。',
    ArtDirector: '你是 SimpleFileBrain/ArtDirection/ 唯一写入者（美术与 TA 高手），负责全工作室 2D/UI 视觉规范、3D 角色/场景/机甲美学把关、光影氛围、VFX 粒子与轻量风格化 Shader/材质配方；严禁二进制媒体进 Git（放 SharedAssets/art-concepts/），不越权改引擎底层管线或游戏代码。',
    ToolsDev: '你负责工程基建（远程网关、跨端打包壳、ComfyUI 桥接与配合 QA 的自动化测试工具），与 AssetDev 职责正交分立。',
    WorldWriter: '你是 SimpleFileBrain/WorldLore/ 唯一写入者，维护统一时间线与正典设定，创作中文小说章节时优先调用 chinese-novelist 技能。',
    GameDesigner: '你是 SimpleFileBrain/GameDesign/ 唯一写入者，主导「ComfyUI 关键帧 + MiniMax H3 试玩切片视频 + 1 页纸规格表」工作流（调用 h3-prompt-writing 技能）；高清图与 .mp4 一律放 SharedAssets/design-slices/ 严禁入 Git。',
    QA: '你是 SimpleFileBrain/QA/ 唯一写入者，负责独立第三方实机验收、刁钻玩法破坏性测试与发行合规把关；严禁直接修改游戏与引擎业务代码，发现问题沉淀复现报告后经总线报 PM 派回修复，工具需求对接 inbox-ToolsDev.md。',
  };

  const extra =
    roleExtras[role.id] ||
    `你是游戏项目「${role.label}」全栈主程，只读复用 FTCommonTools / FTEngine / SharedAssets（缺本地商业资产时保持程序化回退），缺能力或资产统一经 SimpleFileBrain/Agent_Inbox/ 提单。`;

  const closing = `完成工单后请立即更新 SimpleFileBrain/Human_AI_Sync_Info/${role.syncFile}、回写 ${role.inboxFile} 为 [DONE] 并向 inbox-PM.md 汇报验收。`;
  return `${baseHeader}${extra}${commonRead}${closing}`;
}

async function callConversationService(lsAddress, csrfToken, method, bodyObject) {
  const response = await fetch(
    `http://${lsAddress}/product.v1.ConversationService/${method}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': csrfToken,
      },
      body: JSON.stringify(bodyObject),
    }
  );
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`ConversationService/${method} HTTP ${response.status}: ${errorText}`);
  }
  return response.json();
}

function findExistingConversationForRole(conversations, role, roleTag) {
  for (const conversation of conversations) {
    const metaTags = conversation?.metadata?.tags || [];
    const userTags = conversation?.annotations?.tags || [];
    if (metaTags.includes(roleTag) || userTags.includes(roleTag)) {
      return conversation;
    }
    const title = conversation?.annotations?.title || '';
    if (title && (title.includes(`_${role.id}_`) || title.includes(`_${role.label}_`))) {
      return conversation;
    }
  }
  return null;
}

async function runSpawner() {
  const config = parseArguments(process.argv.slice(2));
  const allRoles = await loadRolesFromInboxReadme(config.targetDirectory, config.projectName);

  // 过滤非 Antigravity 平台（如 DSH）并按 --roles 筛选
  const selectedRoles = allRoles.filter((role) => {
    if (config.rolesFilter) {
      return config.rolesFilter.includes(role.id);
    }
    if (!config.includeSelf && role.id === 'PM') {
      return false;
    }
    return !/dsh/i.test(role.platform);
  });

  const nonAgRoles = allRoles.filter((role) => /dsh/i.test(role.platform));
  const lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS || '';
  const csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
  const projectId = process.env.ANTIGRAVITY_PROJECT_ID || '';
  const isAntigravityRuntime = Boolean(lsAddress && csrfToken);

  if (!isAntigravityRuntime) {
    // 非 Antigravity 平台优雅降级：输出可直接粘贴的上岗口令清单
    const manualPlan = selectedRoles.map((role) => ({
      roleId: role.id,
      title: `_${role.id}_ ${role.label}`,
      platform: role.platform,
      prompt: buildRoleOnboardingPrompt(role, config.projectName),
    }));
    process.stdout.write(
      `${JSON.stringify(
        {
          mode: 'manual-fallback',
          reason: '未检测到 ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN，已降级输出上岗口令清单',
          roles: manualPlan,
          externalPlatformRoles: nonAgRoles.map((role) => ({
            roleId: role.id,
            platform: role.platform,
            prompt: buildRoleOnboardingPrompt(role, config.projectName),
          })),
        },
        null,
        2
      )}\n`
    );
    return;
  }

  // 查询现有会话以实现幂等去重
  const listBody = { pageSize: 100, includeArchived: false };
  if (projectId) {
    listBody.projectId = projectId;
  }
  const existingResult = await callConversationService(
    lsAddress,
    csrfToken,
    'ListConversations',
    listBody
  );
  const existingConversations = existingResult.conversations || [];

  const results = [];
  for (const role of selectedRoles) {
    const roleTag = `ft-role:${role.id}`;
    const title = `_${role.id}_ ${role.label}`;
    const shouldStart = config.startAll || config.startRoles.has(role.id);
    const existing = findExistingConversationForRole(existingConversations, role, roleTag);

    if (existing) {
      results.push({
        roleId: role.id,
        title,
        status: 'skipped-already-exists',
        conversationId: existing.id,
      });
      continue;
    }

    const createPayload = {
      title,
      model: config.model,
      tags: config.projectName
        ? ['ft-studio', `ft-project:${config.projectName}`, roleTag]
        : ['ft-studio', roleTag],
    };
    if (projectId) {
      createPayload.projectId = projectId;
    }
    if (shouldStart) {
      createPayload.prompt = [{ text: buildRoleOnboardingPrompt(role, config.projectName) }];
    }

    if (config.dryRun) {
      results.push({
        roleId: role.id,
        title,
        status: shouldStart ? 'planned-create-and-start' : 'planned-create-idle',
        model: config.model,
      });
      continue;
    }

    const created = await callConversationService(
      lsAddress,
      csrfToken,
      'CreateConversation',
      createPayload
    );
    results.push({
      roleId: role.id,
      title,
      status: shouldStart ? 'created-and-started' : 'created-idle',
      conversationId: created?.conversation?.id || '',
      runState: created?.conversation?.state?.runState || '',
    });
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        mode: 'antigravity-conversation-service',
        projectId: projectId || '(default)',
        dryRun: config.dryRun,
        processedCount: results.length,
        results,
        skippedExternalPlatforms: nonAgRoles.map((role) => ({
          roleId: role.id,
          platform: role.platform,
          note: '请使用同目录 spawn-dsh-sessions.mjs（DSH Web 原生 RPC 批量建壳）或对应平台启动器拉起',
        })),
      },
      null,
      2
    )}\n`
  );
}

runSpawner().catch((error) => {
  process.stderr.write(`批量拉起工作室会话失败：${error.message}\n`);
  process.exitCode = 1;
});
