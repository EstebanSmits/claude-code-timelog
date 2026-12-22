---
name: report
description: Generate timelog reports (weekly/monthly by project/ticket/model). Use when asked about time spent, billing hours, or activity summaries.
disable-model-invocation: true
allowed-tools: Bash(node *)
---

# Timelog Report

Generate a timelog report using the arguments provided.

## Your task

1. Run the report script with the user's arguments:
   ```
   node ${CLAUDE_PLUGIN_ROOT}/scripts/report.mjs $ARGUMENTS
   ```

2. The script accepts these flags:
   - `--week` (default) or `--month`
   - `--from YYYY-MM-DD` and `--to YYYY-MM-DD`
   - `--by-day`, `--by-project`, `--by-repository`,
     `--by-ticket`, `--by-model`, `--by-branch`,
     `--by-tool` (can be combined)
   - `--timesheet` for project and ticket
   - `--project NAME`, `--repository NAME` and
     `--ticket ID` to filter
   - `--json` or `--csv`

3. Present the output to the user.

## Examples

- `/timelog:report --week --by-ticket`
- `/timelog:report --month --by-project`
- `/timelog:report --json` (for raw data analysis)

## What it shows

- **Attention**: time from Claude's last activity to the
  user's next input. The amount the logs support.
- **Window**: attention plus the time between inputs.
  An upper estimate.
- **Agent**: time Claude was working.

Give the user's time as the range from attention to
window, and pass on any notes the report prints.
