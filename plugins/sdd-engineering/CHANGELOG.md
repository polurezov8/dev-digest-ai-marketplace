# Changelog

All notable changes to this plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-21

### Added
- `spec-creator` rule "Every requirement covered": the spec template gains a `## Requirement coverage` table (R-n to AC ids), and a spec with an uncovered requirement stays `Status: draft` and is not proposed for approval.
- Two evals: `requirement-coverage-complete` and `requirement-coverage-gap` (six cases in all).

### Changed
- Redundant instructions inside the four agent prompts merged: about 8 percent fewer prompt bytes before the new coverage rule (about 6 percent net), and no eval check regressed.
- `spec-creator` and `implementation-planner` run on `sonnet` instead of `opus` (frontmatter `model`). On the same eval set and the same session model, the spec case cost 42 percent less, the plan case 45 percent less and the cost of a successful three-case SDD scenario 46 percent less, with every check still passing (see `docs/COST-BASELINE.md`). Teams that want the stronger model for hard specs can set `model: opus` back in their own copy.

### Fixed
- None.

## [1.0.0] - 2026-12-21

### Added
- `spec-creator` agent: writes `spec.md` (what and why, EARS acceptance criteria `AC-n`, six clarification categories, nine-box self-check). Read-write, one path.
- `implementation-planner` agent: writes `plan.md` from an approved spec (one task per AC group, named tests, owned paths, acceptance commands found in the host project). Read-write, one path.
- `implementer` agent: carries out exactly one plan task, test-first, inside its owned paths, with pasted evidence. Read-write plus Bash.
- `plan-verifier` agent: read-only AC, task, test and commit matrix with a pass, fail or review verdict.
- `run-plan` skill: runs an approved plan task by task, commits each green step, then an independent gate (`research-tools:researcher`, `architecture-review:architecture-reviewer`, `plan-verifier`) with a bounded fix loop, one full-suite run and a saved `verification.md`. Manual invocation only.
- `workflow-retro` skill with its `analyze-journals.mjs` helper: a manual retro of one `run-plan` run (tokens, cache, time, parallelism, actions). Manual invocation only.
- `engineering-insights` skill: appends non-obvious, evidence-backed insights to each touched module's insights file; learns the modules from the host repository.
- `evals/`: four behaviour cases, a dependency-free runner (`run-evals.mjs`, with `--dry-run`, `--runs` and `--cases`) and a small fixture project.
- Dependencies: `engineering-paved-path ^1.0.0`, `research-tools ^1.0.0`, `architecture-review ^1.0.0`.
