# Tickets

Every agent that reads or writes a ticket: look up a `taro ticket` command, a status or a record here.

## Gates

- Read and write tickets only with `taro`. Never edit ticket files or commit them.
- Pass text as single-quoted arguments. Never build shell code from user text.
- Take a new ticket's id from the `Created <ID>` line `ticket create` prints. Never invent one.
- Never go on without the tracker: the ticket is the record of the work (When a command fails).
- Never rewrite a record. Correct a wrong one with a CORRECTION record.

## Commands

```bash
taro ticket list --plain                      # or --json; filters: -s "In Progress", -l label, -p <parent>
taro ticket view SH-012 --plain               # or --json; shows "Revision: <rev>"
taro ticket search "login" --plain
taro ticket create "Fix login redirect" -d "<two-part brief>" [-l investigation] [-p SH-010] [--dep SH-011]
taro ticket edit SH-012 -s "Planning"
taro ticket edit SH-012 --plan "<plan>" --revision <rev>   # templates/plan.md; its How I'll prove it holds the criteria
taro ticket edit SH-012 --add-label complexity-medium
taro ticket edit SH-012 --append-notes "<record>" --plain
taro ticket edit SH-012 --dep SH-011 --remove-dep SH-009   # one id each, or comma-separated; --dep needs an existing ticket
taro ticket edit SH-012 --check-ac 1                # ticks criterion 1 on a ticket that has a checklist
taro ticket edit SH-012 --final-summary "<FINAL>" --revision <rev>   # templates/final.md; then taro deliver SH-012
taro ticket check                             # problems in any ticket file, bad dependencies included, one per line; exit 0 when clean
```

| Command or option | What it does | Note |
| --- | --- | --- |
| `--plan`, `--final-summary`, `-d`, `-t` | replace a whole field | Pass `--revision <rev>` from a `ticket view` you just ran. |
| `--append-notes`, labels, `-s`, `--check-ac` | add to the ticket | No revision needed. |
| `--append-notes` after a timeout | may have been written | View the ticket before you retry: appends are not deduplicated. |
| `taro next <ID>` | prints the page for the ticket's current step, as the plugin sent it when the step started | |
| `taro ticket hide <ID>` | takes a Cancelled ticket off the board, its parent's children and the lists; `unhide` returns it, `list --hidden` lists them | Refused with a reason while a child shows or a ticket depends on it. |

## When a command fails

| Result | What to do |
| --- | --- |
| exit 1 | A wrong id or argument, such as a missing ticket: fix it. Any other error: the last row. |
| exit 2 | A usage mistake: read the usage it prints and fix the command (`view`, not `show`). |
| exit 3 | The ticket changed since your revision, and the message names the current one: view the ticket again, redo your edit on what is there now and pass the new revision. |
| `taro` not found | Run `"$TARO_SKILL/../bin/taro" ticket …`. |
| anything else, or still failing | Stop and ask the user with a blocking decision, saying what you ran and what it printed. Do not build, commit or deliver until a ticket command works. |

## Statuses

`Queued → Planning → Ready → In Progress → Reviewing → Awaiting acceptance → Done`, plus `Blocked`
and `Cancelled`.

| Status | Who sets it | When |
| --- | --- | --- |
| Queued | manager | filed |
| Planning | plugin | the owner started: orienting, asking, proposing |
| Ready | owner | approved, waiting on dependencies |
| In Progress | owner | building |
| Reviewing | owner | built; review under way (a draft PR for pull-request delivery); brings the review page |
| Awaiting acceptance | owner | delivered; FINAL written |
| Done | owner | the user accepted, and it merged when Accept merges |
| Blocked | owner | an outside obstacle; record the resume phase and the action needed |
| Cancelled | owner or manager | the user dropped it |

A trivial or low ticket goes from Planning straight to In Progress (`levels/light.md`).

## Labels

| Label | Meaning |
| --- | --- |
| `investigation` | findings, no PR |
| `complexity-trivial`, `-low`, `-medium`, `-high` | the level, set by the owner |
| `shape` | writes a new project's `SPEC.md` |
| `spec-task` | one task of a `SPEC.md` |

## Records

Records are lines appended to the notes with `--append-notes`.

1. Take the time from `date -u +%Y-%m-%dT%H:%MZ`, run as you write the record. Never type, estimate or
   carry over a time, nor a local time labelled Z: the board sorts by them, and `taro ticket edit`
   refuses a record or FINAL time more than two minutes after the host clock.
2. Start the record with its name and that time, then ` — `. Keep it within its limit: cut rather than exceed it.
3. Start every line after the first lower-case: a line that starts with a record name reads as a
   record of its own, so quote an earlier record mid-line.

| Record | Who writes it, and when | Line format |
| --- | --- | --- |
| DISPATCH-INTENT | manager, before it launches an owner | the ticket, a unique token, the intended branch |
| EXECUTION | owner at start, as shown (machine from `hostname`). `taro agent start` adds each subagent; `taro deliver` adds `pr:` and `review-head: <sha>` | `EXECUTION 2026-01-05T10:00Z — owner 3f6c2a1e-8b4d-4c7a-9e21-5d0b7f3a9c64 (claude/claude-sonnet-5-5), workspace wks_1, machine dev-1, worktree /home/user/wt, branch taro/sh-12, base 3f2a1b0` |
| APPROVAL | owner, when the user approves: the user's exact words, the time and what they approved (the plan) | `APPROVAL 2026-01-05T10:00Z — user: "Approve the plan for SH-12"` |
| | manager, for a `spec-task` | `APPROVAL 2026-01-05T10:00Z — by spec: the user accepted SH-3 (9c1d2e3)` |
| SPEC-AMENDED | owner, when the work changes a `SPEC.md` line: the line and why; make the same edit in the PR | `SPEC-AMENDED 2026-01-05T10:00Z — "export as CSV" now "export as CSV or JSON": the user asked for JSON` |
| MILESTONE | owner: one line of at most about 150 characters, what happened and what's next; before a long command, its log path and expected duration | `MILESTONE 2026-10-13T14:02Z — Picker built (6cdd38a), checks green; next: review` |
| HANDOFF | owner, before compaction or stopping | `templates/handoff.md`, with its line limits |
| HOLD | manager: a Queued ticket kept waiting on purpose while a slot is free, with the reason | `HOLD 2026-01-05T10:00Z — exclusive rewrite SH-010 first` |
| RELEASE | manager: the hold's reason is gone | `RELEASE 2026-01-05T12:00Z — SH-010 merged` |
| RULING | owner, for a call after approval (`roles/owner.md`, "After approval") or any call in a `shape` ticket | `RULING 2026-01-05T10:00Z — <decision> — <why> — <cost if wrong>` |
| REVIEW | owner, after a review; one record may cover several rounds | `reference/records.md` |
| EVIDENCE | owner, before FINAL: what the user sees before Accept. The newest one counts. | `reference/records.md` |
| PR-TEMPLATE | owner: why the default pull-request body (`templates/pull-request.md`) does not fit; clears the plugin's warning | `PR-TEMPLATE 2026-01-05T10:00Z — CONTRIBUTING.md asks for a changelog entry as the body` |
| FOLLOW-UP | owner: a change the user asked for after delivery, naming its commit; their Accept covers that commit only | `FOLLOW-UP 2026-01-05T10:00Z — head 1f2e3d4: rows open on press` |
| FINAL | owner, with `--final-summary` | `templates/final.md`, ending `Revision: <sha> on <branch> · PR: <URL or none>` |
| ACCEPTANCE | the plugin; an owner only after an Accept hand-off (`phases/accept.md`). After the prose, once, the field the board reads: `merge: merged <merge commit or old → new>`, `merge: not merged — <reason>` or `merge: none` (nothing to merge) | `ACCEPTANCE 2026-01-06T09:00Z — user: "I accept SH-012." Accepted 3f2a…, PR https://github.com/o/r/pull/42; merge: merged 9c1d…` |
| NOT-MERGED | the plugin; an owner only in the cases `phases/accept.md` names | `NOT-MERGED 2026-01-06T09:00Z — commit or discard src/app.ts in the main checkout, then Accept again` |
| ESCAPE | the owner of a later ticket that fixes a defect a delivered ticket shipped: what escaped, the fixing ticket, the check that should have caught it | `ESCAPE 2026-01-06T09:00Z — children listed as "Unknown"; fixed by NA-14; missed by: coverage map (no screenshot had children)` |
| CORRECTION | anyone, to fix an earlier record without rewriting it: which record, what was wrong, what is right | `reference/records.md` |

REVIEW, EVIDENCE and CORRECTION have their formats, and the records the plugin writes their meanings, in `reference/records.md`; read it when you write one of those or meet one you do not know.
