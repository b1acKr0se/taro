# Build

For the owner, once the plan is approved: build it, then hand it to review.

## Gates

- Never ask the user again to go on: the approval covers the whole build.
- Never do a child's work yourself: without an agent of its own, its card repeats yours.
- Calls inside the approved goal are yours, scope changes too: `roles/owner.md`, After approval.

## Steps

1. Save a MILESTONE that the build has started (`roles/owner.md`).
2. Build. Medium: you write the code. High: implementers do, one per task or child.
   - Work to the definition of done (`templates/definition-of-done.md`): a bug's test fails before the fix.
   - Run the affected tests while building and the full suite once at the end.
   - Commit as you go, following the repository's conventions.
   - If a subagent asks a question: answer it yourself.
   - If the user asks for a change: it gets no new mockup (`reference/images.md`, Plan mockups).
   - If a change alters a criterion: edit the plan, then review it as a fix check since the last plan review, or in full when there was none.
3. Give each implementer a filled definition of done (`templates/definition-of-done.md`) in its child ticket or its brief.
   - Check it first: every criterion has a concrete check, nothing is a placeholder or contradicts, and all of it traces to the plan.
   - Tell each subagent to read `reference/shell.md`.
4. Start one subagent for each child, labelled with the child's id: an implementer, or a researcher for an investigation child (`reference/paseo.md`).
   - Children run at once by default, without the user asking. Every child whose Parts line says `depends on: none` starts together, each with `taro agent start <job> <child id> … --worktree` on branch `taro/<child id>`, only as many as the thread check allows.
   - A child waits only for a child it uses, or shares a file with. A file two children both mark `(shared: …)` is no reason to wait.
   - Start other independent subagents, such as a reviewer and a researcher, together too.
5. Verify every report before you accept it.
   - It holds real command output. A report without evidence goes back.
   - Read its logged check results at its head: `taro check` skips a command that passed there, and `--again` reruns it. Rerun only to test a doubt.
   - Review its commit range: `git diff --stat` first, then the risky files.
   - If a child touches contracts, money, auth or stored data: it gets its own independent reviewer before it is Done.
6. Merge each into your branch once verified, in Parts order, rerunning the checks. Then mark the child Done and run `taro agent stop`, which archives its worktree.
   - If a merge conflicts: a merge conflict on the same lines is yours to resolve; record it as a RULING.
7. Set the ticket to Reviewing and end the turn with `waiting: the review page`.
   - If the ticket has children: the plugin sends `phases/review.md` once the last one is Done.
