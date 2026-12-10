<!-- Sent when an owner's turn ends with commits on its branch and no plan on its ticket. Placeholders: ticket, branch, commits, base, skill. -->
Stop building: {{ticket}} has no plan, and your branch {{branch}} already has {{commits}} past {{base}}.
Every ticket above low writes its plan before code ({{skill}}/levels/medium.md). The only exception is a throwaway feasibility check.
1. Write the plan now: `taro ticket edit {{ticket}} --plan …`, following {{skill}}/templates/plan.md.
2. Bring the ticket's records up to date.
3. Ask `scope-approval` and wait for the answer before building on. If the user's answer changes the plan, change the commits to match.
4. End your turn with a status line.
If a `taro` command fails: follow {{skill}}/reference/tickets.md, When a command fails. Never go on without the ticket.
