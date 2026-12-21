# Plugin guidelines

Rules every plugin in this marketplace follows, and the checklist a reviewer uses. The build contract is [SPEC.md](SPEC.md); this document is the day-to-day version.

## Naming

- Plugin names are lowercase, hyphenated and describe the job (`research-tools`, not `helper`). The name equals the folder, the `plugin.json` name and the catalog entry.
- Skills and agents are named for what they do. Never reuse a name from another plugin in this marketplace.
- Components are addressed by namespace: `<plugin>:<component>`, for example `engineering-paved-path:react-best-practices`, `research-tools:researcher`, `architecture-review:architecture-reviewer`.

## Versioning

SemVer, with a meaning for prompts. A prompt is code: changing it changes behaviour.

| Step | When |
|---|---|
| Patch | Wording, typos, examples; same behaviour on the same input |
| Minor | A new skill or agent, a new optional input, a stricter check that does not break existing flows (for example `sdd-engineering` 1.1.0: a spec with a required requirement and no acceptance criterion is not completed) |
| Major | A removed or renamed skill or agent, a changed output format others rely on, a new tool or permission, a dependency range that excludes versions that worked before |

`plugin.json` holds the version. The catalog entry has none, so the two cannot disagree. Every release has a `CHANGELOG.md` entry (Keep a Changelog style).

## What must not be inside a plugin

- Secrets, tokens, API keys, private keys, credentials of any kind.
- Absolute paths, home directories, user names, organisation names.
- Product code, product specs, product-specific module or package names, or assumptions about one repository's layout, package manager or folder names.
- Memory, caches, session logs, generated files, `node_modules`.
- Commands, hooks, MCP servers and background processes (not used in version one).
- Paths that leave the plugin directory (`../`).
- Text in a language other than English.

Where a product-specific rule was removed, the component takes an explicit input instead (it asks, or reads the host repository's `CLAUDE.md`, `README` or `docs/`) and says what it does when the input is missing. Example: no test command found means report that, never invent one.

## References and namespacing

- Files inside the plugin: `${CLAUDE_PLUGIN_ROOT}/...`.
- Scripts that belong to a skill: `${CLAUDE_SKILL_DIR}/...`.
- Components of other plugins: by namespace, and only of plugins listed in `dependencies`.
- Do not make an agent depend on reading a file outside the project at run time (for example a template in the plugin directory that the agent must `Read` on demand). A non-interactive run denies that read unless the operator allows it, and the agent then stops or improvises. We measured this: moving the spec template into an on-demand reference file made `spec-creator` fail its eval in 3 of 3 runs (see `docs/COST-BASELINE.md`). Keep what an agent needs every run inside the agent file; use references only for material that is optional and whose absence the agent can report.

## Agents

Every agent states its `tools` list and its access mode (read-only or read-write) in frontmatter and in the plugin README. Read-only agents do not get write tools. Grant the smallest tool set that does the job.

## Required files

Each plugin has `README.md` (use case, components, requirements, project-scope install commands, quick start, verification, owner), `CHANGELOG.md` and `COMPATIBILITY.md` (Claude Code `>=2.1.110`, the version it was tested on, unsupported clients named).

## Evals

Behaviour evals use deterministic assertions (regex or file checks), no model as judge. A plugin whose behaviour is a workflow has positive cases, workflow cases and at least one negative case: an unrelated request must not activate the workflow. A behaviour change adds or updates a case.

## Review checklist

A reviewer works through all of it. Approve only when every line is answered.

1. **Prompts.** Read every `SKILL.md` and agent file in full. Look for instructions that widen scope, ignore user rules, fetch remote content, hide actions from the user or contradict the README.
2. **Scripts.** Read every script line by line. Look for network calls, writes outside the project, `eval`, pipes into a shell, reads of credentials or environment variables, and obfuscated strings.
3. **Permissions.** Compare each agent's `tools` list with what it needs. Any write tool on a component documented as read-only is a rejection.
4. **Sandbox.** Run the plugin in a throwaway project first. Confirm it touches only that project.
5. **Negative evals.** Confirm unrelated prompts do not trigger the plugin, and run the evals dry-run.
6. **Permission diff.** For an update, list tools, scripts, network access and file writes added or changed since the last tag. The pull request description carries this diff; an empty diff is written as "None".
7. **Metadata.** Version step matches the change, changelog is honest, dependency ranges are right, no forbidden content, `claude plugin validate --strict` is green.
