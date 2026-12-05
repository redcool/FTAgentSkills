# FTAgentSkills

> Official Agent Skills collection from **FT Studio** (compatible with **Antigravity**, **Claude Code**, **OpenCode**, **Codex**, and any agent supporting standard `SKILL.md` discovery).

[中文说明](./README_cn.md)

## Available Skills

| Skill | Description | Entrypoint |
| --- | --- | --- |
| [`ft-multi-agent-game-studio`](./ft-multi-agent-game-studio/) | Lean multi-agent game studio blueprint & zero-dependency Node 18+ bootstrap CLI: sets up `SimpleFileBrain` (bundled `docsRules/` + `Readme.txt` + `Agent_Inbox/`), `FTEngine`, `FTCommonTools`, local `SharedAssets/`, optional `WorldWriter`, and opt-in `opengame`. | [`ft-multi-agent-game-studio/SKILL.md`](./ft-multi-agent-game-studio/SKILL.md) |

## Quick Install

```bash
git clone https://github.com/redcool/FTAgentSkills.git
cp -r FTAgentSkills/ft-multi-agent-game-studio ~/.agents/skills/
```

## Referenced Core Repositories

- **FTEngine**: https://github.com/redcool/FTEngine.git
- **FTCommonTools**: https://github.com/redcool/FTCommonTools.git
- **opengame** (optional, large): https://github.com/nexu-io/opengame.git
