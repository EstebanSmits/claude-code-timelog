# Proposed shared time log format, version 1

Version 1 is implemented here for Claude Code. It is a proposal for other tools, such as a Codex time log.

**Main rule: merge events, never totals.** Two reports that each say 5 hours may describe the same 5 hours. Both tools write the same event format, and one calculation runs over all events.

## 1. Events (one JSON object per line)

```json
{"schema":"timelog.event/1","id":"claude-code:EVENT_ID","ts":"2026-12-06T23:09:12.000Z","tool":"claude-code","session":"SESSION","parent_session":null,"turn":"TURN","event":"input","actor":"human","input_type":"prompt","repository":"acme-api","ticket":"#408","ticket_source":"branch","model":null,"source":"live","quality":"observed"}
```

| Field | Values | Why |
|---|---|---|
| `schema` | `timelog.event/1` | Lets a reader refuse a version it does not know |
| `id` | Stable for imported events. Hooks have none | A forked session copies events; each is counted once |
| `ts` | UTC, with milliseconds | Days are worked out in the report, in local time |
| `tool` | `claude-code`, `codex` | Needed to merge |
| `session`, `parent_session`, `turn` | Source IDs or null | Subagents link to their parent |
| `event` | `session_start`, `input`, `agent_activity`, `agent_end`, `session_end` | See below |
| `actor` | `human`, `automated`, `agent` | The largest source of wrong prompt counts |
| `input_type` | `prompt`, `answer`, `rejection`, `interruption`, `scheduled`, `notification`, `handoff`, or null | Shows why something was counted |
| `repository` | Name, or the folder name outside a repository | Worktrees use the main repository's name |
| `ticket`, `ticket_source` | `#408` or `ABC-123`; `prompt`, `earlier_prompt`, `branch` or null | Shows weak matches |
| `model` | Name or null | |
| `source`, `quality` | `live` or `history`; `observed` or `inferred` | Shows what to trust |

- `agent_activity` is optional. Live hooks can use only `input` and `agent_end`.
- **Prompt text is never stored.**

## 2. Report

```json
{
  "schema": "timelog.report/1",
  "period": {"from": "2026-11-25", "to": "2026-12-21", "time_zone": "America/Chicago", "cutoff": "2026-12-21T23:54:14Z"},
  "gap_limit_seconds": 900,
  "sources": [{"tool": "codex", "files_found": 193, "files_read": 193, "files_skipped": 0}],
  "totals": {"attention_s": 0, "window_s": 0, "agent_s": 0, "concurrent_s": 0, "autonomous_s": 0, "elapsed_s": 0, "inputs": 0},
  "rows": [{"date": "2026-12-06", "project": "Acme", "repository": "acme-api", "ticket": "#408", "attention_s": 0, "window_s": 0, "agent_s": 0, "inputs": 0, "sessions": 0}],
  "sensitivity": [{"gap_limit_seconds": 1800, "attention_s": 0, "window_s": 0}],
  "warnings": []
}
```

| Measure | Definition |
|---|---|
| `attention_s` | From the last event in a session to your next input there, if within the limit |
| `window_s` | Attention, plus time between any two human inputs within the limit, across all sessions and tools |
| `agent_s` | Time the AI was working; parallel sessions counted once |
| `concurrent_s` | AI time inside the window |
| `autonomous_s` | AI time outside the window |
| `elapsed_s` | Window or AI, each second once |

- Times are whole seconds; round only for display.
- Attention and window give each second to one row, so rows add up to the total. AI rows can overlap, so they do not.
- `files_skipped` must never be hidden. A report that skipped files needs a warning.

## Rules

- **Live and imported events:** imported events win for the
  period they cover in a session. Live events outside that
  period are kept.
- **Gaps:** a gap counts when it is no longer than the
  limit. Longer silent stretches of agent time are left out
  and reported.
- **Overlaps:** attention belongs to the input that ends
  it, and the interval that started first keeps the time.
  The rest of the window belongs to the later input.
- **Projects:** events hold only the repository. `project`
  in a report is the repository, or the user's group for
  it. Groups are applied when the report is made, to
  events from every tool.

CSV uses the same names as the `rows` fields, in the same order.
