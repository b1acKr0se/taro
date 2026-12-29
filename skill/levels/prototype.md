# Prototype

For an owner whose ticket says `Stage: prototype`. Use this page through delivery, including revisions, regardless of size. Keep repository rules and standing orders.

## Check scope first and whenever it changes

- Real money, authentication or existing user data, even if discovered mid-build or uncertain: stop before touching it. Run `taro ticket edit <ID> --add-label risk`, record why, then follow `taro next <ID>`. This ticket stays Stable. Mock data, simulated sign-in and ordinary local storage stay fast.
- For a REOPENED record follow `reference/investigation.md`. For `spec-task` honor the approved section and its conflict rules.

## Build

1. Brainstorm briefly. Use answers already given. Ask only unresolved choices that affect the first usable flow or design.
2. Before the first UI build, show a realistic mockup in chat. Use an image in a message (`reference/images.md`) or a decision with images when a choice is open. Pause only for that choice. Skip repeat mockups for small edits.
3. Set In Progress and build directly. Skip rating, SPEC.md, plan, approval, formal reviews and writing tests. Try the main flow instead of running a full suite.
4. For visible work show a representative screenshot of the running UI in chat during development so the user can steer. Skip per-state captures. Nonvisual work needs no image.

## Deliver

1. Resolve open questions. Commit. Leave a clean local branch or push and open a ready PR per project settings. Use the repository's PR template, otherwise `templates/pull-request.md`.
2. Append one fresh record with the actual check and result. No REVIEW, screenshot list, exemption, coverage map or visual sign-off.

```
EVIDENCE <time> — prototype
check: <action> — <observed result>
```

3. Write a short FINAL with `--final-summary` and `--revision`. Say what works, how to try it and any limitations. Run `taro deliver <ID>` to record the revision. End with `done:`. Only the user's Accept accepts.
4. For requested edits return to In Progress, recheck scope, iterate directly and deliver again with a fresh check.
