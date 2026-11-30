#!/usr/bin/env bash
# Create a git worktree for one roadmap task, branched from the latest origin/main.
#
#   scripts/worktree.sh <task-id> [short-name]
#   scripts/worktree.sh f4 scene-flow   ->  .claude/worktrees/f4 on branch f4/scene-flow
#
# Worktrees live inside the repo (git-ignored) so a Claude session started in the repo can
# work in them. Remove one after its PR is merged:
#   git worktree remove .claude/worktrees/f4 && git branch -D f4/scene-flow
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "usage: scripts/worktree.sh <task-id> [short-name]" >&2
  exit 1
fi

id=$(echo "$1" | tr '[:upper:]' '[:lower:]')
name=${2:-work}
# The main checkout, even when this runs from inside another worktree.
repo=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
dir="$repo/.claude/worktrees/$id"
branch="$id/$name"

if [ -e "$dir" ]; then
  echo "$dir already exists. Work there, or remove it first." >&2
  exit 1
fi

mkdir -p "$repo/.claude/worktrees"
git -C "$repo" fetch --quiet origin
git -C "$repo" worktree add --quiet --no-track -b "$branch" "$dir" origin/main
(cd "$dir" && npm ci --silent --no-audit --no-fund)

echo "Ready: $dir (branch $branch)"
