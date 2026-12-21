// @vitest-environment jsdom
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without type declarations
import { buildIndex, parseChangelog, parseCompatibility, parseFrontmatter, writeOutputs } from '../../../scripts/build-index.mjs';
import { renderMarkdown } from '../markdown';
import { parseHash, searchHref } from '../router';
import { applyFilters, createSearcher } from '../search';
import type { Index } from '../types';

function makeFixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'catalog-fixture-'));
  const w = (rel: string, text: string) => {
    const path = join(root, rel);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
  };
  w('.claude-plugin/marketplace.json', JSON.stringify({ name: 'demo-market', owner: { name: 'Team' }, plugins: [
    { name: 'alpha', source: './plugins/alpha' },
    { name: 'beta', source: './plugins/beta' },
  ] }));
  w('plugins/alpha/.claude-plugin/plugin.json', JSON.stringify({ name: 'alpha', version: '1.2.0', description: 'Alpha plugin for databases', author: { name: 'Data Team' }, keywords: ['db', 'sql'], dependencies: [] }));
  w('plugins/alpha/README.md', '# Alpha\n\nTalks to postgres.');
  w('plugins/alpha/CHANGELOG.md', '# Changelog\n\n## [1.2.0] - 2026-02-01\n- Added tuning\n\n## [1.0.0] - 2026-01-01\n- First release\n');
  w('plugins/alpha/COMPATIBILITY.md', '| Client | Claude Code `>=2.1.110` |');
  w('plugins/alpha/skills/pg-tuning/SKILL.md', '---\nname: pg-tuning\ndescription: Tune slow queries\nallowed-tools: Read, Grep\n---\n\nUse EXPLAIN ANALYZE first.');
  w('plugins/beta/.claude-plugin/plugin.json', JSON.stringify({ name: 'beta', version: '1.0.0', description: 'Beta reviewer', author: { name: 'Ops' }, keywords: ['review'], dependencies: [{ name: 'alpha', version: '^1.0.0' }] }));
  w('plugins/beta/README.md', '# Beta');
  w('plugins/beta/agents/reviewer.md', '---\nname: reviewer\ndescription: Reviews layering\ntools: Read, Edit\n---\n\nCheck the dependency rule.');
  return root;
}

describe('parseFrontmatter', () => {
  it('reads scalars, lists and folded text', () => {
    const { data, body } = parseFrontmatter('---\nname: x\ntools: [Read, "Grep"]\nlist:\n  - a\n  - b\ndescription: >\n  one\n  two\n---\nBody');
    expect(data).toEqual({ name: 'x', tools: ['Read', 'Grep'], list: ['a', 'b'], description: 'one two' });
    expect(body).toBe('Body');
  });
  it('returns empty data without frontmatter', () => {
    expect(parseFrontmatter('Just text').data).toEqual({});
  });
});

describe('changelog and compatibility', () => {
  it('parses releases with and without dates', () => {
    const r = parseChangelog('## [1.1.0] - 2026-03-01\n### Added\n- Thing\n\n## [1.0.0]\n- Base');
    expect(r).toEqual([
      { version: '1.1.0', date: '2026-03-01', summary: 'Thing' },
      { version: '1.0.0', date: '', summary: 'Base' },
    ]);
  });
  it('extracts the Claude Code requirement', () => {
    expect(parseCompatibility('| Client | Claude Code `>=2.1.110` |')).toBe('Claude Code >=2.1.110');
  });
});

describe('buildIndex on a fixture', () => {
  const root = makeFixture();
  const result = buildIndex(root, 'org/demo');
  it('counts plugins and components', () => {
    expect(result.stats).toMatchObject({ plugins: 2, skills: 1, agents: 1, releases: 2 });
  });
  it('derives agent access mode from tools', () => {
    const agent = result.index.entries.find((e: { kind: string }) => e.kind === 'agent');
    expect(agent.access).toBe('read-write');
    expect(agent.id).toBe('agent:beta/reviewer');
  });
  it('keeps dependencies with ranges and sorts releases newest first', () => {
    expect(result.index.plugins[1].dependencies).toEqual([{ name: 'alpha', version: '^1.0.0' }]);
    expect(result.releases[0]).toMatchObject({ plugin: 'alpha', version: '1.2.0', tag: 'alpha--v1.2.0' });
  });
  it('writes the generated files', () => {
    const out = mkdtempSync(join(tmpdir(), 'catalog-out-'));
    writeOutputs(result, out);
    expect(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).plugins).toHaveLength(2);
    expect(readFileSync(join(out, 'bodies', 'skill--alpha--pg-tuning.md'), 'utf8')).toContain('EXPLAIN');
  });

  describe('search over the built index', () => {
    const index = result.index as Index;
    const searcher = createSearcher(index);
    it('finds by body text and ranks the name match first', () => {
      expect(searcher.search('EXPLAIN')[0]?.id).toBe('skill:alpha/pg-tuning');
      expect(searcher.search('alpha')[0]?.id).toBe('plugin:alpha');
    });
    it('requires every word to match', () => {
      expect(searcher.search('postgres reviewer')).toHaveLength(0);
    });
    it('filters by kind and owner', () => {
      const all = searcher.search('');
      expect(applyFilters(all, { kinds: ['agent'] }).map((e) => e.id)).toEqual(['agent:beta/reviewer']);
      expect(applyFilters(all, { owner: 'Data Team' }).every((e) => e.owner === 'Data Team')).toBe(true);
    });
  });
});

describe('router', () => {
  it('parses every route', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/plugin/alpha')).toEqual({ name: 'plugin', plugin: 'alpha' });
    expect(parseHash('#/artifact/skill%3Aalpha%2Fpg-tuning')).toEqual({ name: 'artifact', id: 'skill:alpha/pg-tuning' });
    expect(parseHash('#/whats-new').name).toBe('whats-new');
    expect(parseHash('#/nope').name).toBe('not-found');
  });
  it('round-trips search filters', () => {
    const href = searchHref({ q: 'react hooks', kinds: ['skill'], keywords: ['a'], sort: 'name' });
    expect(parseHash(href)).toEqual({ name: 'search', q: 'react hooks', kinds: ['skill'], keywords: ['a'], owner: '', sort: 'name' });
  });
});

describe('renderMarkdown', () => {
  it('renders markdown and strips scripts', () => {
    const html = renderMarkdown('# Hi\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(html).toContain('<h1');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
  });
});
