---
name: pr-merged
description: Post-merge chores for a Dig & Pawn task after the owner merged its pull request. Checks the PR is really merged, saves its follow-ups to the roadmap, marks the task Done, removes the worktree and branches, updates main, checks production and the other open PRs, then says plainly whether anything is left or the session can be closed. Run with /pr-merged, optionally followed by a PR number or task id (e.g. /pr-merged 33 or /pr-merged E5).
disable-model-invocation: true
argument-hint: "[PR number | task id]"
---

# /pr-merged: chores after the owner merges a PR

The owner merged a task's pull request and wants everything tidied up. Do every step below in
order without asking, unless a step says **stop**. Never merge, close or reopen a PR, never touch
`main` except the fast-forward in step 6, and never use `--force` on anything.

Constants:

- Main checkout: `/Users/caste/projects/dig-and-pawn` (always on `main`).
- Worktrees: `/Users/caste/projects/dig-and-pawn-worktrees/<task-id-lowercase>`.
- Roadmap artifact: `https://claude.ai/artifact/FLvS2VMBbaX5MWgbtYVM7i`, written with the
  `ArtifactData` tool (load it with ToolSearch `select:ArtifactData` if it is deferred).

This session probably runs inside the worktree you are about to delete. Run every command as
`cd /Users/caste/projects/dig-and-pawn && …` or with `git -C <path>`, never relying on the
current directory.

Keep a running list of **Needs you** items (things only the owner can do or decide) and
**Done** items (what you did). Step 9 prints them.

## 1. Find the PR and make sure it is merged

- Argument is a number → that PR. Argument is a task id (`E5`) → the PR whose head branch starts
  with `e5/`. No argument → the PR whose head branch is the current branch
  (`git branch --show-current`); if that is `main`, ask which PR.
- `gh pr view <PR> --json number,title,state,mergedAt,mergeCommit,headRefName,headRefOid,body,url`
- The task id is the part of the title before the colon (`E5: Appraisal…` → `E5`), else the
  head branch prefix before `/`, upper-cased. A fix PR like `A8 fix: …` belongs to `A8`.
  A PR that isn't a roadmap task (`Chore: …`, ids that aren't a letter + number) has no task:
  skip step 5, and its follow-ups use the branch prefix in ids and text (`chore-…`, "From Chore").
- `state` is not `MERGED` → **stop**. Say the PR is still open (or closed without merging), that
  nothing was changed, and to run `/pr-merged` again after merging.

## 2. Make sure deleting the worktree loses nothing

For the worktree whose branch is `headRefName` (find it with `git worktree list --porcelain`;
it may not exist, e.g. already removed — then skip to step 3):

- `git -C <wt> status --porcelain` shows modified or untracked files → **do not delete the
  worktree**. Add to Needs you: the file list and "commit them in a new PR or delete them, then
  run /pr-merged again". Carry on with steps 3–5 and 7–9, and skip the removal part of step 6.
- `git -C <wt> log --oneline <headRefOid>..HEAD` is non-empty → the worktree has commits the PR
  never got. Treat it as unsaved work, same as above.

Also note other worktrees for the same task (e.g. `a7` and `a7v2`). Do not remove them; add to
Needs you which ones exist and whether their branches have an open PR.

## 3. Collect the follow-ups

Sources, in this order:

1. The PR body's `## Follow-ups` section (bullet points).
2. Review comments on the PR that ask for later work and were not done in the PR
   (`gh pr view <PR> --comments`, and `gh api repos/{owner}/{repo}/pulls/<PR>/comments`).
   Skip bot comments (Vercel, etc.).
3. Anything this conversation agreed to leave for later that isn't in the PR body.

Sort each one:

- **About other open PRs** (e.g. "whichever merges second needs a rebase") → not a roadmap
  follow-up. Check it in step 7 instead.
- **Already done** (a later merged PR fixed it, or the roadmap already has it) → skip it, say why.
- Everything else → a roadmap follow-up.

## 4. Add follow-ups to the roadmap

Read every page of the `followups` collection (`ArtifactData` `list`, follow `next_cursor`) and
skip any whose text already covers the same thing (ids starting with `<task-lowercase>-` are the
usual duplicates).

Write the new ones in one `batch` of `set` ops, matching the existing rows exactly:

- `collection`: `followups`
- `doc_id`: `<task-lowercase>-<short-kebab-slug>`, e.g. `e5-sort-by-visible-estimate`, unique.
- `data`:
  - `text`: `From <TASK>: <the follow-up, self-contained: name files, functions, numbers, so a
    session with no memory can act on it>. From <TASK> (PR #<n>).`
  - `task`: the roadmap task it belongs to (`E6`, `A3`…) if clear, else `""`.
  - `done`: `false`
  - `created`: now, ISO 8601 UTC (`date -u +%Y-%m-%dT%H:%M:%S.000Z`).

New documents need no `if_version`.

Then look at the open follow-ups whose `task` is this task. If the merged PR clearly handled one
(its body or diff says so), tick it: `update` with `{"done": true}` and its `if_version`. If you
are unsure, leave it open and list it under Needs you as "still open for <TASK>, tick it if done".

## 5. Mark the task Done

`ArtifactData` `get` on `status/<TASK>` (exact upper-case id). Then `set` it to
`{"state": "done", "updated": "<now ISO>"}`, with `if_version` if the document existed.
If it was already `done`, just say so.

## 6. Remove the worktree and branches, update main

Only if step 2 found nothing unsaved:

```bash
cd /Users/caste/projects/dig-and-pawn
git worktree remove <wt>               # never --force; if it refuses, add to Needs you and move on
git branch -D <headRefName>            # local branch; the PR keeps its commits on GitHub
git ls-remote --exit-code --heads origin <headRefName> && git push origin --delete <headRefName>
git worktree prune
```

Always (even when the worktree was kept):

```bash
cd /Users/caste/projects/dig-and-pawn
git status --porcelain                 # must be empty and on main; otherwise Needs you, don't pull
git pull --ff-only origin main
```

## 7. Check production and the other open PRs

- **Production deploy**: Vercel deploys `main` after the merge. Check the merge commit:
  `gh api repos/{owner}/{repo}/commits/<mergeCommit.oid>/statuses --jq '[.[]|select(.context|test("Vercel"))][0]|{state,description,target_url}'`.
  `success` → Done item. `pending` → re-check every 30 s for up to 5 minutes.
  `failure`/`error` → Needs you with the link. Nothing found → Needs you: "check
  https://dig-and-pawn.vercel.app shows the change" (often the Vercel Hobby build limit).
- **Other open PRs**: `gh pr list --state open --json number,title,headRefName,mergeable`.
  `mergeable` may be `UNKNOWN` right after a merge; re-query once after ~20 s. Any
  `CONFLICTING` PR → Needs you: "PR #N (<title>) conflicts with main now; in its session
  (`cd ~/projects/dig-and-pawn-worktrees/<id> && claude`) ask it to rebase onto origin/main".
  Don't rebase other tasks' branches yourself.

## 8. Update memory

Memory for this repo: `/Users/caste/.claude/projects/-Users-caste-projects-dig-and-pawn/memory/`.
`grep -il '<TASK>\|#<PR>'` there. Fix lines this merge made stale (e.g. "next: rebase after F8
merges"), delete memories that are now fully obsolete, and keep `MEMORY.md` in sync. Don't add
a memory just to record that the task merged; git history has that.

## 9. Final message

End with exactly one of these, nothing after it:

When Needs you is empty:

```
✅ <TASK> (PR #<n>) is wrapped up. You can close this session.

- <each Done item, one line: follow-ups added (count + ids), task marked Done, worktree + branches removed, main updated, production deployed, memory updated>
```

Otherwise:

```
⚠️ <TASK> (PR #<n>): chores done, but <k> thing(s) need you before closing.

Needs you:
1. <what, why, the exact command or place to do it>

Done:
- <each Done item>
```

If the only Needs you items are about **other** PRs (conflicts), say this session can still be
closed and the fix belongs in that PR's own session.
