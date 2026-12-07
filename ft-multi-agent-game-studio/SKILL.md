---
name: ft-multi-agent-game-studio
description: >-
  Bootstrap and operate an FT-style small-and-lean multi-agent game studio workspace
  with SimpleFileBrain (full docsRules, Readme.txt, Agent_Inbox, Human_AI_Sync_Info),
  FTEngine, FTCommonTools, local SharedAssets, and optional opengame integration.
  Use when the user asks to create a new multi-agent game studio, recreate the FT studio
  workflow, configure shared engine/assets/memory across multiple game repos, or
  standardize human-AI collaboration.
---

# FT Multi-Agent Game Studio Blueprint

Use this skill to rapidly reconstruct a lean, production-tested multi-agent game studio modeled on the **FT Studio** architecture.

## Official GitHub Repository References

Every new studio pulls from these canonical open-source bases:

| Directory / Tool | GitHub Repository URL | Role | Default Download Behavior |
| --- | --- | --- | --- |
| `FTEngine` | `https://github.com/redcool/FTEngine.git` | L3 modular Three.js (WebGL2 / WebGPU) engine components | Cloned by default (skip offline via `--skip-clone`) |
| `FTCommonTools` | `https://github.com/redcool/FTCommonTools.git` | L1 / L2 zero-coupling pure logic modules & offline asset pipelines | Cloned by default (skip offline via `--skip-clone`) |
| `FTAgentSkills` | `https://github.com/redcool/FTAgentSkills.git` | Studio workflow & specialized Agent Skills collection | Optional clone into workspace or global `~/.agents/skills/` |
| `dsh-remote` | `https://github.com/redcool/dsh-remote-ngrok.git` | Remote mobile/Web hub (`/hub`, `/ag`), Inbox Bus UI & Bounded Auto-Driver | Optional clone (typically deployed alongside workspace for remote control) |
| `Forma` | `https://github.com/wrong-nebula/forma.git` | Pure-Rust headless hard-surface 3D modeling CLI/MCP (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Optional shallow clone (`git clone --depth 1`) |
| `opengame` | `https://github.com/nexu-io/opengame.git` | OpenGame game templates & playtest runtime (large repository) | **NOT downloaded by default.** Ask user to confirm (`--with-opengame`) or let them `git clone` later |
| `SimpleMCPServer` (`docsRules` upstream) | `https://github.com/redcool/SimpleMCPServer` | Upstream reference for studio work & engineering discipline rules (bundled inside `templates/SimpleFileBrain/docsRules/`) | Reference only |

---

## Target New Studio Directory Layout

```text
new_studio/
├── SimpleFileBrain/                  # Collective human (*.txt) + agent (*.md) memory
│   ├── Readme.txt                    # Bundled human-AI symbiosis manual
│   ├── 人机共享.txt                   # Human anchor: workspace & repo paths
│   ├── 工作室工程目录架构.txt          # Human anchor: directory & roster outline
│   ├── 常用资源.md                    # Shared repo URLs & free/commercial resource index
│   ├── docsRules/                    # Bundled full agent discipline rules
│   │   ├── Agent工作纪律.md
│   │   └── Agent代码工程纪律.md
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-<RoleId>.md
│   ├── Human_AI_Sync_Info/           # Tier-1 short-term working memory (overwrite-refresh <=150 lines)
│   ├── MemoryArchive/                # Tier-2 daily snapshots & Tier-3 weekly summaries
│   │   └── YYYY/MM/W1~W5/          # agents/<RoleId>/<RoleId>_YYYY-MM-DD.md + weekly_summary/<RoleId>_YYYY-MM_Wx.md
│   ├── ProjectManager/               # PM schedules, plans & acceptance audits
│   ├── EngineDev/                    # Engine roadmap & milestone specs
│   ├── AssetDev/                     # Asset catalog conventions & pipeline specs
│   ├── WorldLore/                    # (Optional, --with-world-writer) IP canon & novel drafts
│   ├── GameDesign/                   # (Optional, --with-game-designer) Playable slice specs & video prompts
│   ├── ArtDirection/                 # (Optional, --with-art-director) Visual style, 2D/UI, VFX & shader recipes
│   └── QA/                           # (Optional, --with-qa) Adversarial test plans, reports & release gates
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # Local-only shared asset pool (NEVER a Git repo)
├── opengame/                         # (Optional, large) https://github.com/nexu-io/opengame.git
└── <GameA>/, <GameB>/ ...            # Optional L4 full-stack game repositories
```

---

## Core Design Philosophy

1. **Star-Topology Control (Eliminate Multi-Window Bottlenecks)**
   - **Human Owner**: Sets direction, discusses details with PM, makes key decisions, and approves cross-project dispatches.
   - **Project Manager (`PM`)**: Lightweight, always-responsive hub focused strictly on decision framing, task decomposition, priority scheduling, and independent milestone acceptance. Never edits game or engine source code directly.
   - **Three Orthogonal Platform Pillars**:
     - `FTEngineMaster`: Pure runtime engine modules (`FTCommonTools` L1/L2 zero-coupling bricks + `FTEngine` L3 framework-bound components).
     - `AssetDev`: Sole writer of local `SharedAssets/` + offline asset conversion/decimation/baking pipelines (`FTCommonTools` offline tools).
     - `ToolsDev`: Remote control gateway, file-bus tooling, CI, and unified cross-platform packaging shells (e.g., Steam Tauri + Mobile Capacitor).
   - **Optional IP / Novel Role (`WorldWriter`)**: Enable via `--with-world-writer` when the studio writes long-form novels or maintains a shared IP canon across >= 2 games (keeps heavy creative writing orthogonal to lightweight `PM` scheduling).
   - **Optional Game Design Role (`GameDesigner`)**: Enable via `--with-game-designer` when >= 2 games move from technical prototypes into gameplay/level/economy depth. Uses **Video-First Playable Slices** (keyframes + 5–10s gameplay slice video stored in `SharedAssets/design-slices/` + 1-page spec/CSV in `SimpleFileBrain/GameDesign/`) so `AssetDev` and game agents align rapidly without text ambiguity.
   - **Optional Art & TA Role (`ArtDirector`)**: Enable via `--with-art-director` to decouple visual style, 2D/UI specs, VFX recipes, and lightweight stylized shaders from `AssetDev`'s pipeline engineering (`SimpleFileBrain/ArtDirection/` + `SharedAssets/art-concepts/`).
   - **Optional QA & Release Role (`QA`)**: Enable via `--with-qa` to keep `PM` lightweight while dedicating an independent adversarial playtester & release gatekeeper (read-only on game repos, pairs with `ToolsDev` on automated test harnesses).
   - **Full-Stack Game Agents**: One autonomous agent per game repository (end-to-end data tables, simulation, rendering, UI, unit tests).

2. **Three-Tier Cognitive File Memory (`SimpleFileBrain/`)**
   - **Invariant Canon Layer**: Human `*.txt` direction anchors (`Readme.txt`, `人机共享.txt`, `工作室工程目录架构.txt`), `docsRules/`, and `WorldLore/canon/` — never wiped.
   - **Tier 1 — Short-Term Working Memory (`Human_AI_Sync_Info/`)**: Overwrite-refreshed on each iteration (keep concise <= 150 lines) before triggering the next wave — prevents unbounded context bloat.
   - **Tier 2 — Long-Term Daily Snapshots (`MemoryArchive/YYYY/MM/W1~W5/agents/<RoleId>/<RoleId>_YYYY-MM-DD.md`)**: Zero-token idempotent daily snapshots combining directory-tree scoping with global filename search (`skip-if-exists` + SHA-256 cross-day dedup, safe to re-run anytime after 00:00 via `scripts/archive-daily-memory.mjs --yesterday`).
   - **Tier 3 — Long-Term Weekly Digests (`MemoryArchive/YYYY/MM/W1~W5/weekly_summary/<RoleId>_YYYY-MM_Wx.md`)**: Per-agent weekly semantic summaries + `_StudioSummary_YYYY-MM_Wx.md` compiled by `PM` (annual digest `YYYY/YEAR-SUMMARY.md` stays manual by design).
   - **Engineering Thinking Discipline**: Apply **Toyota 5-Why** (3–5 deep whys) for root-cause debugging/postmortems and **SWOT** 4-quadrant matrices for major architecture/tooling trade-offs.

3. **File-Based Work-Order Bus (`SimpleFileBrain/Agent_Inbox/`)**
   - Cross-agent requests flow strictly through structured Markdown tickets (`PENDING` -> `DISPATCHED` -> `DONE` / `REJECTED`) in `inbox-<RoleId>.md`, summarized in `board.md`.

For deep architectural rationale, read:
- [Architecture & Role Boundaries](./references/architecture-and-roles.md)
- [Inbox Bus Protocol](./references/inbox-bus-protocol.md)
- [Role Onboarding Prompt Pack](./references/prompt-pack.md)

---

## Step-by-Step Reconstruction Workflow

### Step 1: Gather Minimal Studio Inputs
Ask the user only for what is missing (do not guess):
1. Target root directory for `new_studio` (all internal paths must remain relative to this root).
2. Studio / IP name (e.g., `FTStudio`).
3. Optional initial game project IDs (e.g., `GameAction,GameRPG`), or omit to build the clean platform studio first.
4. Whether to download the large **`opengame`** repository now (`https://github.com/nexu-io/opengame.git`) — **default is NO**; wait for explicit user confirmation before passing `--with-opengame`, or let the user pull it later.
5. Whether the studio needs a dedicated **`WorldWriter`** agent (`--with-world-writer`) for long-form novel / shared IP worldbuilding.

### Step 2: Run the Zero-Dependency Bootstrap Script
Run the bundled Node 18+ scaffold generator (copies bundled `docsRules/` + `Readme.txt`, builds `SimpleFileBrain/`, clones `FTEngine` & `FTCommonTools`, creates `SharedAssets/`, and skips `opengame` unless explicitly confirmed):

```bash
# Standard studio bootstrap (clones FTEngine & FTCommonTools; skips large opengame by default)
node ./scripts/bootstrap-studio.mjs --target <new_studio_dir> --studio <StudioName> --games <GameA,GameB>
```

Optional flags:
- `--with-opengame`: Clone `https://github.com/nexu-io/opengame.git` into `<target>/opengame` (only pass after user confirms!).
- `--with-world-writer`: Add dedicated `WorldWriter` role (`SimpleFileBrain/WorldLore/`, inbox, and sync log).
- `--with-game-designer`: Add dedicated `GameDesigner` role (`SimpleFileBrain/GameDesign/`, `SharedAssets/design-slices/`, inbox, and sync log).
- `--with-art-director`: Add dedicated `ArtDirector` role (`SimpleFileBrain/ArtDirection/`, `SharedAssets/art-concepts/`, inbox, and sync log).
- `--with-qa`: Add dedicated `QA` role (`SimpleFileBrain/QA/`, inbox, and sync log; read-only on game code).
- `--skip-clone`: Generate offline skeleton without running `git clone` (creates placeholder `README.md` with exact `git clone` commands).
- `--init-git`: Initialize local `main` Git repositories for each game project under `--games` (never initializes `SharedAssets/`).
- `--dry-run`: Print planned files and clones without writing to disk.

### Step 3: Verify the Generated Studio Skeleton
Before handing the workspace to the user, verify:
1. `SimpleFileBrain/Readme.txt` and `SimpleFileBrain/docsRules/` (`Agent工作纪律.md` + `Agent代码工程纪律.md`) were copied completely.
2. `SimpleFileBrain/Agent_Inbox/board.md` lists `PM`, `FTEngineMaster`, `AssetDev`, `ToolsDev`, optional `WorldWriter`, and every game agent, each with matching `inbox-*.md` and `Human_AI_Sync_Info/` sync log.
3. `FTEngine/` and `FTCommonTools/` are cloned (or have clear manual `git clone` instructions if `--skip-clone`).
4. `opengame/` was **not** downloaded unless explicitly confirmed; provide the manual command `git clone https://github.com/nexu-io/opengame.git opengame` for later use.
5. `SharedAssets/` is **not** a Git repository.

### Step 4: Batch-Spawn All Role Sessions (Zero Manual Clicking!)
Instead of asking a new user to manually create 6–12 agent sessions one by one, run the bundled zero-dependency session spawner:

```bash
# Preview planned role sessions without creating (safe dry-run)
node ./scripts/spawn-studio-sessions.mjs --target <new_studio_dir> --dry-run

# Create idle titled/tagged sessions for all Antigravity roles (deduplicated, zero quota burst)
node ./scripts/spawn-studio-sessions.mjs --target <new_studio_dir>

# Create all sessions and immediately kick off selected lead roles (or pass --start-all)
node ./scripts/spawn-studio-sessions.mjs --target <new_studio_dir> --start FTEngineMaster,AssetDev,GameDesigner,QA --model pro
```

- **On Antigravity**: Uses the local `ConversationService` (`ANTIGRAVITY_LS_ADDRESS` + `ANTIGRAVITY_CSRF_TOKEN`) with `ListConversations` deduplication (`ft-role:<RoleId>` tag) so re-running never creates duplicate sessions.
- **On other runtimes (Claude Code / Codex / OpenCode / DSH)**: Automatically degrades to printing ready-to-paste onboarding prompts from [prompt-pack.md](./references/prompt-pack.md) in recommended activation order (`PM` -> `FTEngineMaster` & `AssetDev` -> `ToolsDev` / `WorldWriter` / `GameDesigner` / `QA` / Game Agents).

### Step 5: Wave-Style Cross-Agent Notification (`Write .md -> Notify Target`)
Follow `SimpleFileBrain/Readme.txt`: agents always communicate via Markdown files first, then optionally trigger a bounded wake-up script so work ripples forward like a wave without manual human nudging:

```bash
# Wake an existing idle role session to read its latest inbox / target md
node ./scripts/notify-agent.mjs --target <new_studio_dir> --to ToolsDev --ticket T-20261205-016 --async

# Archive yesterday's (or today's) changed working-memory files into MemoryArchive/YYYY/MM/W1~W5/agents/<RoleId>/ (idempotent, zero LLM tokens)
node ./scripts/archive-daily-memory.mjs --target <new_studio_dir>

# Create a single-file multi-agent roundtable meeting (Scheme 2 -> Human_AI_Sync_Info/meetings/)
node ./scripts/create-meeting.mjs --target <new_studio_dir> --host PM --topic "<Topic>" --participants "RoleA,RoleB"

# Create a serial self-driving Worklist .md (7 通用工作列表.md -> one item per review cycle)
node ./scripts/create-worklist.mjs --target <new_studio_dir> --to FTEngineMaster --title "<WorklistTitle>" --items "W1:Task1,W2:Task2"

# Initialize a MoE federated per-project brain (SimpleFileBrain_<ProjectName> with local Git repo & 5-role pod)
node ./scripts/create-project-brain.mjs --target <new_studio_dir> --project <ProjectName> --label "<DisplayName>" --init-git

# Batch-spawn the 5-role project pod sessions (PM_Ops / Designer / Art / Dev / QA)
node ./scripts/spawn-studio-sessions.mjs --target <new_studio_dir> --project <ProjectName> --dry-run
```

See [roundtable-meeting-protocol.md](./references/roundtable-meeting-protocol.md), [worklist-protocol.md](./references/worklist-protocol.md), and [moe-federated-studio.md](./references/moe-federated-studio.md) for the exact protocols.

---

## Non-Negotiable Governance Redlines

- **STRICT Prohibition on Physical Deletion (Day & Night)**: NEVER run `rm -rf` or physically delete any file/directory. Move every deleted/obsolete item into each repository's `.trash/` directory.
- **Clean Repo Roots**: Put all temporary logs, probes, and build outputs in `tmp/`.
- **Commercial Asset Isolation**: Raw packs and converted `SharedAssets/` stay local (never committed to public Git repos); every game must degrade gracefully to procedural placeholders when commercial assets are absent.
- **Expansion Threshold (Anti-Bloat Rule)**: Never split a new permanent agent unless all 3 conditions hold: (a) serves >= 2 projects continuously, (b) orthogonal cadence that clashes with an existing role, and (c) requires a single-writer ownership boundary.
