---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for /arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
disable-model-invocation: true
---

# Arena

Open `todo` with `op: "init"` and one phase per item (Frame, Fan out, Cross-judge, Pick, Graft, Verify) before launching anything.

## Phase A: Frame

Every candidate gets the same prompt, so the prompt is the contract.

1. State the artifact each candidate is producing.
2. Derive the rubric, 3-6 concrete gradeable criteria for what success looks like on *this* task. It is the picker's tool in Phase D. Candidates only see the task.
3. Pick the runners from the live `pstack-panel` entry in the Pstack omp model roles appended to this prompt (from `~/.omp/agent/config.yml` `modelRoles`), written by `/setup-pstack`. The role is a comma-separated list; default 3 seats. Each entry spawns one candidate; keep at least two. Spawn more for multiple design directions. When `task.perCallModel` is on, pass each seat's exact selector as the `model` on its `task` item; otherwise every seat uses `agent: "pstack-panel"` and its role resolves one model from the list. If the list is missing, use `agent: "pstack-panel"` and let the role inherit the parent model.
4. Give each candidate its own isolated workspace: set `isolated: true` on the `task` item (available when `task.isolation.enabled` is on; `/setup-pstack` enables it), or give it its own scratch path `/tmp/arena-<slug>/candidate-<n>/` or a fresh worktree, per the **separate-before-serializing-shared-state** principle skill.

## Phase B: Fan out

Spawn all N candidates in one batched `task` call: one required `context` string, and one `tasks[]` item per candidate with `agent: "pstack-panel"`, `task` (the candidate task, shared grounding path, its own output location, and instructions to produce the artifact plus a short rationale naming the alternatives it considered and what it rejected), `solutionSpace`, `isolated: true`, and `model` when per-call selection is on. Each brief starts with `Read skill://poteto-mode/worker.md before anything else.` or the absolute path to `worker.md`.

Candidates run in the background by default and deliver their results. Use `wait` when you need all of them before the cross-judge.

If a candidate produces no output, proceed with N-1 and note the dropout.

## Phase C: Cross-judge

After all Phase B candidates complete, spawn one read-only judge with `agent: "pstack-cross-judge"` using the live `pstack-cross-judge` role (a comma-separated list; take the first available selector or pass an exact selector as `model` when `task.perCallModel` is on; if the role is missing, the judge inherits the parent model). The judge has no edit, write, or bash tools. While you read in Phase D, the judge scores each candidate, by path label only, on each rubric criterion and recommends a base.

## Phase D: Pick a base

Read every candidate end to end before picking. Score each against the rubric criterion by criterion, not on holistic feel, and compare with the cross-judge when Phase C ran one. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous. Read both rationales before deciding.

Pick the base a future maintainer can extend most easily without breaking invariants. When two feel tied, prefer the cleaner boundary or smaller API, per the Laziness Protocol.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, per the **redesign-from-first-principles** principle skill, so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, per the **prove-it-works** principle skill. If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, the cross-judge's verdict or that Phase C skipped the judge, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result.
