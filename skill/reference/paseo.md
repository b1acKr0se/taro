# Starting agents with the paseo CLI

The manager when it starts a task owner, and a task owner when it starts, steers or stops a subagent.

## Gates

- Start agents with the `paseo` CLI or `taro agent start`. Never use your provider's built-in subagents.
- Always pass the Taro labels and environment. Paseo cannot label a running agent, and an unlabelled
  one is not listed, supervised or heard from, nor are its permission asks shown.
- Quote the prompt as one argument. If the prompt is long: write it to a file first and pass `"$(cat <file>)"`.
- If `paseo` is not on PATH: use `$PASEO_CLI`. It records you as the parent of what you start.
- Before you start agents or many processes: if `/sys/fs/cgroup/pids.current` exists, wait while it
  is above 85% of `pids.max` (`max` means no limit). `taro agent start` waits for you.

## A task owner (manager only)

1. Create the owner's worktree workspace. It prints `workspaceId` and `cwd`.
   If the repository has no remote: pass `--base <baseBranch>`.
2. Start the owner. It prints `agentId`.

```bash
paseo workspace create --isolation worktree --path <repoPath> --project <paseoProjectId> \
  --new-branch taro/<ticket-id-lowercase> --base origin/<baseBranch> \
  --worktree-slug <ticket-id-lowercase> --title "<ID> · <title>" --json

paseo run --no-wait --workspace <workspaceId> --provider <ownerModel> [--thinking <id>] --mode <ownerMode> \
  --title "<ID> · <title>" \
  --label taro.project=<project> --label taro.role=owner --label taro.ticket=<ID> \
  --env TARO_TRACKER=<tracker> --env TARO_PROJECT=<project> --env TARO_SKILL=<skill> \
  --json "<owner brief>"
```

## A subagent (task owner only)

Never start a subagent with `paseo run`: only `taro agent start` labels it, and it also passes the
environment and records the subagent in EXECUTION.

1. Write the brief to a file. An implementer's brief is its definition of done. It opens with: "You are the Taro <job> for <ID>. Read <skill>/roles/<job>.md and <skill>/reference/shell.md now." A subagent reads those two pages first and not SKILL.md or formats.md: its role page carries the rules it needs.
2. Start the subagent. It prints `agentId`.
3. Wait. The plugin delivers each subagent's final message to you when its turn ends, so you need not poll.

```bash
taro agent start <job> <ID> --model <model> [--thinking <id>] --brief-file <file> \
  --task "<task>" [--worktree]
```

| Argument | What to pass |
| --- | --- |
| `<job>` | `implementer`, `reviewer` or `researcher`. Name the subagent by its job in its title and brief too, never "helper". |
| `<ID>` | The ticket the subagent works on: a child's id for work on a child ticket, so the child's card shows the subagent and its state. |
| `<task>` | What it is doing, in words the user understands at a glance, starting with a verb in -ing: `building the board columns`, `checking the whole branch`. The board shows "Implementer building the board columns · 26m". Never a bare "step 3"; a step number may follow: `…, 2 of 3`. |
| `--model` | A model from the project's allowed list; the command refuses others (`reference/model-tiers.md`). |
| `--worktree` | Parallel children only: each gets its own worktree, branched from your branch. |

| To | Run |
| --- | --- |
| look at a subagent | `paseo inspect <agentId> --json` or `paseo logs <agentId>` |
| steer it | `paseo send --no-wait <agentId> "<message>"`. Without `--no-wait` it waits for the whole turn and can hang a chained command. |
| end it | `taro agent stop <agentId>`. It archives the subagent, and its `--worktree` workspace once merged. |
