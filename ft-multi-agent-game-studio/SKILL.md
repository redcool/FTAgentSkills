---
name: ft-multi-agent-game-studio
description: >-
  Bootstrap and operate an FT Federated multi-agent game studio in a single
  unified root directory (<studio_root>): cross-platform native environment preflight &
  batch install (Git, Node >=20, Python >=3.10, FFmpeg, Windows TortoiseGit), dsh & agy CLI
  login check with explicit human pause, single-root dsh-remote AG Web console assembly,
  FT Federated 6-seat core SimpleFileBrain, embedded <Project>/SimpleFileBrain/ (5-seat pod, zero
  nested .git), FTEngine, FTCommonTools, local SharedAssets, and optional Forma/opengame.
  Use when the user asks to create a new multi-agent game studio, recreate the FT studio
  workflow, or standardize human-AI collaboration across multiple game repos.
---

# FT Multi-Agent Game Studio Blueprint (`v1.1.0.1`)

Use this skill to spin up a complete, production-tested **FT Federated Multi-Agent Game Studio** inside **one single root directory `<studio_root>`** — from bare OS preflight to a live AG Web Console (`http://127.0.0.1:3200/ag`).

## Official GitHub Repository References

| Directory / Tool | GitHub Repository URL | Role | Default Behavior |
| --- | --- | --- | --- |
| `dsh-remote` | `https://github.com/redcool/dsh-remote-ngrok.git` | Single-root AG Web Console (`/ag`), Hub (`/hub`), Inbox Bus & Bounded Auto-Driver | Assembled into `<studio_root>/dsh-remote/` by `setup-dsh-and-remote.mjs` |
| `FTEngine` | `https://github.com/redcool/FTEngine.git` | L3 modular Three.js (WebGL2 / WebGPU) engine components | Cloned by default (`--skip-clone` offline) |
| `FTCommonTools` | `https://github.com/redcool/FTCommonTools.git` | L1 / L2 pure logic modules, offline asset pipelines, bundle exclusion & 5-repo gate | Cloned by default (`--skip-clone` offline) |
| `FTAgentSkills` | `https://github.com/redcool/FTAgentSkills.git` | Studio workflow & specialized Agent Skills collection | Optional clone or global `~/.agents/skills/` |
| `Forma` | `https://github.com/wrong-nebula/forma.git` | Rust headless hard-surface 3D CLI/MCP (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Opt-in shallow clone via `--with-forma` |
| `opengame` | `https://github.com/nexu-io/opengame.git` | OpenGame templates & playtest runtime (large repo) | **NOT downloaded by default.** Ask human to confirm (`--with-opengame`) |
| `dsh` | `https://github.com/deepseek-ai/deepseek-harness` | DeepSeek Harness Agent runtime | Detected in Step 1; human installs & signs in |

---

## Single-Root FT Federated Directory Layout (`<studio_root>`)

```text
<studio_root>/
├── SimpleFileBrain/                  # Core shared brain (6 seats: PM / PM_Ops / WorldWriter / FTEngineMaster / AssetDev / ToolsDev)
│   ├── Readme.txt                    # Bundled human-AI symbiosis manual
│   ├── 人机共享.txt                   # Human anchor: workspace & repo paths
│   ├── 工作室工程目录架构.txt          # Human anchor: single-root & embedded brain outline
│   ├── 常用资源.md                    # Canonical repo URLs & resource index
│   ├── 6 通用agent会议.md             # Roundtable meeting protocol template
│   ├── 7 通用工作列表.md              # Serial self-driving worklist protocol template
│   ├── docsRules/                    # Agent工作纪律.md + Agent代码工程纪律.md
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-<CoreRoleId>.md (PM_Ops = single cross-layer gateway)
│   ├── Human_AI_Sync_Info/           # Tier-1 hot working memory (<=150 lines)
│   ├── MemoryArchive/                # Tier-2 daily snapshots & Tier-3 weekly digests
│   └── ProjectManager / EngineDev / AssetDev / WorldLore
├── dsh-remote/                       # Single-root remote gateway & AG Web console (config.json auto-merged)
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # Local-only shared asset pool (NEVER a Git repo)
├── Forma/                            # (Optional --with-forma) GPL-3.0 offline-only 3D generator
├── opengame/                         # (Optional --with-opengame) Large repo, skipped by default
└── <GameA>/                          # Independent L4 game repository
    └── SimpleFileBrain/              # Embedded 5-seat project brain (PM_Ops / Designer / Art / Dev / QA; ZERO nested .git!)
```

---

## Four-Step End-to-End Reconstruction Workflow

### Step 0: Pick `<studio_root>` & Native Environment Preflight + Confirmed Batch Install
Ask the human to choose **one single root directory `<studio_root>`** (and studio name / optional initial `--games`). Then run the OS-native preflight script **before** requiring Node.js:

- **Windows (PowerShell 5.1 & 7+)** — checks `Git`, `Node.js >= 20 LTS`, `Python >= 3.10`, `FFmpeg`, and Windows-default `TortoiseGit` (`-SkipTortoiseGit` to opt out):
  ```powershell
  # 1) Read-only audit first (JSON output for agent parsing)
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -CheckOnly -Json

  # 2) Show missing list to the human for ONE confirmation, then batch-install via winget
  #    (automatically reloads Machine + User PATH from registry & re-verifies versions without restarting shell)
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -Install
  ```
- **macOS / Linux (`bash`, pure LF)** — checks `Git`, `Node.js >= 20`, `Python >= 3.10`, `FFmpeg` (automatically marks `TortoiseGit` as `skipped (Windows-only GUI; use your preferred Git CLI/GUI)`):
  ```bash
  bash ./scripts/preflight-env.sh --check-only --json
  # After human confirms once:
  bash ./scripts/preflight-env.sh --install
  ```
*(Both scripts support `-DryRun` / `--dry-run` for zero-side-effect rehearsal.)*

### Step 1: Check `dsh` & `ag`/`agy` CLI Login — Explicitly Pause for Human Authorization
Run the runtime probe (can dry-run safely first):

```bash
node ./scripts/setup-dsh-and-remote.mjs --target <studio_root> --dry-run --json
```

- Inspect `runtime.needsHumanPause` and `runtime.humanActionRequired`.
- **HARD RULE**: Never bypass, fake, or guess account credentials or API keys. If `dsh` (`https://github.com/deepseek-ai/deepseek-harness`) or `agy` CLI is missing or not yet logged in, **present the exact install/login commands and PAUSE**, waiting for the human to finish signing in / setting API keys and confirm before proceeding to Step 2.

### Step 2: Single-Root Assembly (`dsh-remote` + Core Repos + Embedded Project Brains)
Once Step 0 & Step 1 are ready, run the two zero-dependency setup scripts targeting the **same `<studio_root>`**:

```bash
# 2A. Clone & wire <studio_root>/dsh-remote/ (idempotent npm install + lossless config.json merge)
node ./scripts/setup-dsh-and-remote.mjs --target <studio_root> --port 3200

# 2B. Bootstrap FT Federated 6-seat core SimpleFileBrain, FTEngine, FTCommonTools, SharedAssets,
#     and embedded <Game>/SimpleFileBrain/ (5-seat pod, zero nested .git)
node ./scripts/bootstrap-studio.mjs --target <studio_root> --studio <StudioName> --games GameA,GameB --init-git
```

Optional `bootstrap-studio.mjs` flags:
- `--with-forma`: Shallow-clone `Forma` (`GPL-3.0` offline-only modeling by `AssetDev`).
- `--with-opengame`: Clone large `opengame` repo (ONLY pass after explicit human confirmation!).
- `--skip-clone`: Generate offline skeleton with manual `git clone` instructions.
- `--with-game-designer` / `--with-art-director` / `--with-qa`: Legacy backward-compatible studio-wide role flags.
- `--dry-run`: Preview planned files and clones without writing to disk.

### Step 3: Batch-Spawn Role Sessions & Launch AG Web Console
```bash
# Preview and spawn deduplicated core role sessions
node ./scripts/spawn-studio-sessions.mjs --target <studio_root> --dry-run
node ./scripts/spawn-studio-sessions.mjs --target <studio_root>

# Spawn 5-seat pod sessions for any game project
node ./scripts/spawn-studio-sessions.mjs --target <studio_root> --project GameA
```

Then start `dsh-remote` (`<studio_root>/dsh-remote/start_remote_all.bat` on Windows desktop or `start_remote_all.sh` on macOS/Linux) and hand the human the ready URLs:
- **AG Web Console**: `http://127.0.0.1:3200/ag` (click **「📂 导入工作室」** if not auto-loaded — `<studio_root>` is already pre-registered in `config.json`!)
- **Unified Hub**: `http://127.0.0.1:3200/hub`

---

## Day-to-Day Operations & Companion Scripts

```bash
# Add a new game project with embedded <NewGame>/SimpleFileBrain/ (5 seats, zero nested .git)
node ./scripts/create-project-brain.mjs --target <studio_root> --project NewGame --label "New Game"

# Wake a target agent after writing a ticket .md
node ./scripts/notify-agent.mjs --target <studio_root> --to ToolsDev --ticket T-20261208-003 --async

# Zero-token daily memory archive (core + all embedded project brains)
node ./scripts/archive-daily-memory.mjs --target <studio_root>

# Create roundtable meeting / serial self-driving worklist
node ./scripts/create-meeting.mjs --target <studio_root> --host PM --topic "<Topic>" --participants "PM_Ops,ToolsDev"
node ./scripts/create-worklist.mjs --target <studio_root> --to ToolsDev --title "<Title>" --items "W1:Task1,W2:Task2"

# Run built-in zero-dependency script self-tests
node --test ./scripts/studio-scripts.test.mjs
```

Deep references:
- [Architecture & Role Boundaries](./references/architecture-and-roles.md)
- [FT Federated Studio Spec](./references/ft-federated-studio.md)
- [Inbox Bus Protocol](./references/inbox-bus-protocol.md)
- [Roundtable Meeting Protocol](./references/roundtable-meeting-protocol.md)
- [Worklist Protocol](./references/worklist-protocol.md)
- [Role Onboarding Prompt Pack](./references/prompt-pack.md)

## Non-Negotiable Governance Redlines
- **Zero Physical Deletion**: Move obsolete files to `<repo>/.trash/`, never run `rm -rf`.
- **Zero Nested `.git` in `<Game>/SimpleFileBrain/`**: Embedded brains live directly inside their game repo and are automatically excluded from release bundles (`FTCommonTools/cross-platform-shell`).
- **Single Cross-Layer Gateway**: Subproject agents never contact core platform pillars directly — route through `PM_Ops_<Game>` -> core `PM_Ops`.
- **Commercial Asset Isolation**: `SharedAssets/` is local-only (never a Git repo); every game degrades gracefully without commercial assets.
