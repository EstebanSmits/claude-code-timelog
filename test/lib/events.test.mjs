import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  appendLive,
  mergeSources,
  readEvents,
  writeHistory,
} from '../../lib/events.mjs';
import { ev, tempDir } from '../helpers.mjs';

const strip = ({ t: _t, ...e }) => e;

describe('mergeSources', () => {
  it('does not count imported live events twice', () => {
    const history = [ev(0, 'input'), ev(10, 'input')];
    const live = [ev(0, 'input'), ev(10, 'input')];
    assert.equal(mergeSources(history, live).length, 2);
  });

  it('keeps both halves of a resumed session', () => {
    const history = [ev(0, 'input'), ev(5, 'input')];
    const live = [ev(900, 'input')];
    assert.equal(mergeSources(history, live).length, 3);
  });

  it('keeps one copy of an event shared by sessions', () => {
    const copy = { id: 'claude-code:u1' };
    const merged = mergeSources(
      [
        ev(0, 'input', copy),
        ev(0, 'input', { ...copy, session: 'fork' }),
      ],
      []
    );
    assert.equal(merged.length, 1);
  });
});

describe('readEvents', () => {
  it('combines the logs of two tools', () => {
    const [a, b] = [tempDir(), tempDir()];
    writeHistory(a, 's1', [strip(ev(0, 'input'))]);
    writeHistory(b, 's2', [
      strip(ev(3, 'input', { session: 's2', tool: 'codex' })),
    ]);
    assert.equal(readEvents([a, b]).events.length, 2);
  });

  it('reads both folders and reports bad lines', () => {
    const dir = tempDir();
    appendLive(dir, strip(ev(60, 'agent_end')));
    writeHistory(dir, 's1', [strip(ev(0, 'input'))]);
    writeHistory(dir, 's1', [strip(ev(1, 'input'))]);
    mkdirSync(join(dir, 'live'), { recursive: true });
    writeFileSync(join(dir, 'live', 'x.jsonl'), 'broken\n');
    const { events, problems } = readEvents([dir]);
    assert.deepEqual(
      events.map((e) => e.event),
      ['input', 'agent_end']
    );
    assert.equal(problems.lines, 1);
  });
});
