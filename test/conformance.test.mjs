import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readEvents } from '../lib/events.mjs';
import { buildReport } from '../lib/report.mjs';
import { config } from './helpers.mjs';

const at = (path) =>
  fileURLToPath(new URL(`../conformance/${path}`, import.meta.url));

// Other tools test against the same files. If this fails
// after a change here, their reports will differ too.
it('gives the agreed report for the shared events', () => {
  const want = JSON.parse(
    readFileSync(at('expected.json'), 'utf8')
  );
  const s = want.settings;
  const { events, problems } = readEvents([
    at('logs/claude-code'),
    at('logs/codex'),
  ]);
  assert.equal(problems.lines, 0);
  const got = buildReport(
    events,
    config({
      timeZone: s.time_zone,
      breakThreshold: s.gap_limit_seconds,
    }),
    {
      from: s.from,
      to: s.to,
      groups: new Map(Object.entries(s.groups)),
    }
  );
  assert.deepEqual(got.totals, want.totals);
  assert.deepEqual(got.tools, want.tools);
  assert.deepEqual(got.rows, want.rows);
  for (const w of want.sensitivity) {
    assert.deepEqual(
      got.sensitivity.find(
        (x) => x.gap_limit_seconds === w.gap_limit_seconds
      ),
      w
    );
  }
  assert.equal(got.warnings.length, 2);
});
