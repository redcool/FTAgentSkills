---
name: ft-multi-agent-game-studio
description: >-
  Bootstrap and operate an FT Federated multi-agent game studio in a single
  unified root directory (<studio_root>): cross-platform native environment preflight &
  batch install (Git, Node >=20, Python >=3.10, FFmpeg, Windows TortoiseGit), dsh & agy CLI
  login check with explicit human pause, single-root dsh-remote AG Web console assembly,
  FT Federated 6-seat core SimpleFileBrain, embedded <Project>/SimpleFileBrain/ (5-seat pod,
  zero nested .git) supporting Unity / Unreal Engine / Godot legacy maintenance and Three.js
  gameplay prototype sandboxes, sibling SimpleMCPServer & multi-engine Bridge assembly under
  <studio_root>/mcp/, FTEngine, FTCommonTools, local SharedAssets, and optional Forma/opengame.
  Use when the user asks to create a new multi-agent game studio, attach AI workflows to an
  existing Unity/UE/Godot game project, or standardize human-AI collaboration across game repos.
---

# FT Multi-Agent Game Studio Blueprint (`v1.3.0.0`)

Use this skill to spin up a complete, production-tested **FT Federated Multi-Agent Game Studio** inside **one single root directory `<studio_root>`** — supporting **new Three.js / WebGPU games, existing Unity / Unreal Engine / Godot legacy project maintenance, Three.js rapid gameplay prototype sandboxes**, and sibling **`SimpleMCPServer` + multi-engine Bridges** from bare OS preflight to a live AG Web Console (`http://127.0.0.1:3200/ag`).

## Official GitHub Repository References

| Directory / Tool | GitHub Repository URL | Role | Default Behavior |
| --- | --- | --- | --- |
| `dsh-remote` | `https://github.com/redcool/dsh-remote-ngrok.git` | Single-root AG Web Console (`/ag`), Hub (`/hub`), Inbox Bus & Multi-Project Auto-Driver (with `pendingRuns` slot queue) | Assembled into `<studio_root>/dsh-remote/` by `setup-dsh-and-remote.mjs` |
| `mcp/SimpleMCPServer` | `https://github.com/redcool/SimpleMCPServer.git` | Multi-engine MCP Hub (`http://127.0.0.1:45678/mcp-stream`; built-in `unreal5/` `MCPUnrealBridge`, `src/blender/`, Houdini MCP, plus `FTEngine MCP` & `AssetVault MCP` integration) | Assembled into `<studio_root>/mcp/` by `setup-mcp-and-bridges.mjs` (`--mcp-bridges auto\|all`) |
| `mcp/SimpleMCPBridge_Unity` | `https://github.com/redcool/SimpleMCPBridge_Unity.git` | Unity Editor UPM Bridge (strict sibling `../SimpleMCPBridge_Unity`) | Cloned when `--bridges` / `--engines` includes `unity` or `all` |
| `mcp/SimpleMCPBridge_Godot` | `https://github.com/redcool/SimpleMCPBridge_Godot.git` | Godot 4 `addons/` Bridge (strict sibling `../SimpleMCPBridge_Godot`) | Cloned when `--bridges` / `--engines` includes `godot` or `all` |
| `mcp/SimpleAIBrain` | `https://github.com/redcool/SimpleAIBrain.git` | Optional memory plugin (strict sibling `../SimpleAIBrain`) | Opt-in via `--with-aibrain` |
| `FTEngine` | `https://github.com/redcool/FTEngine.git` | **L0 Runtime Foundation (`FTEngine/foundation/*`, 0 Three.js / 0 DOM)** + **L3 Modular WebGPU / WebGL2 Engine** (VirtualMesh 38B–100B tris, 8-way BVH, Two-Phase Hi-Z, FT-TSR & FrameGen, WebGL2 2-DC CDLOD/VDM, FTEditor 2.0, FTEngine MCP) | Cloned by default (`--skip-threejs-core` skips for pure Unity/UE/Godot studios) |
| `FTCommonTools` | `https://github.com/redcool/FTCommonTools.git` | **Offline Studio Toolchain** (Rust `baker-rs` Cluster DAG, KTX2/ASTC, Synty `.unitypackage`/GLB pipeline, `FTSceneGridIR`, `AssetVault MCP`, `ComplianceGateScanner`, `WebBundlePackager`, `StaticDevServer`, plus 1-line compat shims) | Cloned by default (`--skip-threejs-core` skips for pure Unity/UE/Godot studios) |
| `FTAgentSkills` | `https://github.com/redcool/FTAgentSkills.git` | Studio workflow & specialized Agent Skills collection | Optional clone or global `~/.agents/skills/` |
| `Forma` | `https://github.com/wrong-nebula/forma.git` | Rust headless hard-surface 3D CLI/MCP (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Opt-in shallow clone via `--with-forma` |
| `opengame` | `https://github.com/nexu-io/opengame.git` | OpenGame templates & playtest runtime (large repo) | **NOT downloaded by default.** Ask human to confirm (`--with-opengame`) |
| `dsh` | `https://github.com/deepseek-ai/deepseek-harness` | DeepSeek Harness Agent runtime | Detected in Step 1; human installs & signs in |

*(Note: **Unreal Engine 5** `MCPUnrealBridge` is bundled inside `mcp/SimpleMCPServer/unreal5/` with zero extra remote clone; **Blender** connects via external `uvx blender-mcp` + Blender Add-on on socket port `9876` with templates in `mcp/SimpleMCPServer/src/blender/`.)*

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
├── mcp/                              # Multi-engine MCP sibling assembly (keeps studio root clean & honors ../SimpleMCPBridge_*)
│   ├── SimpleMCPServer/              # Streamable HTTP http://127.0.0.1:45678/mcp-stream (built-in unreal5/ & src/blender/)
│   ├── SimpleMCPBridge_Unity/        # Unity UPM Bridge (sibling ../SimpleMCPBridge_Unity)
│   ├── SimpleMCPBridge_Godot/        # Godot 4 addons/ Bridge (sibling ../SimpleMCPBridge_Godot)
│   └── SimpleAIBrain/                # (Optional --with-aibrain) sibling ../SimpleAIBrain
├── FTEngine/                         # https://github.com/redcool/FTEngine.git (skippable via --skip-threejs-core)
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git (skippable via --skip-threejs-core)
├── SharedAssets/                     # Local-only shared asset pool (NEVER a Git repo)
├── tools-bin/                        # (Optional) Zero-pollution native offline CLI binaries (toktx + astcenc; NEVER a Git repo)
├── Forma/                            # (Optional --with-forma) GPL-3.0 offline-only 3D generator
├── opengame/                         # (Optional --with-opengame) Large repo, skipped by default
└── <GameA>/                          # Independent game repository (Three.js / Unity / UE / Godot / Hybrid)
    ├── prototypes/threejs-*/         # (Optional --proto-sandbox) Rapid gameplay prototype sandbox
    └── SimpleFileBrain/              # Embedded 5-seat brain (ProjectProfile.md + 5 seats; Godot auto-creates .gdignore; ZERO nested .git!)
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
*(Both scripts support `-DryRun` / `--dry-run` for zero-side-effect rehearsal, and also perform non-blocking optional probes for `toktx` & `astcenc` across `<studio_root>/tools-bin/` and system `PATH`.)*

- **Optional Native Texture Compression CLI Assembly (`toktx` + `astcenc` → `<studio_root>/tools-bin/`, zero source-repo pollution)**:
  ```bash
  # Read-only probe or dry-run plan first
  node ./scripts/setup-native-cli-tools.mjs --check --tools-dir <studio_root>/tools-bin --json
  node ./scripts/setup-native-cli-tools.mjs --install --dry-run --tools-dir <studio_root>/tools-bin --json

  # Portable install into <studio_root>/tools-bin/{toktx,astcenc}/ (auto-detected by FTCommonTools/ktx2-pipeline)
  node ./scripts/setup-native-cli-tools.mjs --install --tools-dir <studio_root>/tools-bin --json
  ```

### Step 1: Check `dsh` & `ag`/`agy` CLI Login — Explicitly Pause for Human Authorization
Run the runtime probe (can dry-run safely first):

```bash
node ./scripts/setup-dsh-and-remote.mjs --target <studio_root> --dry-run --json
```

- Inspect `runtime.needsHumanPause` and `runtime.humanActionRequired`.
- **HARD RULE**: Never bypass, fake, or guess account credentials or API keys. If `dsh` (`https://github.com/deepseek-ai/deepseek-harness`) or `agy` CLI is missing or not yet logged in, **present the exact install/login commands and PAUSE**, waiting for the human to finish signing in / setting API keys and confirm before proceeding to Step 2.

### Step 2: Single-Root Assembly (`dsh-remote` + `SimpleMCPServer` & Bridges + Core Repos + Embedded Project Brains)
Once Step 0 & Step 1 are ready, assemble into the **same `<studio_root>`**:

```bash
# 2A. Clone & wire <studio_root>/dsh-remote/ (idempotent npm install + lossless config.json merge)
node ./scripts/setup-dsh-and-remote.mjs --target <studio_root> --port 3200

# 2B. Bootstrap FT Federated 6-seat core SimpleFileBrain, optional <studio_root>/mcp/ sibling assembly,
#     FTEngine / FTCommonTools (skippable via --skip-threejs-core), SharedAssets, and embedded project brains
node ./scripts/bootstrap-studio.mjs --target <studio_root> --studio <StudioName> \
  --engines unity,threejs --games LegacyUnity:unity,ProtoWeb:threejs --mcp-bridges all --init-git

# 2C. Or assemble / expand <studio_root>/mcp/ independently on demand (or dry-run first)
node ./scripts/setup-mcp-and-bridges.mjs --target <studio_root> --bridges all --dry-run --json
node ./scripts/setup-mcp-and-bridges.mjs --target <studio_root> --bridges unity,godot,ue,blender
```

Optional `bootstrap-studio.mjs` flags:
- `--engines <csv>`: Target engine profile (default `threejs`; supports `threejs`, `unity`, `ue`, `godot`, `hybrid`).
- `--games <csv>`: Supports both `GameA,GameB` (inherits primary engine) and per-game engine suffix `LegacyUnity:unity,ProtoWeb:threejs`.
- `--mcp-bridges auto|all|none|<csv>`: Default `auto` (assembles `<studio_root>/mcp/` automatically when `--engines` includes `unity`/`ue`/`godot`/`blender`/`hybrid` or `--with-mcp` is set; pass `all` to pull all bridges upfront).
- `--with-mcp` / `--with-aibrain`: Explicitly enable `SimpleMCPServer` and/or optional sibling `SimpleAIBrain`.
- `--skip-threejs-core`: Skip cloning `FTEngine` & `FTCommonTools` for pure Unity / UE / Godot studios.
- `--with-forma`: Shallow-clone `Forma` (`GPL-3.0` offline-only modeling by `AssetDev`).
- `--with-opengame`: Clone large `opengame` repo (ONLY pass after explicit human confirmation!).
- `--skip-clone`: Generate offline skeleton with manual `git clone` instructions.
- `--dry-run`: Preview planned files and clones without writing to disk.

### Step 3: Batch-Spawn Role Sessions & Launch AG Web Console
```bash
# Preview and spawn deduplicated core role sessions (Antigravity)
node ./scripts/spawn-studio-sessions.mjs --target <studio_root> --dry-run
node ./scripts/spawn-studio-sessions.mjs --target <studio_root>

# Spawn 5-seat pod sessions for any game project (Antigravity / DSH)
node ./scripts/spawn-studio-sessions.mjs --target <studio_root> --project GameA
node ./scripts/spawn-dsh-sessions.mjs --target <studio_root> --project FeiTuCart --dry-run
node ./scripts/spawn-dsh-sessions.mjs --target <studio_root> --project FeiTuCart
```

Then start `dsh-remote` (`<studio_root>/dsh-remote/start_remote_all.bat` on Windows desktop or `start_remote_all.sh` on macOS/Linux) and hand the human the ready URLs:
- **AG Web Console**: `http://127.0.0.1:3200/ag` (click **「📂 导入工作室」** if not auto-loaded — `<studio_root>` is already pre-registered in `config.json`!)
- **Unified Hub**: `http://127.0.0.1:3200/hub`

---

## Multi-Engine Legacy Maintenance & Three.js Prototype Sandbox

Attach an embedded 5-seat brain to **any existing Unity / Unreal Engine / Godot repository** without touching a single line of legacy source code or `.git`:

```bash
# Attach to an existing Unity legacy project + Three.js rapid gameplay prototype sandbox
node ./scripts/create-project-brain.mjs --target <studio_root> --project LegacyUnity \
  --engine unity --legacy --proto-sandbox

# Attach to an existing Godot 4 legacy project (auto-creates <Project>/SimpleFileBrain/.gdignore)
node ./scripts/create-project-brain.mjs --target <studio_root> --project LegacyGodot \
  --engine godot --legacy

# Attach to an existing Unreal Engine 5 project (sibling to .uproject, NEVER inside Content/)
node ./scripts/create-project-brain.mjs --target <studio_root> --project LegacyUE \
  --engine ue --legacy
```

Every embedded `<Project>/SimpleFileBrain/` includes **`ProjectProfile.md`** (single-page truth) enforcing:
- **Directory Isolation**: Unity `SimpleFileBrain/` MUST sit at repo root (NEVER inside `Assets/`); UE MUST sit beside `.uproject` (NEVER inside `Content/`); Godot auto-generates `<Project>/SimpleFileBrain/.gdignore` so the Godot importer never scans docs.
- **Binary / Serialized Scene Guardrail**: NEVER blind-edit `.unity`, `.prefab`, `.asset`, `.uasset`, `.umap`, or `.tscn` with raw text replacement — always operate through `SimpleMCPServer` (`http://127.0.0.1:45678/mcp-stream`) + the corresponding Bridge or official Editor scripts.
- **Legacy Minimal Diff Discipline** (`--legacy`): Add a reproducible test/verification script first, apply minimal scoped changes, and never refactor unrelated legacy modules.
- **Three.js Gameplay Prototype Sandbox** (`--proto-sandbox`): Validate bold combat/camera/UI hypotheses rapidly under `prototypes/threejs-*` before porting proven mechanics back into Unity/UE/Godot.

---

## Day-to-Day Operations, Ticket v3.1 & Self-Playtesting Loop

```bash
# Add a new game project (defaults to --engine threejs for 100% backward compatibility)
node ./scripts/create-project-brain.mjs --target <studio_root> --project NewGame --label "New Game"

# Assemble / expand SimpleMCPServer & sibling Bridges in <studio_root>/mcp/
node ./scripts/setup-mcp-and-bridges.mjs --target <studio_root> --bridges auto --engines unity,godot

# Wake a target agent after writing a ticket .md
node ./scripts/notify-agent.mjs --target <studio_root> --to ToolsDev --ticket T-20261209-006 --async

# Conditional timed poll & auto-wake (default every 5s, max 5 min / 300s; zero npm deps)
node ./scripts/wait-and-wake.mjs --target <studio_root> --wait-slot-idle core --action start-driver --project core --tickets T-NEXT-001 --mode night --detached
node ./scripts/wait-and-wake.mjs --target <studio_root> --wait-ticket-done T-20261218-005 --action wake-agent --role PM_Ops --dry-run
node ./scripts/wait-and-wake.mjs --target <studio_root> --list
node ./scripts/wait-and-wake.mjs --target <studio_root> --cancel <watchId>

# Zero-token daily memory archive & v2.1 progressive forgetting summaries (core + all embedded project brains)
node ./scripts/archive-daily-memory.mjs --target <studio_root>
node ./scripts/summarize-memory.mjs --target <studio_root> --scope all --json

# Create roundtable meeting / serial self-driving worklist
node ./scripts/create-meeting.mjs --target <studio_root> --host PM --topic "<Topic>" --participants "PM_Ops,ToolsDev"
node ./scripts/create-worklist.mjs --target <studio_root> --to ToolsDev --title "<Title>" --items "W1:Task1,W2:Task2"

# Run built-in zero-dependency script self-tests (11 checks)
node --test ./scripts/studio-scripts.test.mjs
```

### Proven Governance & Engineering Loops (`v1.3.0.0`)
- **Principle 0 — Architecture + Independent Parts + Tool/Interface Data-Flow**: For complex systems (rendering, physics, networking, AI, input), design the layered architecture first; implement each module as a small, single-purpose independent part; wire parts exclusively through standardized contracts, strategy registries (`ISpatialCuller`, `IRenderPass`, `IRenderTrack`, `IFrameBudgetGovernor`), and unidirectional data-flow graphs (`L0 Contracts/Pools -> L1 Asset/Page Pool -> L2 Scene Source & Spatial Index -> L3 Visibility Cull -> L4 Geometry Raster -> L5 Shading -> L6 Post/Upscale/Present`). Enforce WGSL/buffer layout SSOT, Generation-versioned RT pools, zero business assumptions in generic engine layers, and zero-GPU/zero-DOM pure unit tests for control laws.
- **Large-Project Robustness (`R1~R8`)**: Zero source code copying across repos (`SourceCopyGuard`), zero temporary/compromise runtime patches, real game battle-testing before promoting `[ENGINE_READY]` to `[BATTLE_TESTED]`, zero empty `catch` blocks, zero hardcoded absolute drive letters, and **zero bare specifiers inside browser Module Workers** (`new Worker(url, { type: 'module' })` cannot read page import maps).
- **Visual First-Gate & Commercial Pipeline Hygiene**: Every 3D asset board, 2D art sheet, and live QA screenshot/video MUST be visually inspected at high resolution before acceptance (zero temporary 2D placeholders; preserve crisp micro-faceted Lowpoly silhouettes & weathered color discipline). Package Web audio as `.ftaud` (OggS+OpusHead) so browsers trigger `rawAudioExtRequests === 0` (preventing download-manager interception); store Excel-editable game tables as `UTF-8 with BOM + CRLF` CSVs; support Houdini MCP + Blender 5.2 procedural pipelines.
- **Memory System v2.1 (Progressive Forgetting + Recomputable Daily/Weekly/Monthly Digests)**: Raw daily archives (`MemoryArchive/YYYY/MM/W#/{agents,meetings,flow_logs}`) remain immutable SSOT; `summarize-memory.mjs` single-hop recomputes and atomically overwrites `daily_summary/`, `weekly_summary/`, `MM/MONTHLY-SUMMARY_YYYY-MM.md`, and the read-only sliding view `MemoryArchive/_ACTIVE_MEMORY_VIEW.md` (`[PINNED]` zero decay, `T-0~T-2` detailed, `T-3~T-7` folded, lossless `<!-- HUMAN_PINNED_NOTES_START/END -->` preservation). `archive-daily-memory.mjs` strictly excludes derived summaries and `_ACTIVE_MEMORY_VIEW.md` to prevent recursive nesting.
- **Ticket v3.1 Closed-Loop Dispatch & Slot Queue (`pendingRuns`)**: Before moving a standalone ticket to `[REVIEWING]` and posting an atomic receipt to `inbox-PM_Ops.md`, the executing agent MUST fill in (1) **Self-Review Score `[0-100]` + 1-sentence shortboard/risk** and (2) **`Next Plan` (next concrete suggestion or explicit stop)**. Upon acceptance (`>= 80`), `PM_Ops` executes the **3-step post-acceptance continuation**: archive & single-entry commit -> evaluate `Next Plan` & queue backlog -> dispatch the next bounded ticket or stop cleanly on single-point tickets (automatically dequeuing queued follow-up runs via `--enqueue` only on `GOAL_SATISFIED`).
- **Project Self-Playtesting & Polish Loop (项目自玩挑毛病闭环)**: After each playable milestone, `QA_<Prj>` + `Designer_<Prj>` + `Art_<Prj>` run automated/scripted playtests (isolated headless/headed browser profiles — **NEVER close/kill the user's Chrome!** — or Engine Editor/MCP smoke playtest), log concrete feel/visual/gameplay defects into the project inbox, and feed prioritized fixes back to `Dev_<Prj>` before requesting human review.

Deep references:
- [Architecture & Role Boundaries](./references/architecture-and-roles.md)
- [FT Federated Studio Spec](./references/ft-federated-studio.md)
- [Inbox Bus Protocol](./references/inbox-bus-protocol.md)
- [Roundtable Meeting Protocol](./references/roundtable-meeting-protocol.md)
- [Worklist Protocol](./references/worklist-protocol.md)
- [Role Onboarding Prompt Pack](./references/prompt-pack.md)

## Non-Negotiable Governance Redlines
- **Never Kill User Browser**: QA and automation scripts MUST use isolated browser profiles/ports and NEVER run global `taskkill /IM chrome.exe` or kill user Chrome windows.
- **Zero Physical Deletion**: Move obsolete files to `<repo>/.trash/`, never run `rm -rf`.
- **Zero Nested `.git` in `<Game>/SimpleFileBrain/`**: Embedded brains live directly inside their game repo (never touching legacy source/git) and are automatically excluded from release bundles (`FTCommonTools/cross-platform-shell`) and Godot importers (`.gdignore`).
- **Strict Sibling MCP Layout**: Keep `SimpleMCPServer`, `SimpleMCPBridge_Unity`, `SimpleMCPBridge_Godot`, and optional `SimpleAIBrain` as flat siblings under `<studio_root>/mcp/`; never generate fake API keys or dummy `config.json`.
- **Multi-Human / Multi-Machine Sync Hygiene**: Use user-prefixed ticket IDs (`T-YYYYMMDD-<user>-NNN`) + standalone `receipts/` files when collaborating concurrently over Git/SVN; isolate concurrent devs on separate branches (only one lead runs main-branch `auto-driver` & `board.md` updates); always refresh live sessions ("Recover Memory by Identity") after every `pull`/`update`.
- **Single Default Memory (`SimpleFileBrain` Only; `SimpleAIBrain` DISABLED by Default)**: Project-level `<Game>/SimpleFileBrain/` is the ONLY default memory system (zero daemon/key overhead, Git/SVN native, zero-token daily archive); `SimpleMCPServer` + Unity/UE/Godot/Blender Bridges do NOT require `SimpleAIBrain`. **NEVER enable or suggest `SimpleAIBrain` unless the user explicitly force-enables it (`--with-aibrain`)**. When explicitly force-enabled, `SimpleFileBrain` remains the authoritative SSOT (conflicts resolve strictly in favor of `SimpleFileBrain` + `memory.edit` stale entries), NEVER commit `.brain.json` or credentials, `enroll` per-project with mandatory `project: "<ProjectName>"` tags, degrade gracefully when `:45678` is offline, and NEVER run `SimpleAIBrain` `_pipeline` alongside `dsh-remote` `auto-driver`.
- **Single Cross-Layer Gateway**: Subproject agents never contact core platform pillars directly — route through `PM_Ops_<Game>` -> core `PM_Ops`.
- **Commercial Asset Isolation**: `SharedAssets/` is local-only (never a Git repo); every game degrades gracefully without commercial assets.
