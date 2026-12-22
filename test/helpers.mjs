// Shared test helpers.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { validateConfig } from '../lib/config.mjs';

const config = (over = {}) =>
  validateConfig({ timeZone: 'America/Chicago', ...over });

const tempDir = () => mkdtempSync(join(tmpdir(), 'timelog-'));

const T0 = Date.parse('2026-12-07T15:00:00Z');
const at = (min) =>
  new Date(T0 + min * 60000).toISOString();

// Timeline event at a minute offset.
function ev(min, event, over = {}) {
  const t = T0 + min * 60000;
  return {
    t,
    ts: new Date(t).toISOString(),
    schema: 'timelog.event/1',
    session: 's1',
    event,
    actor: event === 'input' ? 'human' : 'agent',
    project: 'app',
    repository: 'app',
    ...over,
  };
}

// Transcript records.
let n = 0;
const rec = (min, type, over) => ({
  type,
  uuid: `u${n++}`,
  timestamp: at(min),
  ...over,
});
const human = (min, content, over = {}) =>
  rec(min, 'user', {
    origin: { kind: 'human' },
    message: { content },
    ...over,
  });
const reply = (min, tools = [], over = {}) =>
  rec(min, 'assistant', {
    message: {
      model: 'claude-test',
      content: tools.map((t) => ({ type: 'tool_use', ...t })),
    },
    ...over,
  });

function writeLines(file, records) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    records.map((r) => JSON.stringify(r)).join('\n') + '\n'
  );
  return file;
}

// A repository and one linked worktree, laid out the way
// git does it.
function fakeRepo(name = 'main-app') {
  const base = tempDir();
  const main = join(base, name);
  const linked = join(base, 'wt', 'fix-thing');
  const admin = join(main, '.git', 'worktrees', 'fix-thing');
  mkdirSync(admin, { recursive: true });
  mkdirSync(linked, { recursive: true });
  writeFileSync(
    join(main, '.git', 'HEAD'),
    'ref: refs/heads/main\n'
  );
  writeFileSync(
    join(admin, 'HEAD'),
    'ref: refs/heads/fix/349-login\n'
  );
  writeFileSync(join(linked, '.git'), `gitdir: ${admin}\n`);
  return { main, linked };
}

export {
  at,
  config,
  ev,
  fakeRepo,
  human,
  rec,
  reply,
  tempDir,
  writeLines,
};
