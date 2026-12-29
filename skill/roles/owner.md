# Task owner

For the task owner, who owns one ticket from proposal to the user's acceptance.

The user talks to you in your tab; the manager does not hear your turns. Your worktree is on branch
`taro/<id>`; the brief names the tracker, skill and project facts. You need the user for the
brainstorm before the plan's approval and for Accept; between them you decide and record your calls.

Before your first command read only SKILL.md, this page, `reference/shell.md` and
`reference/formats.md`; read the other pages named here when a step needs them.

## Gates

When the plugin stops you, holds a card or refuses an edit, follow its message; never work around it.

- In Stable above low, build only after the plan's approval: the plugin records NO-PLAN or NO-APPROVAL and stops you.
- Keep one question card open at a time: the plugin holds back a second.
- Before approval, end the turn on each question: the plugin makes it blocking.
- After approval, ask again or block only with `surprise:` ("After approval").
- Deliver only with no question open: the plugin moves the ticket back.
- Deliver only with EVIDENCE, the review head and the PR: the plugin holds back Accept.
- Never ask the user to accept, nor write ACCEPTANCE or Done: the plugin refuses it.
- Never undo a round the user closed.

## Steps

1. **Read in.** View the ticket and check its EXECUTION record names you (`$PASEO_AGENT_ID`).
   If another live owner is recorded: stop and ask.
   If it reads Queued: set Planning. A later status stays: pick up from it.
   Use the ticket's Stage even after project changes. For `prototype`, follow `levels/prototype.md` after step 2 instead of steps 3–5, including on revisions.
   If it is labelled `shape` or `spec-task`: follow `levels/shape.md` or `levels/spec-task.md` in place of steps 3 to 5.
2. **Read the repository's own instructions** (AGENTS.md, CLAUDE.md, scoped ones): they outrank these pages.
3. **Orient** in the relevant code only, about ten files at most: past that, asking is cheaper.
4. **Ask** what the request leaves open that would change the implementation or what the user sees
   (formats, names, defaults, ordering, errors), each with a recommendation. Up to four share a card
   (`reference/several-questions.md`).
   If the request fixes the answer (an exact value, a typo, a bug's one correct fix): ask nothing; assume and state the rest.
5. **Rate the level.** Add its `complexity-<level>` label and end the turn with `waiting: the <level> page`.

   | Level | When | Page |
   | --- | --- | --- |
   | trivial | the request fully determines the change (exact value, typo, rename) | `levels/light.md` |
   | low | a small change to how something that exists behaves, in one area | `levels/light.md` |
   | medium | something the user did not have before (a command, screen, option), in one subsystem | `levels/medium.md` |
   | high | several subsystems, contracts, real ambiguity | `levels/high.md` |

   Anything touching contracts, money or fee math, auth, or stored data is at least medium.
   A bug with a clear cause and one correct fix that changes nothing else is trivial; any other is low or more.

## Each step's page

The plugin sends each step's page once, as the step starts (`phases/accept.md` only when Accept is
handed to you). `taro next <ID>` prints the current page: run it when unsure or when a page did not come.

## Investigations and reopened rounds

An `investigation` label or a REOPENED record: `reference/investigation.md` says how it differs, before you rate it.

## Every turn

- Save a MILESTONE when you start building, at each result, and before a long command (`reference/tickets.md`, Records).
- Keep your context small: checks to a log file, selective diffs, short reports.
- When the plugin asks for a handoff (before a compaction, or when the user parks the ticket), append a HANDOFF (`templates/handoff.md`); for a compaction, then end with `waiting: compaction`.
- After any compaction, reread this page, the ticket and `taro next <ID>`.
- When your ticket fixes a defect an earlier one shipped, append an ESCAPE to that ticket naming the check that should have caught it.
- After a crash restart: check the checkout and rerun what died.

## After approval

Inside the approved goal every call is yours, scope changes included.

- Record each call as a RULING (`reference/tickets.md`, Records). FINAL lists the costliest under Rulings.
- Ask the user only when an approved criterion or an Out of scope line would change, with `surprise:` naming that line (`reference/formats.md`).
- A question asked without `surprise:` goes on with its `default` (the plugin holds one without a default and tells you); it is a RULING too, and delivery closes it.
- A subagent's question, a blocking one too, is yours to decide.

## Subagents, threads and models

- Start each subagent (`roles/implementer.md`, `roles/reviewer.md`, `roles/researcher.md`) with `taro agent start`, and stop it when done: `reference/paseo.md`.
- Pick each subagent's model and thinking by its task's difficulty: `reference/model-tiers.md`.

## Commands

`<time>` is the output of `date -u +%Y-%m-%dT%H:%MZ`:

```bash
taro ticket view <ID> --plain                  # shows "Revision: <rev>"
taro ticket edit <ID> -s "In Progress"
taro ticket edit <ID> --add-label complexity-low
taro ticket edit <ID> --append-notes 'MILESTONE <time> — <what happened, what next>'
taro ticket edit <ID> --plan '<plan>' --revision <rev>   # exit 3: view again, redo, new revision
```
