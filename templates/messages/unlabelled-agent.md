<!-- Sent to an owner when an agent it started has none of Taro's labels. Placeholders: agent, id, ticket, skill. -->
You started {{agent}} without Taro's labels: the board does not list it, the plugin neither supervises it nor delivers its report, and a permission ask from it would show no card. Paseo cannot add labels to a running agent.
1. Archive it: `taro agent stop {{id}}`.
2. Start it again with `taro agent start <job> {{ticket}} --model <model> --brief-file <file> --task "<task>"`, which adds the labels and environment ({{skill}}/reference/paseo.md, "A subagent").
3. End your turn with a status line.
