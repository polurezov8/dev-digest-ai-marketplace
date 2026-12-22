# Cost baseline and one verified optimisation

Measured on 2026-12-21 with `plugins/sdd-engineering/evals/run-evals.mjs`. Reports with every number are in [`docs/evidence/`](evidence/); `scripts/summarize-evals.mjs` turns them into the tables below.

## What is measured

**Scenario.** One fixed SDD scenario on a small fixture project (a Node library with its own `CLAUDE.md` and `npm test`): a user asks for a spec and a plan for a small feature. It is three eval cases run in sequence: `spec-creator-positive` (spec only), `planner-positive` (plan from an approved spec) and `workflow-spec-to-plan` (spec then plan in one request). A fourth case, `negative-unrelated`, checks that an unrelated question does not activate the workflow; it is in every run as a guard and is not part of the scenario cost.

**Setup (identical for every row).**
- Claude Code 2.1.353, session model `sonnet` (Sonnet 5.5), `claude -p --output-format json`, three runs per case, `--max-budget-usd 2` per run.
- User settings, user plugins and user MCP servers are switched off (`--setting-sources project,local --strict-mcp-config`), so the cost comes from the four marketplace plugins and the fixture only.
- Plugins load from the checked-out directory (`--plugin-dir`), so each row measures the tree that was checked out when it ran. The reports do not record a commit; the table below names the commit or tree each row used, and variant A's tree was not kept.
- The agents pin their own model in frontmatter (`model:` in `agents/*.md`). Subagent cost is inside the totals.

**What is recorded per run** (`run-evals.mjs` report, field in brackets): plugin name and generation time; model (`model_usage` keys); input, output, cache-read and cache-write tokens of the whole run, subagents included (`model_usage`); number of subagents spawned (`subagent_stats.spawned`); wall-clock time (`wall_ms`); estimated cost (`total_cost_usd`); pass or fail with the individual checks (`checks`). Median and p95 are computed from the three runs, so p95 is the worst run.

**Cost per successful workflow.** The total cost of the scenario runs divided by the number of scenario passes. One scenario pass is a run index where all three scenario cases passed. A run that fails is paid for and counted in the cost, not in the successes, so a cheap failing variant cannot look good.

**Quality gate.** An optimisation is accepted only if every check of every case passes in all three runs (the baseline passes 12 of 12), the guard case stays green, and cost or latency really fell. The checks are deterministic (files exist, sections and ids are present, nothing outside the allowed paths changed); no model judges another model.

**Limits, stated plainly.**
- The cost is Claude Code's own list-price estimate (`costBasis: list`), not a provider invoice; the author runs on a subscription, so there is no billing record to reconcile against.
- Three runs per case is a small sample. Two repeats of the same baseline differed by 0.2 percent in total ($5.1203 and $5.1325) and by up to 6 percent per case (the first repeat's report was not kept: it lacked the whole-run token fields, so these two figures are unverified), so differences under about 6 percent are treated as noise.
- The gate checks structure and rules, not the quality of the findings or of the spec's reasoning. It cannot detect a missed critical issue inside a spec. Before the optimisation below is declared safe for a real team, run it for a week on real work (the 30-day rollout's beta stage) and compare accepted specs.

## Baseline: `sdd-engineering@1.0.0`

### 1.0.0 baseline (commit 78743cc plus the report-format commit)
Plugin sdd-engineering, 3 run(s) per case, generated 2026-12-21T14:26:16.988Z. Passed 12 of 12.

| Case | Runs | Passed | Median cost | p95 cost | Median wall | p95 wall | Median input tokens (with cache) | Median output tokens | Median subagents spawned |
|---|---|---|---|---|---|---|---|---|---|
| spec-creator-positive | 3 | 3 | $0.4236 | $0.4354 | 72.8 s | 76.4 s | 234,850 | 8,712 | 1 |
| planner-positive | 3 | 3 | $0.3467 | $0.3512 | 60.2 s | 71.2 s | 185,096 | 7,317 | 1 |
| negative-unrelated | 3 | 3 | $0.0466 | $0.0466 | 2.5 s | 3.2 s | 23,856 | 84 | 0 |
| workflow-spec-to-plan | 3 | 3 | $0.9018 | $0.9075 | 171.8 s | 173.4 s | 730,120 | 20,887 | 2 |

SDD scenario (spec-creator-positive + planner-positive + workflow-spec-to-plan, one pass per run index): 3 of 3 passes succeeded; total cost $4.9927; **cost per successful scenario $1.6642**; median cost of one scenario pass $1.6722.


In every case the two writing agents (`spec-creator`, `implementation-planner`) ran on Opus because their frontmatter pins it; Opus is about 82 percent of the spec and plan cost (for example the spec case: $0.356 Opus, $0.080 Sonnet).

**Baseline number: $1.66 per successful SDD scenario (median $1.67, three of three passed), 304 s of wall-clock per scenario.**

## Optimisation attempts

One change at a time, against the same eval set and the same session model.

| Variant | Change | Passed | Scenario cost per success | Verdict |
|---|---|---|---|---|
| A | move the spec and plan templates and the shared rules into `skills/sdd-reference/references/*.md`, read on demand (prompts about 25 percent smaller, measured on a tree that was not kept, unverified) | 6 of 12 | none: 0 scenario passes, $6.13 spent | rejected, gate red |
| B | merge redundant instructions inside the four agent prompts, inline (8.4 percent fewer bytes) | 12 of 12 | $1.76 (+5.5 percent) | no saving, within noise; kept as harmless clean-up |
| C | run `spec-creator` and `implementation-planner` on `sonnet` instead of `opus` (frontmatter `model`) | 12 of 12 | $0.89 (-46 percent) | accepted |

**Variant A failed because of how plugins are read, not because of the prompt idea.** The reference files live in the plugin directory, outside the project. In a non-interactive run the `Read` of a path outside the project is denied unless the operator allows it, and `spec-creator` then (correctly) refused to invent its template: 0 of 3 passes for the spec case and 0 of 3 for the combined workflow, and the failing runs still cost money. The lesson is written into `docs/PLUGIN-GUIDELINES.md`: do not make an agent depend on run-time reads outside the project.

**Variant B** is a legitimate dedupe that the lab suggested, but on these prompts it saves nothing measurable: median cost per case moved by -4.5, -1.8 and -1.2 percent and one workflow run was a slow outlier ($1.23). It is shipped inside 1.1.0 because it passed the gate and shortens the prompts, but it is not claimed as a saving.

**Variant C is the optimisation.** One change on purpose (the lever "route by difficulty"). Its report was measured on top of variant B's dedupe, not on the untouched 1.0.0 prompts, so the headline compares B+C with 1.0.0. B alone is within noise, so the saving is routing, but the two were not measured apart:

### Variant C, Sonnet routing
Plugin sdd-engineering, 3 run(s) per case, generated 2026-12-21T16:22:48.214Z. Passed 12 of 12.

| Case | Runs | Passed | Median cost | p95 cost | Median wall | p95 wall | Median input tokens (with cache) | Median output tokens | Median subagents spawned |
|---|---|---|---|---|---|---|---|---|---|
| spec-creator-positive | 3 | 3 | $0.2455 | $0.2501 | 48.1 s | 48.1 s | 231,868 | 6,423 | 1 |
| planner-positive | 3 | 3 | $0.1892 | $0.1896 | 41.9 s | 48.3 s | 184,289 | 6,277 | 1 |
| negative-unrelated | 3 | 3 | $0.0466 | $0.0467 | 3.0 s | 3.0 s | 23,860 | 82 | 0 |
| workflow-spec-to-plan | 3 | 3 | $0.4751 | $0.4851 | 116.9 s | 129.4 s | 602,509 | 17,921 | 2 |

SDD scenario (spec-creator-positive + planner-positive + workflow-spec-to-plan, one pass per run index): 3 of 3 passes succeeded; total cost $2.6787; **cost per successful scenario $0.8929**; median cost of one scenario pass $0.9144.


- Cost per successful scenario (the headline metric; the changelog's 45 percent is the median single pass of the plan case): **$1.66 to $0.89, a 46 percent reduction**; per case (medians) spec -42 percent, plan -45 percent; the guard case is unchanged.
- Latency: median scenario wall-clock **304 s to 207 s** (-32 percent).
- Quality gate: **12 of 12 passed**, no case regressed, the guard stayed green.
- Subagents spawned and the number of calls did not change; the saving is the price per token, not fewer steps.

## Release 1.1.0 (variant B plus variant C plus the requirement-coverage rule)

Release evidence for `sdd-engineering@1.1.0` ([`release-1.1.0-eval.json`](evidence/release-1.1.0-eval.json)): all six cases, three runs each, **18 of 18 passed**, $4.17 in total.

### 1.1.0 release
Plugin sdd-engineering, 3 run(s) per case, generated 2026-12-21T16:39:23.085Z. Passed 18 of 18.

| Case | Runs | Passed | Median cost | p95 cost | Median wall | p95 wall | Median input tokens (with cache) | Median output tokens | Median subagents spawned |
|---|---|---|---|---|---|---|---|---|---|
| spec-creator-positive | 3 | 3 | $0.2414 | $0.2469 | 54.3 s | 64.2 s | 231,698 | 7,138 | 1 |
| planner-positive | 3 | 3 | $0.1778 | $0.1803 | 40.6 s | 42.8 s | 181,869 | 5,637 | 1 |
| negative-unrelated | 3 | 3 | $0.0467 | $0.0468 | 3.3 s | 3.8 s | 23,860 | 97 | 0 |
| workflow-spec-to-plan | 3 | 3 | $0.4583 | $0.5869 | 127.3 s | 137.0 s | 704,672 | 16,757 | 2 |
| requirement-coverage-complete | 3 | 3 | $0.2148 | $0.2224 | 42.0 s | 47.4 s | 230,688 | 6,301 | 1 |
| requirement-coverage-gap | 3 | 3 | $0.2215 | $0.2394 | 49.0 s | 58.8 s | 231,612 | 6,786 | 1 |

SDD scenario (spec-creator-positive + planner-positive + workflow-spec-to-plan, one pass per run index): 3 of 3 passes succeeded; total cost $2.7134; **cost per successful scenario $0.9045**; median cost of one scenario pass $0.8820.


The two new cases test the new behaviour. Run on `1.0.0` they fail (0 of 6, [`old-1.0.0-on-new-cases.json`](evidence/old-1.0.0-on-new-cases.json)): the spec has no `## Requirement coverage` section. Run on `1.1.0` they pass (6 of 6). The four old cases stay green, so the new rule did not break the old behaviour. The scenario cost on 1.1.0 is $0.90 per successful scenario, in line with variant C (the new section adds a few output tokens).

## Result

The saving is real and comes from one lever: the two writing agents do not need the more expensive model on this eval set. The gate is green, but it checks structure, not depth, so the change goes into the opt-out beta described above, and `model: opus` can be restored per team in one line. The dedupe variants taught more than they saved: moving text to on-demand files is unsafe in non-interactive runs, and trimming repeated rules inside a prompt changes cost by less than the run-to-run noise.

## Reproduce

```sh
node scripts/summarize-evals.mjs baseline=docs/evidence/baseline-1.0.0.json c=docs/evidence/variant-c-sonnet-routing.json
node plugins/sdd-engineering/evals/run-evals.mjs --model sonnet --runs 3 --out report.json   # about $4 at the 1.1.0 prices
node plugins/sdd-engineering/evals/run-evals.mjs --installed <project> --cases negative-unrelated   # smoke mode
```
