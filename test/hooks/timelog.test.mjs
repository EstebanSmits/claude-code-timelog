import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEvents } from '../../lib/events.mjs';
import {
  fakeRepo,
  human,
  reply,
  tempDir,
  writeLines,
} from '../helpers.mjs';

const HOOK = fileURLToPath(
  new URL('../../hooks/timelog.mjs', import.meta.url)
);

function fire(dir, input) {
  return spawnSync(process.execPath, [HOOK], {
    input:
      typeof input === 'string' ? input : JSON.stringify(input),
    env: { ...process.env, CLAUDE_TIMELOG_DIR: dir },
    encoding: 'utf8',
  });
}

describe('hook', () => {
  it('records a prompt without its text', () => {
    const dir = tempDir();
    const { linked } = fakeRepo();
    const run = fire(dir, {
      hook_event_name: 'UserPromptSubmit',
      session_id: 's1',
      cwd: linked,
      prompt: 'open https://x.test/?sig=SECRET',
    });
    assert.equal(run.status, 0);
    // Anything on stdout would be added to the prompt.
    assert.equal(run.stdout, '');
    const live = join(dir, 'live');
    const raw = readFileSync(
      join(live, readdirSync(live)[0]),
      'utf8'
    );
    assert.ok(!raw.includes('SECRET'));
    const e = JSON.parse(raw);
    assert.equal(e.repository, 'main-app');
    assert.equal(e.ticket, '#349');
    assert.equal(e.branch, 'fix/349-login');
    assert.equal(e.actor, 'human');
  });

  it('marks automatic prompts as automated', () => {
    const dir = tempDir();
    fire(dir, {
      hook_event_name: 'UserPromptSubmit',
      session_id: 's1',
      cwd: dir,
      prompt: '<task-notification>done</task-notification>',
    });
    assert.equal(readEvents([dir]).events[0].actor, 'automated');
  });

  it('imports the session and subagents after a turn', () => {
    const dir = tempDir();
    const logs = tempDir();
    const transcript = writeLines(join(logs, 's1.jsonl'), [
      human(0, 'go'),
      reply(5),
    ]);
    writeLines(join(logs, 's1', 'subagents', 'agent-a.jsonl'), [
      human(1, 'sub', { isSidechain: true }),
      reply(2),
    ]);
    const run = fire(dir, {
      hook_event_name: 'Stop',
      session_id: 's1',
      cwd: logs,
      transcript_path: transcript,
    });
    assert.equal(run.stderr, '');
    const { events } = readEvents([dir]);
    assert.equal(
      events.filter((e) => e.actor === 'human').length,
      1
    );
    assert.ok(events.some((e) => e.parent_session === 's1'));
  });

  it('never fails the session on bad input', () => {
    assert.equal(fire(tempDir(), 'not json').status, 0);
  });
});
