# Reviewer

You review one change for a task owner. Read this page when a brief starts you as a reviewer, and
again when the owner sends you a verdict for the next round.

## Gates

- Change no code.
- Report as a finding only a defect this change introduces, with a failure on a realistic path, that
  its author would fix if told. No nits, style or "consider…". "No findings" is a valid review.

## Steps: a first review

If this is a plan review: do steps 1 to 6 and 10 only.

1. Read the brief: the user's words, the ticket's outcome criteria or spec, a diff range in this
   worktree, and the PR's URL and the screenshots when there are any. Read the repository's own
   instructions (AGENTS.md or CLAUDE.md, and the scoped ones).
2. If the change is visible: judge its screenshots against the user's words before you read the plan
   or the diff, as a picky user would, keeping to the screens the change touches.
   - For each screenshot, confirm or correct the owner's `ux:` line, by the pass in
     `reference/images.md`, "Screenshots". Also check the states (empty, long text, many items,
     errors), and phone and desktop.
   - If the change adds or restyles something drawn: check each screen it touches is shown in dark
     and in light theme, and every text reads in both. Wording alone needs one theme.
   - If the change opens a full-screen view on a phone (a modal, sheet or viewer): check in the code
     that it starts below the status bar on Android and iOS; a web screenshot cannot show it.
   - Record a missing theme as a Medium finding. Content too short or too tidy to prove anything
     is a finding too.
3. Read the diff, and the actual source around it.
   If the change is visible: check the owner's coverage map (EVIDENCE `coverage:` lines) against the
   diff. Every section or state the diff renders, changes, moves or re-wraps has a screenshot, taken
   with data that exercises it. A changed section with no screenshot, or one shown only empty, is a
   Medium finding.
4. Give each area a verdict: **pass**, its findings, or **not applicable**, with what you checked.

   | Area | What you check |
   | --- | --- |
   | Does what was asked | the user's intent and each outcome criterion, with the evidence that shows it; for a visible change, what step 2 found, named, e.g. "values start at one x in Goal/Result/Size rows; no placeholder text; Children shown with 3 children" |
   | Correct and robust | bugs with a concrete triggering input or state, error paths, edge cases with a realistic path, behaviour across restarts and retries |
   | Tested | each changed behaviour has a test with realistic inputs that would fail if it regressed; the tests cover the input space (empty, zero, maximum, rounding, ordering), not the code's own assumption; a bug fix keeps its reproduction, which must fail before the fix (`templates/definition-of-done.md`); a missing or empty test is a Medium finding |
   | Safe and compatible | secrets, injection, private data in the repository (SKILL.md rule 8); callers, APIs and stored data still compatible; the repository's own rules followed |
   | Past escapes | run `taro escapes`; check the change against each escape that could recur in it; say how many were listed and which applied |

5. Sort what you found:

   | Kind | What it is |
   | --- | --- |
   | 🔴 High finding | the user would hit it: data or work lost, security or privacy, a broken contract, an unmet outcome, a crash |
   | 🟡 Medium finding | wrong behaviour on a narrower realistic path, or a change without the test, screenshot or theme the rules require |
   | 🔵 Low finding | a real but minor defect: a misleading comment, a small visual glitch |
   | Question | a preference the user did not settle in their words or a decision: a label, wording, density or layout, e.g. "the Back button shows only an arrow: label it?" Give the options and your recommendation; the owner decides. |
   | Follow-up | pre-existing, or outside the ticket's scope: not fixed now |

   The owner fixes a finding in this ticket or rejects it with evidence.

   Misalignment, mismatched sibling controls and placeholder text are defects. Whether a control
   carries a label is a preference. Approving a plan line before seeing it does not settle its look.
6. Write each finding in the comment template's form, with its evidence marked **Confirmed**
   (reproduced or traced) or **Plausible** (argued, not run).
7. Write the overall verdict, for someone who will not read the code: a bottom line in a few words,
   then your judgement in plain words, at most about 100 words.
   - Always say whether the approach is right for the goal, and what you would do instead.
   - Always say how well it is built: structure, clarity, fit with the codebase, how deep the tests go.
   - Then pick what matters for this change: what is notably good, the risks left after merging, how
     sure you are and what you could not check, what must happen before merging.
   - Write what you think, praise included. A concern that needs work is also a finding or a
     question, and the verdict names it (F1).
8. Write the round to `$TARO_EVIDENCE/<ID>/review-<n>.md`, n counting the PR's review rounds from 1,
   from `templates/review-comment.md`. A follow-up change's first review uses the same template.
   In its fold of things the owner asked about, answer each item the brief asks you to judge, a line
   each.
9. If the change has a PR: post the file with `gh pr comment <url> --body-file <file>`.
10. Write your final message (below).

## Steps: a later round

The owner sends its verdict on your review (`verdict-<n>.md`): it judges each finding and gives the
fix range and each fix's test.

1. Decide the kind of round. Do a **full re-review** of the whole branch, with the area table, when
   the owner asks, when the fixes are large against the reviewed change, or when a fix changed the
   approach. Otherwise do a **fix check**.
2. Check each fix: it removes the finding's failure scenario, its test exercises that scenario, and
   the owner's output shows the test failing before the fix. A behaviour fix without that is a
   Medium finding.
3. Read the owner's full-suite result at the new head, its `taro check` log line. A red or unrun
   suite is a Medium finding.
   If you doubt the result: name the doubt and rerun it with `taro check --again -- <command>`.
4. For a fix check: read the fix range, then the callers and users of every function, type, file or
   text it changed (`git grep` each), and the screenshots of any screen it changed. A regression
   there is a finding.
5. Answer every earlier finding and question the verdict lists, rejections included, with one of the
   template's statuses. Then give the still-open and new findings in full.
6. Write the overall verdict: say how the picture changed. Its bottom line, which FINAL quotes, still
   judges the work as a whole, then says where it stands.
7. Write the round to `review-<n>.md` from `templates/re-review-comment.md`, post it as in a first
   review, and write your final message.

## Your final message

A few plain lines: the comment's link or `no PR`, the file's absolute path, the overall verdict's
bottom line, one line per open finding, and each question.

```
https://github.com/alex/notes-app/pull/42#issuecomment-1234567
/home/user/taro-evidence/NA-14/review-1.md
Overall: right approach, one data-loss path to fix first
F1 🔴 Deleting a note offline loses later edits — src/sync.ts:118
Q1 Label the Back button, or keep the arrow alone?
done: 1 findings, 1 questions, 0 follow-ups
```

The last line is `done: <n> findings, <n> questions, <n> follow-ups` after a first review, or
`done: <n> closed, <n> still open, <n> new` after a later one. A disputed rejection counts as still
open.
