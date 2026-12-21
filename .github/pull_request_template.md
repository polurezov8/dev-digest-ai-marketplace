## What changes

<!-- Plugin(s) touched and the change in one or two sentences. -->

## Why

<!-- The problem this solves or the issue it closes. -->

## Version impact

- [ ] No plugin version change (docs, tooling, site)
- [ ] Patch (wording or bug fix, same behaviour)
- [ ] Minor (new capability, existing behaviour kept)
- [ ] Major (changed or removed behaviour, renamed component, new permission)

## Checklist

- [ ] `plugin.json` version bumped and `CHANGELOG.md` updated
- [ ] Dependencies declared with ranges; dependants considered
- [ ] Every agent states its tools list and access mode (read-only or read-write)
- [ ] Plugin references use `${CLAUDE_PLUGIN_ROOT}` or `${CLAUDE_SKILL_DIR}`; no `../` outside the plugin
- [ ] No secrets, absolute paths, user names or product-specific names
- [ ] README and COMPATIBILITY updated where needed
- [ ] `claude plugin validate --strict` passes for the marketplace and each touched plugin
- [ ] `node scripts/check-no-leaks.mjs` passes
- [ ] `node plugins/sdd-engineering/evals/run-evals.mjs --dry-run` passes
- [ ] Reviewed prompts, scripts and permissions with docs/PLUGIN-GUIDELINES.md (permission diff included below if tools or scripts changed)

## Permission diff

<!-- New or changed tools, scripts, network access or file writes. "None" if none. -->
