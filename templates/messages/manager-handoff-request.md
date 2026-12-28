<!-- Step 1 of an idle manager's compaction. Placeholders: usedTokens, handoff. -->
You have been idle until your prompt cache is about to expire, and your context is large ({{usedTokens}} tokens), so it is about to be compacted.
Write a handoff to {{handoff}}, replacing what is there: requests in flight and what you told the user about them, tickets queued for dispatch and why, open questions to the user, and your next step. Leave the tickets out: the tracker holds them.
Say what to check, not what the statuses are: the user may accept, send back or pause tickets meanwhile, so whoever reads the handoff rereads each status from the tracker.
Then end your turn with `waiting: compaction`.
