# Claude Code Timelog

Automatic time tracking plugin for
[Claude Code](https://code.claude.com/). It separates
**your time** from **agent time**, by project, repository
and ticket.

A fork of [RemoteCTO/claude-code-timelog][up] with a
rewritten time calculation. See
[CHANGELOG.md](CHANGELOG.md) for what changed.

[up]: https://github.com/RemoteCTO/claude-code-timelog

## What the numbers mean

| Measure | Meaning |
|---------|---------|
| **Attention** | From Claude's last activity in a session to your next input there. The amount the logs support |
| **Window** | Attention, plus the time between any two of your inputs. An upper estimate |
| **Agent** | Time Claude was working |

- Your real time is probably between attention and window.
  Reports give both.
- A gap longer than 15 minutes is a break. Reports also
  show the result at 5, 10 and 30 minutes.
- Parallel sessions are counted once in every total.
- Work away from Claude Code is not seen: reading, calls,
  or testing in a browser.

## Quick start

```bash
git clone <this repository> claude-code-timelog
claude --plugin-dir ./claude-code-timelog
```

Then import the sessions you already have:

```
/timelog:backfill
/timelog:report
```

Needs Node.js 18.3 or later.

## Reports

```bash
claudelog                          # this week
claudelog report --month --timesheet
claudelog report --from 2026-02-01 --to 2026-02-14
claudelog report --project acme --by-ticket
claudelog report --month --csv
```

`claudelog` is `bin/claudelog` in this repository. Inside
Claude Code, use `/timelog:report` with the same flags.

| Flag | Effect |
|------|--------|
| `--week`, `--month` | This week (default) or month |
| `--from`, `--to` | Dates, in your time zone |
| `--by-day`, `--by-project`, `--by-repository`, `--by-ticket`, `--by-model` | Grouping. Can be combined |
| `--timesheet` | Project and ticket |
| `--project`, `--ticket` | Filter |
| `--json`, `--csv` | For other programs |

Attention, window and inputs add up across rows. Agent
time does not, because two agents can work at once.

## Configuration

All settings are optional. They go in
`~/.claude/timelog/config.json`; see
`config.example.json`.

| Setting | Default | Meaning |
|---------|---------|---------|
| `breakThreshold` | `900` | Longest gap that counts, in seconds |
| `timeZone` | Your computer's | Decides where a day starts |
| `ticketPrefixes` | `[]` | For IDs such as `BAN-123` |
| `ticketFromBranch` | `true` | Use the branch name for tickets |
| `projects` | `[]` | Names and groups repositories |
| `logDirs` | `[]` | More log folders to include |
| `defaultReport` | `["--week"]` | Flags for plain `claudelog` |

Set `CLAUDE_TIMELOG_DIR` to use another folder.

### Projects

A turn belongs to the repository whose files it used most,
or else to the one the session is in. Worktrees count as
their main repository. Use `projects` to:

- **group repositories**:
  `{ "repository": "acme-api", "project": "Acme" }`
- **name folders that no longer exist**:
  `{ "path": "/old/acme-", "repository": "acme-api" }`.
  Every path that starts with `path` matches.

Run `claudelog backfill` after changing this.

### Tickets

These are found without configuration:

- GitHub issue and pull request links
- `#42`, with two or more digits
- branch names such as `fix/349-login`

A ticket stays with the session until a prompt names
another one. If a folder stays on one branch, unrelated
work gets that ticket. Reports say how much time rests
only on branch names.

## How it works

Hooks note when a session starts, gets input, finishes a
turn and ends. After each turn, a background hook imports
the session's transcript, which has more detail.
Claude Code deletes old transcripts; the imported data
stays.

```
~/.claude/timelog/
  live/<date>.jsonl        from hooks
  history/<session>.jsonl  from transcripts
  import.json              result of the last backfill
```

The format is described in [docs/SCHEMA.md](docs/SCHEMA.md).
Other tools can write the same format, and `logDirs`
combines them without counting time twice.

## Privacy

Everything stays on your computer. Prompt text is read to
decide who sent it and which ticket it names. It is never
stored. Logs do contain project names, tickets and times.

## Limits

- Transcripts from older Claude Code versions do not mark
  who sent a prompt, so the text decides. Reports say when
  this applies.
- A silent stretch longer than the limit is not counted as
  agent time. Reports say how much was left out.

## Licence

Apache 2.0. Original work by RemoteCTO.
