# Changelog

All notable changes to this plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-21

### Added
- Thirteen skills: `react-best-practices`, `react-testing-library`, `next-best-practices`, `fastify-best-practices`, `onion-architecture`, `frontend-architecture`, `drizzle-orm-patterns`, `postgresql-table-design`, `zod`, `typescript-expert`, `type-driven-design`, `security`, `mermaid-diagram`.
- Generic skills (React, Next.js, Fastify, Drizzle, PostgreSQL, Zod, TypeScript, security, Mermaid) imported with their references and scripts.
- `onion-architecture`, `frontend-architecture` and `type-driven-design` rewritten as stack-level checkers: they read the host repository's own conventions first and state what they assumed when there are none.

### Removed
- Evals and package metadata files that only served the original skill authors.
