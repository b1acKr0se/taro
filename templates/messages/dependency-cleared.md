<!-- Sent to the manager when a ticket is Done or stops holding an owner slot. Dependents are listed for both; they can start only once the ticket is Done. Placeholders: ticket, status, dependents, afterDone (after-done.md, empty unless a ticket with no parent is Done), recount (recount.md). -->
{{ticket}} is now {{status}}. Tickets that depend on it: {{dependents}}; they can start only once {{ticket}} is Done.

{{afterDone}}

{{recount}}

Dispatch what the cap and the dependencies now allow, oldest first.
To keep a startable ticket queued on purpose, append a HOLD record with the reason (`HOLD <time> — <reason>`); the plugin leaves it alone until a RELEASE record (roles/manager.md).
