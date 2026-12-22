# Security

A plugin is text that steers an agent plus scripts that run with the session's tools. Treat installing one like adding a dependency that can read and write your project.

## Rules for authors

- No secrets of any kind in a plugin: no tokens, keys, credentials, `.env` content, memory or session logs. The leak gate (`scripts/check-no-leaks.mjs`) fails on common secret patterns.
- No absolute paths and no user names. Use `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}`.
- Least privilege: each agent lists its tools and its access mode. Read-only components get read-only tools.
- No hooks, MCP servers or background processes in version one, because they persist outside a single session.
- Scripts are plain, readable and local. No downloads, no pipes into a shell, no network unless the plugin README names the host and the reason.

## Permission review

Every pull request that changes a prompt, script or tools list gets the review checklist in [PLUGIN-GUIDELINES.md](PLUGIN-GUIDELINES.md): read prompts and scripts, check permissions, try it in a sandbox project, run negative evals, and write the permission diff. Installing at project scope means the plugin set is also reviewed in the consuming project's own pull request.

Consumers: install with `--scope project` so the change to `.claude/settings.json` is visible in review, and keep auto-update off for this marketplace unless you accept unreviewed versions.

## What the tool lists do and do not enforce

- Write boundaries ("owned paths only", "writes only spec.md and plan.md") are instructions in the prompt. The tools list cannot scope paths, so `implementer`, `spec-creator` and `implementation-planner` could write elsewhere if injected text steered them. Review the diff, and run `implementer` in a worktree or a sandbox project.
- `implementer` has `Bash`; the prompt limits it to the test commands, the tools list does not.
- "Read-only" for `researcher` means no local writes. It can still fetch URLs, so repository content could leave through a URL if injected text asked for it. The prompt forbids putting repository content into queries or URLs; do not point it at a repository that holds secrets.

## After an unsafe release

Deleting a catalog entry or a tag does not remove copies that are already installed. Work in this order:

1. **Stop the spread.** Mark the release withdrawn in the plugin `CHANGELOG.md`, point the `stable` branch at the last good commit, and publish a fixed patch release if one is possible. Say clearly in the repository which versions are affected.
2. **Revoke credentials.** Anything the plugin could read or was given (tokens, keys, cloud credentials, CI secrets) is treated as exposed. Revoke and rotate it. Do not wait to prove it was read.
3. **Remove persistence.** Check for what the plugin could have left behind: shell profile edits, cron or launch agents, git hooks, edits to `.claude/settings.json` or `CLAUDE.md`, new files outside the project. Remove them. Plugin removal does not clean these.
4. **Remove the plugin everywhere.** Each consumer runs `claude plugin uninstall <name>@<marketplace> --scope project` and merges the settings change. Delete the version from the plugin cache on affected machines.
5. **Review what the session did.** Look at the git history and the changes made while the unsafe version was active.
6. **Write it up.** Record what happened, which versions, and what changed in the process so it does not recur.

## Reporting

Report a vulnerability or an unsafe plugin privately to the repository owner, `@polurezov8`, through GitHub's private security advisory for this repository ("Report a vulnerability" on the Security tab). Do not open a public issue with exploit details. Include the plugin, the version, what it does and how to reproduce it.
