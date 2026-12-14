# Taro outside Paseo

A session in any coding harness (Claude Code, Codex, others) reads this page before it first uses `taro`.

Taro's tickets, cards and checks work here as shell commands, and nothing is required: no Paseo daemon, no plugin, no manager. You get tools, not a workflow; the harness's own means start any helper agents.

## Gates

- Leave the label `external-host` on a ticket while you work it here: Paseo's manager and automation leave such a ticket alone.

## Find `taro` and the tracker

1. Find `taro`: it is `bin/taro` in the Taro plugin's folder, and needs Node 22.18 or newer and `git`. Put that folder's `bin/` on your `PATH`, or call the file by its absolute path.
2. Find the tracker, a folder of ticket files, and pass it as `--tracker <path>` or set `$TARO_TRACKER`. A Paseo project's tracker is `~/.paseo/plugin-data/taro/home/projects/<name>/tracker`.
   If you only want to try commands: make a tracker with `mktemp -d`.
3. Set `--project <name>` or `$TARO_PROJECT` for `check` and `deliver`.

A ticket you create here carries `external-host`. `taro ticket create <title> --paseo` leaves the label off, for a ticket Paseo should work.

## Take over a Paseo ticket, hand it back

1. Pause its owner: `taro ticket pause <ID>`.
2. Take the ticket: `taro ticket edit <ID> --add-label external-host`.
3. Work it.
4. Write a handoff saying what is done, what is left and where the branch is: `taro ticket edit <ID> --append-notes "HANDOFF …"`.
5. Hand it back: `taro ticket edit <ID> --remove-label external-host`, then `taro ticket resume <ID>`.

Pause and resume need the Paseo daemon.

## Ask the user

1. Ask with `taro card ask`.
2. Read the answer with `taro card show <ID> <cardId> --wait 60`. It exits 0 when answered, 5 while open and 6 when withdrawn.

Record each helper agent you start with `taro agent record`.

## Commands

| Command | Daemon |
| --- | --- |
| `taro board [--watch]`: tickets, open cards, agents | no |
| `taro ticket create`, `taro ticket view`, `taro ticket edit`, `taro ticket list` | no |
| `taro card ask`, `answer`, `withdraw`, `show` | no |
| `taro agent record`, `taro agent finish` | no |
| `taro check -- <command>`: logs a result | no |
| `taro deliver <ID>` on an `external-host` ticket | no |
| `taro ticket accept`, `reopen`, `pause`, `resume`, `request-changes`, `change-spec`, `close-round`, `relaunch-owner`; `taro decision answer`, `dismiss` | needs the Paseo daemon; exit 4 when it is not reachable |
| `taro agent start`, `taro agent stop` | needs the Paseo daemon |
| `taro daemon …`, only for a project that builds a Paseo plugin | needs the Paseo daemon |

## Claude Code (tested)

1. Put a line in the project's `CLAUDE.md`: "Read `<plugin folder>/skill/hosts/outside-paseo.md` before using `taro`."
2. Link the plugin's `skill/` folder into `.claude/skills/taro`: it is also a skill.

## Codex

Codex reads `AGENTS.md` in the repository: put the same line there. Untested.

## Other harnesses

Put the same line in whatever file the harness loads for standing instructions (`AGENTS.md` is the common one), or paste this page into the first message. Untested.
