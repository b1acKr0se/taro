# Several questions on one card

An owner reads this page when it needs two to four answers before its next step and its plan is not yet approved; the manager reads it when it starts a new project (`reference/new-project.md`).

## Gates

- Put questions on one card only when they are independent: no answer changes another's options. When one answer would change what you ask next, ask that question alone, then the next after its answer.
- Owners: ask several at once only before your plan's approval; after it, the plugin holds back a card of several questions like any second question, so ask one at a time.
- Keep `scope-approval` a single question.
- Withdraw the card whole: it is one decision.

## Steps

1. Write one decision block with `questions:`, a list of two to four items, in place of the top-level `question` and `options`.
2. Keep `id`, `blocking` and `status` at the top. Leave out `default`: each question waits for the user.
3. Give each item a `header` of at most 24 characters, unique on the card: it is the question's tab and pill.
4. Give each item the fields of a single question, under the same rules: `question`, `why`, `options`, `recommended`, `reason` (`reference/formats.md`).
5. Read the answers. The user answers on the card one question at a time, but they reach you as one message, a line per question in the card's order:

   ```
   <header>: <option prompt>
   <header>: "<their own words>"
   ```

   The second form, quoted, is an answer the user typed.

## Format

````
```decision
id: export-format
blocking: true
questions:
  - header: Tag format
    question: Should exported notes keep their tags as YAML front matter or as a hashtag line?
    why: Front matter is read by static site tools; hashtags read better in plain editors
    options:
      - label: YAML front matter
        prompt: Write tags as YAML front matter
      - label: Hashtag line
        prompt: Write tags as a hashtag line at the top
    recommended: YAML front matter
    reason: the notes are mostly published through a site generator
  - header: Attachments
    question: What should happen to images attached to notes?
    options:
      - label: Copy beside each note
        prompt: Copy images beside each note
      - label: Leave them out
        prompt: Leave images out of the export
    recommended: Copy beside each note
    reason: an export should open without the app
```
````
