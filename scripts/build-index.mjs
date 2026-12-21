#!/usr/bin/env node
// Builds the catalog data for the site from the repository itself. Zero dependencies.
//
// Reads  .claude-plugin/marketplace.json and plugins/** (plugin.json, README.md, CHANGELOG.md,
//        COMPATIBILITY.md, skills/*/SKILL.md, agents/*.md).
// Writes <out>/index.json, releases.json, stats.json and <out>/bodies/*.md
//        (default out: site/public; all of it is generated and gitignored).
//
// Usage: node scripts/build-index.mjs [--root <repo>] [--out <dir>]
// Env:   MARKETPLACE_REPO  "owner/repo" used for install commands and links
//                          (default: polurezov8/dev-digest-ai-marketplace)

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_REPO = 'polurezov8/dev-digest-ai-marketplace';
const SEARCH_TEXT_LIMIT = 8000;
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Bash']);

// ---------- small helpers ----------

const readText = (path) => (existsSync(path) ? readFileSync(path, 'utf8').replace(/\r\n/g, '\n') : null);
const readJson = (path) => {
  const text = readText(path);
  if (text === null) throw new Error(`missing file: ${path}`);
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`invalid JSON in ${path}: ${err.message}`);
  }
};
const listDirs = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory()).sort() : [];
const listFiles = (dir, ext) =>
  existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(ext) && statSync(join(dir, n)).isFile()).sort() : [];

const unquote = (value) => {
  const v = value.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
};

// ---------- frontmatter ----------

/**
 * Minimal YAML frontmatter parser: `key: value`, quoted strings, inline lists `[a, b]`,
 * block lists (`- item`) and folded or literal scalars (`>` and `|`).
 * Returns { data, body }. A document without frontmatter gives empty data.
 */
export function parseFrontmatter(source) {
  const text = source.replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (!match) return { data: {}, body: text.trim() };
  const lines = match[1].split('\n');
  const data = {};
  for (let i = 0; i < lines.length; i += 1) {
    const kv = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const [, key, rest] = kv;
    const value = rest.trim();
    if (value === '>' || value === '|' || value === '>-' || value === '|-') {
      const folded = value.startsWith('>');
      const parts = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1] === '')) {
        i += 1;
        parts.push(lines[i].trim());
      }
      data[key] = (folded ? parts.join(' ') : parts.join('\n')).trim();
    } else if (value === '') {
      const items = [];
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) {
        i += 1;
        items.push(unquote(lines[i].replace(/^\s*-\s+/, '')));
      }
      data[key] = items.length > 0 ? items : '';
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((s) => unquote(s))
        .filter(Boolean);
    } else {
      data[key] = unquote(value);
    }
  }
  return { data, body: text.slice(match[0].length).trim() };
}

const toList = (value) => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value.trim() !== '') {
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
};

// ---------- changelog and compatibility ----------

/** Parses Keep a Changelog headings: `## [1.0.0] - 2026-12-01` (brackets and date optional). */
export function parseChangelog(markdown) {
  if (!markdown) return [];
  const releases = [];
  const heading = /^##\s+\[?v?(\d+\.\d+\.\d+[^\]\s]*)\]?(?:\s*[-–]\s*(\d{4}-\d{2}-\d{2}))?\s*$/;
  let current = null;
  for (const line of markdown.split('\n')) {
    const m = heading.exec(line.trim());
    if (m) {
      current = { version: m[1], date: m[2] ?? '', lines: [] };
      releases.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }
  return releases.map(({ version, date, lines }) => {
    const first = lines.map((l) => l.trim()).find((l) => l !== '' && !l.startsWith('###'));
    const summary = first ? first.replace(/^[-*]\s+/, '') : '';
    return { version, date, summary };
  });
}

/** Short compatibility label such as "Claude Code >=2.1.110"; falls back to the first prose line. */
export function parseCompatibility(markdown) {
  if (!markdown) return '';
  const m = /Claude Code[^\n]*?(>=\s*\d+\.\d+\.\d+)/i.exec(markdown);
  if (m) return `Claude Code ${m[1].replace(/\s+/g, '')}`;
  const first = markdown.split('\n').map((l) => l.trim()).find((l) => l !== '' && !l.startsWith('#'));
  return first ?? '';
}

const searchTextOf = (markdown) =>
  markdown
    .replace(/[#>*_`|[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_TEXT_LIMIT);

// ---------- build ----------

const slug = (s) => s.replace(/[^A-Za-z0-9._-]+/g, '-');

export function buildIndex(root, repoSlug = DEFAULT_REPO) {
  const marketplace = readJson(join(root, '.claude-plugin', 'marketplace.json'));
  const warnings = [];
  const bodies = new Map(); // file name inside bodies/ -> markdown
  const plugins = [];
  const entries = [];
  const releases = [];

  const marketplaceName = marketplace.name ?? 'marketplace';
  const owner = marketplace.owner?.name ?? '';
  const repoUrl = `https://github.com/${repoSlug}`;

  for (const item of marketplace.plugins ?? []) {
    if (typeof item.source !== 'string') {
      warnings.push(`plugin ${item.name}: non-local source is not supported by the catalog, skipped`);
      continue;
    }
    const dir = resolve(root, item.source);
    const manifest = readJson(join(dir, '.claude-plugin', 'plugin.json'));
    const name = manifest.name ?? item.name;
    const relDir = dir.slice(resolve(root).length + 1);
    const version = manifest.version ?? item.version ?? '0.0.0';
    const pluginOwner = (typeof manifest.author === 'string' ? manifest.author : manifest.author?.name) ?? owner;
    const keywords = toList(manifest.keywords);

    const readme = readText(join(dir, 'README.md'));
    const changelog = readText(join(dir, 'CHANGELOG.md'));
    const compat = readText(join(dir, 'COMPATIBILITY.md'));
    if (readme === null) warnings.push(`plugin ${name}: README.md missing`);
    const bodyPaths = {};
    for (const [key, text] of [['readme', readme], ['changelog', changelog], ['compat', compat]]) {
      if (text === null) continue;
      bodyPaths[key] = `plugin--${slug(name)}--${key}.md`;
      bodies.set(bodyPaths[key], text);
    }

    const dependencies = (manifest.dependencies ?? []).map((d) =>
      typeof d === 'string' ? { name: d, version: '*' } : { name: d.name, version: d.version ?? '*' },
    );

    const buildComponent = (kind, fallbackName, text, path) => {
      const { data, body } = parseFrontmatter(text);
      const cname = typeof data.name === 'string' && data.name !== '' ? data.name : fallbackName;
      const id = `${kind}:${name}/${cname}`;
      const bodyPath = `${kind}--${slug(name)}--${slug(cname)}.md`;
      bodies.set(bodyPath, body);
      const tools = toList(data.tools ?? data['allowed-tools']);
      const declared = typeof data.access === 'string' ? data.access : data['access-mode'];
      let access = '';
      if (kind === 'agent') {
        const writes = tools.some((t) => WRITE_TOOLS.has(t.split('(')[0]));
        access = typeof declared === 'string' && declared !== '' ? declared : writes ? 'read-write' : 'read-only';
      }
      const description = typeof data.description === 'string' ? data.description : '';
      if (description === '') warnings.push(`${id}: no description in frontmatter`);
      return {
        id,
        kind,
        name: cname,
        plugin: name,
        description,
        keywords,
        owner: pluginOwner,
        version,
        tools,
        access,
        model: typeof data.model === 'string' ? data.model : '',
        invocation: kind === 'skill' ? `/${name}:${cname}` : `@${name}:${cname}`,
        path,
        githubUrl: `${repoUrl}/blob/main/${path}`,
        frontmatter: data,
        body: bodyPath,
        searchText: searchTextOf(body),
      };
    };

    const components = [];
    for (const skillName of listDirs(join(dir, 'skills'))) {
      const text = readText(join(dir, 'skills', skillName, 'SKILL.md'));
      if (text === null) {
        warnings.push(`plugin ${name}: skills/${skillName} has no SKILL.md`);
        continue;
      }
      components.push(buildComponent('skill', skillName, text, `${relDir}/skills/${skillName}/SKILL.md`));
    }
    for (const file of listFiles(join(dir, 'agents'), '.md')) {
      const text = readText(join(dir, 'agents', file));
      components.push(buildComponent('agent', file.replace(/\.md$/, ''), text, `${relDir}/agents/${file}`));
    }

    const changelogReleases = parseChangelog(changelog);
    for (const r of changelogReleases) releases.push({ plugin: name, ...r, tag: `${name}--v${r.version}` });
    const updated = changelogReleases.find((r) => r.version === version)?.date ?? changelogReleases[0]?.date ?? '';

    plugins.push({
      id: `plugin:${name}`,
      kind: 'plugin',
      name,
      plugin: name,
      description: manifest.description ?? item.description ?? '',
      keywords,
      owner: pluginOwner,
      license: manifest.license ?? '',
      version,
      updated,
      compatibility: parseCompatibility(compat),
      dependencies,
      counts: {
        skill: components.filter((c) => c.kind === 'skill').length,
        agent: components.filter((c) => c.kind === 'agent').length,
      },
      components: components.map((c) => c.id),
      body: bodyPaths.readme ?? '',
      changelog: bodyPaths.changelog ?? '',
      compat: bodyPaths.compat ?? '',
      githubUrl: `${repoUrl}/tree/main/${relDir}`,
      searchText: searchTextOf(readme ?? ''),
    });
    entries.push(...components);
  }

  for (const p of plugins) {
    for (const d of p.dependencies) {
      if (!plugins.some((x) => x.name === d.name)) {
        warnings.push(`plugin ${p.name}: dependency ${d.name} is not listed in the marketplace`);
      }
    }
  }

  releases.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.plugin.localeCompare(b.plugin) ||
      b.version.localeCompare(a.version, undefined, { numeric: true }),
  );

  const keywordCounts = new Map();
  for (const p of plugins) for (const k of p.keywords) keywordCounts.set(k, (keywordCounts.get(k) ?? 0) + 1);
  const stats = {
    plugins: plugins.length,
    skills: entries.filter((e) => e.kind === 'skill').length,
    agents: entries.filter((e) => e.kind === 'agent').length,
    releases: releases.length,
    topKeywords: [...keywordCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([keyword, count]) => ({ keyword, count })),
  };

  const index = {
    marketplace: {
      name: marketplaceName,
      owner,
      repo: repoSlug,
      repoUrl,
      description: marketplace.metadata?.description ?? '',
    },
    plugins,
    entries,
  };
  return { index, releases, stats, bodies, warnings };
}

export function writeOutputs(result, outDir) {
  const bodiesDir = join(outDir, 'bodies');
  rmSync(bodiesDir, { recursive: true, force: true });
  mkdirSync(bodiesDir, { recursive: true });
  for (const [path, text] of result.bodies) writeFileSync(join(bodiesDir, path), text);
  writeFileSync(join(outDir, 'index.json'), `${JSON.stringify(result.index, null, 2)}\n`);
  writeFileSync(join(outDir, 'releases.json'), `${JSON.stringify(result.releases, null, 2)}\n`);
  writeFileSync(join(outDir, 'stats.json'), `${JSON.stringify(result.stats, null, 2)}\n`);
}

function main() {
  const args = process.argv.slice(2);
  const opt = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(opt('--root') ?? join(here, '..'));
  const out = resolve(opt('--out') ?? join(root, 'site', 'public'));
  const result = buildIndex(root, process.env.MARKETPLACE_REPO || DEFAULT_REPO);
  mkdirSync(out, { recursive: true });
  writeOutputs(result, out);
  for (const w of result.warnings) console.warn(`warning: ${w}`);
  const s = result.stats;
  console.log(`index: ${s.plugins} plugins, ${s.skills} skills, ${s.agents} agents, ${s.releases} releases -> ${out}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`build-index failed: ${err.message}`);
    process.exit(1);
  }
}
