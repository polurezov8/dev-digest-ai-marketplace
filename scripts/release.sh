#!/usr/bin/env bash
# Release one plugin: validate, check the evals schema, check that dependencies
# are tagged, dry-run the tag. Creates and pushes the tag only with --push.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/release.sh <plugin> [--push] [--remote <name>]

Steps (stops at the first failure):
  1. claude plugin validate --strict for the marketplace and the plugin
  2. evals schema check (run-evals.mjs --dry-run) when the plugin has evals
  3. every dependency in plugin.json already has a tag <dep>--v<version>
  4. claude plugin tag --dry-run
  5. only with --push: claude plugin tag --push (creates and pushes the tag)

Default is a dry run: nothing is created and nothing is pushed.
Release dependencies first: engineering-paved-path and research-tools,
then architecture-review, then sdd-engineering.

Options:
  --push           create the tag and push it
  --remote <name>  remote for --push (default: origin)
  -h, --help       show this text
EOF
}

PLUGIN=""
PUSH=0
REMOTE="origin"
while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --push) PUSH=1 ;;
    --remote) shift; REMOTE="${1:?--remote needs a name}" ;;
    -*) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
    *) if [ -n "$PLUGIN" ]; then echo "only one plugin at a time" >&2; usage >&2; exit 2; fi; PLUGIN="$1" ;;
  esac
  shift
done

if [ -z "$PLUGIN" ]; then usage >&2; exit 2; fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/plugins/$PLUGIN"
MANIFEST="$DIR/.claude-plugin/plugin.json"
[ -f "$MANIFEST" ] || { echo "no such plugin: $PLUGIN ($MANIFEST not found)" >&2; exit 2; }
command -v claude >/dev/null || { echo "claude CLI not found" >&2; exit 2; }
command -v node >/dev/null || { echo "node not found" >&2; exit 2; }

cd "$ROOT"
VERSION="$(node -p "require('$MANIFEST').version")"
TAG="$PLUGIN--v$VERSION"
echo "Release: $PLUGIN $VERSION (tag $TAG)"
if [ "$PUSH" -eq 1 ]; then echo "Mode: PUSH"; else echo "Mode: dry run (no tag is created, nothing is pushed)"; fi

echo "== 1. validate (--strict)"
claude plugin validate "$ROOT" --strict
claude plugin validate "$DIR" --strict

echo "== 2. evals schema check"
if [ -f "$DIR/evals/run-evals.mjs" ]; then
  node "$DIR/evals/run-evals.mjs" --dry-run
else
  echo "no evals in $PLUGIN, skipped"
fi

echo "== 3. dependencies tagged first"
node -e '
  const m = require(process.argv[1]);
  for (const d of m.dependencies ?? []) console.log(typeof d === "string" ? d : d.name + " " + (d.version ?? ""));
' "$MANIFEST" | while read -r dep range; do
  [ -n "$dep" ] || continue
  DEP_VERSION="$(node -p "require('$ROOT/plugins/$dep/.claude-plugin/plugin.json').version" 2>/dev/null || true)"
  [ -n "$DEP_VERSION" ] || { echo "dependency $dep not found in plugins/" >&2; exit 1; }
  if git -C "$ROOT" rev-parse -q --verify "refs/tags/$dep--v$DEP_VERSION" >/dev/null; then
    echo "ok: $dep--v$DEP_VERSION exists (required range: $range)"
  else
    echo "missing tag $dep--v$DEP_VERSION: release $dep first" >&2
    if [ "$PUSH" -eq 1 ]; then exit 1; fi
    echo "(dry run: continuing; a real release stops here)" >&2
  fi
done

echo "== 4. tag dry run"
claude plugin tag --dry-run "$DIR"

if [ "$PUSH" -eq 1 ]; then
  echo "== 5. tag and push to $REMOTE"
  claude plugin tag --push --remote "$REMOTE" "$DIR"
else
  echo "== 5. skipped (dry run). Re-run with --push to create and push $TAG."
fi
