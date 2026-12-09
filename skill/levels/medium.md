# Medium tickets

For the owner of a ticket rated medium, sent when the label is set; a high ticket's owner reads it too.

This level adds a plan the user approves once. After it you build alone, and one independent reviewer checks the work.
Everything else is in `roles/owner.md`.

## Gates

- Commit nothing before the approval, a throwaway feasibility check excepted: the plugin records NO-PLAN or NO-APPROVAL and stops you.
- Never put the plan in the same message as a question.
- A mockup the plan lists must exist before you ask: the plugin holds the approval card while one is missing.

## Steps

1. **Write the plan** after the answer to any question, with that answer in it: `taro ticket edit <ID> --plan` following `templates/plan.md`.
   Keep it to about half a page.
   Put the criteria in its How I'll prove it, so the ticket gets no `--acceptance-criteria`.
2. **Write the criteria as user outcomes**, starting from the brief's: what the user can do or see, and how you will show it.
   A criterion met to the letter while the user would still reject the result is not met.
   Put a mechanism in Choices I made only when the user must check it.
3. **Make the mockups** when the plan adds or changes visible UI, a new element or state on an existing screen included: `reference/images.md`, Plan mockups.
   List each in the plan's Mockups section for someone who has not seen the screen.
4. **Ask for approval** as below, and end the turn with `waiting: approval of the <ID> plan`.
5. **Record the answer** as "The approval" says.

A criterion as a user outcome, and not as a mechanism:

```
- The user can type an answer and press Submit with the keyboard open (phone screenshot)
  not: the field scrolls above the keyboard
```

## The approval

Ask it as a blocking decision:

````
```decision
id: scope-approval
question: Approve the plan for <ID>?
why: <one line>
blocking: true
options:
  - label: Approve
    prompt: Approve the plan for <ID>
recommended: Approve
reason: <why>
```
````

The card shows the plan's Goal, Choices I made, mockups and Size; View plan opens the rest.

- Its Request changes… sends the user's typed words as changes requested: they are never approval. Update the plan and ask again.
  If the words clearly approve ("approve, but skip the review"): record them as approval, put the change into the plan and build.
- On approval, record APPROVAL with the user's exact words (`reference/tickets.md`, Records).
- Set In Progress and end the turn with `waiting: the build page`. The plugin sends `phases/build.md`.
- From then on, decide as `roles/owner.md` "After approval" says.
