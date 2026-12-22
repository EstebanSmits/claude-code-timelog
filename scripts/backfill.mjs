#!/usr/bin/env node

// Imports every Claude Code transcript into the timelog.
// Safe to run again.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { TIMELOG_DIR, loadConfig } from '../lib/config.mjs';
import {
  findTranscripts,
  importTranscript,
} from '../lib/import.mjs';

const TRANSCRIPTS_DIR = join(
  homedir(),
  '.claude',
  'projects'
);

async function backfill(root, dir, config) {
  const { read, skipped } = findTranscripts(root);
  const summary = {
    tool: 'claude-code',
    imported_at: new Date().toISOString(),
    files_found: read.length + skipped.length,
    files_read: 0,
    files_skipped: skipped.length,
    sessions: 0,
    inputs: 0,
  };
  for (const file of read) {
    let inputs;
    try {
      inputs = await importTranscript(file, dir, config);
    } catch (err) {
      console.error(`Could not read ${file}: ${err.message}`);
      summary.files_skipped++;
      continue;
    }
    summary.files_read++;
    if (inputs === null) continue;
    summary.sessions++;
    summary.inputs += inputs;
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'import.json'),
    JSON.stringify(summary, null, 2) + '\n'
  );
  return summary;
}

export { backfill };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await backfill(
    TRANSCRIPTS_DIR,
    TIMELOG_DIR,
    loadConfig()
  );
  console.error(
    `Read ${s.files_read} of ${s.files_found} ` +
      `transcripts: ${s.sessions} sessions, ` +
      `${s.inputs} inputs.`
  );
  if (s.files_skipped) {
    console.error(
      `WARNING: ${s.files_skipped} files were skipped.`
    );
  }
  console.error(`Output: ${TIMELOG_DIR}`);
}
