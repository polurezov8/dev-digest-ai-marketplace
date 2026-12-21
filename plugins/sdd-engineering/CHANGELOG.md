# Changelog

All notable changes to this plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses [Semantic Versioning](https://semver.org/).

## [1.0.0]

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
