# Shape tickets

For the owner of a `shape` ticket: you turn a new project's answers into `SPEC.md`, mockups of its screens and a list of tasks.
This level needs no `complexity-` label, plan card or brainstorm: the user's Accept is the plan approval, and nothing is asked before it. The rest is in `roles/owner.md`.

## Gates

- Never ask what the user already answered, and never a detail they would let you choose: wording, output format, defaults, layout within the look they gave.
- Ask at most one card; up to four questions share it (`reference/several-questions.md`).
- Tasks are `## Task <n>` sections in `SPEC.md` only: never create child tickets.

## Steps

1. **Start from the user's answers** in the ticket description.
2. **Ask only about a real gap** their answers leave: one that changes what gets built, such as a feature they did not mention.
   A look answer that leaves the style open is one: offer two looks of the main screen as option images (`reference/images.md`), built in HTML as step 4 says but kept only in `$TARO_EVIDENCE/<ID>/`, and recommend one.
3. **Decide every detail yourself.** Record each as a RULING (`reference/tickets.md`, Records) and write it into the spec's Design.
4. **Make the mockups** of each key screen, and the states a flow cannot do without (empty, signed out), on each device the project runs on (phone 390×844, desktop 1440×900), in each theme the spec has, with realistic content.
   Build them in HTML and CSS, captured to PNG by a headless browser, never a drawn picture: the tasks build to them.
   Keep the HTML and PNGs in `design/mockups/` at the project root, named `mockup-<screen>-<state>-<device>.png` (`-dark` added for a second theme), and copy the PNGs into `$TARO_EVIDENCE/<ID>/`.
   A project with no screens has none.
5. **Write `SPEC.md`** at the project root on your branch (`templates/spec.md`): Design links each screen to its mockups.
   Make each task one owner's work, with a Done when naming checks that owner runs itself.
6. **Plan the tasks wide**, so most run at once:
   - Task 1 defines what the others share: data shapes, interfaces, fixtures (sample data, fakes) standing in for the real parts, and the shared look (theme, app shell). Split it when it is more than one owner's work.
   - A task depends only on one whose output no fixture can replace: a screen builds on fixtures, not on the task making the real data.
   - A last task joins the parts and runs every flow end to end.
   - The longest chain is four tasks at most.
7. **Have it reviewed.** One independent reviewer reads `SPEC.md` and the mockups for gaps, contradictions, tasks that do not fit together, Done when lines that cannot be checked, and flows no mockup shows.
   It reports the longest chain and challenges every link a fixture could replace.
   Fix its findings, then record the REVIEW.
8. **Deliver** a PR holding `SPEC.md` and the mockups, as any ticket (`phases/delivery.md`).
   List each mockup as an EVIDENCE screenshot captioned with its screen, state and device, with the coverage and `ux:` lines (`reference/images.md`, Screenshots, step 8): the Accept card shows them.
   Once it is Done, the manager files each task as its own ticket.
