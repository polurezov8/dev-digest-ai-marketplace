#!/usr/bin/env node
// Deep-mode helper of /workflow-retro: reads the journals of one or more
// sessions read-only and prints numbers and labels only.
//
//   node analyze-journals.mjs [--config-dir <dir>] --session <id> [--session <id> ...]
//   node analyze-journals.mjs --check-label <label>
//
// One config root: --config-dir, else CLAUDE_CONFIG_DIR, else ~/.claude. Never a
// second root, never the newest file. Layout (checked on disk):
// <root>/projects/<slug>/<session>.jsonl, subagents flat or in workflows/wf_<id>/
// under <session>/subagents/ as agent-<id>.jsonl with agent-<id>.meta.json.
// Never prints message or tool text, a path, a slug, a session id, an agent id or
// an fs error: every failure is a fixed message. Standard library only.
import { createReadStream, existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const MESSAGES = Object.freeze({
  usage: 'Usage: analyze-journals.mjs [--config-dir <dir>] --session <id> [--session <id> ...] | --check-label <label>',
  badSession: 'analyze-journals: a session id holds a character outside A-Z, a-z, 0-9 and -',
  noJournal: 'analyze-journals: no journal for a requested session under the config folder',
  unreadable: 'analyze-journals: the journals could not be read',
  badLabel: 'analyze-journals: label rejected, use only a-z, 0-9 and -',
  labelOk: 'analyze-journals: label ok',
});

// AgentLabel: the agents of the SDD workflow and its gate, general-purpose, main,
// other. A plugin agent's type may carry its plugin namespace ("plugin:agent");
// the namespace is dropped before the lookup.
const AGENTS = new Set(['architecture-reviewer', 'implementation-planner', 'implementer', 'plan-verifier',
  'researcher', 'spec-creator', 'general-purpose']);
const LABEL = /^[a-z0-9-]+$/;
const SESSION = /^[A-Za-z0-9-]+$/;
const MODEL = /^claude-[a-z0-9.-]+$/;
const TOKEN_KEYS = Object.freeze(['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']);
const COLUMNS = Object.freeze(['input', 'output', 'cache_read', 'cache_creation']);

// Command line → { kind: 'label', label } | { kind: 'analyze', configDir, sessions } | { kind: 'usage' } | { kind: 'bad-session' }
export function parseArgs(argv) {
  if (argv[0] === '--check-label') return argv.length === 2 ? { kind: 'label', label: argv[1] } : { kind: 'usage' };
  let configDir = null;
  const sessions = [];
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) return { kind: 'usage' };
    if (flag === '--config-dir' && configDir === null) configDir = value;
    else if (flag === '--session') sessions.push(value);
    else return { kind: 'usage' };
  }
  if (sessions.length === 0) return { kind: 'usage' };
  if (!sessions.every((s) => SESSION.test(s))) return { kind: 'bad-session' };
  return { kind: 'analyze', configDir, sessions: [...new Set(sessions)] };
}

export function configRoot(configDir, env, home) {
  return configDir ?? (env.CLAUDE_CONFIG_DIR || join(home, '.claude'));
}

// One journal line → { kind: 'usage', at, id, model, tokens, toolCalls } | { kind: 'skipped', at }
// | { kind: 'unreadable' }. `at`: epoch ms, null when no timestamp key, NaN when unreadable.
export function parseLine(line) {
  let record;
  try {
    record = JSON.parse(line);
  } catch {
    return { kind: 'unreadable' };
  }
  if (record === null || typeof record !== 'object') return { kind: 'unreadable' };
  const at = typeof record.timestamp === 'string' ? Date.parse(record.timestamp) : record.timestamp === undefined ? null : NaN;
  const message = record.type === 'assistant' ? record.message : null;
  const usage = message?.usage;
  if (!usage || message.model === '<synthetic>' || !TOKEN_KEYS.every((k) => Number.isInteger(usage[k]) && usage[k] >= 0)) {
    return { kind: 'skipped', at };
  }
  const content = Array.isArray(message.content) ? message.content : [];
  return {
    kind: 'usage',
    at,
    id: typeof message.id === 'string' ? message.id : null,
    model: typeof message.model === 'string' && MODEL.test(message.model) ? message.model : 'other',
    tokens: TOKEN_KEYS.map((k) => usage[k]),
    toolCalls: content.filter((b) => b?.type === 'tool_use').length,
  };
}

function bareAgentType(type) {
  return typeof type === 'string' ? type.split(':').pop() : '';
}

function readMeta(path) {
  try {
    const meta = JSON.parse(readFileSync(path, 'utf8'));
    return {
      agent: AGENTS.has(bareAgentType(meta.agentType)) ? bareAgentType(meta.agentType) : 'other',
      depth: Number.isInteger(meta.spawnDepth) && meta.spawnDepth >= 0 ? meta.spawnDepth : null,
    };
  } catch {
    return { agent: 'other', depth: null };
  }
}

// agent-<id>.jsonl files under subagents/, flat or in workflows/wf_<id>/.
function agentJournals(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true })
    .filter((rel) => /(^|\/)agent-[^/]+\.jsonl$/.test(rel) && !rel.startsWith('model-calls/'))
    .sort()
    .map((rel) => ({ file: join(folder, rel), ...readMeta(join(folder, rel.replace(/\.jsonl$/, '.meta.json'))) }));
}

// Journals of every session, or null when a session has no main journal.
function findJournals(root, sessions) {
  const projects = join(root, 'projects');
  if (!existsSync(projects)) return null;
  const slugs = readdirSync(projects).sort();
  const journals = [];
  for (const session of sessions) {
    const slug = slugs.find((s) => existsSync(join(projects, s, `${session}.jsonl`)));
    if (slug === undefined) return null;
    journals.push({ file: join(projects, slug, `${session}.jsonl`), agent: 'main', depth: 0 });
    journals.push(...agentJournals(join(projects, slug, session, 'subagents')));
  }
  return journals;
}

// Usage is deduped by message.id: one API response is split one line per
// content block, and the last line of a journal wins. A response a later journal
// repeats (a fork copies its parent's turns) stays with the first journal and
// the repeat counts nothing. Tool calls are counted per line, one block a line.
async function analyze(journals) {
  const agents = journals.map((j) => ({ agent: j.agent, depth: j.depth, toolCalls: 0, min: Infinity, max: -Infinity, badTime: false, models: new Set(), parsed: false }));
  const usage = new Map();
  const owner = new Map();
  let unreadable = 0;
  let anonymous = 0;
  for (const [index, journal] of journals.entries()) {
    const row = agents[index];
    const lines = createInterface({ input: createReadStream(journal.file), crlfDelay: Infinity });
    for await (const line of lines) {
      if (line.trim() === '') continue;
      const record = parseLine(line);
      switch (record.kind) {
        case 'unreadable':
          unreadable += 1;
          continue;
        case 'usage': {
          row.parsed = true;
          const id = record.id ?? `#${anonymous++}`;
          if ((owner.get(id) ?? index) !== index) break;
          owner.set(id, index);
          row.toolCalls += record.toolCalls;
          usage.set(id, { index, model: record.model, tokens: record.tokens });
          break;
        }
        case 'skipped':
          break;
        default: {
          const _exhaustive = record.kind;
          throw new Error(`unknown record kind: ${String(_exhaustive)}`);
        }
      }
      if (record.at === null) continue;
      if (Number.isNaN(record.at)) row.badTime = true;
      else [row.min, row.max] = [Math.min(row.min, record.at), Math.max(row.max, record.at)];
    }
  }
  const tokens = agents.map(() => [0, 0, 0, 0]);
  const byModel = new Map();
  for (const { index, model, tokens: t } of usage.values()) {
    agents[index].models.add(model);
    tokens[index] = tokens[index].map((n, k) => n + t[k]);
    byModel.set(model, (byModel.get(model) ?? [0, 0, 0, 0]).map((n, k) => n + t[k]));
  }
  // An agent with no parsed usage record has no row (design: null against zero).
  const kept = agents.map((a, i) => i).filter((i) => agents[i].parsed);
  return { agents: kept.map((i) => agents[i]), tokens: kept.map((i) => tokens[i]), byModel, unreadable };
}

const span = (a) => (a.badTime || a.min > a.max ? null : (a.max - a.min) / 1000);
const shown = (n, digits = 0) => (n === null ? 'n/a' : n.toFixed(digits));
const sum = (rows) => rows.reduce((acc, t) => acc.map((n, k) => n + t[k]), [0, 0, 0, 0]);
// cache hit = cache read / (input + cache read + cache creation)
const cacheHit = ([input, , read, creation]) => (input + read + creation === 0 ? null : read / (input + read + creation));

export function report({ agents, tokens, byModel, unreadable }) {
  const spans = agents.map(span);
  // An empty list is unknown, not zero: [].every() is true and would give -Infinity.
  const known = agents.length > 0 && agents.every((a, i) => spans[i] !== null);
  const wall = known ? (Math.max(...agents.map((a) => a.max)) - Math.min(...agents.map((a) => a.min))) / 1000 : null;
  // Main (depth 0) spans about the whole wall time, so it stays out of the numerator:
  // subagents that run one after another read 1.00.
  const subagentSpans = spans.filter((_, i) => agents[i].depth !== 0);
  const parallelism = wall === null || wall === 0 ? null : subagentSpans.reduce((a, b) => a + b, 0) / wall;
  const order = agents.map((_, i) => i).sort((a, b) => (agents[a].min - agents[b].min) || a - b);
  const header = ['agent', 'depth', 'model', ...COLUMNS, 'cache_hit', 'tool_calls', 'span_s'];
  const line = (cells) => cells.join('\t');
  const out = [line(header)];
  for (const i of order) {
    const a = agents[i];
    out.push(line([a.agent, a.depth === null ? 'n/a' : a.depth, [...a.models].sort().join('+') || 'n/a', ...tokens[i],
      shown(cacheHit(tokens[i]), 2), a.toolCalls, shown(spans[i])]));
  }
  const total = sum(tokens);
  out.push(line(['total', '-', '-', ...total, shown(cacheHit(total), 2), agents.reduce((n, a) => n + a.toolCalls, 0), '-']));
  out.push('', line(['model', ...COLUMNS]));
  for (const [model, t] of [...byModel].sort()) out.push(line([model, ...t]));
  out.push('', line(['agents', agents.length]), line(['wall_s', shown(wall)]), line(['parallelism', shown(parallelism, 2)]),
    line(['unreadable_lines', unreadable]));
  return out.join('\n');
}

async function main(argv, env) {
  const args = parseArgs(argv);
  switch (args.kind) {
    case 'usage':
      return { code: 2, err: MESSAGES.usage };
    case 'bad-session':
      return { code: 2, err: MESSAGES.badSession };
    case 'label':
      return LABEL.test(args.label) ? { code: 0, out: MESSAGES.labelOk } : { code: 1, err: MESSAGES.badLabel };
    case 'analyze': {
      try {
        const journals = findJournals(configRoot(args.configDir, env, homedir()), args.sessions);
        if (journals === null) return { code: 1, err: MESSAGES.noJournal };
        return { code: 0, out: report(await analyze(journals)) };
      } catch {
        return { code: 1, err: MESSAGES.unreadable };
      }
    }
    default: {
      const _exhaustive = args.kind;
      throw new Error(`unknown argument kind: ${String(_exhaustive)}`);
    }
  }
}

// realpath, not resolve: import.meta.url is the real path, so a start through a
// symlinked folder (macOS /tmp, /var) would otherwise skip main and exit 0 silently.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { code, out, err } = await main(process.argv.slice(2), process.env);
  if (out) console.log(out);
  if (err) console.error(err);
  process.exitCode = code;
}
