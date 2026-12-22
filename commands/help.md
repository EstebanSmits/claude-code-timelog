---
name: help
description: Show available timelog commands and usage
disable-model-invocation: true
allowed-tools: ""
---

# Timelog Commands

## Available Commands

| Command | Description |
|---------|-------------|
| `/timelog:report` | Generate time reports |
| `/timelog:backfill` | Import existing sessions |
| `/timelog:group` | Optional: report repositories as one project |
| `/timelog:help` | Show this help |

## Report Examples

```
/timelog:report --week --by-repository
/timelog:report --month --by-ticket
/timelog:report --timesheet
/timelog:report --from 2026-02-01 --to 2026-02-14
/timelog:report --project my-app --by-ticket
/timelog:report --json
```

## Report Flags

| Flag | Description |
|------|-------------|
| `--week` | This week (default) |
| `--month` | This month |
| `--by-project` | Group by project (a repository, or your group) |
| `--by-repository` | Group by repository |
| `--by-ticket` | Group by ticket |
| `--by-model` | Group by model |
| `--by-branch` | Group by branch |
| `--by-tool` | Group by tool |
| `--by-issue` | Ticket, its repository and the evidence |
| `--titles` | With `--by-issue`: titles from GitHub |
| `--by-day` | Group by day |
| `--timesheet` | Project → ticket breakdown |
| `--from DATE` | Start (YYYY-MM-DD) |
| `--to DATE` | End (YYYY-MM-DD) |
| `--project NAME` | Filter by project |
| `--repository NAME` | Filter by repository |
| `--ticket ID` | Filter by ticket |
| `--json` | JSON output |
| `--csv` | CSV output |

## Configuration

Edit `${CLAUDE_TIMELOG_DIR}/config.json`:

```json
{
  "breakThreshold": 900,
  "timeZone": "America/Chicago",
  "ticketPrefixes": ["BAN"]
}
```
