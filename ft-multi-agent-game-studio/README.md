# FT Multi-Agent Game Studio (`ft-multi-agent-game-studio`)

> A lean, production-tested Agent Skill & zero-dependency bootstrap toolkit for spinning up an **FT-style Multi-Agent Game Studio** with `SimpleFileBrain` (bundled `docsRules/` + `Readme.txt` + `Agent_Inbox/`), `FTEngine`, `FTCommonTools`, local `SharedAssets/`, and opt-in `opengame`.

[中文文档](./README_cn.md) · [Skill Runbook](./SKILL.md)

---

## 🔗 Referenced Open-Source Repositories

| Directory / Tool | GitHub Repository | Description | Default Behavior |
| --- | --- | --- | --- |
| `FTEngine` | https://github.com/redcool/FTEngine.git | L3 modular Three.js (WebGL2 / WebGPU) engine components | Cloned by default |
| `FTCommonTools` | https://github.com/redcool/FTCommonTools.git | L1 / L2 zero-coupling pure logic bricks & offline asset pipelines | Cloned by default |
| `FTAgentSkills` | https://github.com/redcool/FTAgentSkills.git | Studio workflow & specialized Agent Skills repository | Optional clone |
| `dsh-remote` | https://github.com/redcool/dsh-remote-ngrok.git | Remote mobile/Web hub (`/hub`, `/ag`), Inbox Bus UI & Bounded Auto-Driver | Optional clone (remote control gateway) |
| `Forma` | https://github.com/wrong-nebula/forma.git | Pure-Rust headless hard-surface 3D modeling (`GPL-3.0`: **offline `.glb` production by `AssetDev` only — NEVER embed in runtime!**) | Optional shallow clone (`--depth 1`) |
| `opengame` | https://github.com/nexu-io/opengame.git | OpenGame template & playtest platform (large repo) | **Skipped by default**; pass `--with-opengame` after confirmation or pull manually later |
| `SimpleMCPServer` | https://github.com/redcool/SimpleMCPServer | Upstream reference for bundled `docsRules/` engineering & work discipline | Reference only |

---

## 🗂️ Generated `new_studio` Structure

```text
new_studio/
├── SimpleFileBrain/                  # Mirrors FT Studio collective memory layout
│   ├── Readme.txt                    # Bundled human-AI symbiosis manual
│   ├── 人机共享.txt                   # Human anchor: workspace & GitHub repo links
│   ├── 工作室工程目录架构.txt          # Human anchor: studio outline
│   ├── 常用资源.md                    # Shared repos & asset reference index
│   ├── docsRules/                    # Bundled full rules (Agent工作纪律.md + Agent代码工程纪律.md)
│   ├── Agent_Inbox/                  # README.md + board.md + inbox-<RoleId>.md
│   ├── Human_AI_Sync_Info/           # Tier-1 short-term working memory (overwrite-refresh)
│   ├── MemoryArchive/                # Tier-2 daily snapshots (daily/) + Tier-3 weekly digests (weekly/)
│   ├── ProjectManager/               # PM schedules, plans & acceptance audits
│   ├── EngineDev/                    # Engine roadmaps
│   ├── AssetDev/                     # Asset pipeline specs
│   └── WorldLore/                    # (Optional --with-world-writer) IP canon & novel drafts
├── FTEngine/                         # https://github.com/redcool/FTEngine.git
├── FTCommonTools/                    # https://github.com/redcool/FTCommonTools.git
├── SharedAssets/                     # Local-only shared asset pool (never a Git repo)
├── opengame/                         # (Optional, large) https://github.com/nexu-io/opengame.git
└── <GameA>/, <GameB>/ ...            # Optional L4 full-stack game repositories
```

---

## 📦 Skill Package Contents

```text
ft-multi-agent-game-studio/
├── SKILL.md                               # Agent Skill entrypoint (YAML frontmatter + runbook)
├── README.md                              # English overview (this file)
├── README_cn.md                           # Chinese overview
├── LICENSE                                # MIT License
├── templates/
│   └── SimpleFileBrain/
│       ├── Readme.txt                     # Human-AI symbiosis guide
│       └── docsRules/
│           ├── Agent工作纪律.md            # Complete studio work discipline
│           └── Agent代码工程纪律.md        # Complete engineering discipline
├── scripts/
│   ├── bootstrap-studio.mjs               # Zero-dependency Node 18+ studio bootstrap CLI
│   ├── spawn-studio-sessions.mjs          # One-command batch session launcher (AG ConversationService + fallback)
│   ├── notify-agent.mjs                   # Wave-style cross-agent wake notifier (write .md -> wake target via agy)
│   └── archive-daily-memory.mjs           # Zero-token SHA-256 incremental daily memory archiver
└── references/
    ├── architecture-and-roles.md          # L1/L2/L3/L4 layering, memory rules & anti-bloat gate
    ├── inbox-bus-protocol.md              # File-based ticket bus (PENDING/DISPATCHED/DONE/REJECTED)
    └── prompt-pack.md                     # Copy-paste onboarding prompts for every role
```

---

## 🚀 Quick Start

### 1. Install as an Agent Skill
Copy this folder into any workspace's `.agents/skills/` or global `~/.agents/skills/`:

```bash
cp -r ft-multi-agent-game-studio ~/.agents/skills/
```

Compatible with **Antigravity**, **Claude Code**, **OpenCode**, **Codex**, and any agent supporting standard `SKILL.md` discovery.

### 2. Bootstrap a New Studio (Node.js 18+, zero npm dependencies)

```bash
# Preview planned files and repo clones without writing
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA,GameB --dry-run

# Create new_studio (bundles SimpleFileBrain + clones FTEngine & FTCommonTools; skips large opengame)
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA,GameB --init-git

# Optional: include dedicated WorldWriter agent (--with-world-writer) or confirm cloning opengame (--with-opengame)
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --games GameA --with-world-writer --with-opengame

# Offline mode (skip git clone and emit placeholder READMEs with manual clone commands)
node scripts/bootstrap-studio.mjs --target ./new_studio --studio MyStudio --skip-clone
```

### 3. Batch-Spawn All Studio Agent Sessions (One Command)

```bash
# Preview planned role sessions
node scripts/spawn-studio-sessions.mjs --target ./new_studio --dry-run

# Create titled, deduplicated idle sessions for every role in Antigravity (zero quota burst)
node scripts/spawn-studio-sessions.mjs --target ./new_studio

# Or create and immediately start specific roles (e.g., QA / AssetDev / FTEngineMaster)
node scripts/spawn-studio-sessions.mjs --target ./new_studio --start FTEngineMaster,AssetDev,QA --model pro
```
*(Outside Antigravity, the script automatically prints copy-paste onboarding prompts for every role.)*

## License

[MIT](./LICENSE)
