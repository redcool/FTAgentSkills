# FT Multi-Agent Game Studio (`ft-multi-agent-game-studio` `v1.3.0.0`)

> A lean, production-tested Agent Skill & zero-dependency full-stack bootstrap toolkit for launching an **FT Federated Multi-Agent Game Studio** inside **one single root directory `<studio_root>`**: native OS preflight & batch install (`preflight-env.ps1` / `.sh`), `dsh` & `agy` CLI login guidance, single-root `dsh-remote` AG Web console wiring (`setup-dsh-and-remote.mjs`), sibling **`SimpleMCPServer` & multi-engine Bridges** under `<studio_root>/mcp/` (`setup-mcp-and-bridges.mjs`), 6-seat core `SimpleFileBrain/`, and embedded `<Project>/SimpleFileBrain/` project brains supporting **Unity / Unreal Engine / Godot legacy project maintenance** and **Three.js gameplay prototype sandboxes** (zero nested `.git`).

[中文文档](./README_cn.md) · [Skill Runbook](./SKILL.md)

---

## 🔗 Referenced Open-Source Repositories

| Directory / Tool | GitHub Repository | Description | Default Behavior |
| --- | --- | --- | --- |
| `dsh-remote` | https://github.com/redcool/dsh-remote-ngrok.git | Single-root AG Web Console (`/ag`), Hub (`/hub`), Inbox Bus & Multi-Project Auto-Driver | Assembled into `<studio_root>/dsh-remote/` by `setup-dsh-and-remote.mjs` |
| `mcp/SimpleMCPServer` | https://github.com/redcool/SimpleMCPServer.git | Multi-engine MCP Hub (`http://127.0.0.1:45678/mcp-stream`; built-in `unreal5/` `MCPUnrealBridge` & `src/blender/`) | Assembled into `<studio_root>/mcp/` by `setup-mcp-and-bridges.mjs` (`--mcp-bridges auto\|all`) |
| `mcp/SimpleMCPBridge_Unity` | https://github.com/redcool/SimpleMCPBridge_Unity.git | Unity Editor UPM Bridge (strict sibling `../SimpleMCPBridge_Unity`) | Cloned when `--bridges` / `--engines` includes `unity` or `all` |
| `mcp/SimpleMCPBridge_Godot` | https://github.com/redcool/SimpleMCPBridge_Godot.git | Godot 4 `addons/` Bridge (strict sibling `../SimpleMCPBridge_Godot`) | Cloned when `--bridges` / `--engines` includes `godot` or `all` |
| `mcp/SimpleAIBrain` | https://github.com/redcool/SimpleAIBrain.git | Optional memory plugin (strict sibling `../SimpleAIBrain`) | Opt-in via `--with-aibrain` |
| `FTEngine` | https://github.com/redcool/FTEngine.git | L0 Runtime Foundation (`foundation/*`, 0 Three.js/DOM) + L3 Modular WebGPU/WebGL2 Engine (VirtualMesh 38B–100B tris, 8-way BVH, Two-Phase Hi-Z, FT-TSR/FrameGen, WebGL2 CDLOD/VDM, FTEditor 2.0, FTEngine MCP) | Cloned by default (`--skip-threejs-core` to skip) |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | Offline Studio Toolchain (Rust `baker-rs` Cluster DAG, KTX2/ASTC, Synty pipeline, `FTSceneGridIR`, `AssetVault MCP`, `ComplianceGateScanner`, `WebBundlePackager`, `StaticDevServer` + 1-line compat shims) | Cloned by default (`--skip-threejs-core` to skip) |
| `FTAgentSkills` | https://github.com/redcool/FTAgentSkills.git | Studio workflow & specialized Agent Skills repository | Optional clone / `~/.agents/skills/` |
| `Forma` | https://github.com/wrong-nebula/forma.git | Rust headless hard-surface 3D CLI/MCP (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Opt-in shallow clone (`--with-forma`) |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame template & playtest platform (large repo) | **Skipped by default**; pass `--with-opengame` after human confirmation |
| `dsh` | https://github.com/deepseek-ai/deepseek-harness | DeepSeek Harness Agent runtime | Detected in Step 1; human installs & signs in |

*(Unreal Engine 5 `MCPUnrealBridge` ships built-in inside `mcp/SimpleMCPServer/unreal5/` with zero extra remote clone; Blender uses external `uvx blender-mcp` + Blender Add-on on port `9876` with `mcp/SimpleMCPServer/src/blender/`.)*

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
│   ├── MemoryArchive/                # Memory v2.1: immutable raw archives + recomputable daily/weekly/monthly digests + _ACTIVE_MEMORY_VIEW.md
│   └── ProjectManager / EngineDev / AssetDev / WorldLore
├── dsh-remote/                       # Single-root remote gateway & AG Web console (config.json losslessly merged)
├── mcp/                              # Multi-engine MCP sibling assembly (honors ../SimpleMCPBridge_* & keeps root clean)
│   ├── SimpleMCPServer/              # Streamable HTTP http://127.0.0.1:45678/mcp-stream (built-in unreal5/ & src/blender/)
│   ├── SimpleMCPBridge_Unity/        # Unity UPM Bridge (sibling ../SimpleMCPBridge_Unity)
│   ├── SimpleMCPBridge_Godot/        # Godot 4 addons/ Bridge (sibling ../SimpleMCPBridge_Godot)
│   └── SimpleAIBrain/                # (Optional --with-aibrain) sibling ../SimpleAIBrain
├── FTEngine/                         # https://github.com/redcool/FTEngine.git (--skip-threejs-core to skip)
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git (--skip-threejs-core to skip)
├── SharedAssets/                     # Local-only shared asset pool (NEVER a Git repo)
├── tools-bin/                        # (Optional) Zero-pollution native offline CLI binaries (toktx + astcenc; NEVER a Git repo)
├── Forma/                            # (Optional --with-forma) GPL-3.0 offline-only 3D generator
├── opengame/                         # (Optional --with-opengame) Large repo, skipped by default
└── <GameA>/                          # Independent game repository (Three.js / Unity / UE / Godot / Hybrid)
    ├── prototypes/threejs-*/         # (Optional --proto-sandbox) Rapid gameplay prototype sandbox
    └── SimpleFileBrain/              # Embedded 5-seat brain (ProjectProfile.md + 5 seats; Godot .gdignore; ZERO nested .git)
```

---

## 📦 Bundled Scripts (Zero npm Dependencies)

- `scripts/preflight-env.ps1`: **Step 0 Windows native preflight & batch install** (PS 5.1 & 7+, `Git` / `Node >=20` / `Python >=3.10` / `FFmpeg` / Windows-default `TortoiseGit` with `-SkipTortoiseGit`, plus optional non-blocking `toktx`/`astcenc` probes across `tools-bin/` and `PATH`, registry `Machine + User PATH` reload, `-DryRun`, `-Json`).
- `scripts/preflight-env.sh`: **Step 0 macOS/Linux native preflight & batch install** (pure `LF`, auto-skips `TortoiseGit` as Windows-only GUI, optional non-blocking `toktx`/`astcenc` probes across `tools-bin/` and `PATH`, supports `brew` / `apt-get` / `dnf`, `--dry-run`, `--json`).
- `scripts/setup-native-cli-tools.mjs`: **Zero-pollution native texture CLI installer** — probes or portably downloads & extracts official `KTX-Software` (`toktx`) and `ARM astc-encoder` (`astcenc`, auto-selecting best working SIMD variant `avx2/sse4.1/sse2/neon`) into `<studio_root>/tools-bin/{toktx,astcenc}/` (`tools-bin/.git=False`, idempotent skip, `--check` / `--install` / `--dry-run` / `--json`).
- `scripts/setup-dsh-and-remote.mjs`: **Step 1 + Step 2 setup** — detects `dsh` & `agy` CLI login readiness (`humanActionRequired` pause list), clones `<studio_root>/dsh-remote/`, runs `npm install` only if needed, losslessly merges `config.json`, and prints AG Web URLs.
- `scripts/setup-mcp-and-bridges.mjs`: **Multi-engine MCP sibling assembly** — installs `SimpleMCPServer` + `SimpleMCPBridge_Unity` / `SimpleMCPBridge_Godot` (optional `SimpleAIBrain`) as flat siblings under `<studio_root>/mcp/` via `--bridges auto|all|none|<csv>`, outputting `http://127.0.0.1:45678/mcp-stream` and UE5/Blender guides without generating fake secrets.
- `scripts/bootstrap-studio.mjs`: **Step 2 bootstrap** — builds FT Federated 6-seat core `SimpleFileBrain/`, wires `<studio_root>/mcp/` according to `--engines` / `--mcp-bridges`, clones `FTEngine` & `FTCommonTools` (optional `--skip-threejs-core`, `--with-forma`, `--with-opengame`), creates local `SharedAssets/`, and generates per-engine embedded `<Game>/SimpleFileBrain/` for every game in `--games Name[:engine]`.
- `scripts/create-project-brain.mjs`: Non-destructively attaches `<Project>/SimpleFileBrain/` (`ProjectProfile.md` + 5 seats + auto `.gdignore` for Godot) to new or legacy `threejs|unity|ue|godot|hybrid` repos (`--legacy`, `--proto-sandbox`; zero nested `.git`).
- `scripts/spawn-studio-sessions.mjs`, `scripts/spawn-dsh-sessions.mjs`, `scripts/wait-and-wake.mjs`, `scripts/notify-agent.mjs`, `scripts/archive-daily-memory.mjs` (excludes derived summaries & `_ACTIVE_MEMORY_VIEW.md` to prevent nesting), `scripts/summarize-memory.mjs` (Memory v2.1 zero-token recomputable daily/weekly/monthly digests + `_ACTIVE_MEMORY_VIEW.md` with lossless `HUMAN_PINNED_NOTES` & `[PINNED]` zero decay), `scripts/create-meeting.mjs`, `scripts/create-worklist.mjs`.
- `scripts/*.test.mjs`: Zero-dependency `node:test` verification suite (`22/22` tests across `studio-scripts`, `wait-and-wake`, and `spawn-dsh-sessions`).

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

# Step 2: Single-root dsh-remote + multi-engine MCP siblings + FT Federated studio & embedded brains
node ./scripts/setup-dsh-and-remote.mjs --target ./my_studio --port 3200
node ./scripts/bootstrap-studio.mjs --target ./my_studio --studio MyStudio \
  --engines unity,threejs --games LegacyUnity:unity,ProtoWeb:threejs --mcp-bridges all --init-git

# Or attach an embedded brain non-destructively to an existing Unity / UE / Godot legacy project
node ./scripts/create-project-brain.mjs --target ./my_studio --project LegacyUnity --engine unity --legacy --proto-sandbox
node ./scripts/create-project-brain.mjs --target ./my_studio --project LegacyGodot --engine godot --legacy
node ./scripts/setup-mcp-and-bridges.mjs --target ./my_studio --bridges all --dry-run --json

# Step 3: Batch-spawn role sessions & open http://127.0.0.1:3200/ag
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio
node ./scripts/spawn-studio-sessions.mjs --target ./my_studio --project LegacyUnity
```

## 🛡️ Multi-Engine Guardrails, Principle 0 & Governance Loops (`v1.3.0.0`)

- **Principle 0 & Six Anti-Coupling Rules**: Architecture first → independent single-purpose parts → standardized interfaces/registries (`ISpatialCuller`, `IRenderPass`, `IRenderTrack`, `IFrameBudgetGovernor`) & unidirectional `L0 -> L6` data flow; WGSL/layout SSOT, Generation-versioned RT pools, zero business assumptions in generic engine layers, 0-GPU/0-DOM pure logic tests, and zero bare specifiers inside browser Module Workers.
- **Visual First-Gate, Anti-IDM Audio & Never Kill User Browser**: Inspect every 2D/3D art board & live QA screenshot at high resolution before acceptance; package Web audio as `.ftaud` (OggS+OpusHead, `rawAudioExtRequests === 0`); store Excel CSVs as `UTF-8 with BOM + CRLF`; NEVER kill/close the user's Chrome.
- **Memory System v2.1 (Progressive Forgetting + Recomputable Digests)**: Raw archives (`MemoryArchive/YYYY/MM/W#/{agents,meetings,flow_logs}`) stay immutable; `summarize-memory.mjs --scope all --project all` atomically overwrites `daily_summary/`, `weekly_summary/`, `MM/MONTHLY-SUMMARY_YYYY-MM.md`, and the read-only sliding view `_ACTIVE_MEMORY_VIEW.md` (`[PINNED]` zero decay, `T-0~T-2` detailed, `T-3~T-7` folded, preserving `<!-- HUMAN_PINNED_NOTES_START/END -->`).

- **Engine Directory & Binary Asset Guardrails**: Never place `SimpleFileBrain/` inside Unity `Assets/` or UE `Content/`; Godot automatically gets `<Project>/SimpleFileBrain/.gdignore`. Never blind-edit `.unity`, `.prefab`, `.asset`, `.uasset`, `.umap`, or `.tscn` as raw text — always go through `SimpleMCPServer` + Bridge or Editor scripts.
- **Legacy Minimal Diff + Three.js Prototype Sandbox**: `--legacy` enforces repro-test-first minimal diffs; `--proto-sandbox` pairs `prototypes/threejs-*` for rapid gameplay exploration before engine porting.
- **Ticket v3.1 & Self-Playtesting Loop**: Every completed ticket includes a `[0-100]` self-review + `Next Plan` for `PM_Ops` 3-step post-acceptance continuation; each playable milestone runs an automated/scripted QA + Designer + Art self-playtest defect loop before human review.

### Verify Bundled Scripts (22 Zero-Dependency Tests)

```bash
node --test ./scripts/*.test.mjs
```

## License

[MIT](./LICENSE)
