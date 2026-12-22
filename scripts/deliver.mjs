#!/usr/bin/env node

// Saves the report for the last full week or month in a
// folder. Made to be run by a scheduler.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { statSync, writeFileSync } from 'node:fs';
import { homedir, hostname, userInfo } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TIMELOG_DIR, loadConfig } from '../lib/config.mjs';
import { dayKeeper, shiftDay, weekStart } from '../lib/days.mjs';
import { backfill } from './backfill.mjs';
import { toCsv } from './report.mjs';

const USAGE = `Usage: deliver.mjs --cadence weekly|monthly --to FOLDER
         [--titles]

Imports new sessions, then saves the report for the last
full week (Monday to Sunday) or calendar month as JSON and
CSV. FOLDER is an absolute path that exists. A report that
is already there is kept. --titles looks up issue titles
on GitHub with the gh command.`;

function lastPeriod(cadence, today) {
  const start =
    cadence === 'weekly'
      ? weekStart(today)
      : `${today.slice(0, 7)}-01`;
  const to = shiftDay(start, -1);
  return {
    from:
      cadence === 'weekly'
        ? weekStart(to)
        : `${to.slice(0, 7)}-01`,
    to,
  };
}

// Never replaces a file: it may have been corrected or
// used for an invoice.
function save(file, content) {
  try {
    writeFileSync(file, content, { flag: 'wx' });
    console.log(`Saved: ${file}`);
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    console.log(`Already there, kept: ${file}`);
  }
}

async function deliver({ cadence, to: folder, titles }) {
  if (!['weekly', 'monthly'].includes(cadence)) {
    throw new Error(USAGE);
  }
  if (!folder || !isAbsolute(folder)) throw new Error(USAGE);
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`No such folder: ${folder}`);
  }
  const config = loadConfig();
  await backfill(
    join(homedir(), '.claude', 'projects'),
    TIMELOG_DIR,
    config
  );
  const now = new Date();
  const { from, to } = lastPeriod(
    cadence,
    dayKeeper(config.timeZone).dayOf(now.getTime())
  );
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      [
        fileURLToPath(new URL('report.mjs', import.meta.url)),
        ...['--from', from, '--to', to, '--json'],
        ...['--by-day', '--by-project', '--by-repository'],
        ...['--by-issue', '--by-tool'],
        ...(titles ? ['--titles'] : []),
      ],
      { encoding: 'utf8', maxBuffer: 2 ** 26 }
    )
  );
  const contributor = userInfo().username;
  // Tells the files of several computers apart.
  const sourceId = createHash('sha256')
    .update(`${hostname()}\0${contributor}`)
    .digest('hex')
    .slice(0, 16);
  report.exportMetadata = {
    contractVersion: 1,
    cadence,
    contributor,
    sourceId,
    generatedAt: now.toISOString(),
  };
  // With logDirs, the report covers other tools too.
  const name = config.logDirs.length
    ? 'combined'
    : 'claude-code';
  const file = join(
    folder,
    `${name}-${cadence}-${from}-${to}-${sourceId}`
  );
  save(`${file}.json`, JSON.stringify(report, null, 2) + '\n');
  save(`${file}.csv`, toCsv(report.rows) + '\n');
  for (const w of report.warnings) console.log(`Note: ${w}`);
}

export { lastPeriod };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({
      options: {
        cadence: { type: 'string' },
        to: { type: 'string' },
        titles: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    });
    if (values.help) console.log(USAGE);
    else await deliver(values);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
