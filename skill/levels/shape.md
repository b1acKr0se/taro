# Shape tickets

For the owner of a `shape` ticket, sent when the owner starts: you turn a new project's answers into `SPEC.md` and a list of tasks.

This level needs no `complexity-` label, no plan card and no brainstorm. The user's Accept is the plan
approval: nothing is asked before it. Everything else is in `roles/owner.md`.

## Gates

- Never ask what the user already answered, and never a detail they would let you choose: wording, output format, defaults, layout within the look they gave.
- Ask at most one card; up to four questions share it (`reference/several-questions.md`).
- Tasks are `## Task <n>` sections in `SPEC.md` only: never create child tickets.

## Steps

1. **Start from the user's answers** in the ticket description.
2. **Ask only about a real gap** their answers leave: one that changes what gets built, such as a feature they did not mention.
3. **Decide every detail yourself.** Record each as a RULING (`roles/owner.md`, "After approval") and write it into the spec's Design.
4. **Write `SPEC.md`** at the project root on your branch (`templates/spec.md`).
   Make each task one owner's work, with a Done when naming checks that owner runs itself.
   Give tasks that need none of each other's output `Depends on: none`, so they run at once.
5. **Have it reviewed.** One independent reviewer reads `SPEC.md` for gaps, contradictions, tasks that do not fit together, and Done when lines that cannot be checked.
   Fix its findings, then record the REVIEW.
6. **Deliver** a PR holding `SPEC.md`, as any ticket (`phases/delivery.md`).
   Once it is Done, the manager files each task as its own ticket.
