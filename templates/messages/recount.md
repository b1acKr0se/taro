<!-- The plugin's recount of the queue, filled into every wake-up about the queue as {{recount}}. Placeholders: counting, cap, countingTickets, freeSlots, threads, startable, waiting, held, owned. -->
The plugin's recount, read from Paseo and the tracker when this was written; trust it over your own count:
- Owners counting towards the cap: {{counting}} of {{cap}} ({{countingTickets}}), so {{freeSlots}} free. Threads: {{threads}}.
- Queued and startable now (no unmet dependency, no HOLD), oldest first: {{startable}}.
- Waiting on dependencies: {{waiting}}. Held: {{held}}.
- Queued but already with an owner (counted above): {{owned}}.
Owners of tickets in Awaiting acceptance, Done or Cancelled do not count, even while they are alive, and child tickets never count. If this message waited for threads, recount before dispatching.
