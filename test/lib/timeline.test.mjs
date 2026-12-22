import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, summarise } from '../../lib/timeline.mjs';
import { ev } from '../helpers.mjs';

const LIMIT = 15 * 60000;
const minutes = (events) => {
  const s = summarise(buildTimeline(events, LIMIT));
  return Object.fromEntries(
    Object.entries(s).map(([k, v]) =>
      k === 'inputs' ? [k, v] : [k.replace('_s', ''), v / 60]
    )
  );
};

describe('timeline', () => {
  it('separates your time from agent time', () => {
    const m = minutes([
      ev(0, 'input'),
      ev(6, 'agent_end'),
      ev(10, 'input'),
    ]);
    assert.equal(m.agent, 6);
    assert.equal(m.attention, 4);
    assert.equal(m.window, 10);
    assert.equal(m.elapsed, 10);
  });

  it('never exceeds clock time with parallel sessions', () => {
    const two = { session: 's2', repository: 'other' };
    const m = minutes([
      ev(0, 'input'),
      ev(0, 'input', two),
      ev(8, 'agent_end'),
      ev(8, 'agent_end', two),
      ev(12, 'input'),
      ev(12, 'input', two),
    ]);
    assert.equal(m.attention, 4);
    assert.equal(m.agent, 8);
    assert.equal(m.elapsed, 12);
  });

  it('gives a lone prompt no time', () => {
    assert.equal(minutes([ev(0, 'input')]).elapsed, 0);
  });

  it('leaves out gaps over the limit', () => {
    const m = minutes([
      ev(0, 'input'),
      ev(2, 'agent_end'),
      ev(60, 'input'),
    ]);
    assert.equal(m.attention, 0);
    assert.equal(m.window, 0);
  });

  it('ends agent time when an automatic wake-up comes', () => {
    const m = minutes([
      ev(0, 'input'),
      ev(2, 'agent_end'),
      ev(10, 'input', { actor: 'automated' }),
      ev(11, 'agent_end'),
    ]);
    assert.equal(m.agent, 3);
    assert.equal(m.inputs, 1);
    assert.equal(m.window, 0);
  });

  it('sets long silent stretches aside, not lost', () => {
    const line = buildTimeline(
      [ev(0, 'input'), ev(600, 'agent_end')],
      LIMIT
    );
    assert.equal(line.agent.length, 0);
    assert.equal(line.waits.length, 1);
  });
});
