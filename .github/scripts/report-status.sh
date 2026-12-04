#!/usr/bin/env bash
# Schreibt das Ergebnis eines Workflows als JSON in den Branch "factory-status",
# damit Claude den Status per "git fetch" lesen kann (ohne GitHub-API).
# Aufruf: report-status.sh <datei.json> <result> [url]
set -euo pipefail

file="$1"
result="$2"
url="${3:-}"
branch="factory-status"
run_url="${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

workdir="$(mktemp -d)/status"

for attempt in 1 2 3 4 5; do
  git worktree remove --force "$workdir" 2>/dev/null || true
  rm -rf "$workdir"

  if git fetch --quiet --depth=1 origin "+refs/heads/${branch}:refs/remotes/origin/${branch}" 2>/dev/null; then
    git worktree add --quiet --detach "$workdir" "origin/${branch}"
  else
    git worktree add --quiet --detach "$workdir"
    git -C "$workdir" checkout --quiet --orphan "status-tmp-${GITHUB_RUN_ID}"
    git -C "$workdir" rm -rfq --cached . >/dev/null 2>&1 || true
    find "$workdir" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
  fi

  jq -n \
    --arg result "$result" \
    --arg sha "$GITHUB_SHA" \
    --arg ref "$GITHUB_REF_NAME" \
    --arg run_url "$run_url" \
    --arg url "$url" \
    --arg time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    '{result: $result, sha: $sha, ref: $ref, run_url: $run_url, url: $url, time: $time}' \
    > "${workdir}/${file}"

  git -C "$workdir" add "$file"
  git -C "$workdir" commit --quiet -m "status: ${file} = ${result} (${GITHUB_SHA:0:7})"

  if git -C "$workdir" push --quiet origin "HEAD:refs/heads/${branch}"; then
    echo "Status gemeldet: ${file} = ${result}"
    exit 0
  fi

  echo "Push fehlgeschlagen (Versuch ${attempt}), neuer Versuch ..."
  sleep $((attempt * 3))
done

echo "::warning::Status konnte nicht gemeldet werden."
exit 0
