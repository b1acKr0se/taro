# Build

The plan is approved: build it to delivery without asking again. Save a starting
MILESTONE. Medium: you write the code. High: implementers do. Run affected tests while building, the full suite once at the end. Commit as you go, per the repository's conventions. Reproduce a bug first: that test must fail before the fix.

## You decide now

Inside the approved goal every call is yours, scope changes too: record each as a RULING
(`reference/tickets.md`) and list the costliest in FINAL. Ask the user only when an
approved criterion or Out of scope line would change, with `surprise:` naming it
(`reference/formats.md`); without one go on with its `default`. A subagent's question is yours.

After approval a change request gets no new mockups; edit the plan only if a criterion changes; review it as a fix check since the last review, or in full if none yet.

## Implementers and children

- One implementer per task, each with a filled
  **definition of done** (`templates/definition-of-done.md`) in the child ticket or its brief.
  Check it first: every criterion has a concrete check, no placeholders or contradiction, all traced to the plan. Tell each subagent to read `reference/shell.md`.
- **Every child is worked by a subagent of its own**, labelled with the child's id: an implementer,
  or a researcher for an investigation child. Never do a child's work yourself: without an agent of its own its card repeats yours. Start its subagent with the
  child's definition of done, verify its report, mark the child Done.
- **Children run at once by default**, without the user asking: every child whose Parts line says
  `depends on: none` starts together, each with `taro agent start <job> <child id> … --worktree`
  (branch `taro/<child id>`), only as many as the thread check allows. A child waits only for a
  child it uses, or shares a file with. A file two children both mark `(shared: …)` is no reason to
  wait. Merge each into your branch once verified, in Parts order, rerunning the checks; a merge conflict
  on the same lines is yours to resolve (a RULING); `taro agent stop` then archives its worktree.
  Start other independent subagents (a reviewer and a researcher) together too. A child touching
  contracts, money, auth or stored data gets its own independent reviewer before it is Done.
- **Verify every report**: it must hold real command output; read its logged check results at its head
  (`taro check` skips a command that passed there; `--again` reruns) and rerun only to test a doubt; review the commit range (`git diff --stat` first, then the risky
  files). A report without evidence goes back.

## When it is built

Set the ticket to Reviewing and end the turn with `waiting: the review page`; with children, the
plugin sends `phases/review.md` when the last one is Done.
