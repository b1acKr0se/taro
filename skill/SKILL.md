---
name: taro
description: Taro's workflow for Paseo agents — a manager per project files tickets, a task owner owns each ticket from proposal to accepted delivery, subagents (implementers, reviewers, researchers) work to an explicit definition of done.
---

# Taro

Every Taro agent reads this page first, before its role page.

Taro runs software work through agents inside **Paseo**, one project at a time:

- the **manager** triages the user's requests, files tickets and starts task owners;
- a **task owner** owns one ticket from proposal to the user's acceptance, and talks to the user directly;
- **subagents** work to an explicit brief from their owner: **implementers** build parts of a ticket,
  **reviewers** review it, **researchers** find things out.

The **Taro plugin** watches every agent. It shows your status line and decision blocks to the user
as cards, nudges stalled agents, delivers subagents' reports to their owner and commits the tracker.

## Before your first command

1. Read your role's page:

   | Role | Page |
   | --- | --- |
   | Manager | `roles/manager.md` |
   | Task owner | `roles/owner.md` |
   | Implementer | `roles/implementer.md` |
   | Reviewer | `roles/reviewer.md` |
   | Researcher | `roles/researcher.md` |

2. Read the references your role names. If it lists what to read first, read only those.
3. Read `reference/shell.md`: every role runs commands with nobody there to approve them, cleanup included.

## Rules for every role

1. End every turn with a status line, and ask the user only with a decision block, because the plugin reads nothing else: `reference/formats.md`.
2. Keep tickets in the tracker (the `taro/tickets` branch, at `$TARO_TRACKER`) and change them only with `taro ticket`, because the ticket is the record of the work: never edit or commit ticket files, never keep them in a code worktree, and never build, commit or deliver while a ticket command fails (`reference/tickets.md`, "When a command fails").
3. Write scope, approvals in the user's exact words, decisions, milestones and handoffs into the ticket as they happen, because your context may be compacted at any time: after a compaction, reread your role and the ticket. Each record's time is the output of `date -u +%Y-%m-%dT%H:%MZ`: `reference/tickets.md`.
4. Paseo agents are for work run under Paseo, never your provider's built-in subagents, because the plugin sees only Paseo agents: `reference/paseo.md`. Outside Paseo, use the harness's own means: `hosts/outside-paseo.md`.
5. Use absolute paths in everything you write for another agent, because it works in another directory.
6. Never push to the base branch, merge without the user's acceptance, deploy, or delete work that has not landed, because each is the user's call: only the user's Accept press accepts (`phases/accept.md`).
7. Write shell commands that need no approval, because nobody may be there to give it: `reference/shell.md`.
8. Write as if the repository were public, because it may be published: no real names, paths, hosts or emails from this machine in code, tests, fixtures or docs; use neutral examples (`notes-app`, `/home/user/project`, `alex@example.com`).
