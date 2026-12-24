# FT Studio Architecture & Role Boundaries

## 1. Why This Topology Works

Small indie or AI-native studios running multiple games simultaneously hit two opposite failure modes:
- **Too coarse**: One agent handles engine, offline assets, tools, and gameplay -> context bloats, offline asset batch jobs starve runtime engine work, and 5 games duplicate conversion scripts.
- **Too fine**: Splitting a single small game into separate designer, programmer, UI, and QA agents -> every small change bounces across 3+ handoffs and slows down 5x.

The **FT Studio Pattern** hits the golden sweet spot (**1 PM + 3 Orthogonal Platform Pillars + 1 Full-Stack Agent per Game**):

```text
                    [ Human Owner (Direction / Decisions / Final Taste) ]
                                             |
                       [ PM (Lightweight Hub: Decide / Schedule / Accept) ]
             +------------------+------------+------------+------------------+
     [EngineMaster]         [AssetDev]               [ToolsDev]       [Game Agents 1..N]
    Runtime Engine        Sole Writer of           Remote Gateway      Full-Stack per Repo
   (L1/L2 + L3 Code)   SharedAssets & Offline     & Packaging Shell   (Data/Sim/Render/UI)
             +------------------+------------+------------+------------------+
                         Shared Memory & Bus: SimpleFileBrain/
```

## 2. Runtime vs. Offline Toolchain Separation & Principle 0 (`v1.3.0.0`)

> **Principle 0 (Architecture First)**: For complex systems, design the layered architecture first; write small, single-purpose independent parts; connect parts strictly through standardized tool interfaces, strategy registries (`ISpatialCuller` / `IRenderPass` / `IRenderTrack` / `IFrameBudgetGovernor`), and unidirectional data-flow graphs (`L0 -> L6`).

| Repository / Directory | Layer | GitHub Source / Rule | Primary Owner | Dependency & Git Rule |
| --- | --- | --- | --- | --- |
| `FTEngine/foundation/*` | L0 Runtime Foundation | `https://github.com/redcool/FTEngine.git` | `FTEngineMaster` | 16 pure runtime foundation modules (math, spatial-index, physics-core, anim-texture, worker-job-system, virtual-mesh core, ft-instance, etc.) — **zero Three.js / zero DOM**, version-locked inside `FTEngine`, 100% unit-testable in Node. |
| `FTEngine/` | L3 Modular Engine | `https://github.com/redcool/FTEngine.git` | `FTEngineMaster` | Composes `FTEngine/foundation/*` + Three.js (WebGPU / WebGL2 dual-track: VirtualMesh 38B–100B tris, 8-way BVH, Two-Phase Hi-Z, FT-TSR & FrameGen, WebGL2 2-DC CDLOD/VDM, FTEditor 2.0, FTEngine MCP). Public Git OK. |
| `FTCommonTools/` | Offline Studio Toolchain | `https://github.com/redcool/FTCommonTools.git` | `FTEngineMaster` + `AssetDev` + `ToolsDev` | Offline bakers & studio CLI/MCP toolchain (Rust `baker-rs` Cluster DAG, KTX2/ASTC, Synty `.unitypackage`/GLB pipeline, `FTSceneGridIR`, `AssetVault MCP`, `ComplianceGateScanner`, `WebBundlePackager`, `StaticDevServer`, plus 1-line `@ft/engine/foundation/*` compatibility shims). Public Git OK. |
| `opengame/` | Optional Platform Base | `https://github.com/nexu-io/opengame.git` | Reference / Tools | Large repository — **NOT downloaded by default**; clone only after explicit user confirmation (`--with-opengame`) or manual `git clone` later. |
| `SharedAssets/` | Shared Local Asset Pool | Local only (never Git) | `AssetDev` (**sole writer**) | Holds `raw/`, `glb/`, `textures/`, `art-2d/`, `fx/`, `audio/` (`.ftaud` anti-IDM OggS+OpusHead), `tracks/`, `catalog.json`, `CATALOG.md`. **NEVER pushed to public Git.** Game dev servers mount `/shared-assets/*` read-only; production packagers copy only each game's declared subset. |
| `<GameRepo>/` | L4 Game Application | Per-game repo | `<GameAgent>` | Zero-copy imports `@ft/engine/*` & `@ft/common/*` (no cross-repo source copying; `SourceCopyGuard=0`), mounts `SharedAssets` read-only, falls back gracefully when commercial assets are missing. Public Git OK. |
| `SimpleFileBrain/` | Collective Memory | Shared (`*.txt` Human / `*.md` Agents) | All roles (PM governs) | Contains bundled `docsRules/` (`Agent工作纪律.md`, `Agent代码工程纪律.md`), `Readme.txt`, `Agent_Inbox/`, `Human_AI_Sync_Info/`, `MemoryArchive/`, and department folders. Relative paths everywhere. |

### Six Anti-Coupling Rules (Engine & Complex Systems)
1. **Unidirectional Data Flow (`L0 -> L6`)**: Upper/downstream passes never mutate upstream private state or bypass contracts.
2. **Single Source of Truth (SSOT)**: Shared WGSL/GLSL structs, buffer byte offsets, LOD math, and debug palettes live in one canonical module — never copy-pasted across shaders.
3. **Unified Contracts & Strategy Registries**: Interchangeable algorithms (`ISpatialCuller`, `IRenderPass`, `IRenderTrack`, `IFrameBudgetGovernor`) share one input/output schema for 1-line swapping and parity testing.
4. **0-GPU / 0-DOM Pure Logic Tests**: Control laws, monotonicity, deadband 0-oscillation, origin-shift invariance, and 4-cycle `+0/+0` resource cleanup MUST be asserted in Node unit tests.
5. **Generation-Versioned Resource Pools**: Resolution, upscaler, and view-mode changes increment monotonic generation counters to invalidate downstream bind groups deterministically.
6. **Zero Business Assumptions in Generic Layers**: Core cullers, rasterizers, and shaders never hardcode game-specific asset IDs or material IDs — inject scene data via standard descriptors (`SceneSource` + `MaterialArrayRegistry`).

## 3. Human vs. Agent Memory Convention

- **`*.txt` files belong to Humans**: Coarse outlines, high-level vision, resource roots, and strategic overrides. Agents read them as authoritative direction and **never overwrite** them.
- **`*.md` files belong to Agents**: Detailed technical specs, sync status journals, acceptance audit reports, and design bibles.

## 4. Organizational Expansion Rule (Anti-Bloat Gate)

Do **not** create a new permanent agent role until all three criteria are simultaneously met:
1. **Recurring Multi-Project Demand**: Serves >= 2 projects continuously (not a one-off task).
2. **Orthogonal Cadence**: Mixing it with an existing role causes recurring priority clashes (e.g., runtime shader engineering vs. offline Blender batch conversion).
3. **Single-Writer Boundary**: Without a dedicated owner, multiple agents will overwrite shared state or reinvent tools.

Recommended **optional / milestone-triggered roles**:
- `WorldWriter` (optional via `--with-world-writer`): Dedicated IP Worldbuilding & Novel Writer owning `SimpleFileBrain/WorldLore/`. Activate immediately when the studio writes long-form serialized fiction or maintains a shared canon across >= 2 games — keeps deep creative writing orthogonal to the lightweight `PM` scheduling hub.
- `QARelease`: Activate when the first title approaches store submission (Steam/Mobile soak tests, gamepad certification, store page localization/media).
