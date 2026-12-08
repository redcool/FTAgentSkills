# FT Multi-Agent Game Studio (`ft-multi-agent-game-studio` `v1.1.0.1`)

> A lean, production-tested Agent Skill & zero-dependency full-stack bootstrap toolkit for launching an **FT Federated Multi-Agent Game Studio** inside **one single root directory `<studio_root>`**: native OS preflight & batch install (`preflight-env.ps1` / `.sh`), `dsh` & `agy` CLI login guidance, single-root `dsh-remote` AG Web console wiring (`setup-dsh-and-remote.mjs`), 6-seat core `SimpleFileBrain/`, and embedded `<Project>/SimpleFileBrain/` project brains (zero nested `.git`).

[中文文档](./README_cn.md) · [Skill Runbook](./SKILL.md)

---

## 🔗 Referenced Open-Source Repositories

| Directory / Tool | GitHub Repository | Description | Default Behavior |
| --- | --- | --- | --- |
| `dsh-remote` | https://github.com/redcool/dsh-remote-ngrok.git | Single-root AG Web Console (`/ag`), Hub (`/hub`), Inbox Bus & Multi-Project Auto-Driver | Assembled into `<studio_root>/dsh-remote/` by `setup-dsh-and-remote.mjs` |
| `FTEngine` | https://github.com/redcool/FTEngine.git | L3 modular Three.js (WebGL2 / WebGPU) engine components | Cloned by default |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | L1 / L2 pure logic modules, asset pipelines, `SimpleFileBrain/` bundle exclusion & 5-repo gate | Cloned by default |
| `FTAgentSkills` | https://github.com/redcool/FTAgentSkills.git | Studio workflow & specialized Agent Skills repository | Optional clone / `~/.agents/skills/` |
| `Forma` | https://github.com/wrong-nebula/forma.git | Rust headless hard-surface 3D CLI/MCP (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Opt-in shallow clone (`--with-forma`) |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame template & playtest platform (large repo) | **Skipped by default**; pass `--with-opengame` after human confirmation |
| `dsh` | https://github.com/deepseek-ai/deepseek-harness | DeepSeek Harness Agent runtime | Detected in Step 1; human installs & signs in |

---

## 🗂️ Single-Root Studio Layout (`<studio_root>`)

```text
<studio_root>/
├── SimpleFileBrain/                  # Core brain (6 seats: PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev)
│   ├── Readme.txt / 人机共享.txt / 工作室工程目录架构.txt / 常用资源.md
│   ├── 6 通用agent会议.md / 7 通用工作列表.md
│   ├── docsRules/                    # Agent工作纪律.md + Agent代码工程纪律.md
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-*.md (PM_Ops = single cross-layer gateway)
│   ├── Human_AI_Sync_Info/           # Tier-1 working memory
│   ├── MemoryArchive/                # Tier-2 daily snapshots + Tier-3 weekly digests
│   └── ProjectManager / EngineDev / AssetDev / WorldLore
├── dsh-remote/                       # Single-root remote gateway & AG Web console (config.json losslessly merged)
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # Local-only shared asset pool (NEVER a Git repo)
├── Forma/                            # (Optional --with-forma) GPL-3.0 offline-only 3D generator
├── opengame/                         # (Optional --with-opengame) Large repo, skipped by default
└── <GameA>/                          # Independent L4 game repository
    └── SimpleFileBrain/              # Embedded 5-seat brain (PM_Ops / Designer / Art / Dev / QA; ZERO nested .git)
```

---

## 📦 Bundled Scripts (Zero npm Dependencies)

- `scripts/preflight-env.ps1`: **Step 0 Windows native preflight & batch install** (PS 5.1 & 7+, `Git` / `Node >=20` / `Python >=3.10` / `FFmpeg` / Windows-default `TortoiseGit` with `-SkipTortoiseGit`, registry `Machine + User PATH` reload, `-DryRun`, `-Json`).
- `scripts/preflight-env.sh`: **Step 0 macOS/Linux native preflight & batch install** (pure `LF`, auto-skips `TortoiseGit` as Windows-only GUI, supports `brew` / `apt-get` / `dnf`, `--dry-run`, `--json`).
- `scripts/setup-dsh-and-remote.mjs`: **Step 1 + Step 2 setup** — detects `dsh` & `agy` CLI login readiness (`humanActionRequired` pause list), clones `<studio_root>/dsh-remote/`, runs `npm install` only if needed, losslessly merges `config.json`, and prints AG Web URLs.
- `scripts/bootstrap-studio.mjs`: **Step 2 bootstrap** — builds FT Federated 6-seat core `SimpleFileBrain/`, clones `FTEngine` & `FTCommonTools` (optional `--with-forma` / `--with-opengame`), creates local `SharedAssets/`, and generates embedded `<Game>/SimpleFileBrain/` for every game in `--games`.
- `scripts/create-project-brain.mjs`, `scripts/spawn-studio-sessions.mjs`, `scripts/notify-agent.mjs`, `scripts/archive-daily-memory.mjs`, `scripts/create-meeting.mjs`, `scripts/create-worklist.mjs`.
- `scripts/studio-scripts.test.mjs`: Zero-dependency `node:test` verification suite.

---

## 🚀 Quick Start (4 Steps)

```powershell
# Step 0 (Windows): Read-only check, then batch-install missing tools after confirmation
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -CheckOnly -Json
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -Install
```

```bash
# Step 0 (macOS / Linux):
bash ./scripts/preflight-env.sh --check-only --json
bash ./scripts/preflight-env.sh --install

# Step 1: Check dsh & agy CLI login readiness (pause if needsHumanPause=true)
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --dry-run --json

# Step 2: Single-root dsh-remote + FT Federated studio & embedded project brains
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --port 3200
node ./scripts/bootstrap-studio.mjs --target ./my_studio --studio MyStudio --games GameA,GameB --init-git

# Step 3: Batch-spawn role sessions & open http://127.0.0.1:3200/ag
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio --project GameA
```

### Verify Bundled Scripts

```bash
node --test ./scripts/studio-scripts.test.mjs
```

## License

[MIT](./LICENSE)
