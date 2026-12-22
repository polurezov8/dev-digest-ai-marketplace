# architecture-review

A read-only architecture reviewer for Claude Code. It reviews a set of changed files against the architecture rules your own repository has written down, and ends with a one-word gate: `Gate: PASS` or `Gate: FAIL`.

## Use case
Run it after an implementation step, or on named files, to catch layer violations, wrong dependency directions, deep imports across package boundaries and type-rule breaks before a human reviews the change.

## Components
| Component | Type | Access mode | Tools |
|---|---|---|---|
| `architecture-reviewer` | agent | read-only | Read, Glob, Grep |

The agent has no Write, Edit, Bash or Agent tool and never changes files. It preloads `engineering-paved-path:onion-architecture` and `engineering-paved-path:type-driven-design` as checklists.

## How it judges
1. It reads the host repository's own architecture documentation: `CLAUDE.md`, `AGENTS.md`, `ARCHITECTURE.md`, `README.md`, `docs/architecture*`, ADRs, and the docs of the packages the files touch.
2. Documented mode: it checks the files against the layers, dependency directions, contract and type rules found there. Every finding cites the doc and section, with evidence from grep.
3. Fallback mode: when the repository documents no architecture, the report says "no architecture documentation found", and the agent judges against four named principles: dependency direction, layering, cohesion, public surface. Those findings are labelled `lower (general principle)` and are never rated `blocker`.
4. The report ends with `Gate: FAIL` if there is at least one `blocker` or `major` finding, otherwise `Gate: PASS`.

## Requirements
- Claude Code `>=2.1.110`.
- Plugin `engineering-paved-path` `^1.0.0` (declared as a dependency).
- A list of files to review, or a change or feature folder with a task list or plan. The agent cannot run `git diff`; with no scope it asks for one and reviews nothing.

## Install (project scope)
```bash
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project
claude plugin install architecture-review@dev-digest-ai-marketplace --scope project
```
The dependency `engineering-paved-path` is resolved from the same marketplace.

## Quick start
Ask Claude Code in your repository:

```text
Use the architecture-review:architecture-reviewer agent on src/orders/service.ts and src/orders/routes.ts.
```

## Verification
```bash
claude plugin list --json    # architecture-review and engineering-paved-path both enabled, no dependency errors
claude plugin validate ./plugins/architecture-review --strict
```
Then run the quick start on a file you know violates a documented rule: the report should cite your doc and end with `Gate: FAIL`. On a repository with no architecture docs, the Scope section should say so and findings should be marked lower confidence.

## Support and owner
Owner: Platform Engineering (see `CODEOWNERS` in the marketplace repository). Report problems as issues in the marketplace repository.
