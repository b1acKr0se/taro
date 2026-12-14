<!-- Step 1 of a manager's compaction when the user presses Compact. Placeholders: usedTokens, handoff. -->
The user pressed Compact: your context ({{usedTokens}} tokens) is about to be compacted.
Write a handoff to {{handoff}}, replacing what is there: requests in flight and what you told the user about them, tickets queued for dispatch and why, open questions to the user, and your next step. Leave the tickets out: the tracker holds them.
Then end your turn with `waiting: compaction`.
