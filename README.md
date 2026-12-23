# dev-digest-ai-marketplace

A team marketplace for Claude Code. It distributes a spec-driven development (SDD) harness as four plugins that you install per project, review in a pull request and update on purpose.

Catalog site: https://polurezov8.github.io/dev-digest-ai-marketplace/

Claude Code only. Other clients are not supported (see each plugin's `COMPATIBILITY.md`). Minimum Claude Code version: `2.1.110`.

## Plugins

| Plugin | What it gives you | Access | Depends on |
|---|---|---|---|
| `engineering-paved-path` | Shared engineering skills (React, Next.js, Fastify, onion and frontend architecture, Drizzle, PostgreSQL, Zod, TypeScript, security, diagrams) | skills only | none |
| `research-tools` | Agent `researcher` | read-only | none |
| `architecture-review` | Agent `architecture-reviewer` | read-only | `engineering-paved-path ^1.0.0` |
| `sdd-engineering` | Agents `spec-creator`, `implementation-planner`, `implementer`, `plan-verifier`; skills `run-plan`, `workflow-retro`, `engineering-insights`; behaviour evals | see the plugin README | `engineering-paved-path`, `research-tools`, `architecture-review` (all `^1.0.0`) |

```mermaid
graph TD
  sdd[sdd-engineering] --> epp[engineering-paved-path]
  sdd --> rt[research-tools]
  sdd --> ar[architecture-review]
  ar --> epp
```

Installing `sdd-engineering` pulls in the other three automatically.

## Install

Run in the project that should get the plugins. Project scope writes to `.claude/settings.json`, so the change goes through a pull request and the whole team gets the same set.

```sh
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project
```

The `owner/repo` shorthand (`polurezov8/dev-digest-ai-marketplace`) also works, but Claude Code then looks up release tags over SSH; on a machine without a GitHub SSH key it falls back to the marketplace copy and warns. The HTTPS URL above resolves the dependency tags without a key.

Then, inside a running Claude Code session, load the plugins without restarting:

```
/reload-plugins
```

Check that everything resolved:

```sh
claude plugin list --json
```

## Update

Updating is three separate operations (see [docs/RELEASES.md](docs/RELEASES.md)):

```sh
claude plugin marketplace update dev-digest-ai-marketplace   # 1. refresh the catalog
claude plugin update sdd-engineering@dev-digest-ai-marketplace --scope project   # 2. fetch the new plugin version
```

```
/reload-plugins                                                # 3. load it in the running session
```

Auto-update is off by default for third-party marketplaces. Turn it on per marketplace only if you accept new versions without a review.

## Stable channel

`main` is the `latest` channel. The branch `stable` carries a marketplace named `dev-digest-ai-marketplace-stable` that stays on the 1.0.0 release. Use it to stay on a known-good version or to roll back:

```sh
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git#stable --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace-stable --scope project
```

Claude Code has no rollback command; [docs/RELEASES.md](docs/RELEASES.md) describes the procedure.

## Documents

| Document | For |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Adding or changing a plugin |
| [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md) | Rules every plugin follows and the review checklist |
| [docs/SECURITY.md](docs/SECURITY.md) | Permission review, unsafe releases, reporting |
| [docs/RELEASES.md](docs/RELEASES.md) | Versions, tags, channels, rollback |
| [docs/COST-BASELINE.md](docs/COST-BASELINE.md) | Cost baseline and the optimisation result |
| [docs/SPEC.md](docs/SPEC.md) | The build contract |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Every pull request is validated by CI (`.github/workflows/validate.yml` for plugins and `.github/workflows/site-build.yml` for the site) and reviewed by the owners in `CODEOWNERS`.
