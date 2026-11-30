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
  - Body: what changed, how to try it (the Vercel preview link once deploys exist, otherwise
    `npm run dev`), the task's "done when" items as a checklist, and any follow-ups.
- If `main` moved and the PR conflicts, rebase onto `origin/main` and keep both sides' work.
  Never resolve a conflict by deleting another task's code.
- Other worktrees may run a dev server too. Vite picks the next free port, so report the
  URL it prints.
