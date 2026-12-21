#!/usr/bin/env node
// Summarise one or more run-evals.mjs reports as Markdown tables for docs/COST-BASELINE.md.
//
//   node scripts/summarize-evals.mjs <label>=<report.json> [<label>=<report.json> ...]
//
// Per case and per label: runs, passes, median and p95 cost, median and p95 wall-clock seconds,
// median tokens (input incl. cache reads and writes, output) taken from `model_usage`
// (whole run, subagents included) when the report has it, else from the top-level `usage`.
// Then the workflow metric: cost per successful workflow for the SDD scenario cases.

import { readFileSync } from 'node:fs';

const SCENARIO = ['spec-creator-positive', 'planner-positive', 'workflow-spec-to-plan'];

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function p95(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)];
}
const usd = (x) => (x === null ? 'n/a' : `$${x.toFixed(4)}`);
const sec = (ms) => (ms === null ? 'n/a' : `${(ms / 1000).toFixed(1)} s`);
const num = (x) => (x === null ? 'n/a' : Math.round(x).toLocaleString('en-US'));

function tokens(rec) {
  if (rec.model_usage) {
    let input = 0, output = 0, cacheRead = 0, cacheWrite = 0;
    for (const u of Object.values(rec.model_usage)) {
      input += u.inputTokens || 0;
      output += u.outputTokens || 0;
      cacheRead += u.cacheReadInputTokens || 0;
      cacheWrite += u.cacheCreationInputTokens || 0;
    }
    return { input, output, cacheRead, cacheWrite, whole: true };
  }
  const u = rec.usage || {};
  return { input: u.input_tokens || 0, output: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, whole: false };
}

const args = process.argv.slice(2);
if (!args.length) { console.error('usage: summarize-evals.mjs label=report.json ...'); process.exit(2); }
const sets = args.map((a) => {
  const i = a.indexOf('=');
  if (i < 1) { console.error(`bad argument ${a}`); process.exit(2); }
  const report = JSON.parse(readFileSync(a.slice(i + 1), 'utf8'));
  return { label: a.slice(0, i), report };
});

for (const { label, report } of sets) {
  console.log(`### ${label}`);
  console.log(`Plugin ${report.plugin}, ${report.runs_per_case} run(s) per case, generated ${report.generated_at}. Passed ${report.passed} of ${report.total}.`);
  console.log('');
  console.log('| Case | Runs | Passed | Median cost | p95 cost | Median wall | p95 wall | Median input tokens (with cache) | Median output tokens | Median subagents spawned |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  const byCase = new Map();
  for (const r of report.records) {
    if (!byCase.has(r.case)) byCase.set(r.case, []);
    byCase.get(r.case).push(r);
  }
  for (const [id, recs] of byCase) {
    const cost = recs.map((r) => r.total_cost_usd).filter((x) => typeof x === 'number');
    const wall = recs.map((r) => r.wall_ms).filter((x) => typeof x === 'number');
    const tk = recs.map(tokens);
    const subs = recs.map((r) => (r.subagent_stats && typeof r.subagent_stats.spawned === 'number' ? r.subagent_stats.spawned : null)).filter((x) => x !== null);
    console.log(`| ${id} | ${recs.length} | ${recs.filter((r) => r.pass).length} | ${usd(median(cost))} | ${usd(p95(cost))} | ${sec(median(wall))} | ${sec(p95(wall))} | ${num(median(tk.map((t) => t.input + t.cacheRead + t.cacheWrite)))} | ${num(median(tk.map((t) => t.output)))} | ${subs.length ? num(median(subs)) : 'n/a'} |`);
  }
  const scen = report.records.filter((r) => SCENARIO.includes(r.case));
  const runIds = [...new Set(scen.map((r) => r.run))];
  const perRun = runIds.map((n) => {
    const mine = scen.filter((r) => r.run === n);
    return { cost: mine.reduce((s, r) => s + (r.total_cost_usd || 0), 0), ok: mine.length === SCENARIO.length && mine.every((r) => r.pass) };
  });
  const total = perRun.reduce((s, r) => s + r.cost, 0);
  const okRuns = perRun.filter((r) => r.ok).length;
  console.log('');
  console.log(`SDD scenario (${SCENARIO.join(' + ')}, one pass per run index): ${okRuns} of ${perRun.length} passes succeeded; total cost ${usd(total)}; **cost per successful scenario ${usd(okRuns ? total / okRuns : null)}**; median cost of one scenario pass ${usd(median(perRun.map((r) => r.cost)))}.`);
  console.log('');
}
