# Trivial and low tickets

For the owner of a trivial or low ticket. It has no approval card and no independent review: build,
review yourself and deliver. Everything else is in `roles/owner.md`.

## Gates

- Ask only what `roles/owner.md` step 4 leaves open, before you build: usually nothing.

## Steps

1. **Build at once.** Set In Progress and write the code to the repository's conventions, committing as you go.
   If it is a bug: reproduce it end to end first: separate trigger from symptom, and compare with a path that works.
   The reproduction becomes the regression test: it must fail before the fix.
   If it is an investigation or a reopened round: write findings, not code (`roles/owner.md`), then step 2.
2. **Write the plan** before you deliver, with `taro ticket edit <ID> --plan` following `templates/plan.md`.
   Say what you did and why, with your question's answer: one line per section for trivial, one or two for low.
   If it is a low bug: give cause, fix and alternatives. The Accept card shows the plan.
3. **Review yourself.** Reread the whole diff against the ticket.
   Check every changed behaviour has a test that would fail if it regressed (empty, zero, maximum, ordering), and that no past escape recurs (`taro escapes`).
   Run the full checks; fix what you find.
   If the change is visible: take the screenshots and the user's-eyes pass (`reference/images.md`, Screenshots).
4. **Record the review** as below; its clean verdict brings `phases/delivery.md`.

If the work is bigger than its label (a second subsystem, a choice the user would make, contracts, money, auth or stored data):
raise the label, stop building and end the turn. The plugin sends that level's page; above low, approval comes first.

## Formats

```
REVIEW <time> — self-review of <base>..<branch>: <what you checked, what you fixed> — verdict: clean
```

```bash
taro ticket edit <ID> --remove-label complexity-<old> --add-label complexity-<new>
```
