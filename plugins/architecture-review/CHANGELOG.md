# Changelog

All notable changes to this plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-21

### Added
- Agent `architecture-reviewer`: read-only review of a given set of files against the architecture rules documented in the host repository (CLAUDE.md, ARCHITECTURE.md, docs/architecture*, ADRs, README).
- Fallback mode for repositories without architecture documentation: names the missing docs, judges against four general principles (dependency direction, layering, cohesion, public surface) and labels findings as lower confidence.
- One-word gate line at the end of every report: `Gate: PASS` or `Gate: FAIL`.
- Dependency on `engineering-paved-path ^1.0.0` for the `onion-architecture` and `type-driven-design` skills.
