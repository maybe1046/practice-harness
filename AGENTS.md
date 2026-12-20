# practice-harness

A paper-money perpetual-futures exchange modelled on the reference exchange (Hyperliquid), built to practise harness engineering. This file is a map: it says where things are, and the linked docs hold the detail. Read only what your task needs.

## The core rule

**Nothing hand-written enters this repo.** You write everything (code, tests, CI, docs, this file, commit messages). The human only prompts and reviews. The experiment's rules, measures and principles are in [`docs/design-docs/harness-experiment.md`](docs/design-docs/harness-experiment.md). Its **Rules** section holds the operating principles behind every judgment call. Read it once per session.

## Where things live

| Path | What it is |
|---|---|
| `apps/exchange/` | The exchange app: engine, domains, API, Oracle feed, Bots |
| `apps/web/` | The trading UI (React + Vite) |
| `packages/protocol/` | API request and response shapes as Zod schemas, shared by server and UI |
| `tooling/` | The harness's own code: the architecture check, structural tests, their fixtures and tests |
| `scripts/` | `check.ts` (the single check), git and Claude Code hook scripts |
| `docs/` | Design docs, ADRs, domain explainers, ExecPlans, references |

## Read before you work

- **Vocabulary:** [`GLOSSARY.md`](GLOSSARY.md). Use its terms in code, tests, docs and messages, such as Clearinghouse, Paper balance, Oracle price and Mark price.
- **Architecture rules:** [`ARCHITECTURE.md`](ARCHITECTURE.md) covers packages, domains, layers, the domain graph, Engine, Bots, Providers, Determinism and Integer money. This is where to decide where new code goes.
- **Decisions:** the ADRs in [`docs/adr/`](docs/adr/), and the product and architecture choices with their reasons in [`docs/design-docs/exchange-design.md`](docs/design-docs/exchange-design.md). If your work contradicts an ADR, say so explicitly. Never silently override one.
- **Margin rules** (Clearinghouse, Funding, Liquidation work): the definitions in [`GLOSSARY.md`](GLOSSARY.md), the worked mechanics in [`docs/domain/perpetual-futures-primer.md`](docs/domain/perpetual-futures-primer.md), and the adopted choices (one tier, cross margin only) in [`docs/design-docs/exchange-design.md`](docs/design-docs/exchange-design.md). There is no other copy.
- **Multi-PR work:** write an ExecPlan following [`docs/PLANS.md`](docs/PLANS.md). Active plans go in [`docs/exec-plans/active/`](docs/exec-plans/active/), and known debt in [`docs/exec-plans/tech-debt-tracker.md`](docs/exec-plans/tech-debt-tracker.md).
- **The source idea:** [`docs/references/harness-engineering-article.md`](docs/references/harness-engineering-article.md).

## The check

```sh
pnpm install   # once per clone. It also switches on the git hooks in .githooks/
pnpm check     # type check, Biome lint, architecture check, structural tests, tests
```

`pnpm check` is the only gate for correctness. CI runs it on every PR, branch protection on `main` requires it, and a Claude Code Stop hook runs it when you finish a turn. A failure is fed back to you once. **It must pass before you hand work back.** Each failure message says how to fix it. Fix the code, never the rule. Don't add `biome-ignore`, `@ts-ignore` or `any`, and don't loosen a rule or the domain graph to get green. If a rule seems wrong, stop and say why.

Node 24+ runs the `.ts` scripts directly. pnpm comes from the `packageManager` field (run `corepack enable` once). Behind a proxy, set `NODE_USE_ENV_PROXY=1` so Node's own downloads honour `HTTPS_PROXY`.

## How work flows

1. **Pick work.** It comes from the roadmap, [issue #3](https://github.com/maybe1046/practice-harness/issues/3). Take the first open, unassigned sub-issue with no open blockers. A ticket without a `ready-for-agent` spec needs `/to-spec` first. Claim it with `gh issue edit <n> --add-assignee @me`.
2. **Branch.** A pre-commit hook blocks commits on `main`. Work on a branch, one commit per reviewable piece. Commits end with the `Co-Authored-By: Claude …` line.
3. **Open a PR** (`gh pr create`) that explains what changed and why. Its description ends with the Claude Code attribution line.
4. **Review your own PR** with the `code-review` skill, and fix what it finds, before asking for a merge.
5. **The human merges** in weeks 1–2, by squash merge. Never merge yourself (`gh pr merge` is denied in `.claude/settings.json`). Agent self-merge arrives in week 3.

## When the human steps in: the harness gap routine

When the human says **`gap`** plus one line:

1. Open an issue labelled `harness-gap`. Say what the human had to do, and which capability (a lint, a test, a doc, a tool, a script) would have made it unnecessary.
2. Resume the original task. Don't fix the gap in the current work.
3. The fix comes later in a separate PR that references the gap issue and closes it.

The gap log (`gh issue list --label harness-gap --state all`) is one of the experiment's two measures, so file every gap, even small ones.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `maybe1046/practice-harness`, managed via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
