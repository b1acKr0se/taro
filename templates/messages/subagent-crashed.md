<!-- Sent to an owner when its subagent (implementer, reviewer or researcher) crashed and the plugin could not bring it back. Placeholders: role, title, agentId, ticket, reason. -->
Your {{role}} "{{title}}" ({{agentId}}) on {{ticket}} crashed and the plugin could not recover it: {{reason}}.
Its commits stay on your branch; its transcript is readable with `paseo logs {{agentId}}`.
Decide whether to start a replacement or finish the task yourself. Before a replacement, stop processes you started (dev servers, watchers) that nothing uses any more, and start it with `taro agent start`, which waits for thread headroom (reference/paseo.md).
