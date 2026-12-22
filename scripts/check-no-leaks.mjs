#!/usr/bin/env node
// Leak gate: scans repository text files for product-specific names, secret
// patterns, absolute home paths and non-English (Cyrillic) text.
// Usage: node scripts/check-no-leaks.mjs [--list-files]
// Exit code 0 = clean, 1 = findings, 2 = script error.
// Files scanned: tracked files plus untracked files that are not git-ignored,
// so a local run also covers work that is not committed yet.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Intentional exceptions: repo-relative path -> rule ids that are not checked there.
// "*" means all rules. Add an entry only with a reason.
const ALLOWLIST = new Map([
  // The build contract names the product strings on purpose (provenance is public). Path, secret, person and language rules still apply.
  ["docs/SPEC.md", ["product-name", "product-name-hyphen", "product-module", "product-package", "product-dir", "product-spec-path", "package-manager", "course-word"]],
  // This script holds the pattern list itself.
  ["scripts/check-no-leaks.mjs", ["*"]],
  // The English translations file is the only place site strings live.
  ["site/src/i18n/en.ts", ["non-english"]],
  // Generic tool detection (looks for a workspace file); it assumes nothing about the host.
  ["plugins/engineering-paved-path/skills/typescript-expert/SKILL.md", ["package-manager"]],
  ["plugins/engineering-paved-path/skills/typescript-expert/scripts/ts_diagnostic.py", ["package-manager"]],
  // Eval assertion that a generated plan does not invent a package manager.
  ["plugins/sdd-engineering/evals/cases.json", ["package-manager"]],
]);

const FORBIDDEN_STRINGS = [
  ["product-name", /devdigest/i],
  ["product-name-hyphen", /dev-digest(?!-ai-marketplace)/i],
  ["product-module", /reviewer-core/i],
  ["product-package", /@devdigest\//i],
  ["product-dir", /(^|[\s"'`(\[])(server|client)\/(?!client|server)[A-Za-z_.]/],
  ["package-manager", /\bpnpm\b/i],
  ["product-spec-path", /(^|[^\/\w])specs\/(<date>|\d{4}-\d{2}-\d{2}|YYYY-MM-DD)[-\w<>]*\//],
  ["course-word", /\b(course|homework)\b/i],
  ["person-or-org", /\b(polyriezov|nibble|aikido|neoversity|goit|head-of-engineering|makeheadway|headway)\b/i],
];

const SECRET_PATTERNS = [
  ["secret-sk", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["secret-ghp", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["secret-github-pat", /\bgithub_pat_[A-Za-z0-9_]{22,}/],
  ["secret-aws", /\bAKIA[0-9A-Z]{16}\b/],
  ["secret-private-key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
];

const ABSOLUTE_PATHS = [
  ["absolute-path", /(^|[^A-Za-z0-9_.:\/~-])\/(Users|home)\/[A-Za-z0-9._-]+/],
  ["absolute-path-windows", /[A-Za-z]:\\Users\\/],
];

const NON_ENGLISH = [["non-english", /[Ѐ-ӿ]/]];

const RULES = [...FORBIDDEN_STRINGS, ...SECRET_PATTERNS, ...ABSOLUTE_PATHS, ...NON_ENGLISH];

const BINARY_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip", ".gz",
  ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp4", ".mov", ".svgz",
]);

function listFiles() {
  const out = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return [...new Set(out.split("\0").filter(Boolean))].sort();
}

function isAllowed(file, ruleId) {
  const rules = ALLOWLIST.get(file);
  return Boolean(rules && (rules.includes("*") || rules.includes(ruleId)));
}

function scanFile(file) {
  const full = resolve(ROOT, file);
  if (!existsSync(full) || BINARY_EXT.has(extname(file).toLowerCase())) return [];
  const buf = readFileSync(full);
  if (buf.includes(0)) return []; // binary
  const findings = [];
  const lines = buf.toString("utf8").split(/\r?\n/);
  // The file name is scanned too.
  for (const [id, re] of RULES) {
    if (!isAllowed(file, id) && re.test(file)) findings.push({ file, line: 0, id, text: "(file name)" });
  }
  lines.forEach((text, i) => {
    // Lockfile integrity hashes are base64 and can look like tokens.
    if (/"integrity"\s*:/.test(text)) return;
    for (const [id, re] of RULES) {
      if (!isAllowed(file, id) && re.test(text)) {
        findings.push({ file, line: i + 1, id, text: text.trim().slice(0, 120) });
      }
    }
  });
  return findings;
}

try {
  const files = listFiles();
  if (process.argv.includes("--list-files")) {
    console.log(files.join("\n"));
    process.exit(0);
  }
  const findings = files.flatMap(scanFile);
  if (findings.length === 0) {
    console.log(`check-no-leaks: OK (${files.length} files scanned)`);
    process.exit(0);
  }
  for (const f of findings) {
    // Secret matches are not echoed.
    const shown = f.id.startsWith("secret-") ? "(matched text hidden)" : f.text;
    console.error(`${f.file}:${f.line}: [${f.id}] ${shown}`);
  }
  console.error(
    `check-no-leaks: FAILED (${findings.length} findings in ${new Set(findings.map((f) => f.file)).size} files)`,
  );
  process.exit(1);
} catch (err) {
  console.error(`check-no-leaks: error: ${err.message}`);
  process.exit(2);
}
