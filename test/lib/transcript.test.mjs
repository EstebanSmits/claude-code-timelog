import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { parseTranscript } from '../../lib/transcript.mjs';
import {
  at,
  config,
  fakeRepo,
  human,
  rec,
  reply,
  tempDir,
  writeLines,
} from '../helpers.mjs';

const parse = (records, ids = { session: 's' }) =>
  parseTranscript(
    writeLines(join(tempDir(), 's.jsonl'), records),
    ids,
    config()
  );
const inputs = (events) =>
  events
    .filter((e) => e.actor === 'human')
    .map((e) => e.input_type);

describe('parseTranscript', () => {
  it('trusts the marker for who sent a prompt', async () => {
    const events = await parse([
      human(0, 'real'),
      human(1, 'looks real', { origin: { kind: 'peer' } }),
      human(2, 'a summary', { isCompactSummary: true }),
      human(3, 'meta', { isMeta: true }),
    ]);
    assert.deepEqual(inputs(events), ['prompt']);
  });

  it('falls back to the text in old transcripts', async () => {
    const events = await parse([
      rec(0, 'user', { message: { content: 'hello' } }),
      rec(1, 'user', {
        message: { content: '<task-notification>x' },
      }),
    ]);
    assert.deepEqual(inputs(events), ['prompt']);
    assert.equal(events[0].quality, 'inferred');
  });

  it('counts answers, but not questions left open', async () => {
    const ask = (id) => ({ id, name: 'AskUserQuestion' });
    const result = (min, id, content) =>
      rec(min, 'user', {
        message: {
          content: [{ type: 'tool_result', tool_use_id: id, content }],
        },
      });
    const events = await parse([
      human(0, 'go'),
      reply(1, [ask('q1')]),
      result(2, 'q1', 'The user answered: "A"'),
      reply(3, [ask('q2')]),
      result(4, 'q2', '[User did not answer this question]'),
    ]);
    assert.deepEqual(inputs(events), ['prompt', 'answer']);
  });

  it('counts a rejection and its interruption once', async () => {
    const events = await parse([
      human(0, 'go'),
      rec(1, 'user', {
        toolUseResult: 'User rejected tool use',
        message: {
          content: [
            { type: 'tool_result', tool_use_id: 'x', content: 'no' },
          ],
        },
      }),
      rec(1.01, 'user', {
        message: { content: '[Request interrupted by user]' },
      }),
    ]);
    assert.deepEqual(inputs(events), ['prompt', 'rejection']);
  });

  it('counts a queued prompt once', async () => {
    const queued = (min, content) =>
      rec(min, 'queue-operation', { operation: 'enqueue', content });
    const events = await parse([
      human(0, 'go'),
      queued(1, 'delivered later'),
      human(3, 'delivered later'),
      queued(4, 'never delivered'),
    ]);
    assert.equal(inputs(events).length, 3);
  });

  it('does not count a prompt sent by a script', async () => {
    const events = await parse([
      rec(0, 'queue-operation', {
        operation: 'enqueue',
        content: 'run the job',
      }),
      human(0, 'run the job', { origin: { kind: 'sdk' } }),
    ]);
    assert.deepEqual(inputs(events), []);
  });

  it('labels each turn with the repository it used', async () => {
    const a = fakeRepo('app-a').main;
    const b = fakeRepo('app-b').main;
    const edit = (dir) => [
      { name: 'Edit', input: { file_path: join(dir, 'x.js') } },
    ];
    const events = await parse([
      human(0, 'first', { cwd: a }),
      reply(1, edit(a)),
      human(2, 'second', { cwd: a }),
      reply(3, edit(b)),
    ]);
    assert.deepEqual(
      events.map((e) => e.repository),
      ['app-a', 'app-a', 'app-b', 'app-b']
    );
    assert.equal(events[0].model, 'claude-test');
  });

  it('uses the branch only for its own repository', async () => {
    const a = fakeRepo('app-a').main;
    const b = fakeRepo('app-b').main;
    const base = { cwd: a, gitBranch: 'fix/349-x' };
    const events = await parse([
      human(0, 'here', base),
      human(2, 'there', base),
      reply(3, [
        { name: 'Read', input: { file_path: join(b, 'x.js') } },
      ]),
    ]);
    assert.equal(events[0].ticket, '#349');
    assert.equal(events[0].branch, 'fix/349-x');
    assert.equal(events[1].ticket, null);
    assert.equal(events[1].branch, null);
  });

  it('lists named tickets on the prompt only', async () => {
    const events = await parse([
      human(0, 'compare #42 with #51'),
      reply(1),
    ]);
    assert.deepEqual(
      events.map((e) => [e.ticket, e.references?.length]),
      [['#42', 2], ['#42', undefined]]
    );
  });

  it('treats subagent prompts as automated', async () => {
    const events = await parse([human(0, 'do this')], {
      session: 's.agent-1',
      parent: 's',
    });
    assert.deepEqual(inputs(events), []);
    assert.equal(events[0].parent_session, 's');
  });

  it('never keeps prompt text', async () => {
    const events = await parse([human(0, 'key SECRET-VALUE')]);
    assert.ok(!JSON.stringify(events).includes('SECRET'));
    assert.equal(events[0].ts, at(0));
  });
});
