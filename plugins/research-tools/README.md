# research-tools

Version 1.0.0. A read-only research agent for Claude Code.

## Use case
You need facts before planning or deciding: where something is defined in the repository, what a library's current docs say, how two sources compare. The `researcher` agent answers with a short report in which every claim carries a `path:line` or a URL, and every unanswered part is listed under "Not found / gaps". It never changes anything.

## Components
| Component | Type | Access mode | Tools |
|---|---|---|---|
| `researcher` | agent | read-only | Read, Glob, Grep, WebSearch, WebFetch |

The agent explicitly disallows Write, Edit, NotebookEdit, Bash and Agent. It has no skills, commands, hooks or MCP servers. Other plugins call it as `research-tools:researcher`.

What it returns: a short answer (question, mode, confidence, summary) followed by cited findings with links, conflicts, gaps and sources. When the request is vague it returns only 1 to 4 clarifying questions, each with a best-guess default.

## Requirements
- Claude Code `>=2.1.110` (see COMPATIBILITY.md).
- Web access for WebSearch and WebFetch when you ask web questions. Without it, the agent reports the web part under "Not found / gaps".
- For project questions the agent reads the host repository's `CLAUDE.md` (or `AGENTS.md`), `README` and `docs/` when they exist. If none exist it says so and searches the code directly.

No dependencies on other plugins.

## Install (project scope)
```bash
claude plugin marketplace add https://github.com/polurezov8/dev-digest-ai-marketplace.git --scope project
claude plugin install research-tools@dev-digest-ai-marketplace --scope project
```

## Quick start
Ask Claude to delegate:

```text
Use the researcher agent: where is request validation configured in this repo, and what do the official docs of our validation library say about custom error messages?
```

## Verification
```bash
claude plugin list --json
```
The output lists `research-tools` at version `1.0.0` and enabled. In a session, `/agents` shows `research-tools:researcher`. Ask a vague question such as "look into caching": the agent should answer only with a "Clarification needed" list.

## Support and owner
Owner: the maintainers of dev-digest-ai-marketplace (see `CODEOWNERS` at the repository root). Report problems as issues in that repository.
