'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig').rig || require('./rig');
const { Outline } = require('../src/main/outline');
const { onTop } = require('../src/main/aim');
const { boxBy } = require('../src/main/packs/apps');
const { parseLine } = require('../src/main/parser');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, ITEM = 50007, WORDS = 50020, ROW = 50029;
const el = (type, name, x, y, more = {}) => ({ name, type, x, y, w: 80, h: 24, ...more });
const covers = (r, x, y) => Math.abs(r.x - x) <= r.w / 2 && Math.abs(r.y - y) <= r.h / 2;

/** The rig with a window whose contents Windows knows. What comes later in `things` lies on top. */
async function desk(t, things, options) {
  const r = rig(t, options);
  const { uia, input } = r;
  r.things = things;
  r.asked = 0;
  r.did = [];
  input.windows = [{ id: 1, title: 'App', exe: 'app', front: true }];
  input.injectedAt = 0;
  const inView = () => r.things.filter((e) => !e.away);
  uia.outline = async (hwnd) => {
    r.asked++;
    return (uia.seen = new Outline(inView(), { hwnd, onShown: (o) => (uia.numbered = o) }));
  };
  uia.at = async (x, y) => inView().findLast((e) => covers(e, x, y)) || null;
  uia.nameAt = async (x, y) => (await uia.at(x, y))?.name || '';
  uia.find = async (_w, names, { exact } = {}) => {
    const hits = r.things.filter((e) => names.some((n) => (exact ? e.name.toLowerCase() === n.toLowerCase() : e.name.toLowerCase().includes(n.toLowerCase()))));
    return hits.length > 1 ? { many: hits.length, wanted: names[0] } : hits[0] ? { ...hits[0], wanted: names[0] } : null;
  };
  uia.act = async (_w, target, how) => {
    r.did.push(`${how} ${target.name}`);
    const e = r.things.find((x) => x.name === target.name);
    if (how === 'scroll') Object.assign(e, { away: false, y: 300 });
    return r.dead ? '' : how;
  };
  uia.focused = async () => r.things.find((e) => e.focused) || null;
  uia.focusedIsPassword = async () => !!(await uia.focused())?.password;
  input.click = async (x, y, o = {}) => {
    const e = await uia.at(x, y);
    r.log.push(`${o.count === 2 ? 'double' : o.button || 'left'} ${e?.name}`);
    r.things.forEach((k) => (k.focused = k === e && [EDIT, LIST].includes(e.type)));
    if (e?.type === CHECK) e.toggle = e.toggle ? 0 : 1;
    input.injectedAt = Date.now();
    e?.onClick?.();
  };
  const { grab } = r.agent.screen;
  r.agent.screen.grab = async () => ({ ...(await grab()), bounds: { x: 0, y: 0, width: 1000, height: 500 } });
  let all = false;
  const combo = input.combo;
  input.combo = async (k) => {
    if (k.join('+') === 'ctrl+a') all = true;
    if (k.join('+') === 'delete' && all) (await uia.focused()).value = '';
    return combo(k);
  };
  input.type = async (s) => {
    r.log.push(`type ${s}`);
    const e = await uia.focused();
    e.value = (all ? '' : e.value || '') + (e.mangle ? e.mangle(s) : s);
    all = false;
  };
  await r.talk.start();
  /** Runs commands as the model would write them, after it was given the list. */
  r.run = async (...lines) => {
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.talk.submit('please do it');
    await new Promise((f) => setTimeout(f, 30));
    if (!r.agent.approval) await r.idle();
    return JSON.stringify(r.requests.at(-1).input);
  };
  r.number = async () => (await uia.outline(1)).text({ w: 1000, h: 1000, bounds: { x: 0, y: 0, width: 1000, height: 1000 } });
  return r;
}

test('a number and a near name are understood as commands', () => {
  assert.deepEqual(parseLine('press #14'), { op: 'press', id: 14, names: ['#14'], bare: false });
  assert.equal(parseLine('click #14').id, 14);
  assert.equal(parseLine('right #3').how, 'right');
  assert.equal(parseLine('click 14 20 label').x, 14);
  assert.deepEqual(parseLine('set "Time: from": 9:00'), { op: 'set', names: ['Time: from'], text: '9:00', enter: false });
  assert.deepEqual(parseLine('set Search: cats\\n'), { op: 'set', names: ['Search'], text: 'cats', enter: true });
  assert.throws(() => parseLine('set nothing'));
});

test('an item is pressed by its number, without another look when nothing has changed', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Back', 50, 50), el(BUTTON, 'Next', 200, 50)]);
  await r.number();
  await r.run('press #2');
  assert.deepEqual(r.log, ['left Next']);
  assert.equal(r.asked, 1);
});

test('a number follows its row, and is refused when that is no longer certain', async (t) => {
  const row = (name, y) => [el(ROW, name, 300, y, { w: 400 }), el(BUTTON, 'Star it', 600, y)];
  const r = await desk(t, [...row('Anna', 100), ...row('Tom', 140), ...row('Zoe', 180)]);
  await r.number(); // 1 Anna, 2 her button, 3 Tom, 4 his button ...
  const zoe = r.things.slice(4);
  r.things = [...row('Tom', 100), ...row('Zoe', 140)]; // Anna's went, so the rest moved up
  r.input.injectedAt = Date.now() + 5;
  r.uia.nameAt = async () => '';
  await r.run('press #4');
  assert.deepEqual(r.log, ['left Star it']);
  assert.equal((await r.uia.at(600, 100)).name, 'Star it');
  // Now for one whose row is gone. Another button stands in the same place.
  await r.number();
  r.things = row('Eve', 100).concat(row('Zoe', 140));
  r.input.injectedAt = Date.now() + 5;
  const told = await r.run('press #2');
  assert.match(told, /has gone or moved/);
  assert.equal(r.log.length, 1);
  assert.ok(zoe);
});

test('a near name is pressed when there is only one, and the model is told', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Next page', 50, 50), el(BUTTON, 'Help', 200, 50)]);
  const told = await r.run('press next');
  assert.deepEqual(r.log, ['left Next page']);
  assert.match(told, /closest to/);
});

test('when several fit, their numbers are told and can be used at once', async (t) => {
  const r = await desk(t, [el(ROW, 'Anna', 300, 100, { w: 400 }), el(BUTTON, 'Edit', 600, 100), el(ROW, 'Tom', 300, 140, { w: 400 }), el(BUTTON, 'Edit', 600, 140)]);
  const told = await r.run('press Edit');
  assert.match(told, /2 things fit/);
  assert.match(told, /#4 Edit \(beside \\\\?"Tom/);
  assert.deepEqual(r.log, []);
  await r.run('press #4');
  assert.deepEqual(r.log, ['left Edit']);
});

test('what is not there is answered with what is', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Send later', 50, 50), el(BUTTON, 'Help', 200, 50)]);
  const told = await r.run('press Send message');
  assert.match(told, /nothing called .*Send message.* was found by name; there is #1 Send later/);
});

test('what is further down is scrolled to first', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Top', 50, 50), el(BUTTON, 'Imprint', 200, 5000, { away: true })]);
  await r.run('press Imprint');
  assert.deepEqual(r.did, ['scroll Imprint']);
  assert.deepEqual(r.log, ['left Imprint']);
});

test('what is covered is pressed without the mouse, but never without asking first', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Next', 200, 50), el(BUTTON, 'Chat with us', 215, 60, { w: 120, h: 40 })]);
  await r.run('press Next');
  assert.deepEqual(r.log, []);
  assert.deepEqual(r.did, ['press Next']);

  const s = await desk(t, [el(BUTTON, 'Send', 200, 50), el(BUTTON, 'Chat with us', 215, 60, { w: 120, h: 40 })]);
  s.script.push({ text: 'press Send\n' }, { text: 'done ok\n' });
  s.talk.submit('please do it');
  for (let i = 0; i < 200 && !s.questions.length; i++) await new Promise((f) => setTimeout(f, 5));
  assert.match(s.questions[0].question, /Send/);
  assert.deepEqual(s.did, []);
  s.agent.answer(false);
  await s.idle();
  assert.deepEqual([s.did, s.log], [[], []]);

  const u = await desk(t, [el(BUTTON, 'Next', 200, 50), el(BUTTON, 'Chat with us', 215, 60, { w: 120, h: 40 })]);
  u.dead = true;
  assert.match(await u.run('press Next'), /covered by .*Chat with us/);
});

test('only what certainly covers a thing counts', () => {
  const hit = { name: 'Next', x: 100, y: 100, w: 80, h: 30 };
  assert.equal(onTop(hit, null), '');
  assert.equal(onTop(hit, { name: 'Next', type: BUTTON, x: 100, y: 100, w: 80, h: 30 }), '');
  assert.equal(onTop(hit, { name: 'arrow', type: WORDS, x: 110, y: 100, w: 10, h: 10 }), '', 'part of it');
  assert.equal(onTop(hit, { name: 'Page', type: 50030, x: 500, y: 500, w: 1000, h: 1000 }), '', 'it is part of that');
  assert.equal(onTop(hit, { name: 'Cookies', type: BUTTON, x: 130, y: 110, w: 100, h: 40 }), 'Cookies');
});

test('set fills in boxes by name, replaces what is there and checks it', async (t) => {
  const r = await desk(t, [el(EDIT, 'First name', 200, 50, { value: '' }), el(EDIT, 'E-mail address *', 200, 100, { value: 'old@x.com' }), el(EDIT, 'Phone', 200, 150, { value: '', mangle: (s) => `(${s.slice(0, 3)}) ${s.slice(3)}` })]);
  const told = await r.run('set first name: Sam', 'set email: sam@x.com', 'set Phone: 5551234');
  assert.deepEqual(r.things.map((e) => e.value), ['Sam', 'sam@x.com', '(555) 1234']);
  assert.ok(!r.log.slice(0, r.log.indexOf('type Sam')).includes('key ctrl+a'), 'an empty box needs no clearing');
  assert.doesNotMatch(told, /now reads/);
});

test('set says when a box did not take the text', async (t) => {
  const r = await desk(t, [el(EDIT, 'Amount', 200, 50, { value: '', mangle: () => '0' })]);
  assert.match(await r.run('set Amount: many'), /Amount.*now reads .*0.* Check it/);
});

test('set never types a password and never replaces a long text', async (t) => {
  const r = await desk(t, [el(EDIT, 'Password', 200, 50, { password: true }), el(EDIT, 'Message', 200, 100, { value: 'word '.repeat(100) })]);
  assert.match(await r.run('set Password: secret'), /password field/);
  assert.match(await r.run('set Message: hi'), /already holds a long text/);
  assert.ok(!r.log.some((l) => /^type|ctrl\+a/.test(l)), r.log.join());
});

test('set does not type when the cursor went somewhere else', async (t) => {
  const r = await desk(t, [el(EDIT, 'City', 200, 50, { value: '' }), el(EDIT, 'Notes', 200, 150, { value: 'mine' })]);
  const { click } = r.input;
  r.input.click = async (...a) => (await click(...a), r.things.forEach((e) => (e.focused = e.name === 'Notes')));
  r.uia.act = async () => '';
  assert.match(await r.run('set City: Paris'), /cursor did not go into/);
  assert.equal(r.things[1].value, 'mine');
});

test('set ticks checkboxes and picks from drop-downs', async (t) => {
  const r = await desk(t, [el(CHECK, 'Gift wrap', 200, 50, { toggle: 0 }), el(CHECK, 'News', 200, 90, { toggle: 1 }), el(LIST, 'Country', 200, 130, { value: 'France' })]);
  r.things[2].onClick = () => r.things.push(el(ITEM, 'Germany', 200, 160, { front: true, onClick: () => (r.things[2].value = 'Germany') }), el(ITEM, 'Spain', 200, 190, { front: true }));
  const told = await r.run('set gift wrap: on', 'set News: on', 'set Country: germany');
  assert.deepEqual([r.things[0].toggle, r.things[1].toggle, r.things[2].value], [1, 1, 'Germany']);
  assert.match(told, /News.* was already on/);
});

test('a box is found by the label next to it or above it', () => {
  const items = [el(EDIT, '', 300, 100, { w: 200 }), el(EDIT, '', 300, 200, { w: 200 })];
  assert.equal(boxBy(el(WORDS, 'Name', 120, 100), items), items[0]);
  assert.equal(boxBy(el(WORDS, 'Street', 240, 172), items), items[1]);
  assert.equal(boxBy(el(WORDS, 'Far away', 120, 500), items), null);
});

test('list tells what there is, and only what was asked for', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Insert chart', 200, 50), el(BUTTON, 'Print', 400, 50)]);
  const said = () => JSON.stringify(r.requests.at(-1).input);
  await r.run('list');
  assert.match(said(), /1 Insert chart[^]*2 Print/);
  await r.run('list chart');
  assert.match(said(), /1 Insert chart/);
  assert.doesNotMatch(said(), /2 Print/);
});

test('typing follows a click on a text box as soon as the cursor is in it', async (t) => {
  const r = await desk(t, [el(EDIT, 'Search', 200, 50, { value: '' })]);
  const at = {};
  const { click, type } = r.input;
  r.input.click = async (...a) => (await click(...a), (at.click = performance.now()));
  r.input.type = async (s) => ((at.type ??= performance.now()), type(s));
  await r.run('click 200 50 search', 'type cats');
  assert.ok(at.type - at.click < 25, `${at.type - at.click} ms`);
  // A page that is slow to move the cursor is waited for.
  const s = await desk(t, [el(EDIT, 'Search', 200, 50, { value: '' })]);
  const old = s.input.click;
  s.input.click = async (...a) => (await old(...a), (s.things[0].focused = false), s.things.push(el(BUTTON, 'x', 900, 900, { focused: true })), setTimeout(() => ((s.things[0].focused = true), s.things.pop()), 120));
  await s.run('click 200 50 search', 'type cats');
  assert.equal(s.things[0].value, 'cats');
});

test('switching to the window that is in front already takes no time', async (t) => {
  const r = await desk(t, []);
  const at = performance.now();
  await r.agent.bring(1);
  assert.ok(performance.now() - at < 10);
  assert.ok(!r.log.includes('focus 1'));
});

test('switching windows goes on once something in the new one has the cursor', async (t) => {
  const r = await desk(t, [el(EDIT, 'Page', 300, 300, { focused: true })]);
  r.input.windows.push({ id: 2, title: 'Other', exe: 'other', front: false });
  r.input.windowInfo = () => ({ x: 0, y: 0, width: 1000, height: 500, scale: 1 });
  let at = performance.now();
  await r.agent.bring(2);
  assert.ok(performance.now() - at < 45, `${performance.now() - at} ms`);
  r.things[0].type = 50032; // only the window itself, so far
  at = performance.now();
  await r.agent.bring(1);
  assert.ok(performance.now() - at >= 60);
});
