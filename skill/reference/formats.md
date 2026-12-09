# Formats the plugin reads

Every agent reads this page before its first turn ends; an owner, again before any question.

## Gates

- End every turn with a status line, and ask the user only in a decision block: the plugin reads nothing else.
- Owners: keep one question open at a time, and ask the next in a later turn, after the user answers: the plugin holds back a second.
- After the plan's approval, a question without `surprise:`, a subagent's blocking one too, is yours to decide: go on with its `default`. The plugin holds one without a default and tells you (`roles/owner.md`, "After approval").
- Never ask for acceptance or a merge in a decision block: the plugin shows Accept on a delivered ticket and refuses such a question (`phases/accept.md`).

## Status line

```
<state>: <one short line>
```

| State | When | Example |
| --- | --- | --- |
| `working` | Mid-task; only the turn ended. Avoid it: the plugin nudges you. | `working: tests half written` |
| `waiting` | On something outside yourself: the user, a subagent, a command, the plugin's next page. Say what. | `waiting: implementer SH-012.2 building the API` |
| `blocked` | Someone else must clear an obstacle. Say what and who. | `blocked: needs a DATABASE_URL for integration tests` |
| `done` | Your job, or this phase of it, is finished. | `done: PR https://github.com/o/r/pull/42 ready for acceptance` |
| `failed` | You could not do it and stopped. Say why. | `failed: the reproduction needs hardware we do not have` |

A question ends its turn with the decision block, then `waiting: <what you asked>`.

## Decision block

One fenced block named exactly `decision`, in YAML, never JSON, with a recommendation and its reason. The plugin shows it as a card; a button sends its `prompt` back to you as the user's words.

````
```decision
id: fee-storage            # unique within the ticket; reuse it to replace the decision
question: Store fees per trade or aggregate hourly?
why: Hourly loses per-trade audit; per-trade grows the collection about 40×
blocking: false
options:
  - label: Per trade
    prompt: Store fees per trade
    consequence: full audit, larger storage
  - label: Hourly
    prompt: Aggregate fees hourly
    consequence: small, no per-trade audit
recommended: Per trade
reason: audits need it; storage is cheap at current volume
default: Per trade         # what you do if the user does not answer
surprise: Out of scope says "no schema change"
```
````

| Key | Rule |
| --- | --- |
| `question:` | Stands alone on the card in about three lines at most. Never write "three options" or "see above". |
| `blocking:` | Set `true` only for a real gate; it stops you until answered: every owner question before the plan's approval (the plugin makes it so), the plan approval, anything destructive, a surprise after approval. With `false`, go on with `default` at once. |
| `options:` | Each `label` is a few words that answer the question, with no `…`. Never offer an option that only means "type something else" (Other, Change…): every card has a text box. |
| `surprise:` | After the round's approval only: the approved criterion or Out of scope line the answer would change. |
| `images:` | Pictures under an option, one `file — caption` per line: `reference/images.md`. |

A long value may be a YAML block scalar: `why: |` keeps its lines, `why: >` joins them.

To ask something else, withdraw the open question in the same message:

````
```decision
id: fee-storage
status: withdrawn
```
````

- Only the card's answer or your withdrawal closes a question. When the user answers in words in your tab, withdraw it.
- Before the plan's approval, two to four independent questions may share one card: `reference/several-questions.md`.

## Presets

| id | Options | Recommend |
| --- | --- | --- |
| `scope-approval` | Approve · Split into children (when proposed) | Approve; the question is `Approve the plan for <ID>?` |
| `child-breakdown` | Approve · Fewer children | Approve; after approval, only when the scope changes, with `surprise:` |
| `review-dispute` | Apply the fix · Accept as a limitation | After approval, a RULING instead, with limitations in FINAL; asked only with `surprise:` |
