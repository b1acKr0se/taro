# Images

For anyone who shows the user an image: a plan mockup, a decision option or a delivery screenshot.

## Gates

- Every image is a file in `$TARO_EVIDENCE/<ID>/` (`reference/records.md`, EVIDENCE), with a name
  that says what it shows and a short caption. The plugin fails an EVIDENCE `screenshot:` line
  without a caption, and an option image without one makes the block incomplete.
- Stable requires screenshots for visible changes. Prototype follows `levels/prototype.md`. A reason never replaces them:
  `screenshots: none — nothing drawn: <why>` is for server, test or docs changes.

## Names and captions

The name is shown under the image: never `screenshot-1.png` or `mockup.png`. Name the version, view
and screen, and the theme when it matters.

| Image | Name | Caption |
| --- | --- | --- |
| delivery screenshot | `after-desktop-board.png`, `before-phone-inbox.png`, `after-desktop-dark-board.png` | the text after ` — ` on its EVIDENCE `screenshot:` line |
| plan mockup | `mockup-<what>-<state>-<device>.png` | the `file — what that state shows` line under its screen in the plan's What you'll see (`templates/plan.md`) |
| decision option | `option-<letter>-<what>-<device>.png` | the text after ` — ` on the option's `images:` line |
| image in a message | as above | the alt text: `![the board on a phone](/absolute/path/after-phone-board.png)` |

```
options:
  - label: Floating pills
    prompt: Use floating pills
    images: |
      option-a-floating-pills-phone.png — the notes list on a phone
      option-a-floating-pills-desktop.png — the notes list on a desktop
```

## Plan mockups

| Case | Mockup |
| --- | --- |
| The plan adds or changes visible UI, a new element or state on an existing screen included | one image per state of the changed component (before, after, each option), never a strip, shown with the plan before approval (the plan page sets them side by side); never skip one as "a small tweak" |
| A `shape` ticket's screens, before any code exists | HTML mockups as `levels/shape.md` says, in place of the steps below |
| Work that is not UI, a bug fix that restores the intended look, any change request after approval | none |

1. Render the changed component in a scratch copy (`mktemp -d`, removed afterwards); never draw it,
   because a drawing misleads. Use the project's real code, styles, theme and fixture data at the
   users' screen size: once on the base branch for before, once with a throwaway version of the
   change for after.
   If the project cannot render it: say so under the screen and have a top-tier subagent draw it (`reference/model-tiers.md`).
2. Capture only the changed component (a story, a test renderer, a clipped screenshot), reusing a
   running preview or dev server.
3. Keep each state its own image.
4. Keep the capture script in the repository, so the delivery screenshots run it again.

## Screenshots

1. Choose the shots: only the surfaces the diff touches, cropped to the changed part, one per
   distinct visual change, in one theme and viewport.
   If the change differs in another viewport: add that viewport.
   If it could break on extreme content: add a stress case (longest, most, emptiest).
   If this is a follow-up change: cover only the follow-up's own diff.
2. Choose the themes: a drawn change (an element, style, colour or icon) shows one shot in dark and
   one in light, with every text readable in both. A change of wording alone needs one theme.
3. Use realistic content: real length and markup, neutral names, and data that fills each section
   (a parent with children for a children section).
4. Map the coverage: each screen section or state the diff renders, changes, moves or re-wraps, and
   the screenshot that shows it. When unsure, include it. A changed section with no screenshot is
   not delivered.
5. Capture every shot of the list.
6. Do the user's-eyes pass: read every screenshot against the user's words as a picky user would.
   On each changed screen, note whether label and value columns and row edges line up (in rows that
   share a layout, values start at one x), and any fallback text: Unknown, undefined, null, NaN,
   `{}`, `[object Object]`, an empty label.
7. Fix what the pass finds, and capture again. Also reject mismatched sibling controls, clipped,
   overlapping or covered UI (a keyboard over a button), see-through layers, raw markup or escaped
   HTML, wrong case and leftover debug text.
   One you leave goes in FINAL as a limitation.
8. Record it all from the list: `taro evidence <ID> --list shots.json --deliver` writes the
   `screenshot:`, `coverage:` and `ux:` lines, adds the logged checks and delivers. The `ux:` line
   holds the pass per changed screen, what it fixed, the reviewer's visual verdict when there was
   one, and anything left open. With screenshots, Accept is refused without the coverage map and the
   `ux:` line.

```
{"ux": "<your user's-eyes result>", "review": "<the review's outcome>", "shots": [{"file": "after-dark-board.png", "caption": "…", "covers": "<section>"}]}
```
