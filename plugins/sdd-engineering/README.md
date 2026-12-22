# sdd-engineering

Version 1.1.0. A spec-driven development (SDD) workflow for Claude Code: write the spec, plan it, build it task by task, verify it against the acceptance criteria.

## Use case
You want a feature to go from request to merged code with a paper trail an engineer can check: a spec with numbered acceptance criteria (`AC-1`, `AC-2`, ...), a plan whose every task names the criteria it serves and the test that proves it, one implementer run per task, and an independent verification that walks AC to task to test to commit. Each step runs in a fresh agent with no memory of the others, so the files carry the whole hand-off. A spec is complete only when every stated requirement maps to an acceptance criterion in its `## Requirement coverage` table; an uncovered requirement keeps it `Status: draft`.

## How the workflow chains
```text
request
  -> spec-creator            writes <spec-folder>/spec.md          (Status: draft)
  -> owner approves          the owner's word sets Status: approved
  -> implementation-planner  writes <spec-folder>/plan.md
  -> owner reviews the plan
  -> run-plan <plan.md>      in a fresh session:
        implementer          failing tests first, then one task at a time (commits by the main session)
        review gate          research-tools:researcher (discovery, where needed)
                             architecture-review:architecture-reviewer (review of the diff)
                             plan-verifier (acceptance criteria)  -> bounded fix loop
        full-suite run, AC coverage check
        plan-verifier        final pass, saved as <spec-folder>/verification.md
  -> owner's word            spec-creator moves the status to implemented
  -> workflow-retro          only on request, for the numbers of a run
```
`engineering-insights` runs once at the end of a run (the plan's last verification task) and records non-obvious lessons per module.

## Components
| Component | Type | Access mode | Tools |
|---|---|---|---|
| `spec-creator` | agent | read-write, writes only the feature's `spec.md` | Read, Glob, Grep, Write, Edit, AskUserQuestion, Agent (only `research-tools:researcher`) |
| `implementation-planner` | agent | read-write, writes only the feature's `plan.md` | Read, Glob, Grep, Write, Edit, Agent (only `research-tools:researcher`) |
| `implementer` | agent | read-write inside the task's owned paths; Bash for tests, typechecks and the package manager | Read, Glob, Grep, Edit, Write, Bash, Skill |
| `plan-verifier` | agent | read-only, cannot run commands | Read, Glob, Grep |
| `run-plan` | skill | orchestrates; commits per green step; never pushes. Manual invocation only | - |
| `workflow-retro` | skill | reads session journals through its script, writes one ledger row. Manual invocation only | - |
| `engineering-insights` | skill | appends to per-module insights files | - |

The tools lists are in each agent's frontmatter. The agents preload skills from `engineering-paved-path` (`onion-architecture`, `frontend-architecture`, `type-driven-design`, `security`, `mermaid-diagram`, `zod`) as checklists; they apply a checklist only where the host's stack matches. The plugin has no commands, hooks or MCP servers.

## Host-project inputs
The plugin knows nothing about your repository. These are the inputs it reads, and what happens when one is missing:

| Input | Default | Override | When missing |
|---|---|---|---|
| Spec folder | `docs/specs/<yyyy-mm-dd>-<feature>/` holding `spec.md`, `plan.md`, `verification.md` | name another root or form in the host's `CLAUDE.md` or `AGENTS.md` | the default is used and the output says so |
| Test, typecheck and lint commands | found in `package.json` scripts, `Makefile` targets, then `CLAUDE.md`, `AGENTS.md`, `README` | write them in `CLAUDE.md` | the agent reports "no test command found" and asks; it never invents one, and `run-plan` stops before the first task |
| Project map and standards | `CLAUDE.md` or `AGENTS.md`, `README`, `docs/` | - | reported under "Not found / gaps"; the agent works from the code and the owner's answers |
| Insights file per module | `INSIGHTS.md` | name another file in `CLAUDE.md` | skipped when absent; `engineering-insights` creates it only when it has an entry to write |
| Protected files | lock files, existing migrations, CI and root config | list more in `CLAUDE.md` | the defaults apply |
| Today's date, owner name | from the session; asked when absent | - | asked as a blocking question |
| Retro ledger | `docs/retros/ledger.md` | name another path in `CLAUDE.md` | created with its header on the first retro |

## Requirements
- Claude Code `>=2.1.110` (see COMPATIBILITY.md).
- Dependencies, resolved by Claude Code from the same marketplace: `engineering-paved-path ^1.0.0`, `research-tools ^1.0.0`, `architecture-review ^1.0.0`.
- A git repository for `run-plan`.
- Node.js 18 or newer for `workflow-retro` deep mode and the evals.

## Install (project scope)
```bash
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project
```
Project scope writes the plugin and its dependencies into the project's `.claude/settings.json`; commit that file so the team gets the same set.

## Quick start
In the host project, in this order:

```text
Use the spec-creator agent to write a spec for <feature>.
```
Answer its blocking questions, review `docs/specs/<date>-<feature>/spec.md`, then say: "I approve the spec as of <date>" (the agent records your word and sets `Status: approved`).

```text
Use the implementation-planner agent to plan docs/specs/<date>-<feature>/spec.md.
```
Review `plan.md`, then in a fresh session:

```text
/sdd-engineering:run-plan docs/specs/<date>-<feature>/plan.md
```
After a run, if you want its numbers: `/sdd-engineering:workflow-retro <label>` (manual only; add `deep` to read the session journals).

## Verification
```bash
claude plugin validate ./plugins/sdd-engineering --strict
claude plugin list --json
```
The list shows `sdd-engineering` at `1.1.0`, enabled, with no dependency errors. In a session, `/agents` shows `sdd-engineering:spec-creator`, `sdd-engineering:implementation-planner`, `sdd-engineering:implementer` and `sdd-engineering:plan-verifier`.

Behaviour evals (a fixture project, six cases: a spec, a plan, a negative unrelated request, the spec-to-plan workflow, and two requirement-coverage cases):
```bash
node plugins/sdd-engineering/evals/run-evals.mjs --dry-run        # shape check only, no model, free
node plugins/sdd-engineering/evals/run-evals.mjs                  # real run, costs tokens
node plugins/sdd-engineering/evals/run-evals.mjs --cases negative-unrelated --runs 3
```
The real run writes a JSON report (per-case pass or fail, `total_cost_usd`, token usage, `num_turns`, `duration_ms`) to `evals/reports/`. Assertions are file and regex checks; no model judges another model.

## Support and owner
Owner: the maintainers of dev-digest-ai-marketplace (see `CODEOWNERS` at the repository root). Report problems as issues in that repository. Changes to an agent's rules go through a pull request that re-runs the evals.
