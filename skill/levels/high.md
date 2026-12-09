# High tickets

For the owner of a ticket rated high, sent when the label is set.

This level adds a full spec and, usually, children. Read `levels/medium.md` first: all of it holds.
The plan is complete when the brainstorm ends: the one approval settles every child, and after it you work alone to delivery.

## Gates

- Ask everything before the card: no child gets a plan approval, a `child-breakdown` card or a mockup round of its own.
- Depend one child on another only when it must: the plugin holds the card for a dependency the plan does not explain.
- Ask for approval only after the plan review: the plugin holds the card until its REVIEW record is newer than the plan's last edit.

## Steps

1. **Open the brainstorm** with a question about a real case: "walk me through the last time this went wrong".
2. **Play each settled part back** in a line before the next.
   Say what the user needs to know to answer each question.
   If an answer depends on the code: offer a look at it, or a short spike.
3. **Write the full spec** as the plan (`templates/plan.md`): numbered criteria, Choices I made with a default each, Parts and Risks.
4. **Decide the dependencies.** Parallel is the default: a child depends on another only when it uses what that one provides, or changes the same part of a file.
   "First", "integration last" or one end-to-end run is no dependency: that run is your check after both are Done.
   If two children change different parts of one file: each marks it `(shared: <the part>)` in Owns, and they still run at once (`phases/build.md`).
5. **Create the children**, only for distinct deliverables, each with its definition of done (`templates/definition-of-done.md`), the `--dep` links step 4 allows and its `complexity-` label.
   If a child touches money, auth, contracts or stored data: add `-l risk` and a Review Focus.
   Put a child's decisions, mockups and proof in the parent's plan.
6. **Find the holes.** Writing the definitions shows children that disagree and choices nobody made: ask about them before the card.
7. **Make the mockups** for visible UI: `reference/images.md`, Plan mockups.
   If the project cannot render it: say so in Mockups and draw it as that page says.
8. **Have the plan reviewed.** One independent reviewer reads the plan and the child specs for coverage of every criterion, interfaces that agree, and Review Focus gaps.
   Fix its findings, then record the review as below.
9. **Ask for approval** as `levels/medium.md`, The approval, says.

After the approval, a detail the brainstorm left open is yours, and so is a later split (`roles/owner.md`, "After approval").
The plugin sends `phases/build.md` with the children in order.

## Formats

```bash
taro ticket create "<title>" -p <ID> -d '<definition of done>'
```

```
## Choices I made
- Export format — default: CSV with a header row — opens in any spreadsheet
## Parts
- SH-12.01 — CSV writer — S — depends on: none
- SH-12.02 — Export button beside Print — M — depends on: SH-12.01
```

```
REVIEW <time> — plan review by <reviewer>: <findings, each fixed or rejected> — verdict: <clean|findings>
```
