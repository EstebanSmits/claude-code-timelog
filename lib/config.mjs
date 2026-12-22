// Shared configuration. Reads
// ${TIMELOG_DIR}/config.json if present and
// merges it with the defaults.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const TIMELOG_DIR =
  process.env.CLAUDE_TIMELOG_DIR ||
  join(homedir(), '.claude', 'timelog');

const DEFAULT_CONFIG = {
  breakThreshold: 900,
  timeZone:
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ticketPrefixes: [],
  ticketFromBranch: true,
  projects: [],
  logDirs: [],
};

const isStrings = (v) =>
  Array.isArray(v) &&
  v.every((s) => typeof s === 'string');

const isZone = (v) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: v });
    return typeof v === 'string';
  } catch {
    return false;
  }
};

const RULES = {
  breakThreshold: [
    (v) => Number.isFinite(v) && v > 0 && v <= 86400,
    'must be 1-86400 (seconds)',
  ],
  timeZone: [isZone, 'must be an IANA time zone'],
  ticketPrefixes: [
    (v) =>
      isStrings(v) &&
      v.every((s) => /^[A-Za-z][A-Za-z0-9]*$/.test(s)),
    'must be a list of prefixes such as "BAN"',
  ],
  ticketFromBranch: [
    (v) => typeof v === 'boolean',
    'must be true or false',
  ],
  projects: [
    (v) =>
      Array.isArray(v) &&
      v.every(
        (m) =>
          m &&
          typeof m.repository === 'string' &&
          (m.path === undefined ||
            typeof m.path === 'string') &&
          (m.project === undefined ||
            typeof m.project === 'string')
      ),
    'must be a list of {path?, repository, project?}',
  ],
  logDirs: [isStrings, 'must be a list of folders'],
  defaultReport: [isStrings, 'must be a list of flags'],
};

const REMOVED = {
  ticketPatterns: 'ticketPrefixes',
  projectPattern: 'projects',
  projectSource: 'projects',
};

const warn = (msg) => console.error(`timelog: ${msg}`);

function validateConfig(cfg) {
  const result = { ...DEFAULT_CONFIG, ...cfg };
  for (const [key, [ok, rule]] of Object.entries(RULES)) {
    if (key in result && !ok(result[key])) {
      warn(`${key} ${rule}. Using default.`);
      if (key in DEFAULT_CONFIG) {
        result[key] = DEFAULT_CONFIG[key];
      } else {
        delete result[key];
      }
    }
  }
  for (const [key, now] of Object.entries(REMOVED)) {
    if (key in result) {
      warn(`${key} is no longer used; see ${now}.`);
      delete result[key];
    }
  }
  return result;
}

function loadConfig() {
  let raw;
  try {
    raw = readFileSync(
      join(TIMELOG_DIR, 'config.json'),
      'utf8'
    );
  } catch {
    return validateConfig({});
  }
  try {
    return validateConfig(JSON.parse(raw));
  } catch {
    warn('config.json is not valid JSON. Using defaults.');
    return validateConfig({});
  }
}

export {
  DEFAULT_CONFIG,
  TIMELOG_DIR,
  loadConfig,
  validateConfig,
};
