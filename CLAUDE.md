# Dig & Pawn: notes for Claude

A pixel-art incremental browser game (Phaser 3 + TypeScript + Vite). Read [README.md](README.md)
and [DESIGN.md](DESIGN.md) before changing anything.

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
- **Use the MacBook Air's Chrome, without asking.** The owner works on two Macs. Before the first
  tab, call `select_browser` with deviceId `ab8e4575-eb51-4bf0-beb1-4b19558eef3a` ("Gabriel’s
  MacBook Air mia"; `list_connected_browsers` may show it only as "Browser 1"). Never use
  `69696e32-92ea-458d-bd00-896421b754c6` ("MacBook Pro work", the work laptop), and don't use
  `switch_browser`. Only if the Air's deviceId isn't connected: open nothing, stop and ask.
- Then open a new tab, play through the task's "done when" items, read the console for errors,
  and close the tab when done.
- Don't use headless browsers or Playwright, and don't try to get around the Vercel login.
  If the Chrome extension isn't connected, stop and ask the owner.
- After pushing fixes, wait for the new build and test again before saying it's done.
