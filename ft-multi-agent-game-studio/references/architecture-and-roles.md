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

## 2. Three-Layer Code & Asset Separation

| Repository / Directory | Layer | GitHub Source / Rule | Primary Owner | Dependency & Git Rule |
| --- | --- | --- | --- | --- |
| `FTCommonTools/` | L1 / L2 Parts Bin | `https://github.com/redcool/FTCommonTools.git` | `FTEngineMaster` (runtime) + `AssetDev` (offline CLI) | Strict zero cross-module `import`, zero rendering-engine lock-in, pure logic unit-testable in Node. Public Git OK. |
| `FTEngine/` | L3 Engine Components | `https://github.com/redcool/FTEngine.git` | `FTEngineMaster` | Composes `FTCommonTools` bricks + rendering engine (Three.js WebGL2/WebGPU) into ready-to-use subsystems (`box-render`, `world-host`, `character-rig`, `camera-rig`). Public Git OK. |
| `opengame/` | Optional Platform Base | `https://github.com/nexu-io/opengame.git` | Reference / Tools | Large repository — **NOT downloaded by default**; clone only after explicit user confirmation (`--with-opengame`) or manual `git clone` later. |
| `SharedAssets/` | Shared Local Asset Pool | Local only (never Git) | `AssetDev` (**sole writer**) | Holds `raw/`, `glb/`, `textures/`, `audio/`, `catalog.json`, `CATALOG.md`. **NEVER pushed to public Git.** Game dev servers mount `/shared-assets/*` read-only; production packagers copy only each game's declared subset. |
| `<GameRepo>/` | L4 Game Application | Per-game repo | `<GameAgent>` | Syncs runtime modules into `vendor/`, mounts `SharedAssets` read-only, falls back to procedural geometry when commercial assets are missing. Public Git OK. |
| `SimpleFileBrain/` | Collective Memory | Shared (`*.txt` Human / `*.md` Agents) | All roles (PM governs) | Contains bundled `docsRules/` (`Agent工作纪律.md`, `Agent代码工程纪律.md`), `Readme.txt`, `Agent_Inbox/`, `Human_AI_Sync_Info/`, and department folders. Relative paths everywhere. |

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
