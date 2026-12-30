'use strict';
// Tutorials: which sentences ask for one, what becomes a step, what is covered in the pictures, the page, the file, and a
// video that is really made. The user's hands are the events that input/watch.js gives.
const PRETEND_KEY = ['sk', 'proj', 'abcdefghijklmnopqrstuvwxyz123456'].join('-'); // made up; it only looks like one
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const EventEmitter = require('node:events');
const { rig, sleep } = require('./rig');
const { understand } = require('../src/main/tutorial/phrases');
const { stepsOf, titled } = require('../src/main/tutorial/steps');
const { cover, part, without } = require('../src/main/tutorial/camera');
const { page } = require('../src/main/tutorial/page');
const { planOf, linesOf, fileName } = require('../src/main/tutorial/film');
const { Narrator } = require('../src/main/tutorial/narrator');
const { polish } = require('../src/main/tutorial/polish');
const { Tutorials } = require('../src/main/tutorial/store');

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tutorial-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return dir;
};

test('a tutorial is asked for in many ways, and nothing else is taken for it', () => {
  for (const [text, name] of [
    ['make a tutorial of this', ''], ['Bob, can you record a tutorial?', ''], ['record a tutorial on how to export a PDF', 'how to export a PDF'], ['Make a step-by-step guide', ''],
    ['make a video tutorial about pivot tables', 'pivot tables'], ['turn this into a tutorial', ''], ['make this into a tutorial please', ''], ['turn what I do into a step-by-step guide', ''],
    ['create a how-to for booking a room', 'booking a room'], ['let’s make a tutorial', ''], ['record a walkthrough of what I’m doing', ''], ['I want to make a tutorial for how I file an expense', 'how to file an expense'],
  ]) assert.deepEqual(understand(text), { name }, text);
  assert.deepEqual(understand('show me my tutorials'), { show: true });
  for (const text of ['find a tutorial on knitting', 'play a tutorial', 'make a tutorial in Word', 'open the tutorial in chrome', 'let me teach you how to export a PDF', 'what is a tutorial', 'watch this', 'record a voice memo', 'make a video call to Anna', 'write a tutorial about knitting']) assert.equal(understand(text), null, text);
});

const bounds = { x: 0, y: 0, width: 1000, height: 500 }, pic = (n) => ({ n, bounds });
test('what belongs together becomes one step, in plain words', () => {
  const steps = stepsOf([
    { k: 'screen', id: 1, title: 'Report - Writer', exe: 'writer' },
    { k: 'hint', text: 'first open the menu' },
    { k: 'click', how: 'left', name: 'File', type: 50000, mods: [], point: { x: 100, y: 50 }, box: { x: 80, y: 40, w: 40, h: 20 }, pic: pic(1) },
    { k: 'click', how: 'left', name: 'File name', type: 50004, mods: [], point: { x: 500, y: 250 }, box: { x: 400, y: 240, w: 200, h: 20 }, pic: pic(2) },
    { k: 'text', field: { name: 'File name', type: 50004 }, text: 'Spring', whole: true, pic: pic(3), box: { x: 400, y: 240, w: 200, h: 20 } },
    { k: 'key', combo: ['enter'], pic: pic(4) },
    { k: 'key', combo: ['tab'], pic: pic(5) },
    { k: 'key', combo: ['ctrl', 's'], pic: pic(6) },
    { k: 'click', how: 'right', name: 'Budget.xlsx', type: 50007, mods: [], point: { x: 2, y: 2 }, box: null, pic: pic(7) },
    { k: 'text', field: { name: 'Password', type: 50004 }, secret: true, text: '', pic: null },
  ]);
  assert.deepEqual(steps.map((s) => s.title), ['Click “File”', 'Type “Spring” into “File name” and press Enter', 'Save it with Ctrl+S', 'Right-click “Budget.xlsx”', 'Type your password']);
  assert.equal(steps[0].say, 'First open the menu.', 'what was said is told at the step it was said for');
  assert.deepEqual(steps[0].spot, { x: 0.1, y: 0.1 });
  assert.deepEqual(steps[1].spot, { x: 0.5, y: 0.5 }, 'the pointer goes where they clicked');
  assert.equal(steps[1].pic.n, 4, 'with all the text in it');
  assert.deepEqual(steps[2].keys, ['ctrl', 's']);
  assert.equal(titled('how to export a PDF'), 'How to export a PDF');
  assert.equal(titled('', steps), 'A short guide to Report');
});

test('what is covered is gone from the picture, and nothing beside it', () => {
  const w = 40, h = 20, bits = Buffer.alloc(w * h * 4, 60);
  for (let y = 5; y < 10; y++) for (let x = 10; x < 20; x++) bits.fill(250, (y * w + x) * 4, (y * w + x) * 4 + 4);
  const before = Buffer.from(bits);
  cover(bits, w, h, part({ x: 250, y: 125, w: 250, h: 125 }, bounds));
  assert.ok(!bits.includes(250));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 10 || x >= 20 || y < 5 || y >= 10) assert.equal(bits.readUInt32LE((y * w + x) * 4), before.readUInt32LE((y * w + x) * 4));
  assert.equal(part({ x: 1200, y: 0, w: 50, h: 50 }, bounds), null);
  const left = without({ x: 0, y: 0, w: 100, h: 100 }, { x: 20, y: 20, w: 50, h: 50 });
  assert.equal(left.reduce((n, r) => n + r.w * r.h, 0), 7500);
});

test('the page shows what was on the screen as text, whatever it says', () => {
  const evil = '<img src=x onerror=alert(1)>"\'`&', step = { title: `Click “${evil}”`, say: `Then ${evil}.`, spot: { x: '1"><script>', y: 0.5 }, box: null };
  const html = page({ title: evil, intro: evil, steps: [step, { title: 'End', say: 'End.', end: true }] }, ['data:image/jpeg;base64,AAAA"><script>', 'data:image/jpeg;base64,AAAA']);
  assert.doesNotMatch(html, /<img src=x|<script|onerror=alert\(1\)>/);
  assert.equal((html.match(/<img /g) || []).length, 1, 'only a real picture is put in');
  assert.match(html, /default-src 'none'/);
  assert.match(html, /1 step</);
  assert.doesNotMatch(html, /https?:\/\//, 'it asks nobody for anything');
});

test('a video lasts as long as what is said or has to be read', () => {
  const t = { title: 'T', intro: '', steps: [{ title: 'Click', say: 'Click.' }, { title: 'Read', say: 'x'.repeat(170) }] };
  const quiet = planOf(t, [null, null, null]), loud = planOf(t, [null, Buffer.alloc(48000 * 9), null]);
  assert.ok(quiet.steps[1].long < 4 && quiet.steps[2].long > 11);
  assert.ok(loud.steps[1].long > 10 && loud.steps[2].from === loud.steps[1].from + loud.steps[1].long);
  assert.deepEqual(linesOf({ ...t, intro: 'So.' })[0], 'T. So.');
  assert.equal(fileName('How to: a/b? '), 'How to a b');
  assert.equal(fileName('...'), 'Tutorial');
});

class FakeVoice extends EventEmitter {
  constructor() { super(); this.said = []; this.broken = 0; }
  recall(line) { return line === 'Known.' ? [Buffer.alloc(2)] : null; }
  heardPlaying() {}
  rest() {}
  say(line) {
    this.said.push(line);
    setImmediate(() => {
      if (this.broken-- > 0) return this.emit('windows', line);
      this.emit('audio', { id: 1, pcm: Buffer.alloc(4, 1) }), this.emit('audio', { id: 1, pcm: Buffer.alloc(2, 2) }), this.emit('cost', 0.001), this.emit('end', 1);
    });
  }
}
test('lines are read into the film, tried twice, and none at all when the voice is gone', async () => {
  let spent = 0;
  const n = new Narrator({ getKey: () => 'sk-test', dir: '', spend: (usd) => (spent += usd), Voice: FakeVoice });
  assert.deepEqual((await n.lines(['One.', 'Two.'])).sounds.map((b) => [...b]), [[1, 1, 1, 1, 2, 2], [1, 1, 1, 1, 2, 2]]);
  assert.equal(spent, 0.002);
  n.voice.broken = 1;
  assert.equal((await n.lines(['One.'])).failed, false);
  n.voice.broken = 2;
  assert.deepEqual(await n.lines(['One.', 'Two.']), { sounds: [null, null], failed: true });
  const stop = new AbortController();
  stop.abort();
  assert.equal((await n.lines(['One.'], { signal: stop.signal })).failed, false);
  assert.equal(n.price(['Known.']), 0);
  assert.ok(n.price(['A line that has to be read out for the first time.']) > 0);
});

test('better words are only taken when they fit, and no picture or key goes along', async () => {
  const t = { title: 'Export', intro: '', steps: [{ title: 'Click “Save”', say: 'Click “Save”.', pic: 'abc.jpg' }, { title: `Type “${PRETEND_KEY}”`, say: 'It.', pic: 'def.jpg' }] };
  let sent = '';
  const once = (reply) => ({ data: async (_b, material) => ((sent = JSON.stringify(material)), reply) });
  const got = await polish(once({ title: 'How to export', intro: 'You can.', steps: [{ title: 'Press the button', say: 'Now save it.' }, { title: 'Type it', say: '' }] }), t);
  assert.equal(got.steps[0].title, 'Click “Save”', 'the name on the button may not get lost');
  assert.equal(got.steps[0].say, 'Now save it.');
  assert.equal(got.steps[1].say, 'It.');
  assert.doesNotMatch(sent, /abc\.jpg|abcdefghijkl/);
  assert.equal(await polish(once({ steps: [{}] }), t), null);
  assert.equal(await polish(once(null), t), null);
});

test('drafts are there after a restart, and a deleted one can be brought back until then', (t) => {
  const dir = folder(t), a = new Tutorials(dir), made = a.add({ title: 'One', steps: [{ title: 'Click' }] }, [{ jpeg: Buffer.from('x'), w: 4, h: 2 }]);
  const b = new Tutorials(dir);
  assert.equal(b.get(made.id).steps[0].w, 4);
  assert.equal(fs.readFileSync(b.picture(made.id, made.steps[0].pic), 'utf8'), 'x');
  assert.equal(b.picture(made.id, '../tutorial.json'), '');
  b.remove(made.id);
  assert.equal(b.list().length, 0);
  b.putBack();
  assert.equal(b.list().length, 1);
  b.remove(made.id);
  assert.equal(new Tutorials(dir).list().length, 0);
  assert.deepEqual(fs.readdirSync(dir), []);
});

// --- filmed from the first word to the last ------------------------------------------------------------------
const W = 200, H = 100, SECRET = 250, PLAIN = 60;
/** A picture in the simplest form there is: its size, then its colours. */
const raw = (bits, w = W, h = H) => Buffer.concat([Buffer.from(Uint32Array.of(w, h).buffer), bits]);
const image = (b) => ({ isEmpty: () => b.length < 9, getSize: () => ({ width: b.readUInt32LE(0), height: b.readUInt32LE(4) }), toBitmap: () => Buffer.from(b.subarray(8)), toJPEG: () => b });
const nativeImage = { createFromBuffer: image, createFromBitmap: (bits, { width, height }) => image(raw(bits, width, height)) };

/** The part on a pretend desktop of 1000 x 500, where all that is secret is bright. */
function studio(t) {
  const r = rig(t), dir = folder(t), pages = {}, told = [], sent = [], heard = new Map(), quit = [];
  const things = {
    save: { name: 'Save', type: 50000, x: 100, y: 50, w: 100, h: 30 }, name: { name: 'File name', type: 50004, x: 500, y: 100, w: 200, h: 30, value: '' },
    password: { name: 'Password', type: 50004, x: 500, y: 200, w: 200, h: 30, value: '', password: true }, note: { name: 'Key', type: 50004, x: 500, y: 300, w: 200, h: 30, value: '' },
  };
  let focus = null, at = Date.now(), pictures = 0, bright = [];
  r.input.windows = [{ id: 1, title: 'Report - Writer', exe: 'writer', front: true, area: { x: 0, y: 0, w: 1000, h: 500 } }];
  Object.assign(r.uia, {
    lookAt: async (x, y) => Object.values(things).find((d) => Math.abs(d.x - x) <= d.w / 2 && Math.abs(d.y - y) <= d.h / 2) || null, focused: async () => focus && { ...focus },
    find: async (_id, [n], o) => Object.values(things).find((d) => d.name === n && (!o?.types || o.types.has(d.type))) || null, address: async () => ({ hidden: false, address: 'example.com' }),
  });
  const display = { id: 1 };
  const eyes = {
    current: () => display, displays: () => [display], physicalBounds: () => bounds, turnTo() {}, ensure: async () => {},
    full: async () => {
      pictures++;
      const bits = Buffer.alloc(W * H * 4, PLAIN);
      for (const b of [...bright, ...Object.values(things).filter((d) => d.private && d.value).map((d) => ({ x: d.x - d.w / 2, y: d.y - d.h / 2, w: d.w, h: d.h }))]) {
        for (let y = Math.round(b.y / 5); y < (b.y + b.h) / 5; y++) bits.fill(SECRET, (y * W + Math.round(b.x / 5)) * 4, (y * W + Math.round((b.x + b.w) / 5)) * 4);
      }
      return raw(bits);
    },
  };
  const win = new Proxy({ isDestroyed: () => false }, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : () => {}) });
  const ctx = {
    app: { getPath: (n) => path.join(dir, n) }, electron: { nativeImage, dialog: { showSaveDialog: async (_w, o) => ({ canceled: false, filePath: path.join(dir, path.basename(o.defaultPath)) }) } },
    FLOATING: {}, screen: { getCursorScreenPoint: () => ({ x: 5, y: 5 }) }, parts: { skills: { teacher: Object.assign(new EventEmitter(), { watching: false }) } },
    eyes, input: r.input, uia: r.uia, agent: r.agent, talk: r.talk, settings: r.agent.settings, socket: r.agent.socket, clip: { isSecret: async () => false }, clipboard: r.board, shell: { showItemInFolder() {}, openPath: async () => '' },
    makeWindow: () => win, send: (_w, channel, data) => sent.push({ channel, data }), listen: (_, c, fn) => heard.set(c, fn), onSettings() {}, onQuit: (fn) => quit.push(fn),
    home: { page: (_n, handlers) => Object.assign(pages, handlers), tell: (_n, data) => told.push(data), open: (p) => told.push({ open: p }), window: () => null },
  };
  const tutorials = require('../src/main/parts/tutorials')(ctx);
  tutorials.watch.pretend = true;
  tutorials.watch.start = () => {};
  t.after(() => quit.forEach((fn) => fn()));
  const emit = (e) => tutorials.watch.emit('event', { own: false, mods: [], at: (at += 900), ...e });
  const hands = {
    async click(d) {
      emit({ kind: 'button', button: 'left', down: true, x: d.x, y: d.y });
      emit({ kind: 'button', button: 'left', down: false, x: d.x, y: d.y });
      focus = d.type === 50004 ? d : focus;
      await sleep(20);
    },
    async type(text) {
      for (const char of text) {
        focus.value += char;
        emit({ kind: 'key', name: char, char });
      }
      await sleep(420); // until the picture with the last letter is taken
    },
  };
  return { ...r, dir, tutorials, pages, told, hands, things, ctx, count: () => pictures, shine: (b) => (bright = b) };
}
const seenSecret = (file) => fs.readFileSync(file).subarray(8).includes(SECRET);

test('a window that calls itself something else afterwards still shows nothing private', async (t) => {
  const s = studio(t), { things, hands, tutorials, input } = s;
  things.label = { name: 'Key', type: 50020, x: 350, y: 300, w: 60, h: 30 }; // the word beside the box has its name too
  for (const found of [true, false]) {
    if (!found) s.ctx.uia.find = async () => null;
    Object.assign(things.note, { private: true, value: '' });
    input.windows[0].title = 'Report - Writer';
    await s.talk.start({ voice: false });
    await s.talk.submit('record a tutorial on how to sign a report');
    await hands.click(things.note);
    await hands.type(PRETEND_KEY);
    await hands.click(things.save);
    input.windows[0].title = 'The report is signed';
    await s.talk.submit('that’s it');
    const made = tutorials.store.list().sort((a, b) => (b.at || 0) - (a.at || 0))[0], pics = made.steps.filter((x) => x.pic).map((x) => tutorials.store.picture(made.id, x.pic));
    assert.ok(pics.length > 2);
    for (const p of pics) assert.ok(!seenSecret(p), p);
  }
});

test('a private box beside the window in front is covered as well, and what lies over it stays as it is', async (t) => {
  const s = studio(t), { things, hands, tutorials, input } = s, [form] = input.windows;
  Object.assign(things.note, { private: true });
  await s.talk.start({ voice: false });
  await s.talk.submit('record a tutorial on how to sign a report');
  await hands.click(things.note);
  await hands.type(PRETEND_KEY);
  form.front = false;
  input.windows.unshift({ id: 2, title: 'minutes - Notepad', exe: 'notepad', front: true, area: { x: 0, y: 0, w: 380, h: 500 } });
  await hands.click(things.save);
  let opened = 0;
  const { open } = s.ctx.home;
  s.ctx.home.open = (...a) => ((opened = s.count()), open(...a));
  await s.talk.submit('that’s it');
  assert.equal(opened, s.count(), 'his own window is not in the last picture');
  const [made] = tutorials.store.list(), pics = made.steps.filter((x) => x.pic).map((x) => tutorials.store.picture(made.id, x.pic));
  assert.ok(pics.length > 2);
  for (const p of pics) assert.ok(!seenSecret(p), p);
});

test('a program that is slow to say what is being typed into: the private box that was pressed is covered all the same', async (t) => {
  const s = studio(t), { things, hands, tutorials } = s, { focused } = s.ctx.uia;
  things.pass = { name: 'Password', type: 50004, x: 500, y: 400, w: 200, h: 30, value: '', private: true }; // one whose letters can be read
  let asked = 0;
  for (const slow of [() => true, () => asked++ < 1]) { // it never says it, or not when it is asked first
    asked = 0;
    things.pass.value = '';
    s.ctx.uia.focused = async (o) => (slow() ? null : focused(o));
    await s.talk.start({ voice: false });
    await s.talk.submit('record a tutorial on how to sign a report');
    if (asked) asked = 0;
    await hands.click(things.pass);
    await hands.type('hushhush');
    await hands.click(things.save);
    await s.talk.submit('that’s it');
    const [made] = tutorials.store.list().sort((a, b) => (b.at || 0) - (a.at || 0));
    assert.ok(made.steps.some((x) => x.title === 'Type your password'), made.steps.map((x) => x.title).join(' | '));
    for (const x of made.steps) assert.ok(x.pic && !seenSecret(tutorials.store.picture(made.id, x.pic)), x.title);
  }
});

test('a password box is covered although nobody could say what was typed into, and also when it has no name', async (t) => {
  const s = studio(t), { things, hands, tutorials } = s;
  const box = { type: 50004, name: '', x: 500, y: 400, w: 200, h: 30, value: 'hushhush', private: true };
  things.pass = box;
  const where = { x: 500, y: 400, w: 200, h: 30 };
  // It stands there filled in already; it is typed into and Windows says nothing of it; and nobody can say where it is at all.
  for (const [types, says] of [[false, async () => [where]], [true, async () => [where]], [true, async () => null]]) {
    s.ctx.uia.passwords = says;
    s.ctx.uia.focused = async () => null;
    await s.talk.start({ voice: false });
    await s.talk.submit('record a tutorial on how to sign a report');
    await hands.click(things.save);
    if (types) {
      await hands.click({ type: 50004, x: 500, y: 450 }); // where Windows knows of nothing
      Object.assign(box, { value: '' });
      s.ctx.uia.lookAt = async () => null;
      for (const char of 'hushhush') box.value += char, tutorials.watch.emit('event', { own: false, mods: [], at: Date.now(), kind: 'key', name: char, char });
      await sleep(420);
    }
    const shown = types && !(await says()) ? 2 : 1; // the first press was before anything was typed there
    await hands.click(things.save);
    await s.talk.submit('that’s it');
    const [made] = tutorials.store.list().sort((a, b) => (b.at || 0) - (a.at || 0)), pics = made.steps.filter((x) => x.pic).map((x) => tutorials.store.picture(made.id, x.pic));
    assert.ok(pics.length > 1);
    for (const p of pics.slice(shown > 1 ? 1 : 0)) assert.ok(!seenSecret(p), `${types} ${p}`);
    const plain = fs.readFileSync(pics[0]).subarray(8);
    if (shown === 1) assert.equal(plain[(20 * 200 + 20) * 4], PLAIN, 'and nothing else is');
  }
});

test('a card number typed where nobody knows the box covers that window while its page stays, and no other', async () => {
  const { Filmer } = require('../src/main/tutorial/filmer');
  const filmer = new Filmer({ camera: { reset() {} }, uia: {}, input: {} });
  const area = { x: 0, y: 0, w: 800, h: 600 }, pic = (title, front = 1, boxes = []) => ({ front, title, boxes, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, windows: [{ id: front, title, area }] });
  filmer.blinded(1, pic('Pay'), true);
  assert.deepEqual(await filmer.secretsIn(pic('Pay')), [area], 'that there is no password box says nothing of a card number');
  assert.deepEqual(await filmer.secretsIn(pic('Pay', 1, null)), [area]);
  assert.deepEqual(await filmer.secretsIn(pic('Thank you')), [], 'the next page');
  assert.deepEqual(await filmer.secretsIn(pic('Pay', 2)), [], 'another window');
  // After a password Windows is believed when it says that no box for one is there any more.
  filmer.reset();
  filmer.blinded(1, pic('Sign in'), false);
  assert.deepEqual(await filmer.secretsIn(pic('Sign in')), []);
  assert.deepEqual(await filmer.secretsIn(pic('Sign in', 1, null)), [area]);
});

test('a browser window is asked again with each page, and one that says nothing for once stays what it was', async () => {
  const { Camera } = require('../src/main/tutorial/camera');
  let said = { hidden: false }, asked = 0;
  const camera = new Camera({ eyes: {}, input: { windowInfo: () => ({}) }, uia: { address: async () => (asked++, said) } });
  const w = (title, id = 1) => ({ id, exe: 'chrome', title: `${title} - Google Chrome` });
  for (let i = 0; i < 9; i++) camera.meet(w('Cats'));
  await camera.known();
  camera.meet(w('(3) Cats'));
  await camera.known();
  assert.equal(asked, 1, 'once for each page, and a number in its title makes no other one');
  said = null;
  camera.meet(w('Dogs'));
  await camera.known();
  assert.deepEqual([camera.isShut(w('Dogs')), asked], [false, 3]);
  // The sign of a new window came up only after the first look.
  said = { hidden: true };
  camera.meet(w('Presents'));
  await camera.known();
  assert.ok(camera.isShut(w('Presents')));
  said = null;
  camera.meet(w('Never says a word', 2));
  await camera.known();
  assert.ok(camera.isShut(w('Never says a word', 2)));
  assert.ok(camera.isShut({ id: 3, exe: 'chrome', title: 'Katzen - Google Chrome (Inkognito)' }));
});

test('filmed once: steps, pictures, passwords and keys covered before anything is saved', async (t) => {
  const s = studio(t), { things, hands, tutorials, pages } = s;
  things.password.private = things.note.private = true;
  await s.talk.start({ voice: false });
  await s.talk.submit('record a tutorial on how to save a report');
  assert.ok(tutorials.filming());
  await hands.click(things.name);
  await hands.type('Spring');
  await s.talk.submit('the name is what everybody will look for');
  await hands.click(things.password);
  await hands.type('hush');
  await hands.click(things.note);
  await hands.type(PRETEND_KEY);
  await hands.click(things.save);
  await s.talk.submit('that’s it');
  assert.ok(!tutorials.filming());
  const [made] = tutorials.store.list(), titles = made.steps.map((x) => x.title);
  assert.equal(made.title, 'How to save a report');
  assert.deepEqual(titles, ['Type “Spring” into “File name”', 'Type your password', 'Type your own into “Key”', 'Click “Save”', 'That’s it']);
  assert.match(made.steps[0].say + made.steps[1].say, /The name is what everybody will look for\./);
  const all = fs.readFileSync(path.join(tutorials.store.dir, made.id, 'tutorial.json'), 'utf8');
  assert.doesNotMatch(all, /hush|abcdefghijkl/);
  for (const x of made.steps) assert.ok(x.pic && !seenSecret(tutorials.store.picture(made.id, x.pic)), x.title);
  assert.deepEqual(Object.values(made.steps[3].box).map((v) => v.toFixed(2)), ['0.05', '0.07', '0.10', '0.06']);
  assert.equal(pages.view().show, made.id, 'the page opens with it');
  assert.equal(pages.view().show, '');

  // Looked over: words, order, one less and back, something else covered, and a page.
  const at = (i) => ({ id: made.id, step: made.steps[i].id });
  pages.edit({ ...at(3), title: 'Press Save' });
  assert.equal(made.steps[3].say, 'Press Save.');
  pages.move({ ...at(1), by: -1 });
  assert.equal(made.steps[0].title, 'Type your password');
  pages.drop(at(0));
  assert.equal(made.steps.length, 4);
  pages.undo();
  assert.equal(made.steps[0].title, 'Type your password');
  const file = tutorials.store.picture(made.id, made.steps[1].pic), was = fs.readFileSync(file);
  await pages.cover({ ...at(1), rect: { x: 0.5, y: 0.5, w: 0.2, h: 0.2 } });
  assert.notDeepEqual(fs.readFileSync(file), was);
  await assert.rejects(pages.cover({ ...at(1), rect: { x: 2, y: 0, w: 1, h: 1 } }));
  assert.equal(await pages.page({ id: made.id }), true);
  assert.match(fs.readFileSync(made.page, 'utf8'), /How to save a report/);
  const first = made.page;
  assert.equal(await tutorials.savePage(made, first), first);
  fs.writeFileSync(first, 'edited');
  fs.writeFileSync(first + '.part', 'also mine');
  await tutorials.savePage(made, first);
  assert.notEqual(made.page, first);
  assert.equal(fs.readFileSync(first, 'utf8'), 'edited');
  assert.equal(fs.readFileSync(first + '.part', 'utf8'), 'also mine');
  pages.remove({ id: made.id });
  assert.equal(pages.view().list.length, 0);
  pages.undo();
  assert.equal(pages.view().list.length, 1);
  assert.throws(() => pages.edit({ id: '../../x', title: 'x' }), /no longer there/);
});

test('private windows are not filmed, and are covered where they can be seen beside another', async (t) => {
  const s = studio(t), { things, hands, tutorials, input } = s;
  const writer = input.windows[0], vault = { id: 2, title: 'Vault - Bitwarden', exe: 'bitwarden', front: false, area: { x: 600, y: 300, w: 400, h: 200 } };
  writer.area = { x: 0, y: 0, w: 700, h: 500 };
  input.windows = [writer, vault];
  s.shine([{ x: 700, y: 300, w: 300, h: 200 }]);
  tutorials.begin('');
  await hands.click(things.save);
  input.windows = [{ ...vault, front: true }, { ...writer, front: false }];
  const before = s.count();
  await sleep(250);
  await hands.click(things.name);
  assert.equal(s.count(), before, 'no picture of it is even taken');
  // A private browser window whose title does not say so is found out a little later.
  s.uia.address = async () => (await sleep(60), { hidden: true, address: '' });
  input.windows = [{ id: 3, title: 'Presents - Google Chrome', exe: 'chrome', front: true, area: { x: 0, y: 0, w: 1000, h: 500 } }];
  await sleep(250);
  await hands.click(things.save);
  input.windows = [{ ...writer, front: true }];
  await sleep(250);
  await hands.click(things.save);
  const made = await tutorials.finish();
  assert.deepEqual(made.steps.map((x) => x.title), ['Click “Save”', 'Click “Save”', 'That’s it']);
  assert.ok(made.left >= 1);
  assert.doesNotMatch(JSON.stringify(made), /Presents|Bitwarden/);
  assert.ok(!seenSecret(tutorials.store.picture(made.id, made.steps[0].pic)));
});

test('only one of the two watches at a time, and it can be thrown away', async (t) => {
  const s = studio(t), { teacher } = s.ctx.parts.skills;
  teacher.watching = true;
  assert.throws(() => s.pages.start('x'), /teaching me/);
  teacher.watching = false;
  s.pages.start('x');
  assert.throws(() => s.pages.start('y'), /already/);
  teacher.emit('watching', true);
  assert.ok(!s.tutorials.filming());
  await sleep(10);
  await s.talk.start({ voice: false });
  await s.talk.submit('make a tutorial');
  await s.hands.click(s.things.save);
  s.talk.emit('transcript', { text: 'never mind', final: true });
  await s.talk.submit('never mind');
  await sleep(30);
  assert.ok(!s.tutorials.filming());
  assert.equal(s.tutorials.store.list().length, 0);
  assert.equal(s.tutorials.filmer.acts.length, 0, 'and no picture is held either');
});

// --- a real video --------------------------------------------------------------------------------------------
const has = (cmd) => {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
let electron = '';
try {
  electron = require('electron');
} catch {}
const why = !electron || !fs.existsSync(electron) ? 'Electron is not installed' : process.platform === 'linux' && !has('xvfb-run') ? 'there is no screen to start it on' : !has('ffprobe') || !has('ffmpeg') ? 'ffmpeg is not here to look at it' : false;

async function inPage(t, more) {
  const out = folder(t), env = { ...process.env, ...more }, script = path.join(__dirname, 'tutorial-film.js');
  delete env.ELECTRON_RUN_AS_NODE;
  const [cmd, args] = process.platform === 'linux' ? ['xvfb-run', ['-a', '-s', '-screen 0 1920x1080x24', electron, '--no-sandbox', script, out]] : [electron, [script, out]];
  const child = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'ignore'] });
  let said = '';
  child.stdout.on('data', (d) => (said += d));
  await new Promise((r) => child.once('close', r));
  return (name) => JSON.parse(new RegExp(`^${name} (.*)$`, 'm').exec(said)?.[1] || assert.fail(said.slice(-1500)));
}
async function filmed(t, more) {
  const line = await inPage(t, more);
  const done = line('DONE');
  assert.deepEqual(line('STOPPED'), { said: 'Aborted', left: [] });
  assert.ok(done.told > 10, 'it tells how far it is');
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', done.file]));
  assert.ok(Math.abs(Number(info.format.duration) - done.long) < 0.2, `${info.format.duration} for ${done.long}`);
  const video = info.streams.find((x) => x.codec_type === 'video');
  assert.deepEqual([video.width, video.height], [1920, 1080]);
  // Every picture can be read, and one can go to any place.
  assert.equal(execFileSync('ffmpeg', ['-v', 'error', '-i', done.file, '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(), '');
  const frame = execFileSync('ffmpeg', ['-v', 'error', '-ss', '6', '-i', done.file, '-frames:v', '1', '-vf', 'scale=64:36', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e7 });
  assert.equal(frame.length, 64 * 36);
  assert.ok(Math.max(...frame) - Math.min(...frame) > 80, 'there is something on it');
  return info.streams.map((x) => x.codec_name).sort();
}
test('a PC that has nothing to make a video with says so in plain words', { skip: why, timeout: 120000 }, async (t) => {
  const line = await inPage(t, { KIND: 'none', SOUND: 'no' });
  assert.equal(line('SAID'), 'This PC has nothing that can make a video. Save it as a page instead.');
});
test('a silent video for a PC with H.264, and one with sound for one without', { skip: why, timeout: 240000 }, async (t) => {
  assert.deepEqual(await filmed(t, { SOUND: 'no' }), ['h264']);
  assert.deepEqual(await filmed(t, { KIND: 'webm' }), ['opus', 'vp9']);
});
test('H.264 with AAC, as on Windows', { skip: why, timeout: 240000 }, async (t) => {
  const file = path.join(folder(t), 'tone.aac');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=60', '-ar', '48000', '-ac', '1', '-c:a', 'aac', file]);
  assert.deepEqual(await filmed(t, { AAC: file }), ['aac', 'h264']);
});
