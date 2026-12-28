# Testing and screenshots against Paseo

Moved out of AGENTS.md: read it when a change is visible or needs a running daemon.
The rule that matters first is in AGENTS.md: never touch the real daemon.

## Looking at the UI

Never test against the real daemon (below). Pick the cheapest tool that can show what you changed:

1. **One Taro component, no daemon** (3 to 6 seconds): `tools/render.mjs` bundles it with
   `react-native-web`, fakes the host hooks (`useRpc` answers from the fixture) and screenshots it in
   headless Chromium. Mountable: `new-project`, `ticket-card`, `board`, `plan-card` (`plan-card-phone` = on a phone's board), `ticket-view` (View plan), `plan-page` (the plan alone at a wide pane's width), `accept-card`;
   `--list` names their fixtures; fixtures and palettes live in `tools/render/` (`tools/render/README.md`).

       TARO_PLAYWRIGHT=<playwright module dir> node tools/render.mjs ticket-card long-title dark out.png

2. **A throwaway daemon** (about 46 seconds before a card is on screen), only for what the harness
   cannot mount: components that read the host's agents or workspaces (`usePaseo`), the phone's
   keyboard, safe areas and native modules, and a screen inside Paseo's own chrome.

A change that adds or restyles something drawn is shown in dark and in light, on each screen it touches.

## Throwaway daemon — never the real one

**Never** run `paseo daemon restart`, `paseo plugin reload|install|remove` or anything else against the
real daemon (`~/.paseo`, port 6767): it runs the user's agents, including you. Use a daemon with its own
home and port, unique to your ticket:

    PORT=68$((RANDOM % 90 + 10)); HOME_DIR=/tmp/paseo-$TICKET_ID
    mkdir -p $HOME_DIR
    printf '{"version":1,"daemon":{"listen":"127.0.0.1:%s"},"pluginsEnabled":true,"features":{"webUi":{"enabled":true}}}' $PORT > $HOME_DIR/config.json
    nohup paseo daemon run --home $HOME_DIR > $HOME_DIR/run.log 2>&1 &
    paseo plugin install "$PWD" --home $HOME_DIR      # your worktree
    paseo plugin reload taro --home $HOME_DIR          # after each change
    paseo plugin logs taro --home $HOME_DIR

Installing writes `plugins` into that home's `config.json`: keep that key if you rewrite it.
Subagents here can use `taro daemon start <ID>` and `taro daemon stop <ID>` instead.

- Drive RPCs: `TARO_DAEMON_URL=ws://127.0.0.1:$PORT/ws node tools/rpc.mjs <wire name> '<json>'`.
- Screenshots of Paseo's web app (`http://127.0.0.1:$PORT/`; usage in each header, `=` prefixes an exact
  click text, `COLOR_SCHEME=dark` for dark): `node tools/shot.cjs <playwright module>
  http://127.0.0.1:$PORT/ out.png "Taro" [click text…]`; phone size `TARO_WEB_URL=… node tools/phone.cjs
  <playwright module> out.png [click text…]`; a field with the keyboard open `node tools/keyboard.cjs
  <playwright module> http://127.0.0.1:$PORT/ out "<placeholder>" [click text…]`. Find a Playwright
  module with `find / -path '*/node_modules/playwright/package.json' 2>/dev/null`.
  Only a part of a long view (a plan, a card): `node tools/clip-shot.cjs <playwright module> <url> out.png
  "<from text>" "<to text>" [click text…]` clips from one text to another in a tall window (`PHONE=1` for a phone).
- Delivery screenshots in one browser: `node tools/shots.cjs <playwright module> shots.json
  $TARO_EVIDENCE/<ID>` captures every shot of the list `taro evidence <ID> --list shots.json` reads
  (fields in its header; `skill/reference/images.md`, Screenshots), e.g.
  `{"file": "after-dark-board.png", "caption": "…", "covers": "<section>", "url": "…", "clicks": ["…"], "theme": "dark", "width": 390}`.
- For end-to-end runs, onboard a scratch git repository (not this one) with cheap models
  (Sonnet/Haiku); agents on a throwaway daemon cost real money, so keep runs short. Make the repository
  the `mktemp -d` directory itself and print its path:
  `R=$(mktemp -d /tmp/notes-app.XXXXXX); git -C "$R" init -q -b main; echo "$R"`.
- Each Claude agent costs about 65 of the host's 2,048 threads. Before starting agents, daemons or many
  processes, wait while `/sys/fs/cgroup/pids.current` is above 85% of `pids.max`. After a crash
  restart, check the worktree and rerun what died.
- When done, stop your daemon: `paseo daemon stop --home $HOME_DIR` (or kill its pid). Check
  `ps -eo pid,ppid,etime,args` for leftovers (its plugin process, a `git` reparented to PID 1), kill
  them by pid, and delete the home and scratch repository by their literal paths:
  `rm -rf -- /tmp/paseo-TR-012 /tmp/notes-app.Ab12Cd` (`skill/reference/shell.md`; a target worked out
  by a command, such as `"$(dirname $R)"`, stops you for approval).
