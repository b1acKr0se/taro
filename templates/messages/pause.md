<!-- Sent to the owner when the user presses Park on its ticket. Placeholders: ticket, skill, timeoutMinutes. -->
The user parked {{ticket}} for later; when they resume it, a fresh owner continues it in this worktree.
1. Finish only the step in hand: no new work.
2. Stop the processes you started (dev servers, watchers), and your subagents' too, and kill what they left.
3. Append a HANDOFF record to {{ticket}} following {{skill}}/templates/handoff.md, within its line limits: the next owner starts from it alone. Commit uncommitted work, or note it there.
4. End your turn with `waiting: parked by the user`.
The plugin archives you and your subagents once the HANDOFF is written and this turn ends; after {{timeoutMinutes}} minutes it parks without one.
