import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addTitles } from '../../lib/issues.mjs';
import { buildReport } from '../../lib/report.mjs';
import { config, ev } from '../helpers.mjs';

const COLUMNS = ['ticket', 'ticket_repository', 'ticket_source'];
const labels = (events, settings) =>
  buildReport(events, config(settings), { columns: COLUMNS })
    .rows.map((r) => COLUMNS.map((c) => r[c]));
const link = (id, repository) => ({
  ticket: `#${id}`,
  ticket_source: 'prompt',
  references: [{ type: 'github-issue', id, repository }],
});

describe('tickets from a branch', () => {
  const old = { branch: 'fix/349-tests' };

  it('works for events from any tool', () => {
    assert.deepEqual(labels([ev(0, 'input', old)]), [
      ['#349', null, 'branch'],
    ]);
  });

  it('can skip a branch a folder just stays on', () => {
    // Also when an earlier import stored the ticket.
    const stored = {
      ...old,
      ticket: '#349',
      ticket_source: 'branch',
    };
    const ignoreBranches = ['fix/349-tests'];
    for (const e of [old, stored]) {
      assert.deepEqual(
        labels([ev(0, 'input', e)], { ignoreBranches }),
        [[null, null, null]]
      );
    }
  });

  it('never overrides a ticket named in a prompt', () => {
    const e = { ...old, ticket: '#8', ticket_source: 'prompt' };
    assert.deepEqual(labels([ev(0, 'input', e)])[0][0], '#8');
  });
});

describe('repository of a ticket', () => {
  it('follows the link, not the folder worked in', () => {
    const later = { ticket: '#7', ticket_source: 'earlier_prompt' };
    assert.deepEqual(
      labels([
        ev(0, 'input', link('7', 'o/api')),
        ev(5, 'input', { session: 's2', ...later }),
      ]).map((r) => r[1]),
      ['o/api', 'o/api']
    );
  });

  it('prefers the folder worked in when both are linked', () => {
    const rows = labels([
      ev(0, 'input', link('7', 'o/api')),
      ev(1, 'input', { session: 's2', ...link('7', 'o/web') }),
      ev(2, 'input', {
        session: 's3',
        repository: 'web',
        branch: 'feat/77-x',
      }),
      ev(3, 'input', {
        session: 's4',
        repository: 'web',
        ticket: '#7',
        ticket_source: 'earlier_prompt',
      }),
    ]);
    const of = (source, ticket) =>
      rows.find((r) => r[2] === source && r[0] === ticket)[1];
    assert.equal(of('branch', '#77'), 'o/web');
    assert.equal(of('earlier_prompt', '#7'), 'o/web');
  });

  it('stays empty when two repositories are possible', () => {
    const rows = labels([
      ev(0, 'input', link('7', 'o/api')),
      ev(1, 'input', { session: 's2', ...link('7', 'o/web') }),
      ev(2, 'input', {
        session: 's3',
        ticket: '#7',
        ticket_source: 'prompt',
      }),
    ]);
    assert.ok(rows.some((r) => r[1] === null));
  });
});

describe('addTitles', () => {
  it('asks once per issue and survives a failure', async () => {
    const asked = [];
    const row = (n) => ({
      ticket: n,
      ticket_repository: 'o/api',
      ticket_source: 'prompt',
    });
    const { rows, missing } = await addTitles(
      [row('#7'), row('#7'), row('#8'), { ticket: null }],
      async (repository, number) => {
        asked.push(`${repository} ${number}`);
        if (number === '8') throw new Error('offline');
        return 'Login fails';
      }
    );
    assert.deepEqual(asked.sort(), ['o/api 7', 'o/api 8']);
    assert.equal(missing, 1);
    assert.deepEqual(
      rows.map((r) => r.ticket_title),
      ['Login fails', 'Login fails', null, undefined]
    );
  });
});
