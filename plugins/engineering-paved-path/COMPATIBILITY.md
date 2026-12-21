# Compatibility

| Item | Value |
|---|---|
| Plugin version | 1.0.0 |
| Claude Code minimum | `>=2.1.110` |
| Tested on | Claude Code 2.1.353 (macOS) |
| Components | skills only (no agents, commands, hooks or MCP servers) |
| Dependencies | none |

## Runtime notes

- `typescript-expert/scripts/ts_diagnostic.py` needs `python3` on `PATH`. It only reads the project and prints a report.
- The skills target TypeScript projects (React, Next.js, Fastify, Drizzle, PostgreSQL, Zod). They are inert in other stacks.

## Unsupported clients

Claude Code only. Cursor, Codex, Gemini CLI and other agent clients are not supported and not tested: this plugin uses the Claude Code plugin format and namespaced skill references.
