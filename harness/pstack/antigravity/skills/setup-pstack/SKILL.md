---
name: setup-pstack
description: Configure which Antigravity model tiers pstack uses per role and at what budget. Writes an always_on global rule at ~/.gemini/config/rules/pstack-models.md. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write `~/.gemini/config/rules/pstack-models.md`, an `always_on` Antigravity rule that configures pstack's model tier per role.

## Steps

### 1. Explain Antigravity's model tiers

Antigravity's `invoke_subagent` tool accepts four model tiers:

- `pro` — strongest reasoning tier for complex architecture, code, bug hunts, and adversarial review.
- `flash` — faster, lighter tier for verification lanes, mechanical sweeps, and worker fan-outs.
- `flash_lite` — lightest tier for trivial, high-volume filtering.
- `inherit` — runs the subagent on the active conversation's model.

When the user later runs `/arena` or `/interrogate` inside an active `/swarm` session, Antigravity's `swarm` tool (`action: "models"`) can assign explicit models from the Antigravity model picker per panel seat. Do **not** call the `swarm` tool during `/setup-pstack` unless the conversation already has an active `/swarm` session.

### 2. Load current state

The default role-to-tier mapping is the `large` preset in step 5 below. If `~/.gemini/config/rules/pstack-models.md` already exists, read it and treat its `# budget` line, its role lines, and any `swarm panel models` line as the current choices. Otherwise start from the `large` defaults. Drop any retired role lines not listed in step 5 and list each dropped line in step 3(c).

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Use `ask_question` with these four options (prefixing the recommended option with `(Recommended)` and noting the current budget if the rule exists, or that `large` matches the defaults):

- `(Recommended) large — pro tier for core work, flash for pstack-swarm workers`
- `medium — pro for code & interrogate, flash for judgment, arena, and pstack-swarm workers`
- `small — flash for code & review, flash_lite for pstack-swarm workers`
- `inherit — every role inherits the active session model`

**(b) Build the working table.** Start from the chosen budget preset below. On a re-run where the user previously customized a specific role (for example, changed panel count or pinned a role to `inherit` or a non-default tier), preserve those custom overrides unless the user explicitly chose the `inherit` preset for all roles or asks to reset them, and note any preserved overrides when showing the table.

| Role | `large` | `medium` | `small` | `inherit` |
| --- | --- | --- | --- | --- |
| `feature, refactoring` | `pro` | `pro` | `flash` | `inherit` |
| `bug-fix` | `pro` | `pro` | `flash` | `inherit` |
| `perf-issue` | `pro` | `pro` | `flash` | `inherit` |
| `hillclimb` | `pro` | `pro` | `flash` | `inherit` |
| `judgment and prose` | `pro` | `flash` | `flash` | `inherit` |
| `arena runners` | `pro, pro, pro` | `pro, flash, flash` | `flash, flash` | `inherit, inherit, inherit` |
| `arena cross-judge pool` | `pro` | `pro` | `flash` | `inherit` |
| `pstack-swarm workers` | `flash` | `flash` | `flash_lite` | `inherit` |
| `interrogate reviewers` | `pro, pro, pro` | `pro, pro, flash` | `flash, flash` | `inherit, inherit, inherit` |

**(c) Show the roles and confirm.** Show the full role table (plus any dropped retired lines or preserved custom overrides) and ask via `ask_question` whether to accept as-is or change specific roles (optionally including a `swarm panel models` list of picker model names the user wants `/arena` or `/interrogate` to use inside `/swarm`). For panel roles (`arena runners`, `interrogate reviewers`), the list length controls how many parallel subagents spawn.

### 4. Validate

Every entry written to a standard role line must be one of `pro`, `flash`, `flash_lite`, or `inherit`. If the user supplied an optional `swarm panel models` line, verify each entry is non-empty (and if inside an active `/swarm` session, verify against `swarm` `action: "models"`). If any standard role tier is invalid, stop and ask again.

### 5. Write the rule

Write `~/.gemini/config/rules/pstack-models.md` with `trigger: always_on`, overwriting the whole file so re-runs stay idempotent:

```markdown
---
trigger: always_on
description: pstack per-role Antigravity model tier choices (overrides skill defaults)
---
# pstack model configuration for Antigravity. One line per role. Delete a line to fall back to the skill default.
# Valid invoke_subagent tiers: pro, flash, flash_lite, inherit.
# Panel list length sets the number of parallel subagents spawned for /arena and /interrogate.
# budget: large
feature, refactoring: pro
bug-fix: pro
perf-issue: pro
hillclimb: pro
judgment and prose: pro
arena runners: pro, pro, pro
arena cross-judge pool: pro
pstack-swarm workers: flash
interrogate reviewers: pro, pro, pro
```

If the user also configured explicit picker models for `/swarm` sessions, append an uncommented `swarm panel models: <model-1>, <model-2>, ...` line at the end of the file.

### 6. Confirm

Tell the user `~/.gemini/config/rules/pstack-models.md` was written and applies to new sessions automatically. Re-running `/setup-pstack` updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a scripted way to drive the real app for proof (a `.agents/skills/verify-*` skill or an existing harness). If not, offer once: "want a project-local verification skill so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill`. On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill. If not, offer once: "want a formal verification skill so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill`. On no, move on without pushing.
