# Reviewer: a later round

Read this page when the owner sends you its verdict on your review, and follow it instead of `roles/reviewer.md`'s first-review steps (its Gates and the area table still hold).

The verdict (`verdict-<n>.md`) judges each finding and gives the fix range and each fix's test.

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

After a later round, the final message's last line is `done: <n> closed, <n> still open, <n> new`; a disputed
rejection counts as still open. The rest of the final message is as in `roles/reviewer.md`.
