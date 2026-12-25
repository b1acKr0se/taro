# Lean role-contract pilot

`--variant current` preserves the plugin's instructions. `--variant lean` replaces only owner,
implementer and researcher role pages in the scratch plugin copy. Neither changes source `skill/`,
phase pages, review criteria, approval rules, available tools, or child-agent requirements.

The lean pages remove the owner's ten-file exploration ceiling, examples and repeated procedural
narration. They retain the responsibility, authority, evidence and stopping requirements, and point
to the same on-demand references. The reviewer is deliberately unchanged to keep review quality
requirements fixed. This is one conservative intervention, not a test of removing every workflow rule.

Each run saves `instructions.json` with all skill and message-template text, page hashes, word counts
and the variant digest. `usage.json` lists page-path mentions found in native transcripts (including
phase messages), not proof that every listed page was read. `agent-state.json` records supervision's
phase delivery state. These let a reviewer check for reintroduced instruction text. Raw transcripts
are not published.
