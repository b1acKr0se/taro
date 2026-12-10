# Taro — developer guide

A Paseo plugin (0.11.2). This repository is also run as a Taro project, so the plugin you change
is the one supervising you: change it carefully. The tracker tickets (intent, plan, approvals,
EVIDENCE, FINAL) are the record of what was built, why and how it was verified.

## Layout and rules

- `index.server.ts` / `index.client.tsx`: wiring only. `server/` (daemon side, Node), `client/`
  (React Native; may import only `react`, `react-native`, `@tanstack/react-query`, `zod`,
  `@getpaseo/plugin*`), `shared/` (zod contracts and pure logic, no Node, no React). A code file at
  the root other than the two entries fails Paseo's compile.
- No runtime dependencies: everything is a devDependency (`server/host-imports.test.ts` guards it).
  Paseo types come from `server/host-types.ts`, never `@getpaseo/client` in reachable code.
- RPC wire names match `/^[a-z][a-z0-9._-]*$/`. Colours only from `theme.colors`, except the
  image viewer's opaque black backdrop and white controls (`VIEWER` in `client/image-view.tsx`) and
  GitHub's merged purple on a Done card's PR (`GITHUB_MERGED` in `client/github-colors.ts`) and
  Paseo's white shimmer band over a running tool call (`SHIMMER_LIGHT` in `client/shimmer.ts`) and
  the project avatars' ten tones with their white letter (`AVATAR_COLORS` in `shared/project-avatar.ts`, ported from Paseo's sidebar).
  Every `Text`, `TextInput` and `CentredLabel` sets a theme colour or sits inside a `Text` that does:
  the platform default is black, unreadable in dark theme (TR-170). `client/text-colour.test.ts`
  fails on one; a piece of inline text built in another function says so with an
  `inherits colour` comment on the line above.
- Client code reaches the phone's Hermes from source, without Metro: no classes (use a factory
  function returning an object), and never capture a `for…of` loop variable in a closure (use
  `.map`). `server/client-bundle.test.ts` compiles the client as Paseo does and fails on either;
  it also loads the bundle in a Hermes VM (`hermes-engine-cli`) as the phone app does and fails
  when the load throws or `contribute()` stops registering the Taro screen.
- Composer attachments on the phone (TR-036, decision 53) use Expo native modules Paseo's app ships
  for its own composer, through the undocumented `globalThis.expo.modules` (`ExponentImagePicker`,
  `ExpoClipboard`, `ExpoDocumentPicker`, `ExponentFileSystem`, and `ExpoImageManipulator` to
  shrink an image over the agent's limit, TR-037): names and functions are in
  `client/attachment-sources.ts`. Look a module up when it is used, never at module scope. If the
  phone stops offering Add image, Paste image or Upload file after a Paseo update, or refuses every
  large photo as one that "could not be made smaller", a module was renamed or reshaped there.
- The image viewer keeps its top bar below the macOS desktop app's traffic lights (TR-048) by reading
  `window.paseoDesktop`, the undocumented object Paseo's desktop shell injects (`windowChromeMode`,
  `platform`): `client/window-chrome.ts`; full screen comes from its `window.getCurrentWindow()`
  (`client/desktop-window.ts`), whose calls may answer with a promise, a plain value or nothing
  (`onResized` returns a plain unsubscribe; assuming a promise failed the plugin, TR-054), so every
  call there is feature-detected and guarded. If the ✕ sits under the window controls again after a
  Paseo update, that object was renamed or reshaped. The viewer sits in an error boundary
  (`client/error-boundary.ts`, a constructor function, as classes are out).
- The project tab row (`client/project-tabs.tsx`, TR-214) pins New project outside the scrolling tabs so a phone
  never scrolls to it, draws Inbox on a wide screen as a bell-and-word button with a count badge apart from the tabs, and reorders projects by
  press-and-hold then drag (`PanResponder`, only a lifted tab takes the drag). The order is the daemon's
  `project-order.json` in the Taro home (`server/project-order.ts`): newest project on the left until the user drags.
- Kept view state (the screen's view, drafts, the timeline cache) lives on `globalThis` slots
  (`client/kept.ts`): Paseo's app unloads every plugin when it disconnects and evaluates the bundles
  again on reconnect. Change a kept field's type and it starts over; version the slot.
- Text fields on the phone use `KeyboardScrollView` or `useRevealFocused()` (`client/keyboard.tsx`);
  a plugin cannot import `react-native-keyboard-controller`.
- Full-screen views (modals, sheets, viewers) clear the phone's status bar through
  `client/safe-area.tsx` (TR-165): `FullScreenModal` draws under Android's status bar, and `SafeArea`
  (top), `BottomSafeArea` (a bottom sheet) or `statusBarInset()` keeps content clear of it. React
  Native's `SafeAreaView` pads only on iOS, and the web shows no status bar, so a header drawn under
  Android's clock passes every desktop check (TR-042, TR-165). `client/safe-area.test.ts` fails on
  `Modal`, `SafeAreaView` or `StatusBar` taken from react-native elsewhere. For a plain titled sheet,
  prefer the host's `Modal` (`@getpaseo/plugin/client/react-native`): it owns the safe area.
- After any compaction a Claude manager or owner rereads its rules through a SessionStart hook
  (matcher `compact`) the plugin merges into `.claude/settings.local.json` in its working directory
  when its session opens (`server/compact-hook.ts`; Paseo lets a plugin change only a session's env).
  The merge edits the text in place, so a user's own file keeps every other byte, and the hook prints
  `<plugin data>/reload/$PASEO_AGENT_ID.md` only while the skill folder exists, always exiting 0.
- Claude owners and subagents start trimmed (TR-139): the `before("agent.create")` hook adds
  `disallowedTools` (Paseo's MCP server and the built-in tools no role uses) for an agent carrying
  `TARO_PROJECT` outside a manager's home, and turns Paseo's agent skills and `loop` off through
  `skillOverrides` in the same settings file; the manager is untouched. The lists are in
  `shared/agent-trim.ts`, with the evidence rule for changing them. A later turn that reaches for
  one adds a TOOL-MISS note to its ticket; a start above 30k tokens adds a CONTEXT note. If a role
  needs a new tool (a skill or template tells agents to use one), check it is not on those lists.
- Images over Claude's limit (5 MB of base64, about 3.75 MB of file) are shrunk when attached
  (`client/image-shrink.ts`); Paseo's own cap is 10 attachments and 30 MB a message.
- Code adapted from FirstMate (MIT) or ported from Paseo (Apache-2.0) keeps its header comment and
  its entry in `THIRD_PARTY_NOTICES.md`. The plugin theme has no `borderAccent` or `surface3`.
- Tickets are Taro's own files on the `taro/tickets` branch: `tickets/<ID>.md`, one `key: <JSON>`
  frontmatter line per field, sections between `<!-- taro:… -->` markers. Every write goes through
  one locked path in `server/ticket-store.ts`. The `taro` command (`bin/taro`) runs `.ts` under
  Node ≥ 22.18 type stripping, so every file reachable from `server/taro-cli.ts` uses erasable
  syntax (no enums, namespaces or parameter properties), `.ts` import extensions and no npm packages.
- Every button action also has a `taro` command (`taro ticket accept|reopen|…`, `taro decision answer|dismiss`, TR-258;
  `skill/reference/actions.md`): it speaks the daemon's websocket as `server/daemon-cancel.ts` does and calls the same RPC
  (`server/plugin-rpc.ts`, wire names in `ACTIONS` in `server/taro-cli.ts`). A new button action adds its row there; the test
  in `server/taro-cli-actions.test.ts` checks each input against the contract.
- An owner's child agent without `taro.project` (found by `paseo.parent-agent-id`, `server/unlabelled-agents.ts`, TR-259) cannot be labelled
  afterwards: each minute's sweep messages the owner, notes the ticket once and keeps a board alert until the agent is archived.
- Agent-facing text lives in `skill/` (what agents read) and `templates/` (what the plugin writes or
  sends), never in code. An owner reads `roles/owner.md` and its level's page (`skill/levels/`); each
  phase's page (`skill/phases/`) is sent by the plugin once when the phase starts (`shared/next-step.ts`
  picks it from the ticket, `server/next-step.ts` fills it) and printed again by `taro next <ID>`. A rule
  the plugin enforces is one line there, its message says the rest. Every page has a word budget in
  `skill/word-budget.test.ts`, and the text names no ticket numbers (history lives in the tracker).
- Comments explain why, briefly. Full identifiers, no abbreviations.

## Paseo plugin API essentials

- `index.client.tsx` exports `contribute(client)`: `addScreen` (string `params`),
  `addSidebarHeaderItem`, `addWorkspacePanel`, `addTimelineTransformer` / `addTimelineRenderer`.
  A transformer's `transform({ item, phase })` is synchronous: `undefined` keeps Paseo's item,
  `{ items }` replaces it with plugin items, `[]` hides it; a plugin item cannot reuse Paseo's
  rendering, so Taro draws the message text too. `props.navigation` may be undefined on older hosts.
- Server calls are `rpc(contract, input)` against zod contracts in `shared/contracts.ts`.
- The `before("agent.session_open")` hook also runs on resume; it sees the working directory and
  title but not labels, so Taro agents are recognised by working directory. Env set there reaches
  the agent's shell.
- Since Paseo 0.13.0 the `agent.turn_ended` hook's `timeline` is always empty (deprecated): supervision
  reads the turn from `paseo.agents.ref(id).timeline.refetch` (projected), cut at the hook's `turnId`
  (TR-233). Each turn end logs what it read (`[taro] <id> turn ended …`); a missed status line or card
  starts there.
- Each Claude agent costs about 65 of the host's 2,048 threads. Subagents on this repository: test
  with a throwaway daemon (`taro daemon start <ID>`, then `taro daemon stop <ID>`; below), wait while
  `/sys/fs/cgroup/pids.current` is above 85% of `pids.max` before starting agents, daemons or many
  processes, stop what you started when done, and after a crash restart check the worktree and rerun
  what died.

## Checks

    npm install
    npm run typecheck
    npm test

Put pure logic in `shared/` or plain `.ts` files so vitest can import it (a test importing a `.tsx`
that pulls in React Native fails to parse).

## Rendering one component — no daemon (TR-309)

For a mockup or a screenshot of one of Taro's own components, use `tools/render.mjs` first: it bundles
the component with `react-native-web`, fakes the host hooks (`useRpc` answers from the fixture) and
screenshots it in headless Chromium in 3 to 6 seconds (`tools/render/README.md`; mountable: `ticket-card`, `board`, `plan-card`, `ticket-view` = View plan; `--list` names their fixtures):

    TARO_PLAYWRIGHT=<playwright module dir> node tools/render.mjs ticket-card long-title dark out.png

The daemon path below took about 46 seconds on this host before any card was on screen (daemon start 4 s,
plugin reload 25 s, screenshot 17 s, with no project or ticket yet). Keep it for what the harness cannot mount: components that
read the host's agents or workspaces (`usePaseo`), the phone's keyboard, safe areas and native modules,
and a screen inside Paseo's own chrome. Its fixtures and palettes live in `tools/render/`.

## Testing against Paseo — never the real daemon

**Never** run `paseo daemon restart`, `paseo plugin reload|install|remove` or anything else against
the real daemon (`~/.paseo`, port 6767): it runs the user's agents, including you. Use a throwaway
daemon with its own home and port, unique to your ticket:

    PORT=68$((RANDOM % 90 + 10)); HOME_DIR=/tmp/paseo-$TICKET_ID
    mkdir -p $HOME_DIR
    printf '{"version":1,"daemon":{"listen":"127.0.0.1:%s"},"pluginsEnabled":true,"features":{"webUi":{"enabled":true}}}' $PORT > $HOME_DIR/config.json
    nohup paseo daemon run --home $HOME_DIR > $HOME_DIR/run.log 2>&1 &
    paseo plugin install "$PWD" --home $HOME_DIR      # your worktree
    paseo plugin reload taro --home $HOME_DIR          # after each change
    paseo plugin logs taro --home $HOME_DIR

- Drive RPCs: `TARO_DAEMON_URL=ws://127.0.0.1:$PORT/ws node tools/rpc.mjs <wire name> '<json>'`.
- Look at the UI: Paseo's web app is served at `http://127.0.0.1:$PORT/`. Screenshots:
  `node tools/shot.cjs <playwright module> http://127.0.0.1:$PORT/ out.png "Taro" [click text…]`
  (prefix a click text with `=` for an exact match), phone size: `TARO_WEB_URL=… node tools/phone.cjs
  <playwright module> out.png [click text…]`. Any installed Playwright module works;
  find one with `find / -path '*/node_modules/playwright/package.json' 2>/dev/null` and pass its
  directory. A text field with a phone keyboard open (simulated): `node tools/keyboard.cjs
  <playwright module> http://127.0.0.1:$PORT/ out "<placeholder>" [click text…]` (usage in its header).
  `COLOR_SCHEME=dark` draws Paseo's dark theme with `shot.cjs` and `phone.cjs`: a change that adds
  or restyles something drawn shows each screen it touches in dark and in light (TR-170).
- Delivery screenshots in one browser: `node tools/shots.cjs <playwright module> shots.json
  $TARO_EVIDENCE/<ID>` captures every shot of the list `taro evidence <ID> --list shots.json` reads
  (`skill/reference/images.md`, Screenshots). Each shot adds the capture fields to `file`, `caption` and
  `covers`: `"url"` (required), `"clicks"` (texts, `=` prefix for an exact match), `"theme"`
  (`dark`|`light`), `"width"`/`"height"` (default 1440x900) and `"selector"` (crop to it), e.g.
  `{"file": "after-dark-board.png", "caption": "…", "covers": "<section>", "url": "…", "clicks": ["…"], "theme": "dark", "width": 390}`.
- Onboard a scratch git repository (not this one) with cheap models (Sonnet/Haiku) for end-to-end
  runs; agents on a throwaway daemon cost real money, so keep runs short. Make the repository the
  `mktemp -d` directory itself and print its path: `R=$(mktemp -d /tmp/notes-app.XXXXXX); git -C
  "$R" init -q -b main; echo "$R"`.
- Installing writes `plugins` into that home's `config.json`; keep that key if you rewrite it.
- Stop your daemon when done: `paseo daemon stop --home $HOME_DIR` (or kill its pid), then check
  `ps -eo pid,ppid,etime,args` for leftovers (its plugin process, a `git` reparented to
  PID 1), kill them by pid, and delete the home and the scratch repository by their literal paths:
  `rm -rf -- /tmp/paseo-TR-012 /tmp/notes-app.Ab12Cd` (`skill/reference/shell.md`; a target worked
  out by a command, such as `"$(dirname $R)"`, stops you for approval).
- The stop button and Escape end a turn straight over the daemon's websocket (TR-201,
  `server/daemon-cancel.ts`): the SDK has no cancel and `paseo stop` takes about a second to start.
  It reads Paseo's undocumented `paseo.pid` (`listen`) and `local-credential` in the daemon's home and
  speaks its `hello` / `cancel_agent_request` messages; when any of that fails it falls back to the
  CLI and logs why. If stopping turns slow again after a Paseo update, look for that log line.
- Every command the plugin runs goes through `server/process.ts`: its own process group, killed
  whole on a timeout or the plugin's stop. Never `spawn` elsewhere.

## Commits

Conventional Commits: `<type>: <summary>`, type one of `feat`, `fix`, `refactor`, `docs`, `test`,
`chore` (`perf` and `build` only when really needed); never `change:`. A behaviour change is `feat`
(new capability) or `fix` (wrong behaviour); restructuring is `refactor`. Keep the summary short and
imperative, with no ticket number (put it in the body if needed).

## Delivery

The user reloads the real plugin after merging.
