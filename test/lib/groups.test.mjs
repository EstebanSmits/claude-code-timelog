import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addToGroup,
  projectNamer,
  readGroups,
  removeRepos,
  writeGroups,
} from '../../lib/groups.mjs';
import { tempDir } from '../helpers.mjs';

describe('groups', () => {
  it('makes each repository its own project by default', () => {
    const name = projectNamer(readGroups(tempDir()));
    assert.equal(name('api'), 'api');
  });

  it('keeps a repository in one group only', () => {
    let g = addToGroup(new Map(), 'A', ['api', 'web', 'web']);
    g = addToGroup(g, 'B', ['web']);
    assert.deepEqual([...g], [['A', ['api']], ['B', ['web']]]);
    assert.equal(projectNamer(g)('web'), 'B');
  });

  it('drops a group with nothing left in it', () => {
    const g = addToGroup(new Map(), 'A', ['api']);
    assert.equal(removeRepos(g, ['api']).size, 0);
  });

  it('saves and reads back', () => {
    const dir = tempDir();
    const g = addToGroup(new Map(), 'My App', ['api']);
    writeGroups(dir, g);
    assert.deepEqual(readGroups(dir), g);
  });

  it('refuses a damaged file and leaves it alone', () => {
    const dir = tempDir();
    const file = join(dir, 'groups.json');
    for (const bad of ['{"A": [', '{"A": "api"}', 'null']) {
      writeFileSync(file, bad);
      assert.throws(() => readGroups(dir), /damaged/);
      assert.equal(readFileSync(file, 'utf8'), bad);
    }
  });
});
