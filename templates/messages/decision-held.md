<!-- Sent when an owner asked a decision while another of its decisions was still open. Placeholders: {{held}}, {{open}}. -->
Your decision {{held}} was not shown to the user: your decision `{{open}}` is still open, and you ask one question at a time.
1. Wait for the answer to `{{open}}`.
2. Fold it into what you ask next; a plan approval includes it in the plan.
3. Ask {{held}} again in that later turn.
If the user already answered `{{open}}` in words, or you no longer need it answered: withdraw it (`status: withdrawn`) in the same message that asks the next one.
Only the card's answer or your withdrawal closes a question, never words in your tab. Asking `{{open}}` again with the same id is allowed (reference/formats.md).
