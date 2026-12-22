import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPrompt,
  referencesInText,
  ticketInBranch,
  ticketInText,
} from '../../lib/classify.mjs';
import { config } from '../helpers.mjs';

const c = config();

describe('classifyPrompt', () => {
  it('keeps typed text that follows app context', () => {
    const r = classifyPrompt(
      '<system-reminder>x</system-reminder>\nfix the bug'
    );
    assert.equal(r.actor, 'human');
    assert.equal(r.text, 'fix the bug');
  });

  it('keeps prompts that start with pasted text', () => {
    const r = classifyPrompt(
      '<pasted_content id="1">log</pasted_content> why?'
    );
    assert.equal(r.actor, 'human');
  });

  for (const [text, type] of [
    ['<scheduled-task name="x">go', 'scheduled'],
    ['<task-notification>done', 'notification'],
    ['<system-reminder>only this</system-reminder>', 'notification'],
    ['This session is being continued from', 'notification'],
    ['<cross-session-message from="x">hi', 'handoff'],
  ]) {
    it(`does not count as yours: ${text.slice(0, 30)}`, () => {
      const r = classifyPrompt(text);
      assert.equal(r.actor, 'automated');
      assert.equal(r.input_type, type);
    });
  }
});

describe('tickets in text', () => {
  for (const [text, want] of [
    ['save it as UTF-8 with SHA-256', null],
    ['try GLM-5 at GMT-0600', null],
    ['fix #408 please', '#408'],
    ['see https://github.com/o/r/issues/7', '#7'],
    ['do #1 first', null],
    ['#0 main.js:87', null],
    ['<create-pr-command> closes #123', null],
    ['<pasted_content id="1">#421</pasted_content> ok', null],
  ]) {
    it(`${text} -> ${want}`, () => {
      assert.equal(ticketInText(text, c), want);
    });
  }

  it('keeps every ticket a prompt names, once', () => {
    const jira = config({ ticketPrefixes: ['BAN'] });
    assert.deepEqual(
      referencesInText(
        '#42 and #51, see https://github.com/o/r/pull/51, ' +
          'https://github.com/o/r/issues/7 and BAN-3 ban-3',
        jira
      ),
      [
        { type: 'ticket', id: 'BAN-3' },
        { type: 'github-pr', id: '51', repository: 'o/r' },
        { type: 'github-issue', id: '7', repository: 'o/r' },
        { type: 'github', id: '42' },
      ]
    );
  });

  it('accepts only the listed prefixes', () => {
    const jira = config({ ticketPrefixes: ['BAN'] });
    assert.equal(ticketInText('UTF-8 in ban-12', jira), 'BAN-12');
  });
});

describe('tickets in a branch', () => {
  for (const [branch, want] of [
    ['fix/349-login', '#349'],
    ['408-share-events', '#408'],
    ['feature/v2.1-layout', null],
    ['main', null],
  ]) {
    it(`${branch} -> ${want}`, () => {
      assert.equal(ticketInBranch(branch, c), want);
    });
  }

  it('can be turned off', () => {
    const off = config({ ticketFromBranch: false });
    assert.equal(ticketInBranch('fix/349-x', off), null);
  });
});
