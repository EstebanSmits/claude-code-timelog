// Works out which repository a path belongs to.
// Worktrees resolve to their main repository.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix } from 'node:path';

const WINDOWS = process.platform === 'win32';

// Forward slashes everywhere; Git Bash drive
// paths (/d/repos) become D:/repos on Windows.
function normalisePath(p, windows = WINDOWS) {
  let s = p.replace(/[\\/]+/g, '/');
  if (windows) {
    s = s.replace(
      /^\/([A-Za-z])(?=\/|$)/,
      (_, d) => `${d}:`
    );
    s = s.replace(
      /^[a-z]:/,
      (d) => d.toUpperCase()
    );
  }
  return s.length > 1 ? s.replace(/\/$/, '') : s;
}

const sameCase = (s) => (WINDOWS ? s.toLowerCase() : s);
const HOME = sameCase(normalisePath(homedir()));

// { root, gitDir } for a folder holding .git, else null.
// In a worktree .git is a file pointing at
// <main>/.git/worktrees/<name>.
function readGit(dir) {
  const dotGit = `${dir}/.git`;
  try {
    if (statSync(dotGit).isDirectory()) {
      return { root: dir, gitDir: dotGit };
    }
    const target = readFileSync(dotGit, 'utf8')
      .replace(/^gitdir:\s*/, '')
      .trim();
    const gitDir = normalisePath(
      /^([A-Za-z]:|\/)/.test(target)
        ? target
        : posix.join(dir, target)
    );
    const main = gitDir.match(
      /^(.*)\/\.git\/worktrees\/[^/]+$/
    );
    return { root: main ? main[1] : dir, gitDir };
  } catch {
    return null;
  }
}

const cache = new Map();

function findGit(path) {
  const seen = [];
  let dir = path;
  let found = null;
  for (;;) {
    if (cache.has(dir)) {
      found = cache.get(dir);
      break;
    }
    seen.push(dir);
    // A home folder kept in git is not a project.
    if (
      sameCase(dir) !== HOME &&
      existsSync(`${dir}/.git`)
    ) {
      found = readGit(dir);
      break;
    }
    const up = posix.dirname(dir);
    if (up === dir || up === '.') break;
    dir = up;
  }
  for (const d of seen) cache.set(d, found);
  return found;
}

// Repository name, or null when the path is in none.
// Configured path prefixes win, which also covers
// folders that no longer exist.
function repositoryOf(path, config) {
  const p = normalisePath(path);
  const hit = config.projects
    .filter(
      (m) =>
        m.path &&
        sameCase(p).startsWith(
          sameCase(normalisePath(m.path))
        )
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (hit) return hit.repository;
  const git = findGit(p);
  return git ? posix.basename(git.root) : null;
}

function projectOf(repository, config) {
  return (
    config.projects.find(
      (m) => m.repository === repository && m.project
    )?.project || repository
  );
}

const folderName = (cwd) =>
  posix.basename(normalisePath(cwd)) || 'unknown';

function branchOf(cwd) {
  const git = findGit(normalisePath(cwd));
  if (!git) return null;
  try {
    return (
      readFileSync(`${git.gitDir}/HEAD`, 'utf8')
        .match(/^ref: refs\/heads\/(.+)$/m)?.[1] || null
    );
  } catch {
    return null;
  }
}

const PATH_RE = WINDOWS
  ? /(?<![A-Za-z])[A-Za-z]:[\\/][^\s"'`;|&<>()*?,]+|(?<![\w:/.~$}-])\/[A-Za-z]\/[^\s"'`;|&<>()*?,]+/g
  : /(?<![\w:/.~$}-])\/[^\s"'`;|&<>()*?,]+/g;

// Absolute paths in a tool call, including the ones
// inside shell commands.
function pathsInToolInput(input) {
  return (
    JSON.stringify(input ?? {})
      .slice(0, 20000)
      .replaceAll('\\\\', '/')
      .match(PATH_RE) || []
  );
}

export {
  branchOf,
  folderName,
  normalisePath,
  pathsInToolInput,
  projectOf,
  repositoryOf,
};
