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
import { buildTimeline, summarise } from '../../lib/timeline.mjs';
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

  it('counts a forked session once, in either order', () => {
    const start = (session) => [
      ev(0, 'input', { id: 'u1', session }),
      ev(4, 'agent_activity', { id: 'u2', session }),
    ];
    const main = [...start('s1'), ev(10, 'input', { id: 'u3' })];
    const fork = start('fork');
    for (const history of [
      [...main, ...fork],
      [...fork, ...main],
    ]) {
      const t = summarise(
        buildTimeline(mergeSources(history, []), 900000)
      );
      assert.equal(t.inputs, 2);
      assert.equal(t.agent_s, 240);
      assert.equal(t.attention_s, 360);
    }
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
