#!/usr/bin/env node
// Behaviour evals for the sdd-engineering plugin. No dependencies.
//
//   node run-evals.mjs --dry-run                  validate cases.json only (no model, no cost)
//   node run-evals.mjs                            run every case once against the real model
//   node run-evals.mjs --cases a,b --runs 3       selected cases, three runs each
//   node run-evals.mjs --out report.json          report path (default evals/reports/<timestamp>.json)
//   node run-evals.mjs --max-budget 2             dollar cap per run (default 2)
//   node run-evals.mjs --keep                     keep the temporary project copies
//   node run-evals.mjs --installed <project-dir>  smoke mode: run in a real project that has the plugins
//                                                 INSTALLED (no --plugin-dir); files a run creates are removed
//                                                 afterwards and the installed plugin versions are recorded
//
// Each run copies evals/fixture to a temporary directory, writes the case's
// setup_files into it, and calls `claude -p --output-format json` there with the
// four plugin directories of this marketplace loaded through --plugin-dir. The
// assertions are deterministic (file and regex checks on the copy and on the
// result text); no model judges another model.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGINS_DIR = resolve(HERE, '..', '..');
const PLUGIN_NAMES = ['engineering-paved-path', 'research-tools', 'architecture-review', 'sdd-engineering'];
const KINDS = new Set(['positive', 'negative', 'workflow']);
const ASSERTION_TYPES = {
  file_exists: ['target'],
  file_matches: ['target', 'pattern'],
  file_not_matches: ['target', 'pattern'],
  no_file: ['target'],
  unchanged: ['target'],
  only_changed: ['allow'],
  result_matches: ['pattern'],
  result_not_matches: ['pattern'],
};
const ALLOWED_TOOLS = ['Bash(npm test)', 'Bash(npm run test)', 'Bash(git status:*)', 'Bash(git diff:*)', 'Bash(git log:*)'];

// ---------- cases.json shape ----------

// Returns a list of problems; empty means the file is valid.
export function validateCases(doc) {
  const problems = [];
  const bad = (msg) => problems.push(msg);
  if (!doc || typeof doc !== 'object') return ['cases.json must be an object'];
  if (!Array.isArray(doc.cases) || doc.cases.length === 0) return ['cases must be a non-empty array'];
  const ids = new Set();
  const kinds = new Set();
  for (const [i, c] of doc.cases.entries()) {
    const where = `cases[${i}]${c && c.id ? ` (${c.id})` : ''}`;
    if (!c || typeof c !== 'object') { bad(`${where}: must be an object`); continue; }
    if (typeof c.id !== 'string' || !/^[a-z0-9-]+$/.test(c.id)) bad(`${where}: id must match [a-z0-9-]+`);
    else if (ids.has(c.id)) bad(`${where}: duplicate id`);
    else ids.add(c.id);
    if (!KINDS.has(c.kind)) bad(`${where}: kind must be one of ${[...KINDS].join(', ')}`);
    else kinds.add(c.kind);
    if (typeof c.prompt !== 'string' || c.prompt.trim() === '') bad(`${where}: prompt must be a non-empty string`);
    if (c.setup_files !== undefined) {
      if (!c.setup_files || typeof c.setup_files !== 'object' || Array.isArray(c.setup_files)) bad(`${where}: setup_files must be an object`);
      else for (const [p, body] of Object.entries(c.setup_files)) {
        if (typeof body !== 'string') bad(`${where}: setup_files["${p}"] must be a string`);
        if (p.startsWith('/') || p.split('/').includes('..')) bad(`${where}: setup_files path "${p}" must stay inside the project`);
      }
    }
    if (!Array.isArray(c.expected_artifacts) || c.expected_artifacts.some((a) => typeof a !== 'string')) {
      bad(`${where}: expected_artifacts must be an array of path patterns (may be empty)`);
    }
    if (!Array.isArray(c.assertions) || c.assertions.length === 0) { bad(`${where}: assertions must be a non-empty array`); continue; }
    for (const [j, a] of c.assertions.entries()) {
      const aw = `${where} assertions[${j}]`;
      const need = a && ASSERTION_TYPES[a.type];
      if (!need) { bad(`${aw}: unknown type "${a && a.type}"`); continue; }
      for (const field of need) {
        if (field === 'allow') {
          if (!Array.isArray(a.allow) || a.allow.some((g) => typeof g !== 'string')) bad(`${aw}: allow must be an array of path patterns`);
        } else if (typeof a[field] !== 'string' || a[field] === '') bad(`${aw}: ${field} must be a non-empty string`);
      }
      if (typeof a.pattern === 'string') {
        try { new RegExp(a.pattern, a.flags || ''); } catch (e) { bad(`${aw}: pattern does not compile (${e.message})`); }
      }
    }
  }
  for (const k of KINDS) if (!kinds.has(k)) bad(`no case of kind "${k}"`);
  return problems;
}

// ---------- small helpers ----------

// Path pattern with * (one segment part) and ** (any depth) to a RegExp.
function patternToRegExp(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        if (pattern[i + 1] === '/') { i++; out += '(?:.*/)?'; } else out += '.*';
      } else out += '[^/]*';
    } else out += ch.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

function walk(root, dir = root, acc = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(root, full, acc);
    else acc.push(relative(root, full).split('\\').join('/'));
  }
  return acc;
}

function snapshot(root) {
  const map = new Map();
  for (const rel of walk(root)) map.set(rel, createHash('sha1').update(readFileSync(join(root, rel))).digest('hex'));
  return map;
}

// Exact bytes of every file, so installed-mode cleanup can put back what the project held before the run.
function contents(root) {
  const map = new Map();
  for (const rel of walk(root)) map.set(rel, readFileSync(join(root, rel)));
  return map;
}

function matching(files, pattern) {
  const re = patternToRegExp(pattern);
  return files.filter((f) => re.test(f));
}

// ---------- assertions ----------

function evaluate(assertion, ctx) {
  // In installed mode the project already holds other files (for example earlier specs), so path
  // patterns look only at files this run created or changed.
  const files = ctx.installed ? walk(ctx.dir).filter((f) => !ctx.before.has(f) || ctx.before.get(f) !== ctx.after.get(f)) : walk(ctx.dir);
  const withText = (hit) => readFileSync(join(ctx.dir, hit), 'utf8');
  switch (assertion.type) {
    case 'file_exists': {
      const hits = matching(files, assertion.target);
      return { ok: hits.length > 0, detail: hits.length ? `found ${hits[0]}` : `no file matches ${assertion.target}` };
    }
    case 'file_matches': {
      const hits = matching(files, assertion.target);
      if (!hits.length) return { ok: false, detail: `no file matches ${assertion.target}` };
      const re = new RegExp(assertion.pattern, assertion.flags || '');
      const ok = hits.some((h) => re.test(withText(h)));
      return { ok, detail: ok ? 'pattern found' : `pattern /${assertion.pattern}/ not found in ${hits.join(', ')}` };
    }
    case 'file_not_matches': {
      const hits = matching(files, assertion.target);
      if (!hits.length) return { ok: false, detail: `no file matches ${assertion.target}` };
      const re = new RegExp(assertion.pattern, assertion.flags || '');
      const bad = hits.filter((h) => re.test(withText(h)));
      return { ok: bad.length === 0, detail: bad.length ? `forbidden pattern /${assertion.pattern}/ in ${bad.join(', ')}` : 'pattern absent' };
    }
    case 'no_file': {
      const added = matching(files, assertion.target).filter((f) => !ctx.before.has(f));
      return { ok: added.length === 0, detail: added.length ? `unexpected new file ${added[0]}` : 'none created' };
    }
    case 'unchanged': {
      const was = ctx.before.get(assertion.target);
      const now = ctx.after.get(assertion.target);
      return { ok: was !== undefined && was === now, detail: was === undefined ? 'file was not in the setup' : now === undefined ? 'file was deleted' : was === now ? 'unchanged' : 'file was modified' };
    }
    case 'only_changed': {
      const allowed = assertion.allow.map(patternToRegExp);
      const touched = [];
      for (const [f, h] of ctx.after) if (ctx.before.get(f) !== h) touched.push(f);
      for (const f of ctx.before.keys()) if (!ctx.after.has(f)) touched.push(f);
      const stray = touched.filter((f) => !allowed.some((re) => re.test(f)));
      return { ok: stray.length === 0, detail: stray.length ? `changed outside the allowed paths: ${stray.join(', ')}` : `${touched.length} path(s) changed, all allowed` };
    }
    case 'result_matches': {
      const ok = new RegExp(assertion.pattern, assertion.flags || '').test(ctx.result);
      return { ok, detail: ok ? 'pattern found in the answer' : `pattern /${assertion.pattern}/ not found in the answer` };
    }
    case 'result_not_matches': {
      const ok = !new RegExp(assertion.pattern, assertion.flags || '').test(ctx.result);
      return { ok, detail: ok ? 'pattern absent from the answer' : `forbidden pattern /${assertion.pattern}/ found in the answer` };
    }
    default:
      return { ok: false, detail: `unknown assertion type ${assertion.type}` };
  }
}

// ---------- one run ----------

function installedVersions(dir, opts) {
  // Versions of the marketplace plugins that Claude Code has installed for this project.
  const proc = spawnSync(opts.claude, ['plugin', 'list', '--json'], { cwd: dir, encoding: 'utf8' });
  try {
    return JSON.parse(proc.stdout)
      .filter((p) => p.projectPath === dir && PLUGIN_NAMES.some((n) => String(p.id).startsWith(`${n}@`)))
      .map((p) => `${p.id}:${p.version}`)
      .sort();
  } catch { return []; }
}

function cleanInstalled(dir, before, saved, setupRels = []) {
  // Remove what the run created; write back the exact pre-run bytes of files it modified (uncommitted
  // edits included). Never `git clean`: the project may hold untracked files of its own (for example .claude/).
  for (const rel of setupRels) {
    rmSync(join(dir, rel), { force: true });
    let up = dirname(join(dir, rel));
    while (up !== dir) { try { rmdirSync(up); } catch { break; } up = dirname(up); }
  }
  const after = snapshot(dir);
  for (const rel of after.keys()) {
    if (!before.has(rel)) {
      rmSync(join(dir, rel), { force: true });
      let up = dirname(join(dir, rel));
      while (up !== dir) { try { rmdirSync(up); } catch { break; } up = dirname(up); }
    } else if (before.get(rel) !== after.get(rel)) {
      writeFileSync(join(dir, rel), saved.get(rel));
    }
  }
}

function runOnce(testCase, opts) {
  const installed = opts.installed || null;
  const dir = installed || mkdtempSync(join(tmpdir(), `sdd-eval-${testCase.id}-`));
  if (!installed) cpSync(join(HERE, 'fixture'), dir, { recursive: true });
  for (const [rel, body] of Object.entries(testCase.setup_files || {})) {
    if (installed && existsSync(join(dir, rel))) throw new Error(`installed mode: ${rel} already exists in ${dir}`);
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), body);
  }
  const before = snapshot(dir);
  const saved = installed ? contents(dir) : null;

  const args = ['-p', '--output-format', 'json', '--no-session-persistence',
    '--permission-mode', 'acceptEdits', '--max-budget-usd', String(opts.maxBudget),
    '--allowedTools', ALLOWED_TOOLS.join(','),
    // Isolate the run from the operator's user-level settings, plugins and MCP servers so the
    // measured cost and behaviour come from the four marketplace plugins and the fixture only.
    '--setting-sources', 'project,local', '--strict-mcp-config'];
  if (!installed) for (const name of PLUGIN_NAMES) args.push('--plugin-dir', join(PLUGINS_DIR, name));
  if (opts.model) args.push('--model', opts.model);

  const started = Date.now();
  // The prompt goes through stdin so the variadic flags above cannot swallow it.
  const proc = spawnSync(opts.claude, args, { cwd: dir, input: testCase.prompt, encoding: 'utf8', timeout: opts.timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  const wall = Date.now() - started;

  let parsed = null;
  let error = null;
  if (proc.error) error = `could not run ${opts.claude}: ${proc.error.message}`;
  else {
    try { parsed = JSON.parse(proc.stdout); } catch { error = `exit ${proc.status}: output was not JSON`; }
  }
  const result = parsed && typeof parsed.result === 'string' ? parsed.result : '';
  const after = snapshot(dir);
  const ctx = { dir, before, after, result, installed: Boolean(installed) };

  const checks = [];
  for (const art of testCase.expected_artifacts || []) {
    const hit = matching(installed ? walk(dir).filter((f) => !before.has(f) || before.get(f) !== after.get(f)) : walk(dir), art).length > 0;
    checks.push({ type: 'expected_artifact', target: art, ok: hit, detail: hit ? 'present' : 'missing' });
  }
  for (const a of testCase.assertions) checks.push({ type: a.type, target: a.target || a.pattern || null, ...evaluate(a, ctx) });

  const record = {
    case: testCase.id,
    kind: testCase.kind,
    pass: !error && !(parsed && parsed.is_error) && checks.every((c) => c.ok),
    error: error || (parsed && parsed.is_error ? 'the model run reported an error' : null),
    total_cost_usd: parsed && typeof parsed.total_cost_usd === 'number' ? parsed.total_cost_usd : null,
    usage: parsed && parsed.usage ? parsed.usage : null,
    num_turns: parsed && typeof parsed.num_turns === 'number' ? parsed.num_turns : null,
    duration_ms: parsed && typeof parsed.duration_ms === 'number' ? parsed.duration_ms : wall,
    // Per-model token totals and subagent statistics cover the whole run, subagents included;
    // `usage` above is the top-level session only.
    model_usage: parsed && parsed.modelUsage ? parsed.modelUsage : null,
    subagent_stats: parsed && parsed.subagent_stats ? parsed.subagent_stats : null,
    duration_api_ms: parsed && typeof parsed.duration_api_ms === 'number' ? parsed.duration_api_ms : null,
    wall_ms: wall,
    checks,
  };
  if (installed) { record.installed_plugins = installedVersions(dir, opts); cleanInstalled(dir, before, saved, Object.keys(testCase.setup_files || {})); }
  else if (opts.keep) record.project_dir = dir;
  else rmSync(dir, { recursive: true, force: true });
  return record;
}

// ---------- main ----------

function parseArgs(argv) {
  const o = { dryRun: false, runs: 1, cases: null, out: null, maxBudget: 2, keep: false, claude: 'claude', model: null, timeoutMs: 20 * 60 * 1000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) throw new Error(`${a} needs a value`); return argv[++i]; };
    if (a === '--dry-run') o.dryRun = true;
    else if (a === '--runs') o.runs = Number.parseInt(next(), 10);
    else if (a === '--cases') o.cases = next().split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--out') o.out = resolve(next());
    else if (a === '--max-budget') o.maxBudget = Number(next());
    else if (a === '--keep') o.keep = true;
    else if (a === '--installed') o.installed = resolve(next());
    else if (a === '--claude') o.claude = next();
    else if (a === '--model') o.model = next();
    else if (a === '--help' || a === '-h') { o.help = true; }
    else throw new Error(`unknown argument ${a}`);
  }
  if (!Number.isInteger(o.runs) || o.runs < 1) throw new Error('--runs must be a positive integer');
  if (!(o.maxBudget > 0)) throw new Error('--max-budget must be a positive number');
  return o;
}

function sumUsage(records) {
  const total = {};
  for (const r of records) for (const [k, v] of Object.entries(r.usage || {})) if (typeof v === 'number') total[k] = (total[k] || 0) + v;
  return total;
}

function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`run-evals: ${e.message}`); process.exit(2); }
  if (opts.help) {
    console.log('Usage: node run-evals.mjs [--dry-run] [--runs N] [--cases id,id] [--out file] [--max-budget usd] [--keep] [--model name] [--installed project-dir]');
    return;
  }

  let doc;
  try { doc = JSON.parse(readFileSync(join(HERE, 'cases.json'), 'utf8')); } catch (e) { console.error(`run-evals: cases.json is not valid JSON (${e.message})`); process.exit(1); }
  const problems = validateCases(doc);
  if (!existsSync(join(HERE, 'fixture', 'package.json')) || !existsSync(join(HERE, 'fixture', 'CLAUDE.md'))) problems.push('fixture/package.json and fixture/CLAUDE.md must exist');
  if (opts.cases) for (const id of opts.cases) if (!doc.cases.some((c) => c.id === id)) problems.push(`--cases names unknown id "${id}"`);
  if (problems.length) { for (const p of problems) console.error(`run-evals: ${p}`); process.exit(1); }

  if (opts.dryRun) {
    console.log(`run-evals: dry run ok, ${doc.cases.length} cases (${doc.cases.map((c) => `${c.id}:${c.kind}`).join(', ')})`);
    return;
  }

  for (const name of PLUGIN_NAMES) {
    if (!existsSync(join(PLUGINS_DIR, name, '.claude-plugin', 'plugin.json'))) { console.error(`run-evals: plugin directory ${name} is missing or has no plugin.json`); process.exit(1); }
  }

  const selected = doc.cases.filter((c) => !opts.cases || opts.cases.includes(c.id));
  const records = [];
  for (const c of selected) {
    for (let run = 1; run <= opts.runs; run++) {
      process.stdout.write(`run-evals: ${c.id} run ${run}/${opts.runs} ... `);
      const rec = { run, ...runOnce(c, opts) };
      records.push(rec);
      console.log(`${rec.pass ? 'PASS' : 'FAIL'}${rec.total_cost_usd !== null ? ` ($${rec.total_cost_usd.toFixed(4)})` : ''}`);
      if (!rec.pass) for (const ch of rec.checks.filter((x) => !x.ok)) console.log(`    - ${ch.type} ${ch.target || ''}: ${ch.detail}`);
      if (rec.error) console.log(`    - ${rec.error}`);
    }
  }

  const perCase = selected.map((c) => {
    const mine = records.filter((r) => r.case === c.id);
    return { case: c.id, runs: mine.length, passed: mine.filter((r) => r.pass).length };
  });
  const report = {
    plugin: doc.plugin,
    generated_at: new Date().toISOString(),
    runs_per_case: opts.runs,
    pass: records.every((r) => r.pass),
    passed: records.filter((r) => r.pass).length,
    total: records.length,
    total_cost_usd: records.reduce((s, r) => s + (r.total_cost_usd || 0), 0),
    usage: sumUsage(records),
    num_turns: records.reduce((s, r) => s + (r.num_turns || 0), 0),
    duration_ms: records.reduce((s, r) => s + (r.duration_ms || 0), 0),
    per_case: perCase,
    records,
  };
  const out = opts.out || join(HERE, 'reports', `${report.generated_at.replace(/[:.]/g, '-')}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`run-evals: ${report.passed}/${report.total} passed, $${report.total_cost_usd.toFixed(4)}, report ${out}`);
  process.exit(report.pass ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
