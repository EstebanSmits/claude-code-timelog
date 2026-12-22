import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fakeRepo,
  human,
  reply,
  tempDir,
  writeLines,
} from '../helpers.mjs';

const BIN = fileURLToPath(
  new URL('../../bin/claudelog', import.meta.url)
);

function setUp() {
  const home = tempDir();
  const dir = tempDir();
  const cwd = fakeRepo().linked;
  writeFileSync(
    join(dir, 'config.json'),
    '{"timeZone":"America/Chicago"}'
  );
  writeLines(join(home, '.claude', 'projects', 'p', 's1.jsonl'), [
    human(0, 'fix #408', { cwd }),
    reply(4, [], { cwd }),
    human(9, 'thanks', { cwd }),
  ]);
  return (...args) =>
    spawnSync(process.execPath, [BIN, ...args], {
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        CLAUDE_TIMELOG_DIR: dir,
      },
      encoding: 'utf8',
    });
}

const DAY = ['--from', '2026-12-07', '--to', '2026-12-07'];

describe('claudelog', () => {
  it('gives the same report after a second import', () => {
    const run = setUp();
    const report = () =>
      JSON.parse(run('report', ...DAY, '--json').stdout);
    run('backfill');
    const first = report();
    run('backfill');
    assert.deepEqual(report(), first);
    assert.equal(first.schema, 'timelog.report/1');
    assert.equal(first.totals.inputs, 2);
    assert.equal(first.totals.agent_s, 240);
    assert.equal(first.totals.attention_s, 300);
    assert.deepEqual(first.rows[0], {
      date: '2026-12-07',
      project: 'main-app',
      repository: 'main-app',
      ticket: '#408',
      attention_s: 300,
      window_s: 540,
      agent_s: 240,
      inputs: 2,
      sessions: 1,
    });
  });

  it('prints text and CSV', () => {
    const run = setUp();
    run('backfill');
    assert.match(run('report', ...DAY).stdout, /5m attention/);
    assert.match(
      run('report', ...DAY, '--csv').stdout,
      /^date,project,repository,ticket,attention_s/
    );
  });

  it('groups old sessions without a new import', () => {
    const run = setUp();
    run('backfill');
    const add = run('group', 'add', 'My App', 'main-app', 'typo');
    assert.match(add.stderr, /no time is logged for "typo"/);
    assert.match(
      run('report', ...DAY, '--by-project').stdout,
      /My App/
    );
    assert.doesNotMatch(run('report', ...DAY).stdout, /My App/);
    run('group', 'remove', 'main-app', 'typo');
    assert.match(run('group').stdout, /No groups/);
    assert.equal(run('group', 'remove', 'main-app').status, 2);
    assert.equal(run('group', 'nope').status, 2);
  });

  it('refuses bad dates and unknown flags', () => {
    const run = setUp();
    assert.equal(run('report', '--from', '2026-02-31').status, 2);
    assert.equal(run('report', '--nope').status, 2);
  });

  it('says so when there is no data', () => {
    const r = setUp()('report');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /backfill/);
  });
});
