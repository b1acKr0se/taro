<!-- Sent when an owner's turn ends with commits on its branch while the round's plan is not approved. Placeholders: ticket, branch, commits, base, skill. -->
Stop building: {{ticket}}'s plan is not approved this round, and your branch {{branch}} already has {{commits}} past {{base}}.
Above low, nothing is built before the user approves the plan ({{skill}}/levels/medium.md, The approval). The only exception is a throwaway feasibility check.
1. Ask `scope-approval` now, as a blocking decision, as that page shows.
2. Wait for the answer, and build nothing more until it is Approve.
3. If the answer changes the plan, change the commits to match.
4. End your turn with a status line.
