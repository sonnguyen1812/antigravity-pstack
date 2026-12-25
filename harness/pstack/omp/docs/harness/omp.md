# pstack in omp

This plugin is a native omp (oh-my-pi) port of `cursor/plugins/pstack`. Its core skills,
playbooks, and bundled agents use omp tools, paths, and model roles directly.

Use this reference for omp conventions and as a fallback mapping whenever a synced upstream
skill mentions a Cursor name or edge case. `<pstack>` means the installed plugin root
(`~/.omp/plugins/node_modules/pstack`, a local checkout, or the marketplace cache). Never
pass a field or value an omp tool schema rejects.

## Tools

| Cursor / Antigravity | omp |
| --- | --- |
| `Task`, `invoke_subagent` | `task` tool. `task.batch` defaults to `true`, so the wire schema is `{ context, tasks[] }` even for one spawn (`agent`, `task`, `solutionSpace`, optional `name`, `isolated`, `model`, `effort`, `outputSchema`); the flat form is a runtime fallback or primary only when `task.batch: false`. Spawns run in the background by default and deliver their result; use `wait` to block on them. `lsp` inside subagents requires `task.enableLsp: true` (default `false`). |
| `AskQuestion`, `ask_question` | `ask` tool. It renders one HTML `<form>`; in headless runs the tool is absent, so ask in plain text or follow the autonomous-run rules. |
| todolist, `update_steps`, `update_focus` | `todo` tool (`op: init|start|done|drop|append|view`, `list` of `{phase, items}`, `task`, `phase`). Keep the playbook's steps verbatim as items. `todo` never takes a turn alone: emit it beside the next real tool call. No `update_focus`; the HUD and `todo.view` show the list. |
| Run another pstack skill (`/name` or "the **name** skill") | Read `skill://<name>` (or `skill://<name>/SKILL.md`) and follow it. `/skill:<name>` is omp's native skill command; this plugin's extension also registers short `/name` commands for non-principle skills (`/poteto-mode`, `/how`, `/swarm`, `/pstack-swarm`, ...). Reach `principle-*` skills via `skill://principle-<name>` or `/skill:principle-<name>` rather than top-level `/principle-*` commands. Skills hidden with `disable-model-invocation: true` stay readable through `skill://` and callable through `/skill:<name>` and the extension commands. |
| `/loop` | omp's `/loop` mode (`/loop <count|duration> [--while|--until '<cmd>'] [prompt]`), or a `bash` background job (`cmd &`, then `wait` or `proc://<id>`). |
| `/goal` | omp's `/goal` mode (`/goal set <objective>`, `/goal show|pause|resume|drop|budget`) and `omp --goal`. |
| `schedule` (Antigravity timer/cron) | omp's `/schedule` (`/schedule <when> <prompt>`, `/schedule list`, `/schedule cancel <id>|all`) for delayed prompts, plus `/loop` for bounded repetition. A background `bash` watcher or a `task` watcher can wake you on an event. |
| `control-ui`, Antigravity `browser` subagent | omp's `eval` prelude: `const tab = await browser.open({ name, url })`, `tab.run(...)`, `tab.screenshot()`, DOM, console, and network helpers (`help://eval/browser`). `computer` drives native desktop windows (`computer.enabled` off by default). `/browser` installs or syncs omp's Chrome relay; it is not a UI driver. |
| `control-cli`, `run_command`, `manage_task` | `bash` tool (`pty: true` for interactive/TUI; `cmd &` returns a `proc://` ID; `wait` blocks; `proc://<id>/kill` cancels; `o2ctl services ...` for supervised servers). |
| `Grep`, `Glob` | omp's native `grep`, `glob`, `find`, and `ast_grep` tools. `grep` and `glob` cover the filesystem; `find` is semantic search; `ast_grep`/`ast_edit` handle syntax. |
| `create-skill`, `agy-customizations`, `writing-for-agents` | omp skills authoring: write `SKILL.md` with `name` and `description` frontmatter under `.omp/skills/<name>/` (project), `~/.omp/agent/skills/<name>/` (user), or a plugin's `skills/`. `manage_skill` (when enabled) can create, update, or delete managed skills. `disable-model-invocation: true` hides a skill from the model catalogue while keeping `skill://` and `/skill:` access. |

### Subagent fields

| Cursor / Antigravity | omp |
| --- | --- |
| `TypeName: "poteto-agent"`, `subagent_type: "poteto-agent"` | `agent: "poteto-agent"` on a `task` item. Other shipped agents: `pstack-judge` (read-only judgment, prose, cross-judge), `pstack-panel` (arena and interrogation seats), `pstack-cross-judge` (read-only arena judge), `pstack-worker` (swarm workers), `comment-sicko` (comment review). Bundled omp agents `scout`, `reviewer`, `security-reviewer`, `task`, and `sonic` remain available. |
| `TypeName: "research"`, `readonly: true` | Primary read-only agents: `pstack-judge` or `pstack-cross-judge`; bundled `scout` is fast and read-only. These agents have read/search/web/lsp/ast_grep but no edit, write, or bash. MCP tools remain additive. |
| `TypeName: "self"`, `generalPurpose` | `agent: "task"` (bundled general-purpose) or omit `agent` on an unrestricted `task` spawn. Never substitute `task` for `poteto-agent` on `/poteto-mode` delegates. |
| `Workspace: "branch"` or `"share"` | `isolated: true` on the `task` item (available when `task.isolation.enabled: true` and plan mode is off; omp uses ovnfs when installed, otherwise its isolation backend). If isolation is unavailable, create a worktree with `git worktree add` or `omp worktree add` (or `ovnfs new`) and pass its path in the brief. |
| `Workspace: "inherit"`, `environment: "local"` | Omit `isolated`; the child shares the parent checkout. |
| `run_in_background: true` | Omit. `task` spawns background jobs by default and delivers results; `wait` blocks on them. A blocking item runs inline only when the agent declares `blocking: true`. |
| `send_message` | `write agent://<id>` with the message as content. `agent://<id>` reads completed output; `history://<id>` reads a concise transcript; `proc://<jobId>/kill` cancels; `/agents` opens the live Agent Hub. |
| `manage_subagents` | `/agents` (Agent Hub) or `wait` plus `proc://<id>` / `proc://<jobId>/kill`; `write agent://<id>` revives a parked agent when needed. |
| `define_subagent` (transient) | No transient definition tool. Use `agent: "task"` with a full brief, or write a project agent in `.omp/agents/<name>.md` or a user agent in `~/.omp/agent/agents/<name>.md`. |
| `run_workflow` | Batched `task` calls, or `eval`'s `agent()` and `workpool()` helpers (`help://eval/agents`). |
| `Model` (Cursor slug or Antigravity tier) | omp model roles through `modelRoles` in `~/.omp/agent/config.yml` (written by `/setup-pstack`) and agent frontmatter `model: "@pstack-..."`. Never pass a Cursor slug or an Antigravity tier as a model. Per-item `model` on `task` items requires `task.perCallModel: on` and one exact `provider/model-id[:level]` selector. |
| `resume` | Spawn a fresh agent with the prior report, branch, and directives. Reuse an existing agent with `write agent://<id>` only when its live state (checkout, uncommitted work, running process) is costly to move. |
| `file_attachments` | Absolute paths in the `task` brief or in the shared `context` string. |

## Models and `/setup-pstack`

pstack role names map to omp custom chat roles and shipped agents:

| pstack role | omp `modelRoles` key | agent |
| --- | --- | --- |
| `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb` | `pstack-code` | `poteto-agent` |
| `judgment and prose` | `pstack-judgment` | `pstack-judge` |
| `arena runners`, `interrogate reviewers` | `pstack-panel` (comma-separated list; each entry is one seat) | `pstack-panel` |
| `arena cross-judge pool` | `pstack-cross-judge` (comma-separated list) | `pstack-cross-judge` |
| `pstack-swarm workers` | `pstack-swarm` | `pstack-worker` |

- `/setup-pstack` merges these keys into `modelRoles` in `~/.omp/agent/config.yml` using
  `omp config get modelRoles` and `omp config set modelRoles '<json>'`, preserving existing
  roles. It also sets `task.perCallModel: on` and `task.isolation.enabled: true` so
  multi-model panels and isolated parallel writers work. To make a role inherit the active
  session model, remove its `pstack-*` key (or choose the `inherit` preset); omp then falls
  back to the parent session model.
- `pstack-panel` and `pstack-cross-judge` values are comma-separated exact selectors; a
  list length sets the panel size. With `task.perCallModel: off`, comma-separated
  `pstack-panel` acts as a fallback chain (always picking the first available model); with
  `task.perCallModel: on`, every model listed in `pstack-panel` is granted for per-item
  `model` selection unless narrowed by `task.perCallModelAllow`. The extension appends the
  live `pstack-*` roles to every pstack skill prompt it invokes (including native
  `/skill:<name>` calls), so the agent sees the current selectors.
- `pstack-code` covers pstack's four code roles because omp routes models per agent, and all
  four share the same budget tier in every preset. To give one playbook its own model, add
  a separate agent in `agents/` with its own role alias.
- Each agent's `model` lists only its `@pstack-*` role. If `/setup-pstack` has not run, the
  role does not resolve and omp falls back to the parent session model.

## Paths and install

| Cursor / Antigravity | omp |
| --- | --- |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json`, `~/.gemini/config/plugins/pstack/` | omp plugin installs: `~/.omp/plugins/node_modules/pstack` (linked, installed, or marketplace), a local checkout, or the marketplace cache. Manifest is `package.json` with `"omp": { "extensions": ["./extensions/index.ts"] }`. This plugin deliberately has no root `plugin.json`: the Agent Plugins 1.0.0 validator rejects pstack's `disable-model-invocation` frontmatter and switches skills and MCP to its closed format. Install with `omp plugin link <path-to-harness/pstack/omp>` (local) or `omp plugin marketplace add <repo>` plus `omp plugin install pstack@pstack-omp` (published). |
| `.cursor/skills/`, `~/.cursor/skills/`, `.agents/skills/` | `.omp/skills/<name>/SKILL.md` (project), `~/.omp/agent/skills/<name>/SKILL.md` (user). Plugin skills live in `<pstack>/skills/`. |
| `.cursor/rules/*.mdc`, Antigravity `rules/*.md` | omp rules: `.omp/rules/*.{md,mdc}` (project), `~/.omp/agent/rules/*.{md,mdc}` (user), plus `RULES.md` and `AGENTS.md`. Projected model choices live in `config.yml` `modelRoles`, not in a rule file. |
| Project / global instructions | `AGENTS.md` and `RULES.md` (project and `.omp/AGENTS.md`), `~/.omp/agent/AGENTS.md` and `RULES.md` (user). |
| `agents/*.md` | `.omp/agents/<name>.md` (project), `~/.omp/agent/agents/<name>.md` (user), or `<pstack>/agents/<name>.md` (plugin). Frontmatter is the omp/19.8.14 task-agent schema (`name`, `description`, `tools`, `spawns`, `model`, `thinkingLevel`/`thinking`, `autoloadSkills`, `skills`, `mcp`, `readSummarize`, `memory`, `blocking`, `structured`, `prewalk`, `advisor`, `output`). |
| Embedded harness docs | `omp://` lists embedded harness docs and `omp://<file>.md` reads one; avoid reading `omp://` unless asked. |
| Cursor transcripts `~/.cursor/projects/<slug>/agent-transcripts/`, Antigravity brain logs | omp sessions: `~/.omp/agent/sessions/<project-dir>/<timestamp>_<uuid>.jsonl`, indexed by `session://` (bare lists recent sessions for this project; `session://<id>` reads one). A subagent transcript is `<parent-session-dir>/<agentId>.jsonl`, readable through `history://<id>`. `worktree-audit.sh` reads `${OMP_SESSIONS_DIR:-$HOME/.omp/agent/sessions}`. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when present locally. Read the local copy; give the user the URL only when they need a link. |
| Scratch files / reports | Workspace scratch (gitignored) or `local://` artifacts; session artifacts live beside the session JSONL. |

## Cursor- and Antigravity-only features

omp has no Cursor Automations, Bugbot, Cursor cloud agents, Antigravity swarm board, or
dedicated browser subagent. When a step needs one, write one line in your reply —
`Skipped in omp: <step>. <reason>.` — and continue to the next step without stopping,
asking, or retrying. If a later step needs the value the skipped step would have produced,
leave a placeholder and name it in that line.

| Cursor / Antigravity | omp |
| --- | --- |
| Cursor Automations (`routines`, `update_state`, `api2.cursor.sh/automations` webhooks, routine wakes, `SendToUser` secret requests) | Skip with the line. Upstream `automations/benny/` and `skills/make-bot-ui/SKILL.md` are omitted from this omp bundle. Use `/schedule` or `/loop` for recurring local prompts, not Cursor routines. |
| Bugbot | Triage Bugbot comments as ordinary GitHub review threads with `gh` (the Babysit playbook and `references/bugbot-triage.md`). Skip steps that start, wait for, or configure Bugbot. |
| Cursor cloud agents / Antigravity `Workspace: "branch"` | Use `isolated: true` on a `task` item (with `task.isolation.enabled: true`) or a fresh git worktree or ovnfs checkout. Skip steps that need the cloud dashboard or its machine. |
| Antigravity `/swarm` board and `swarm` tool | Use the `swarm` skill (`/swarm`, also aliased as `/pstack-swarm`) with `pstack-worker` tasks, or batched `task` and `eval workpool()`. Never rely on a native swarm board. |
| Antigravity `browser` subagent / Cursor `control-ui` | Use `eval` `browser` helpers (`browser.open`, `tab.run`, screenshots) or `computer` for native desktop windows; CLI and TUI proof uses `bash` (`pty: true` when needed). |
| Antigravity `agy-customizations` / `writing-for-agents` | Use omp skill authoring docs and `manage_skill`, or write `SKILL.md` files directly. |
| Built-in PR tool, Graphite | Use `gh` (or `origin pr` when available) as the playbooks already specify. Never require Graphite. |
