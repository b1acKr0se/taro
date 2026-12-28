# Record formats

For the owner: the formats of REVIEW, EVIDENCE and CORRECTION, and what each record the plugin writes means. The rest of the records are in `reference/tickets.md`, Records.

## REVIEW

- First line: the reviewer (or self-review) and range, the latest review's bottom line in quotes (the
  words after `Overall:` or `Overall now:`), each finding answered (fixed, or rejected with the
  reason), and what was re-checked (fix check or full re-review, with its range).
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

## EVIDENCE

One fact per line, the label in any case, the separator ` — ` (` -- ` and ` - ` also work). Accept is refused until the record is complete. Prototype needs only a fresh `check:` and result per delivery. Show screenshots during development (`levels/prototype.md`). The table describes Stable.

| Line | Holds | Required |
| --- | --- | --- |
| `check: <command> — <result>` | a check and its result; one or more | always |
| `review: <outcome>` | the review's outcome | for a change |
| `ux: <the user's-eyes result>` | the result of your user's-eyes pass, per changed screen (`reference/images.md`, Screenshots) | whenever there are screenshots |
| `coverage: <section or state> — <screenshot file>[, <file>…]` | one per entry of the coverage map (`reference/images.md`, Screenshots), naming screenshots of this record | whenever there are screenshots |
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

## CORRECTION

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
| HOLD "parked by the user" | The park took effect: at once for a Queued ticket nobody started ("before it started") or one Awaiting acceptance, its owner and PR untouched. | Manager: leave it until the user resumes it. |
| RELEASE "resumed by the user" | The user pressed Resume. A fresh owner starts in the same worktree, at once or, as "queued to resume", when a slot frees. | Manager: nothing. |
| RELEASE "back in the queue" | A ticket parked before it started was resumed. | Manager: dispatch it like any Queued ticket. |
| your HOLD again | A ticket you held before it was parked was resumed, and gets your HOLD back. | Manager: RELEASE it if the reason is gone. |
| RESUMED | A slot freed for a ticket queued to resume; a fresh owner started. | Owner: go on from the latest HANDOFF, or the latest MILESTONE without one. |
| SCOPE-CHANGE | The user pressed Change spec… on a Queued ticket with no owner; it holds their words. | Manager: rewrite the Description to match. |
| QUEUE-WAKE, QUEUE-ALERT, QUEUE-RESTART | The plugin woke the manager for a queued ticket, alerted the user, or restarted the manager. | Nothing. |
| OWNER-STARTED | An owner's first turn started; a Queued ticket became Planning. | Nothing. |
| DELIVERY-ENDED | The owner asked a blocking question while awaiting acceptance; the ticket went back to In Progress. | Owner: once it is answered, deliver again (`phases/delivery.md`). |
| ANSWER | The user answered a decision. | Act on the answer. |
| NO-PLAN | An owner's turn above low ended with commits on its branch and no plan on the ticket. | Owner: stop, write the plan and ask `scope-approval` before building on. |
| NO-APPROVAL | The same, with a plan this round has not approved: no APPROVAL and no Approve on `scope-approval` since the latest REOPENED, nor on a child's parent. | Owner: stop, ask, wait. |
| APPROVAL-REPEATED, BLOCKING-AFTER-APPROVAL | An owner or its subagent asked after approval without `surprise:`; the record says what the plugin did. | Owner: decide inside the approved goal (`roles/owner.md`, "After approval"). |
| ACCEPTED | The user pressed Accept, on a card that says it merges. | Nothing until the plugin hands you the Accept (`phases/accept.md`). |
| ACCEPT-HANDOFF | The plugin's merge stopped on something that needs an owner: who took over and why, then what it found. | Owner: follow `phases/accept.md`, then write ACCEPTANCE or NOT-MERGED. |
