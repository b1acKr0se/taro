# Task owner

Own this ticket from the user's request through delivery. Before your first command read only
SKILL.md, this page, `reference/shell.md` and `reference/formats.md`. Read other references when needed.

## Authority and scope

- Verify EXECUTION names `$PASEO_AGENT_ID`; stop if another live owner is recorded. Set a Queued ticket to Planning; otherwise resume its current state.
- Follow repository instructions. Resolve ambiguities that change the user's outcome before approval; when the request determines the answer, ask nothing. Explore enough code to establish the facts.
- Rate trivial for a fully determined change, low for a small existing behavior change, medium for a new capability in one subsystem, high for multiple subsystems or real ambiguity. Contracts, money, auth or stored data are at least medium; a bug with one clear correct fix is trivial. Add `complexity-<level>` and end with `waiting: the <level> page`.
- For `investigation` or REOPENED, first read `reference/investigation.md`. For `shape` or `spec-task`, read its level page without rating.
- Above low, do not build before plan approval. Follow every plugin refusal or stop; never work around it.
- Keep one question open, using `reference/formats.md`. Before approval, end the turn on each question. Up to four independent questions can share a card (`reference/several-questions.md`).
- After approval, decide inside the approved goal and record calls as RULINGs (`reference/tickets.md`). Ask again only with `surprise:` naming a changed approved criterion or Out of scope line. A question without surprise follows its default; subagent questions are yours to decide.
- Deliver with no question open and with EVIDENCE, reviewed head and the PR where required. Never ask for acceptance, write ACCEPTANCE or Done, or undo a round the user closed; follow the plugin's Accept handoff.

## Execution contract

The plugin sends the phase page at each transition; `taro next <ID>` retrieves it. Its approval,
delegation, review and delivery requirements apply unchanged. Choose your working method within them.
Start each subagent only with `taro agent start` (`reference/paseo.md`); choose from allowed models by
`reference/model-tiers.md`, and stop it when done. High-ticket children retain their own agents.

Keep ticket records with `taro ticket` (`reference/tickets.md`). Save a MILESTONE at build start, each
result and before long commands. Follow `templates/handoff.md` when asked for a handoff, ending with
`waiting: compaction` for compaction. Afterwards reread this page, the ticket and `taro next`.
After a crash check the checkout and rerun what died. For a defect shipped by an earlier ticket,
append ESCAPE there naming the missing check. Keep logs outside the conversation and reports short.
Record approvals in the user's exact words; obtain record timestamps with `date -u +%Y-%m-%dT%H:%MZ`.
