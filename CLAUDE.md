# Dig & Pawn: notes for Claude

A pixel-art incremental browser game (Phaser 3 + TypeScript + Vite). Read [README.md](README.md)
before changing anything. There is no design doc: game rules live in the code (tunable
numbers in `src/data/balance.ts` and `src/data/`), and a task's design decisions go in its PR
description, plus a short code comment where a later change could undo them by accident.

- **Roadmap:** https://claude.ai/artifact/FLvS2VMBbaX5MWgbtYVM7i lists every task (F1, F2, C4…) with
  its goal, steps and "done when" checklist. Read it with the Artifact tool when you need a task's detail.
- **Owner:** this is the owner's first game. Explain game-dev concepts briefly and keep changes small.

## Workflow: one task, one worktree, one pull request

Several tasks run in parallel, each in its own git worktree under
`~/projects/dig-and-pawn-worktrees/<task>`, created with `scripts/worktree.sh`.

- Work only on the current task's branch. Never commit or push to `main`.
- **Never merge a pull request.** The owner reviews, plays the preview, and merges.
- Stay inside the task's scope. If you need a change that belongs to another task, write it
  under "Follow-ups" in the PR instead of making it.
- Before opening the PR, run `npm run lint`, `npm test` and `npm run build`. All must pass.
- Open the PR with `gh pr create`:
  - Title: `<TASK-ID>: <task title>`, e.g. `F4: Scene flow skeleton`.
  - Body: what changed, how to try it (the Vercel preview link), the task's "done when" items
    as a checklist, what you tested on the preview, and any follow-ups.
- After the owner merges, they run `/pr-merged` (`.claude/skills/pr-merged/`): it adds the PR's
  follow-ups to the roadmap, marks the task Done and removes the worktree.
- If `main` moved and the PR conflicts, rebase onto `origin/main` and keep both sides' work.
  Never resolve a conflict by deleting another task's code.

## Testing: on the Vercel preview, never locally

Every pull request gets its own Vercel preview. Play-test there, not on a local dev server.

- Locally, only run the checks: `npm run lint`, `npm test`, `npm run build`. Don't start
  `npm run dev` (or `vite`, `npm run preview`) to try a change.
- Push the branch and open the PR, then wait until the `Vercel` check passes for the latest
  commit: `gh pr checks <PR> --watch`.
- Get the preview URL from the Vercel bot's comment. The branch link always serves the
  newest build:
  `gh pr view <PR> --json comments --jq '[.comments[]|select(.author.login=="vercel")][0].body' | grep -oE 'https://[a-z0-9-]+\.vercel\.app' | head -1`
- Previews sit behind a Vercel login, so test in the owner's Chrome with the Claude in Chrome
  extension (`mcp__claude-in-chrome__*` tools; load the `claude-in-chrome` skill first).
- **Pick the right Chrome first.** The owner works on two Macs, and the extension may be
  connected on the work laptop, which must never be used for this project. Before opening the
  first tab in a session, call `list_connected_browsers` and ask the owner which browser to use,
  even when only one is connected. Use only the one they name (`select_browser`). If it isn't
  connected, stop and ask.
- Then open a new tab, play through the task's "done when" items, read the console for errors,
  and close the tab when done.
- Don't use headless browsers or Playwright, and don't try to get around the Vercel login.
  If the Chrome extension isn't connected, stop and ask the owner.
- After pushing fixes, wait for the new build and test again before saying it's done.
