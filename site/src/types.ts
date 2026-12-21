export type Kind = 'plugin' | 'skill' | 'agent';
export const KINDS: readonly Kind[] = ['plugin', 'skill', 'agent'];

export const isKind = (value: string): value is Kind => (KINDS as readonly string[]).includes(value);

export type Dependency = { name: string; version: string };

export type Marketplace = {
  name: string;
  owner: string;
  repo: string;
  repoUrl: string;
  description: string;
};

export type PluginEntry = {
  id: string;
  kind: 'plugin';
  name: string;
  plugin: string;
  description: string;
  keywords: string[];
  owner: string;
  license: string;
  version: string;
  updated: string;
  compatibility: string;
  dependencies: Dependency[];
  counts: { skill: number; agent: number };
  components: string[];
  body: string;
  changelog: string;
  compat: string;
  githubUrl: string;
  searchText: string;
};

export type ComponentEntry = {
  id: string;
  kind: 'skill' | 'agent';
  name: string;
  plugin: string;
  description: string;
  keywords: string[];
  owner: string;
  version: string;
  tools: string[];
  access: string;
  model: string;
  invocation: string;
  path: string;
  githubUrl: string;
  frontmatter: Record<string, string | string[]>;
  body: string;
  searchText: string;
};

export type Entry = PluginEntry | ComponentEntry;

export type Index = {
  marketplace: Marketplace;
  plugins: PluginEntry[];
  entries: ComponentEntry[];
};

export type Release = { plugin: string; version: string; date: string; summary: string; tag: string };

export type Stats = {
  plugins: number;
  skills: number;
  agents: number;
  releases: number;
  topKeywords: { keyword: string; count: number }[];
};

export type Catalog = { index: Index; releases: Release[]; stats: Stats };

/** Every searchable entry: plugins first, then their components. */
export const allEntries = (index: Index): Entry[] => [...index.plugins, ...index.entries];
