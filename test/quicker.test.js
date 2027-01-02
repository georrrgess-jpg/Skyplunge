'use strict';
// Quicker ways: nothing before it is switched on, only our own names for buttons kept, the card after the fifth time in a day
// and a pause of two seconds, one a day, two for one thing in all, none when it would be in the way, and honest sums.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const EventEmitter = require('node:events');
const make = require('../src/main/parts/quicker');
const { PROGRAMS, quicker, asked } = require('../src/main/know/shortcuts');
const { understand } = require('../src/main/quicker/ask');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), BUTTON = 50000, HOUR = 3600e3;

/** A desktop with one window in front, what is under the pointer, and the keys that are held. */
function desk(t, { on = true, exe = 'WINWORD.EXE', dir = fs.mkdtempSync(path.join(home, 'quicker-')) } = {}) {
  const values = { quicker: on }, w = { at: new Date(2026, 8, 7, 10).getTime(), exe, title: 'Letter to the bank.docx - Word', idle: 0, held: new Set(), hit: null, full: false, call: false, open: true, skill: null, sent: [], seen: [], priv: false, holds: 0 };
  const hub = Object.assign(new EventEmitter(), { hold: () => (w.holds++, () => w.holds--) });
  const eyes = { now: () => ({ id: 7, title: w.title }), window: (id) => (w.open && id === 7 ? { id, title: w.title, exe: w.exe } : null), private: () => w.priv, titleThen: () => w.title, uia: { lookAt: async () => w.hit } };
  const input = Object.assign(new EventEmitter(), { injectedAt: 0, foregroundExe: () => w.exe, userIdleFor: () => w.idle, frame: () => (w.full ? { x: 0, y: 0, w: 1920, h: 1080 } : { x: 0, y: 0, w: 1920, h: 1040 }), placement: () => ({ state: 'normal' }), holding: (keys) => keys.every((k) => w.held.has(k)), raw: { cursor: () => ({ x: 400, y: 300 }) } });
  const shows = [], win = Object.assign(new EventEmitter(), { isDestroyed: () => false, setBounds: (b) => (win.at = b), showInactive: () => shows.push(win.card), hide() {}, destroy() {}, setIgnoreMouseEvents: (v) => (win.through = v), setContentProtection: (v) => (win.guarded = v), setAlwaysOnTop() {} });
  const wants = [], heard = {}, talk = Object.assign(new EventEmitter(), { speaking: false, jobs: { inCall: () => w.call }, use: (s) => (w.skill = s) });
  talk.on('prefer', (p) => { Object.assign(values, p); for (const fn of wants) fn(values); });
  const agent = { running: false, approval: null }, pages = {}, ctx = {
    agent, talk, input, FLOATING: {}, parts: { notice: { hub, eyes }, widgets: { inside: { store: { items: [] } } } },
    settings: { get: (k) => values[k], view: () => values }, app: { getPath: () => dir }, onSettings: (fn) => wants.push(fn), onQuit: () => {},
    screen: { getAllDisplays: () => [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }], getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }) },
    toDip: (p) => p, makeWindow: () => (setImmediate(() => heard['signs:carded']()), win), listen: (_, channel, fn) => ((heard[channel] = fn), () => {}),
    send: (_, channel, data) => { if (channel === 'signs:card') win.card = data; }, home: { page: (name, api) => (pages[name] = api), tell: (_, v) => w.seen.push(v) },
  };
  const part = make(ctx, { now: () => w.at, times: { start: 0, poll: 5, look: 5, closes: 5, card: { card: 40, nod: 20 } } });
  t.after(() => { values.quicker = false; part.inside.sync(); });
  const d = { ...w, w, ctx, part, shows, win, pages, agent, values, talk, hub, input, dir,
    /** They press something, n times. */
    async press(name, n = 1, more = {}) {
      for (let i = 0; i < n; i++) {
        w.idle = 0;
        w.hit = { name, type: BUTTON, x: 400, y: 300, w: 40, h: 20, ...more };
        hub.emit('press', { x: 400, y: 300, mouse: true, at: w.at });
        await sleep(8);
      }
    },
    async rest(ms = 2100) { w.idle = ms; await sleep(30); },
    async keys(...held) { w.held = new Set(held); await sleep(25); w.held.clear(); await sleep(15); },
    async say(text) { const got = w.skill.match(text, {}); return got && (await got.run()).answer; } };
  return d;
}
const settled = () => sleep(15);

test('off, as he comes: he listens to nothing, writes nothing, and says so when asked', async (t) => {
  const d = desk(t, { on: false });
  await settled();
  assert.equal(d.w.holds, 0);
  await d.press('Bold', 9);
  await d.rest();
  assert.equal(d.shows.length, 0);
  assert.equal(fs.existsSync(path.join(d.dir, 'quicker.json')), false);
  assert.match(await d.say('Is there a faster way to do this?'), /is off\. Shall I turn it on\?/);
  assert.equal(d.agent.offered.request, 'turn on quicker ways');
});

test('the fifth time in a day, and once they pause for two seconds: the keys and the seconds, beside the place', async (t) => {
  const d = desk(t);
  await settled();
  assert.equal(d.w.holds, 1);
  await d.press('Bold', 4);
  await d.rest();
  assert.equal(d.shows.length, 0, 'four times are no habit');
  await d.press('Bold');
  await d.rest(1500);
  assert.equal(d.shows.length, 0, 'not while they work');
  await d.rest(2100);
  assert.equal(d.shows.length, 1);
  assert.deepEqual([d.shows[0].kind, d.shows[0].keys, d.shows[0].does], ['card', 'Ctrl+B', PROGRAMS.word.items.find((i) => i.keys === 'Ctrl+B').does]);
  assert.ok(d.shows[0].saves > 0.5 && d.shows[0].saves < 6);
  assert.ok(d.win.at.x > 400 && d.win.at.y > 300 && d.win.at.x < 460 && d.win.at.y < 360, 'beside it, not on it');
  assert.ok(d.win.through && d.win.guarded, 'clicks go through, and it is in no picture');
  await sleep(60);
  assert.equal(d.win.card, null, 'it goes away by itself');
});

test('a press on Bob’s own bubble, which lies over the program, is not one in it', async (t) => {
  const d = desk(t);
  await settled();
  d.input.windowAt = () => 99;
  d.input.raw = { ownWindow: (id) => id === 99 };
  await d.press('Undo', 6);
  await d.rest();
  assert.equal(d.shows.length, 0);
  assert.equal(fs.existsSync(path.join(d.dir, 'quicker.json')), false);
});

test('only the program, our own name and the count are kept: no title, no file, no other button', async (t) => {
  const d = desk(t);
  await settled();
  await d.press('Bold', 2);
  await d.press('Quarterly plan for Dana.docx', 6, { type: 50007 });
  await d.press('Send to Dana Fox', 6);
  const file = path.join(d.dir, 'quicker.json');
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await sleep(20); // saving takes longer on a busy PC
  await sleep(40);
  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(Object.keys(JSON.parse(text).uses), ['word Ctrl+B']);
  assert.doesNotMatch(text, /dana|letter|bank|docx/i);
  assert.equal(JSON.parse(text).uses['word Ctrl+B'].all, 2);
});

test('the keys are looked at closely only in the program of a card, and while they are there', async (t) => {
  const d = desk(t), { input } = d, real = input.holding;
  let looks = 0;
  input.holding = (keys) => (looks++, real(keys));
  await settled();
  await d.press('Bold', 5);
  await d.rest();
  const count = async () => { const from = looks; await sleep(120); return looks - from; };
  assert.ok((await count()) > 5, 'Word is in front');
  d.w.exe = 'notepad.exe';
  d.w.at += 1000; // so that he looks which program it is
  await sleep(30);
  assert.equal(await count(), 0, 'another program');
  d.w.exe = 'WINWORD.EXE';
  await sleep(450);
  assert.ok((await count()) > 5, 'back in Word, and it is noticed within half a second');
  d.w.idle = 5 * 60e3;
  await sleep(20);
  assert.equal(await count(), 0, 'nobody is there');
  d.w.idle = 0;
  await sleep(450);
  await d.keys('ctrl', 'b');
  assert.equal(d.shows.at(-1).kind, 'nod', 'and their keys count as before');
});

test('at most one card a day, and after two that led to nothing never again', async (t) => {
  const d = desk(t), day = async (n) => { await d.press('Bold', 5); await d.rest(); await d.press('Italic', 5); await d.rest(); assert.equal(d.shows.length, n); d.w.at += 24 * HOUR; };
  await settled();
  await day(1);
  await day(2); // Bold once more, on the next day
  assert.deepEqual(d.shows.map((s) => s.keys), ['Ctrl+B', 'Ctrl+B']);
  await day(3);
  assert.equal(d.shows[2].keys, 'Ctrl+I', 'Bold is left alone from here on');
  await day(4);
  await day(4);
  assert.equal(d.part.inside.view().items.find((i) => i.keys === 'Ctrl+B').state, 'left');
});

test('they use the keys: one quiet nod, no card again, and the time is counted', async (t) => {
  const d = desk(t);
  await settled();
  await d.press('Bold', 5);
  await d.rest();
  await d.keys('ctrl', 'b');
  assert.deepEqual(d.shows.map((s) => s.kind), ['card', 'nod']);
  await d.keys('ctrl', 'b');
  await d.keys('ctrl', 'shift', 'b'); // other keys
  d.input.injectedAt = d.w.at;
  await d.keys('ctrl', 'b'); // Bob's own
  d.input.injectedAt = 0;
  assert.equal(d.shows.length, 2, 'one nod, not one each time');
  const it = d.part.inside.view().items[0], { saves } = quicker('word', 'Bold');
  assert.deepEqual([it.state, it.used], ['learned', 2]);
  for (let i = 0; i < 8; i++) await d.keys('ctrl', 'b');
  assert.equal(d.part.inside.view().saved, Math.round(10 * saves - 3), 'the reading of the card is taken off');
  d.w.at += 24 * HOUR;
  await d.press('Bold', 6);
  await d.rest();
  assert.equal(d.shows.length, 2);
});

for (const [what, block, free] of [
  ['in full screen', (d) => (d.w.full = true), (d) => (d.w.full = false)], ['in a call', (d) => (d.w.call = true), (d) => (d.w.call = false)],
  ['in focus time', (d) => (d.ctx.parts.widgets.inside.store.items = [{ kind: 'focus', open: true, data: { phase: 'work', ends: d.w.at + HOUR } }]), (d) => (d.ctx.parts.widgets.inside.store.items = [])],
  ['while he works', (d) => (d.agent.approval = {}), (d) => (d.agent.approval = null)],
]) test(`none ${what}, and the day is not used up by it`, async (t) => {
  const d = desk(t);
  await settled();
  await d.press('Bold', 5);
  block(d);
  await d.rest();
  assert.equal(d.shows.length, 0);
  free(d);
  await d.press('Bold');
  await d.rest();
  assert.equal(d.shows.length, 1);
});

test('private windows and what Bob presses himself do not count', async (t) => {
  const d = desk(t);
  await settled();
  d.w.priv = true;
  await d.press('Bold', 5);
  d.w.priv = false;
  d.agent.running = true;
  await d.press('Bold', 5);
  assert.equal(d.part.counts.any, false);
});

test('Close: only when the window is still there was it the one of a tab', async (t) => {
  const d = desk(t, { exe: 'chrome.exe' });
  await settled();
  await d.press('Close');
  await settled();
  assert.equal(d.part.inside.view().items[0]?.keys, 'Ctrl+W');
  d.w.open = false;
  await d.press('Close');
  await settled();
  assert.equal(d.part.inside.view().items[0].times, 1);
});

test('“is there a faster way?” is about the last thing, and offers a routine when there are no keys', async (t) => {
  const d = desk(t);
  await settled();
  assert.match(await d.say('Is there a faster way to do this?'), /haven’t seen you press anything/);
  await d.press('Bold');
  assert.match(await d.say('is there a quicker way?'), /^Press Ctrl\+B to .+\. That saves about [\d.]+ seconds? each time\.$/);
  await d.press('Mail Merge');
  assert.equal(await d.say('Is there a faster way to do this?'), 'I know no keys for “Mail Merge” in Word. Shall I turn it into a routine? You show me once, and then I do it for you.');
  assert.equal(d.agent.offered.request, 'let me teach you a skill');
  assert.equal(await d.say('what’s the shortcut for bold in Word?').then((s) => /Ctrl\+B/.test(s)), true);
  assert.match(await d.say('what is the shortcut for a new row in Excel'), /^In Excel, press /);
  assert.equal(await d.say('what is the shortcut for frobnicating in Word'), null, 'the others may know');
});

test('“don’t show me that again” is about the last card; the page forgets one, brings it back, and forgets all', async (t) => {
  const d = desk(t);
  await settled();
  assert.equal(await d.say('don’t show me that again'), null, 'there was none');
  await d.press('Bold', 5);
  await d.rest();
  assert.match(await d.say('Don’t show me that again.'), /won’t show that one again/);
  d.pages.quicker.drop('word Ctrl+B');
  assert.equal(d.pages.quicker.list().items.length, 0);
  d.pages.quicker.undo();
  assert.equal(d.pages.quicker.list().items[0].state, 'left');
  assert.match(await d.say('forget which buttons I press'), /^Done/);
  assert.equal(d.part.counts.any, false);
});

test('switched off again: he looks no more, at once', async (t) => {
  const d = desk(t);
  await settled();
  d.pages.quicker.switch(false);
  assert.equal(d.w.holds, 0);
  await d.press('Bold', 5);
  await d.rest();
  assert.equal(d.part.counts.any, false);
  assert.equal(d.shows.length, 0);
});

test('Delete is for writing too: it counts only where nothing can be written', async (t) => {
  const d = desk(t, { exe: 'OUTLOOK.EXE' });
  await settled();
  await d.press('Delete', 5);
  await d.rest();
  assert.equal(d.shows[0].keys, 'Delete');
  let writes = true;
  d.ctx.parts.notice.eyes.uia.focusedIsEditable = async () => writes;
  await d.keys('delete');
  assert.equal(d.part.inside.view().items[0].used, 0);
  writes = false;
  await d.keys('delete');
  assert.equal(d.part.inside.view().items[0].used, 1);
});

test('the table: the eight programs and Edge, each key once, and every saving between half a second and ten', () => {
  assert.deepEqual(Object.values(PROGRAMS).map((p) => p.name).sort(), ['Chrome', 'Edge', 'Excel', 'File Explorer', 'Outlook', 'Photoshop', 'PowerPoint', 'VS Code', 'Word']);
  for (const [key, p] of Object.entries(PROGRAMS)) {
    assert.ok(p.items.length >= 15, key);
    assert.equal(new Set(p.items.map((i) => i.id)).size, p.items.length, `${key}: keys twice`);
    for (const i of p.items) {
      assert.ok(i.saves >= 0.5 && i.saves <= 10, `${i.id} saves ${i.saves}`);
      for (const n of i.names) assert.equal(quicker(key, n)?.id, i.id, `${key}: ${n}`);
    }
  }
  assert.equal(asked('word', 'make it bold')?.keys, 'Ctrl+B');
  for (const [name, keys] of [['Refresh "Taxes 2026" (F5)', 'F5'], ['Up to "Desktop" (Alt + Up Arrow)', 'Alt+Up'], ['Back to Letters (Alt + Left Arrow)', 'Alt+Left']]) assert.equal(quicker('explorer', name)?.keys, keys, 'the folder in its name is no matter');
});

test('keys are only told for what was asked, not for something that begins alike', () => {
  const keys = (program, s) => asked(program, s)?.keys || null;
  for (const [program, s, want] of [['word', 'paste without formatting', 'Ctrl+Shift+V'], ['chrome', 'paste as plain text', 'Ctrl+Shift+V'], ['excel', 'paste values', 'Ctrl+Shift+V'], ['chrome', 'undo a closed tab', 'Ctrl+Shift+T'], ['chrome', 'reopening a closed tab', 'Ctrl+Shift+T'], ['explorer', 'a new folder', 'Ctrl+Shift+N'],
    ['word', 'pasting', 'Ctrl+V'], ['word', 'make text bold', 'Ctrl+B'], ['powerpoint', 'adding a slide', 'Ctrl+M'], ['word', 'find and replace', 'Ctrl+H'], ['excel', 'inserting a row', 'Ctrl+Shift+=']]) assert.equal(keys(program, s), want, `${program}: ${s}`);
  for (const s of ['close all windows', 'close all tabs', 'copy a file path', 'remove a link', 'print to pdf', 'merge and center', 'print preview', 'saving as pdf', 'a screenshot', 'paste a picture into the header']) for (const program of Object.keys(PROGRAMS)) assert.equal(keys(program, s), null, `${program}: ${s}`);
});

test('what is no question about a quicker way is left to others', () => {
  for (const s of ['is there a faster way to the airport', 'is there a faster train', 'what is the shortcut to the river', 'do it faster', 'faster', 'open quicker', 'what is the quickest route home', 'show me that again', 'is there a better way to phrase this', 'is there an easier recipe'])
    assert.ok(![ 'last', 'never', 'sum', 'forget'].includes(understand(s)?.act), s);
});

test('counts that cannot be saved are no crash', async () => {
  const { Counts } = require('../src/main/quicker/counts');
  const file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-counts-')), 'in-the-way'); // a file, where a folder would have to be
  fs.writeFileSync(file, '');
  const { error } = console, told = [];
  console.error = (...a) => told.push(a.join(' '));
  try { await new Counts({ file: path.join(file, 'quicker.json') }).save(); } finally { console.error = error; }
  assert.match(told.at(-1), /^Quicker ways:/);
});
