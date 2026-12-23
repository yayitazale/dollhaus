#!/usr/bin/env bash
# Reads titles from the input, one per line, and fails if any does not follow Conventional Commits
set -euo pipefail
pattern='^(feat|fix|perf|revert|docs|style|refactor|test|build|ci|chore)(\([^()]+\))?!?: [^ ]'
failed=0
while IFS= read -r title; do
  if [[ ! $title =~ $pattern ]]; then
    printf 'Not a Conventional Commit: %s\n' "$title"
    failed=1
  fi
done
if [ "$failed" = 1 ]; then
  echo 'Format: type: description. The types are in docs/releases.md'
fi
exit "$failed"
