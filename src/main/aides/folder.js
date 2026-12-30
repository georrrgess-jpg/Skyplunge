'use strict';
// The folder that a program such as Claude Code may work in: which ones are never handed over, how the one that was meant is
// found, what is in it before and after, and which command runs its tests. Bob goes by what is on the disk here, and not by
// what the other program says it has done.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash } = require('crypto');

const isWin = process.platform === 'win32';
const SKIP = new Set(['node_modules', '.git', '.next', '.venv', 'venv', '__pycache__', '.idea', '.vs', '.cache', 'coverage', '.gradle', '.pytest_cache', '.mypy_cache']);
/** What is mostly made by a build, but may as well be somebody's work: `bin` of a command-line tool. */
const BUILT = new Set(['dist', 'build', 'out', 'target', 'bin', 'obj', 'Library']);
/** Whether a folder of such a name is only a result here: git leaves it out, or the kind of project makes it. */
function built(at, name, top) {
  const ignored = [top, at].some((d) => { try { return fs.readFileSync(path.join(d, '.gitignore'), 'utf8').split(/\r?\n/).some((l) => l.trim().replace(/^\/|^\*\*\/|\/\*?\*?$/g, '').toLowerCase() === name.toLowerCase() || (/^\[(\w)(\w)\]/.test(l.trim()) && new RegExp(`^${l.trim().replace(/\/$/, '')}$`).test(name))); } catch { return false; } });
  if (ignored) return true;
  const near = (re) => { try { return fs.readdirSync(at).some((n) => re.test(n)); } catch { return false; } };
  return name === 'target' ? near(/^(?:Cargo\.toml|pom\.xml)$/) : name === 'Library' ? near(/^(?:Assets|ProjectSettings)$/) : name === 'bin' || name === 'obj' ? near(/\.(?:cs|vb|fs)proj$/) : false;
}
const MOST_FILES = 6000, LARGE = 1 << 20, ROOM = 60 << 20;
const PROJECT = ['package.json', 'pyproject.toml', 'requirements.txt', 'Cargo.toml', 'go.mod', 'pom.xml', 'build.gradle', 'CMakeLists.txt', 'Makefile', '.git', 'composer.json', 'Gemfile', 'index.html', 'project.godot', 'CLAUDE.md', 'AGENTS.md'];
const same = (a, b) => { const x = path.resolve(a), y = path.resolve(b); return isWin ? x.toLowerCase() === y.toLowerCase() : x === y; };
/** Whether `child` is inside `dir` or the folder itself. */
const inside = (dir, child) => { const r = path.relative(isWin ? path.resolve(dir).toLowerCase() : path.resolve(dir), isWin ? path.resolve(child).toLowerCase() : path.resolve(child)); return !r || (r !== '..' && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r)); };
const there = (f) => { try { return fs.statSync(f); } catch { return null; } };
const real = (f) => { try { return fs.realpathSync.native(f); } catch { return path.resolve(f); } };

/**
 * Why a folder is not handed over, in words for the user, or ''.
 * @param own folders that are too much as a whole: desktop, documents, downloads …
 */
function against(dir, { home = os.homedir(), own = [], env = process.env } = {}) {
  if (!dir || !path.isAbsolute(dir)) return 'I need the whole path of the folder.';
  // Before anything looks at it: Windows signs in to a foreign computer as soon as one of its paths is touched, //so/as well.
  const NETWORK = 'That folder is on the network. I only hand over folders on this PC.';
  if (/^[\\/]{2}/.test(dir)) return NETWORK;
  const at = real(dir), stat = there(at);
  if (/^[\\/]{2}/.test(at)) return NETWORK; // a drive or a link that leads there
  if (!stat?.isDirectory()) return 'That folder isn’t there.';
  if (same(at, path.parse(at).root)) return 'That is a whole drive. I only hand over the folder of one project.';
  if (inside(at, real(home))) return 'That is your whole user folder. I only hand over the folder of one project.';
  const system = [env.SystemRoot, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData, ...(isWin ? [] : ['/etc', '/usr', '/bin', '/lib', '/boot', '/dev', '/proc', '/sys', '/root/.ssh'])].filter(Boolean);
  if (system.some((s) => inside(s, at))) return 'That folder belongs to Windows or to a program.';
  const kept = ['.ssh', '.aws', '.gnupg', '.claude', '.codex', '.gemini', '.config', 'AppData', '.azure', '.kube'].map((n) => path.join(real(home), n));
  const temp = real(os.tmpdir());
  if (kept.some((k) => inside(k, at) && !(path.basename(k) === 'AppData' && inside(temp, at) && !same(temp, at)))) return 'Programs keep their settings and keys there. I leave that folder alone.';
  const whole = [...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'OneDrive'].map((n) => path.join(real(home), n)), ...own.filter(Boolean).map(real)].find((d) => same(d, at) || (inside(at, d) && !same(at, d)));
  if (whole) return `That is all of your ${path.basename(at)} folder. Make a folder for the project in it, and I hand over that one.`;
  return '';
}

const looksLike = (dir) => PROJECT.some((f) => fs.existsSync(path.join(dir, f)));
const plain = (s) => String(s).toLowerCase().normalize('NFKD').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, '');
/** Where people keep such folders. @param extra more of them, such as the places of Bob's own projects */
function roots({ home = os.homedir(), documents = '', extra = [] } = {}) {
  const at = (...p) => path.join(home, ...p);
  return [...extra, at('source', 'repos'), at('Projects'), at('projects'), at('dev'), at('Dev'), at('code'), at('Code'), at('src'), at('git'), at('repos'), at('GitHub'), at('workspace'), at('Documents', 'GitHub'), at('Documents', 'Projects'), at('Documents', 'Bob'), documents, documents && path.join(documents, 'Bob'), at('Documents'), at('Desktop')]
    .filter(Boolean).filter((d, i, all) => all.findIndex((x) => same(x, d)) === i && there(d)?.isDirectory());
}
const GENERIC = /^(?:project|folder|code|repo|app|game|program|website|tests?|my|the|this)$/;
/**
 * The folders that a name may mean, the best first.
 * @param name "snake game"  @param titles of open editors: "main.js - snake-game - Visual Studio Code"
 * @returns [{ dir, exact }]
 */
function find(name, { titles = [], ...where } = {}) {
  const want = plain(String(name).replace(/\b(?:my|the|this|our|project|folder|repo(?:sitory)?|code ?base)\b/gi, ' ')), open = titles.map((t) => / - ([^-–—]{2,60}?)(?: \([^)]*\))?(?: \[[^\]]*\])? - (?:Visual Studio Code|Cursor|Windsurf|VSCodium)/i.exec(String(t).replace(/^[●•*]\s*/, ''))?.[1] || /^(?:Welcome - )?([^-–—]{2,60}?) - (?:Visual Studio Code|Cursor)\b/i.exec(t)?.[1] || '').filter(Boolean);
  const hits = [];
  for (const root of roots(where)) {
    let names = [];
    try { names = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name) && !BUILT.has(e.name)).slice(0, 600).map((e) => e.name); } catch { continue; }
    for (const n of names) {
      const dir = path.join(root, n), p = plain(n), isOpen = open.some((o) => plain(o) === p);
      if (hits.some((h) => same(h.dir, dir))) continue;
      const exact = !!want && p === want, near = !!want && want.length > 3 && !GENERIC.test(want) && (p.includes(want) || (p.length > 3 && want.includes(p)));
      if (exact || near || (!want && isOpen)) hits.push({ dir, exact, open: isOpen, score: (exact ? 8 : 0) + (near ? 3 : 0) + (isOpen ? 4 : 0) + (looksLike(dir) ? 2 : 0) });
    }
  }
  return hits.sort((a, b) => b.score - a.score).filter((h) => h.score > 1).slice(0, 5).map(({ dir, exact, open: o }) => ({ dir, exact, open: o }));
}

/** What is in the folder, with the content of what is small enough, so that it can be put back. */
function snap(dir) {
  const files = new Map();
  const left = [];
  let room = ROOM, all = true;
  const walk = (at, rel) => {
    let list = [];
    try { list = fs.readdirSync(at, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (files.size >= MOST_FILES) return void (all = false);
      const r = rel ? `${rel}/${e.name}` : e.name, f = path.join(at, e.name);
      if (e.isSymbolicLink()) continue; // it may lead anywhere
      if (e.isDirectory()) { if (BUILT.has(e.name) && built(at, e.name, dir)) left.push(r); else if (!SKIP.has(e.name)) walk(f, r); continue; }
      if (!e.isFile()) continue;
      const s = there(f);
      if (!s) continue;
      const one = { size: s.size, time: s.mtimeMs };
      if (s.size <= LARGE && room >= s.size) try { one.data = fs.readFileSync(f); one.hash = createHash('sha1').update(one.data).digest('hex'); room -= s.size; } catch {}
      files.set(r, one);
    }
  };
  walk(dir, '');
  return { dir, files, all, left };
}
/** @returns { made: [rel], changed: [rel], gone: [rel], all } */
function differ(before, after) {
  const made = [], changed = [], gone = [];
  for (const [r, a] of after.files) {
    const b = before.files.get(r);
    if (!b) made.push(r);
    else if (a.hash && b.hash ? a.hash !== b.hash : a.size !== b.size || a.time !== b.time) changed.push(r);
  }
  for (const r of before.files.keys()) if (!after.files.has(r)) gone.push(r);
  return { made: made.sort(), changed: changed.sort(), gone: gone.sort(), all: before.all && after.all };
}

const text = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
/**
 * The project's own tests.
 * @returns { say: 'npm test', file: name of the program, args, npm } or null
 */
function testsOf(dir) {
  const pkg = (() => { try { return JSON.parse(text(path.join(dir, 'package.json'))); } catch { return null; } })(), script = pkg?.scripts?.test;
  if (script && !/no test specified/.test(script)) return { say: 'npm test', npm: true, args: ['test', '--silent'] };
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  const has = (re, at = names) => at.some((n) => re.test(n)), sub = (n) => { try { return fs.readdirSync(path.join(dir, n)); } catch { return []; } };
  if (names.includes('Cargo.toml')) return { say: 'cargo test', file: 'cargo', args: ['test', '--quiet'] };
  if (names.includes('go.mod')) return { say: 'go test', file: 'go', args: ['test', './...'] };
  if (has(/\.(?:sln|csproj)$/)) return { say: 'dotnet test', file: 'dotnet', args: ['test', '--nologo'] };
  const py = has(/^test_.*\.py$|_test\.py$/) || has(/^test_.*\.py$|_test\.py$/, [...sub('tests'), ...sub('test')]);
  if (py) return { say: 'the Python tests', file: 'python', args: ['-m', /pytest/.test(text(path.join(dir, 'pyproject.toml')) + text(path.join(dir, 'requirements.txt')) + text(path.join(dir, 'pytest.ini'))) || names.includes('pytest.ini') ? 'pytest' : 'unittest', ...(names.includes('pytest.ini') || /pytest/.test(text(path.join(dir, 'pyproject.toml')) + text(path.join(dir, 'requirements.txt'))) ? ['-q'] : ['discover', ...(sub('tests').length ? ['-s', 'tests'] : [])])] };
  if (has(/\.test\.[cm]?js$/) || has(/\.test\.[cm]?js$/, [...sub('test'), ...sub('tests')])) return { say: 'the tests', file: 'node', args: ['--test'] };
  return null;
}
const tidy = (s) => s.replace(/\x1b\[[\d;]*[A-Za-z]/g, '');
/** What a run of tests said, in one line for the user and a few for the next try. */
function verdict({ code, out = '', err = '' }) {
  const all = tidy(`${out}\n${err}`), n = (re) => Number(re.exec(all)?.[1] ?? NaN);
  const failed = [n(/^[#ℹ\s]*fail(?:ed|ures)?[: ]+(\d+)/im), n(/(\d+) (?:tests? )?fail(?:ed|ing|ures?)/i), n(/failures=(\d+)/i)].find((x) => !Number.isNaN(x)), passed = [n(/^[#ℹ\s]*pass(?:ed)?[: ]+(\d+)/im), n(/(\d+) (?:tests? )?pass(?:ed|ing)/i), n(/^Ran (\d+) tests?/im)].find((x) => !Number.isNaN(x));
  const none = code !== 0 && /no tests? (?:found|files|ran|collected)|collected 0 items|Ran 0 tests/i.test(all) || (code === 0 && passed === 0 && !failed);
  if (none) return { ok: null, line: 'There were no tests to run.', tail: '' };
  if (code === 0) return { ok: true, line: passed === 1 ? 'The one test passes.' : passed ? `All ${passed} tests pass.` : 'The tests ended without an error.', tail: '' };
  return { ok: false, line: failed ? `${failed} ${failed === 1 ? 'test fails' : 'tests fail'}${passed ? `, ${passed} pass` : ''}.` : 'The tests do not pass.', tail: all.trim().split('\n').slice(-40).join('\n').slice(-3000) };
}

module.exports = { against, find, roots, snap, differ, testsOf, verdict, inside, same, looksLike, SKIP };
