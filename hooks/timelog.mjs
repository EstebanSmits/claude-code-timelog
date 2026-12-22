#!/usr/bin/env node

// Claude Code timelog hook. Records when a session
// starts, gets input, finishes a turn and ends. After
// each turn it also imports the session's transcript,
// which has more detail and is deleted by Claude Code
// after a while. Prompt text is never stored.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  classifyPrompt,
  referencesInText,
  ticketInBranch,
  ticketInText,
} from '../lib/classify.mjs';
import { TIMELOG_DIR, loadConfig } from '../lib/config.mjs';
import { appendLive } from '../lib/events.mjs';
import {
  branchOf,
  folderName,
  repositoryOf,
} from '../lib/identity.mjs';
import { importSession } from '../lib/import.mjs';

const EVENTS = {
  SessionStart: { event: 'session_start' },
  UserPromptSubmit: { event: 'input' },
  Stop: { event: 'agent_end', actor: 'agent' },
  SessionEnd: { event: 'session_end' },
};

function buildEvent(input, config, now = new Date()) {
  const kind = EVENTS[input.hook_event_name];
  if (!kind || !input.session_id || !input.cwd) return null;
  const repository =
    repositoryOf(input.cwd, config) || folderName(input.cwd);
  const event = {
    ts: now.toISOString(),
    tool: 'claude-code',
    session: input.session_id,
    turn: input.prompt_id,
    ...kind,
    repository,
    branch: branchOf(input.cwd),
    model: input.model,
    source: 'live',
    quality: 'observed',
  };
  let fromText = null;
  if (event.event === 'input') {
    const c = classifyPrompt(input.prompt);
    event.actor = c.actor;
    event.input_type = c.input_type;
    // Hooks do not say who sent a prompt.
    event.quality = 'inferred';
    fromText = ticketInText(c.text, config);
    const named = referencesInText(c.text, config);
    if (named.length) event.references = named;
  }
  event.ticket =
    fromText || ticketInBranch(event.branch, config);
  if (event.ticket) {
    event.ticket_source = fromText ? 'prompt' : 'branch';
  }
  return event;
}

export { buildEvent };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // A hook must never disturb the session.
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const config = loadConfig();
    const event = buildEvent(input, config);
    if (event) appendLive(TIMELOG_DIR, event);
    if (
      input.hook_event_name === 'Stop' &&
      input.transcript_path &&
      existsSync(input.transcript_path)
    ) {
      await importSession(
        input.transcript_path,
        TIMELOG_DIR,
        config
      );
    }
  } catch (err) {
    console.error(`timelog: ${err.message}`);
  }
}
