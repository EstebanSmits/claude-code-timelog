# Changelog

All notable changes to claude-code-timelog are
documented here. Format follows
[Keep a Changelog][kac].

[kac]: https://keepachangelog.com/en/1.1.0/

## [Unreleased]

### Added

- Events hold the branch and every ticket a prompt names.
  Run `claudelog backfill` to add them to old sessions.
- `--by-branch`, and a note when a prompt names more than
  one ticket.
- `--by-issue` shows which repository a ticket is in and
  the evidence for it. `--titles` adds GitHub titles.
- `ignoreBranches`, for a folder that stays on one branch.
- `--by-tool`, and hours for each tool when a report
  covers more than one.
- `claudelog deliver` saves the last full week or month
  in a folder, for use with a scheduler.
- `conformance/`: sample events and the report they must
  give, for other tools that use the same format.

### Fixed

- Attention is right where a session was forked. It could
  be a few minutes too high or too low.

## [0.4.0]

Fork of [RemoteCTO/claude-code-timelog][up] 0.3.0.
The time calculation, log format, transcript import
and project detection were rewritten.

[up]: https://github.com/RemoteCTO/claude-code-timelog

### Changed (breaking)

- Reports show **attention**, **window** and **agent**
  time instead of one "active" number.
- New log format, `timelog.event/1`. Logs from earlier
  versions are left alone but not used. Run
  `claudelog backfill` to rebuild them.
- `breakThreshold` defaults to 15 minutes, not 30.
  Reports also show 5, 10 and 30.
- `ticketPrefixes` replaces `ticketPatterns`.
  `projectPattern` and `projectSource` are gone:
  repositories are found without configuration.
- The default report is by day, repository and ticket.
- `--json` returns `timelog.report/1`.

### Added

- The session transcript is imported after every turn.
- Optional groups: `claudelog group` and
  `/timelog:group` report several repositories as one
  project.
- `--by-repository`, `--repository`, `--csv`, the `timeZone`,
  `folders` and `logDirs` settings, and notes on weak or missing data.

### Removed

- `SECURITY.md`. Report every problem as a GitHub issue.

### Fixed

- Days follow your time zone. A one-day report covers
  one day.
- Parallel sessions are no longer counted twice.
- Scheduled tasks, notifications, summaries and other
  sessions no longer count as your prompts.
- Prompts after app context, prompts sent while Claude
  works, and answers to questions are no longer missed.
- `UTF-8` and similar words are not tickets. GitHub
  issues are found without configuration.
- Worktrees belong to their main repository.
- File paths are recognised on Windows, also inside
  shell commands.
- Importing again, or after live logging, no longer
  doubles prompts.
- `--by-model` works.

### Security

- Prompt text is never stored.

## Changes made before the fork

### Added

- Default report: `claudelog` with no arguments
  runs a weekly report instead of printing usage.
  Configurable via `defaultReport` in config.json.
- `CONTRIBUTING.md` with setup, code style,
  testing, and submission guidelines.
- `SECURITY.md` with vulnerability reporting
  instructions.
- Issue templates for bug reports and feature
  requests.
- Pull request template with checklist.
- `CHANGELOG.md` (this file).

## [0.2.0] — 2026-02-12

### Added

- `claudelog` CLI command for running reports
  and backfills from any terminal without an
  active Claude Code session.
- `bin` field in package.json.

## [0.1.0] — 2026-02-11

Initial release.

### Added

- Automatic time tracking via Claude Code hooks
  (SessionStart, UserPromptSubmit, Stop).
- JSONL log files (one per day) with session,
  project, ticket, and prompt data.
- Report generation with multiple views:
  default (day x project x ticket), timesheet,
  by-project, by-ticket, by-model, by-day.
- Date range filters: `--week`, `--month`,
  `--from`/`--to`.
- Project and ticket filters.
- JSON output mode (`--json`).
- Backfill from existing Claude Code session
  transcripts.
- Configurable project detection via
  `projectPattern` regex.
- Configurable ticket patterns with
  Jira/Linear/GitHub support.
- Break detection with configurable threshold.
- Event-level aggregation for accurate
  mid-session project/ticket switching.
