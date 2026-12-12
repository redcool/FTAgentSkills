# FTAgentSkills

> **FT 工作室**官方开源 Agent 技能集合（兼容 **Antigravity / Claude Code / OpenCode / Codex** 等支持标准 `SKILL.md` 规范的 AI Agent）。

[English README](./README.md)

## 收录技能列表

| 技能名称 | 功能简介 | 入口文件 |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | FT 联邦多 Agent 游戏工作室流程技能包（`v1.2.0.7`）+ 零依赖 Node 18+ 全栈建站套件：跨平台原生体检（含可选 `toktx`/`astcenc` 探测）、`<studio_root>/tools-bin/` 零污染原生纹理压缩 CLI 装配（`setup-native-cli-tools.mjs`）、单根目录 `dsh-remote`、`<studio_root>/mcp/` 多引擎 MCP 同级装配、6 席中台 `SimpleFileBrain/`、无侵入内嵌 `<Project>/SimpleFileBrain/`（支持 Unity/UE/Godot/Three.js，零嵌套 `.git`）及记忆系统 v2.1（`summarize-memory.mjs` + `_ACTIVE_MEMORY_VIEW.md`，13/13 自测全绿）。 | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

## 快速安装

```bash
git clone https://github.com/redcool/FTAgentSkills.git
cp -r FTAgentSkills/ft-multi-agent-game-studio ~/.agents/skills/
```

## 关联核心开源基座

- **dsh-remote**：https://github.com/redcool/dsh-remote-ngrok.git
- **SimpleMCPServer**：https://github.com/redcool/SimpleMCPServer.git
- **FTEngine**：https://github.com/redcool/FTEngine.git
- **FTCommonTools**：https://github.com/redcool/FTCommonTools.git
- **opengame**（可选，包体较大，默认不下载）：https://github.com/nexu-io/opengame.git
