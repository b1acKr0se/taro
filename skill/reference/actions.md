# The user's buttons, from a command line

Any agent, script or the user's own terminal reads this page to run a button's action without the
board. Each command calls the running daemon with the same handler and checks as the button, so a
refusal reads as the button's would.

## Gates

- Accept, reopen, request-changes, change-spec, close-round, the decision verbs and project writes are the user's: they refuse the ticket's own owner and subagents, and every agent of the
  project for the project verbs (exit 1). Ask the user instead; any other session may run them.
- Never work around that refusal (`env -u PASEO_AGENT_ID`, a raw RPC).

## The buttons

| Command | Button | When |
| --- | --- | --- |
| `taro ticket accept <ID>` | Accept | A delivered ticket. |
| `taro ticket reopen <ID> --note <text>` | Reopen… | A Done ticket. |
| `taro ticket request-changes <ID> --text <text>` | Request changes… | A delivered ticket. |
| `taro ticket change-spec <ID> --text <text>` | Change spec… | A Queued ticket with no owner. |
| `taro ticket close-round <ID>` | Close round | A reopened round, ended with nothing merged. |
| `taro ticket pause <ID>` | Park | A ticket with an owner, or a Queued one, from any session. |
| `taro ticket resume <ID>` | Resume | A parked ticket, from any session. |
| `taro ticket relaunch-owner <ID>` | Relaunch owner | A ticket that needs a fresh owner, from any session. |
| `taro decision answer <key> [--label <option>] [--text <words>]` | an option on a card | A card with one question. |
| `taro decision answer <key> --answer "<header>=<option>" [--answer-text "<header>=<words>"]...` | the options on a card | A card with several questions: one `--answer` or `--answer-text` each, by header. |
| `taro decision dismiss <key>` | Dismiss | An open card. |
| `taro project stage [prototype\|stable]` | Stage | Read or set the stage for new tickets. |
| `taro project start-prototype`, `start-stable`, `start-existing` | Start choice | Empty project. `start-new` uses the saved stage. |

Options: `--project <name>` (default `$TARO_PROJECT`); `--home <path>` for the daemon's home (default
`$PASEO_HOME`, else `~/.paseo`); `--note -` and `--text -` read standard input; `--json` prints the
daemon's answer. Exit codes: 0 done, 1 the action refused (its reason on stderr), 2 usage, 4 the
daemon is not reachable.

## The owner's mechanical steps

| Command | When |
| --- | --- |
| `taro agent start <job> <ID> --model <id> [--thinking <id>] --brief-file <file> [--task "<task>"] [--worktree]` | An owner starts a subagent (`reference/paseo.md`); it waits while threads are above 85% (`--wait <seconds>`, then refuses). |
| `taro agent stop <agentId>` | An owner ends a subagent. |
| `taro check [--ticket <ID>] [--again] -- <command>` | Log a check's exit code and summary on the branch's ticket; it warns of stray files and skips a pass at this clean commit unless `--again`. |
| `taro deliver <ID> [--evidence-from-checks]` | An owner delivers (`phases/delivery.md`). |
| `taro daemon start <ID>`, `taro daemon stop <ID>`, `taro daemon list <ID>` | Only for a project that builds a Paseo plugin: a throwaway test daemon, never the user's running daemon, its port or its home; it waits for threads too. |

## Cards and the board, from any session

No daemon is needed (`hosts/outside-paseo.md`).

| Command | When |
| --- | --- |
| `taro card ask <ID> --file <json\|->` | An agent asks the user outside Paseo. |
| `taro card answer <ID> <cardId> [--label <option>] [--text <words>]` | The user answers from a terminal. |
| `taro card withdraw <ID> <cardId>` | The question no longer applies. |
| `taro card show <ID> [<cardId>] [--wait <seconds>]` | An agent waits for the answer. |
| `taro board [--watch]` | Anyone reads the board in a terminal. |
