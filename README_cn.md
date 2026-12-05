# FTAgentSkills

> **FT 工作室**官方开源 Agent 技能集合（兼容 **Antigravity / Claude Code / OpenCode / Codex** 等支持标准 `SKILL.md` 规范的 AI Agent）。

[English README](./README.md)

## 收录技能列表

| 技能名称 | 功能简介 | 入口文件 |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | 小而精多 Agent 游戏工作室流程技能包 + 零依赖 Node 18+ 一键建站脚本：自动生成 `SimpleFileBrain`（内置全套 `docsRules/` 纪律 + `Readme.txt` 人机共生规范 + `Agent_Inbox/` 工单总线）、拉取 `FTEngine` 与 `FTCommonTools`、建立本地 `SharedAssets/`，支持可选 `WorldWriter` 世界观/小说主笔与按需确认拉取大体积 `opengame`。 | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

## 快速安装

```bash
git clone https://github.com/redcool/FTAgentSkills.git
cp -r FTAgentSkills/ft-multi-agent-game-studio ~/.agents/skills/
```

## 关联核心开源基座

- **FTEngine**：https://github.com/redcool/FTEngine.git
- **FTCommonTools**：https://github.com/redcool/FTCommonTools.git
- **opengame**（可选，包体较大，默认不下载）：https://github.com/nexu-io/opengame.git
