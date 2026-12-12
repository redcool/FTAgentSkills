# FTAgentSkills

> Official Agent Skills collection from **FT Studio** (compatible with **Antigravity**, **Claude Code**, **OpenCode**, **Codex**, and any agent supporting standard `SKILL.md` discovery).

[中文说明](./README_cn.md)

## Available Skills

| Skill | Description | Entrypoint |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | Lean FT Federated multi-agent game studio blueprint (`v1.2.0.7`) & zero-dependency Node 18+ bootstrap CLI: native OS preflight (incl. optional `toktx`/`astcenc` probe), zero-pollution `<studio_root>/tools-bin/` native CLI installer (`setup-native-cli-tools.mjs`), single-root `dsh-remote`, sibling `<studio_root>/mcp/` (`SimpleMCPServer` + multi-engine Bridges), 6-seat core `SimpleFileBrain/`, embedded `<Project>/SimpleFileBrain/` (Unity/UE/Godot/Three.js, zero nested `.git`), and Memory System v2.1 (`summarize-memory.mjs` + `_ACTIVE_MEMORY_VIEW.md`, 13/13 self-tests). | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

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
