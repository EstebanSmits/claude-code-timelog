import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  validateConfig,
} from '../../lib/config.mjs';

describe('validateConfig', () => {
  it('fills in defaults', () => {
    assert.equal(validateConfig({}).breakThreshold, 900);
  });

  it('replaces bad values with the default', () => {
    const c = validateConfig({
      breakThreshold: -1,
      timeZone: 'Mars/Base',
      ticketPrefixes: ['(x+)+'],
      projects: [{ path: '/x' }],
    });
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      assert.deepEqual(c[k], DEFAULT_CONFIG[k]);
    }
  });

  it('drops settings that no longer exist', () => {
    const c = validateConfig({ ticketPatterns: ['x'] });
    assert.ok(!('ticketPatterns' in c));
  });
});
