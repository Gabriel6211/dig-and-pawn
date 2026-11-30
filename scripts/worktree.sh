#!/usr/bin/env bash
# Create a git worktree for one roadmap task, branched from the latest origin/main.
#
#   scripts/worktree.sh <task-id> [short-name]
#   scripts/worktree.sh f4 scene-flow   ->  ~/projects/dig-and-pawn-worktrees/f4 on branch f4/scene-flow
#
# Remove one after its PR is merged:
#   git worktree remove ~/projects/dig-and-pawn-worktrees/f4 && git branch -D f4/scene-flow
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "usage: scripts/worktree.sh <task-id> [short-name]" >&2
  exit 1
fi

id=$(echo "$1" | tr '[:upper:]' '[:lower:]')
name=${2:-work}
repo=$(git rev-parse --show-toplevel)
root="$(dirname "$repo")/dig-and-pawn-worktrees"
dir="$root/$id"
branch="$id/$name"

if [ -e "$dir" ]; then
  echo "$dir already exists" >&2
  exit 1
fi

mkdir -p "$root"
git -C "$repo" fetch --quiet origin
git -C "$repo" worktree add --no-track -b "$branch" "$dir" origin/main
(cd "$dir" && npm ci --silent)

echo
echo "Ready: $dir (branch $branch)"
echo "Start a session there with:  cd $dir && claude"
