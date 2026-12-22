import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  branchOf,
  normalisePath,
  pathsInToolInput,
  projectOf,
  repositoryOf,
} from '../../lib/identity.mjs';
import { config, fakeRepo } from '../helpers.mjs';

const c = config();

describe('repositoryOf', () => {
  it('gives a worktree its main repository', () => {
    const { main, linked } = fakeRepo();
    assert.equal(repositoryOf(main, c), 'main-app');
    assert.equal(repositoryOf(linked, c), 'main-app');
    assert.equal(
      repositoryOf(join(linked, 'src', 'gone.js'), c),
      'main-app'
    );
  });

  it('reads the branch of the worktree, not of main', () => {
    const { main, linked } = fakeRepo();
    assert.equal(branchOf(main), 'main');
    assert.equal(branchOf(linked), 'fix/349-login');
  });

  it('maps folders that no longer exist', () => {
    const cfg = config({
      projects: [
        { path: '/gone/wt', repository: 'app', project: 'Client' },
      ],
    });
    assert.equal(repositoryOf('/gone/wt-3/a.js', cfg), 'app');
    assert.equal(projectOf('app', cfg), 'Client');
  });

  it('returns null outside any repository', () => {
    assert.equal(repositoryOf('/no/such/place', c), null);
  });
});

describe('paths', () => {
  it('normalises Windows and Git Bash paths alike', () => {
    assert.equal(normalisePath('d:\\repos\\a', true), 'D:/repos/a');
    assert.equal(normalisePath('/d/repos/a', true), 'D:/repos/a');
    assert.equal(normalisePath('/d/repos/a', false), '/d/repos/a');
  });

  it('finds paths in tool fields and shell commands', () => {
    const { main } = fakeRepo();
    const file = join(main, 'a.js');
    for (const input of [
      { file_path: file },
      { command: `cat "${file}" | head` },
    ]) {
      const found = pathsInToolInput(input).map((p) =>
        repositoryOf(p, c)
      );
      assert.deepEqual(found, ['main-app']);
    }
  });

  it('does not read URLs as paths', () => {
    assert.deepEqual(
      pathsInToolInput({ url: 'https://example.com/a/b' }),
      []
    );
  });
});
