// Finds transcripts and imports them, one file per
// session, so importing again replaces that session
// and nothing else.

import { readdirSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { writeHistory } from './events.mjs';
import { parseTranscript } from './transcript.mjs';

// Subagent logs live in <session>/subagents/*.jsonl.
function idsFor(file) {
  const session = basename(file, '.jsonl');
  const parts = dirname(file).split(sep);
  const at = parts.lastIndexOf('subagents');
  return at > 0
    ? {
        session: `${parts[at - 1]}.${session}`,
        parent: parts[at - 1],
      }
    : { session, parent: null };
}

function findTranscripts(root) {
  const read = [];
  const skipped = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, {
      withFileTypes: true,
    })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) walk(path);
      else if (e.name.endsWith('.jsonl')) read.push(path);
      else if (/\.jsonl\.(zst|gz)$/.test(e.name)) {
        skipped.push(path);
      }
    }
  };
  try {
    walk(root);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  return { read, skipped };
}

// Returns the number of inputs, or null if empty.
async function importTranscript(file, dir, config) {
  const ids = idsFor(file);
  const events = await parseTranscript(file, ids, config);
  if (!events.length) return null;
  writeHistory(dir, ids.session, events);
  return events.filter((e) => e.actor === 'human').length;
}

// One session and the subagents it started.
async function importSession(file, dir, config) {
  const { read } = findTranscripts(
    file.replace(/\.jsonl$/, '')
  );
  for (const f of [file, ...read]) {
    await importTranscript(f, dir, config);
  }
}

export {
  findTranscripts,
  idsFor,
  importSession,
  importTranscript,
};
