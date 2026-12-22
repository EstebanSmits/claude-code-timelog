#!/usr/bin/env node

// Prints a time report from the timelog.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TIMELOG_DIR, loadConfig } from '../lib/config.mjs';
import { dayKeeper, isDay, weekStart } from '../lib/days.mjs';
import { readEvents } from '../lib/events.mjs';
import { readGroups } from '../lib/groups.mjs';
import { addTitles } from '../lib/issues.mjs';
import { buildReport } from '../lib/report.mjs';

const USAGE = `Usage: report.mjs [options]

Period (days in your time zone):
  --week            This week (default)
  --month           This month
  --from DATE       Start date (YYYY-MM-DD)
  --to DATE         End date (YYYY-MM-DD)

Grouping (default: day, repository and ticket):
  --by-day  --by-project  --by-repository
  --by-ticket  --by-model  --by-branch
  --by-tool
  --by-issue        Ticket, its repository and evidence
  --timesheet       Project and ticket
  A project is one repository, or a group made with
  "claudelog group".

Filters:
  --project NAME    Filter by project
  --repository NAME Filter by repository
  --ticket ID       Filter by ticket

Output:
  --titles          Look up issue titles on GitHub (needs
                    the gh command; use with --by-issue)
  --json            timelog.report/1 JSON
  --csv             Rows as CSV
  --help            Show this help

Examples:
  report.mjs --week --by-ticket
  report.mjs --from 2026-02-01 --to 2026-02-14
  report.mjs --timesheet --project my-app`;

const flag = { type: 'boolean' };
const text = { type: 'string' };
const OPTIONS = {
  week: flag,
  month: flag,
  from: text,
  to: text,
  'by-day': flag,
  'by-project': flag,
  'by-repository': flag,
  'by-ticket': flag,
  'by-model': flag,
  'by-branch': flag,
  'by-tool': flag,
  'by-issue': flag,
  titles: flag,
  timesheet: flag,
  project: text,
  repository: text,
  ticket: text,
  json: flag,
  csv: flag,
  help: flag,
};

function columnsFor(v) {
  const picked = [
    ['date', v['by-day']],
    ['project', v['by-project'] || v.timesheet],
    ['repository', v['by-repository']],
    ['ticket', v['by-ticket'] || v['by-issue'] || v.timesheet],
    ['ticket_repository', v['by-issue']],
    ['ticket_source', v['by-issue']],
    ['model', v['by-model']],
    ['branch', v['by-branch']],
    ['tool', v['by-tool']],
  ]
    .filter(([, on]) => on)
    .map(([name]) => name);
  if (picked.length) return picked;
  return v.json || v.csv
    ? ['date', 'project', 'repository', 'ticket']
    : ['date', 'repository', 'ticket'];
}

function periodFor(v, today) {
  const to = v.to || today;
  if (v.from) return { from: v.from, to };
  return {
    from: v.month ? `${to.slice(0, 7)}-01` : weekStart(to),
    to,
  };
}

function readSources(dirs) {
  const sources = [];
  const warnings = [];
  for (const dir of dirs) {
    const file = join(dir, 'import.json');
    if (existsSync(file)) {
      const s = JSON.parse(readFileSync(file, 'utf8'));
      sources.push({
        tool: s.tool,
        files_found: s.files_found,
        files_read: s.files_read,
        files_skipped: s.files_skipped,
      });
      if (s.files_skipped) {
        warnings.push(
          `${s.files_skipped} ${s.tool} files could ` +
            'not be read. Their time is missing.'
        );
      }
    }
    if (
      existsSync(dir) &&
      readdirSync(dir).some((f) =>
        /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)
      )
    ) {
      warnings.push(
        `${dir} has logs from before version 0.4, which ` +
          'are not used. Run backfill to rebuild them.'
      );
    }
  }
  return { sources, warnings };
}

function fmtDur(seconds) {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min}m`;
  const m = String(min % 60).padStart(2, '0');
  return `${Math.floor(min / 60)}h ${m}m`;
}

function csvCell(value) {
  let s = String(value ?? '');
  // Stops a spreadsheet running a label as a formula.
  if (/^[=+@-]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s)
    ? `"${s.replaceAll('"', '""')}"`
    : s;
}

function toCsv(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  return [
    keys.join(','),
    ...rows.map((r) =>
      keys.map((k) => csvCell(r[k])).join(',')
    ),
  ].join('\n');
}

function table(rows) {
  const names = {
    attention_s: 'Attention',
    window_s: 'Window',
    agent_s: 'Agent',
    inputs: 'Inputs',
    sessions: 'Sessions',
  };
  const keys = Object.keys(rows[0]);
  const numeric = (k) => k in names;
  let shownDate = null;
  const cells = rows.map((r) =>
    keys.map((k) => {
      if (k.endsWith('_s')) return fmtDur(r[k]);
      if (k === 'date' && keys.length > 6) {
        if (r.date === shownDate) return '';
        shownDate = r.date;
      }
      return String(r[k] ?? `(no ${k})`);
    })
  );
  const head = keys.map(
    (k) => names[k] || k[0].toUpperCase() + k.slice(1)
  );
  const width = keys.map((_, i) =>
    Math.max(...[head, ...cells].map((c) => c[i].length))
  );
  const line = (c) =>
    c
      .map((s, i) =>
        numeric(keys[i])
          ? s.padStart(width[i])
          : s.padEnd(width[i])
      )
      .join('  ')
      .trimEnd();
  return [
    line(head),
    width.map((w) => '\u2500'.repeat(w)).join('  '),
    ...cells.map(line),
  ].join('\n');
}

function toText(report) {
  const { period, totals: t } = report;
  const limits = report.sensitivity
    .map(
      (s) =>
        `${s.gap_limit_seconds / 60} min ` +
        `${fmtDur(s.attention_s)}\u2013${fmtDur(s.window_s)}`
    )
    .join(', ');
  const out = [
    `Timelog ${period.from} to ${period.to} ` +
      `(${period.time_zone})`,
    '',
    `Your time    ${fmtDur(t.attention_s)} attention ` +
      `to ${fmtDur(t.window_s)} window, ` +
      `${t.inputs} inputs`,
    `Agent time   ${fmtDur(t.agent_s)}, of which ` +
      `${fmtDur(t.autonomous_s)} without you`,
    `Either       ${fmtDur(t.elapsed_s)}`,
    `By limit     ${limits}`,
    '',
  ];
  if (report.tools.length > 1) {
    for (const r of report.tools) {
      out.push(
        `${r.tool}: ${fmtDur(r.attention_s)} attention ` +
          `to ${fmtDur(r.window_s)} window, ` +
          `${fmtDur(r.agent_s)} agent, ${r.inputs} inputs`
      );
    }
    out.push('');
  }
  if (report.rows.length) {
    out.push(
      table(report.rows),
      '',
      'Attention and Window add up. Agent time can ' +
        'overlap between rows.'
    );
  } else {
    out.push('No activity in this period.');
  }
  for (const w of report.warnings) out.push(`Note: ${w}`);
  return out.join('\n');
}

export { columnsFor, fmtDur, periodFor, toCsv, toText };

function fail(message) {
  console.error(message);
  process.exit(2);
}

async function main() {
  let v;
  try {
    v = parseArgs({ options: OPTIONS }).values;
  } catch (err) {
    fail(`${err.message}\nRun with --help for usage.`);
  }
  if (v.help) {
    console.log(USAGE);
    return;
  }
  for (const key of ['from', 'to']) {
    if (key in v && !isDay(v[key])) {
      fail(`Invalid date for --${key}: ${v[key]}`);
    }
  }
  const config = loadConfig();
  let groups;
  try {
    groups = readGroups(TIMELOG_DIR);
  } catch (err) {
    fail(err.message);
  }
  const today = dayKeeper(config.timeZone).dayOf(Date.now());
  const period = periodFor(v, today);
  if (period.from > period.to) fail('--from is after --to.');

  const dirs = [TIMELOG_DIR, ...config.logDirs];
  const { events, problems } = readEvents(dirs);
  const { sources, warnings } = readSources(dirs);
  if (problems.lines) {
    warnings.push(`${problems.lines} log lines were unreadable.`);
  }
  if (!events.length) {
    for (const w of warnings) console.error(w);
    console.error(
      `No timelog data for ${period.from} to ` +
        `${period.to} in ${TIMELOG_DIR}. ` +
        'Run claudelog backfill first.'
    );
    process.exit(1);
  }
  const report = buildReport(events, config, {
    ...period,
    groups,
    project: v.project,
    repository: v.repository,
    ticket: v.ticket,
    columns: columnsFor(v),
    sources,
    warnings,
  });
  if (v.titles) {
    const { rows, missing } = await addTitles(report.rows);
    report.rows = rows;
    if (missing) {
      report.warnings.push(
        `${missing} issue titles could not be looked up.`
      );
    }
  }
  if (v.json) console.log(JSON.stringify(report, null, 2));
  else if (v.csv) console.log(toCsv(report.rows));
  else console.log(toText(report));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
