# Render Taro's own UI without a daemon

    TARO_PLAYWRIGHT=<playwright module dir> node tools/render.mjs <component> <fixture> <light|dark> <out.png> [click text…]

A state a fixture cannot start in is reached by pressing text, as `tools/shot.cjs` does: `… many-children dark out.png "children done"` draws the card with its children list open.
    node tools/render.mjs --list

It bundles one component with esbuild, with `react-native` aliased to `react-native-web` and the
host modules (`@getpaseo/plugin/client*`) replaced by the stubs in `stubs/`, mounts it in headless
Chromium and screenshots it at 390 px wide, twice the pixel density. A render takes about 3 to 6 seconds.

- `useRpc` answers from the fixture's `rpc` handlers (none needed for a plain card); a call with no
  handler fails the render with the RPC's name.
- `Icon` draws the real lucide glyph by name (Paseo draws lucide too).
- `usePaseo` throws: a component that reads the host's agent or workspace data cannot be mounted
  here. Use the daemon path (`tools/testing-with-paseo.md`, "Throwaway daemon") for it, for anything that needs
  the phone's native modules, keyboard or safe areas, and for a screen drawn inside Paseo's chrome.
- Colours come from `theme.ts`: Paseo's default light and dark palettes, copied (the package ships
  only the type). `theme.test.ts` fails when a colour no longer appears in Paseo's web app.

Mountable now: `ticket-card` (with its waiting-on-background fixtures), `board`, `plan-card` (the plan as a card with its buttons), `plan-card-phone` (the same card as a ticket on a phone's board, brief), `ticket-view` (View plan), `new-project` (Add project: its picker, press a project to reach its form), `plan-page` (the plan as a page alone, 760 px wide; its `page` fixture has screens with drawn mockups, and `page-changed` marks it against the plan asked before) and `accept-card` (a low ticket's Accept card, its plan under the delivery). All read only `useRpc`, `Icon` and `useToast`, which the harness fakes; a component that calls `usePaseo` cannot be mounted.

Add a component: a fixtures file in `fixtures/` (the card ones build a `Card` through `CardSchema`, so a
contract change fails them), its names in `registry.ts` and a `mount` in `components.tsx`.
