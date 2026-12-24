# FTAgentSkills

> **FT 工作室**官方开源 Agent 技能集合（兼容 **Antigravity / Claude Code / OpenCode / Codex** 等支持标准 `SKILL.md` 规范的 AI Agent）。

[English README](./README.md)

## 收录技能列表

| 技能名称 | 功能简介 | 入口文件 |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | FT 联邦多 Agent 游戏工作室流程技能包（`v1.3.0.0`）+ 零依赖 Node 18+ 全栈建站套件：跨平台原生体检与 `<studio_root>/tools-bin/` 原生纹理 CLI 装配、单根目录 `dsh-remote`（含 `pendingRuns` 队列、`spawn-dsh-sessions.mjs` 与 `wait-and-wake.mjs`）、`<studio_root>/mcp/` 多引擎与 Houdini/Blender/FTEngine/AssetVault MCP 装配、最新 `FTEngine`（`foundation/*` L0 + WebGPU VirtualMesh/TSR/FrameGen + WebGL2 CDLOD/VDM）与 `FTCommonTools` 离线工具链分工、第 0 条架构铁律与 6 条防耦合规则、视觉第一关亲检、`.ftaud` 防 IDM 音频及记忆系统 v2.1（22/22 自测全绿）。 | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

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
