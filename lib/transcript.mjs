// Turns one Claude Code transcript into timelog events.
// Prompt text is used to classify, never stored.

import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import {
  classifyPrompt,
  referencesInText,
  ticketInBranch,
  ticketInText,
} from './classify.mjs';
import {
  folderName,
  pathsInToolInput,
  repositoryOf,
} from './identity.mjs';

const ASKS = new Set(['AskUserQuestion', 'ExitPlanMode']);
const HOUR = 3600000;

// Agent records closer together than this carry no
// extra information, so the ones between are dropped.
const THIN_MS = 30000;

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((c) => c?.type === 'text')
    .map((c) => c.text)
    .join('\n');
}

// Recent versions mark who sent each prompt. Older ones
// do not, so there the text has to decide.
function isMarkedHuman(rec, marked) {
  if (rec.isSidechain || rec.isMeta) return false;
  if (rec.isCompactSummary) return false;
  return marked ? rec.origin?.kind === 'human' : true;
}

function readToolResult(rec, results, asks) {
  const body = JSON.stringify(results);
  if (results.some((r) => asks.has(r.tool_use_id))) {
    if (body.includes('User did not answer')) return null;
    if (!results.some((r) => r.is_error)) return 'answer';
  }
  if (
    rec.toolUseResult === 'User rejected tool use' ||
    body.slice(0, 600).includes("doesn't want to proceed")
  ) {
    return 'rejection';
  }
  return 'result';
}

// One input per action: a rejection also writes an
// interruption, and a prompt sent while Claude works is
// written when queued and again when delivered.
function addUnsentQueue(items, queue) {
  const delivered = new Map();
  for (const i of items) {
    if (!i.text) continue;
    if (!delivered.has(i.text)) delivered.set(i.text, []);
    delivered.get(i.text).push(i.t);
  }
  const added = new Map();
  return queue.filter((q) => {
    const near = delivered
      .get(q.text)
      ?.some((t) => Math.abs(t - q.t) < 2 * HOUR);
    const twice = q.t - (added.get(q.text) ?? -HOUR) < 60000;
    if (near || twice) return false;
    added.set(q.text, q.t);
    return true;
  });
}

function dropDoubleStops(items) {
  let last = -HOUR;
  return items.filter((i) => {
    if (
      i.input_type !== 'rejection' &&
      i.input_type !== 'interruption'
    ) {
      return true;
    }
    const double = i.t - last < 3000;
    if (!double) last = i.t;
    return !double;
  });
}

function thin(items) {
  return items.filter((e, i) => {
    if (e.event !== 'agent_activity') return true;
    const before = items[i - 1];
    const after = items[i + 1];
    e.kept =
      before?.event !== 'agent_activity' ||
      after?.event !== 'agent_activity' ||
      after.t - before.keptAt > THIN_MS;
    e.keptAt = e.kept ? e.t : before.keptAt;
    return e.kept;
  });
}

function mostUsed(counts) {
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// Repository, ticket and model are settled per turn: a
// turn runs from one prompt to the next.
function labelTurns(items, config) {
  let carried = null;
  let turn = [];
  let cwd = null;
  let branch = null;
  const close = () => {
    if (!turn.length) return;
    const used = new Map();
    let model = null;
    for (const e of turn) {
      cwd = e.cwd || cwd;
      branch = e.branch || branch;
      model = model || e.model;
      for (const p of e.paths || []) {
        const r = repositoryOf(p, config);
        if (r) used.set(r, (used.get(r) || 0) + 1);
      }
    }
    const home =
      (cwd &&
        (repositoryOf(cwd, config) || folderName(cwd))) ||
      'unknown';
    const repository = mostUsed(used) || home;
    const own = ticketInText(turn[0].text, config);
    carried = own || carried;
    // The branch says nothing about other repositories.
    const ownBranch = repository === home ? branch : null;
    const fromBranch = ticketInBranch(ownBranch, config);
    const named = referencesInText(turn[0].text, config);
    if (named.length) turn[0].references = named;
    for (const e of turn) {
      e.labels = {
        repository,
        branch: ownBranch,
        ticket: carried || fromBranch || null,
        ticket_source: own
          ? 'prompt'
          : carried
            ? 'earlier_prompt'
            : fromBranch
              ? 'branch'
              : null,
        model,
      };
    }
    turn = [];
  };
  for (const e of items) {
    if (e.actor === 'human' && e.input_type === 'prompt') {
      close();
    }
    turn.push(e);
  }
  close();
}

async function parseTranscript(file, ids, config) {
  const { session, parent = null } = ids;
  const records = [];
  let marked = false;
  const rl = createInterface({
    input: createReadStream(file, 'utf8'),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const t = Date.parse(rec?.timestamp);
    if (!Number.isFinite(t)) continue;
    marked =
      marked || 'origin' in rec || 'promptSource' in rec;
    const base = {
      t,
      id: rec.uuid,
      cwd: rec.cwd,
      branch: rec.gitBranch,
    };
    const content = rec.message?.content;
    if (rec.type === 'assistant') {
      const model = rec.message?.model;
      if (rec.isApiErrorMessage || model === '<synthetic>') {
        continue;
      }
      const tools = (
        Array.isArray(content) ? content : []
      ).filter((b) => b?.type === 'tool_use');
      records.push({
        ...base,
        kind: 'agent',
        model,
        asks: tools
          .filter((b) => ASKS.has(b.name))
          .map((b) => b.id),
        paths: tools.flatMap((b) =>
          pathsInToolInput(b.input)
        ),
      });
    } else if (rec.type === 'user') {
      const results = Array.isArray(content)
        ? content.filter((b) => b?.type === 'tool_result')
        : [];
      records.push({
        ...base,
        kind: results.length ? 'result' : 'text',
        rec: {
          isSidechain: rec.isSidechain,
          isMeta: rec.isMeta,
          isCompactSummary: rec.isCompactSummary,
          origin: rec.origin,
          toolUseResult: rec.toolUseResult,
        },
        results,
        text: textOf(content),
      });
    } else if (
      rec.type === 'queue-operation' &&
      rec.operation === 'enqueue' &&
      typeof rec.content === 'string' &&
      rec.content.trim()
    ) {
      records.push({
        ...base,
        kind: 'queue',
        id: `queue-${session}-${t}`,
        text: rec.content,
      });
    }
  }

  const asks = new Set();
  const items = [];
  const queue = [];
  const input = (r, actor, input_type, text = '') => ({
    t: r.t,
    id: r.id,
    cwd: r.cwd,
    branch: r.branch,
    event: 'input',
    actor,
    input_type,
    text,
  });
  const agent = (r) => ({
    t: r.t,
    id: r.id,
    cwd: r.cwd,
    branch: r.branch,
    model: r.model,
    paths: r.paths,
    event: 'agent_activity',
    actor: 'agent',
  });
  for (const r of records) {
    if (r.kind === 'agent') {
      r.asks.forEach((a) => asks.add(a));
      items.push(agent(r));
    } else if (r.kind === 'result') {
      const what = readToolResult(r.rec, r.results, asks);
      if (what === 'result') items.push(agent(r));
      else if (what) items.push(input(r, 'human', what));
      else items.push(input(r, 'automated', 'notification'));
    } else if (r.kind === 'queue') {
      const c = classifyPrompt(r.text);
      if (c.actor === 'human' && !parent) {
        queue.push(input(r, 'human', 'prompt', c.text));
      }
    } else if (
      r.text.startsWith('[Request interrupted') &&
      !r.rec.isSidechain &&
      !parent
    ) {
      items.push(input(r, 'human', 'interruption'));
    } else {
      const c = classifyPrompt(r.text);
      const human =
        !parent &&
        c.actor === 'human' &&
        isMarkedHuman(r.rec, marked);
      items.push(
        human
          ? input(r, 'human', 'prompt', c.text)
          : input(
              r,
              'automated',
              c.actor === 'human'
                ? 'handoff'
                : c.input_type,
              c.text
            )
      );
    }
  }

  const all = dropDoubleStops(
    [...items, ...addUnsentQueue(items, queue)].sort(
      (a, b) => a.t - b.t
    )
  );
  labelTurns(all, config);
  return thin(all).map((e) => ({
    id: `claude-code:${e.id || `${session}-${e.t}`}`,
    ts: new Date(e.t).toISOString(),
    tool: 'claude-code',
    session,
    parent_session: parent,
    event: e.event,
    actor: e.actor,
    input_type: e.input_type,
    ...e.labels,
    references: e.references,
    source: 'history',
    quality: marked ? 'observed' : 'inferred',
  }));
}

export { parseTranscript };
