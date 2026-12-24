# File-Based Agent Inbox Bus Protocol (`SimpleFileBrain/Agent_Inbox/`)

## 1. Why a Markdown File Bus?

- Works offline with zero database or broker dependencies.
- Natively readable and editable by humans, desktop IDE agents, CLI agents, and heterogeneous runtimes (Antigravity, Claude Code, Codex, DSH, etc.).
- Easily parsed by lightweight mobile/web control gateways (`bus.js`) for one-click human approval.

## 2. Directory Layout

```text
SimpleFileBrain/Agent_Inbox/
├── README.md              # Protocol contract & role-ID table
├── board.md               # Global 1-page dashboard maintained by PM
├── inbox-PM.md            # Intake for acceptance requests, blockers, & escalations
├── inbox-EngineMaster.md
├── inbox-AssetDev.md
├── inbox-ToolsDev.md
└── inbox-<GameId>.md      # One inbox per game project
```

## 3. Standard Work-Order Block (Machine + Human Parseable)

Append to the end of `inbox-<TargetRoleId>.md`:

```markdown
### [PENDING] T-YYYYMMDD-NNN | Concise one-line ticket title
- **from**: PM
- **to**: EngineMaster
- **priority**: P0
- **created**: 2026-12-05 09:00
- **ref**: `Engine/box-render/`, `SimpleFileBrain/ProjectManager/spec.md`
- **detail**: Clear scope, constraints, and why this matters.
- **acceptance**: Objective pass/fail tests (unit test count, browser 0-error check, doc sync).
- **reply**: (Filled by assignee upon completion or rejection)
```

## 4. State Transitions

| State | Meaning | Who Sets It |
| --- | --- | --- |
| `PENDING` | Submitted; awaiting PM/human review or approval | Any agent |
| `DISPATCHED` | Approved and scheduled for execution | Human or PM (with human approval) |
| `DONE` | Completed, self-tested, `reply` filled, sync log updated | Assignee |
| `REJECTED` | Deferred, cancelled, or transferred to another role (explain in `reply`) | Human or PM |

## 5. Three Anti-Loop & Anti-Conflict Redlines

1. **No Autonomous Mesh Loops**: An execution agent only submits `[PENDING]` tickets and stops. Downstream execution is triggered only after PM/Human approval (`[DISPATCHED]`).
2. **No Cross-Repo Trespassing**: Agents never directly edit another role's repository. Deliver contracts or requests via `inbox-*.md`.
3. **Read-on-Start, Report-on-Finish**: Every agent checks its own `inbox-<RoleId>.md` at session start, updates `[DONE]` + `reply` upon completion, updates `Human_AI_Sync_Info/AgentSync-<RoleId>.md`, and submits an acceptance ticket to `inbox-PM.md` for milestone deliveries.

## 6. Timed Conditional Wait & Auto-Wake (`scripts/wait-and-wake.mjs`)

When chaining waves or waiting for a busy slot / ticket / artifact / clean Git tree without blocking an agent turn, use the zero-dependency timed watcher (`--interval 5` seconds default, `--max-wait 300` seconds = 5 min default):

```bash
# Wait until a slot is idle (and/or ticket is [DONE], file exists, repo is clean), then start auto-driver
node ./scripts/wait-and-wake.mjs --target <studio_root> \
  --wait-slot-idle core --wait-ticket-done T-YYYYMMDD-NNN \
  --action start-driver --project core --tickets T-NEXT-001 --mode night --max-conc 2 --detached

# Or wake a specific role via notify-agent.mjs when conditions are met (supports --dry-run)
node ./scripts/wait-and-wake.mjs --target <studio_root> \
  --wait-file <relative-artifact> --wait-git-clean <repo-dir> \
  --action wake-agent --role PM_Ops --tickets T-YYYYMMDD-NNN --on-timeout-inbox SimpleFileBrain/Agent_Inbox/inbox-PM_Ops.md --detached

# Inspect active/historical watches or cancel a running detached watch
node ./scripts/wait-and-wake.mjs --target <studio_root> --list
node ./scripts/wait-and-wake.mjs --target <studio_root> --cancel <watchId>
```

- State files are stored under `<studio_root>/SimpleFileBrain/Agent_Inbox/tmp/wait-and-wake/` (auto-ignored via `SimpleFileBrain/.gitignore`).
- Timeout safely exits non-zero with `status: "TIMEOUT"` (zero zombie processes) and optionally appends an idempotent `[INFO]` reminder to `--on-timeout-inbox`.

## 7. Batch-Spawning DSH Role Sessions (`scripts/spawn-dsh-sessions.mjs`)

Aligned with `scripts/spawn-studio-sessions.mjs` (Antigravity), `scripts/spawn-dsh-sessions.mjs` reads DSH-platform roles from `SimpleFileBrain/Agent_Inbox/README.md` or `<Project>/SimpleFileBrain/Agent_Inbox/README.md` and creates deduplicated, visible `standard` sessions via local `dsh web` native RPC (`workspace/create` -> `session/list` -> `session/create` -> `session/rename`, plus optional `session/selectModel` / `session/prompt`):

```bash
# Dry-run deduplication preview for a DSH game pod (zero side effects)
node ./scripts/spawn-dsh-sessions.mjs --target <studio_root> --project FeiTuCart --dry-run

# Create idle shells for missing DSH roles (0 token cost; pass --start RoleA or --start-all to send onboarding prompts)
node ./scripts/spawn-dsh-sessions.mjs --target <studio_root> --project FeiTuCart

# Full-DSH studio (include all platform rows) with explicit model selection
node ./scripts/spawn-dsh-sessions.mjs --target <studio_root> --all-platforms --model <provider::model>
```

- Automatically resolves `dsh_token.txt` from `--dsh-token`, `DSH_PROXY_DSH_TOKEN`, `--dsh-token-file`, or `<studio_root>/dsh-remote/proxy/dsh_token.txt`.
- Gracefully degrades to `mode: "manual-fallback"` JSON prompt sheets if `dsh web` is offline or unauthenticated.
