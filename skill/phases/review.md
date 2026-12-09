# Review

For the owner, once the work is built: run an independent review, answer it, and record it before delivery.

## Gates

- Never fix a behaviour finding without a test that fails without the fix; a text-only fix needs none.
- Never archive a reviewer before its last review: it holds the context.

## Steps

1. Open the pull request now, if the delivery is by pull request: push your branch and open it as a **draft**. Its title and body: `phases/delivery.md`.
2. Capture the screenshots, if the change is visible: `reference/images.md`, Screenshots. The reviewer judges these, with no new ones.
3. Start the reviewer (`roles/reviewer.md`) with `taro agent start reviewer`, which labels it, and its model from `reference/model-tiers.md`. Give it the user's words, the criteria, the range, the PR's URL and the screenshots' absolute paths.
   - Medium: one independent reviewer.
   - High: one reviewer over the combined diff.
4. Verify every finding against the code yourself: valid, partly valid or invalid, with evidence.
   - If a finding is **Plausible**: run it before you fix it.
   - Confirm or correct its level, and write "re-graded" in the verdict when you change it.
5. Fix every valid finding.
   - If a finding is a **Question** (a preference the user did not settle: a label, wording, density, a layout), or is really one: decide it as a RULING (`roles/owner.md`, After approval).
   - Put follow-ups in FINAL's Limitations.
6. Write `$TARO_EVIDENCE/<ID>/verdict-<n>.md` from `templates/verdict-comment.md` and post it on the PR, if there is one.
   - If you disagree with the reviewer's overall verdict: say so in its first sentence.
7. Choose the next review.
   - Skip it when the review found no High finding, each fix is text-only or has a failing-before test, and the suite passed after the last fix. Still post the verdict, and say so in REVIEW.
   - Ask for a full re-review of the whole branch when the fix diff changes more than half as many lines as the reviewed change (`git diff --shortstat`), or when a fix changed the approach.
   - If the ticket is high and the review found a High finding: the next review is a full re-review of the whole branch after your fixes, whatever their size.
   - Otherwise ask for a fix check.
8. Send the verdict's path to the same reviewer with `paseo send --no-wait` for the next review. Add each test's failing output from before its fix (at the reviewed head, or with the fix reverted) and the suite's `taro check` result, which it reads and does not rerun.
   - If the reviewer is gone: start a fresh one with the user's words, the criteria, the PR's URL and your verdict.
   - If a later review raises new findings: fix them and have them reviewed once more. If they still fail after that: record a RULING (`reference/formats.md`, Presets: `review-dispute`).
   - If you skipped the next review: go to step 9.
9. Record a REVIEW (`reference/tickets.md`, REVIEW); one record may cover several rounds. Its last
   line is `verdict: clean` once nothing is left to fix, which brings `phases/delivery.md`.
   - A plan review or a self-review has no quoted bottom line and no `findings:` line.
