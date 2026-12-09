<!-- Sent when an owner's ticket awaited acceptance while one of its questions was still open. Placeholders: {{ticket}}, {{question}}. -->
{{ticket}} is back in In Progress: your decision {{question}} is still open, and the user answers every question before Accept is offered.
1. Wait for its answer: end your turn with `waiting: <what you asked>`.
2. Fold the answer in, deliver again and end with `done: …`.
If the user already answered it in words, or it no longer applies: withdraw it (`status: withdrawn`) and deliver again in the same turn.
