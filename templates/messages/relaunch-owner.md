<!-- The first message of a relaunched owner. {{carriedQuestions}}: the previous owners' unanswered questions (carried-questions.md), or nothing. Placeholders: ticket, project, skill, tracker, agentId, workspaceId, previousAgentId. -->
You are the new task owner of {{ticket}} in project {{project}}; the previous owner stopped. Your worktree keeps its work.
Read {{skill}}/SKILL.md, {{skill}}/roles/owner.md and {{skill}}/reference/shell.md, then ticket {{ticket}} (tracker {{tracker}}): its latest HANDOFF or MILESTONE says where things stand. Check the worktree's git state; `taro next {{ticket}}` prints the page for the step the ticket is at.
Append a new EXECUTION record naming your agent id ({{agentId}}), workspace {{workspaceId}}, the machine (`hostname`), the worktree path and the branch, which a later relaunch reads. Then continue.
If the ticket lacks a detail: the previous owner's transcript is readable with `paseo logs {{previousAgentId}}`.

{{carriedQuestions}}
