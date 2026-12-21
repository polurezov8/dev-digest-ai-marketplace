# Compatibility

| Item | Value |
|---|---|
| Client | Claude Code only |
| Minimum version | `>=2.1.110` |
| Tested on | Claude Code 2.1.353 |
| Plugin version | 1.0.0 |
| Required plugins | `engineering-paved-path` `^1.0.0` |
| Components | 1 agent, 0 skills, no commands, hooks or MCP servers |
| Tools used by the agent | Read, Glob, Grep (read-only) |

## Unsupported clients
Cursor, Codex and other clients are not supported. The agent format and the plugin namespace (`engineering-paved-path:...`) are specific to Claude Code.

## Notes
- The agent needs no shell, no network and no language toolchain. It works on any language the host repository uses, because it reads code with Grep and Read.
- Without `engineering-paved-path` installed the dependency resolver reports an error; install it first (or let the resolver install it).
