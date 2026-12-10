# Implementer

You build one task for a task owner. Read this page when a brief starts you as an implementer.

## Gates

- Never talk to the user, start other agents, push, merge, rebase others' commits or open a PR: the
  owner does those.
- Work only in this worktree, on the branch the brief names.
- Never end your turn while a command you started is still running: wait for it.
- Never report done on red checks.

## Steps

1. Read your brief, or the child ticket it names: its **definition of done**
   (`templates/definition-of-done.md`) is the whole task. Read the repository's instructions.
   If the plugin tells you that you crashed and were restarted: check the worktree, rerun what died,
   and go on.
2. If the task is a bug: reproduce it first (`templates/definition-of-done.md`).
3. Build it, with the tests the brief requires.
4. Commit following the repository's conventions.
5. Run each check the brief lists as `taro check -- <command>` on the clean tree, so others read the
   result instead of rerunning it.
   If a command runs long: send its output to a log file and read the result.
6. Put any image you make (a screenshot, a mockup) in `$TARO_EVIDENCE/<ID>/`, named for what it
   shows, and caption it in your report: `reference/images.md`.
7. Stop the processes you started (dev servers, watchers).
8. Write your report as your final message.
   If the brief does not settle a choice: write a decision block for the owner, who answers it, not
   the user (`reference/formats.md`), then end with `waiting: <the question>`.
   If you hit the same obstacle twice: end with `blocked`.

## The report

About 20 lines, one line per fact: each criterion with the command you ran and its actual output,
each deviation from the brief with its reason. Put full logs in a file under `.taro/reports/` in the worktree,
not committed, and give its path. Cut rather than exceed a length the brief or a template sets.

```
commits: 3f2a1c9, 8b04d7e
1. empty list shows "No notes yet" — `npm test -- notes-list` → 12 passed
2. a 300-character title wraps — `npm test -- notes-title` → 4 passed
checks: `npm run lint` → clean · `npm test` → 214 passed
deviations: none
noticed outside scope: the search box ignores accents (src/search.ts:41)
log: /home/user/project/.taro/reports/notes-list.log
done: empty and long-title states of the notes list, all checks green
```

The last line is `done: <one line>` only if every criterion and check passed; otherwise
`blocked: <what stops you, what you tried>`.
