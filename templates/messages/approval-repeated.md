<!-- Sent when an owner whose plan is approved this round asks the user something without a `surprise:` field. Placeholders: ticket, questions, skill. -->
{{ticket}}'s plan is approved for this round, so the plugin did not ask the user what you asked:
{{questions}}

After approval you decide inside the approved goal:
1. Make the call and record it as a RULING (`RULING <time> — <decision> — <why> — <cost if wrong>`, {{skill}}/reference/tickets.md).
2. Save a MILESTONE and build on. FINAL lists the costliest rulings under Rulings.
3. End your turn with a status line.
A question you went on with by default no longer waits on the user. It stays answerable in the ticket chat until you deliver; delivering closes it, and its RULING is the record.
Ask the user only when an approved criterion or an Out of scope line would change: then ask again with `surprise:` naming that line ({{skill}}/reference/formats.md).
The rule: {{skill}}/roles/owner.md, After approval.
