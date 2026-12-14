<!-- Sent after the plugin reloaded an agent whose process crashed. Placeholders: error, skill. -->
Your process crashed and the plugin restarted you. The crash said: "{{error}}". Your conversation is intact, but everything running inside you died: background shells, monitors, processes you started (dev servers, watchers), a command you were waiting on.
Check the checkout (`git status`, uncommitted work) and rerun what you were waiting on. Before starting agents or long-running processes, wait while thread usage is above 85% ({{skill}}/reference/paseo.md).
If you are unsure where you were, reread your role page ({{skill}}/roles/) and the pages it names first. Then continue, and end the turn with a status line.
