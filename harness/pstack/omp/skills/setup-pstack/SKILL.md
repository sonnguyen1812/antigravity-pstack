---
name: setup-pstack
description: Configure which omp models pstack uses per role and at what reasoning budget. Detects your available models, writes pstack-* modelRoles to ~/.omp/agent/config.yml, and enables task.perCallModel and task.isolation. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write `pstack-*` keys into `modelRoles` in `~/.omp/agent/config.yml`, then enable
`task.perCallModel` and `task.isolation` so pstack's panels and parallel writers work.

## Steps

### 1. Detect available models

Run `omp models --json` with `bash`. The JSON has `models[]` entries with `provider`, `kind`, `id`,
`selector`, `name`, `reasoning`, and `thinking` (the supported effort levels such as `minimal`,
`low`, `medium`, `high`, `max`). Only `kind: "chat"` entries are valid for pstack roles. A role
selector is `selector` optionally followed by `:level` when the model supports that level.

Also read the current roles with `omp config get modelRoles` (JSON object). If the command
errors, treat the current roles as `{}`. The value `inherit` means the role is absent and the
agent uses the active session model.

Never write a selector that is not in the detected chat-model list. `inherit` is always valid.

### 2. Load current state

The default mapping is the `large` preset in step 3(b). If `omp config get modelRoles` already
has `pstack-*` keys, treat them as the current choices. Drop any retired `pstack-*` key not in
step 3(b) and list each dropped key in step 3(c).

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Use the `ask` tool with an HTML form; when `ask` is unavailable
(headless/print mode), ask in plain text. Offer these four options (prefix the recommended one
with `(Recommended)`, and note the current budget if pstack roles already exist):

- `(Recommended) large — strongest available models for code, judgment, panels, and cross-judge; fast model for swarm workers`
- `medium — strong for code and cross-judge; fast for judgment, most panel seats, and swarm workers`
- `small — fast for code and review; lightest model for swarm workers`
- `inherit — every pstack role inherits the active session model (removes pstack-* roles)`

**(b) Build the working table.** Start from the chosen preset, using only detected chat models:

- Prefer the operator's configured `modelRoles.slow` for strong roles and `modelRoles.smol` for
  fast roles when those selectors are available and chat-kind. Otherwise choose from the detected
  chat models, and let the user confirm or correct every choice.
- Large: `pstack-code`, `pstack-judgment`, and `pstack-cross-judge` use strong models at the
  highest supported effort at or below `xhigh`; `pstack-panel` is a list of 3 seats (distinct
  model families when the catalog offers them); `pstack-swarm` uses a fast model at a low effort.
- Medium: `pstack-code` and `pstack-cross-judge` use strong models; `pstack-judgment` and
  `pstack-swarm` use fast models; `pstack-panel` uses one strong seat and two fast seats.
- Small: `pstack-code`, `pstack-judgment`, and `pstack-cross-judge` use fast models;
  `pstack-panel` is a list of 2 fast seats; `pstack-swarm` uses the lightest available model.
- Inherit: remove every `pstack-*` key.
- On a re-run where the user previously customized a specific role, preserve those custom
  overrides unless the user explicitly chose the `inherit` preset or asks to reset them. Note
  any preserved overrides when showing the table.
- Effort levels come from each model's `thinking` array. Use the highest supported level at or
  below `xhigh` for large, one step lower for medium, and two steps lower (or no suffix) for
  small. A model without a thinking list gets no `:level` suffix. Never append a level the model
  does not list.

| pstack role | omp `modelRoles` key | agent | preset shape |
| --- | --- | --- | --- |
| `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb` | `pstack-code` | `poteto-agent` | one selector |
| `judgment and prose` | `pstack-judgment` | `pstack-judge` | one selector |
| `arena runners`, `interrogate reviewers` | `pstack-panel` | `pstack-panel` | comma-separated list; one seat per entry |
| `arena cross-judge pool` | `pstack-cross-judge` | `pstack-cross-judge` | comma-separated list |
| `pstack-swarm workers` | `pstack-swarm` | `pstack-worker` | one selector |

**(c) Show the roles and confirm.** Show the full role table, any dropped retired keys, and any
preserved custom overrides. Ask with `ask` (or plain text headless) whether to accept as-is or
change specific roles. For panel roles, the list length controls how many parallel subagents
spawn. Every role may be set to `inherit` by omitting its key.

### 4. Validate

Every selector written must be one of the detected chat-model selectors, with an optional
`thinking` level that model lists. `inherit` always passes. If a chosen selector is invalid or
unavailable, stop and ask again. `pstack-panel` and `pstack-cross-judge` lists must be non-empty.

### 5. Write the configuration

Read the current object with `omp config get modelRoles` (or use `{}`), merge the `pstack-*` keys,
and write the whole object back with one `omp config set` call. Preserve every non-pstack role:

```bash
omp config set modelRoles '{"smol":"...","slow":"...","pstack-code":"...","pstack-judgment":"...","pstack-panel":"...","pstack-cross-judge":"...","pstack-swarm":"..."}'
```

For the `inherit` preset, remove every `pstack-*` key from the object before writing it. If the
object would be empty, write `{}`; do not delete the user's other keys.

Then enable the two omp task settings pstack relies on:

```bash
omp config set task.perCallModel on
omp config set task.isolation.enabled true
```

`task.perCallModel` lets `/arena` and `/interrogate` pass one exact selector from the
`pstack-panel` list as each `task` item's `model` (if `task.perCallModelAllow` is configured,
panel models must also be listed there; with `task.perCallModel: off`, comma-separated
`pstack-panel` falls back to its first available model). `task.isolation.enabled` lets parallel
writers use `isolated: true` on a `task` item instead of fighting over one checkout.

### 6. Confirm

Tell the user the `pstack-*` model roles were written to `~/.omp/agent/config.yml`,
`task.perCallModel` and `task.isolation.enabled` were enabled, and the roles apply to subsequent
subagent launches. The live roles are also appended to every pstack skill prompt this plugin
invokes. Re-running `/setup-pstack` updates them.

### 7. Offer a verification skill (optional)

Check whether the project has a scripted way to drive the real app for proof (a
`.omp/skills/verify-*` skill or an existing harness). If not, offer once: "want a project-local
verification skill so agents can drive the app the way a user does and prove changes work? I can
generate one with /create-verification-skill." On yes, invoke `/create-verification-skill`. On
no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill. If not, offer once: "want a
formal verification skill so agents can prove a key property of your code holds in every case in
scope, not only the cases tests reach? I can generate one with
/create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill`. On no,
move on without pushing.
