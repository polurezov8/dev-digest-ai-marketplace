# Catalog site specification

The site is a static discovery UI for the marketplace. The install source stays Git; the site only shows what the repository holds. Everything on it is generated from the repository at build time. There is no backend, no ratings and no counters.

Stack: React 18, TypeScript (strict), Vite, MiniSearch, marked and DOMPurify. No UI framework and no router package. All user-facing text lives in `site/src/i18n/en.ts`.

## Data pipeline

`node scripts/build-index.mjs [--root <repo>] [--out <dir>]` (zero dependencies) reads:

- `.claude-plugin/marketplace.json` (name, owner, plugin list; only local `source` strings are supported, others are skipped with a warning);
- per plugin: `.claude-plugin/plugin.json`, `README.md`, `CHANGELOG.md`, `COMPATIBILITY.md`, `skills/*/SKILL.md`, `agents/*.md`.

It writes into `site/public/` (all gitignored): `index.json`, `releases.json`, `stats.json` and `bodies/*.md`. The environment variable `MARKETPLACE_REPO` (`owner/repo`) sets the install and GitHub links; the default is `polurezov8/dev-digest-ai-marketplace`.

Missing optional files give a warning and an empty section, never a crash. A missing `marketplace.json` or an invalid `plugin.json` fails the build.

### index.json

```
{
  marketplace: { name, owner, repo, repoUrl, description },
  plugins: PluginEntry[],
  entries: ComponentEntry[]        // skills and agents
}
```

PluginEntry: `id` (`plugin:<name>`), `kind: "plugin"`, `name`, `plugin`, `description`, `keywords`, `owner`, `license`, `version`, `updated` (date of the current version in the changelog, or empty), `compatibility` (short label such as `Claude Code >=2.1.110`), `dependencies` (`{name, version}` with the range), `counts {skill, agent}`, `components` (ids), `body`, `changelog`, `compat` (file names in `bodies/`), `githubUrl`, `searchText`.

ComponentEntry: `id` (`skill:<plugin>/<name>` or `agent:<plugin>/<name>`), `kind`, `name`, `plugin`, `description`, `keywords` and `owner` and `version` (inherited from the plugin), `tools` (from `tools` or `allowed-tools`), `access` (agents only: the frontmatter field `access` if present, otherwise `read-write` when the tools include Write, Edit, MultiEdit, NotebookEdit or Bash, else `read-only`), `model`, `invocation` (`/<plugin>:<skill>` or `@<plugin>:<agent>`), `path`, `githubUrl`, `frontmatter` (parsed), `body` (file name in `bodies/`), `searchText`.

`searchText` is the markdown body with markup stripped, cut at 8000 characters. Full bodies are fetched only when a page needs them.

### releases.json

One row per changelog heading `## [x.y.z] - YYYY-MM-DD` (brackets and date optional): `plugin`, `version`, `date`, `summary` (first bullet or line), `tag` (`<plugin>--v<version>`). Sorted by date descending, then plugin, then version. Undated releases sort last.

### stats.json

`plugins`, `skills`, `agents`, `releases`, `topKeywords` (up to 8 by frequency).

## Routes (hash routing)

| Route | Page |
|---|---|
| `#/` | Home: search box, popular keywords, stats (click filters by kind), four latest releases, browse by kind. Empty catalog shows an empty state. |
| `#/search?q=&kind=&kw=&owner=&sort=` | Search results with facets (kind, keyword, owner), sort (relevance or name), reset, empty state |
| `#/plugin/<name>` | Plugin detail |
| `#/artifact/<id>` | Skill or agent detail; `<id>` is URL-encoded (`skill%3Aplugin%2Fname`) |
| `#/whats-new` | All releases, newest first |
| `#/getting-started` | The three install steps |

Unknown routes, plugins and artifacts show a not-found state with a link home.

## Search

MiniSearch over `name`, `description`, `keywords` and `searchText`. Boosts: name 5, keywords 3, description 2, text 1. Prefix matching and fuzzy 0.2; every word must match (AND). A blank query returns the whole catalog. Facets filter the text hits: kinds and owner are exclusive filters, selected keywords combine with OR. Facet counts are computed on the text hits.

The command palette (Cmd/Ctrl-K, Esc closes, arrows and Enter navigate) searches the whole catalog without facets and shows eight results.

## Plugin detail page

Shows: name, kind badge, version, compatibility badge, description, owner, license, updated date; the two install commands for project scope, each with a Copy button; a GitHub link; dependencies as links to their plugin pages with the version range; contents grouped into skills and agents, each linking to its artifact page with invocation and description; tabs for README, CHANGELOG and COMPATIBILITY rendered from markdown.

Install commands (project scope):

```
claude plugin marketplace add <owner>/<repo>
claude plugin install <plugin>@<marketplace-name> --scope project
```

Copy uses the async clipboard API and falls back to a hidden textarea and `execCommand`; a toast confirms, and a failure message is shown if both fail.

## Artifact page

Breadcrumb (catalog, plugin, name), kind badge, invocation, description, tools, access mode (agents), model, the install command of the parent plugin (installing an artifact installs the whole plugin), a link to the source, the parsed frontmatter as a table and the rendered body.

## Rendering and safety

Markdown is rendered with `marked` and always sanitized with DOMPurify before insertion. Bodies come from the repository, so they are treated as untrusted. No script from content is executed.

## Theme and layout

Dark first, light option stored in localStorage (`catalog-theme`), set before first paint. Colors are CSS variables. Kind colors: plugin blue, skill green, agent violet. Fonts are the system stack (no external font requests).

## Build and deploy

`npm run build` in `site/` runs the index script, the TypeScript check and `vite build`. The base path comes from `SITE_BASE` (default `/dev-digest-ai-marketplace/`). `.github/workflows/site-build.yml` tests and builds the site on every pull request, as its own check. `.github/workflows/pages.yml` runs on pushes to `main` only: it calls the same build workflow with the Pages artifact switched on, then deploys. Actions are pinned by commit SHA and only the deploy job has `pages: write` and `id-token: write`.

## Tests

`npm test` (vitest) covers the frontmatter, changelog and compatibility parsers, the index build against a temporary fixture repository, the generated files, search ranking and filters, hash routing and markdown sanitization.
