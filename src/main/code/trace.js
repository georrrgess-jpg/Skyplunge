'use strict';
// Reads what a program or a test run printed: what went wrong, in which file and line, and which of those lines is the
// user's own. The ones that everybody meets are answered here; for the rest a model gets just this and a piece of the file.
const path = require('path');
const { slashes } = require('./files');

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const FOREIGN = /(?:^|[\\/])(?:node_modules|site-packages|dist-packages|bower_components|\.cargo|\.rustup|\.nuget|\.gradle|\.m2|pkg[\\/]mod|\.venv|venv)[\\/]|^node:|^internal[\\/]|[\\/]lib[\\/]python[\d.]+[\\/]|\\Python\d*\\Lib\\|^<|^\/rustc\/|[\\/]usr[\\/](?:local[\\/])?(?:lib|go)[\\/]|^(?:java|javax|jdk|sun|junit|org\.junit|org\.gradle)\b/i;
const TESTS = /(?:^|\/)(?:tests?|__tests__|specs?)\/|[._](?:test|spec)\.\w+$|(?:^|\/)test_[^/]+$|_test\.\w+$|Tests?\.(?:java|cs|kt)$/i;
const PIP = { cv2: 'opencv-python', PIL: 'pillow', yaml: 'pyyaml', sklearn: 'scikit-learn', bs4: 'beautifulsoup4', dotenv: 'python-dotenv', serial: 'pyserial', Crypto: 'pycryptodome', dateutil: 'python-dateutil', jwt: 'pyjwt', docx: 'python-docx', fitz: 'pymupdf', win32api: 'pywin32', usb: 'pyusb', magic: 'python-magic' };
const PORTS = { 5432: 'PostgreSQL', 3306: 'MySQL', 27017: 'MongoDB', 6379: 'Redis', 1433: 'SQL Server', 5672: 'RabbitMQ', 9200: 'Elasticsearch', 2375: 'Docker' };

/** What a program printed, without colours, without lines that never end and pages of nothing: a hostile one could keep Bob busy with them for hours. */
const tidy = (raw) => {
  let empty = 0;
  return String(raw).slice(-900000).replace(ANSI, '').replace(/\r\n?/g, '\n').split('\n').map((l) => (l.length > 1500 ? `${l.slice(0, 1500)}…` : l)).filter((l) => (empty = l.trim() ? 0 : empty + 1) < 4).join('\n');
};

/** The errors that are the same everywhere, answered without a model. Each gives { say, fix } or nothing. */
const KNOWN = [
  [/EADDRINUSE[^\n]*?:(\d{2,5})\b|address already in use[^\n]*?(\d{4,5})|(?:port) (\d{2,5}) is (?:already )?in use/i, (m) => { const p = m[1] || m[2] || m[3]; return { say: `Port ${p} is taken: the program is still running from before, or something else uses it. Close the older one, or start this on another port.`, about: `port ${p}` }; }],
  [/ModuleNotFoundError: No module named ['"]([\w.]+)['"]/, (m, own) => { const name = m[1].split('.')[0]; return own(`${name}.py`) || own(`${name}/__init__.py`) ? { say: `Python doesn’t find ${name}, which is in your own project. Start it from the project’s folder, or as a module with python -m.` } : { say: `The Python package ${PIP[name] || name} isn’t installed for the Python that ran this. Installing it with “python -m pip install ${PIP[name] || name}” fixes that.`, install: ['pip', PIP[name] || name] }; }],
  [/Cannot find (?:module|package) ['"]([^'"]+)['"]/, (m) => (/^[./]|^[a-z]:/i.test(m[1]) ? null : { say: `The package ${m[1].split('/').slice(0, m[1].startsWith('@') ? 2 : 1).join('/')} isn’t installed here. Running “npm install” in the project’s folder fixes that, if it is in package.json; otherwise “npm install ${m[1].split('/').slice(0, m[1].startsWith('@') ? 2 : 1).join('/')}”.`, install: ['npm'] })],
  [/ENOENT[^\n]*package\.json|Could not read package\.json/, () => ({ say: 'There is no package.json where that was started, so npm was in the wrong folder. Go into the project’s folder first.' })],
  [/Missing script: ["']?([\w:.-]+)/i, (m) => ({ say: `This project has no script called ${m[1]}. Its scripts are in package.json.` })],
  [/ERR_REQUIRE_ESM|require\(\) of ES Module/, () => ({ say: 'One of the packages can only be loaded with import, and your code uses require. Use “await import(…)” there, or an older version of that package.' })],
  [/Cannot use import statement outside a module|require is not defined in ES module scope/, (m) => ({ say: /require/.test(m[0]) ? 'package.json says "type": "module", so this file has to use import instead of require, or be called .cjs.' : 'Node takes this file for the older kind. Add "type": "module" to package.json, or call the file .mjs.' })],
  [/ERESOLVE/, () => ({ say: 'Two packages want different versions of the same one. The lines after “Found” and “Could not resolve” name them: update the older of the two rather than using --force.' })],
  [/ECONNREFUSED[^\n]*?:(\d{2,5})\b/, (m) => ({ say: `Nothing answers on port ${m[1]}${PORTS[m[1]] ? `, where ${PORTS[m[1]]} should be. Is it started?` : '. The server that this talks to isn’t running, or runs on another port.'}` })],
  [/running scripts is disabled on this system/i, () => ({ say: 'PowerShell blocks scripts on this PC. Use the command prompt for this one, or write npm.cmd instead of npm.' })],
  [/['‘"]?([\w.-]+)['’"]? is not recognized as (?:an internal|the name)|([\w.-]+): command not found/, (m) => ({ say: `${m[1] || m[2]} isn’t installed, or Windows doesn’t know where it is. After installing it, open a new terminal.` })],
  [/JavaScript heap out of memory/, () => ({ say: 'Node ran out of memory. Usually something grows without end, such as a list in a loop; for a big build, more memory can be given with --max-old-space-size.' })],
  [/TabError|inconsistent use of tabs/, () => ({ say: 'Tabs and spaces are mixed at the start of lines in that file. Let your editor turn all tabs into spaces.' })],
  [/Permission denied \(publickey\)/, () => ({ say: 'The server doesn’t know your key. Sign in once in GitHub Desktop, or add your public key to your account there.' })],
  [/error: externally-managed-environment/, () => ({ say: 'This Python belongs to the system. Make an environment for the project with “python -m venv .venv” and install into that.' })],
];

/** The places that a text names, in the order in which they stand there: { file, line, col, in } */
function places(text) {
  const out = [], add = (file, line, col = 0, fn = '', at = 0) => out.push({ file: file.replace(/^file:\/\/\/?(?=[a-z]:)/i, '').replace(/^file:\/\//, ''), line: Number(line), col: Number(col) || 0, in: fn, at });
  const each = (re, fn) => { for (const m of text.matchAll(re)) fn(m); };
  each(/^\s*at (?:async )?(?:(.+?) \()?((?:file:\/\/\/?)?(?:[a-z]:)?[^\s():]+(?: [^\s():]+)*):(\d+):(\d+)\)?\s*,?\s*(?:\{)?$/gim, (m) => add(m[2], m[3], m[4], m[1] || '', m.index)); // JavaScript
  each(/^\s*File "([^"]+)", line (\d+)(?:, in (.+))?$/gm, (m) => add(m[1], m[2], 0, m[3] || '', m.index)); // Python
  each(/^\s*at ([\w$.<>/]+)\(([\w$]+\.(?:java|kt|scala)):(\d+)\)/gm, (m) => add([...m[1].split('.').slice(0, -2), m[2]].join('/').replace(/^.*\/(?=\w+\/\/)/, ''), m[3], 0, m[1].split('.').slice(-2).join('.'), m.index)); // Java
  each(/^\s*at (.+?) in (.+?):line (\d+)\s*$/gm, (m) => add(m[2], m[3], 0, m[1].replace(/\(.*$/, ''), m.index)); // C#
  each(/^\s+(\/?(?:[a-z]:)?[^\s:]+\.go):(\d+)(?: \+0x[\da-f]+)?/gim, (m) => add(m[1], m[2], 0, '', m.index)); // Go
  each(/panicked at (?:'[^\n]*', )?([^\s:']+\.rs):(\d+):(\d+)/g, (m) => add(m[1], m[2], m[3], '', m.index)); // Rust
  each(/^\s*--> ([^\s:]+):(\d+):(\d+)/gm, (m) => add(m[1], m[2], m[3], '', m.index));
  each(/^((?:[a-z]:)?[^\s:()]+\.\w{1,5})\((\d+),(\d+)\): (?:fatal )?(?:error|warning)/gim, (m) => add(m[1], m[2], m[3], '', m.index)); // tsc, C#
  each(/^((?:\.{0,2}[\\/])?(?:[a-z]:)?[^\s:()]+\.\w{1,5}):(\d+)(?::(\d+))?(?=[:\s]|$)/gim, (m) => add(m[1], m[2], m[3], '', m.index)); // gcc, go, pytest, the first line of node
  each(/location: ['"]?((?:file:\/\/\/?)?(?:[a-z]:)?[^\s'":]+):(\d+):(\d+)/gi, (m) => add(m[1].replace(/\\\\/g, '\\'), m[2], m[3], '', m.index)); // node:test
  let file = null; // eslint: the file on a line of its own, its problems below
  for (const m of text.matchAll(/^((?:[a-z]:)?[\\/.\w][^\n:]*\.(?:[cm]?[jt]sx?|vue|svelte))\s*$|^\s{2,}(\d+):(\d+)\s+(error|warning)\s+\S/gim)) m[1] ? (file = m[1]) : file && m[4] === 'error' && add(file, m[2], m[3], '', m.index);
  const seen = new Set();
  return out.sort((a, b) => a.at - b.at).filter((p) => { const k = `${p.file}:${p.line}`; return p.line > 0 && !seen.has(k) && seen.add(k); });
}

/** The sentence that says what is wrong. */
function message(text) {
  const tries = [
    /^(?:Uncaught )?((?:[\w.$]+)?(?:Error|Exception|Failure|Interrupt)(?: \[[\w]+\])?(?::[^\n]*)?)$/m, /^\s*(?:Unhandled exception\. |Exception in thread "[^"]*" |Caused by: )((?:[\w.]+)(?::[^\n]*)?)/m, /^E\s{2,}(\S[^\n]*)/m, /^\s*error: '([^']+)'/m,
    /^(panic: [^\n]*)/m, /panicked at '([^']+)'/, /panicked at [^\n]*:\n([^\n]+)/, /^(error(?:\[E\d+\])?: [^\n]+)/m, /(?:error|fatal error)(?: [A-Z]+\d+)?: ([^\n]+)/, /error (TS\d+: [^\n]+)/, /^\s+\d+:\d+\s+error\s+([^\n]+)/m, /^\s*(?:● )?(\w*(?:Error|Exception)\b[^\n]{0,300})/m, /^[^\s:]+\.go:\d+:\d+: ([^\n]+)/m, /^\s+\w+_test\.go:\d+: ([^\n]+)/m, /^npm (?:ERR!|error) ([^\n]{8,})/m, /^(?:fatal|ERROR): ([^\n]+)/m,
  ];
  // In Python the sentence is at the end of the block, elsewhere before the places.
  const python = [...text.matchAll(/^Traceback[^]{0,8000}?^((?:[\w.]+)(?:Error|Exception|Interrupt|Exit|Warning)\b[^\n]*)/gm)].at(-1)?.[1];
  for (const re of tries) { const m = !python && re.exec(text); if (m) return m[1].trim().slice(0, 300); }
  return (python || '').slice(0, 300);
}

/** The names of the tests that failed. */
function failed(text) {
  const out = [], each = (re) => { for (const m of text.matchAll(re)) out.push(m[1].trim()); };
  each(/^\s*(?:✖|✕|×|✗) (.+?)(?: \(?[\d.]+ ?m?s\)?)?$/gm);
  each(/^\s*not ok \d+ - ([^\n#]+)/gm);
  each(/^\s*● ([^\n]+ › [^\n]+)$/gm);
  each(/^(?:FAILED|ERROR) (\S+(?:::\S+)*)/gm);
  each(/^\s*--- FAIL: (\S+)/gm);
  each(/^test (\S+) \.\.\. FAILED/gm);
  each(/^(?:FAIL|ERROR): (\w+ \([\w.]+\))/gm);
  each(/^\s*Failed ([\w.]+)(?: \[[^\]]+\])?$/gm);
  const files = /\.(?:[cm]?[jt]sx?)$/, all = [...new Set(out)].filter((n) => !/^failing tests:?$/i.test(n));
  return all.some((n) => !files.test(n)) ? all.filter((n) => !files.test(n)) : all; // the file of a failed test is no other failure
}

/** How a run ended, in numbers: { passed, failed }, where it says so. */
function counts(text) {
  const n = (re) => { const m = [...text.matchAll(re)].at(-1); return m ? Number(m[1]) : null; };
  if (/^(?:# |ℹ )tests \d+/m.test(text)) return { passed: n(/^(?:# |ℹ )pass (\d+)/gm), failed: n(/^(?:# |ℹ )fail (\d+)/gm) };
  if (/^Ran \d+ tests?/m.test(text)) { const all = n(/^Ran (\d+) tests?/gm), bad = (n(/failures=(\d+)/g) || 0) + (n(/errors=(\d+)/g) || 0); return { passed: all - bad, failed: bad }; }
  const passed = n(/(\d+) (?:passed|passing)\b/g), bad = n(/(\d+) (?:failed|failing)\b/g);
  return { passed, failed: bad ?? (passed !== null ? 0 : null) };
}

/**
 * @param o { files: of the project, dir }
 * @returns { message, own: { file, line, col } the line of theirs that it comes from, test: where a test noticed it, tests: [], known: { say }, stack }
 */
function explain(raw, { files = [], dir = '' } = {}) {
  const text = tidy(raw), low = new Map(files.map((f) => [f.toLowerCase(), f])), root = slashes(dir).replace(/\/$/, '').toLowerCase();
  const own = (p) => {
    let f = slashes(p.file);
    if (FOREIGN.test(p.file) && !(root && f.toLowerCase().startsWith(`${root}/`) && !/node_modules|site-packages/.test(f))) return null;
    try { f = decodeURIComponent(f); } catch {}
    if (root && f.toLowerCase().startsWith(`${root}/`)) f = f.slice(root.length + 1);
    f = path.posix.normalize(f).replace(/^\.\//, '').toLowerCase();
    if (FOREIGN.test(f)) return null;
    if (low.has(f)) return low.get(f);
    if (/^(?:[a-z]:|\/)/.test(f) && root) return null; // another project
    const ends = files.filter((x) => x.toLowerCase().endsWith(`/${f}`));
    return ends.length === 1 ? ends[0] : null;
  };
  const all = places(text), mine = all.map((p) => ({ ...p, file: own(p) })).filter((p) => p.file), python = /^\s*File "/m.test(text), order = python ? [...mine].reverse() : mine;
  const code = order.find((p) => !TESTS.test(p.file)), test = order.find((p) => TESTS.test(p.file)), has = (f) => files.some((x) => x === f || x.endsWith(`/${f}`));
  let known = null;
  for (const [re, say] of KNOWN) { const m = re.exec(text); if (m && (known = say(m, has))) break; }
  return { message: message(text), own: code || test || null, test: test || null, tests: failed(text), counts: counts(text), known, places: mine.slice(0, 6), text };
}

/** The part of a long output that matters: around the first failure and the end. */
function gist(text, most = 1800) {
  const t = tidy(text).replace(/^(?:.*[\\/]node_modules[\\/].*|\s+at .*\(?node:.*)\n/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length <= most) return t;
  const at = Math.max(0, t.search(/^.*(?:\bError\b|\bFAIL|✖|not ok|Traceback|panic|\berror\b|●)/m)), from = Math.max(0, Math.min(at, t.length - most));
  return `${from ? '…\n' : ''}${t.slice(from, from + most * 0.75)}\n…\n${t.slice(-most * 0.25)}`;
}

module.exports = { explain, places, message, failed, counts, gist, TESTS };
