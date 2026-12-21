---
name: workflow-retro
description: "Manual-only retro of one run-plan run, started only when a person types /sdd-engineering:workflow-retro with a run label: reports the run's numbers (tokens by kind per agent with nested subagents, cache hit ratio, tool calls, wall time, parallelism, cost only from prices verified at run time), the critical path, launch order, difficulties, duplication and process signals, then three to five actions with a target file and an expected effect. Applies none of them. Appends one row of numbers and labels to the retro ledger unless told not to."
disable-model-invocation: true
argument-hint: "<label> [deep] [session=<id>...] [scope=last|session] [no-ledger]"
---

# Workflow retro

Look back at one `run-plan` run: what it cost, where the time went, and what to change next time. The retro measures and suggests; it changes no harness file.

## When to use

- Only when the owner types `/sdd-engineering:workflow-retro` with a label after a run. No hook, settings entry, agent or other skill starts it; `run-plan` only suggests it.
- Run it in the session that ran `run-plan`, so the usage blocks of that run are still in context.

## Arguments

- `label`: required. A short run label, such as `dry-run`. Only `[a-z0-9-]` is allowed; the label is checked before any ledger row is written (see Ledger).
- `deep`: optional. Read the session journals through the helper instead of the context (see Modes).
- `session`: optional, deep mode only. One or more session ids, for a feature that ran in more than one session (the spec and plan session, then the `run-plan` session). All are read under one config root and summed once into one total.
- `scope`: `last` or `session`, default `last`. `last` covers the last `run-plan` run in the session; `session` covers the whole session. Deep mode always covers whole sessions: the helper has no window, and the report says so when `scope` is `last`.
- `no-ledger`: optional. Write no ledger row; the chat report then says no row was written.

## Modes

The retro runs in-context by default and goes deep only when asked: `deep` mode runs only when the owner passes `deep`.

- **In-context.** Read the usage blocks already in this session: each agent's tokens, tool calls and duration as the tool results showed them. Read no journal file. A number the usage blocks do not show is printed as `n/a`, never `0`; the report says that `deep` would fill it.
- **Deep.** Run `node "${CLAUDE_SKILL_DIR}/scripts/analyze-journals.mjs" --session "$CLAUDE_CODE_SESSION_ID"` for the running session, or one `--session <id>` per id given in `session` instead. Claude Code sets `CLAUDE_CODE_SESSION_ID` to the running session's id in every Bash tool command, so the id never passes through the chat. Leave out `--config-dir`: the helper then takes `CLAUDE_CONFIG_DIR`, else `~/.claude`, which is the running session's config folder. It reads the journals read-only and prints numbers and labels only.
  - Read journals only through the helper, never with `cat`, `jq` or a direct file read.
  - Its output is tab-separated: a header row `agent depth model input output cache_read cache_creation cache_hit tool_calls span_s`, one row per agent (an unknown agent type prints as `other`), a `total` row; then a `model` table of the four token kinds per model, for the cost; then the lines `agents`, `wall_s`, `parallelism` and `unreadable_lines`. A number it cannot know prints `n/a`.
  - If the helper finds no journal for the session, relay its fixed message and stop the deep numbers; never fall back to the newest file or another config folder.
  - Never paste journal text, a path or a session id into the chat.

## What it measures

Per agent, nested subagents included (an agent started by a subagent is its own row, at depth 2, and counts once in the total):

- tokens by kind: input, output, cache read, cache creation, with nested subagents in the totals;
- cache hit ratio: cache read over all input-side tokens (input, cache read and cache creation);
- tool calls;
- wall time, from the run's first to its last timestamp;
- parallelism: the sum of the subagent spans (depth 1 or more; main, at depth 0, left out) over the wall time. Subagents that run one after another read 1.00. A parent waiting on its nested child still counts as running, so nested runs read high.

An unknown first or last timestamp, or a session with no counted usage record, makes wall time and parallelism `n/a`, never `0`.

## Workflow

1. Check the arguments. A `session` without `deep` is ignored, and the report says so.
2. Gather the numbers in the chosen mode, for the chosen `scope`.
3. Price them (see Cost).
4. Write the analysis sections (see Report).
5. Pick three to five actions (see Actions).
6. Check the label and write the ledger row, unless `no-ledger` (see Ledger).
7. Print the report to the chat.

## Report

The outcome comes first: one line with the run label, the run's result as `run-plan` reported it (complete, or the failure and the open row), the agent count, the total tokens and the cost or "tokens only".

Then the numbers table, the analysis sections and the actions. The analysis sections are the critical path, the launch order with the parallel map, each agent's difficulties, what was easy, what was duplicated or missed, process signals and what else could be measured. In this order:

1. **Numbers.** One table row per agent: agent, depth, the four token kinds, cache hit ratio, tool calls, span; then a total row.
2. **Critical path.** The chain of agents and steps that set the wall time.
3. **Launch order.** The launch order with the parallel map: which agents ran side by side and which waited, and why.
4. **Difficulties.** Each agent's difficulties: retries, blocked tasks, red tests that stayed red, long fix rounds.
5. **What was easy.** Steps that went through first time.
6. **What was duplicated or missed.** Context read by several agents, files read twice, a check nobody ran.
7. **Process signals.** The count of clarifying round trips, rework, delegation correctness (the right agent got the right task), failed handoffs, scope drift (paths outside a task's owned paths), and a failure taxonomy: each failure sorted as a spec defect, a plan defect, an agent rule, a tool or environment failure, or a flaky test.
8. **What else could be measured.** Numbers this run could not give and how a later run could get them.
9. **Actions.** See below.

## Actions

End with three to five actions, each with a target file and an expected effect (for example, "cut repeated spec reads by about a third").

Example kinds of action:

- remove duplicated context from a brief or an agent file;
- preload a shared file once instead of having each agent read it;
- split an overloaded role into two agents;
- cut concurrency when parallel agents fought over a file or the context;
- use fewer agents or stages when a feature allows; a plan that needs the full chain keeps it, so for it such an action is advice for later work only.

It applies none of them. Applying an action is a separate step the owner approves, after the retro ends; the retro edits no agent, skill, hook, test or doc.

## Cost

- Use only prices verified at run time (through the `claude-api` skill when it is installed, or from the provider's published pricing page fetched during the run), for the models the run used.
- Each cost line names its price source and check date.
- Print a cost per useful output only when the count of useful outputs is known (for example, tasks done or ACs covered); else leave that line out.
- When the prices cannot be verified, report tokens only: the cost stays empty, never a hard-coded number or `0`, in the chat and in the ledger row.

## Ledger

- The ledger is `docs/retros/ledger.md` unless the host's `CLAUDE.md` names another path. If the file does not exist, create it with the header row first (the one case where the retro creates a file, and the report says so). Its header columns are, in order: date, label, agents, tokens in, tokens out, cache hit, wall time, parallelism, cost, top recommendation.
- Each run appends exactly one row of ten cells at the end, unless `no-ledger`. No other line of the file is edited or removed.
- The cells, in deep mode from the helper's output:
  - **agents**: the subagent rows (depth 1 or more), main left out, so the helper's `agents` line minus its `main` rows; in in-context mode, the subagents the usage blocks show.
  - **tokens in**: input + cache read + cache creation of the helper's `total` row (main included). In in-context mode, the same sum over the subagents' usage blocks, or `n/a` where they do not show it.
  - **tokens out**: output of the same `total` row, or of the usage blocks in in-context mode.
  - **cache hit**, **wall time** and **parallelism**: the helper's `cache_hit` of the `total` row, `wall_s` in seconds and `parallelism`.
  - Deep rows include main's tokens and in-context rows do not, so rows from the two modes are not comparable on tokens; the report names its mode.
- The row holds numbers and short labels only: no journal text, local path, session id, user or host name, or company detail, and no `/`, `~`, `\` or `|` inside a cell, except a cell that is exactly `n/a` (an unknown value). The cost cell is a number with a short price-source label, or empty.
- A module insight goes only into the top-recommendation cell as a short label-style phrase, never a separate file.
- A label or recommendation that would carry a path, a session id, a user, host or company name is rewritten as a label before the row is written.
- Before any row is written, the label is checked with `node "${CLAUDE_SKILL_DIR}/scripts/analyze-journals.mjs" --check-label <label>` in both modes. The check reads no journal, so it runs in in-context mode too. The label passes only on exit 0 with the `analyze-journals: label ok` line; empty output counts as a failure. If the helper rejects the label, or cannot run, no row is written and the report says so.
- With `no-ledger`, the ledger is unchanged and the chat report says no row was written.

## Boundaries

- Its output goes to the chat and the ledger only. No other file changes.
- Journals are read only in deep mode, only through the helper, and never written.
- Never commit or push; the ledger row is left for the owner to commit.
- Never start another skill or agent; a pricing skill is loaded only to read prices.
