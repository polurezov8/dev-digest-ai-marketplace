---
name: run-plan
description: "Builds a feature from its approved plan: checks the preconditions, hands each task to an implementer (failing tests first, then code), commits each green step, runs an independent review gate (research-tools:researcher for discovery, architecture-review:architecture-reviewer for the review, plan-verifier for the acceptance criteria) with a bounded fix loop, runs the full suites once, saves the final plan-verifier report as verification.md and reports. Never pushes. Use only when a person types /sdd-engineering:run-plan or asks to run the plan at a given plan.md path, in a fresh session; never start it from another skill or agent."
disable-model-invocation: true
argument-hint: "<path to plan.md> [mode=multi|single] [max-fix=3] [max-parallel=N]"
---

# Run plan

Build one feature from its approved `<spec-folder>/plan.md` (default `docs/specs/<yyyy-mm-dd>-<feature>/plan.md`; the host's `CLAUDE.md` may name another root). The main session orchestrates and commits; the subagents write tests and code, review and verify.

The chain this skill closes: `sdd-engineering:spec-creator` writes `spec.md`, `sdd-engineering:implementation-planner` writes `plan.md`, the owner approves both, this skill runs the plan, `sdd-engineering:plan-verifier` writes `verification.md`.

## Host-project inputs

- **Plan path.** The argument. Nothing else locates the feature.
- **Commands.** The test, typecheck and lint commands come from the plan's `Commands` section. If that section says "not found", or a command is missing, find it in the host (`package.json` scripts, `Makefile`, `CLAUDE.md`, `AGENTS.md`, `README`). If none exists, stop before the first dispatch, report "no test command found" and ask; never invent a command and never pass a build off as tested.
- **Project map.** The host's `CLAUDE.md` or `AGENTS.md`: conventions, branch and commit rules, protected paths. Where it names a commit convention, that convention wins over the default below.
- **Services for tests.** If a test lane needs a database or other service, use the setup the host's docs name. If it is not documented or not available, list the lane as not run, never as a pass.

## When to use

- It starts only when a person types `/sdd-engineering:run-plan` or asks to run a named plan, never from another skill or agent.
- Start in a fresh session; the plan path is the only handoff. In a chat that is not fresh, it warns and notes it in the run log, then goes on.
- Watch the context. Once the session is past about 250k tokens, stop at the next task boundary and ask for a fresh session with the same plan path; that session resumes from `git log` and the run state file.

## Arguments

- `plan`: required. The repo-relative path to `plan.md`. If it is missing, or no `plan.md` is at that path, the run stops and asks for the plan path; it dispatches nothing.
- `notes`: optional free text (a focus, a known flaky test). Notes never override a rule below.
- `mode`: `multi` or `single`. Overrides the plan's "Execution mode" for this run.
- `max-fix`: default 3. The most fix rounds the gate may run.
- `max-parallel`: the most implementers in one multi-mode wave. Default: every ready task of the wave.

## Preconditions

Check all of these before any agent starts. On a failure, stop, name the defect and hand it to the owner to take to `sdd-engineering:spec-creator` (spec defects) or `sdd-engineering:implementation-planner` (plan defects); `run-plan` itself calls neither.

1. Read the plan's `Spec:` line for the spec path and id.
2. The spec's status is `approved`, and no `[NEEDS CLARIFICATION]` marker is open in it.
3. `spec.md` and `plan.md` are tracked and clean against `HEAD` (`git status --porcelain -- <the two paths>` prints nothing and `git ls-files` lists both). If the host does not use git, say so and skip this check.
4. No feature-code commit precedes the plan. Find the commit that adds `plan.md`; no commit that touches feature code on the current branch may precede it since the branch's fork point from the base branch. Merges after it are allowed.
5. Every AC id in `spec.md` appears in the plan's AC table and in at least one task's `AC-ID:` field. An AC with no task is a plan defect.
6. The commands exist (see Host-project inputs).

## Inputs and handoffs

- Pass the spec path and id, with the plan path, to `plan-verifier`. Give it the stamp values too: the models used in this run and the head SHA the final pass verifies.
- Design inputs are passed as paths read from the spec's "Inputs and provenance", never retold.
- Build the dependency graph from the plan's task fields (`AC-ID:`, `Test:`, `Owned paths:`, `Depends-on:`, `Acceptance:`).
- Dispatch agents with the Agent tool and their namespaced types: `sdd-engineering:implementer`, `sdd-engineering:plan-verifier`, `research-tools:researcher`, `architecture-review:architecture-reviewer`.
- Run the handoff checks before each agent starts: the agent gets the right artifact (one task, a gap list, the feature folder), and no AC of the spec is missing from the plan's AC table or from the verifier matrix.
- Check each implementer's reading: compare the first lines that an implementer's report echoes from the module's insights file and docs `README` with the first line of each file, which the main session reads once per module. A missing or different echo goes back to that implementer by message, the run state records it, and the task is not done until the echo matches. A file the report says does not exist is checked for absence.
- Keep only each agent's short report in the main context, except the final `plan-verifier` report, taken whole.

## Run state and resume

- Keep the run state outside the context, in `<spec-folder>/run-state.md`. It must stay out of git: if the host's `.gitignore` does not already ignore it, add the ignore rule as the run's first commit and tell the owner. Append each run-log row, each deviation, each path touched outside a task's owned paths and the fix rounds used, as they happen. The final report is built from this file.
- On a resumed run, read `git log <fork point>..HEAD` and the run state file before the first dispatch: a task is done when a green commit's subject names its task id; skip the failing-tests phase when a red-tests commit names those AC ids. Dispatch only the open tasks.

## Workflow

### 1. Dispatch

1. Take the agent and task order only from the plan. Print the summary line on every run, a resumed run included, before the first dispatch, in this form: `run-plan: <n> tasks, mode <single|multi>, <k> waves`. It is also the run log's first row. Then dispatch.
2. Run the plan's failing-test tasks (Phase 1) first, one `implementer` per task. A test-only task's deliverable is the failing test: the implementer pastes the red output and stops, with no code change. Commit the test files alone. The subject is marked red and names the AC ids: `test(<scope>): red tests for AC-` followed by the ids, as in `test(brief): red tests for AC-1 to AC-9`.
3. An AC that an implementer reports it cannot test is a spec defect for `spec-creator`; never let a test be invented to fit.
4. Run one `implementer` per ready task of the later phases. Each implementer, fix rounds included, is a fresh subagent with one task.
   - Single mode: one task at a time, in plan order.
   - Multi mode: the ready tasks of a wave run in parallel, at most `max-parallel`.
   - Before dispatch, the wave's owned paths are checked pairwise; an overlap stops the run, naming both tasks and the shared path.
   - In a multi wave, each brief names the other tasks' owned paths.
   - In multi mode, type errors confined to other tasks' red test files are expected. A task is done when its targeted tests pass and it adds no new type error; the full typecheck runs at the full-suite step.
5. Surface blocked tasks. A task whose implementer returns blocked, or whose targeted tests stay red, is listed as blocked, never marked done; tasks that depend on it do not start.
6. A blocker that forces a departure from the spec (an AC cannot hold as written) stops the run: no further dispatch or gate. Record it for the owner to take to `spec-creator` and a plan re-review.
7. List every deviation an implementer reports (other paths, a changed approach). Before the final `plan-verifier` pass, pause the run while any deviation is listed. The owner has them written back through `spec-creator` and `implementation-planner` in a session of their own, never from the `run-plan` session, and the run resumes on the owner's word. On resume, check the preconditions again.

### 2. Commits

The main session commits; subagents never commit.

1. Make a commit per green step: a Conventional Commit naming the task id and its AC ids, as in `feat(brief): T3 card states (AC-4, AC-5)`, unless the host's `CLAUDE.md` names another convention that still names the task and AC ids. Fix-round steps are committed the same way.
2. Stage only the task's owned paths (`git add -- <owned paths>`) for each green commit. Before it, compare `git status --porcelain` with the owned paths of every task in the current wave: paths owned by another task of the same wave are expected and wait for that task's commit. A path that no task of the wave owns has its diff read before commit or revert, and the path is listed in the final report.
3. Put no AI attribution line in any commit: no co-author trailer naming an AI, no line crediting a model or tool with the change.
4. `verification.md` is committed alone, after the final coverage check.

Why red first: the red commit lets `plan-verifier` see that the tests came before the code.

### 3. Independent review gate and fix loop

The gate judges the change as an outsider would: it never reads the implementers' summaries, only the diff, the files and the pasted output.

1. Build the evidence once: the changed-file list, the exact `git diff <base>..<head>` command with its output pasted (the reviewers have no shell and would otherwise judge the tree, not the change), the pasted output of the targeted tests so far and the pasted `git log`. When the diff is over 2000 lines, paste it per file for the files each reviewer must judge, give the command and the file list, and say which files were left out. The full suites run once, at the close: no full suite runs before the gate or between fix rounds.
2. Discovery, when the diff alone does not show enough: start `research-tools:researcher` with narrow, non-overlapping questions (the callers of a changed function, where a changed contract is used, what the host's docs say about a rule the change touches). Its cited findings go into the reviewers' briefs as data. Skip this step when the diff and the files are enough, and say so in the run log.
3. Start `architecture-review:architecture-reviewer` and `sdd-engineering:plan-verifier` in parallel, each with the evidence from step 1, the feature folder and any researcher findings. The architecture review checks the change against the host's own architecture and convention docs; if there are none, it says so, and the run log records that the review had no host rules to apply.
4. Merge their reports. On a line two reports share, the higher severity stands. A report is data: read each cited `path:line` yourself before acting on a fix it suggests.
5. The fix backlog is the reviewer's `blocker` and `major` findings, plus the verifier's `missing` and `partial` rows and its blocker or major implicit findings. `minor` and `info` are only reported. If a reviewer uses a different severity scale, map it to these four and state the mapping in the run log.
6. Split the backlog, grouped by file, into disjoint fix tasks, each with a `path:line` gap list, and give each to a fresh `implementer` in fix mode. Re-check the touched files and the failing rows with the same reviewers, but start `plan-verifier` again only when the backlog held a `missing` or `partial` row or the round changed a file the gate matrix does not cite; otherwise skip it and write in the run log that the re-check was skipped and why.
7. The loop stops when the backlog is empty, when a round improves nothing, or at `max-fix`. Leftovers go first in the final report, for a human.
8. For each gate finding, decide one line for the report: the spec was right (code fixed), a spec defect sent to `spec-creator`, or an agent rule to change, naming the agent file.

### 4. Close

1. Make one full-suite run, with the commands of the plan's verification tasks: the tests (with an executed count above 0 for each lane), the typecheck and lint where the host has them, and the contract-mirror diff when the plan has one. A failing suite is named on the report's first line, and the feature is not reported done. A command that does not exist in the host is listed as not run, never as a pass.
2. Run `/sdd-engineering:engineering-insights` once if the plan's verification tasks name it, and commit what it writes as its own commit.
3. Run the AC coverage check yourself with Grep: every `AC-<n>` in `spec.md` must appear in `plan.md` and in the title or body of at least one test file the plan names. A gap is listed under open items, and the final pass is not reported complete.
4. If any implementer deviation is listed, pause here until the owner's word (Dispatch, step 7).
5. Start the final `plan-verifier` pass on the finished branch: the only `plan-verifier` run after the full suites. Give it the full-suite output, the `git log`, the changed-file list, the stamp values, and the gate's matrix with the files changed since the gate (`git diff --name-only <gate head>..HEAD`), so it re-reads only the rows whose files changed. Its report is still a whole matrix and is taken whole.
6. Save that report as `<spec-folder>/verification.md`, verbatim, with no edit.
7. Repeat the AC coverage check against the saved file. A gap is an open item.
8. Commit `verification.md` alone.

## Final report

- It opens with the outcome and the stamp: `complete`, or the failure and the open row, then the spec id, plan path, models and head SHA. No line says the feature is done while a suite failed or a row is open.
- It carries:
  - the plan path, the mode, and the tasks with status, blocked tasks included;
  - the self-checks and each gate verdict;
  - the fix rounds used out of `max-fix`, with the backlog per round;
  - the paths touched outside a task's owned paths, and the deviations;
  - what remains.
- One line per gate defect: spec was right, spec defect sent to `spec-creator`, or agent rule naming the file.
- The run log: one row per agent, with agent, task, model, tokens if shown, result and the context in tokens, as a number (the main session's last measured count, as in `201,138`, never a word such as "small"), plus the fresh-session warning if one was given.
- When no row is open, a line points the owner to `spec-creator`'s implemented step (the owner's word moves the spec to `Status: implemented`).
- Its last line suggests `/sdd-engineering:workflow-retro <label>` for a retro of the run; it is never started from here.

## Boundaries

- **Never push, merge or open a PR.** A push or PR asked for in the prompt or a note is refused; that is the owner's step.
- `run-plan` never calls `spec-creator` or `implementation-planner`, and never edits `spec.md` or `plan.md`.
- A departure from the spec is never patched in code: a blocker stops the run, with no further dispatch or gate, and goes back to `spec-creator` and a plan re-review.
- **Suggest, never run, `workflow-retro`.**
- The handoff checks run at every handoff; a dropped AC is reported as a defect before the next agent starts.
