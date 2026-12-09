# Images

Anyone who shows the user an image: a plan mockup, a decision option or a delivery screenshot.

## Gates

- Every image is a file in `$TARO_EVIDENCE/<ID>/` (`reference/tickets.md`, EVIDENCE).
- Every image has a name that says what it shows and a short caption. The plugin fails an EVIDENCE
  `screenshot:` line without a caption, and an option image without one makes the block incomplete.
- Any visible change, at every level, has screenshots. A reason never replaces them:
  `screenshots: none — nothing drawn: <why>` is for server, test or docs changes.
- A plan that adds or changes visible UI has a mockup. The plugin holds back a `scope-approval`
  whose Mockups section lacks its images.
- Render mockups, never draw them: a drawing misleads.

## Names and captions

The name is shown under the image: never `screenshot-1.png` or `mockup.png`. Name the version, view
and screen, and the theme when it matters.

| Image | Name | Caption |
| --- | --- | --- |
| delivery screenshot | `after-desktop-board.png`, `before-phone-inbox.png`, `after-desktop-dark-board.png` | the text after ` — ` on its EVIDENCE `screenshot:` line |
| plan mockup | `mockup-<what>-<device>.png` | the plan's Mockups line, `file — description`, where the description says what changes, not just what is shown (`templates/plan.md`) |
| decision option | `option-<letter>-<what>-<device>.png`, so each file says which option it belongs to even outside the card | the text after ` — ` on the option's `images:` line; the card shows the images under the option |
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
| The plan adds or changes visible UI, a new element or state on an existing screen included | one side-by-side image of the changed component, before and after or the options, shown with the plan before approval; never skip one as "a small tweak" |
| Work that is not UI, a bug fix that restores the intended look, any change request after approval | none |

1. Make a scratch copy with `mktemp -d`, and remove it afterwards.
2. Render the changed component from the project's real code, styles, theme and fixture data, at the
   screen size users have: once on the base branch for before, once with a throwaway version of the
   change for after.
   If the project cannot render it: say so in Mockups, and have a top-tier subagent draw it
   (`reference/model-tiers.md`).
3. Capture only the changed component (a story, a test renderer, a clipped screenshot), not the whole
   app. Reuse a running preview or dev server rather than starting one.
4. Join before and after into one image.
5. Keep the capture script in the repository, so the next render and the delivery screenshots run it again.

## Screenshots

1. **Choose the shots.** Capture only the surfaces the diff touches, cropped to the changed part, one
   shot per distinct visual change, in one theme and viewport.
   If the change differs in another viewport: add that viewport.
   If the change could break on extreme content: add a stress case (longest, most, emptiest).
   If this is a follow-up change: the diff is the follow-up's own, and its coverage map and `ux:` line
   list only what it touches.
2. **Choose the themes.** A drawn change (an element, style, colour or icon) shows one shot in dark
   and one in light. A change of wording alone needs one theme.
3. **Use realistic content:** real length and markup, neutral names, and data that exercises each
   section: a parent with children for a children section, a long value for a value column.
4. **Map the coverage.** List each screen section or state the diff renders, changes, moves or
   re-wraps, and the screenshot that shows it. When unsure, include it. A changed section with no
   screenshot is not delivered.
5. **Capture** every shot of the list in one browser run where the project's tooling allows it.
6. **Do the user's-eyes pass.** Open every screenshot and read it against the user's words as a picky
   user would. On each changed screen, write down whether label and value columns and row edges line
   up (in rows that share a layout, values start at one x), and any fallback or placeholder text: Unknown, undefined, null, NaN, `{}`, `[object Object]`,
   an empty label.
7. **Fix what the pass finds**, and re-capture. Reject placeholder text, misalignment, mismatched
   sibling controls, clipped, overlapping or covered UI (a keyboard over a button), see-through
   layers, raw markup or escaped HTML, wrong case and leftover debug text.
   If you leave one: name it in FINAL as a limitation.
8. **Record** it all from one list. `taro evidence <ID> --list shots.json --deliver` writes the
   `screenshot:`, `coverage:` and `ux:` lines, adds the logged checks and delivers. The `ux:` line
   holds the pass per changed screen, what it fixed, the reviewer's visual verdict when there was
   one, and anything left open. With screenshots, Accept is refused without the coverage map and the
   `ux:` line.

```
{"ux": "<your user's-eyes result>", "shots": [{"file": "after-dark-board.png", "caption": "…", "covers": "<section>", "url": "…", "clicks": ["…"], "theme": "dark", "width": 390}]}
```
