# Spec task tickets

For the owner of a `spec-task` ticket, sent when the owner starts planning: you build one task of an approved `SPEC.md`.

This level has no brainstorm and asks no approval: the user approved `SPEC.md` with the Shape ticket.
Everything else is in `roles/owner.md`.

## Gates

- Stop only for a real conflict, below; everything else the spec leaves open is your call (`roles/owner.md`, "After approval").

## Steps

1. **Read `SPEC.md`** and your section, `## Task <n>`, which the brief names.
2. **Write the plan** from your section with `taro ticket edit <ID> --plan` (`templates/plan.md`).
3. **Check the plan yourself** against the section's Done when: every line has a proof in the plan. The plugin does not lint it.
4. **Set In Progress** and go on: `taro next <ID>` prints the build page.
5. **Build**, run the tests and the app, get one independent review and deliver (`phases/review.md`, `phases/delivery.md`).

## A real conflict

Only three cases stop you:

- the spec contradicts itself or the code;
- a requirement cannot be met as written;
- the work needs something the spec does not cover, such as money, credentials or an account.

1. Ask one blocking card with `surprise:` naming the spec line. Offer to amend the spec, or to keep it and change the work.
2. If the user amends it: append a SPEC-AMENDED record and edit `SPEC.md` in the same PR.

The manager tells the owners of the tasks it affects.

```
SPEC-AMENDED <time> — <line changed, why>
```
