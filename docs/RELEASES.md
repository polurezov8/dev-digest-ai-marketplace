# Releases

## Versions and tags

Plugins use SemVer (meaning for prompts is in [PLUGIN-GUIDELINES.md](PLUGIN-GUIDELINES.md)). `plugin.json` holds the version. A release is a git tag named `<plugin>--v<version>`, created by `claude plugin tag`, which also checks that `plugin.json` and the catalog entry agree.

Version one tags:

```
engineering-paved-path--v1.0.0
research-tools--v1.0.0
architecture-review--v1.0.0
sdd-engineering--v1.0.0
```

## Order: dependencies first

Release a plugin only after everything it depends on is tagged:

1. `engineering-paved-path` and `research-tools` (no dependencies, either order)
2. `architecture-review` (needs `engineering-paved-path`)
3. `sdd-engineering` (needs all three)

Use the script. It validates, checks the evals schema, runs `claude plugin tag --dry-run`, and pushes the tag only with `--push`:

```sh
scripts/release.sh engineering-paved-path            # dry run
scripts/release.sh engineering-paved-path --push     # create and push the tag
```

## Three separate operations

Getting a new version into a session takes three steps. They are independent and none implies another.

| Operation | Command | Effect |
|---|---|---|
| Catalog update | `claude plugin marketplace update <marketplace>` | Refreshes the list of available plugins and versions. Installs nothing |
| Plugin update | `claude plugin update <plugin>@<marketplace> --scope project` | Fetches the new version of an installed plugin |
| Reload | `/reload-plugins` in the session | Loads the installed version into the running session |

After a catalog update alone, nothing changes for the user. After a plugin update without a reload, the running session still has the old text.

## Auto-update

- Off by default for third-party marketplaces, including this one.
- Per marketplace: the auto-update toggle in the plugin manager, or `autoUpdate` on the marketplace in `extraKnownMarketplaces` in settings.
- Environment: `DISABLE_AUTOUPDATER` turns the updater off; `FORCE_AUTOUPDATE_PLUGINS` keeps plugin auto-update on even when the updater is disabled.
- Teams that want reviewed updates leave it off and update through a pull request that changes the project settings.

## Channels

- `main` is `latest`: the newest released plugins.
- `stable`: a branch whose marketplace file is named `dev-digest-ai-marketplace-stable` and is branched from the 1.0.0 commit. It keeps the same four plugins at their 1.0.0 content.

Create the stable branch once, from the commit that carries all four `--v1.0.0` tags:

```sh
git switch -c stable <commit-of-1.0.0>
# edit .claude-plugin/marketplace.json: "name": "dev-digest-ai-marketplace-stable"
git commit -am "Stable channel: dev-digest-ai-marketplace-stable at 1.0.0"
git push origin stable
```

Users add it with the `#stable` ref:

```sh
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git#stable --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace-stable --scope project
```

Only fixes that are safe for 1.0.x go to `stable`. It does not follow `main`.

## Rollback

Claude Code has no rollback command. Going back is a reinstall from a channel that holds the older version. Procedure:

1. Remove the current plugin: `claude plugin uninstall sdd-engineering@dev-digest-ai-marketplace --scope project`.
2. Remove the current marketplace: `claude plugin marketplace remove dev-digest-ai-marketplace`.
3. Add the stable channel: `claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git#stable --scope project`.
4. Install: `claude plugin install sdd-engineering@dev-digest-ai-marketplace-stable --scope project`.
5. Run `/reload-plugins`.
6. Run the smoke eval and check `claude plugin list --json` for dependency errors.

`scripts/rollback-rehearsal.sh` prints this sequence and runs it only on request. Rehearse in a throwaway project, not in a real one.

Rollback restores plugin content only. It does not clean up what a plugin did: hooks, daemons, scheduled jobs and credentials are removed separately (see [SECURITY.md](SECURITY.md)).

## Deprecation and revocation

- **Deprecate.** Announce in the plugin `CHANGELOG.md` and README, name the replacement, keep the plugin in the catalog for at least one minor release, then remove it.
- **Revoke.** For an unsafe release, follow [SECURITY.md](SECURITY.md). Removing the catalog entry or the tag stops new installs but does not touch installed copies, so every consumer must uninstall and the owner must clean up credentials and persistence.

## Rehearsal log

Rehearsed on 2026-12-21 in a separate project that had its own `CLAUDE.md` and tests and none of these plugins (project scope, Claude Code 2.1.353 as noted by hand; the reports do not record the CLI version). The reports are in `docs/evidence/`.

| Step | Command or check | Result |
|---|---|---|
| Install 1.0.0 | `claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project`, then `claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project` | four plugins enabled, three dependencies pulled, no dependency errors in `claude plugin list --json` |
| Telemetry | a fresh `claude -p` with `--output-format stream-json --verbose`, the `init` event | lists `sdd-engineering` version `1.0.0` |
| Workflow | spec, owner approval, plan, `/sdd-engineering:run-plan` | 24 tests passing, red tests committed first |
| Update | `marketplace update`, then `plugin update`, then a new session | the first step leaves 1.0.0 in place; after the second the listing and the `init` event show `1.1.0` |
| New behaviour | a spec with a requirement that has no measure | `## Requirement coverage` marks it `UNCOVERED`, `Status: draft` |
| Smoke eval on 1.1.0 | `run-evals.mjs --installed <project>` (guard, complete, gap) | 3 of 3 passed ([`smoke-installed-1.1.0.json`](evidence/smoke-installed-1.1.0.json)) |
| Rollback | uninstall, `prune`, remove the marketplace, add `...git#stable`, install `sdd-engineering@dev-digest-ai-marketplace-stable` | listing and `init` event show `1.0.0` |
| Smoke eval on the stable channel | `run-evals.mjs --installed <project>` (spec, plan, guard) | 3 of 3 passed ([`smoke-installed-stable-1.0.0.json`](evidence/smoke-installed-stable-1.0.0.json)) |
| Back to latest | remove the stable marketplace, add the main one, install | `1.1.0` again |

Notes from the rehearsal:
- The `owner/repo` shorthand makes Claude Code look up dependency tags over SSH; without a GitHub SSH key it falls back to the marketplace copy and warns. The HTTPS URL avoids that.
- The dependency plugins show a version such as `1.0.0-78743ccaa3d2`: the declared version plus the commit it was resolved from, which is the exact-artifact evidence the version number alone does not give.
- In smoke mode the eval runner writes its setup files into the project and removes everything it created afterwards; assertions look only at files the run created or changed.
