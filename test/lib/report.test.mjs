import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../../lib/report.mjs';
import { config, ev } from '../helpers.mjs';

const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
const report = (events, opts) =>
  buildReport(events, config(), opts);

// 15:00 UTC is 09:00 in Chicago. Midnight there is 900
// minutes later, at 06:00 UTC.
describe('buildReport', () => {
  it('uses local days and cuts at local midnight', () => {
    const r = report(
      [ev(895, 'input'), ev(905, 'input')],
      { columns: ['date'] }
    );
    assert.deepEqual(
      r.rows.map((x) => [x.date, x.window_s]),
      [['2026-12-07', 300], ['2026-12-08', 300]]
    );
  });

  it('returns one day when asked for one day', () => {
    const r = report(
      [ev(0, 'input'), ev(5, 'input'), ev(1000, 'input')],
      { from: '2026-12-07', to: '2026-12-07' }
    );
    assert.deepEqual(
      [...new Set(r.rows.map((x) => x.date))],
      ['2026-12-07']
    );
    assert.equal(r.totals.inputs, 2);
  });

  it('has rows that add up to the totals', () => {
    const b = { session: 's2', repository: 'b' };
    const r = report([
      ev(0, 'input'),
      ev(1, 'input', b),
      ev(4, 'agent_end'),
      ev(5, 'agent_end', b),
      ev(7, 'input'),
      ev(9, 'input', b),
    ]);
    for (const key of ['attention_s', 'window_s', 'inputs']) {
      assert.equal(sum(r.rows, key), r.totals[key]);
    }
    for (const row of r.rows) {
      assert.ok(row.window_s >= row.attention_s);
    }
  });

  it('filters without changing how time was shared', () => {
    const b = { session: 's2', repository: 'b' };
    const events = [
      ev(0, 'input'),
      ev(2, 'input', b),
      ev(6, 'input'),
    ];
    const whole = report(events).rows.find(
      (r) => r.project === 'b'
    );
    const only = report(events, { project: 'b' });
    assert.equal(only.totals.window_s, whole.window_s);
  });

  it('adds groups without changing repository rows', () => {
    const events = [
      ev(0, 'input'),
      ev(2, 'input', { session: 's2', repository: 'b' }),
      ev(6, 'input'),
      ev(8, 'input', { session: 's3', repository: 'c' }),
    ];
    const groups = new Map([['Both', ['app', 'b']]]);
    const by = (column, g) =>
      report(events, { columns: [column], groups: g });
    assert.deepEqual(
      by('repository', groups),
      by('repository')
    );
    assert.deepEqual(
      by('project', groups).rows.map((r) => [
        r.project,
        r.window_s,
      ]),
      [['Both', 360], ['c', 120]]
    );
    const only = (filter) =>
      report(events, { groups, ...filter }).totals.inputs;
    assert.equal(only({ project: 'both' }), 3);
    assert.equal(only({ repository: 'app' }), 2);
  });

  it('shows how much the limit matters', () => {
    const r = report([ev(0, 'input'), ev(20, 'input')]);
    const at = (s) =>
      r.sensitivity.find((x) => x.gap_limit_seconds === s);
    assert.equal(at(900).window_s, 0);
    assert.equal(at(1800).window_s, 1200);
  });

  it('warns about weak evidence', () => {
    const weak = { ticket: '#9', ticket_source: 'branch' };
    const r = report([
      ev(0, 'input', { quality: 'inferred' }),
      ev(5, 'input', weak),
      ev(100, 'agent_end'),
    ]);
    assert.equal(r.warnings.length, 3);
  });
});
