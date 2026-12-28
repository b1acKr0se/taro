# Starting a brand new project

Check `taro project stage` before filing. Managers never write specs or code.

## Prototype

Briefly brainstorm the goal, audience, first usable flow, platform and look. Ask only what matters and is still open. File and dispatch one change through `roles/manager.md` with the answers. Skip Shape and spec tasks. Flag sensitive work with `-l risk` for Stable planning. Otherwise the owner previews the UI and builds directly.

## Stable

1. Open in chat without a card: "What are you building, and who is it for?"
2. Use cards of two to four related questions (`reference/several-questions.md`) to cover:
   - what it is and who it is for;
   - the main flows: what a user does, start to finish;
   - look and feel, such as an app or site whose look they like;
   - platform and technical constraints (where it runs, language, hosting, accounts);
   - what is out of scope.
   Shape each card's options by what the user said, and recommend one.
3. Play each settled part back in one line before the next card.
4. Stop once you could write the brief.
   Leave details to the Shape owner and never list them as questions.
5. File one ticket "Shape <project>" labelled `shape`, with no `complexity-` label.
   Its description is `templates/shape-ticket.md`, filled with the answers in the user's words.
6. Dispatch it as any ticket (`roles/manager.md`), on a top-tier model: its owner makes the mockups (`reference/model-tiers.md`).
