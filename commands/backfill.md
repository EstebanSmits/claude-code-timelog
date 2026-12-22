---
name: backfill
description: Backfill timelog from existing Claude Code session transcripts. Use once to rebuild historical time tracking data.
disable-model-invocation: true
allowed-tools: Bash(node *)
---

# Timelog Backfill

Process all existing Claude Code session transcripts and generate timelog entries for historical sessions.

## Your task

1. Run the backfill script:
   ```
   node ${CLAUDE_PLUGIN_ROOT}/scripts/backfill.mjs
   ```

2. The script:
   - Reads every transcript in `~/.claude/projects/`
   - Detects who sent each prompt, the repository and
     the ticket
   - Writes one file per session to
     `~/.claude/timelog/history/` (or
     `$CLAUDE_TIMELOG_DIR/history/`)

3. Report the summary to the user (transcripts read and skipped, sessions, inputs, output location).

## When to use this

- First-time setup: backfill all historical sessions
- After changing ticket or project settings: re-run to update logs
- After changing `CLAUDE_TIMELOG_DIR`: regenerate logs in new location

## Notes

- Safe to run multiple times: each session is replaced
- Sessions whose transcript is gone are kept
- Uses the same config as live hooks (`~/.claude/timelog/config.json`)
