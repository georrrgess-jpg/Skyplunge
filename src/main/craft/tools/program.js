'use strict';
// Small whole programs: a website, a game for the browser, a script, a tool with tests. The model writes the files, and Bob
// does what a careful engineer does before handing over: reads them for mistakes, opens the page out of sight on a desktop and
// on a phone, presses its buttons and keys, and runs its tests where that can harm nothing, see ../program.
const { late } = require('../../late');
const fs = require('fs');
const path = require('path');
const { hide } = require('../../code/hidden');
const { split, about, write, reread, unmask, isTest, typeOf, TRY } = require('../program/files');
const { wants, follows } = require('../program/wishes');
const { brief, more } = require('../program/brief');
const kit = late(() => require('../program/kit'));
const stages = late(() => require('../picture/stage'));
const page = late(() => require('../program/page'));
const inPage = require('../program/node-in-page');
const python = require('../program/python');
const precise = late(() => require('../../code/precise'));
const { Finder } = require('../find');

const mend = (text) => Object.assign(new Error(text), { mend: true });
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const EMPTY = [
  [/\blorem ipsum\b/i, 'has “lorem ipsum” in it; write what really belongs there'],
  [/(?:\/\/|#|<!--|\/\*)\s*(?:TODO|FIXME)\b|\b(?:your|add|insert|rest of(?: the)?) code (?:goes )?here\b|(?:\/\/|#|<!--)\s*\.\.\.\s*(?:rest|existing|remaining|same|more)\b/i, 'has a part that is only announced; write it out'],
  [/\bcoming soon\b|\bplaceholder (?:text|image|content)\b/i, 'has a placeholder in it; make it whole or leave it out'],
];
const OUTSIDE = /<(?:script|img|iframe|video|audio|source|link)\b[^>]*?\b(?:src|href)\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)|@import\s+(?:url\()?["']?((?:https?:)?\/\/[^"')\s]+)|url\(\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi;
const CALLS = /\b(?:fetch|WebSocket|EventSource|sendBeacon|importScripts|\.open)\(\s*(?:['"`]\w+['"`]\s*,\s*)?['"`]((?:https?|wss?):\/\/[^'"`\s]+)/g;
// What a script does besides reckoning, for whoever is going to start it
const DEEDS = [
  ['deletes files for good', /\bos\.(?:remove|unlink|rmdir|removedirs)\b|\.unlink\(|\brmtree\b|\b(?:unlink|rm|rmdir)(?:Sync)?\(|\bRemove-Item\b/],
  ['goes to the internet', /\burllib\.request\b|\bhttp\.client\b|\bimport (?:requests|socket|smtplib|ftplib)\b|\brequire\(['"](?:node:)?(?:https?|net|http2)['"]\)|\bfetch\(|\bInvoke-(?:WebRequest|RestMethod)\b/],
  ['starts other programs', /\bsubprocess\b|\bos\.(?:system|startfile|popen)\b|child_process|\bStart-Process\b/],
];
// Windows PowerShell fetches and loads these while it only reads a script.
const LOADS = /(?:^|[;{}]|#>)\s*using(?:\s|`\r?\n|<#[^]{0,200}?#>){1,20}(?:module|assembly)\b|\bImport-DscResource\b|(?:^|[;{}]|#>)[ \t]*configuration[ \t]+[\w'"$]/im;
const hostsOf = (options) => String(options.net || '').split(/[\s;|]+/).map((h) => h.replace(/^https?:\/\/|\/.*$/g, '').toLowerCase()).filter((h) => /^[\w-]+(?:\.[\w-]+)+$/.test(h));

const LETTER = { sol: '/', bsol: '\\', colon: ':', tab: '\t', newline: '\n' };
/** A page as the browser reads its addresses: letters that are written as numbers, and breaks in the middle. */
const spelled = (text) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(sol|bsol|colon|tab|newline));?/gi, (m, d, x, n) => { const c = n ? 0 : parseInt(d || x, d ? 10 : 16); return n ? LETTER[n.toLowerCase()] : c < 0x110000 ? String.fromCodePoint(c) : m; }).replace(/[\t\r\n]/g, '');
/** Whether a page names a file on another computer: Windows would sign in there as soon as the page is opened. */
function elsewhere(text) {
  const s = spelled(text);
  return /\bfile:[\\/]{2,}[^\s\\/"'`]{0,80}/i.exec(s)?.[0] || /(?:\b(?:src|href|data|poster|action|srcset|background)\s*=\s*["']?|url\(\s*["']?|@import\s*["'])\s*([\\/]*\\[\\/]+[\w.-]{1,80})/i.exec(s)?.[1] || /["'`]((?:\\\\){2}[\w.-]{1,80})/.exec(s)?.[1] || '';
}

/** What can be told without running anything. */
function check(source, { options = {}, inputs = [] } = {}) {
  const { files: written, wrong } = split(source), { files, wrong: unkind } = kit.dress(written), { kind, main, said } = about(written, options), names = [...files.keys()].filter((n) => !n.startsWith(TRY) && (written.has(n) || !/^kit\.(?:css|js)$/.test(n))), out = [...wrong, ...unkind];
  if (!files.size) return out.length ? out : ['There is no file in it.'];
  if (said && said !== main) out.push(`main=${said}, but there is no such file.`);
  else if (!main) out.push(kind === 'web' ? 'There is no .html file to open.' : 'There is no file to start.');
  const hosts = hostsOf(options), all = new Map([...files].filter(([n]) => names.includes(n))), beside = new Map([...inputs.map((i) => [i.name, null]), ...files]);
  for (const [name, text] of all) {
    for (const problem of precise.check(name, text, { files: beside })) out.push(`${name} ${problem}`);
    for (const [re, what] of EMPTY) { const m = re.exec(text); if (m) out.push(`${name} line ${text.slice(0, m.index).split('\n').length}: ${what}.`); }
    const type = typeOf(name);
    if (type === 'ps1' && LOADS.test(text)) out.push(`${name}: no “using module”, “using assembly” or “configuration”; Windows loads those before anybody has said yes. Use Import-Module or Add-Type where they are needed.`);
    if (kind === 'web' && type === 'html') {
      const mod = /<script\b[^>]*type\s*=\s*["']?module["']?[^>]*\bsrc\s*=|<script\b[^>]*\bsrc\s*=[^>]*type\s*=\s*["']?module/i.exec(text);
      if (mod) out.push(`${name} line ${text.slice(0, mod.index).split('\n').length}: a browser refuses type="module" files on a page that is opened from a folder. Use classic scripts with defer.`);
    }
    if (kind === 'web' && /^(?:html|css|js|svg)$/.test(type)) {
      const far = [...new Set([...text.matchAll(OUTSIDE), ...spelled(text).matchAll(OUTSIDE), ...text.matchAll(CALLS)].map((m) => m[1] || m[2] || m[3]))].filter((u) => !hosts.some((h) => u.includes(`//${h}`)));
      const there = elsewhere(text);
      if (there) out.push(`${name}: no file by an address of its own (${there}). Name the files of the page as they lie beside it.`);
      if (far.length) out.push(`${name}: nothing may be loaded from the internet (${far.slice(0, 3).join(', ')}). Put it into the files, or draw it. Only when the wish cannot be met otherwise: option net=HOST.`);
    }
    if (kind === 'web' && /^js$/.test(type) && !isTest(name) && /^\s*(?:import\s+[\w{*"']|export\s+(?:default|const|function|class|let|\{))/m.test(text)) out.push(`${name}: import and export don’t work on a page that is opened from a folder. Use classic scripts that share one object.`);
  }
  if (kind !== 'web' && !names.some((n) => /^readme\.md$/i.test(n))) out.push('A README.md is missing: what it does, how to start it.');
  if (kind === 'tool' && !names.some(isTest)) out.push('A tool comes with tests: test/NAME.test.js with node:test, or test_NAME.py with unittest.');
  if (kind === 'script' && /\b(?:renam|mov|delet|remov|sort|chang|copi|clean|writ)/i.test(options.does || '') && !/apply|dry|WhatIf|ShouldProcess/i.test([...files.values()].join('\n'))) out.push('It changes files, so it has to show first what it would do, and only do it with --apply.');
  return [...new Set(out)];
}

// Where Python is found once, the model knows it as well.
const finder = new Finder();
let snake; // undefined: not looked yet
const pythonHere = async () => (snake = python.real(await finder.where(python.find).catch(() => null)));

const warm = () => { if (snake === undefined) pythonHere().catch(() => {}); };
/** What this PC lacks is said with the wish and not in the brief, which has to be the same everywhere to come from the cache. */
async function prepare({ request = '', project = null } = {}) {
  if (!more.some((m) => /^## kind=(?:script|tool)/.test(m.text) && m.when.test(`${request}\n${project?.brief || ''}`))) return {};
  if (snake === undefined) await pythonHere();
  return snake === '' ? { given: 'There is no Python on this PC and there may be no Node: for kind=script a PowerShell 5.1 script (.ps1, main) runs on every Windows; take Python only when they ask for it.' } : {};
}

const asked = new WeakMap(); // the question of one job -> what they said, so that a better version does not ask again
/** Whether it may be tried on made-up files. The question says what it does. */
async function allowed(ask, title, options, wants_ = []) {
  if (!ask) return false;
  if (asked.has(ask)) return asked.get(ask);
  const does = String(options.does || '').replace(/[.\s]+$/, '').slice(0, 90);
  const yes = !!(await ask(`May I try “${title}” on made-up files in a folder of my own?${does ? ` It ${/^[a-z]+(?:s|es)\b/.test(does) ? does : `does this: ${does}`}.` : wants_.length ? ` Its tests use ${wants_.slice(0, 3).join(', ')}.` : ''} I keep it away from your files and the internet there.`));
  asked.set(ask, yes);
  return yes;
}

/** The files below try/ after a run, and what became of them. */
function tree(dir) {
  const out = new Map(), walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name), n = path.relative(dir, f).split(path.sep).join('/'); if (n === '.tmp' || n === '.bob-guard.js') continue; if (e.isDirectory()) walk(f); else if (e.isFile()) out.set(n, fs.statSync(f).size < 65536 ? fs.readFileSync(f, 'utf8') : `${fs.statSync(f).size} bytes`); } };
  walk(dir);
  return out;
}
function became(before, after) {
  const lines = [], gone = [...before].filter(([n]) => !after.has(n)), come = [...after].filter(([n]) => !before.has(n));
  for (const [n, t] of gone) { const to = come.findIndex(([, x]) => x === t); lines.push(to < 0 ? `- gone: ${n}` : `- ${n} is now ${come.splice(to, 1)[0][0]}`); }
  for (const [n, t] of come) lines.push(`- new: ${n}${t.length < 300 ? `\n${t.replace(/^/gm, '    ')}` : ''}`);
  for (const [n, t] of after) if (before.has(n) && before.get(n) !== t) lines.push(`- changed: ${n}`);
  return lines.slice(0, 40).join('\n') || '- no file was changed';
}

// Node knows how to keep a script to one folder, and Bob has a Node inside; the internet is shut by this.
const SHUT = `'use strict';
const no = (what) => { process.stderr.write('\\nStopped by Bob: the program tried ' + what + '\\n'); process.exit(97); };
const net = function () { no('to go to the internet'); }, dns = function () { no('to look up an address'); };
require('net').Socket.prototype.connect = net;
require('net').Server.prototype.listen = net;
const udp = require('dgram');
for (const k of ['bind', 'send', 'connect']) udp.Socket.prototype[k] = net;
udp.createSocket = udp.Socket = net;
// Every way to ask for a name, as a name can carry words out by itself.
for (const d of [require('dns'), require('dns').promises]) {
  for (const [k, v] of Object.entries(Object.getOwnPropertyDescriptors(d.Resolver.prototype))) if (k !== 'constructor' && typeof v.value === 'function') d.Resolver.prototype[k] = dns;
  const base = Object.getPrototypeOf(d.Resolver.prototype);
  if (base !== Object.prototype) for (const k of Object.getOwnPropertyNames(base)) if (k !== 'constructor') base[k] = dns;
  for (const k of Object.keys(d)) if (typeof d[k] === 'function') d[k] = dns;
}
globalThis.fetch = net;
process.kill = process._kill = () => no('to end another program');
// The permissions of Node do not hold for a database in a file.
const load = process.getBuiltinModule, shut = (id) => /^(?:node:)?sqlite$/.test(String(id));
process.getBuiltinModule = (id) => (shut(id) ? no('to open a database') : load(id));
const M = require('module'), old = M._load;
M._load = function (id, ...more) { return shut(id) ? no('to open a database') : old.call(this, id, ...more); };
M.registerHooks?.({ resolve: (id, about, next) => (shut(id) ? no('to open a database') : next(id, about)) });
M.syncBuiltinESMExports();
`;
function node(dir, args, run) {
  const guard = path.join(dir, '.bob-guard.js');
  fs.writeFileSync(guard, SHUT);
  const real = fs.realpathSync(dir);
  return run(process.execPath, ['--permission', `--allow-fs-read=${real}`, `--allow-fs-write=${real}`, '--no-warnings', '--require', path.join(real, '.bob-guard.js'), ...args], { cwd: real, ms: 30000, input: '', env: { ELECTRON_RUN_AS_NODE: '1', ...own(real) } });
}
const own = (dir) => { const tmp = path.join(dir, '.tmp'); fs.mkdirSync(tmp, { recursive: true }); return { TEMP: tmp, TMP: tmp, TMPDIR: tmp, HOME: dir, USERPROFILE: dir }; };
/** 'try/my photos --apply' as a list, with quotes. */
const words = (s) => [...String(s || '').matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

/** Runs the tests that come with it. @returns { ok, failed, skipped, text, not: why they could not be run } or null */
async function tests({ files, names, dir, main, run, signal, may, electron }) {
  const js = names.filter((n) => isTest(n) && /\.c?js$/.test(n)), py = names.filter((n) => isTest(n) && n.endsWith('.py'));
  if (!js.length && !py.length) return null;
  if (py.length) {
    if (!snake) return { ok: 0, failed: 0, skipped: 0, text: '', not: 'there is no Python on this PC' };
    const { wants: more } = await python.read(snake, files, run);
    if (more.length && !(await may(more))) return { ok: 0, failed: 0, skipped: 0, text: '', not: `they use ${more.slice(0, 3).join(', ')}` };
    return python.tests(snake, dir, (f, a, o) => run(f, a, { ...o, env: { ...o.env, ...own(dir) } }), { may: more.length > 0 });
  }
  const code = Object.fromEntries([...files].filter(([n]) => /\.(?:c?js|json|txt|csv|md)$/.test(n))), lacks = inPage.lacks(inPage.reached(Object.entries(code), js));
  if (!lacks.length && electron) {
    const r = await page.within(inPage.tests, { files: code, run: js, main }, { dir, signal, electron });
    return { ...r, text: r.lines.join('\n') };
  }
  if (!(await may(lacks))) return { ok: 0, failed: 0, skipped: 0, text: '', not: lacks.length ? `they use ${lacks.slice(0, 3).join(', ')}` : 'there was no page to run them in' };
  const sum = { ok: 0, failed: 0, skipped: 0, text: '' };
  for (const name of js) {
    const { out, err, code: ended } = await node(dir, ['--test-reporter=tap', name], run), n = (k) => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(out)?.[1] || 0);
    sum.ok += n('pass'); sum.failed += n('fail') || (ended && !n('pass') ? 1 : 0); sum.skipped += n('skipped');
    if (n('fail') || ended) sum.text += `${[...out.matchAll(/^\s*not ok \d+ - (.+)[^]*?error: (?:\|-\n)?\s*(.+)/gm)].map((m) => `not ok ${m[1]}: ${m[2]}`).join('\n')}\n${err}`;
  }
  return sum;
}

/** Cuts the paper round each painted drawing away, which only a window can measure. Where that fails it stays as wide as it was. */
async function trim(files, crop, signal) {
  if (!crop.length) return;
  let stage;
  try {
    stage = await stages.open({ signal });
    await stage.show(crop.map((n) => files.get(n).replace('<svg ', '<svg data-crop ')).join(''), { w: 800, h: 800 });
    const boxes = await stage.ask(`(${require('../motion/play').cropped})()`);
    crop.forEach((n, i) => { if (boxes[i]) files.set(n, files.get(n).replace(/viewBox="[^"]*"/, `viewBox="${boxes[i]}"`)); });
  } catch (e) { if (signal?.aborted) throw e; console.error('Drawings of a page:', e.message); } finally { await stage?.close?.(); }
}

async function make({ source, title, options, dir, signal, step = () => {}, run, ask, inputs = [], project = null }) {
  const { files: written, lost } = unmask(split(source).files, project), { files, crop } = kit.dress(written), { kind, main, names } = about(files, options), at = path.join(dir, 'files'), lab = path.join(dir, 'lab'), electron = tool.electron(); // it is run in the lab, so that what is handed over is what was read and nothing that it made of itself
  const report = { kind, main, source: null, page: null, tests: null, trial: null, hosts: hostsOf(options) }, notes = [], tells = [], said = [];
  let pictures = [];
  if (tool.electron()) await trim(files, crop, signal);
  if (lost.length) tells.push(`Your key isn’t in ${lost.join(' and ')} any more. Put it in again where it says “left out”.`);
  write(files, at);
  write(files, lab);
  // The logo that another job has made belongs to the page that shows it.
  const guests = inputs.filter((i) => !files.has(i.name) && source.includes(i.name));
  for (const i of guests) for (const to of [at, lab]) fs.copyFileSync(i.path, path.join(to, i.name));
  if (names.some((n) => n.endsWith('.py'))) {
    await pythonHere();
    if (snake) {
      const { wrong } = await python.read(snake, files, run);
      if (wrong.length) throw mend(`Python cannot read it:\n- ${wrong.join('\n- ')}`);
    } else tells.push('There’s no Python on this PC, so I couldn’t try it. It’s free at python.org.');
  }
  const ps = names.filter((n) => n.endsWith('.ps1'));
  if (ps.length && process.platform === 'win32') for (const n of ps) {
    // Only reads it. The name of the file goes in through the surroundings, so that nothing in it is taken for a command.
    const { out } = await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', '$e=$null;[void][System.Management.Automation.Language.Parser]::ParseFile($env:PS_READ,[ref]$null,[ref]$e);$e|%{"line "+$_.Extent.StartLineNumber+": "+$_.Message}'], { env: { PS_READ: path.join(at, ...n.split('/')) }, ms: 30000 });
    if (out.trim()) throw mend(`PowerShell cannot read ${n}:\n${out.trim().slice(0, 1500)}`);
  }
  const may = (more) => allowed(ask, title, options, more);

  if (kind === 'web' && electron) {
    const readme = names.find((n) => /^readme\.md$/i.test(n)), all = names.map((n) => files.get(n)).join('\n');
    const looked = await page.look({ dir: at, main, pages: names.filter((n) => n.endsWith('.html')), text: readme ? files.get(readme) : '', dark: /prefers-color-scheme/.test(all), out: path.join(dir, 'pictures'), hosts: report.hosts, signal, step, electron });
    report.page = looked.report;
    pictures = looked.pictures;
    if (report.hosts.length) tells.push(`It gets its data from ${report.hosts.join(' and ')}. I tried it without the internet, so look at that part yourself.`);
  } else if (kind === 'web') notes.push('It was not opened.');

  if (names.some(isTest)) {
    step('Running its tests');
    report.tests = await tests({ files, names, dir: lab, main, run, signal, may, electron });
    const t = report.tests;
    if (t.not) tells.push(`I haven’t run its tests: ${t.not}.`);
    said.push(t.not ? `Its tests were not run: ${t.not}.` : `Its tests: ${t.ok} passed, ${t.failed} failed.${t.failed ? `\n${t.text}` : ''}`);
  }
  if (kind === 'script' && (options.try || [...files.keys()].some((n) => n.startsWith(TRY)))) {
    const runs = main.endsWith('.py') ? !!snake : /\.c?js$/.test(main);
    if (runs && (await may([]))) {
      step('Trying it on made-up files');
      const before = tree(lab), args = words(options.try);
      const r = main.endsWith('.py') ? await python.start(snake, lab, main, args, (f, a, o) => run(f, a, { ...o, env: own(lab) })) : await node(lab, [main, ...args], run);
      report.trial = { code: r.code, stopped: /^Stopped by Bob: (.+)$/m.exec(r.err)?.[1] || '' };
      said.push(`Started as: ${main} ${args.join(' ')}\nIt ended with ${r.code}.\n${r.out.trim().slice(0, 1800)}${r.err.trim() ? `\nErrors:\n${r.err.trim().slice(-1200)}` : ''}\nWhat became of the files:\n${became(before, tree(lab))}`);
    } else if (runs) tells.push('I haven’t run it. Try it on a copy of your files first.');
    else if (!main.endsWith('.py')) tells.push('I’ve read it for mistakes but not run it. Try it on a copy of your files first.');
  } else if (kind === 'script' && (snake || !main.endsWith('.py'))) tells.push('I’ve checked it for mistakes but not run it.');

  if (kind !== 'web') {
    const code = names.filter((n) => /^(?:py|c?js|mjs|ps1)$/.test(typeOf(n)) && !isTest(n)).map((n) => files.get(n)).join('\n');
    report.deeds = DEEDS.filter(([, re]) => re.test(code)).map(([what]) => what);
    if (report.deeds.length) tells.push(`Good to know before you start it: it ${report.deeds.join(', and ')}.`);
  }

  const lines = names.filter((n) => written.has(n)).reduce((n, f) => n + files.get(f).split('\n').length - 1, 0), order = [main, ...names.filter((n) => n !== main)];
  return {
    files: [...order.map((n) => ({ path: path.join(at, ...n.split('/')), folder: path.posix.dirname(n) === '.' ? '' : path.posix.dirname(n), what: n === main ? { web: 'open this one', script: 'the script', tool: 'the program' }[kind] : '' })), ...guests.map((i) => ({ path: path.join(at, i.name), folder: '', what: i.what || '' }))],
    pictures, report, notes, tells, words: hide(said.join('\n\n')),
    facts: { files: names.length, lines, ...(report.tests && !report.tests.not ? { tests: `${report.tests.ok} of ${report.tests.ok + report.tests.failed} passed` } : {}), ...(report.page ? { pressed: count(report.page.press.pressed, 'button') } : {}) },
  };
}

const tool = (module.exports = {
  key: 'program', name: 'Small programs',
  makes: 'websites, web apps, browser games, scripts and small tools with tests',
  asks: '', words: true, critic: 'program', whole: true,
  electron: () => (process.versions.electron && process.type === 'browser' ? require('electron') : null),
  wants: (text) => wants(text) && (warm(), true),
  follows, reread, brief, more, check, make, prepare,
  open: (p) => { const web = p.files.find((f) => /\.html$/i.test(f.path)); return web ? web.path : p.folder; },
});
