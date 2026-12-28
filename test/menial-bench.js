'use strict';
// How much of the menial work Bob does by himself: everyday requests, in the words of corpus/menial.json, each said to a new
// Bob with all his parts on a pretend PC with a few files. Who takes it, whether a model is asked, and what he says to it.
// Nothing is sent: a request to the model is only counted.
//
//   node test/menial-bench.js [corpus] [--all] [--json file] [--in 2/3]     --all: every sentence, not only the sums
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('./own-home');

const HOME = process.env.BOB_TEST_HOME, DAY = 864e5;
const FILES = {
  'Desktop/Notes from Monday.txt': 1, 'Desktop/Old logo.png': 40, 'Desktop/Trip plan.docx': 3,
  'Documents/Resume 2026.docx': 20, 'Documents/Budget 2026.xlsx': 2, 'Documents/Tax return 2025.pdf': 200, 'Documents/Taxes/W2 form.pdf': 210, 'Documents/Lease.pdf': 300, 'Documents/Old/Essay draft.docx': 900,
  'Downloads/Invoice 114.pdf': 1, 'Downloads/Boarding pass.pdf': 0.1, 'Downloads/Setup Zoom.exe': 30, 'Downloads/photos from Ana.zip': 6, 'Downloads/clip.mp4': 7,
  'Pictures/Screenshots/Screenshot 1.png': 0.2, 'Pictures/Screenshots/Screenshot 2.png': 4, 'Pictures/Summer 2026/IMG 0001.jpg': 160, 'Pictures/Summer 2026/IMG 0002.jpg': 161, 'Pictures/Summer 2026/IMG 0003.jpg': 162, 'Pictures/beach.heic': 160,
};
/** A list as in corpus/menial.json, or a plain text with one on each line. */
function sentences(file) {
  const text = fs.readFileSync(file, 'utf8');
  return file.endsWith('.json') ? JSON.parse(text).said : text.split('\n').filter((l) => l && !l.startsWith('#'));
}
/** The home folder as it was, before each sentence. */
function furnish() {
  for (const d of ['Desktop', 'Documents', 'Downloads', 'Pictures']) fs.rmSync(path.join(HOME, d), { recursive: true, force: true }), fs.mkdirSync(path.join(HOME, d), { recursive: true });
  for (const [name, days] of Object.entries(FILES)) {
    const file = path.join(HOME, ...name.split('/')), at = new Date(Date.now() - days * DAY);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${name}\n`.repeat(20));
    fs.utimesSync(file, at, at);
  }
}
const at = (...names) => names.map((n) => path.join(HOME, ...n.split('/')));
/** What is selected in the Explorer, by what they call it. */
const selected = (text) => (/pdfs/i.test(text) ? at('Downloads/Invoice 114.pdf', 'Downloads/Boarding pass.pdf') : /zip file|unzip/i.test(text) ? at('Downloads/photos from Ana.zip') : /heic/i.test(text) ? at('Pictures/beach.heic') : /\b(?:this|that|it|one)\b/i.test(text) && !/\b(?:these|all)\b/i.test(text) ? at('Pictures/Summer 2026/IMG 0001.jpg') : at('Pictures/Summer 2026/IMG 0001.jpg', 'Pictures/Summer 2026/IMG 0002.jpg', 'Pictures/Summer 2026/IMG 0003.jpg'));
let said = '';
require('../src/main/toolkit/explorer').explorer = async () => [{ id: '5', name: 'Summer 2026', folder: at('Pictures/Summer 2026')[0], files: selected(said) }];

require('../src/main/toolkit/explorer').arrange = async () => true;

const { everyone } = require('./all-parts');
const { Apps } = require('../src/main/apps');
const { Files } = require('../src/main/files');
const { Index } = require('../src/main/library/index');
const { INSTALLED } = require('./corpus/world');

const OTHERS = [{ id: 3, title: 'Inbox (4) - Gmail - Google Chrome', exe: 'chrome', front: false }, { id: 9, title: 'Spotify Premium', exe: 'spotify', front: false }, { id: 10, title: '#general - Discord', exe: 'discord', front: false }];
const FRONT = {
  word: { id: 2, title: 'Letter - Word', exe: 'winword', front: true }, chrome: { id: 3, title: 'Inbox (4) - Gmail - Google Chrome', exe: 'chrome', front: true }, excel: { id: 4, title: 'Costs - Excel', exe: 'excel', front: true },
  files: { id: 5, title: 'Summer 2026 - File Explorer', exe: 'explorer', front: true }, notepad: { id: 6, title: 'notes.txt - Notepad', exe: 'notepad', front: true },
};
let papers = null;
/** The index of his documents, as the real one makes it, of the files above. */
function index() {
  if (papers) return papers;
  papers = new Index(':memory:');
  for (const name of Object.keys(FILES).filter((n) => !/\.(?:exe|zip|mp4|png|jpg|heic)$/.test(n))) {
    const file = at(name)[0], { size, mtimeMs: mtime } = fs.statSync(file);
    papers.put({ file, root: at(name.split('/')[0])[0], mtime, size }, { title: '', passages: [{ head: '', text: name, where: '' }] });
  }
  return papers;
}
const TABS = ['Inbox (4) - Gmail', 'Trains to Rome', 'News'];
const MODEL = /^(?:agent|question|web|alongside|art|in line)$/;

/** @returns { who, said, calls, ms, asks, log }: calls is 0 where no model is needed */
async function one(t, line) {
  let text = line, scene = 'word', before = '';
  for (let m; (m = /^\[([^\]]+)\] /.exec(text)); text = text.slice(m[0].length)) m[1].startsWith('after: ') ? (before = m[1].slice(7)) : (scene = m[1]);
  furnish();
  const logs = [];
  const folders = { home: HOME, ...Object.fromEntries(['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => [n.toLowerCase(), path.join(HOME, n)])) };
  const b = await everyone(t, { folders, files: Object.assign(new Files(() => at('Desktop', 'Documents', 'Downloads', 'Pictures')), { open: async (file) => void logs.push(`open ${path.basename(file)}`) }) });
  const apps = Object.assign(new Apps(), { list: INSTALLED.map((name) => ({ name, cmd: ['x'] })) });
  Object.assign(b.apps, { list: apps.list, find: (n, least) => apps.find(n, least) });
  b.agent.goToTab = async (name, { closing } = {}) => (TABS.some((x) => x.toLowerCase().includes(String(name).toLowerCase())) ? void b.log.push(`tab ${closing ? 'close ' : ''}${name}`) : Promise.reject(new Error(`no tab is called ${name}`)));
  Object.assign(b.uia, { focusedIsEditable: async () => true });
  b.agent.openBox = async ([, key]) => void b.log.push(`key ctrl+${key}`);
  // Only where they are counted: the menu of a tab takes the whole of a browser, which the tests of the desk have.
  if (scene === 'chrome' && /\btabs\b/.test(text)) b.uia.strip = TABS.map((name, i) => ({ name, x: 100 + i * 200, y: 10, selected: i === 0 }));
  // A pretend Excel with a small list and a second sheet.
  if (scene === 'excel' || scene === 'word') {
    const { PretendCom, excel, word } = require('./pretend-office'), { perform } = require('../src/main/office/jobs'), x = excel(), w = word();
    const book = x.open([['Item', 'Price', 'Date', 'Twice'], ['Tea', 4, '2026-03-02', '=B2*2'], ['Soap', 2.5, '2026-01-09', ''], ['Tea', 4, '2026-03-02', '']]), front = book.front;
    book.Worksheets.Add(null, front);
    Object.assign(book, { front, sel: 'D2' });
    w.open('Dear Dana, thank you for the letter.', 'Letter.docx', 'C:\\Docs');
    const com = new PretendCom({ excel: x, word: w });
    Object.assign(b.ctx.parts.office.inside.office, { on: true, helper: { missing: new Set(), ask: async (j) => structuredClone(perform(com, structuredClone(j))) } });
  }
  b.input.idle = 0;
  b.input.windows = [FRONT[scene], ...OTHERS.filter((w) => w.id !== FRONT[scene].id), ...(scene === 'word' ? [] : [{ ...FRONT.word, front: false }])].map((w) => ({ ...w }));
  // Windows that really move, a screen and a battery, as every laptop has them, and the files that Bob searches by name.
  const places = new Map(), usual = { state: 'normal', x: 200, y: 120, w: 900, h: 640 }, screen = { level: 60 };
  Object.assign(b.input, {
    placement: (id) => places.get(id) || { ...usual }, putWindow: async (id, to) => (places.set(id, { state: 'normal', ...to }), true), frame: () => null,
    raise: (id) => b.input.windows.forEach((w) => (w.front = w.id === id)), showForeground: (how) => void b.log.push(`window ${how}`),
  });
  b.talk.system = {
    ...b.talk.system, setVolume: () => true, setMuted: () => true, getVolume: () => ({ level: 40, muted: false }), lock: () => (b.log.push('lock'), true),
    battery: () => ({ level: 72, charging: false, minutes: 190 }), setBrightness: async ({ level, by }) => (b.log.push('brightness'), (screen.level = Math.max(5, Math.min(100, level ?? screen.level + by)))),
  };
  Object.assign(b.ctx.pc, { getVolume: b.talk.system.getVolume, setVolume: () => true, setMuted: () => true });
  b.uia.sound = async (mic) => (mic ? null : b.talk.system.getVolume());
  b.ctx.isWin = true; // the keys of Windows work here
  const press = b.input.combo, state = { caps: true };
  b.ctx.hardware.capsLock = async () => state.caps;
  // The clipboard holds something, and the browser copies the address that is marked.
  const board = { text: 'the wifi code is on the fridge' };
  Object.assign(b.ctx.clipboard, { read: async () => [{ types: board.text ? ['text/plain'] : [] }], readText: async () => board.text, writeText: async (s) => void (board.text = s), clear: async () => void (board.text = '') });
  if (b.agent.clip) Object.assign(b.agent.clip, { take: async (copy) => (await copy(), 'https://news.example.com/today'), leave: async (s) => void (board.text = s) });
  b.input.combo = async (keys, ...rest) => (keys.includes('capslock') && (state.caps = !state.caps), press?.call(b.input, keys, ...rest));
  // The settings of Windows: the page comes to the front, with its switches off.
  const open = b.agent.open, flips = new Map();
  b.agent.open = async (name, app) => {
    const r = await open.call(b.agent, name, app);
    if (/^(?:ms-settings|windowsdefender):/.test(app?.cmd?.[1] || '')) b.input.windows = [{ id: 40, title: 'Settings', exe: /^windows/.test(app.cmd[1]) ? 'applicationframehost' : 'systemsettings', front: true }, ...b.input.windows.map((w) => ({ ...w, front: false }))];
    return r;
  };
  Object.assign(b.uia, {
    find: async (id, [name]) => (id === 40 ? { name, on: flips.get(name) || false, x: 1, y: 1 } : null), sees: async (id, [name]) => /up to date|Cancel|Disconnect/.test(name),
    pressIn: async (id, it) => (flips.set(it.name, !it.on), b.log.push(`switch ${it.name}`), { quiet: true, sure: true }),
  });
  Object.assign(b.ctx.parts.library.library, { search: async (q, o) => index().search(q, o), fresh: async () => {}, includes: () => true, path: async (id) => index().path(id) });
  b.talk.setMaxListeners(0);
  said = text;
  if (before) await b.route(before, { direct: 'spoken', wait: 440 });
  const from = b.captions.length, sofar = b.asides.length, logged = b.log.length, began = performance.now();
  const got = await b.route(text, { direct: 'spoken', wait: 5 });
  const ms = performance.now() - began;
  await new Promise((r) => setTimeout(r, 30));
  const calls = Math.max(got.all.filter((x) => MODEL.test(x)).length, b.asides.length - sofar + b.requests.length);
  const out = { line, who: got.who, all: got.all, tried: got.tried, said: String(b.captions.slice(from).filter(Boolean).at(-1) || got.said || ''), asks: got.asks, calls, ms: Math.round(ms), log: [...b.log.slice(logged), ...logs] };
  b.talk.stopEverything();
  b.talk.end();
  b.quit();
  return out;
}

module.exports = { one, FILES, furnish };

if (require.main === module) {
  const { test } = require('node:test');
  const args = process.argv.slice(2), flag = (n) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : '');
  const json = flag('--json'), [part, of] = (flag('--in') || '1/1').split('/').map(Number), all = args.includes('--all');
  const lines = sentences(args.find((a) => !a.startsWith('--'))).filter((_, i) => i % of === part - 1);
  test('bench', { timeout: 3e6 }, async (t) => {
    const out = [];
    for (const l of lines) {
      const after = [], got = await one({ after: (f) => after.push(f) }, l).catch((e) => ({ line: l, who: `broken: ${e.stack}`, calls: 0, all: [], tried: [] }));
      for (const f of after) await f();
      out.push(got);
      if (all) console.error([got.calls || '-', got.ms, got.who, l, got.said, got.asks || '', got.tried.join()].join(' | '));
    }
    if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1));
    const free = out.filter((o) => !o.calls).length;
    console.error(`${free} of ${out.length} need no model (${Math.round((free / out.length) * 100)}%)`);
    setTimeout(() => process.exit(0), 50);
  });
}
