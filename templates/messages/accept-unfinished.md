<!-- Sent when the owner of an Accept hand-off ends its turn with the ticket still waiting on its merge. Placeholders: ticket, pullRequest, skill. -->
You ended your turn, but {{ticket}} is not Done: the user accepted it and the merge was handed to you. {{pullRequest}}
Finish it as {{skill}}/phases/accept.md says:
- If the pull request is merged: record ACCEPTANCE and set the ticket Done.
- If the pull request is open and conflicts with or is behind the base branch: merge the base into your branch, push, run the quick checks and merge with the new head. Repeat each time the base moves again.
Never end your turn before the ticket is Done, unless you are waiting for the user's answer to a decision block.
