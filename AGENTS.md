# Taro — developer guide

A Paseo plugin (0.11.2). This repository is also run as a Taro project, so the plugin you change is
the one supervising you: change it carefully. The tracker tickets hold what was built, why and how it
was verified.

## Layout

- `index.server.ts` / `index.client.tsx`: wiring only. A code file at the root other than these two
  fails Paseo's compile.
- `server/`: daemon side, Node. `shared/`: zod contracts and pure logic, no Node, no React.
- `client/`: React Native. It imports only `react`, `react-native`, `@tanstack/react-query`, `zod`
  and `@getpaseo/plugin*`.
- `skill/` is what agents read and `templates/` is what the plugin writes or sends: agent-facing text
  never lives in code.

## Code rules

Each rule names what enforces it.

**Everywhere**
- No runtime dependencies: everything is a devDependency (`server/host-imports.test.ts`). Paseo types
  come from `server/host-types.ts`, never `@getpaseo/client`.
- RPC wire names match `/^[a-z][a-z0-9._-]*$/`.
- Every command the plugin runs goes through `server/process.ts` (own process group, killed whole on a
  timeout or stop). Never `spawn` elsewhere.
- Code adapted from FirstMate (MIT) or ported from Paseo (Apache-2.0) keeps its header comment and its
  entry in `THIRD_PARTY_NOTICES.md`.
- Comments explain why, briefly. Full identifiers, no abbreviations.
- Put pure logic in `shared/` or plain `.ts` files: vitest cannot parse a `.tsx` that pulls in React
  Native.

**Client (phone and desktop)**
- The phone's Hermes loads the client from source, without Metro: no classes (use a factory function
  returning an object) and never capture a `for…of` variable in a closure (use `.map`).
  `server/client-bundle.test.ts` compiles the client as Paseo does, fails on either, and loads the
  bundle in a Hermes VM (`hermes-engine-cli`): it fails when the load throws or `contribute()` stops
  registering the Taro screen.
- Colours come from `theme.colors` only. Exceptions: `VIEWER` (`client/image-view.tsx`),
  `GITHUB_MERGED` (`client/github-colors.ts`), `SHIMMER_LIGHT` (`client/shimmer.ts`) and
  `AVATAR_COLORS` (`shared/project-avatar.ts`). The plugin theme has no `borderAccent` or `surface3`.
- Every `Text`, `TextInput` and `CentredLabel` sets a theme colour or sits inside a `Text` that does:
  the platform default is black, unreadable in dark theme. `client/text-colour.test.ts` fails on one;
  inline text built in another function says so with an `inherits colour` comment on the line above.
- Text fields use `KeyboardScrollView` or `useRevealFocused()` (`client/keyboard.tsx`): a plugin cannot
  import `react-native-keyboard-controller`.
- Full-screen views clear the phone's status bar through `client/safe-area.tsx`: `FullScreenModal`,
  then `SafeArea` (top), `BottomSafeArea` (bottom sheet) or `statusBarInset()`. React Native's
  `SafeAreaView` pads only on iOS and the web shows no status bar, so a header under Android's clock
  passes every desktop check. `client/safe-area.test.ts` fails on `Modal`, `SafeAreaView` or
  `StatusBar` from react-native elsewhere. For a plain titled sheet use the host's `Modal`
  (`@getpaseo/plugin/client/react-native`).
- Kept view state (view, drafts, timeline cache) lives on `globalThis` slots (`client/kept.ts`): Paseo
  unloads every plugin on disconnect and evaluates the bundles again on reconnect. Changing a kept
  field's type resets it, so version the slot.
- Images over Claude's limit (5 MB of base64, about 3.75 MB of file) are shrunk on attach
  (`client/image-shrink.ts`). Paseo's own cap is 10 attachments and 30 MB a message.

**Paseo internals we rely on (undocumented; look here after a Paseo update)**
- Phone composer attachments use Expo modules through `globalThis.expo.modules` (`ExponentImagePicker`,
  `ExpoClipboard`, `ExpoDocumentPicker`, `ExponentFileSystem`, `ExpoImageManipulator`), listed in
  `client/attachment-sources.ts`. Look a module up when used, never at module scope. If Add image,
  Paste image or Upload file vanish, or every large photo "could not be made smaller", a module was
  renamed.
- The image viewer reads `window.paseoDesktop` (`windowChromeMode`, `platform`;
  `client/window-chrome.ts`) to stay below the macOS traffic lights, and `getCurrentWindow()` for
  full screen (`client/desktop-window.ts`). Its calls may return a promise, a plain value or nothing
  (`onResized` returns a plain unsubscribe), so every call is feature-detected and guarded. If the ✕
  sits under the window controls again, that object changed. The viewer sits in an error boundary
  (`client/error-boundary.ts`, a constructor function as classes are out).
- The stop button and Escape end a turn over the daemon's websocket (`server/daemon-cancel.ts`),
  reading `paseo.pid` (`listen`) and `local-credential` in the daemon's home and speaking `hello` /
  `cancel_agent_request`. On any failure it falls back to the CLI and logs why: if stopping is slow
  after an update, look for that log line.
- Compaction: the plugin merges a SessionStart hook (matcher `compact`) into
  `.claude/settings.local.json` in a Claude manager's or owner's working directory when its session
  opens (`server/compact-hook.ts`; a plugin can change only a session's env). The merge edits the text
  in place so a user's own file keeps every other byte; the hook prints
  `<plugin data>/reload/$PASEO_AGENT_ID.md` only while the skill folder exists and always exits 0.
- Trimmed agents: the `before("agent.create")` hook adds `disallowedTools` and turns Paseo's agent
  skills and `loop` off (`skillOverrides`) for an agent carrying `TARO_PROJECT` outside a manager's
  home. Lists and the evidence rule for changing them: `shared/agent-trim.ts`. A later turn that reaches
  for a trimmed tool adds a TOOL-MISS note to its ticket; a start above 30k tokens adds a CONTEXT note. If a role needs a new
  tool (a skill or template tells agents to use one), check it is not on those lists.

**Tickets and the `taro` command**
- Tickets are files on the `taro/tickets` branch: `tickets/<ID>.md`, one `key: <JSON>` frontmatter line
  per field, sections between `<!-- taro:… -->` markers. Every write goes through the one locked path
  in `server/ticket-store.ts`.
- `bin/taro` runs `.ts` under Node ≥ 22.18 type stripping: every file reachable from
  `server/taro-cli.ts` uses erasable syntax (no enums, namespaces or parameter properties), `.ts`
  import extensions and no npm packages.
- Every button action also has a `taro` command (`skill/reference/actions.md`). A new button action
  adds its row to `ACTIONS` in `server/taro-cli.ts`; `server/taro-cli-actions.test.ts` checks each
  input against the contract.
- An owner's child agent without `taro.project` (found by `paseo.parent-agent-id`,
  `server/unlabelled-agents.ts`) cannot be labelled afterwards: the minute's sweep messages the owner,
  notes the ticket once and keeps a board alert until the agent is archived.

**Agent-facing text** (`skill/word-budget.test.ts`)
- A rule the plugin enforces is one line in the page; its message says the rest.
- Every page has a word budget, and no page names a ticket number.
- An owner reads `roles/owner.md` and its level's page (`skill/levels/`). The plugin sends each phase
  page (`skill/phases/`) once when the phase starts (`shared/next-step.ts` picks it,
  `server/next-step.ts` fills it); `taro next <ID>` prints it again.

## Paseo plugin API

- `index.client.tsx` exports `contribute(client)`: `addScreen` (string `params`),
  `addSidebarHeaderItem`, `addWorkspacePanel`, `addTimelineTransformer` / `addTimelineRenderer`.
  `transform({ item, phase })` is synchronous: `undefined` keeps Paseo's item, `{ items }` replaces it,
  `[]` hides it. A plugin item cannot reuse Paseo's rendering, so Taro draws the message text too.
  `props.navigation` may be undefined on older hosts.
- Server calls are `rpc(contract, input)` against the zod contracts in `shared/contracts.ts`.
- The `before("agent.session_open")` hook also runs on resume and sees the working directory and title
  but not labels, so Taro agents are recognised by working directory. Env set there reaches the
  agent's shell.
- Since Paseo 0.13.0 the `agent.turn_ended` hook's `timeline` is always empty: supervision reads the
  turn from `paseo.agents.ref(id).timeline.refetch`, cut at the hook's `turnId`. Each turn end logs
  what it read (`[taro] <id> turn ended …`): a missed status line or card starts there.

## Checks

    npm install
    npm run typecheck
    npm test

## Looking at the UI

Never test against the real daemon (below). Pick the cheapest tool that can show what you changed:

1. **One Taro component, no daemon** (3 to 6 seconds): `tools/render.mjs` bundles it with
   `react-native-web`, fakes the host hooks (`useRpc` answers from the fixture) and screenshots it in
   headless Chromium. Mountable: `ticket-card`, `board`, `plan-card`, `ticket-view` (View plan);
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

## Commits and delivery

Conventional Commits: `<type>: <summary>`, type one of `feat`, `fix`, `refactor`, `docs`, `test`,
`chore` (`perf` and `build` only when really needed); never `change:`. A behaviour change is `feat`
(new capability) or `fix` (wrong behaviour); restructuring is `refactor`. Keep the summary short and
imperative, with no ticket number (put it in the body if needed).

The user reloads the real plugin after merging.
