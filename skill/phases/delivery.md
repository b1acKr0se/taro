# Delivery

For the owner, once the review is clean: present the work so the user can accept it. The plugin's message above this page lists what the ticket still lacks for Accept; these steps supply each item.

## Gates

- Only the user's press of Accept accepts, never words in chat: never ask them to accept or merge (`phases/accept.md`).
- Never deliver with a question of yours open: the plugin takes the ticket back to In Progress.

## The branch

1. Run the final checks as `taro check -- <command>` on a clean tree. A command that passed at this commit is not rerun.
2. Deliver by pull request, if that is the project's delivery: push `taro/<id>` and open the PR once local checks pass. CI is not a gate.
   - If an independent review ran: the PR is already a draft; mark it ready now.
   - If it was a self-review: open the PR ready at once.
   - Write the title and body yourself, never from the commit: `gh pr create --title '<title>' --body-file <file>`, adding `--draft` before a review. Never use `--fill`: it copies a lone commit's message.
   - Default title: `<ID>: <outcome in user terms>`, usually the ticket title. Keep it to about 70 characters, with no Conventional Commit prefix.
   - Default body: `templates/pull-request.md`, kept neutral (SKILL.md rule 8).
   - If the repository has a PR template (`.github/pull_request_template.md`, or one under `.github/PULL_REQUEST_TEMPLATE/` or `docs/`): use it as the body instead.
   - If the repository's instructions (AGENTS.md, CLAUDE.md, CONTRIBUTING) give a title format: it replaces the default. If they forbid ticket IDs in titles: leave the ID out.
   - If the Accept card warns about the body (empty, a copied commit message, or missing the template's headings): fix the body. If the template truly does not fit, because of a repository rule: append `PR-TEMPLATE <time> — <why>` to the ticket. The warning never blocks Awaiting acceptance.
   - Before Awaiting acceptance, bring the body up to date with `gh pr edit --body-file`.
3. Deliver as a local branch otherwise: leave a clean branch that fast-forwards from the base branch.

## Screenshots

4. Use the screenshots from review; recapture any screen a fix changed: `reference/images.md`, Screenshots.

## The records

5. Close each question of yours: answered, or withdrawn when the user answered it in words or it no longer applies.
6. Record EVIDENCE: `reference/tickets.md`, EVIDENCE. When nothing is drawn, its `screenshots: none — nothing drawn:` line replaces the screenshots.
   - `taro deliver` offers your `taro check` results as `check:` lines; pass `--evidence-from-checks` to record them.
7. Write FINAL with `--final-summary`, from `templates/final.md`.
8. Run `taro deliver <ID>`. It records the PR and its head (your branch head for a local branch) as `review-head:`, the head Accept merges, fills FINAL's revision line and moves the ticket to **Awaiting acceptance**.
   - If Accept would refuse: it lists what is missing and writes nothing. Supply it and run it again.
9. End the delivering turn with `done: …` as its last line, never `waiting:`: the user accepts or requests changes from the card under your newest `done:` message.
   - `waiting: acceptance of <ID>` is only for a later reply while you await acceptance.

## After delivery

10. If the user says "build it" to an investigation Awaiting acceptance: set In Progress, drop the `investigation` label, plan children and ask `scope-approval`.
11. If the user presses Request changes: their words arrive as a message, and the plugin has already moved the ticket back to In Progress. If the ticket still reads Awaiting acceptance, the plugin's write failed: move it yourself.
    - A small change follows `reference/follow-up.md`. Size any other like a new task.
    - Return to Awaiting acceptance with a new review head.
    - Words that only ask a question: answer them. When nothing needs to change, deliver again as it was.
    - Either way, the turn that delivers again ends with `done: …`.
12. If the user chats instead: the ticket and its card stay.
    - Words that need a change: move the ticket to In Progress first, then deliver again. A small change follows `reference/follow-up.md`.
    - Any other words, "I merged it" or "looks good" included: answer or verify what they ask, and end with `waiting: acceptance of <ID>`.
13. If you must ask the user a blocking question: it ends the delivery. The plugin moves the ticket to In Progress and records DELIVERY-ENDED. Once it is answered, deliver again.
