# The user's buttons, from a command line

Any agent, script or the user's own terminal reads this page to run a button's action without the
board. Each command calls the running daemon with the same handler and checks as the button, so a
refusal reads as the button's would.

## Gates

- Accept, reopen, request-changes, change-spec, close-round, the decision verbs and the project
  verbs are the user's: they refuse the ticket's own owner and subagents, and every agent of the
  project for the project verbs (exit 1). Ask the user instead; any other session may run them.
- Never work around that refusal (`env -u PASEO_AGENT_ID`, a raw RPC).

## The buttons

| Command | Button | When |
| --- | --- | --- |
| `taro ticket accept <ID>` | Accept | The user accepts a delivery. |
| `taro ticket reopen <ID> --note <text>` | Reopen… | The user reopens a Done ticket. |
| `taro ticket request-changes <ID> --text <text>` | Request changes… | The user sends a delivery back. |
| `taro ticket change-spec <ID> --text <text>` | Change spec… | The user rescopes a Queued ticket with no owner. |
| `taro ticket close-round <ID>` | Close round | The user ends a reopened round with nothing merged. |
| `taro ticket pause <ID>` | Park | Anyone parks a ticket. |
| `taro ticket resume <ID>` | Resume | Anyone resumes a parked ticket. |
| `taro ticket relaunch-owner <ID>` | Relaunch owner | Anyone starts a fresh owner for a ticket. |
| `taro decision answer <key> [--label <option>] [--text <words>]` | an option on a card | The user answers a card with one question. |
| `taro decision answer <key> --answer "<header>=<option>" [--answer-text "<header>=<words>"]...` | the options on a card | The user answers several questions, one `--answer` or `--answer-text` each. |
| `taro decision dismiss <key>` | Dismiss | The user dismisses a card. |
| `taro project start-new` | Brand new project | The user answers "Is this a brand new project?". |
| `taro project start-existing` | Existing project | The same question. |

Options: `--project <name>` (default `$TARO_PROJECT`); `--home <path>` for the daemon's home (default
`$PASEO_HOME`, else `~/.paseo`); `--note -` and `--text -` read standard input; `--json` prints the
daemon's answer. Exit codes: 0 done, 1 the action refused (its reason on stderr), 2 usage, 4 the
daemon is not reachable.

## The owner's mechanical steps

| Command | Button | When |
| --- | --- | --- |
| `taro agent start <job> <ID> --model <id> [--thinking <id>] --brief-file <file> [--task "<task>"] [--worktree]` | none | An owner starts a subagent (`reference/paseo.md`); it waits while threads are above 85% (`--wait <seconds>`, then refuses). |
| `taro agent stop <agentId>` | none | An owner ends a subagent. |
| `taro check [--ticket <ID>] [--again] -- <command>` | none | Log a check's exit code and summary on the branch's ticket; it warns of stray files and skips a pass at this clean commit unless `--again`. |
| `taro deliver <ID> [--evidence-from-checks]` | none | An owner delivers (`phases/delivery.md`). |
| `taro daemon start <ID>`, `taro daemon stop <ID>`, `taro daemon list <ID>` | none | Only for a project that builds a Paseo plugin: a throwaway test daemon, never the user's running daemon, its port or its home; it waits for threads too. |

## Cards and the board, from any session

No daemon is needed (`hosts/outside-paseo.md`).

| Command | Button | When |
| --- | --- | --- |
| `taro card ask <ID> --file <json\|->` | none | An agent asks the user on a card. |
| `taro card answer <ID> <cardId> [--label <option>] [--text <words>]` | an option on a card | The user answers a card. |
| `taro card withdraw <ID> <cardId>` | none | An agent withdraws its card. |
| `taro card show <ID> [<cardId>] [--wait <seconds>]` | none | An agent reads a card's answer, or waits for it. |
| `taro board [--watch]` | the board | Anyone reads the board in a terminal. |
