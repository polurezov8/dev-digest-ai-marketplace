# Contributing

This repository is a Claude Code plugin marketplace. A change is either a new plugin, a change to an existing plugin, or a change to repository tooling and documents. All of it is in English.

## Structure

```
.claude-plugin/marketplace.json     # catalog: name, owner, one entry per plugin
plugins/<name>/
  .claude-plugin/plugin.json        # the manifest, source of truth for the version
  skills/<skill>/SKILL.md           # skills (optionally with scripts)
  agents/<agent>.md                 # agents
  evals/                            # behaviour evals (where the plugin has them)
  README.md  CHANGELOG.md  COMPATIBILITY.md
docs/                               # guidelines, security, releases, spec
scripts/                            # build-index, leak check, release, rollback rehearsal
site/                               # the catalog site
```

Commands, hooks and MCP servers are not used in version one. If a plugin needs one, open an issue first.

## Manifest fields

`plugins/<name>/.claude-plugin/plugin.json` must have:

| Field | Rule |
|---|---|
| `name` | Lowercase letters, digits and hyphens. Equals the folder name and the catalog entry name |
| `version` | SemVer. Only `plugin.json` holds it; the catalog entry has no version |
| `description` | One sentence: what it does and for whom |
| `author` | Object with `name` |
| `license` | SPDX identifier |
| `keywords` | Short list used by the site search |
| `dependencies` | Array of objects `{ "name": "<plugin>", "version": "^1.0.0" }`; empty or absent when none |

No credentials, tokens, absolute paths or user names anywhere in the manifest.

## Dependency rules

- A dependency is declared in `plugin.json`, never assumed. Reference its parts by namespace, for example `engineering-paved-path:react-best-practices`, `research-tools:researcher`.
- Use a caret range on the major version (`^1.0.0`).
- No cycles. The current graph: `sdd-engineering` depends on `engineering-paved-path`, `research-tools` and `architecture-review`; `architecture-review` depends on `engineering-paved-path`.
- Release dependencies first (see [docs/RELEASES.md](docs/RELEASES.md)).
- A breaking change to a plugin that others depend on needs a major version and a coordinated update of its dependants.

## Checks

CI runs these on every pull request and push to `main`. Run them locally before you open the pull request:

```sh
claude plugin validate . --strict
claude plugin validate ./plugins/<name> --strict      # each plugin you touched
node scripts/check-no-leaks.mjs
node plugins/sdd-engineering/evals/run-evals.mjs --dry-run
```

The leak check fails on product-specific names from the forbidden list in `docs/SPEC.md`, secret patterns, absolute home paths and non-English text. Intentional exceptions live in the `ALLOWLIST` constant at the top of `scripts/check-no-leaks.mjs`; adding to it needs a reason in the pull request.

## Pull request checklist

The pull request template repeats this list.

- [ ] `plugin.json` version bumped with the right SemVer step, and `CHANGELOG.md` has an entry
- [ ] Dependencies declared and ranges correct
- [ ] Each agent states its tools list and access mode (read-only or read-write) in frontmatter and in the README
- [ ] Plugin file references use `${CLAUDE_PLUGIN_ROOT}` or `${CLAUDE_SKILL_DIR}`; no `../` outside the plugin
- [ ] No secrets, absolute paths, user names or product-specific names
- [ ] README, CHANGELOG and COMPATIBILITY updated
- [ ] Validation, leak check and evals dry-run pass locally
- [ ] Prompt, script and permission changes reviewed with the checklist in [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md)
- [ ] Negative eval added or still passing for any behaviour change in `sdd-engineering`
