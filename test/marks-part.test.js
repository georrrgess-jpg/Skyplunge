'use strict';
// "Mark the sentences that matter" from the sentence to the marks: over a window, where the words are found with the text
// recognition, in a linked tab, and in a file; with what is said to them afterwards and what is kept.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { make } = require('../src/main/rules/pages');
const { columns, locate, paragraphs } = require('../src/main/marker/find');
const { sentences } = require('../src/main/marker/sentences');

const TEXT = [
  'Lease of a workshop',
  'The landlord lets the workshop at 4 Mill Lane to the tenant from 1 May. The rent is 640 crowns a month and is due on the third working day. The parties have looked at the rooms together, and both think that they are in good order.',
  'The lease runs for two years. It renews by itself for another year unless one party gives notice three months before the end. The walls are white, and the floor is made of oak, which was laid in the spring of last year by a local firm.',
  'The tenant pays for repairs up to 300 crowns each. The landlord is not liable for tools that are stolen from the yard. In the yard there is room for two cars, and there is a tap that everybody in the house may use for watering the plants.',
  'Keys are handed over on the first day. There are three of them, and each has a number. The house was built long ago, and a small brook runs behind it, where the children of the neighbors like to play on warm days in the summer.',
];
/** The text as recognition would read it: rows of words, 60 letters wide. */
function rows(texts = TEXT, { x = 20, wide = 60, letter = 7, high = 14 } = {}) {
  const out = [];
  let y = 0;
  for (const t of texts) {
    let row = [], at = 0;
    for (const w of t.split(' ')) {
      if (at + w.length > wide) out.push(row), row = [], at = 0, y += 20;
      row.push({ text: w, x: x + at * letter, y, w: w.length * letter - 1, h: high });
      at += w.length + 1;
    }
    out.push(row);
    y += 36;
  }
  return out;
}
const pan = (all, top, height) => all.map((r) => r.map((b) => ({ ...b, y: b.y - top })).filter((b) => b.y >= 0 && b.y + b.h <= height)).filter((r) => r.length);

test('Sentences are found again among the words on the screen, also with a slip of the recognition, and in part', () => {
  const frame = { w: 500, h: 700 }, all = rows(), { list } = sentences(TEXT);
  all[4][0].text = 'renevvs'; // misread
  const got = locate(list, columns(all, frame));
  assert.equal(got.size, list.length);
  const notice = list.find((s) => /three months/.test(s.text)), boxes = got.get(notice.n), words = all.flat().filter((b) => boxes.some((r) => b.x >= r.x - 1 && b.x + b.w <= r.x + r.w + 1 && b.y >= r.y - 1 && b.y + b.h <= r.y + r.h + 1));
  assert.equal(words[0].text, 'It');
  assert.equal(words.at(-1).text, 'end.');
  // Scrolled: a sentence whose first line is gone is marked as far as it can be seen.
  const lower = locate(list, columns(pan(all, 60, 200), frame));
  assert.ok(lower.size > 1 && lower.size < list.length);
  assert.ok(!lower.has(2));
});

test('Two columns are read one after the other, and menus are no text', () => {
  const frame = { w: 1100, h: 700 }, left = rows(TEXT.slice(1, 3), { x: 20 }), right = rows(TEXT.slice(3), { x: 560 });
  const lines = [[{ text: 'File', x: 20, y: 690, w: 30, h: 9 }], ...left.map((r, i) => [...r, ...(right[i] || [])]), ...right.slice(left.length)];
  const cols = columns(lines, frame), blocks = paragraphs(cols);
  assert.deepEqual(blocks.filter((b) => b.kind === 'p').map((b) => b.text), TEXT.slice(1));
  assert.equal(locate(sentences(TEXT.slice(1)).list, cols).size, sentences(TEXT.slice(1)).list.length);
});

function setup(t, { key = '', answer, exe = 'WINWORD', link = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = { front: 41, title: exe === 'chrome' ? 'Lease - Google Chrome' : 'Lease.docx - Word', top: 0, stamp: 1, shown: [], cleared: 0, calls: [], copied: null, said: [], keys: new Map(), skills: [], scrolled: 0, area: { x: 0, y: 0, w: 500, h: 220 }, text: TEXT.join('\n'), key, spoken: [], opened: [] };
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true });
  let actions, visit;
  const raw = { foreground: () => s.front, pidOf: () => 9, frontWindow: () => ({ id: s.front, exe, title: s.title }), inputStamp: () => s.stamp, cursor: () => ({ x: 5, y: 5 }) };
  const talk = Object.assign(new EventEmitter(), { active: true, account: 1, request: 0, use: (k) => s.skills.push(k), addCost() {} });
  const ctx = {
    isWin: true, app: { getPath: () => dir }, talk, speaker: { say: (x) => s.spoken.push(x) }, onQuit: (fn) => t.after(fn),
    home: { window: () => win, page: (n, h) => { if (n === 'marks') actions = h; else s.file_ = h; }, open: (p) => s.opened.push(p), tell() {} },
    settings: { get: () => null, key: () => s.key }, clip: { leave: async (text, html) => { s.copied = { text, html }; } },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (x) => Buffer.from(x), decryptString: (b) => b.toString() }, dialog: { showOpenDialog: async () => ({ filePaths: [s.file] }) },
      globalShortcut: { register: (k, fn) => (s.keys.set(k, fn), true), unregister: (k) => s.keys.delete(k) } },
    input: { raw, titleOf: () => s.title, frame: () => ({ ...s.area }), windowInfo: () => ({ scale: 1 }), windowAt: () => s.front, scroll: async (x, y, n) => { s.scrolled += n; s.top = Math.max(0, Math.min(200, s.top + n * 16)); } },
    screen: { getDisplayNearestPoint: () => ({ id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 } }) }, toDip: (p) => p,
    eyes: { restricted: () => s.paused || null },
    parts: { signals: { show: (d, kind, data) => s.shown.push({ kind, ...data }), clear: () => s.cleared++ }, ...(link && { browserlink: { marks: link(s) } }) },
    uia: { focused: () => ({ password: false }), address: async () => ({ hidden: false, address: 'https://a.example/lease' }), text: async () => s.text, scout: { ask: async (m) => (m.kind === 'outline' ? [{ name: 'x', type: 50020 }] : { w: 500, h: 220, bits: new Uint8Array(500 * 220 * 4).fill(s.shade ?? 240) }) } },
    translation: { wrap: (bits) => bits },
    agent: { spent: 0, limit: 1, thrift: { pick: () => ({}), cost: () => 0.004 }, front: () => ({ id: s.front, exe, title: s.title }), bring: async () => {}, reader: { able: true, read: async () => ({ w: 500, h: 220, angle: 0, lines: pan(rows(), s.top, 220) }) },
      socket: { once: async (body, { charge } = {}) => { s.calls.push(JSON.parse(body.input[0].content[0].text)); charge?.({}); return { output: [{ type: 'message', content: [{ text: JSON.stringify(answer(s.calls.at(-1))) }] }] }; } } },
  };
  const api = require('../src/main/parts/marks')(ctx), skill = s.skills[0];
  const say = async (text, info = { direct: 'typed' }) => { const m = skill.match(text, info); if (!m) return null; talk.request++; const got = await m.run(); return got === true ? '' : got.answer; };
  const call = async (name, data = {}) => { visit ||= actions.enter(); return actions[name]({ id: visit, data }); };
  t.after(() => api.over.close());
  return { s, ctx, api, say, call, dir, talk, last: () => s.shown.at(-1) };
}
const numbered = (payload, re, kind) => { const at = payload.sentences.find((x) => re.test(x)); return [parseInt(at, 10), kind]; };
const answer = (p) => ({ marks: [numbered(p, /three months/, 'against'), numbered(p, /not liable/, 'against'), numbered(p, /640/, 'number'), numbered(p, /Keys are/, 'main')] });

test('Over a window: the marks lie on the words, the counter stands at the edge, and nothing is said twice', async (t) => {
  const w = setup(t, { key: 'fixture', answer: (p) => ({ marks: [numbered(p, /lease runs for two/, 'against'), numbered(p, /Keys are/, 'main'), numbered(p, /640/, 'number')] }) });
  const said = await w.say('Mark the sentences that matter');
  assert.match(said, /^I marked 2 sentences, \d+% of the text\./);
  assert.equal(w.s.calls.length, 1);
  assert.deepEqual([w.last().kind, w.last().count.of, w.last().count.at, w.last().count.x], ['marks', 2, 0, 499]);
  assert.equal(w.last().marks[0].kind, 3);
  assert.equal(w.last().marks[0].night, false);
  assert.deepEqual([...w.s.keys.keys()], ['Down', 'Up', 'Escape']);
  // More is free, and never beyond a tenth.
  await w.say('more');
  assert.equal(w.s.calls.length, 1);
  assert.match(await w.say('more marks'), /never mark more than 10%/);
  assert.match(await w.say('read me the marks'), /runs for two years/);
  assert.match(await w.say('copy the marks'), /I copied/);
  assert.match(w.s.copied.text, /Lease\.docx[\s\S]*speaks against it/);
  w.s.keys.get('Escape')();
  assert.equal(w.s.keys.size, 0);
  assert.equal(w.api.over.up, false);
  // Back again: the same text costs nothing.
  assert.match(await w.say('mark the sentences that matter'), /ones from last time, so this was free/);
  assert.equal(w.s.calls.length, 1);
  assert.equal(w.api.list().length, 1);
  w.api.drop();
  assert.equal(w.api.list().length, 0);
});

test('Down goes to a mark that is not in view yet, and the window is turned until it is', async (t) => {
  const w = setup(t, { key: 'fixture', answer: (p) => ({ marks: [numbered(p, /Keys are/, 'main'), numbered(p, /lease runs for two/, 'main')] }) });
  await w.say('mark the sentences that matter');
  await w.say('more');
  const { of } = w.last().count;
  assert.equal(of, 2);
  assert.match(await w.say('next'), /^1 of 2/);
  assert.equal(w.s.scrolled, 0);
  assert.match(await w.say('next mark'), /^2 of 2/);
  assert.ok(w.s.scrolled > 0);
  assert.ok(w.last().marks.some((m) => m.now));
});

test('A reader that has its whole text in one box is marked too, and a box for a password stays covered', async (t) => {
  const w = setup(t, { answer }), covered = [];
  const own = w.ctx.uia.scout.ask, box = { type: 50004, name: 'Text', x: 250, y: 110, w: 480, h: 200 }, secret = { type: 50004, name: 'Password', password: true, x: 400, y: 200, w: 40, h: 12 };
  w.ctx.uia.scout.ask = async (m) => (m.kind === 'outline' ? [{ name: 'x', type: 50020 }, box, secret] : own(m));
  w.ctx.translation.wrap = (bits) => (covered.push(bits[(100 * 500 + 100) * 4] === 255, bits[(200 * 500 + 400) * 4] === 255), bits);
  await w.say('mark the sentences that matter');
  assert.deepEqual(covered.slice(0, 2), [false, true]);
  assert.ok(w.last().marks.length > 0);
});

test('When the text recognition has a trouble, he says that one and nothing about a browser', async (t) => {
  const w = setup(t, { answer });
  w.ctx.agent.reader.read = async () => { throw Object.assign(Error('Reading that took too long, so I stopped.'), { code: 'slow', detail: '' }); };
  assert.equal(await w.say('mark the sentences that matter'), 'Reading that took too long, so I stopped.');
});

test('Nothing is read from a private window, and nothing without a direct wish', async (t) => {
  const w = setup(t, { key: 'fixture', answer });
  assert.match(await w.say('mark the sentences that matter', { direct: null }), /Ask me directly/);
  w.s.title = 'Lease (InPrivate) - Word';
  assert.match(await w.say('mark the sentences that matter'), /private content/);
  assert.equal(w.s.calls.length, 0);
  assert.equal(await w.say('more'), null);
  assert.equal(await w.say('read them to me'), null);
});

test('Without a key the PC chooses, and says that this is rougher', async (t) => {
  const w = setup(t, { answer });
  const said = await w.say('mark what matters if I want to get out of the lease');
  assert.match(said, /Without your key I choose them on this PC/);
  assert.equal(w.s.calls.length, 0);
});

test('In a linked tab the page itself is marked, and only with places in its text', async (t) => {
  const link = (s) => ({ linked: () => ['chrome'], open: () => ({ guard() {}, signal: AbortSignal.timeout(5000), close() {}, tabs: async () => [{ browser: 'chrome', tabId: 3, origin: 'https://a.example', active: true, permission: 'always' }],
    read: async () => ({ doc: 'd', text: 'words' }), request: async (browser, body) => {
      (s.asked ||= []).push(body);
      if (body.op === 'text') return { ok: true, url: 'https://a.example/lease#top', title: 'Lease', lang: 'en', cut: false, blocks: TEXT.map((x, i) => [i ? 'p' : 'h', x]) };
      if (body.op === 'marks' && s.stale) throw Object.assign(Error('gone'), { code: 'STALE' });
      return { ok: true, view: body.act || body.view, at: 1, of: 1, n: [6], now: 6 };
    } }) });
  const w = setup(t, { key: 'fixture', answer, exe: 'chrome', link });
  assert.match(await w.say('mark the risks on this page'), /I marked \d sentences? with risks\./);
  const mark = w.s.asked.find((b) => b.op === 'mark');
  assert.equal(mark.view, 'against');
  for (const [b, from, to] of mark.marks) assert.match(TEXT[b].slice(from, to), /[.]$/);
  assert.equal(w.s.shown.length, 0, 'nothing over the window');
  await w.say('copy the marks');
  assert.match(w.s.copied.html, /<a href="https:\/\/a\.example\/lease">Lease<\/a>/);
  w.s.stale = true;
  assert.match(await w.say('less'), /marks are gone/);
});

test('A file: the marks stand in his window, and go into a copy as real highlights', async (t) => {
  const w = setup(t, { key: 'fixture', answer }), W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  w.s.file = path.join(w.dir, 'Lease.docx');
  fs.writeFileSync(w.s.file, make({ 'word/document.xml': `<w:document ${W}><w:body>${TEXT.map((x) => `<w:p><w:r><w:t>${x}</w:t></w:r></w:p>`).join('')}</w:body></w:document>` }));
  const got = await w.call('file', { purpose: 'How do I get out?' });
  assert.equal(got.now.title, 'Lease.docx');
  assert.equal(w.s.calls[0].purpose, 'How do I get out?');
  assert.ok(got.now.marks.length && got.now.cost > 0 && got.now.share <= 0.1);
  assert.match(await w.say('save the marks in a copy'), /“Lease - marked\.docx” beside the original/);
  assert.ok(fs.existsSync(path.join(w.dir, 'Lease - marked.docx')));
  const kept = (await w.call('view')).kept;
  assert.deepEqual(kept.map((k) => k.name), ['Lease.docx']);
  assert.equal((await w.call('forget', { id: kept[0].id })).kept.length, 0);
});
