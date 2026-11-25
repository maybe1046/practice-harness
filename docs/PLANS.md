# ExecPlans

How to write and maintain an ExecPlan: a living design document that a coding agent follows to deliver work spanning several PRs. The format is adopted from OpenAI's ExecPlan guide (<https://developers.openai.com/cookbook/articles/codex_exec_plans>), trimmed to this repo. Vocabulary follows [`GLOSSARY.md`](../GLOSSARY.md).

## When to write one

- A GitHub issue says *what* and *why*, with acceptance criteria. An ExecPlan says *how*.
- Write an ExecPlan only for work that spans several PRs. Single-PR work needs only its issue.
- Name it after its issue, `docs/exec-plans/active/<issue-number>-<slug>.md`, and link it from the issue. When the issue closes, move it to `docs/exec-plans/completed/` in the closing PR.

## Rules

1. **Self-contained.** A reader with only this repo and the plan, and no memory of earlier sessions, must be able to finish the work. Define every term the glossary lacks, name every file by its repo path, and state assumptions outright. Do not lean on chat history or on "as discussed".
2. **Living.** Update the plan as the work goes, in the same PR as the change it describes. After any stop, the plan alone must say where things stand and what comes next.
3. **Outcome-first.** Describe behaviour a person or the agent can observe (a command and its output, a test that now passes), not only code to write. Each milestone ends in something that can be verified.
4. **Decided, not optioned.** Choose and say why. Record a choice that changes later in the Decision Log; don't edit history away.
5. **Safe to re-run.** Steps can be repeated without harm, or the plan says how to recover from a half-done step.
6. **Within the harness.** The plan works inside the rules in [`ARCHITECTURE.md`](../ARCHITECTURE.md) and the ADRs. It does not plan around them. If a rule must change, the plan says so and that change gets its own decision (an ADR or an ARCHITECTURE.md edit).

## Sections

Every ExecPlan has these sections, in this order. Progress, Surprises & Discoveries, the Decision Log and Outcomes & Retrospective are kept up to date throughout the work, not written at the end.

```markdown
# <Issue number>: <short, action-oriented title>

Issue: #<n>. This ExecPlan follows docs/PLANS.md and is kept up to date as the work proceeds.

## Purpose
What someone can do after this work that they could not do before, and how to see it working.

## Progress
- [x] (2026-11-25 14:00Z) Step that is done.
- [ ] Step not yet done. Split a partly done step into its done and remaining parts.

## Surprises & Discoveries
- Observation: what behaved unexpectedly. Evidence: the command output or test that showed it.

## Decision Log
- Decision: what was chosen. Rationale: why. Date: YYYY-MM-DD.

## Outcomes & Retrospective
What was achieved, what was not, and lessons, compared with the Purpose. Fill in at each milestone and at the end.

## Context and Orientation
The current state of the relevant code, for a reader who knows nothing of it: files by repo path, and terms defined.

## Plan of Work
In prose, the sequence of edits: for each, the file and what to add or change. Group them into milestones, one or more PRs each.

## Concrete Steps
The exact commands to run, from which directory, with the expected output in short form.

## Validation and Acceptance
How to prove it works: `pnpm check` passing, plus each behaviour to exercise and what to observe. Name the tests that fail before the change and pass after it.

## Idempotence and Recovery
Which steps are safe to repeat, and how to roll back or retry a step that fails halfway.

## Artifacts and Notes
Short transcripts, diffs or examples that prove success. Keep them brief.

## Interfaces and Dependencies
The types, function signatures and modules that must exist at the end, by repo path, and the libraries used and why.
```

## Tech debt

Debt that the work knowingly leaves behind goes in [`docs/exec-plans/tech-debt-tracker.md`](exec-plans/tech-debt-tracker.md), with the plan or PR that created it.
