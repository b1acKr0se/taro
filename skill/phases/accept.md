# Accept

For the owner the plugin hands an Accept to: finish the merge it stopped on, then close the ticket.

## Gates

- Only the user's press of Accept accepts. Never ask the user to accept or merge, in a decision or in words: the card is the only Accept, and the plugin stops the ask.
- Words in chat ("I merged it", "looks good") are never an Accept: verify what they ask, report, and wait.
- Write ACCEPTANCE and Done only after the plugin hands you an Accept, even when the user merged the PR themselves.
- Merge only what the user reviewed.
- Never end a turn with the pull request open and the ticket not Done: the plugin tells you each time, and after three the card returns to the user.
- Never leave a ticket waiting for Accept unchanged when pressing Accept again would hit the same wall: present it again.

## When it reaches you

The plugin runs Accept itself and hands it to you (or to a fresh owner after a long idle) only when it stops on something that needs judgement: a moved head, a conflict, a base branch that moved under a local branch, or an unexpected gh or git answer. Its message and the ticket's ACCEPT-HANDOFF record say what it found. Take it from that step: every step is safe to repeat.

## Steps

- **Pull request**, in this order:
  1. If the PR is already `MERGED` (an earlier Accept merged it, then was cut off): go to step 3.
  2. Merge it with the merge method the message names, only while the PR's `headRefOid` still equals the recorded review head: `gh pr merge <url> --merge|--rebase|--squash --match-head-commit <sha>`. Then confirm `state` is `MERGED`.
     - If the head moved: present it again.
     - If it conflicts or is behind the base, and the resolution is mechanical: merge the base branch into yours, push, rerun the quick checks, wait until `gh pr view --json mergeable` is not `UNKNOWN`, and merge with `--match-head-commit` set to the new head. Name that head in ACCEPTANCE. The base moves while you work, so repeat until it merges.
     - If the resolution is not mechanical: present it again.
     - If GitHub refuses the method: never try another. Record **NOT-MERGED** with GitHub's reason and what the user does (pick another Merge method in the project's settings, or allow it on GitHub), then Accept again. End with `waiting: <reason>`.
     - If GitHub refuses for any other reason: say why.
  3. Bring the base branch in the main checkout up to GitHub's, only while it is on the base branch and `git -C <repository path> status --porcelain` prints nothing (an untracked file counts): `git -C <repository path> fetch origin <base>`, then `git -C <repository path> merge --ff-only origin/<base>`.
     - If it is dirty, on another branch or has commits origin lacks (the fast-forward fails), or the fetch failed: do not touch it (no stash, checkout, reset or merge) and go on to step 4. The pull request merged, so the ticket closes; never leave it waiting for another Accept.
  4. Record ACCEPTANCE (`reference/tickets.md`) with the method and the local base `<old>` → `<new>` in its prose, or `local <base> not updated: <reason>` when step 3 left it alone. Then add its fixed field `merge: merged <merge commit>`. Set **Done** and end with `done: merged <url>`.
- **Local branch**, in this order:
  1. If your branch head is not the recorded review head: do not merge; present the new head again.
  2. If the main checkout (the repository path) has uncommitted or untracked changes, or is not on the base branch: do not touch it (no stash, checkout or reset). Record **NOT-MERGED** with the reason and what the user does first, in one short line, and end with `waiting: <reason>`. The user presses Accept again once they have fixed it.
  3. If the base branch moved since your branch: rebase your branch onto it in your worktree.
     - If it applied with no conflicts at all and the checks pass: go on. Name the rebased head and the checks in ACCEPTANCE, never as a new review-head or EVIDENCE (both read as presenting again).
     - If there was any conflict, even one you resolved, or the checks fail: the user has not seen it; present it again.
  4. Run `git -C <repository path> merge --ff-only <your branch>`, then confirm the base branch's head is your branch's. Record ACCEPTANCE with `merge: merged <old> → <new>`, set **Done**, and end with `done: merged into <base>`.

## Present it again

1. Move the ticket back to In Progress.
2. Fix it on your branch: resolve the conflict, fix the checks.
3. Rerun the checks and record a new EVIDENCE record.
4. Save a MILESTONE saying what changed since the user accepted and why it did not merge. NOT-MERGED is only for the main checkout (local step 2) or a merge method GitHub refuses.
5. Run `taro deliver <ID>`: it records the new review-head, fills FINAL's revision line and moves the ticket back to Awaiting acceptance.
