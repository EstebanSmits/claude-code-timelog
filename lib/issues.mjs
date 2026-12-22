// Where a "#42" lives and what it is called.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ticketInBranch, ticketName } from './classify.mjs';

const run = promisify(execFile);
const AT_ONCE = 8;

// The branch rule runs here and not only at import, so a
// change in settings works at once and for every tool.
function branchTickets(events, config) {
  return events.map((e) => {
    if (!e.branch) return e;
    if (e.ticket && e.ticket_source !== 'branch') return e;
    const ticket = ticketInBranch(e.branch, config);
    return {
      ...e,
      ticket,
      ticket_source: ticket ? 'branch' : null,
    };
  });
}

// Issue numbers repeat between repositories. A link in the
// same session decides, then the only repository ever
// linked for that number, then the one worked in.
function ticketRepositories(events) {
  const inSession = new Map();
  const everywhere = new Map();
  const fullNames = new Map();
  for (const e of events) {
    for (const r of e.references || []) {
      if (!r.repository) continue;
      const name = ticketName(r);
      const key = `${e.session} ${name}`;
      if (!inSession.has(key)) inSession.set(key, r.repository);
      if (!everywhere.has(name)) everywhere.set(name, new Set());
      everywhere.get(name).add(r.repository);
      fullNames.set(r.repository.split('/')[1], r.repository);
    }
  }
  return (e) => {
    if (!e.ticket?.startsWith('#')) return null;
    const linked = everywhere.get(e.ticket);
    const here = fullNames.get(e.repository);
    return (
      inSession.get(`${e.session} ${e.ticket}`) ||
      (linked?.size === 1 && [...linked][0]) ||
      ((!linked || linked.has(here)) && here) ||
      null
    );
  };
}

async function askGitHub(repository, number) {
  const { stdout } = await run(
    'gh',
    [
      'api',
      `repos/${repository}/issues/${number}`,
      '--jq',
      '.title',
    ],
    { timeout: 15000, windowsHide: true }
  );
  return stdout.trim();
}

// Adds a title after the ticket columns. A title that
// cannot be read stays empty and is counted.
async function addTitles(rows, ask = askGitHub) {
  const titles = new Map();
  for (const r of rows) {
    if (r.ticket_repository) {
      titles.set(`${r.ticket_repository}${r.ticket}`, null);
    }
  }
  const todo = [...titles.keys()];
  let missing = 0;
  const worker = async () => {
    for (let k = todo.pop(); k; k = todo.pop()) {
      try {
        titles.set(k, await ask(...k.split('#')));
      } catch {
        missing++;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return {
    missing,
    rows: rows.map((r) => {
      const title =
        titles.get(`${r.ticket_repository}${r.ticket}`) ?? null;
      return Object.fromEntries(
        Object.entries(r).flatMap(([k, v]) =>
          k === 'ticket_repository'
            ? [[k, v], ['ticket_title', title]]
            : [[k, v]]
        )
      );
    }),
  };
}

export { addTitles, branchTickets, ticketRepositories };
