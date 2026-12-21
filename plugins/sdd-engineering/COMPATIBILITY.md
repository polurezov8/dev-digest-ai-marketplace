# Compatibility

| Item | Value |
|---|---|
| Plugin | sdd-engineering 1.1.0 |
| Client | Claude Code `>=2.1.110` |
| Tested on | Claude Code 2.1.353 |
| Dependencies | `engineering-paved-path ^1.0.0`, `research-tools ^1.0.0`, `architecture-review ^1.0.0` |
| Platforms | any platform Claude Code runs on; the helper script and the evals need Node.js 18 or newer |

## Needs from the environment
- The three dependency plugins installed (Claude Code installs them with this plugin when the marketplace is added; verify with `claude plugin list --json`).
- A git repository for `run-plan` (commits per green step, `git log` for the verifier). Without git, `run-plan` says so and skips the checks that need it.
- A test command the agents can find: a `test` script in `package.json`, a `Makefile` target, or a line in `CLAUDE.md`. Without one the agents report it and ask; they never invent one.
- Node.js 18 or newer for `workflow-retro` deep mode and for `evals/run-evals.mjs`.
- For the real evals only: a working `claude` login and a budget (the runner caps each run with `--max-budget`).

## Known limits
- Plugin agents cannot ship hooks, so the "write only this one file" rules of `spec-creator`, `implementation-planner` and `implementer` are instructions, not enforced guards. A host that needs enforcement adds its own `PreToolUse` hook.
- `workflow-retro` deep mode reads the local session journals of the running Claude Code installation; their layout is not a public contract and may change.

## Unsupported clients
Claude Code only. Cursor, Codex and other clients are not supported and not tested.
