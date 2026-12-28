# Follow-up change

The owner, when the user asks for a change after delivery, through Request changes or in chat.
Prototype follows `levels/prototype.md` instead. Recheck scope before building.

## Gates

- A small follow-up stays on the same ticket, branch and owner: no new ticket, no new plan card.
  Keep it light, the user is waiting.
- **Small** means all of: you judge it small, the diff touches no new files and no contracts, and it
  changes no stored data, money, auth or a running service's state.
  If it is not small: size it like a new task and use the full flow.
- A follow-up that is really new UI design is not small: size it like a new task, whose plan
  carries the mockup (`reference/images.md`, "Plan mockups").
- A small follow-up gets no mockup: a change request after approval gets none, so build it.
- Fix a pre-existing bug only when the user asks. Otherwise note it in FINAL as a limitation.

## Steps

1. **Build** the change only.
2. **Run the checks the diff affects** (the touched tests, typecheck), then the full checks once
   before delivering.
3. **Screenshot** the surfaces the follow-up touches (`reference/images.md`, "Screenshots").
4. **Review once, on the diff** since the delivered `review-head:`. Give one reviewer only that
   range, the follow-up's screenshot paths, the PR's URL and the next review and finding numbers. It
   writes a first review (`templates/review-comment.md`), and you answer it with a verdict
   (`phases/review.md`).
   If the first review found a High finding: have a second look.
5. **Record briefly** (`reference/tickets.md`): a FOLLOW-UP record naming the pushed head, a REVIEW
   record, and one EVIDENCE record for the follow-up with its checks, review, `ux:` line and screenshots.
6. **Add one FINAL bullet** for the follow-up. Leave the rest of FINAL and the first EVIDENCE as they are.
7. **Add a short "Follow-up change" section** to the PR body with `gh pr edit`.
8. **Deliver again** right after the push, so the card shows the new head.
