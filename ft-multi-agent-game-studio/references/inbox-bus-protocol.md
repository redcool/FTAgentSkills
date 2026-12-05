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
