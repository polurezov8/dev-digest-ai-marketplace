#!/usr/bin/env bash
# Rehearse the rollback to the stable channel. Claude Code has no rollback
# command: this sequence removes the current channel, adds `stable`, installs,
# reloads and (optionally) runs the smoke eval. Prints the commands by default.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/rollback-rehearsal.sh [--run] [--plugin <name>] [--repo <owner/repo>]

Prints the rollback command sequence. With --run it executes the claude CLI
steps in the current directory (project scope), so run it in a THROWAWAY
project, never in a real one.

Sequence:
  1. claude plugin uninstall <plugin>@dev-digest-ai-marketplace --scope project
  2. claude plugin marketplace remove dev-digest-ai-marketplace
  3. claude plugin marketplace add <repo>#stable --scope project
  4. claude plugin install <plugin>@dev-digest-ai-marketplace-stable --scope project
  5. /reload-plugins  (interactive: run it inside the session; not run by --run)
  6. claude plugin list --json  (check for dependency errors)
  7. smoke eval: run-evals.mjs --cases <smoke ids> (only with --smoke <ids>)

Options:
  --run               execute the steps (default: print only)
  --plugin <name>     plugin to roll back (default: sdd-engineering)
  --repo <owner/repo> marketplace repository (default: polurezov8/dev-digest-ai-marketplace)
  --smoke <ids>       comma-separated eval case ids to run as the smoke eval
  -h, --help          show this text

Rollback restores plugin content only. Hooks, daemons and credentials a plugin
left behind are cleaned separately (see docs/SECURITY.md).
EOF
}

RUN=0
PLUGIN="sdd-engineering"
REPO="polurezov8/dev-digest-ai-marketplace"
SMOKE=""
while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --run) RUN=1 ;;
    --plugin) shift; PLUGIN="${1:?--plugin needs a name}" ;;
    --repo) shift; REPO="${1:?--repo needs owner/repo}" ;;
    --smoke) shift; SMOKE="${1:?--smoke needs case ids}" ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CURRENT="dev-digest-ai-marketplace"
STABLE="dev-digest-ai-marketplace-stable"

CMDS=(
  "claude plugin uninstall $PLUGIN@$CURRENT --scope project"
  "claude plugin marketplace remove $CURRENT"
  "claude plugin marketplace add $REPO#stable --scope project"
  "claude plugin install $PLUGIN@$STABLE --scope project"
)
VERIFY="claude plugin list --json"
SMOKE_CMD=""
if [ -n "$SMOKE" ]; then
  SMOKE_CMD="node $ROOT/plugins/sdd-engineering/evals/run-evals.mjs --cases $SMOKE"
fi

echo "Rollback rehearsal for $PLUGIN (target channel: $STABLE)"
n=1
for c in "${CMDS[@]}"; do echo "$n. $c"; n=$((n + 1)); done
echo "$n. /reload-plugins   (run inside the Claude Code session)"; n=$((n + 1))
echo "$n. $VERIFY"; n=$((n + 1))
if [ -n "$SMOKE_CMD" ]; then echo "$n. $SMOKE_CMD"; fi

if [ "$RUN" -ne 1 ]; then
  echo
  echo "Print only. Re-run with --run in a throwaway project to execute."
  exit 0
fi

command -v claude >/dev/null || { echo "claude CLI not found" >&2; exit 2; }
echo
echo "Running in: $(pwd)"
for c in "${CMDS[@]}"; do
  echo "+ $c"
  # The uninstall and remove steps fail harmlessly when nothing is installed yet.
  case "$c" in
    *uninstall*|*"marketplace remove"*) $c || echo "(ignored: nothing to remove)" ;;
    *) $c ;;
  esac
done
echo "+ $VERIFY"
$VERIFY
if [ -n "$SMOKE_CMD" ]; then
  echo "+ $SMOKE_CMD"
  $SMOKE_CMD
fi
echo "Done. Run /reload-plugins in the session to load the stable version."
