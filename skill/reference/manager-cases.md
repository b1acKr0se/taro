# Manager cases

For the manager: a reopened ticket, and a brand new project with its spec tasks. Everything else is in `roles/manager.md`.

## Reopened tickets

When the user reopens a Done ticket, the plugin sets it Queued, appends a REOPENED record (their
words, the round, the past owners) and tells you the round.

1. Dispatch it like any other Queued ticket (cap, threads), with a new DISPATCH-INTENT and the
   owner's model from the Kind line.
2. Use branch `taro/<id-lowercase>-<n>` and worktree slug `<id-lowercase>-<n>`, `n` being the round.
3. Write in the brief that the REOPENED record is the user's words for this round, which verifies the
   delivered work and changes no code.
4. List the past owners' ids in the brief, each to be read with `paseo logs <id> > <file>` and
   searched for what the ticket lacks, never read whole.

A ROUND-CLOSED record: the ticket is Done again with nothing merged from that round, so never
dispatch it or merge its branch; a later Reopen starts the next round.

## A brand new project

When the plugin sends the new-project message, or the user asks to shape a project, follow
`reference/new-project.md`. Prototype starts with a change. In Stable the Shape ticket's owner writes `SPEC.md`; the user's Accept is the one
approval of the whole spec. When a `shape` ticket is Done (the plugin's Done message says so):

1. Read `SPEC.md` on the base branch.
   If `SPEC.md` is not on the base branch: tell the user and file nothing.
2. Create one `spec-task` ticket per `## Task <n>`, with `--dep` from its `Depends on:` line and a
   brief naming `SPEC.md §Task <n>`.
3. Append the approval to each with `taro ticket edit <ID> --append-notes`, then dispatch as usual:
   ```
   APPROVAL <time> — by spec: the user accepted <shape id> (<sha>)
   ```
4. Say once that each task waits for the user's Accept when it is delivered.

When the user gives feedback, at any time, say in one line which of these you did:
- message the running owner of the task;
- file a new ticket, or reopen one;
- for a change to the spec: file a small ticket, append a SPEC-AMENDED record to it and message the
  owners of affected tasks.
