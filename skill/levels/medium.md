# Medium tickets

For the owner of a ticket rated medium (a high ticket's owner reads it too): a plan the user approves once, then you build alone and one independent reviewer checks the work.
The rest is in `roles/owner.md`.

## Gates

- Commit nothing before the approval, a throwaway feasibility check excepted: the plugin records NO-PLAN or NO-APPROVAL and stops you.
- Never put the plan in the same message as a question.
- A mockup the plan lists must exist before you ask: the plugin holds the approval card while one is missing.

## Steps

1. **Write the plan** after the answer to any question, with that answer in it: `taro ticket edit <ID> --plan` following `templates/plan.md`, about half a page, with its headings word for word ("What you'll see", not "What you will see": the plugin reads them).
   Put the criteria in its How I'll prove it: the ticket gets no `--acceptance-criteria`.
2. **Write the criteria as user outcomes**, starting from the brief's: what the user can do or see, and how you will show it.
   A criterion met to the letter while the user would still reject the result is not met.
   Put a mechanism in Choices I made only when the user must check it.
3. **Make the mockups** (`reference/images.md`, Plan mockups) and list each under its screen in What you'll see, one image per state, as `file — what it shows`, for someone who has not seen the screen.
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

- Its Request changes… sends the user's typed words as changes requested, never approval: update the plan and ask again.
  If the words clearly approve ("approve, but skip the review"): record them as approval, put the change into the plan and build.
- On approval, record APPROVAL with the user's exact words (`reference/tickets.md`, Records).
- Set In Progress and end the turn with `waiting: the build page`; the plugin sends `phases/build.md`. From then on decide as `roles/owner.md` "After approval" says.
