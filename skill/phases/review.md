# Review

For the owner, once the work is built: run an independent review, answer it, and record it before delivery.

## Gates

- Never fix a finding without a test that fails without the fix.
- Never archive a reviewer before its last review: it holds the context.

## Steps

1. Open the pull request now, if the delivery is by pull request: push your branch and open it as a **draft**. Its title and body: `phases/delivery.md`.
2. Capture the screenshots, if the change is visible: `reference/images.md`, Screenshots. The reviewer judges these, with no new ones.
3. Start the reviewer (`roles/reviewer.md`) like an implementer, with `taro.role=reviewer` and its model from `reference/model-tiers.md`. Give it the user's words, the criteria, the range, the PR's URL and the screenshots' absolute paths.
   - Medium: one independent reviewer.
   - High: one reviewer over the combined diff.
   - Every review checks test sufficiency as `roles/reviewer.md` says.
4. Verify every finding against the code yourself: valid, partly valid or invalid, with evidence.
   - If a finding is **Plausible**: run it before you fix it.
   - Confirm or correct its level, and write "re-graded" in the verdict when you change it.
5. Fix every valid finding, with a test that fails without the fix.
   - If a finding is a **Question** (a preference the user did not settle: a label, wording, density, a layout), or is really one: decide it as a RULING. Ask with `surprise:` only when the answer would change an approved criterion or Out of scope line.
   - Put follow-ups in FINAL's Limitations.
6. Write `$TARO_EVIDENCE/<ID>/verdict-<n>.md` from `templates/verdict-comment.md` and post it on the PR, if there is one.
   - If you disagree with the reviewer's overall verdict: say so in its first sentence.
7. Choose the next review.
   - Skip it when the review found no High finding, each fix is text-only or has a failing-before test, and the suite passed after the last fix. Still post the verdict, and say so in REVIEW.
   - Ask for a full re-review of the whole branch when the review found a High finding, when the fix diff changes more than half as many lines as the reviewed change (`git diff --shortstat`), or when a fix changed the approach.
   - Otherwise ask for a fix check.
8. Send the verdict's path to the same reviewer with `paseo send` for the next review. Add each test's failing output from before its fix (at the reviewed head, or with the fix reverted) and the suite's `taro check` result, which it reads and does not rerun.
   - If the reviewer is gone: start a fresh one with the user's words, the criteria, the PR's URL and your verdict.
   - If a later review raises new findings: fix them and have them reviewed once more. If they still fail after that: record a RULING, and use `review-dispute` only with `surprise:`.
9. Record a REVIEW (`reference/tickets.md`) as in Formats, after each round.
   - Its first line quotes the latest review's bottom line (the words after `Overall:` or `Overall now:`). It answers every finding (fixed, or rejected with the reason) and says what was re-checked: a fix check or a full re-review, with its range.
   - One `findings:` line per author model of the reviewed code. Name the model as the author's EXECUTION record does. Count the valid findings at your grade that were first raised in the rounds this record covers.
   - A plan review or a self-review has no quoted bottom line and no `findings:` line.
   - Its last line is `verdict: findings`, or `verdict: clean` once nothing is left to fix. A clean verdict brings `phases/delivery.md`, with what the delivery still lacks.

A round on a PR is three comments: the reviewer's Review, your Verdict after fixing, then the next Review. Rounds go on until a review is clean.

## Formats

```
REVIEW <time> — review by <reviewer> of main..taro/<id>: "Ready to merge once F2 is fixed." F1 and F2 fixed; F3 rejected: the limit is the API's own. Fix check of a1b2c3d..e4f5a6b.
findings: <model> — high <n>, medium <n>, low <n>
verdict: clean
```
