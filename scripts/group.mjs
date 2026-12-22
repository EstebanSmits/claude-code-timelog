#!/usr/bin/env node

// Lists and changes project groups.

import { TIMELOG_DIR, loadConfig } from '../lib/config.mjs';
import { readEvents } from '../lib/events.mjs';
import {
  addToGroup,
  readGroups,
  removeRepos,
  writeGroups,
} from '../lib/groups.mjs';

const USAGE = `Usage: group.mjs [command]

Optional. Reports several repositories as one project.

  (no command)            List groups and repositories
  add NAME REPO...        Put repositories in a group
  remove REPO...          Take repositories out

Examples:
  group.mjs add Acme acme-api acme-web
  group.mjs remove acme-web

Groups show in --by-project, --timesheet and --project.
Reports by repository stay the same.`;

function fail(message) {
  console.error(message);
  process.exit(2);
}

function list(groups, seen) {
  const grouped = [...groups.values()].flat();
  const out = groups.size
    ? [...groups].map(([n, repos]) => `${n}: ${repos.join(', ')}`)
    : ['No groups. Each repository is its own project.'];
  const rest = seen.filter((r) => !grouped.includes(r));
  if (rest.length) out.push('', `Not grouped: ${rest.join(', ')}`);
  return out.join('\n');
}

function main([command, ...args]) {
  if (command === '--help') {
    console.log(USAGE);
    return;
  }
  let groups = readGroups(TIMELOG_DIR);
  const { events } = readEvents([
    TIMELOG_DIR,
    ...loadConfig().logDirs,
  ]);
  const seen = [
    ...new Set(events.map((e) => e.repository).filter(Boolean)),
  ].sort();

  if (command === 'add' && args.length > 1) {
    const [name, ...repos] = args;
    for (const r of repos.filter((r) => !seen.includes(r))) {
      console.error(`Note: no time is logged for "${r}" yet.`);
    }
    groups = addToGroup(groups, name, repos);
  } else if (command === 'remove' && args.length) {
    const grouped = [...groups.values()].flat();
    const wrong = args.filter((r) => !grouped.includes(r));
    if (wrong.length) fail(`Not in a group: ${wrong.join(', ')}`);
    groups = removeRepos(groups, args);
  } else if (command) {
    fail(USAGE);
  }
  if (command) writeGroups(TIMELOG_DIR, groups);
  console.log(list(groups, seen));
}

try {
  main(process.argv.slice(2));
} catch (err) {
  fail(err.message);
}
