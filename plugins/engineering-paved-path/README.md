# engineering-paved-path

Shared engineering skills for TypeScript web teams. The plugin holds guidance only: no agents, commands, hooks or MCP servers. Claude loads a skill when its description matches the task, so the guidance reaches the work without anyone typing a command.

## Use case

Install it when a team wants one agreed set of best practices for a React, Next.js and Node stack, available to every Claude Code session in the project. The other plugins of this marketplace depend on it: `architecture-review` and `sdd-engineering` refer to these skills by name (`engineering-paved-path:<skill>`).

## Components

All components are skills. Access mode: skills are instructions, they grant no tools.

| Skill | Purpose | Activates when |
|---|---|---|
| `react-best-practices` | Modern React anti-pattern catalog: component design, state, hooks, performance, data fetching | Writing, reviewing or refactoring React components, hooks and state |
| `react-testing-library` | React Testing Library with Vitest: setup, query priority, async patterns, mocking, anti-patterns | Writing, reviewing or setting up React component and hook tests |
| `next-best-practices` | Next.js file conventions, RSC boundaries, data patterns, metadata, error handling, route handlers, assets, bundling | Writing or reviewing Next.js code (background reference, not user-invocable) |
| `fastify-best-practices` | Fastify routes, plugins, schemas, hooks, errors, performance, testing, deployment | Building, configuring or debugging a Fastify server |
| `onion-architecture` | Backend rings (inbound edge, application, domain, outbound edge) and inward-pointing dependencies | Deciding where backend code goes, adding an integration, reviewing layering |
| `frontend-architecture` | Feature-folder client structure: thin pages, views, hooks, styles, i18n, naming, tests | Deciding where client code goes, reviewing a client diff |
| `drizzle-orm-patterns` | Drizzle ORM schemas, queries, relations, transactions, migrations | Any Drizzle ORM development |
| `postgresql-table-design` | PostgreSQL data types, constraints, indexing and performance patterns | Designing or reviewing a PostgreSQL schema |
| `zod` | Zod parsing, schemas, errors, composition, refinements, performance | Defining Zod schemas, using `safeParse` or `z.infer` |
| `typescript-expert` | Type-level programming, tsconfig, performance, migration, tooling, a diagnostic script | TypeScript type errors, tsconfig or tooling questions |
| `type-driven-design` | Eleven type rules: branded ids and units, parse at the boundary, unions, exhaustiveness, `null` vs zero | Designing or reviewing types and contracts |
| `security` | OWASP Top 10:2025 checklists and examples for web apps and APIs | Reviewing code for vulnerabilities, auth, input handling, secrets |
| `mermaid-diagram` | Mermaid flowcharts, sequence, class, ER and state diagrams | Asked to visualise a workflow, architecture or data model |

`typescript-expert` ships a helper script, `scripts/ts_diagnostic.py`, which prints a read-only TypeScript project diagnostic. Run it from the project root with `python3 ${CLAUDE_SKILL_DIR}/scripts/ts_diagnostic.py`.

## Host repository inputs

`onion-architecture`, `frontend-architecture` and `type-driven-design` are checkers. They read the host repository's own conventions first (`CLAUDE.md`, `README`, `docs/`) and follow them where they differ. When the repository documents none, they apply their defaults, say so, and state the folder mapping they assumed. When no typecheck command can be found they report it instead of inventing one.

## Requirements

- Claude Code `>=2.1.110` (see `COMPATIBILITY.md`).
- No dependencies on other plugins.
- `typescript-expert`'s script needs `python3` and, for a useful report, a TypeScript project.

## Install (project scope)

```
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project
claude plugin install engineering-paved-path@dev-digest-ai-marketplace --scope project
```

## Quick start

Open Claude Code in a TypeScript project and ask for a task the skills cover, for example "add a Zod schema for the signup form" or "review this route handler against our layering". Claude loads the matching skill by itself.

## Verification

```
claude plugin list --json
claude plugin validate ./plugins/engineering-paved-path --strict
```

The first command lists `engineering-paved-path` as enabled with no errors. Inside a session, `/skills` shows the thirteen skills under the `engineering-paved-path` namespace.

## Support and owner

Owner: `@polurezov8` (see `CODEOWNERS`). Report problems as an issue on the marketplace repository.
