// Decides whether text in a prompt was sent by the
// person, and which ticket it is about.

// Context the app puts in front of typed text.
const LEADING_CONTEXT =
  /^\s*<(system-reminder|artifact-view-context)\b[^>]*>[\s\S]*?<\/\1>\s*/;

// [start of text, input type]
const AUTOMATED = [
  ['<scheduled-task', 'scheduled'],
  ['<task-notification', 'notification'],
  ['<side-sessions', 'notification'],
  ['<ci-monitor', 'notification'],
  ['<local-command', 'notification'],
  ['<command-', 'notification'],
  ['<system-reminder', 'notification'],
  ['[SYSTEM', 'notification'],
  ['Caveat:', 'notification'],
  ['This session is being continued', 'notification'],
  ['Permission granted for this exact', 'notification'],
  ['<cross-session', 'handoff'],
  ['[Cross-session', 'handoff'],
  ['<agent-message', 'handoff'],
  ['Another Claude session', 'handoff'],
  ['Background (from the session', 'handoff'],
  ['Task (from the session', 'handoff'],
  ['I hit my usage limit while you were', 'handoff'],
];

function stripContext(text) {
  let s = text;
  while (LEADING_CONTEXT.test(s)) {
    s = s.replace(LEADING_CONTEXT, '');
  }
  return s.trim();
}

function classifyPrompt(text) {
  const own = stripContext(text || '');
  // Nothing but injected context.
  if (!own && text?.trim()) {
    return {
      actor: 'automated',
      input_type: 'notification',
      text: own,
    };
  }
  const hit = AUTOMATED.find(([start]) =>
    own.startsWith(start)
  );
  return hit
    ? { actor: 'automated', input_type: hit[1], text: own }
    : { actor: 'human', input_type: 'prompt', text: own };
}

const ISSUE_URL =
  /github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/(\d+)/;
// One digit is more often a list item than an issue.
const ISSUE_REF = /(?:^|[\s([\w])#([1-9]\d{1,5})\b/;
const PASTED =
  /<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g;
const BRANCH_ISSUE = /(?:^|[/_-])(\d{2,6})(?=[-_]|$)/;

function prefixed(text, config) {
  if (!config.ticketPrefixes.length) return null;
  const re = new RegExp(
    `\\b(?:${config.ticketPrefixes.join('|')})-\\d+\\b`,
    'i'
  );
  return text.match(re)?.[0].toUpperCase() || null;
}

function ticketInText(text, config) {
  const own = (text || '').replace(PASTED, '').trim();
  // Text that opens with a tag is a template or a log.
  if (!own || own.startsWith('<')) return null;
  const issue =
    own.match(ISSUE_URL) || own.match(ISSUE_REF);
  return (
    prefixed(own, config) ||
    (issue ? `#${issue[1]}` : null)
  );
}

function ticketInBranch(branch, config) {
  if (!branch || !config.ticketFromBranch) return null;
  const issue = branch.match(BRANCH_ISSUE);
  return (
    prefixed(branch, config) ||
    (issue ? `#${issue[1]}` : null)
  );
}

export {
  classifyPrompt,
  stripContext,
  ticketInBranch,
  ticketInText,
};
