# Spec: dev-digest-ai-marketplace

A team marketplace for Claude Code that distributes a spec-driven development (SDD) harness extracted from DevDigest. This file is the build contract; the README and `docs/` are the user-facing documents.

## Goals
1. A separate repository (not inside DevDigest) with a valid Claude Code marketplace: `.claude-plugin/marketplace.json` listing four plugins.
2. Four plugins with clear owners and boundaries: `engineering-paved-path`, `research-tools`, `architecture-review`, `sdd-engineering`. `sdd-engineering` depends on the other three (`^1.0.0`); `architecture-review` depends on `engineering-paved-path`.
3. A static catalog site on GitHub Pages (React, TypeScript, Vite) generated from the repository at build time.
4. A release process: tags `<plugin>--v<version>`, dependencies first; an update to `sdd-engineering@1.1.0`; a `stable` channel for rollback.
5. Documented, runnable cost baseline (`docs/COST-BASELINE.md`) and behaviour evals for `sdd-engineering`.

## Non-goals
- No backend, ratings, download counters or Registry MCP in version one.
- No DevDigest product code, product specs, secrets, memory, caches, absolute paths or DevDigest-specific module names in any plugin.
- No other clients (Cursor, Codex): Claude Code only; COMPATIBILITY.md says so.

## Language
Everything in the repository is English: docs, READMEs, comments, site strings (in one translations file, `site/src/i18n/en.ts`).

## Repository layout (fixed)
```
.claude-plugin/marketplace.json
.github/workflows/validate.yml      # plugin + marketplace validation, leak gate, evals schema check
.github/workflows/site-build.yml     # site tests + build, on every pull request; reused by pages.yml
.github/workflows/pages.yml          # deploy to GitHub Pages on push to main (calls site-build.yml, then deploys)
.github/pull_request_template.md
plugins/<name>/{.claude-plugin/plugin.json, skills/, agents/, evals/, README.md, CHANGELOG.md, COMPATIBILITY.md}
docs/{PLUGIN-GUIDELINES,SITE-SPEC,SECURITY,RELEASES,COST-BASELINE,SPEC}.md
scripts/{build-index.mjs, check-no-leaks.mjs, release.sh, rollback-rehearsal.sh}
site/                                # React + TS + Vite, hash routing, MiniSearch, marked + DOMPurify
CODEOWNERS  CONTRIBUTING.md  README.md
```

## Plugins
| Plugin | Contents | Depends on |
|---|---|---|
| `engineering-paved-path` | shared skills only (no agents): react-best-practices, react-testing-library, next-best-practices, fastify-best-practices, onion-architecture, frontend-architecture, drizzle-orm-patterns, postgresql-table-design, zod, typescript-expert, type-driven-design, security, mermaid-diagram | none |
| `research-tools` | agent `researcher` (read-only) | none |
| `architecture-review` | agent `architecture-reviewer`, generalised: reads the host repository's own architecture docs; says so when there are none | `engineering-paved-path ^1.0.0` |
| `sdd-engineering` | agents `spec-creator`, `implementation-planner`, `implementer`, `plan-verifier`; skills `run-plan`, `workflow-retro` (with its script), `engineering-insights` (generalised); `evals/` | `engineering-paved-path ^1.0.0`, `research-tools ^1.0.0`, `architecture-review ^1.0.0` |

Rules for every plugin:
- Sources come from DevDigest `origin/main` (`.claude/agents`, `.claude/skills`) read with `git -C ~/Desktop/dev-digest show origin/main:<path>`; copy, then do an editorial pass.
- Strip: `devdigest`, `DevDigest`, `reviewer-core`, `@devdigest/*`, `server/`, `client/`, `pnpm` assumptions, `specs/<date>-<feature>/` paths that only exist in DevDigest, absolute paths, usernames, org names, the words "course" and "homework". Replace with explicit inputs (the agent asks or reads the host repo's `CLAUDE.md`/`README`/`docs/`), and say what happens when the input is missing (e.g. no test command found: report it, do not invent one).
- Plugin-level file references use `${CLAUDE_PLUGIN_ROOT}`; scripts inside a skill use `${CLAUDE_SKILL_DIR}`. No `../` outside the plugin directory.
- Skills and agents of other plugins are referenced by namespace: `engineering-paved-path:react-best-practices`, `research-tools:researcher`, `architecture-review:architecture-reviewer`.
- Each agent states its tools list and access mode (read-only or read-write) in frontmatter and in the README.
- `plugin.json`: `name`, `version` ("1.0.0"), `description`, `author`, `license`, `keywords`, `dependencies` (objects with `name` and `version` range), no credentials.
- Each plugin has README (use case, components, requirements, install commands for project scope, quick start, verification, support/owner), CHANGELOG (Keep a Changelog style), COMPATIBILITY (Claude Code `>=2.1.110`, tested on the local version, unsupported clients named).
- Commands are not used; hooks and MCP are not used in version one.

## Evals (sdd-engineering)
- `plugins/sdd-engineering/evals/cases.json`: positive, negative and workflow cases, each with a prompt, the expected artifacts and deterministic assertions (regex or file checks; no LLM judge).
- `plugins/sdd-engineering/evals/run-evals.mjs`: runs each case with `claude -p --plugin-dir ... --output-format json` in a temporary copy of a fixture project (`evals/fixture/`), writes a JSON report with per-case pass/fail, `total_cost_usd`, token usage, `num_turns`, `duration_ms`. Option `--cases <ids>` and `--runs N`. A `--dry-run` that only validates `cases.json` shape (used in CI without a model).
- Negative case: an unrelated request must not activate the SDD workflow.
- Version 1.1.0 adds a case: a spec with a required requirement that has no acceptance criterion must not be completed (`spec-creator` behaviour). Version 1.0.0 does not pass it.

## Catalog site (see docs/SITE-SPEC.md)
- `scripts/build-index.mjs` reads `.claude-plugin/marketplace.json`, each `plugin.json`, READMEs, CHANGELOGs, COMPATIBILITY, and component frontmatter, and writes `site/public/index.json`, `releases.json`, `stats.json`, `bodies/`. Generated files are not committed.
- Site routes (hash): `#/`, `#/search`, `#/plugin/<name>`, `#/artifact/<id>`, `#/whats-new`, `#/getting-started`.
- Search with MiniSearch over name, description, keywords, README and `SKILL.md`/agent body; markdown via `marked` + DOMPurify. Detail pages show version, owner, compatibility, dependencies, contents and `claude plugin marketplace add` plus `claude plugin install <name>@dev-digest-ai-marketplace --scope project` with a Copy button. Dark first, light option, command palette (Cmd/Ctrl-K). Design reference: `Catalog.dc.html` (provided by the course, kept outside the repo, summary in the task).
- Real data only. Base path for Pages is `/dev-digest-ai-marketplace/`.

## Release and channels
- Tags: `engineering-paved-path--v1.0.0`, `research-tools--v1.0.0`, `architecture-review--v1.0.0`, then `sdd-engineering--v1.0.0`; later `sdd-engineering--v1.1.0`. `scripts/release.sh <plugin>` runs `claude plugin validate --strict`, evals schema check, `claude plugin tag --dry-run`, then (only with `--push`) `claude plugin tag --push`.
- Channels: `main` is `latest`. A branch `stable` holds a `marketplace.json` named `dev-digest-ai-marketplace-stable` pinned by being the 1.0.0 commit; users add it with `claude plugin marketplace add polurezov8/dev-digest-ai-marketplace#stable`. `scripts/rollback-rehearsal.sh` prints and optionally runs the documented command sequence (remove the current channel, add stable, install, reload, smoke eval).
- There is no rollback command in Claude Code; docs say so and describe the procedure.

## Validation (CI, no model calls)
`claude plugin validate . --strict`, `claude plugin validate ./plugins/<each> --strict`, `node scripts/check-no-leaks.mjs` (fails on the forbidden strings above, secrets patterns, absolute paths, non-English comments in text files except site translations), `node scripts/build-index.mjs` and `cd site && npm ci && npm run build` in a separate job, `node plugins/sdd-engineering/evals/run-evals.mjs --dry-run`.

## Acceptance (maps to homework H1 to H12)
A1 four plugins validate with `--strict`; A2 dependencies resolve (`claude plugin list --json` shows no dependency errors) after install; A3 leak gate green; A4 site builds and lists 4 plugins with real skill and agent counts; A5 tags exist per plugin; A6 evals dry-run green in CI, real evals pass locally; A7 the install project loads `sdd-engineering` with project scope and a PR holds its `.claude/settings.json`; A8 update to 1.1.0 passes old and new evals; A9 stable channel reinstalls 1.0.0 and the smoke eval passes; A10 `docs/COST-BASELINE.md` has baseline, one optimisation, quality gate and an honest result.
