# Images

Every image you show the user (evidence, plan mockups, options) is a file in `$TARO_EVIDENCE/<ID>/` (`reference/tickets.md`, EVIDENCE) with a caption:

- **The name says what it shows**: which version, view and screen, e.g.
  `option-a-floating-pills-phone.png`, `after-desktop-board.png`, `before-phone-inbox.png`. Never
  `screenshot-1.png` or `mockup.png`: the name is shown under the image. Name the theme when it
  matters (`after-desktop-dark-board.png`).
- **Every image has a short caption** saying what it shows: the text after ` — ` in an EVIDENCE
  `screenshot:` line or an option's `images:` line, the alt text of an image in a message
  (`![the board on a phone](/absolute/path/after-phone-board.png)`). A screenshot line without a
  caption fails the evidence check; an option image without one is an incomplete block.
- Plan mockups: `mockup-<what>-<device>.png`, listed in the plan's Mockups section as `file —
  description` (`templates/plan.md`); the description says what changes, not just what is shown. A high ticket's is a screenshot of the
  real component, before beside after.
- Options with images: `option-<letter>-<what>-<device>.png`, so each file says which option it
  belongs to even outside the card. The card shows them under the option:

  ```
  options:
    - label: Floating pills
      prompt: Use floating pills
      images: |
        option-a-floating-pills-phone.png — the notes list on a phone
        option-a-floating-pills-desktop.png — the notes list on a desktop
  ```

## One list for evidence screenshots

`shots.json`: `{"ux": "<your user's-eyes result>", "shots": [{"file": "after-dark-board.png", "caption": "…", "covers": "<section>", "url": "…", "clicks": ["…"], "theme": "dark", "width": 390}]}`.
`node tools/shots.cjs <playwright module> shots.json $TARO_EVIDENCE/<ID>` captures all in one browser;
`taro evidence <ID> --list shots.json --deliver` writes the `screenshot:`, `coverage:`, `ux:` lines, adds the logged checks and delivers.
