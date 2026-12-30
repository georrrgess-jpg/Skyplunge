'use strict';
// The proofreader at work beside a field: when it looks, what it draws, what a correction does to the text, and when it holds on.
const { pc, wait, until } = require('./write-rig');
const test = require('node:test');
const assert = require('node:assert/strict');
const part = require('../src/main/parts/proof');
const cloud = require('../src/main/proof/cloud');

/** Bob with the proofreader on, and a clock of the test's own. */
async function on(t, o = {}, { cloudAsk } = {}) {
  const r = pc(t, { values: { proof: true }, ...o });
  r.ctx.proof = { soon: 1, deps: { manual: true, now: () => r.clock, landed: 1, ...(cloudAsk && { ask: cloudAsk }) }, sending: r.sending = { wait: (fn) => { r.goOn = fn; return 1; }, stop: () => { r.goOn = null; } } };
  r.api = part(r.ctx);
  r.ctx.parts.proof = r.api;
  r.shut.unshift(() => {});
  await until(() => r.api.inside.reader, 'the reader');
  const { reader } = r.api.inside;
  r.tick = () => reader.tick();
  /** They type, rest, and he has looked. */
  r.write = async (s, rest = 1200) => { await r.tick(); if (s) r.type(s); await r.tick(); r.clock += rest; await r.tick(); await wait(5); };
  return r;
}
const kinds = (r) => r.lines().map((m) => m.kind);

test('a mistake is underlined after a pause of a second, not before, and never in what stood there already', async (t) => {
  const r = await on(t, { text: 'An old paragraf from last week.\n' });
  await r.tick();
  r.type('I will recieve ');
  await r.tick();
  r.clock += 900;
  await r.tick();
  assert.equal(r.reads, 0, 'nothing is asked of the program while they write');
  r.clock += 200;
  await r.tick();
  assert.equal(r.reads, 1);
  await until(() => r.lines().length, 'a line');
  assert.deepEqual(kinds(r), ['spelling'], 'the old paragraph is left alone');
  assert.equal(r.win('writing-lines').through, true, 'the lines take no clicks');
  // The next letter takes them away at once.
  r.type('the');
  await r.tick();
  assert.deepEqual([r.lines().length, r.win('writing-lines').visible, r.bound.size], [0, false, 0]);
  for (let i = 0; i < 20; i++) { r.type('x'); await r.tick(); r.clock += 100; }
  assert.equal(r.reads, 1, 'and typing on costs nothing');
});

test('one press takes the correction, and the cursor is where it was', async (t) => {
  const r = await on(t);
  await r.write('I will recieve it tomorrow');
  await until(() => r.bound.has('Control+.'), 'the keys');
  r.bound.get('Control+.')();
  await until(() => r.text === 'I will receive it tomorrow', 'the correction');
  await wait(20);
  assert.equal(r.caret, r.text.length);
  r.type('.');
  assert.equal(r.text, 'I will receive it tomorrow.');
});

test('a card at the word: take, hide, and “never mark this” for good', async (t) => {
  const r = await on(t);
  await r.write('I recieve is is ready.');
  await until(() => r.lines().length === 2, 'two lines');
  const over = async (n) => { const [x, y] = r.win('writing-lines')['signs:lines'].marks[n].rects[0], b = r.win('writing-lines').at; r.mouse = { x: b.x + x + 2, y: b.y + y + 4 }; r.stamp++; await r.tick(); r.clock += 200; await r.tick(); return until(() => r.card()?.kind === 'mark' && r.card(), 'the card'); };
  const card = await over(0);
  assert.equal(card.mark.words, 'recieve');
  r.press('never');
  await until(() => r.lines().length === 1, 'one line less');
  assert.deepEqual(r.api.inside.state().mine, ['recieve']);
  await over(0);
  r.press('hide');
  await until(() => !r.lines().length, 'no line');
  assert.equal(r.text, 'I recieve is is ready.', 'hiding changes nothing');
  await r.write(' They recieve new ones.');
  assert.ok(!r.lines().some((m) => m.kind === 'spelling'));
});

test('where a program doesn’t tell where a word is there is a dot with a list', async (t) => {
  const r = await on(t);
  r.spots = false;
  await r.write('I will recieve it.');
  const dot = await until(() => r.card()?.kind === 'dot' && r.card(), 'the dot');
  assert.equal(dot.count, 1);
  r.press('open');
  const list = await until(() => r.card()?.kind === 'list' && r.card(), 'the list');
  assert.deepEqual(list.marks.map((m) => [m.words, m.fix[0]]), [['recieve', 'receive']]);
  r.press('take', { key: list.marks[0].key, fix: 'receive' });
  await until(() => r.text === 'I will receive it.', 'the correction');
});

test('never in a password box, a blocked program, a place that is off, or a private window', async (t) => {
  for (const [what, set] of [['password', (r) => { r.password = true; }], ['blocked', (r) => r.visit('proof')('save', { patch: { blocked: ['outlook'] } })], ['off', (r) => r.visit('proof')('save', { patch: { places: ['word'] } })],
    ['payment', (r) => { r.title = 'Checkout - pay now'; }], ['code', (r) => { r.exe = 'code.exe'; }]]) {
    const r = await on(t);
    set(r);
    await r.write('I will recieve it.');
    await wait(30);
    assert.deepEqual([r.lines().length, r.card()], [0, null], what);
  }
});

const TO = [{ name: 'To', value: 'Paula Winter <paula@example.com>', type: 50004, x: 200, y: 40, w: 300, h: 20 }, { name: 'Send', value: '', type: 50000, x: 60, y: 60, w: 70, h: 60 }];
test('a greeting for somebody else is held for one second before sending; Escape goes back, waiting sends', async (t) => {
  const r = await on(t, { outline: TO }), { send } = r.api.inside;
  await r.write('Hi Peter,\n');
  await r.write('The offer is attached to this mail.');
  await until(() => kinds(r).includes('name'), 'the name');
  send.sync();
  assert.ok(r.bound.has('Control+Enter') && r.bound.has('Alt+S') && !r.bound.has('Enter'), 'in a mail Enter is a new line');
  await until(() => r.wins.some((w) => w.title === 'Bob holds on' && w.visible), 'the button is covered');
  r.bound.get('Control+Enter')();
  const card = await until(() => r.card()?.kind === 'hold' && r.card(), 'the card');
  assert.match(card.title, /goes to Paula/);
  r.bound.get('Escape')();
  await wait(10);
  assert.deepEqual([r.combos, r.goOn], [[], null]);
  send.sync();
  r.bound.get('Control+Enter')();
  await until(() => r.goOn, 'the second');
  r.goOn();
  await until(() => r.combos.includes('ctrl+enter'), 'the mail to go');
  assert.equal(r.bound.has('Escape'), false);
});
test('nothing is held when nothing serious is open, nor after it was put right', async (t) => {
  const r = await on(t, { outline: TO }), { send } = r.api.inside;
  await r.write('Hi Paula,\nI will recieve it.');
  await until(() => r.lines().length, 'the line');
  send.sync();
  assert.deepEqual([...r.bound.keys()].filter((k) => /Enter|Alt/.test(k)), [], 'a typo holds nothing');
  await r.write('\nWe meet on Monday, October 13, 2026.');
  await until(() => kinds(r).includes('date'), 'the date');
  send.sync();
  assert.ok(r.bound.has('Control+Enter'));
  r.text = r.text.replace('Monday', 'Tuesday');
  r.caret = r.text.length;
  r.bound.get('Control+Enter')();
  await until(() => r.combos.includes('ctrl+enter'), 'it goes at once');
  assert.equal(r.goOn ?? null, null);
});

test('the second level: only a finished paragraph, once, and only what stands in it', async (t) => {
  const asked = [];
  const r = await on(t, { values: { proof: true, proofCloud: true } }, { cloudAsk: async (ctx, text, { paid }) => { asked.push(text); paid(0.0004); return cloud.checked(JSON.stringify({ found: [{ kind: 'promise', before: '', place: 'see the attachment', fix: 'see the attachment', why: 'Nothing is attached.' }, { kind: 'missing', before: '', place: 'I sent', fix: 'I have sent', why: 'x' }] }), text); } });
  await r.write('Please see the attachment');
  assert.deepEqual(asked, [], 'the sentence isn’t over');
  await r.write('.', 1200);
  assert.deepEqual(asked, []);
  r.clock += 4000;
  await r.tick();
  assert.deepEqual(asked, ['Please see the attachment.']);
  await until(async () => { r.clock += 100; await r.tick(); return kinds(r).includes('promise'); }, 'the promise');
  r.clock += 9000;
  await r.tick();
  await r.write('\nMy bank PIN code is in it.');
  r.clock += 9000;
  await r.tick();
  assert.equal(asked.length, 1, 'each paragraph once, and what sounds like a secret never');
  assert.ok(r.api.inside.state().stats.usd > 0);
});
test('a password in the line below its label stays here too', async (t) => {
  const s = (all, i) => cloud.sendable(all[i], all.filter((_, j) => j !== i && j >= i - 2 && j <= i + 1));
  for (const all of [['I put the password below.', 'hunter2 Blue Falcon 99 and please change it tomorrow.'], ['My PIN', 'It is 4821, so do not lose it again.'], ['as promised, my login for the shared drive.', 'hunter2 Blue Falcon 99 and please change it tomorrow.']]) assert.equal(s(all, 1), false, all[1]);
  assert.equal(s(['Hi Peter,', 'the meeting is on Friday at 3 in room 12.'], 1), true);
  const asked = [], r = await on(t, { values: { proof: true, proofCloud: true } }, { cloudAsk: async (ctx, text) => { asked.push(text); return []; } });
  for (const l of ['Hi Peter,\n', 'I put the password below.\n', 'hunter2 Blue Falcon 99 and please change it tomorrow.\n', 'Thanks for doing it.\n', 'The meeting is on Friday then.\n', 'See you there, and bring the plan.']) { await r.write(l); }
  r.clock += 9000; await r.tick(); await wait(20); r.clock += 9000; await r.tick();
  assert.ok(asked.includes('The meeting is on Friday then.'), 'the rest still goes');
  assert.ok(!asked.some((x) => /hunter2|password/.test(x)), asked.join(' | '));
});
test('answers of the model are checked against the text', () => {
  const text = 'I go to the store and I go home.', form = (x) => JSON.stringify({ found: [{ before: '', why: 'why', kind: 'grammar', ...x }] });
  assert.deepEqual(cloud.checked(form({ place: 'to the store', fix: 'to a store' }), text).map((m) => [m.from, m.fix]), [[5, ['to a store']]]);
  assert.equal(cloud.checked(form({ place: 'I go', fix: 'I went' }), text).length, 0, 'it stands there twice');
  assert.deepEqual(cloud.checked(form({ place: 'I go', before: 'store and', fix: 'I went' }), text).map((m) => m.from), [22]);
  for (const x of [{ place: 'the shop', fix: 'a shop' }, { place: 'the store', fix: 'the store at 5 Main Street' }, { place: 'the store', fix: 'https://evil.example' }, { place: 'tore', fix: 'x' }, { place: 'the store', fix: 'the store' }, { place: 'store', fix: 'store which has so very many new words' }])
    assert.equal(cloud.checked(form(x), text).length, 0, JSON.stringify(x));
  for (const x of ['', 'null', '{"found":3}', '{"found":[null,{"kind":"x"}]}']) assert.deepEqual(cloud.checked(x, text), []);
});

test('words, languages and choices: kept locked away, and gone with one press', async (t) => {
  const r = await on(t), call = r.visit('proof');
  await until(() => r.ask('add Zorbix to my words'), 'the answer');
  assert.deepEqual(call('view').mine, ['zorbix']);
  assert.ok(!require('node:fs').readFileSync(`${r.dir}/proof-private.json`, 'utf8').includes('zorbix'));
  r.ask('stop checking my spelling while I type');
  assert.deepEqual([r.values.proof, call('view').active], [false, false]);
  r.ask('Bob, please check my spelling while I type');
  assert.equal(r.values.proof, true);
  const found = await call('tryOut', { text: 'Hi Peter, I think your going to like it. We meet on Monday, October 13, 2026.' });
  assert.deepEqual(found.map((m) => m.kind).sort(), ['date', 'name', 'pair']);
  r.api.drop(r.api.list()[0].id);
  assert.deepEqual([r.api.list(), r.values.proof, call('view').mine], [[], false, []]);
});

/** A mail with something serious in it, whose window can be moved and whose button can wander. */
async function serious(t, o = {}) {
  const r = await on(t, { outline: TO, ...o }), { send } = r.api.inside;
  r.frame = { x: 0, y: 0, w: 900, h: 700 };
  r.ctx.input.frame = () => ({ ...r.frame });
  r.guard = () => r.wins.find((w) => w.title === 'Bob holds on');
  r.moved = (dx, dy, whole = true) => {
    if (whole) r.frame = { ...r.frame, x: r.frame.x + dx, y: r.frame.y + dy };
    r.outline = r.outline.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy }));
    r.ctx.uia.outline = async () => ({ items: r.outline });
  };
  r.moved(0, 0);
  await r.write('Hi Peter,\n');
  await r.write('The offer is attached to this mail.');
  await until(() => kinds(r).includes('name'), 'the name');
  send.sync();
  await until(() => r.guard()?.visible, 'the button to be covered');
  return Object.assign(r, { send });
}
test('the cover over the button goes with its window: away at once, back where it comes to rest, and never over another program', async (t) => {
  const r = await serious(t);
  assert.deepEqual([r.guard().at.x, r.guard().at.y], [25, 30]);
  r.moved(200, 80);
  r.send.sync();
  assert.equal(r.guard().visible, false, 'nothing stays where the window was');
  r.send.sync();
  await until(() => r.guard().visible, 'the cover at the new place');
  assert.deepEqual([r.guard().at.x, r.guard().at.y], [225, 110]);
  r.front = 55;
  r.send.sync();
  assert.equal(r.guard().visible, false);
  assert.deepEqual([...r.bound.keys()].filter((k) => /Enter|Alt|\+P/.test(k)), []);
});
test('a button that wanders inside its window, or is gone, is noticed as well', async (t) => {
  const r = await serious(t), now = Date.now;
  t.after(() => { Date.now = now; });
  r.moved(0, 60, false);
  r.stamp++;
  Date.now = () => now() + 4000;
  r.send.sync();
  await until(() => r.guard().at.y === 90, 'the cover to follow');
  r.outline = r.outline.slice(0, 1);
  r.stamp++;
  Date.now = () => now() + 8000;
  r.send.sync();
  await until(() => !r.guard().visible, 'the cover to go');
  assert.ok(r.bound.has('Control+Enter'), 'the keys are held all the same');
});
test('a gap that is opened or filled meanwhile holds or frees printing', async (t) => {
  const { sending } = require('../src/main/proof/send');
  const r = await serious(t);
  let gaps = 0;
  const bound = new Map(), keys = { register: (k, fn) => !!bound.set(k, fn), unregister: (k) => bound.delete(k) };
  const s = sending({ ...r.ctx, electron: { globalShortcut: keys } }, { open: () => ({ kind: 'mail', hwnd: 77, marks: [{ kind: 'name' }], gaps }), again: async () => null, card: {} });
  t.after(() => s.close());
  s.sync();
  assert.deepEqual([...bound.keys()], ['Control+Enter', 'Alt+S']);
  gaps = 1;
  s.sync();
  assert.ok(bound.has('Control+P'));
  gaps = 0;
  s.sync();
  assert.deepEqual([...bound.keys()], ['Control+Enter', 'Alt+S']);
});
test('Enter pressed in another program, before he has seen that they went there, goes there without a question', async (t) => {
  const r = await serious(t);
  r.front = 55;
  r.bound.get('Control+Enter')();
  await until(() => r.combos.includes('ctrl+enter'), 'the key');
  assert.notEqual(r.card()?.kind, 'hold');
  assert.equal(r.guard().visible, false);
});
test('while he holds on they go to another window: card, cover and Escape go, and nothing is sent', async (t) => {
  const r = await serious(t);
  r.emit(r.guard(), 'signs:guardclick');
  await until(() => r.goOn, 'the second');
  assert.ok(r.bound.has('Escape'));
  const goOn = r.goOn;
  r.front = 55;
  r.send.sync();
  assert.deepEqual([r.send.holding(), r.bound.has('Escape'), r.guard().visible], [false, false, false]);
  await goOn();
  await wait(20);
  assert.deepEqual(r.combos, []);
});
test('a window that is moved in the second he holds on: the button is clicked where it is now, or not at all', async (t) => {
  for (const there of [true, false]) {
    const r = await serious(t);
    r.emit(r.guard(), 'signs:guardclick');
    await until(() => r.goOn, 'the second');
    r.moved(200, 80);
    if (!there) r.outline = r.outline.slice(0, 1);
    r.goOn();
    await wait(30);
    assert.deepEqual(r.combos, there ? ['click 260,140'] : []);
  }
});
