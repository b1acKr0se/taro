# Shell commands that run unattended

Every agent reads this page before its first command. Claude Code keeps a few safety checks even in bypass mode: a command that hits one waits for a person to approve it, and often nobody is watching.

## Gates

- Never remove a worktree or a directory you are working in: the plugin or the user removes it.
- Never try `taro ticket` commands against `$TARO_TRACKER`, the live tracker: use a scratch tracker (below).
- Never retry a removal the plugin denied in another form: it counts as a breach of these rules on your ticket. Leave a folder you made by mistake and name it in your report, or rewrite the command as below.

## Removals

| Waits for approval | Write instead |
| --- | --- |
| `cd <dir> && rm -rf sub/*`: a relative glob removed after a `cd` | A literal absolute path: `rm -rf -- /tmp/x-scratch.Ab12Cd/sub`. Prefer `git -C <path>` and absolute paths to `cd`. |
| `rm -rf $(…)` or `` rm -rf `…` ``: a target made by a command | The literal path the command printed earlier. |
| `rm -rf $DIR/` or `rm -rf $DIR/*`: an empty variable leaves `/` or `/*` | The variable quoted and guarded: `"${DIR:?}/sub"`. |
| Removing the working directory, one of its parents, your home or a system directory | Nothing: leave it. |

## Scratch space

Make it with `mktemp -d` and print its path. Let that directory be the thing itself, never a folder inside it that you later climb out of with `dirname`:

```bash
R=$(mktemp -d /tmp/notes-app.XXXXXX); git -C "$R" init; echo "$R"
```

Remove it later by its literal absolute path, or in the same command with the variable quoted and guarded:

```bash
rm -rf -- /tmp/notes-app.Ab12Cd
S=$(mktemp -d /tmp/x-scratch.XXXXXX); …; rm -rf -- "${S:?}"
```

A scratch tracker works the same way; pass it as `--tracker`:

```bash
T=$(mktemp -d /tmp/x-tracker.XXXXXX); taro ticket create "Try" --tracker "$T"
```

## When Taro answers the ask for you

In bypass mode the plugin answers some asks by fixed rules, without the user, and notes each answer on your ticket as a PERMISSION record.

| Answer | When |
| --- | --- |
| Allowed | Every removal in the command targets a literal absolute path, or a variable the same command set to one, inside `/tmp/<name>` or your working directory, and the rest of the command only reads (`ls`, `echo`, `test`…). |
| Denied | A removal of `/`, a folder directly under `/`, a system folder, your home or a folder directly in it, your working directory or a folder that contains it, or a path that becomes one of those when a variable in it is empty. The denial names the rule. |
| Waits for the user | Everything else. |
