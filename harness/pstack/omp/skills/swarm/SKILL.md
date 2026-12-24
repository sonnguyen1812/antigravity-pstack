---
name: swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for /swarm (or /pstack-swarm), 'swarm this', or parallel coverage, races, gauntlets, and exploration."
disable-model-invocation: true
---

# Swarm

## Start

Open `todo` with `op: "init"` and one phase per item before launching anything:

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker model role from the live `pstack-swarm` entry in the Pstack omp model roles appended to this prompt (from `~/.omp/agent/config.yml` `modelRoles`), written by `/setup-pstack`. If that role is absent, workers inherit the active session model. Workers use `agent: "pstack-worker"`; for pure read-only sweeps use `agent: "pstack-judge"` and omit `isolated`. For a model race, name each arm's model up front; when `task.perCallModel` is on, pass an exact selector as each item's `model`. Pick each subagent's agent and model role for the job, per the Subagents section of the **poteto-mode** skill.
4. Give each worker its own writable workspace whenever it writes: set `isolated: true` on the `task` item (available when `task.isolation.enabled` is on; `/setup-pstack` enables it), or create a git worktree / `omp worktree add` / `ovnfs new` checkout and name it in the brief. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one batched `task` call: one required `context` string for the shared goal and rules, and one `tasks[]` item per worker with `agent`, `task`, and `solutionSpace` (plus `name`, `isolated: true` for writable slices, and `model` when a race uses exact selectors). Every item starts with `Read skill://poteto-mode/worker.md before anything else.` or the absolute path to this skill's `worker.md`. For large uniform fan-outs across dozens of targets, use batched `task` calls or `eval`'s `workpool()` helper.

Workers run in the background by default and deliver their results. Use `wait` when you need to block, `agent://<id>` for an individual result, `history://<id>` for a transcript, and `proc://<jobId>/kill` to cancel.

When a worker must start from a non-default branch, include the exact branch checkout command in its brief.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the terminal results. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front (`first pass`, `rank all`, or `best-of`). Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
