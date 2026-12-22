---
name: group
description: Report several repositories as one project. Optional; lists, adds or removes project groups.
disable-model-invocation: true
allowed-tools: Bash(node *)
---

# Timelog Groups

1. Run the script with the user's arguments. Quote a
   group name that has spaces:
   ```
   node ${CLAUDE_PLUGIN_ROOT}/scripts/group.mjs $ARGUMENTS
   ```

2. The script accepts:
   - nothing: list groups and ungrouped repositories
   - `add NAME REPO...`
   - `remove REPO...`

3. If the user describes the change in words, list first,
   then use the exact repository names from the list.

4. Show the output, with any notes.
