'use strict';
// Two monitors: Bob works on the left one (x < 1000), the user on the right one.
const test = require('node:test');
const assert = require('node:assert');
const Module = require('node:module');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A pretend Windows in place of the real backend.
const pc = { at: { x: 200, y: 200 }, front: 1, menu: 0, down: false, key: false, log: [], windows: [] };
const backend = {
  moveTo: (x, y) => (pc.at = { x, y }) && pc.log.push(`move ${x},${y}`),
  button: (b, down) => down && pc.log.push(`click in ${pc.front} at ${pc.at.x},${pc.at.y}`),
  wheel: () => pc.log.push(`wheel at ${pc.at.x}`),
  keyEvent: (k, down) => down && pc.log.push(`key ${k} in ${pc.front}`),
  typeChunk: (s) => pc.log.push(`type ${s} in ${pc.front}`),
  cursor: () => ({ ...pc.at }), escapeDown: () => false, anyKeyDown: () => pc.key || pc.down, buttonDown: () => pc.down,
  foreground: () => pc.front, foregroundTitle: () => pc.windows.find((w) => w.id === pc.front)?.title || '',
  listWindows: () => pc.windows.map((w) => ({ ...w, front: w.id === pc.front })),
  windowInfo: (id) => { const w = pc.windows.find((x) => x.id === id); return w ? { x: w.x, y: 0, width: 900, height: 800, scale: 1 } : { x: 0, y: 0, width: 0, height: 0 }; },
  focusWindow: (id) => ((pc.front = id), pc.log.push(`front ${id}`), true),
  menuOpen: (id) => pc.menu === id, exists: (id) => pc.windows.some((w) => w.id === id), vkFor: () => 1, exeOfWindow: (id) => pc.windows.find((w) => w.id === id)?.exe || '',
};
for (const name of ['linux.js', 'win32.js']) {
  const file = path.join(__dirname, '../src/main/input', name), fake = new Module(file);
  Object.assign(fake, { exports: backend, loaded: true });
  require.cache[file] = fake;
}
const { Input } = require('../src/main/input');
const { Share } = require('../src/main/desk/share');
const { typeInto } = require('../src/main/typing');

function two(t, { on = true } = {}) {
  Object.assign(pc, { at: { x: 200, y: 200 }, front: 1, menu: 0, down: false, key: false, log: [], windows: [{ id: 1, title: 'Bob works here', exe: 'word', x: 20 }, { id: 2, title: 'Mail', exe: 'mail', x: 1050 }, { id: 3, title: 'More mail', exe: 'mail', x: 1050 }] });
  const input = new Input(), displayAt = (p) => (p.x < 1000 ? 'left' : 'right'), notes = [];
  input.speed = 'instant';
  input.sameScreen = (a, b) => displayAt(a) === displayAt(b);
  input.expected = { ...pc.at };
  input.lastUserAt = 0;
  const users = [];
  input.on('user', (p) => users.push(p));
  const share = (input.share = new Share({ input, raw: backend, displayAt, bobs: () => 'left', on: () => on, busy: () => true, said: (w) => notes.push(w) }));
  share.start();
  t.after(() => share.stop());
  /** The user goes to their own window on the right and clicks in it. */
  const theirs = (id = 2, x = 1400) => {
    pc.at = { x, y: 300 };
    input.noteUser({ ...pc.at });
    pc.front = id;
    pc.down = true;
    input.noteUser({ ...pc.at }, true);
    pc.down = false;
  };
  return { input, share, users, notes, theirs };
}

test('what they do on the other monitor does not stop him', async (t) => {
  const b = two(t);
  b.theirs();
  assert.equal(b.users.length, 0);
  assert.ok(b.input.userIdleFor() > 1e6);
  // ...while all that asks for the window in front is told his.
  assert.equal(b.input.foreground(), 1);
  assert.equal(b.input.foregroundTitle(), 'Bob works here');
  assert.equal(b.input.foregroundExe(), 'word');
  assert.equal(b.input.front().id, 1);
  assert.deepEqual(b.input.listWindows().filter((w) => w.front).map((w) => w.id), [1]);
});

test('the physical input notice carries only the actual window handle, before sharing filters the key', (t) => {
  const b = two(t), observed = [];
  b.input.on('physical', (...args) => observed.push(args));
  pc.front = 2;
  pc.key = true;
  b.input.poll();
  assert.deepEqual(observed, [[2]]);
  assert.equal(b.input.foreground(), 1);
  assert.equal(b.users.length, 0);
  assert.ok(b.input.userIdleFor() > 1e6);
});

test('on his monitor it is theirs at once', async (t) => {
  const b = two(t);
  pc.at = { x: 600, y: 300 };
  b.input.noteUser({ ...pc.at });
  assert.equal(b.users.length, 1);
  assert.ok(b.input.userIdleFor() < 100);
  pc.key = true;
  b.input.noteUser({ ...pc.at }, true); // typing with his window in front
  assert.equal(b.users.length, 2);
});

test('one that passes through on the way to theirs has taken nothing over', async (t) => {
  const b = two(t);
  pc.at = { x: 900, y: 300 };
  b.input.noteUser({ ...pc.at });
  assert.equal(b.share.passed(), false);
  await sleep(5);
  b.theirs();
  assert.equal(b.share.passed(), true);
});

test('a click goes to his window, and the pointer and their window come back', async (t) => {
  const b = two(t);
  b.theirs();
  await b.input.click(400, 500);
  assert.ok(pc.log.includes('click in 1 at 400,500'), pc.log.join(' | '));
  assert.deepEqual(pc.at, { x: 1400, y: 300 }); // at once
  b.share.letGo();
  await sleep(600);
  assert.equal(pc.front, 2);
  assert.equal(b.input.foreground(), 1); // his is still his
});

test('steps in a row do not flicker back and forth', async (t) => {
  const b = two(t);
  b.theirs();
  await b.input.click(400, 500);
  await b.input.type('Hello there', null);
  await b.input.combo(['ctrl', 's']);
  b.share.letGo();
  assert.equal(pc.log.filter((l) => l === 'front 1').length, 1);
  assert.ok(pc.log.includes('type Hello there in 1') && pc.log.includes('key s in 1'), pc.log.join(' | '));
  assert.ok(!pc.log.includes('front 2'));
  await sleep(600);
  assert.equal(pc.log.at(-1), 'front 2');
});

test('an open menu of theirs is left alone until they are done with it', async (t) => {
  const b = two(t);
  b.theirs();
  pc.menu = 2;
  let done = false;
  const click = b.input.click(400, 500).then(() => (done = true));
  await sleep(700);
  assert.equal(done, false);
  assert.ok(!pc.log.some((l) => /click|front/.test(l)));
  pc.menu = 0;
  await click;
  assert.ok(pc.log.includes('click in 1 at 400,500'));
});

test('he waits while they type, says so when it takes long, and can be stopped', async (t) => {
  const b = two(t);
  b.theirs();
  const typing = setInterval(() => ((pc.key = true), b.input.noteUser({ ...pc.at }, true)), 100);
  t.after(() => clearInterval(typing));
  const stop = new AbortController(), gone = b.input.type('Hi', stop.signal);
  gone.catch(() => {});
  await sleep(1800);
  assert.deepEqual(b.notes, [true]);
  assert.ok(!pc.log.some((l) => /type/.test(l)));
  stop.abort();
  await assert.rejects(gone);
});

test('typing waits when they take their window back, and goes on where it was', async (t) => {
  const b = two(t);
  b.theirs();
  const long = b.input.type('x'.repeat(12 * 60), null);
  const back = setInterval(() => pc.log.filter((l) => /^type/.test(l)).length > 5 && ((pc.front = 2), clearInterval(back)), 4);
  await long;
  assert.equal(pc.log.filter((l) => /^type/.test(l)).length, 60);
  assert.ok(!pc.log.some((l) => / in 2$/.test(l)), 'nothing was typed into theirs');
});

test('a click into theirs that nobody noticed, in the middle of his typing', async (t) => {
  const b = two(t);
  pc.at = { x: 1400, y: 300 };
  b.input.noteUser({ ...pc.at }); // only the way there was seen
  const long = b.input.type('x'.repeat(12 * 40), null);
  const click = setInterval(() => pc.log.filter((l) => /^type/.test(l)).length > 5 && ((pc.front = 3), clearInterval(click)), 1);
  await long;
  assert.equal(pc.log.filter((l) => / in 1$/.test(l) && /^type/.test(l)).length, 40);
  assert.ok(!pc.log.some((l) => / in 3$/.test(l)));
  b.share.letGo();
  await sleep(600);
  assert.equal(pc.front, 3);
});

/** What stands in his document, letter by letter. */
const inHis = () => pc.log.filter((l) => /^type .* in 1$/.test(l)).map((l) => /^type (.*) in 1$/.exec(l)[1]).join('');
/** On a busy PC their window takes a while to come up after the click, and until then Windows has none in front. */
const slowly = (id, ms) => ((pc.front = 0), setTimeout(() => (pc.front = id), ms));

test('while no window is in front, as theirs is still coming up, not a letter goes astray and he does not give up', async (t) => {
  const b = two(t), text = Array.from({ length: 90 }, (_, i) => `number ${i} of many.`).join(' ');
  const box = { type: 50004, name: 'Text', x: 450, y: 400, w: 800, h: 700, value: '' }, theirBox = { type: 50004, name: 'Theirs', x: 1400, y: 300, w: 200, h: 100, value: 'hello' };
  const uia = { focused: async () => (await sleep(2), pc.front === 1 ? box : pc.front ? theirBox : null) };
  let clicks = 0;
  const hand = setInterval(() => {
    if (pc.front !== 1) return;
    clicks++;
    pc.at = { x: 1400, y: 300 };
    b.input.noteUser({ ...pc.at });
    slowly(2, 50);
  }, 420);
  t.after(() => clearInterval(hand));
  await typeInto({ input: b.input, uia, wish: 'write the numbers' }, text, { signal: new AbortController().signal, notes: [] });
  clearInterval(hand);
  assert.ok(clicks > 1, 'they went to their window in the middle of it');
  assert.equal(inHis(), text);
  assert.ok(!pc.log.some((l) => /^type .* in (?:0|2)$/.test(l)));
});

/** A document in which the letters that are on their way at the moment of a click into theirs arrive nowhere. @param tells whether it says what stands before the cursor */
function leaky(t, b, { was = '', tells = true, late = 0 } = {}) {
  const { typeChunk } = backend, doc = { text: was, lost: 0, sent: 0 };
  t.after(() => (backend.typeChunk = typeChunk));
  backend.typeChunk = (s) => {
    typeChunk(s);
    doc.sent++;
    if (doc.sent % 9 !== 4 || doc.lost > 1) return void (late ? setTimeout(() => (doc.text += s), late) : (doc.text += s));
    doc.text += s.slice(0, doc.lost % 4); // some of them were still in time
    doc.lost++;
    pc.at = { x: 1400, y: 300 };
    b.input.noteUser({ ...pc.at });
    slowly(2, 20);
  };
  b.share.behind = async (n) => (await sleep(1), tells ? { text: pc.front === 1 ? doc.text.slice(-n) : 'hello' } : null);
  return doc;
}

test('letters that were on their way when they clicked into theirs are typed again, and none twice', async (t) => {
  for (const [name, was, text, late] of [
    ['a long one', '', Array.from({ length: 60 }, (_, i) => `number ${i} of many.`).join(' '), 0],
    ['a short one behind what stood there', 'Dear Ann, ', 'thank you for the two books, they came on Monday.', 0],
    ['with lines, and things that are two units long', 'x', 'One 😀 line\nand 😀😀 the next one\n\nand a third one 😀 with more in it, so that it goes on for a while.', 0],
    ['a slow program', '', 'It takes its time with every single letter of this line, and that is no reason to type any of them again.', 120],
  ]) {
    const b = two(t);
    b.theirs();
    const doc = leaky(t, b, { was, late });
    await b.input.type(text, null);
    await sleep(late);
    assert.ok(doc.lost > 0, name);
    assert.equal(doc.text, was + text, name);
    b.share.stop();
  }
});

test('line after line into his document while they click into theirs: every letter is there once, and nothing is given up', async (t) => {
  const b = two(t);
  Object.assign(b.input, { raw: backend });
  const { typeChunk } = backend, doc = { text: 'Notes. ', lost: 0 };
  t.after(() => (backend.typeChunk = typeChunk));
  // The keyboard follows the window that is in front, but a moment later, and what is typed until then arrives nowhere.
  let focus = 1, was = 1, since = 0;
  const follow = setInterval(() => (pc.front !== was && ((was = pc.front), (since = Date.now())), pc.front && Date.now() - since > 25 && (focus = pc.front)), 2);
  t.after(() => clearInterval(follow));
  let sent = 0, clicks = 0;
  const click = () => {
    clicks++;
    pc.at = { x: 1400, y: 300 };
    b.input.noteUser({ ...pc.at });
    slowly(2, 15);
  };
  backend.typeChunk = (text) => {
    typeChunk(text);
    const here = pc.front === 1 && focus === 1, cut = here && ++sent % 14 === 3 ? sent % 4 : text.length; // the click comes while these are on their way
    if (here) doc.text += text.slice(0, cut);
    doc.lost += text.length - (here ? Math.min(cut, text.length) : 0);
    if (here && cut < text.length) click();
  };
  const his = () => ({ type: 50004, name: 'Text', x: 450, y: 400, w: 800, h: 700, ...(doc.text.length > 300 ? { long: true } : { value: doc.text }) });
  const theirBox = { type: 50004, name: '', x: 1400, y: 300, w: 200, h: 100, value: 'hello' };
  const uia = { focused: async () => { const at = focus; return await sleep(6), at === 1 ? his() : theirBox; } };
  b.share.behind = async (n) => { const at = focus; return await sleep(6), { text: at === 1 ? doc.text.slice(-n) : 'hello' }; };
  const hand = setInterval(() => pc.front === 1 && clicks < 20 && click(), 390);
  t.after(() => clearInterval(hand));
  const bob = { input: b.input, uia, wish: 'write the numbers' }, lines = Array.from({ length: 24 }, (_, i) => `number ${2 * i} of many. number ${2 * i + 1} of many. `), notes = [];
  for (const line of lines) await typeInto(bob, line, { signal: new AbortController().signal, notes });
  assert.ok(clicks > 4, `${clicks} clicks`);
  assert.ok(doc.lost > 0, 'some were lost on the way');
  assert.equal(doc.text, `Notes. ${lines.join('')}`);
});

test('a program that does not say what stands there is typed into as ever', async (t) => {
  const b = two(t);
  b.theirs();
  const doc = leaky(t, b, { tells: false }), text = 'x'.repeat(12 * 20);
  await b.input.type(text, null);
  assert.equal(doc.sent, 20);
});

test('a click into theirs just when he takes his window back makes him wait once more, and is no fault of that window', async (t) => {
  const b = two(t), { focusWindow } = backend;
  b.theirs();
  let tries = 0;
  // His window does not come to the front for as long as they are busy in theirs.
  backend.focusWindow = b.share.raw.focusWindow = (id) => (id === 1 && ++tries < 3 ? (setTimeout(() => b.theirs(), 30), true) : focusWindow(id));
  t.after(() => (backend.focusWindow = b.share.raw.focusWindow = focusWindow));
  await b.input.type('Hello there', null);
  assert.ok(pc.log.includes('type Hello there in 1'), pc.log.join(' | '));
});

test('when he works in a window on their side, a hand there stops him', async (t) => {
  const b = two(t);
  b.input.focusWindow(2);
  pc.at = { x: 1400, y: 300 };
  b.input.noteUser({ ...pc.at });
  assert.equal(b.users.length, 1);
});

test('a program of his that comes up in front of them goes back behind', async (t) => {
  const b = two(t);
  b.theirs();
  pc.windows.push({ id: 9, title: 'New program', exe: 'new', x: 30 });
  await sleep(120);
  pc.front = 9;
  await sleep(200);
  assert.equal(pc.front, 2);
  assert.equal(b.input.foreground(), 9);
});

test('a menu that he has opened himself stays open for the next step', async (t) => {
  const b = two(t);
  b.theirs();
  await b.input.click(400, 500);
  pc.menu = 1;
  b.share.letGo();
  await sleep(700);
  assert.equal(pc.front, 1);
  pc.menu = 0;
  await sleep(200);
  assert.equal(pc.front, 2);
});

test('he goes to another window of his without taking the keyboard from them', async (t) => {
  const b = two(t);
  pc.windows.push({ id: 5, title: 'Sheet', exe: 'excel', x: 30 });
  b.theirs();
  assert.equal(b.input.focusWindow(5), true);
  assert.equal(pc.front, 2);
  assert.equal(b.input.foregroundTitle(), 'Sheet');
  await b.input.type('12', null);
  assert.ok(pc.log.includes('type 12 in 5'), pc.log.join(' | '));
});

test('with one monitor or switched off, all is as before', async (t) => {
  const b = two(t, { on: false });
  b.theirs();
  assert.equal(b.users.length, 2);
  assert.equal(b.input.foreground(), 2);
  await b.input.click(400, 500);
  assert.deepEqual(pc.at, { x: 400, y: 500 });
});
