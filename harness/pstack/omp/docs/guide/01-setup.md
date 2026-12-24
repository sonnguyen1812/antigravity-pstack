# Set up pstack

In this page you install the plugin, pick which models pstack uses, and run your first task. Setup is one command plus a short conversation.

## Install the plugin

In a terminal, from a checkout of this bundle (`harness/pstack/omp/`), run:

```bash
node scripts/validate-plugin.mjs
omp plugin link <path-to-harness/pstack/omp>
```

Or install from the marketplace:

```bash
omp plugin marketplace add https://github.com/sonnguyen1812/antigravity-pstack
omp plugin install pstack@pstack-omp
```

omp links the plugin into `~/.omp/plugins/node_modules/pstack`. `/poteto-mode` attaches to the task you send it with; spawn `poteto-agent` through the `task` tool for delegated work.

## Pick your models

Run:

```text
/setup-pstack
```

[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) asks for a budget, maps omp `modelRoles` (`pstack-code`, `pstack-judgment`, `pstack-panel`, `pstack-cross-judge`, `pstack-swarm`) to each role (code delegates, judgment, the review panels, swarm workers), and asks what you want. Answer the questions. It merges those roles into `~/.omp/agent/config.yml` with `omp config get modelRoles` and `omp config set modelRoles`, and enables `task.perCallModel: on` and `task.isolation.enabled: true` so multi-model panels and isolated parallel writers work. Every pstack skill reads the current roles.

The recommended preset is the `large` budget. Code, prose, judgment, and review panels run on the strong role, and `pstack-swarm` workers run on the lighter one. `medium` lowers routine roles a step, and `small` shifts further to cheaper models to spend fewer tokens. Before you run setup, every pstack agent inherits your active session model.

You only override what you care about. A role with no `modelRoles` key falls back to the parent session model. To restore a default, remove that role's key. A rerun of `/setup-pstack` keeps any role whose model differs from the default. When a default changes, an entry written before the change still pins the old default until you run `/setup-pstack` again. That run replaces the old defaults it recognizes, tells you which, and keeps your other choices. To drop a pin it does not recognize, remove that role's key first.

To make a role run on your active session model, remove its `pstack-*` key (or choose the `inherit` preset); omp then uses the parent session model. A panel role's value is a comma-separated list of exact selectors, and one subagent runs per entry, so the list length sets the panel size. Setup also configures `pstack-swarm`, the default role for every `/swarm` worker, and `pstack-cross-judge` for the arena cross-judge pool.

## Accept the verification offers, or don't

At the end of setup, `/setup-pstack` looks for a way to prove app behavior in your project, either a `verify-*` skill or an existing harness. If it finds neither, it offers once to generate one with [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md).

Say yes and it writes `.omp/skills/verify-<app>/`, a project-local skill that teaches agents to drive your app the way a user does. It proves the skill works once before handing it over. Say no and setup moves on. You can run `/create-verification-skill` yourself any time. [Verify and ship](./06-verify-and-ship.md#create-a-project-verification-skill) covers it in depth.

If you're new to pstack, say yes. An agent that can check its own work keeps going until the check passes. An agent that can't hands every result back to you to check by hand. Of everything in this guide, the verification skill pays off the most.

Then setup offers once to generate a formal verification skill with [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md), unless the project already has one. Tests check the cases someone thought to write. A formal verification skill checks one key property of your code, such as "a job never runs twice at once", in every case within a stated scope. Say yes when your code has concurrency, retries, a state machine, or a parser, where a bug is costly and tests rarely reach the case that breaks. Otherwise say no, and run it later if that changes. [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers it.

The new `modelRoles` apply to subsequent subagent launches; you do not need to restart omp. Re-running setup updates them for later spawns.

## Keep the cost in check

pstack spends extra tokens on subagents and review panels. That's the price of the rigor. To spend fewer:

- Rerun `/setup-pstack` and pick a smaller reasoning budget or cheaper models. A strong model in the main chat with cheaper, faster models in the code roles is a good split.
- Remove a role's `pstack-*` key so it inherits the active session model.
- Shorten a panel list. Each entry runs one subagent.
- Save `/poteto-mode` for work that needs rigor. A small, obvious edit doesn't.

## Run your first task

Pick something real but small, and describe it the way you'd describe it to a colleague:

```text
/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.
```

Watch the `todo` list. Its first items are the matched playbook's steps copied in, the Feature playbook for this prompt.

From here you can type normal follow-ups; `continue` or `keep going` resumes the matched playbook. `/poteto-mode` attaches the skill to one task at a time, so start a fresh `/poteto-mode` when you switch subjects. For delegated work, spawn `poteto-agent` through the `task` tool.

Next: [Route work through `/poteto-mode`](./02-poteto-mode.md).
