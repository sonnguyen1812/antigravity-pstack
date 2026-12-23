# pstack in Antigravity

pstack skills in `pstack/` use Cursor names, while the native Antigravity bundle at `harness/pstack/antigravity/` already adapts core skills, playbooks, and bundled agents (`poteto-agent`, `comment-sicko`) to Antigravity tools and paths. In Google Antigravity (CLI `agy`, Antigravity App, and Antigravity IDE), read this file once per session to map any Cursor name or edge case with the tables below. `<pstack>` means the installed plugin root (`~/.gemini/config/plugins/pstack/` or `<workspace>/.agents/plugins/pstack/`). If a Cursor field has no row, drop it and say so. Never pass a field or value an Antigravity tool schema rejects.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent` with `TypeName`, `Role`, `Prompt`, and optional `Model` and `Workspace`. Use `send_message` to message an active or idle subagent, `manage_subagents` to list or kill subagents, `define_subagent` for transient subagents, and `run_workflow` for large code-orchestrated fan-outs. |
| `AskQuestion` | `ask_question`. In headless `agy -p` mode it is absent, so ask in plain text or follow `autonomous-run` rules. |
| Open a todolist, or copy steps into the todolist tool | `update_steps` (3 to 12 short imperative steps) and `update_focus` for live status. If a playbook checklist has more than 12 items or needs verbatim step tracking, keep the full checklist in your reply or a scratch file as well. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` on `<pstack>/skills/<name>/SKILL.md` and follow it. Use `/pstack-swarm` instead of `/swarm` (Antigravity reserves `/swarm` for its built-in swarm command). |
| `/loop` | `schedule` (`DurationSeconds` for a one-shot timer or `CronExpression` for a recurring cron) or the `/schedule` slash command. |
| `control-ui` | Built-in `browser` subagent (`/browser`) for live web UI verification, screenshots, and console/network inspection. |
| `control-cli` | `run_command` (with `manage_task` to inspect, send input to, or stop background tasks). |
| `create-skill` | Built-in `agy-customizations` skill. |
| `Grep`, `Glob` | `run_command` with `rg` / `fd` (or `codegraph` when the workspace has a `.codegraph/` index). |

## Agents and subagent fields

| Cursor | Antigravity |
| --- | --- |
| `poteto-agent` | Native bundled agent (`agents/poteto-agent.md`, `mainAgent: true`, `subagent: true`, `model: inherit`, `commandExecutionPolicy: sandbox`, 15 native tools + inherited MCP/customizations). Spawn as a delegate with `invoke_subagent(TypeName: "poteto-agent")`, or select as `mainAgent` via `agy --agent poteto-agent`, `/agents`, or the Agent Picker. |
| `comment-sicko` | Native bundled agent (`agents/comment-sicko.md`, `mainAgent: false`, `subagent: true`, `model: inherit`, `commandExecutionPolicy: sandbox`, scoped to `[read_file, edit_file, run_command, send_message]`). |
| `subagent_type: generalPurpose` | `TypeName: "self"`. Never substitute `self` for `poteto-agent` on `/poteto-mode` delegates. |
| `readonly: true` | `TypeName: "research"` (read-only sandbox, no network). If read-only work needs shell, network, or MCP access, use `TypeName: "self"`, instruct it not to edit files, and verify `git status` afterward. |
| `readonly: false` | `TypeName: "poteto-agent"` (for `/poteto-mode` delegates) or `TypeName: "self"`. |
| `environment: "cloud"` | `Workspace: "branch"` (isolated clone) or `Workspace: "share"` (isolated working copy sharing repository storage). |
| `environment: "local"` | `Workspace: "inherit"` (default). |
| `cloud_base_branch: <b>` | Set `Workspace` to `"branch"` or `"share"` and instruct the subagent to check out `<b>` first. |
| `run_in_background: true` | Omit. `invoke_subagent` always runs asynchronously and delivers completion messages automatically when you stop calling tools. |
| `resume` | `send_message` with the existing subagent's `conversationId` when continuing the same work; otherwise spawn a fresh `poteto-agent` with the prior findings. |
| `file_attachments` | Pass absolute file paths in `Prompt` (or stage files under `<appDataDir>/brain/<conversation-id>/browser_sandbox/` when delegating to `browser`). |

**Built-in `swarm` guardrail.** Never call Antigravity's `swarm` tool (`add`, `title`, `status`, `models`) on your own unless the user explicitly invoked `/swarm` or the conversation already has an active swarm. Do not list `swarm` in custom agent `tools:` frontmatter; Antigravity's runtime tool registry rejects `tool "swarm" not found in registry` during executor construction. Use `invoke_subagent` (or `run_workflow` for scripted fan-outs) for standard delegation.

**Custom `mainAgent` note.** Antigravity mounts built-in slash commands (`/goal`, `/plan`, `/grill-me`, `/boost`, `/swarm`, `/teamwork`, `/compact`, `/learn`, `/schedule`, `/browser`, `/btw`) and built-in skills (`/agy-customizations`, `/antigravity-guide`, `/plugin`, `run-workflow`, etc.) only on the Default Agent. If you need those built-in commands alongside `pstack`, keep the Default Agent as your `mainAgent` and chain commands such as `/goal /poteto-mode <task>`.

## Models

| Cursor | Antigravity |
| --- | --- |
| Cursor model slugs (`claude-opus-5-5-xhigh-fast`, `gemini-4-neon-xhigh`, etc.) | `invoke_subagent`, `run_workflow`, and `agents/*.md` (`model:`) accept only four tier aliases: `pro`, `flash`, `flash_lite` (underscore, never `flash-lite`), and `inherit`. Passing raw model IDs or Cursor slugs fails validation (`Invalid model tier ...`). |
| Multi-vendor panel models (`/arena`, `/interrogate`) | Inside an active `/swarm` session, explicit model picker names from `agy models` can be configured via an optional `swarm panel models: <model-1>, <model-2>, ...` line in `~/.gemini/config/rules/pstack-models.md`. Outside `/swarm`, panels use `invoke_subagent` tiers. |
| `auto` or `inherit-parent` | `inherit` (or omit `Model`). |
| `~/.cursor/rules/pstack-models.mdc` | `~/.gemini/config/rules/pstack-models.md` with YAML frontmatter `trigger: always_on`. Antigravity loads it automatically into every new session. |

## setup-pstack

Antigravity loads `always_on` rules from `~/.gemini/config/rules/` into every new session, so `/setup-pstack` writes its model-tier configuration there:

- **Detect.** `invoke_subagent` uses the four model tiers (`pro`, `flash`, `flash_lite`, `inherit`). Optionally list available picker models via `agy models` when configuring `/swarm` multi-model panels.
- **Defaults (`large` budget).** Code, prose, judgment, and review panels default to `pro`; `pstack-swarm workers` defaults to `flash`. `medium` lowers routine roles toward `flash` and `small` shifts further to `flash` and `flash_lite`.
- **Write.** Write `~/.gemini/config/rules/pstack-models.md` with YAML frontmatter `trigger: always_on`, the `# budget:` line, and one line per role. Overwrite the file cleanly; never place role lines in `GEMINI.md` or `AGENTS.md`.

## Paths

| Cursor | Antigravity |
| --- | --- |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/pstack/` (global) or `.agents/plugins/pstack/` (workspace), with root `plugin.json` (`$schema: "https://antigravity.google/schemas/v1/plugin.json"`). |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/` (workspace), `~/.gemini/config/skills/` (global). |
| `.cursor/rules/*.mdc` | `.agents/rules/*.md` (workspace), `~/.gemini/config/rules/*.md` (global) with YAML frontmatter (`trigger: always_on`, `model_decision`, `glob`, or `manual`). Antigravity ignores `.mdc` files. |
| Project / global instructions | `GEMINI.md` or `AGENTS.md` (workspace); `~/.gemini/GEMINI.md` or `~/.gemini/config/AGENTS.md` (global). |
| Custom subagents (`agents/*.md`) | `.agents/agents/<name>.md` (workspace), `~/.gemini/config/agents/<name>.md` (global), or `<pstack>/agents/<name>.md` (plugin). |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when present locally. Read the local copy instead of fetching remote files; give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (compact) and `transcript_full.jsonl` (full), where `<appDataDir>` is `~/.gemini/antigravity` (App/IDE) or `~/.gemini/antigravity-cli` (CLI). `worktree-audit.sh` reads `${ANTIGRAVITY_BRAIN_DIR:-$HOME/.gemini/antigravity/brain}`. |
| Scratch files / reports | `<appDataDir>/brain/<conversation-id>/` (and `scratch/` for temporary scripts and intermediate output). |

## Cursor-only features

Antigravity has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, write one line in your reply: `Skipped in Antigravity: <step>. <reason>.`, then continue to the next step without stopping, asking, or retrying. If a later step needs a value the skipped step would have produced, leave a placeholder and name it in that line.

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations (`routines`, `update_state`, `api2.cursor.sh/automations` webhooks, routine wakes, `SendToUser` secret requests) | Skip with the line. Upstream `automations/benny/` and `skills/make-bot-ui/SKILL.md` (Grok Bot webhook UI built on `update_state` routines) are intentionally omitted from the Antigravity bundle. |
| Bugbot | Triage existing Bugbot review threads on GitHub PRs with `gh`. Skip steps that start, wait for, or configure Bugbot. |
| Cursor cloud agents | Map `environment: "cloud"` to `Workspace: "branch"` or `"share"`. Skip steps that depend on Cursor's cloud dashboard or machine. |
| Built-in PR tool | Use `gh` commands (such as `gh pr create`). Not a skip; write no skip line. |
