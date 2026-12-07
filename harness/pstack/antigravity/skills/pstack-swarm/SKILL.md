---
name: pstack-swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for /pstack-swarm, 'pstack-swarm this', or parallel coverage, races, gauntlets, and exploration without invoking Antigravity's built-in /swarm board."
disable-model-invocation: true
---

# Pstack swarm

Note: Antigravity also has a built-in `/swarm` multi-agent board. This skill (`/pstack-swarm`) runs structured parallel worker fan-outs using `invoke_subagent` (or `run_workflow` for large programmatic fan-outs), and can also delegate onto the board when already inside an active `/swarm` session.

## Start

Open `update_steps` with one entry per phase before launching anything:

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the fan-out must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker model tier from the `pstack-swarm workers` line in `~/.gemini/config/rules/pstack-models.md`. If the rule or that line is missing, use `flash`. Valid `invoke_subagent` tiers are `pro`, `flash`, `flash_lite`, and `inherit`. When already running inside an active `/swarm` session and doing a multi-model race, name each arm's model from `swarm` (`action: "models"`).
4. Give each worker its own writable workspace (`Workspace: "branch"` or `"share"` on `invoke_subagent`) whenever it writes. Use `Workspace: "inherit"` for read-only workers. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one turn using `invoke_subagent` with `TypeName: "poteto-agent"` (or `"self"` / `"research"` for pure read-only sweeps), `Workspace: "branch"` for writable slices (`"inherit"` for read-only), and `Model` set from step 3. For large uniform fan-outs across dozens of targets, you may use `run_workflow` instead.

When a worker must start from a non-default branch, include the exact branch checkout command in its brief.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the terminal results. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front (`first pass`, `rank all`, or `best-of`). Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
