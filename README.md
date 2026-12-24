# FTAgentSkills

> Official Agent Skills collection from **FT Studio** (compatible with **Antigravity**, **Claude Code**, **OpenCode**, **Codex**, and any agent supporting standard `SKILL.md` discovery).

[中文说明](./README_cn.md)

## Available Skills

| Skill | Description | Entrypoint |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | Lean FT Federated multi-agent game studio blueprint (`v1.3.0.0`) & zero-dependency Node 18+ bootstrap CLI: native OS preflight (incl. optional `toktx`/`astcenc` probe), zero-pollution `<studio_root>/tools-bin/` installer, single-root `dsh-remote` (with `pendingRuns` queue + DSH session spawner + `wait-and-wake`), sibling `<studio_root>/mcp/` (`SimpleMCPServer` + multi-engine Bridges + Houdini/Blender/FTEngine/AssetVault MCP), updated `FTEngine` (`foundation/*` L0 + WebGPU VirtualMesh/TSR/FrameGen + WebGL2 CDLOD/VDM) vs `FTCommonTools` offline toolchain split, Principle 0 & 6 Anti-Coupling Rules, Visual First-Gate, `.ftaud` anti-IDM audio & Memory v2.1 (22/22 self-tests). | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

## Quick Install

```bash
git clone https://github.com/redcool/FTAgentSkills.git
cp -r FTAgentSkills/ft-multi-agent-game-studio ~/.agents/skills/
```

## Referenced Core Repositories

- **dsh-remote**: https://github.com/redcool/dsh-remote-ngrok.git
- **SimpleMCPServer**: https://github.com/redcool/SimpleMCPServer.git
- **FTEngine**: https://github.com/redcool/FTEngine.git
- **FTCommonTools**: https://github.com/redcool/FTCommonTools.git
- **opengame** (optional, large): https://github.com/nexu-io/opengame.git
