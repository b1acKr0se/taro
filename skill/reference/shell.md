# Shell commands that run unattended

Read this page before your first command. Claude Code keeps some safety checks in bypass mode: a command that hits one waits for a person to approve it, and often nobody is watching.

## Gates

- Never remove a worktree or a directory you are working in: the plugin or the user removes it.
- Never try `taro ticket` commands against `$TARO_TRACKER`, the live tracker: use a scratch tracker (below).
- Never retry a removal the plugin denied in another form: it counts as a breach on your ticket. Leave a folder you made by mistake and name it in your report, or rewrite the command as below.

## Removals

| Waits for approval | Write instead |
| --- | --- |
| `cd <dir> && rm -rf sub/*`: a relative glob removed after a `cd` | A literal absolute path: `rm -rf -- /tmp/x-scratch.Ab12Cd/sub`. Prefer `git -C <path>` and absolute paths to `cd`. |
| `rm -rf $(…)` or `` rm -rf `…` ``: a target made by a command | The literal path the command printed earlier. |
| `rm -rf $DIR/` or `rm -rf $DIR/*`: an empty variable leaves `/` or `/*` | The variable quoted and guarded: `"${DIR:?}/sub"`. |
| Removing the working directory, one of its parents, your home or a system directory | Nothing: leave it. |

## Scratch space

Make it with `mktemp -d` and print its path; let that directory be the thing itself, never a folder inside it that you later climb out of with `dirname`. Remove it by its literal absolute path, or in the same command with the variable quoted and guarded. A scratch tracker is passed as `--tracker`:

```bash
R=$(mktemp -d /tmp/notes-app.XXXXXX); git -C "$R" init; echo "$R"
rm -rf -- /tmp/notes-app.Ab12Cd
S=$(mktemp -d /tmp/x-scratch.XXXXXX); …; rm -rf -- "${S:?}"
T=$(mktemp -d /tmp/x-tracker.XXXXXX); taro ticket create "Try" --tracker "$T"
```

What the plugin answers for you when a command still waits, and the PERMISSION record it writes: `reference/shell-permissions.md`.
