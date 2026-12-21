---
name: engineering-insights
description: Records non-obvious, evidence-backed engineering insights into the insights file (INSIGHTS.md by default) of each module of the host repository that a task touched, append-only. Use after finishing a coding task, when something non-obvious was found or fixed mid-task, or when asked to record insights, capture learnings, or wrap up a session. Learns the repository's modules from its own docs and files, never from a built-in list.
---

# Engineering insights

Append what a future session could not guess from the code. This skill knows no module names: it learns them from the host repository.

## Host-project inputs

- **Modules.** Find them in this order: the modules or packages the host's `CLAUDE.md` or `AGENTS.md` names; then every directory that already holds an insights file; then workspace folders from the root manifest (`workspaces` in `package.json`, a monorepo config). If none of these gives a module, the whole repository is one module.
- **Insights file.** `INSIGHTS.md` at the module's root, unless the host's docs name another file name or place. If a module has none yet, create it only when an entry survives step 3, with the three headings `Decisions`, `Recurring Errors & Fixes` and `Open Questions`. For a repository with no modules, the file sits at the repository root.
- **Base branch.** The branch the work diverged from: the host's docs name it, else the remote default (`git symbolic-ref --short refs/remotes/origin/HEAD`), else `main`, else `master`. If the host is not a git repository, use the files read and changed this session.
- **Other sources of truth.** The host's `CLAUDE.md` or `AGENTS.md`, module `README`s and any `docs/` standards pages, whichever exist.

## Steps

1. **Find the modules.** List the touched files with `git diff --name-only <base>...HEAD` plus `git status --porcelain` (plain `git diff --name-only` is empty once the work is committed), and add the files read this session. Map each file to its module (see Host-project inputs). A root-only change belongs to the module whose behaviour it affects. When the evidence spans modules, file the entry in the module where the action would be taken, and add a one-line cross-reference entry in the other module's file that names the file holding the full entry.
2. **Read before writing.** Read that module's insights file and `CLAUDE.md` in full when they exist; search the other sources for each point before writing it.
3. **Keep only the non-obvious.** An entry must be actionable cold, by someone who never saw this session. If it is obvious to anyone reading the code, do not write it. Ask: would a future session act differently because of it?
   - Vague: "be careful with the retry setting".
   - Useful: "Changing `DEFAULT_RETRIES` in `jobs/constants.ts` does not change how stored jobs run: each job row carries its own `retries` value with a NOT NULL default, so `job.retries ?? DEFAULT_RETRIES` never falls back; change the stored value instead."
4. **Skip duplicates.** Drop anything already said, even in other words, by the module's insights file, `CLAUDE.md` or `README.md`, the root `CLAUDE.md` or `AGENTS.md`, or the host's standards docs.
5. **Write one bullet per insight**, at the end of the section that fits it (the heading is the category). Open the cited line first and confirm it shows the point. Cite code by `file:line` and a doc by file and section heading, never by line, since a doc's lines move and this entry cannot be edited later. Recurring Errors & Fixes quotes the exact error text; Decisions states the reason. Format:

   ```markdown
   - YYYY-MM-DD — <what to do, and why>. Evidence: `path/to/file.ts:42`
   ```
6. **Append only.** Never edit, reorder or delete an existing entry. To correct one, add a new dated entry that names what it replaces by date, section and the old entry's first words: `Supersedes 2026-01-15, Open Questions, "the panel never resets":`.
7. **Report.** If nothing survives, write nothing and say "No new insights". Otherwise list the entries added, per file.
