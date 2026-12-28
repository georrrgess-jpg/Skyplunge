'use strict';
// Closing what is meant, being sure that it is gone, and clicks that are aimed a little beside a thing.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS } = require('./aim-rig');
const { sleep } = require('./rig');
const { sort, isCloser } = require('../src/main/outline');
const { plan } = require('../src/main/local');
const { named, wantsOut } = require('../src/main/marksman');
const { BUTTON, EDIT, PAGE, WORDS } = KINDS;
const TAB = 50019;

/** The window of the rig can be closed. `stubborn` takes no notice of being asked, `asks` puts a question up. */
function closable(r, { stubborn = false, asks = false, x = { x: 977, y: 15, w: 46, h: 30 } } = {}) {
  const { input } = r, gone = (id) => (input.windows = input.windows.filter((w) => w.id !== id));
  input.closed = [];
  input.closeWindow = (id) => {
    input.closed.push(id);
    if (asks) r.things = [...r.things, el(BUTTON, 'Save', 300, 300, { front: true }), el(BUTTON, "Don't save", 400, 300, { front: true }), el(BUTTON, 'Cancel', 500, 300, { front: true })];
    else if (!stubborn) setTimeout(() => gone(id), 40);
    return true;
  };
  const on = (p) => !!x && Math.abs(p.x - x.x) <= x.w / 2 && Math.abs(p.y - x.y) <= x.h / 2;
  input.closeSpot = () => x;
  input.closerAt = (px, py) => (on({ x: px, y: py }) ? 1 : 0);
  const { click } = input;
  input.click = async (px, py, o) => (on({ x: px, y: py }) ? (r.log.push('the X'), void gone(1)) : click(px, py, o));
  return r;
}
const heard = async (r, text) => {
  r.talk.submit(text);
  await sleep(20);
  for (let i = 0; i < 700 && (r.agent.running || r.talk.acting || r.talk.state === 'acting' || (!r.captions.length && !r.requests.length)); i++) await sleep(5);
  await sleep(30);
};

test('"press close" takes what lies on top, and leaves the window alone', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), el(BUTTON, 'Save', 200, 50)]));
  const box = [el(BUTTON, 'Close', 640, 200, { w: 20, h: 20, front: true }), el(BUTTON, 'Close', 500, 400, { w: 90, h: 30, front: true })];
  box.forEach((b) => (b.onClick = () => (r.things = r.things.filter((x) => !box.includes(x)))));
  r.things = [...r.things, ...box];
  await heard(r, 'press close on my screen');
  assert.deepEqual([r.log, r.input.closed, r.input.windows.length], [['left Close'], [], 1]);
  assert.equal(r.things.length, 2);
  assert.equal(r.requests.length, 0, 'it takes no model');
});

test('with nothing on top, it is the window that goes, without aiming at anything', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), el(BUTTON, 'Save', 200, 50)]));
  await heard(r, 'press close');
  assert.deepEqual([r.log, r.input.closed, r.input.windows], [[], [1], []]);
  assert.equal(r.requests.length, 0);
});

test('a box that is too slow to say what is in it closes all the same, and any other window is left to the model', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]));
  Object.assign(r.agent.uia, { outline: async () => null, seen: null });
  r.input.isBox = () => true;
  await heard(r, 'press close on my screen');
  assert.deepEqual([r.log, r.input.closed, r.input.windows], [[], [1], []]);
  assert.equal(r.requests.length, 0);
  const s = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]));
  Object.assign(s.agent.uia, { outline: async () => null, seen: null });
  s.input.isBox = () => false;
  s.script.push({ text: 'done I can’t see where it is.\n' });
  await heard(s, 'press close on my screen');
  assert.deepEqual([s.input.closed, s.input.windows.length], [[], 1]);
  assert.match(JSON.stringify(s.requests[0].input), /does not tell what is in it/);
});

test('"press close" and then "close the application", in one go', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]));
  const box = el(BUTTON, 'Close', 500, 400, { front: true, onClick: () => (r.things = r.things.filter((x) => x !== box)) });
  r.things = [...r.things, box];
  await heard(r, 'press close on my screen and then close the application');
  assert.deepEqual([r.log, r.input.closed, r.input.windows], [['left Close'], [1], []]);
  assert.equal(r.requests.length, 0);
});

test('a window that takes no notice gets a real click on its X, and one that stays is never called closed', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]), { stubborn: true });
  await heard(r, 'close the application');
  assert.deepEqual([r.log, r.input.windows], [['the X'], []]);
  const s = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]), { stubborn: true, x: null });
  s.script.push({ text: 'done It would not close.\n' });
  await heard(s, 'close the application');
  assert.equal(s.input.windows.length, 1);
  assert.ok(!s.captions.some((c) => /^closed/i.test(c)), s.captions.join(' | '));
  assert.match(JSON.stringify(s.requests[0].input), /did not close/);
});

test('the X of a window that lies over it is not clicked instead', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]), { stubborn: true });
  r.script.push({ text: 'done It would not close.\n' });
  const { closerAt } = r.input;
  r.input.closerAt = (...p) => (closerAt(...p) ? 5 : 0); // another program has come up right there
  await heard(r, 'close the application');
  assert.ok(!r.log.includes('the X'), r.log.join());
  assert.equal(r.input.windows.length, 1);
});

test('a question about unsaved work is told, and never answered by itself', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Open', 200, 50)]), { asks: true });
  await heard(r, 'close the application');
  assert.deepEqual([r.log, r.input.windows.length], [[], 1]);
  assert.match(r.captions.at(-1), /still open/);
  const s = closable(await desk(t, [el(BUTTON, 'Open', 200, 50)]), { asks: true });
  assert.match(await s.run('close App'), /not closed yet: it asks something first .*Save/);
  assert.deepEqual(s.log, []);
});

test('the model closes a window by name, and is told when there is none', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)]));
  assert.match(await r.run('close Spotify'), /no open window is called .*Spotify.*open are .*App/);
  assert.match(await r.run('close window'), /App.* is closed/);
  assert.deepEqual([r.input.closed, r.input.windows], [[1], []]);
});

test('"press Close" from the model never closes the whole window by accident', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), el(BUTTON, 'Save', 200, 50)]));
  assert.match(await r.run('press Close'), /close window/);
  assert.deepEqual([r.log, r.input.closed], [[], []]);
  await r.run('press Close | Save');
  assert.deepEqual(r.log, ['left Save'], 'its other wordings still count');
});

test('a press on close that did nothing is made once more, and then said to have failed', async (t) => {
  let times = 0;
  const r = closable(await desk(t, [el(BUTTON, 'Close', 500, 300, { onClick: () => ++times === 2 && (r.things = []) })]));
  r.views.push('a');
  await heard(r, 'press close');
  assert.equal(times, 2);
  assert.equal(r.requests.length, 0);
  const s = closable(await desk(t, [el(BUTTON, 'Close', 500, 300)]));
  s.views.push('a');
  s.script.push({ text: 'done I could not.\n' });
  await heard(s, 'press close');
  assert.deepEqual(s.log, ['left Close', 'left Close']);
  assert.match(JSON.stringify(s.requests[0].input), /still there/);
});

test('a click beside a small thing lands on it', async (t) => {
  const icon = (name, x, y, more) => el(BUTTON, name, x, y, { w: 18, h: 18, ...more });
  const r = await desk(t, [icon('Bold', 300, 200), icon('Italic', 324, 200), icon('', 700, 300), icon('Pin', 800, 100), el(EDIT, 'Text', 300, 350, { w: 400, h: 120, value: '' })]);
  await r.run('click 312 200 Italic');
  await r.run('click 320 200 Bold');
  await r.run('click 288 214 Bold');
  await r.run('click 713 300 the gear');
  await r.run('click 802 104 Pin');
  await r.run('click 480 330 writing area');
  assert.deepEqual(r.log, ['left Italic', 'left Bold', 'left Bold', 'left ', 'left Pin', 'left Text']);
});

test('nothing is made up: far off, or beside something with another name, the click goes where it was aimed', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Delete', 300, 200, { w: 18, h: 18 }), el(BUTTON, 'Play', 600, 200, { w: 18, h: 18 }), el(BUTTON, 'Guardar', 800, 200, { w: 40, h: 20 })]);
  await r.run('click 312 200 Share');
  await r.run('click 700 200 Play');
  await r.run('click 795 200 Save');
  assert.deepEqual(r.log, ['left undefined', 'left undefined', 'left Guardar']);
});

test('a click on or near the X of a window closes it, and one meant for something else does not', async (t) => {
  for (const at of ['980 12', '945 20', '970 50']) {
    const r = closable(await desk(t, [el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), el(BUTTON, 'Maximize', 931, 15, { w: 46, h: 30 })]));
    assert.match(await r.run(`click ${at} Close`), /App.* is closed/);
    assert.deepEqual([r.log, r.input.closed], [[], [1]], at);
  }
  const s = closable(await desk(t, [el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), el(BUTTON, 'Settings', 930, 40, { w: 20, h: 20 })]));
  await s.run('click 965 20 Settings');
  assert.deepEqual([s.log, s.input.closed], [['left Settings'], []]);
  assert.match(await s.run('click 975 15 Share'), /window's own X/);
  assert.deepEqual(s.input.closed, []);
  // The X of a dialog that is nearer goes first.
  const u = closable(await desk(t, [el(BUTTON, 'Close', 900, 60, { w: 16, h: 16, front: true })]));
  await u.run('click 912 64 X');
  assert.deepEqual([u.log, u.input.closed], [['left Close'], []]);
});

test('the X of each tab is not taken for a way out of the page', () => {
  const tabs = [0, 1, 2].flatMap((i) => [{ ...el(TAB, `Page ${i}`, 120 + i * 200, 20, { w: 190, h: 34 }) }, { ...el(BUTTON, 'Close', 200 + i * 200, 20, { w: 16, h: 16 }) }]);
  const own = el(BUTTON, 'Close', 977, 15, { w: 46, h: 30 }), page = el(PAGE, 'Shop', 500, 540, { w: 1000, h: 920 }), x = el(BUTTON, '×', 700, 300, { w: 20, h: 20 });
  const o = sort([...tabs, own, page, x], { box: { x: 0, y: 0, width: 1000, height: 1000, scale: 1 }, browser: true });
  assert.deepEqual(o.items.filter((r) => isCloser(r.name)).map((r) => r.name), ['×']);
  assert.equal(o.shutter.x, 977);
  // An X that a program has drawn into its own corner is a thing of its own.
  assert.equal(sort([el(BUTTON, 'Close', 950, 30, { w: 24, h: 24 })], { box: { x: 0, y: 0, width: 1000, height: 1000, scale: 1 } }).items.length, 1);
});

test('what people say to close something', () => {
  const env = { findApp: () => null, findWindow: () => null };
  const what = (text) => plan(text, env).steps.map((s) => (s.kind === 'dismiss' ? (s.own ? 'top or window' : 'top') : s.combo));
  for (const t of ['press close', 'Press close on my screen.', 'click the X', 'hit the close button', 'press the x in the top right corner', 'click x']) assert.deepEqual(what(t), ['top or window'], t);
  for (const t of ['close the popup', 'close this dialog', 'dismiss that notification', 'click close on the popup']) assert.deepEqual(what(t), ['top'], t);
  for (const t of ['close the application', 'close the app', 'exit the program', 'close the window', 'quit this application', 'close the application window']) assert.deepEqual(what(t), ['alt+f4'], t);
  for (const t of ['press x', 'press close tab', 'close the box of chocolates', 'press the x key']) assert.ok(!what(t).some((s) => /top|f4/.test(s)), t);
});

test('names that mean the same, and those that do not', () => {
  for (const n of ['Close', '×', '✕', 'X', 'Close dialog', 'Dismiss', 'Close (Esc)', 'Close this window']) assert.ok(isCloser(n), n);
  for (const n of ['Close tab', 'Close all', 'Closed captions', 'Exit', 'Cancel', 'Disclose']) assert.ok(!isCloser(n), n);
  assert.ok(wantsOut('the X of the dialog') && wantsOut('Close Notepad') && !wantsOut('close tab') && !wantsOut('Closed captions'));
  assert.deepEqual([named('Save button', 'Save'), named('Save', 'Save as'), named('Save', "Guardar"), named('Save', 'Ayuda'), named('X', 'Close')], [2, 1, 2, 0, 2]);
});

test('a window that has only just opened is waited for, and the one that lies there counts, not the one with the keyboard', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Bold', 300, 200, { w: 18, h: 18 })]);
  r.took.outline = 700;
  r.uia.at = async () => null; // nothing yet
  await r.run('click 312 200 Bold');
  assert.deepEqual(r.log, ['left Bold']);
  const s = await desk(t, [el(BUTTON, 'Bold', 300, 200, { w: 18, h: 18 })]);
  s.input.windows = [{ id: 5, title: 'Other', exe: 'other', front: true }, { id: 1, title: 'App', exe: 'app' }];
  s.input.windowAt = () => 1;
  const asked = [], { outline } = s.uia;
  s.uia.outline = (id, o) => (asked.push(id), outline.call(s.uia, id, o));
  await s.run('click 312 200 Bold');
  assert.deepEqual(s.log, ['left Bold']);
  assert.ok(asked.includes(1));
});

test('while a browser is still getting a page ready, its address does not pass for the page', async (t) => {
  const r = await desk(t, []);
  r.input.windows = [{ id: 1, title: 'Long read - Google Chrome', exe: 'chrome', front: true }];
  let asked = 0;
  r.uia.text = async (id, { page }) => (!page ? 'example.org/article.html' : ++asked > 4 ? 'The words of the page.' : '');
  assert.match(await r.run('read'), /The words of the page\./);
});

test('whoever wants to be asked about everything is asked once', async (t) => {
  const r = closable(await desk(t, [el(BUTTON, 'Save', 200, 50)], { approval: 'always' }));
  const box = el(BUTTON, 'Close', 500, 400, { front: true, onClick: () => (r.things = r.things.filter((x) => x !== box)) });
  r.things = [...r.things, box];
  r.talk.on('approval', (a) => a && setTimeout(() => r.agent.answer(true), 5));
  await heard(r, 'press close');
  for (let i = 0; i < 200 && !r.log.length; i++) await sleep(5);
  assert.deepEqual([r.log, r.questions.length, r.input.windows.length], [['left Close'], 1, 1]);
});
