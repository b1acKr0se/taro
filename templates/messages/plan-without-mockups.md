<!-- Sent when an owner asked `scope-approval` and its plan lists a mockup that is not ready. Placeholders: {{ticket}}, {{missing}}, {{skill}}. -->
Your `scope-approval` for {{ticket}} was not shown to the user: the plan's mockups still lack {{missing}}.
Do one of these, then ask `scope-approval` again in a later turn:
- Make the image: one image per state of the changed component, rendered from the project's real code, never drawn, in `$TARO_EVIDENCE/{{ticket}}/`, named `mockup-<what>-<state>-<device>.png`, listed under its screen in What you'll see.
- Take its line out of the plan (`taro ticket edit {{ticket}} --plan …`). A plan needs mockups when it adds or changes visible UI.
How to make one, and when to skip it: {{skill}}/reference/images.md, Plan mockups.
