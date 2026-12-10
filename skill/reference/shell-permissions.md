# When Taro answers the ask for you

Read this page when a command was denied, or to know which removals run without a person. In bypass mode the plugin answers some asks by fixed rules, without the user, and notes each answer on your ticket as a PERMISSION record.

| Answer | When |
| --- | --- |
| Allowed | Every removal in the command targets a literal absolute path, or a variable the same command set to one, inside `/tmp/<name>` or your working directory, and the rest of the command only reads (`ls`, `echo`, `test`…). |
| Denied | A removal of `/`, a folder directly under `/`, a system folder, your home or a folder directly in it, your working directory or a folder that contains it, or a path that becomes one of those when a variable in it is empty. The denial names the rule. |
| Waits for the user | Everything else. |
