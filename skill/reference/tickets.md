# Tickets

Every agent that reads or writes a ticket: look up a `taro ticket` command, a status or a record here.

## Gates

- Read and write tickets only with `taro`. Never edit ticket files or commit them.
- Pass text as single-quoted arguments. Never build shell code from user text.
- Take a new ticket's id from the `Created <ID>` line `ticket create` prints. Never invent one.
- Never go on without the tracker: the ticket is the record of the work (When a command fails).
- Never rewrite a record. Correct a wrong one with a CORRECTION record.

## Commands

`taro` finds the tracker from `$TARO_TRACKER`, the path in your brief.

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
| `--check-ac <n>` | ticks a criterion of a ticket that has a checklist | New tickets have none: their criteria are the plan's How I'll prove it. |
| `taro next <ID>` | prints the page for the ticket's current step, as the plugin sent it when the step started | It asks the running Paseo daemon. |
| `taro ticket hide <ID>` | takes a Cancelled ticket off the board, its parent's children and the lists | Refused with a reason while a child shows or a ticket depends on it. |
| `taro ticket unhide <ID>` | returns a hidden ticket | |
| `taro ticket list --hidden` | lists hidden tickets | |

## When a command fails

| Result | What to do |
| --- | --- |
| exit 1 | An error. If it is a wrong id or argument, such as a missing ticket: fix it yourself. Any other error, such as the tracker or its lock: the "anything else" row. |
| exit 2 | A usage mistake: read the usage it prints and fix the command (`view`, not `show`). |
| exit 3 | The ticket changed since your revision, and the message names the current one: view the ticket again, redo your edit on what is there now and pass the new revision. |
| `taro` not found | Run it by its full path: `"$TARO_SKILL/../bin/taro" ticket …`. |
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

If the ticket is trivial or low: it goes from Planning straight to In Progress with no approval card,
and its plan is written before delivery.

## Labels

| Label | Meaning |
| --- | --- |
| `investigation` | findings, no PR |
| `complexity-trivial`, `-low`, `-medium`, `-high` | the level, set by the owner |
| `shape` | writes a new project's `SPEC.md` |
| `spec-task` | one task of a `SPEC.md` |

## Records

Records are lines appended to the notes with `--append-notes`.

1. Run `date -u +%Y-%m-%dT%H:%MZ` at the moment you write the record and use its output as the time.
   Never type, estimate or carry over a time, nor a local time labelled Z: the board, Ticket tab and
   stats sort by these times. `taro ticket edit` refuses a record time or FINAL time more than two
   minutes after the host clock.
2. Start the record with its name and that time, then ` — `.
3. Keep it within its limit: cut rather than exceed it.
4. Start every line after the first lower-case. A line that starts with a record name reads as a
   record of its own, so quote an earlier record mid-line, never at a line's start.

| Record | Who writes it, and when | Line format |
| --- | --- | --- |
| DISPATCH-INTENT | manager, before it launches an owner | the ticket, a unique token, the intended branch |
| EXECUTION | owner at start: agent id, model, workspace id, machine (`hostname`), worktree path, branch, base SHA. `taro agent start` adds each subagent; `taro deliver` adds `pr:` and `review-head: <sha>` | `EXECUTION 2026-01-05T10:00Z — owner 3f6c2a1e-8b4d-4c7a-9e21-5d0b7f3a9c64 (claude/claude-sonnet-5-5), workspace wks_1, machine dev-1, worktree /home/user/wt, branch taro/sh-12, base 3f2a1b0` |
| APPROVAL | owner, when the user approves: the user's exact words, the time and what they approved (the plan) | `APPROVAL 2026-01-05T10:00Z — user: "Approve the plan for SH-12"` |
| | manager, for a `spec-task` | `APPROVAL 2026-01-05T10:00Z — by spec: the user accepted SH-3 (9c1d2e3)` |
| SPEC-AMENDED | owner, when the work changes a `SPEC.md` line: the line and why; make the same edit in the PR | `SPEC-AMENDED 2026-01-05T10:00Z — "export as CSV" now "export as CSV or JSON": the user asked for JSON` |
| MILESTONE | owner: one line of at most about 150 characters, what happened and what's next. Before a long command: its log path and expected duration. Detail belongs in commits and the other records. | `MILESTONE 2026-10-13T14:02Z — Picker built (6cdd38a), checks green; next: review` |
| HANDOFF | owner, before compaction or stopping | `templates/handoff.md`, with its line limits |
| HOLD | manager: a Queued ticket kept waiting on purpose while a slot is free, with the reason. The plugin wakes nobody for it. | `HOLD 2026-01-05T10:00Z — exclusive rewrite SH-010 first` |
| RELEASE | manager: the hold's reason is gone, and the ticket is queued like any other again | `RELEASE 2026-01-05T12:00Z — SH-010 merged` |
| RULING | owner, after approval: a call made inside the approved goal instead of asking. FINAL's Rulings lists them. | `RULING 2026-01-05T10:00Z — <decision> — <why> — <cost if wrong>` |
| REVIEW | owner, after a review; one record may cover several rounds | REVIEW, below |
| EVIDENCE | owner, before FINAL: what the user sees before Accept. The newest one counts. | EVIDENCE, below |
| PR-TEMPLATE | owner: why the default pull-request body (`templates/pull-request.md`) does not fit this PR. It clears the plugin's warning. | `PR-TEMPLATE 2026-01-05T10:00Z — CONTRIBUTING.md asks for a changelog entry as the body` |
| FOLLOW-UP | owner: a change the user asked for after delivery, naming its commit. Their Accept covers that commit only. | `FOLLOW-UP 2026-01-05T10:00Z — head 1f2e3d4: rows open on press` |
| FINAL | owner, with `--final-summary`: What changed (at most 5 bullets, the first the ticket's one-line result), How it was verified (at most 3, the review among them), Limitations (at most 3), Rulings when there are any (at most 5: the costliest, then `N more in the ticket`), then the revision line. Leave the evidence per criterion to EVIDENCE. | `templates/final.md`, ending `Revision: <sha> on <branch> · PR: <URL or none>` |
| ACCEPTANCE | the plugin on the routine path; an owner only after an Accept hand-off. The user's words, the time, the accepted revision and PR, then the merge result once, after the prose, as one fixed field the board reads: `merge: merged <merge commit or old → new>`, `merge: not merged — <reason>` or `merge: none` (nothing to merge, such as an investigation). If a merged PR's base branch in the main checkout could not fast-forward: say `local <base> not updated: <reason>`. | `ACCEPTANCE 2026-01-06T09:00Z — user: "I accept SH-012." Accepted 3f2a…, PR https://github.com/o/r/pull/42; merge: merged 9c1d…` |
| NOT-MERGED | the plugin on the routine path; an owner only after an Accept hand-off. Only for a local-branch merge not made because of the main checkout (dirty, or on another branch), or a pull request GitHub would not merge with the project's merge method: the reason in one short line the user reads on the card, and what they do first. It ends the "merging" state and puts the card back in Needs you. | `NOT-MERGED 2026-01-06T09:00Z — commit or discard src/app.ts in the main checkout, then Accept again` |
| ESCAPE | the owner of a later ticket that fixes a defect a delivered ticket shipped: what escaped, the fixing ticket, and the check that should have caught it (coverage map, alignment, placeholder text, a test, a review area) | `ESCAPE 2026-01-06T09:00Z — children listed as "Unknown"; fixed by NA-14; missed by: coverage map (no screenshot had children)` |
| CORRECTION | anyone, to fix an earlier record without rewriting it: which record, what was wrong, what is right | CORRECTION, below |

### REVIEW

- First line: the reviewer (or self-review) and range, the latest review's bottom line in quotes, each
  finding answered (fixed, or rejected with the reason), and what was re-checked (fix check or full
  re-review, with its range).
- For an independent review, one `findings:` line per author model of the reviewed code, named by the
  model id in that author's EXECUTION record. Count valid findings at the owner's grade, and only
  those first raised in the rounds this record covers (the new F-numbers), so no finding counts twice.
- Last line: `verdict: clean` when nothing is left to fix, else `verdict: findings`. The round's
  newest clean one brings the delivery page (`phases/review.md`).

```
REVIEW 2026-01-05T10:00Z — reviewer (Opus) over main..taro/na-12, fix check over 3f2a1b0..9c8d7e6 ("the fixes hold, and the approach is sound"): F1 fixed in 4d5e6f7, F2 rejected (the cache is per user: notes-cache.ts:40), F3 fixed in 8a9b0c1 (re-graded low)
findings: claude-sonnet-5-5 — high 0, medium 1, low 1
verdict: clean
```

### EVIDENCE

One fact per line, the label in any case, the separator ` — ` (` -- ` and ` - ` also work). Accept is
refused until the record is complete.

| Line | Holds | Required |
| --- | --- | --- |
| `check: <command> — <result>` | a check and its result; one or more | always |
| `review: <outcome>` | the review's outcome | for a change |
| `ux: <the user's-eyes result>` | the result of your user's-eyes pass, per changed screen (`reference/images.md`, Screenshots) | whenever there are screenshots |
| `coverage: <section or state> — <screenshot file>[, <file>…]` | one per section or state the diff renders, changes, moves or re-wraps, each naming screenshots of this record | whenever there are screenshots |
| `screenshot: <file name> — <caption>` | a bare file name in `$TARO_EVIDENCE/<ID>/`, then its caption (`reference/images.md`) | for a change that draws anything |
| `screenshots: none — nothing drawn: <why>` | instead of screenshots, when nothing is drawn | for a change that draws nothing |

An investigation needs only a `check:` line.

```
EVIDENCE 2026-01-05T10:00Z — before FINAL
check: npm test — 37 files, 360 passed
review: one independent round (Opus) — 2 findings (1 high, 1 medium), fixed; fix check by the same reviewer — pass
ux: list rows: titles and dates start at one x on both; no placeholder text; own pass fixed a clipped Save button; reviewer agrees
coverage: notes list, 40 notes with long titles — notes-list-desktop.png, notes-list-phone.png
coverage: empty list — notes-empty-phone.png
screenshot: notes-list-desktop.png — the list on a wide screen
screenshot: notes-list-phone.png — the same on a phone
screenshot: notes-empty-phone.png — no notes yet, on a phone
```

If `$TARO_EVIDENCE` is unset: it is `$PASEO_HOME/plugin-data/taro/evidence/<project>`, and
`~/.paseo/…` without `PASEO_HOME`.

### CORRECTION

```
CORRECTION 2026-01-06T09:30Z — future-dated times; actual times from the tracker commits:
- REVIEW stamped 2026-01-06T10:40Z, written 09:43Z
```

## Records the plugin writes

Never write these. `taro ticket edit` refuses an agent's ACCEPTED or ACCEPT-HANDOFF, and an agent's
ACCEPTANCE or Done before an Accept hand-off.

| Record | What it means | What you do |
| --- | --- | --- |
| PAUSE-REQUESTED | The user pressed Park. The ticket keeps its status. | Owner: a message tells you; write a HANDOFF, and you are archived. |
| HOLD "parked by the user" (older tickets: "paused by the user") | The park took effect. A Queued ticket nobody started is held at once, "before it started". An Awaiting acceptance ticket is held at once, its owner and PR untouched. | Manager: leave it until the user resumes it. |
| RELEASE "resumed by the user" | The user pressed Resume. A fresh owner starts in the same worktree, at once or, as "queued to resume", when a slot frees. | Manager: nothing. |
| RELEASE "back in the queue" | A ticket parked before it started was resumed. | Manager: dispatch it like any Queued ticket. |
| your HOLD again | A ticket you held before it was parked was resumed, and gets your HOLD back. | Manager: RELEASE it if the reason is gone. |
| RESUMED | A slot freed for a ticket queued to resume; a fresh owner started. | Owner: go on from the latest HANDOFF, or the latest MILESTONE without one. |
| SCOPE-CHANGE | The user pressed Change spec… on a Queued ticket with no owner; it holds their words. | Manager: rewrite the Description to match. |
| QUEUE-WAKE, QUEUE-ALERT, QUEUE-RESTART | The plugin woke the manager for a queued ticket, alerted the user, or restarted the manager. | Nothing. |
| OWNER-STARTED | An owner's first turn started on a Queued ticket, and the same write set Planning. A ticket already past Queued keeps its status. | Nothing. |
| DELIVERY-ENDED | The owner asked a blocking question while its ticket awaited acceptance, and the same write set In Progress. | Owner: once it is answered, deliver again (`phases/delivery.md`). |
| ANSWER | The user answered a decision. | Act on the answer. |
| NO-PLAN | An owner's turn ended with commits on its branch and no plan on the ticket. A ticket rated trivial or low, by its highest `complexity-` label, is never flagged. | Owner: stop, write the plan and ask `scope-approval` before building on. |
| NO-APPROVAL | The same, with a plan this round has not approved: no APPROVAL and no Approve on `scope-approval` since the latest REOPENED, nor on a child's parent. | Owner: stop, ask, wait. |
| APPROVAL-REPEATED, BLOCKING-AFTER-APPROVAL | An owner or its subagent asked after approval without `surprise:` (`reference/formats.md`); the record says what the plugin did with the question. | Owner: decide inside the approved goal (`roles/owner.md`, "After approval"). |
| ACCEPTED | The user pressed Accept, on a card that says it merges. | Nothing until the plugin hands you the Accept (`phases/accept.md`). |
| ACCEPT-HANDOFF | The plugin's merge stopped on something that needs an owner: who took over and why (the owner, or a fresh owner when the owner had been idle 5 minutes or more), then what it found. | Owner: follow `phases/accept.md`, then write ACCEPTANCE or NOT-MERGED. |
