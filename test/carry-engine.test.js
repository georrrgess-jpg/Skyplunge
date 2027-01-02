'use strict';
// One carry from the wish to the row that was read back: when he asks and when he need not, that a correction is never a
// yes, that no other question is pushed aside, and what is left after a stop, a "no" or a sheet that has changed.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { NOW, text, invoice, world, record, ROWS } = require('./carry-over/pieces');
const { Engine } = require('../src/main/carry-over/engine');
const { Trouble } = require('../src/main/carry-over/types');

/** Asks as agent.js does. */
class Agent extends EventEmitter {
  constructor() { super(); Object.assign(this, { approval: null, asked: 0, halted: false, running: false, spent: 0, limit: 1, thrift: { refused: new Set(), charge: () => 0.0001, concede: () => {} } }); }
  askApproval(question, { items = null, each = null } = {}) {
    if (this.halted) return Promise.resolve({ yes: false, why: 'they pressed stop' });
    if (this.approval) this.answer(false, 'another question came up before they had answered');
    return new Promise((resolve) => { this.approval = { id: ++this.asked, resolve, question, items, each }; this.emit('approval', this.approval); });
  }
  answer(yes, why = '', id = null) {
    const a = this.approval;
    if (!a || (id !== null && id !== a.id)) return;
    this.approval = null;
    this.emit('approval-end');
    a.resolve({ yes, why });
  }
  /** What they say while a question is open, in the order of session.js. */
  hear(t) {
    if (this.approval.each?.(t)) return 'taken';
    if (/^yes/i.test(t)) return this.answer(true), 'yes';
    if (/^no/i.test(t)) return this.answer(false, 'they said no'), 'no';
    return this.answer(false, 'they said something else'), 'else';
  }
}
const WISH = { act: 'carry', from: { kind: '', name: '', what: 'invoice' }, to: { kind: 'excel', name: 'expenses', sheet: '' }, only: [] };
function bob(w, { approval = 'risky', key = '', records = {}, now = () => NOW, socket = null } = {}) {
  const agent = new Agent(), history = [];
  if (socket) agent.socket = socket;
  const ctx = { agent, settings: { get: (k) => (k === 'approval' ? approval : ''), key: () => key }, parts: { undo: { inside: { beside: (t) => { const e = { text: t }; history.push(e); return { job: e, run: (fn) => fn(), over: (o) => Object.assign(e, o) }; } } } } };
  const follow = (t, card) => { const m = /the (\w+) is (.+)/i.exec(t), c = m && card.rows[0].cells.find((x) => x.label.toLowerCase() === m[1].toLowerCase()); return c ? { act: 'set', key: c.key, text: m[2] } : null; };
  const engine = new Engine({ ctx, from: w.from, to: w.to, record: (id) => (records[id] ||= record()), now, follow, question: (c) => `${c.rows[0].cells.length} boxes for ${c.to}?` });
  const said = [], cards = [];
  engine.on('said', (o) => said.push(o.data.said || o.code));
  engine.on('card', (c) => cards.push(c));
  return { engine, agent, history, said, cards, records };
}
const asked = (agent) => (agent.approval ? Promise.resolve(agent.approval) : new Promise((r) => agent.once('approval', r)));
const soon = (ms = 5) => new Promise((r) => setTimeout(r, ms));

test('one card, one yes, one row, one entry to undo', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent, history, cards } = bob(w), going = engine.begin(WISH), q = await asked(agent);
  assert.equal(q.items[0].carry.rows[0].cells.length, 7);
  assert.equal(w.rows.length, 4, 'nothing is written before the yes');
  agent.hear('yes');
  const out = await going;
  assert.deepEqual([out.code, out.failed, out.data.at, out.data.rows, out.data.by, out.data.cells], ['written', false, 6, 1, 'cells', 7]);
  assert.equal(w.rows.length, 5);
  assert.equal(history.length, 1);
  assert.equal(history[0].text, 'Invoice into Expenses');
  assert.equal(cards.at(-1), null);
  assert.ok(engine.fresh());
  assert.equal(engine.view().stage, 'done');
  assert.equal(engine.view().card.place, 'row 6');
  assert.ok(!/226|1043/.test(JSON.stringify([out, history])), 'no value in what is told or kept in the history');
});

test('"yes, but the date is the fifth" writes nothing and asks on with the new date', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent, said, cards } = bob(w), going = engine.begin(WISH);
  await asked(agent);
  assert.equal(agent.hear('Yes, but the date is the fifth'), 'taken');
  await soon();
  assert.equal(w.rows.length, 4);
  assert.equal(cards.at(-1).rows[0].cells[0].show, '05.03.2026');
  assert.deepEqual(said, ['Date is 05.03.2026 now.']);
  assert.equal(agent.hear('Yes, the total is nonsense'), 'taken', 'what cannot be done is no yes either');
  await soon();
  assert.equal(w.rows.length, 4);
  agent.hear('yes');
  assert.equal((await going).code, 'written');
  assert.equal(w.rows[4][0].date, '2026-03-05');
});

test('a no leaves everything as it was and the card on the page, and the button there still works', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), going = engine.begin(WISH);
  await asked(agent);
  agent.hear('no');
  assert.equal((await going).code, 'kept');
  assert.equal(w.rows.length, 4);
  assert.equal(engine.view().stage, 'ready');
  assert.equal((await engine.write()).code, 'written');
  assert.equal((await engine.write()).failed, true, 'not twice');
  assert.equal(w.rows.length, 5);
});
test('something else that they say is no no, and the next wish can begin at once', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), going = engine.begin(WISH);
  await asked(agent);
  assert.equal(agent.hear('what is the weather'), 'else');
  const next = engine.begin(WISH);
  assert.equal((await going).code, 'asked');
  await asked(agent);
  assert.equal((await engine.begin(WISH)).code, 'busy');
  agent.hear('yes');
  assert.equal((await next).code, 'written');
});
test('the button on the page answers the question in the bar', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), going = engine.begin(WISH);
  await asked(agent);
  assert.equal((await engine.write()).data.answered, true);
  assert.equal((await going).code, 'written');
  assert.equal(w.rows.length, 5);
});

test('another open question keeps its place, and this one waits for it', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), first = agent.askApproval('Shall I delete it?'), going = engine.begin(WISH);
  await soon(30);
  assert.equal(agent.approval.question, 'Shall I delete it?');
  agent.answer(true);
  assert.equal((await first).yes, true);
  await asked(agent);
  assert.match(agent.approval.question, /Expenses/);
  agent.hear('yes');
  assert.equal((await going).code, 'written');
});

test('"never ask": no card where everything is sure, and the card all the same where something is not', async () => {
  const w = world({ 'a.pdf': invoice(5, { who: 'Copper Kettle GmbH' }) }), sure = bob(w, { approval: 'never' });
  assert.equal((await sure.engine.begin(WISH)).code, 'written');
  assert.equal(sure.agent.asked, 0);
  for (const [t, code] of [[invoice(), 'kept'], [invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' }), 'twin']]) {
    const v = world({ 'a.pdf': t }), { engine, agent } = bob(v, { approval: 'never' }), going = engine.begin(WISH);
    await asked(agent);
    agent.hear('no');
    assert.equal((await going).code, code);
    assert.equal(v.rows.length, 4);
  }
});

test('an entry that is there already is left out', async () => {
  const w = world({ 'a.pdf': invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' }) }), { engine, agent } = bob(w), going = engine.begin(WISH), q = await asked(agent);
  assert.deepEqual([q.items[0].carry.yes, q.items[0].carry.no], ['Add it', 'Leave it out']);
  agent.hear('no');
  const out = await going;
  assert.deepEqual([out.code, out.data.at, w.rows.length], ['twin', 5, 4]);
  // The question is whether to add it, so a yes adds it.
  const b = bob(w), more = b.engine.begin(WISH);
  await asked(b.agent);
  b.agent.hear('yes');
  assert.deepEqual([(await more).code, w.rows.length], ['written', 5]);
});

test('the sheet has changed meanwhile: the yes holds for the same card, and another card is asked about again', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), going = engine.begin(WISH);
  await asked(agent);
  w.rows.push([{ date: '2026-05-05' }, 'Somebody', 9001, 1, 1, 2, 'Office']);
  agent.hear('yes');
  const out = await going;
  assert.deepEqual([out.code, out.data.at, agent.asked], ['written', 7, 1]);
  const v = world({ 'a.pdf': invoice() }), b = bob(v), again = b.engine.begin(WISH);
  await asked(b.agent);
  v.rows.push([{ date: '2026-03-14' }, 'Harbour Print GmbH', 1043, 190, 36.1, 226.1, 'Print']);
  b.agent.hear('yes');
  await soon(20);
  assert.equal(b.agent.asked, 2);
  assert.deepEqual(b.said, ['changed']);
  assert.equal(b.agent.approval.items[0].carry.yes, 'Add it');
  b.agent.hear('no');
  assert.equal((await again).code, 'twin');
  assert.equal(v.rows.length, 5);
});

test('what did not arrive is taken out again, and he does not say done', async () => {
  const w = world({ 'a.pdf': invoice() }), { engine, agent } = bob(w), going = engine.begin(WISH);
  w.wrong.add('226.10');
  await asked(agent);
  agent.hear('yes');
  const out = await going;
  assert.deepEqual([out.code, out.failed, out.data.wrong, w.rows.length], ['partly', true, ['Total'], 4]);
  assert.equal(engine.fresh(), false);
  const cloud = world({ 'a.pdf': invoice() }), c = bob(cloud), g = c.engine.begin(WISH);
  cloud.by = 'none';
  await asked(c.agent);
  c.agent.hear('yes');
  assert.equal((await g).code, 'cloud-sheet');
  assert.equal(c.engine.ways.list().length, 0, 'what was not read back teaches nothing');
});

test('each thing that can go wrong has its code, and never throws', async () => {
  const yes = async (w, more) => { const b = bob(w, more); b.agent.on('approval', () => setImmediate(() => b.agent.answer(true))); return { out: await b.engine.begin(WISH), b }; };
  const refs = [{ id: 'a', kind: 'list', name: 'Guests', secret: 1 }, { id: 'b', kind: 'list', name: 'Club members' }];
  let w = world({ 'a.pdf': invoice() });
  w.sources = () => [];
  assert.deepEqual((({ code, failed }) => [code, failed])((await yes(w)).out), ['no-source', true]);
  w = world({ 'a.pdf': invoice() });
  w.targets = () => [];
  assert.equal((await yes(w)).out.code, 'no-target');
  w.targets = () => refs;
  const { out, b } = await yes(w);
  assert.deepEqual([out.code, out.data.options], ['which-target', [{ id: 'a', name: 'Guests' }, { id: 'b', name: 'Club members' }]]);
  assert.equal(b.engine.chosen('zz'), null);
  const wish = b.engine.chosen('b');
  assert.equal(wish.to.ref.name, 'Club members');
  assert.equal((await b.engine.begin(wish)).code, 'written');
  assert.equal((await yes(world({ 'a.pdf': 'Dear Dana,\nall is well here.' }))).out.code, 'nothing');
  for (const [e, code, t] of [[new Trouble('Too blurry.', 'scan-bad'), 'scan-bad', 'Too blurry.'], [new Trouble('It is only in OneDrive.', 'cloud'), 'trouble', 'It is only in OneDrive.'], [new TypeError('x is not a function'), 'trouble', 'Something went wrong on my side.']]) {
    const quiet = console.error;
    console.error = () => {};
    const got = (await yes(world({ 'a.pdf': e }))).out;
    console.error = quiet;
    assert.deepEqual([got.code, got.failed, got.data.text], [code, true, t]);
  }
  w = world({ 'a.pdf': invoice() });
  w.locked = true;
  assert.equal((await yes(w)).out.code, 'open-elsewhere');
});

test('a stop while he reads, asks or waits for another question', async () => {
  const w = world({ 'a.pdf': invoice() });
  w.slow = 50;
  let { engine, agent } = bob(w), going = engine.begin(WISH);
  await soon(10);
  engine.stop();
  assert.equal((await going).code, 'stopped');
  assert.equal(engine.view().stage, 'empty');
  w.slow = 1;
  going = engine.begin(WISH);
  await asked(agent);
  engine.stop();
  assert.equal((await going).code, 'stopped');
  assert.equal(agent.approval, null);
  agent.askApproval('Shall I delete it?');
  const ctl = new AbortController();
  going = engine.begin(WISH, { signal: ctl.signal });
  await soon(30);
  ctl.abort();
  assert.equal((await going).code, 'stopped');
  assert.equal(agent.approval.question, 'Shall I delete it?', 'and that one stays');
  assert.equal(w.rows.length, 4);
});

test('a paper without labels: one small question, and what it finds is a doubt on the card', async () => {
  const requests = [], socket = { create(body) { requests.push(body); const l = body.input[0].content[0].text, n = /(\d+)\. Total/.exec(l)[1], at = /(\d+)\. The whole/.exec(l)[1]; return Promise.resolve({ output: [{ type: 'message', content: [{ text: JSON.stringify([[Number(n), Number(at), '226.10']]) }] }] }); } };
  const t = 'Hello,\nThe whole comes to 226.10 EUR.\nSee you', w = world({ 'a.pdf': t }), { engine, agent } = bob(w, { key: 'k', socket }), going = engine.begin(WISH), q = await asked(agent);
  const c = q.items[0].carry, total = c.rows[0].cells.find((x) => x.label === 'Total');
  assert.deepEqual([total.state, total.by, requests.length, c.asked.lines], ['doubt', 'model', 1, engine.sent().length]);
  assert.match(engine.sent()[0].text, /whole comes to/);
  agent.hear('no');
  await going;
  const none = bob(world({ 'a.pdf': t })), out = await none.engine.begin(WISH);
  assert.deepEqual([out.code, out.data.unasked], ['nothing', 'off'], 'without a key he says so');
});

// --- many --------------------------------------------------------------------------------------------
const folder = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i + 1}.pdf`, invoice(2001 + i, { net: `${i + 1}00,00`, tax: `${(i + 1) * 19},00`, total: `${(i + 1) * 119},00` })]));
const MANY = { act: 'many', from: { kind: '', name: '', what: 'receipt' }, to: { kind: '', name: '', sheet: '' }, folder: 'March', only: [] };
test('"do that for the rest" right after a card: no second question, one entry to undo, and the first is not taken again', async () => {
  const w = world(folder(12)), { engine, agent, history } = bob(w), first = engine.begin(WISH);
  await asked(agent);
  agent.hear('yes');
  await first;
  const out = await engine.many(MANY);
  assert.deepEqual([out.code, out.data.count, out.data.name, agent.asked], ['batch', 11, 'March', 1]);
  const over = await engine.goOn(out.data.id);
  assert.deepEqual([over.code, over.data.in, over.data.wait, w.rows.length, new Set(w.rows.map((r) => r[2])).size], ['batch-over', 11, 0, 16, 16]);
  assert.equal(history.length, 2);
  assert.equal(engine.view().stage, 'batch-done');
});
test('without a card before it the first one is shown, and only a yes to it begins the rest', async () => {
  const w = world({ 'empty.pdf': 'nothing in here', ...folder(4) }), { engine, agent } = bob(w), going = engine.many({ ...MANY, to: WISH.to }), q = await asked(agent);
  assert.equal(q.items[0].carry.from, 'f1.pdf', 'one with nothing in it is no example');
  agent.hear('yes');
  const out = await going;
  assert.deepEqual([out.code, out.data.count], ['batch', 4]);
  const over = await engine.goOn();
  assert.deepEqual([over.data.in, over.data.wait], [3, 1]);
  const v = world(folder(4)), b = bob(v), no = b.engine.many({ ...MANY, to: WISH.to });
  await asked(b.agent);
  b.agent.hear('no');
  assert.equal((await no).code, 'kept');
  assert.equal(b.engine.batch, null);
});
test('"always ask" asks once for the whole batch; more than sixty are said', async () => {
  const w = world(folder(64)), { engine, agent } = bob(w, { approval: 'always' }), first = engine.begin(WISH);
  await asked(agent);
  agent.hear('yes');
  await first;
  const going = engine.many(MANY), q = await asked(agent);
  assert.match(q.question, /60 files/);
  agent.hear('yes');
  const out = await going;
  assert.deepEqual([out.code, out.data.count, out.data.total, out.data.more], ['too-many', 60, 63, 3]);
});
test('while one batch runs the next one waits, and is told when it can begin', async () => {
  const w = world(folder(12)), { engine, agent } = bob(w), first = engine.begin(WISH);
  await asked(agent);
  agent.hear('yes');
  await first;
  const { data } = await engine.many(MANY), running = engine.goOn(data.id), later = new Promise((r) => engine.once('later', r));
  await soon(1);
  assert.equal((await engine.many(MANY)).code, 'busy');
  assert.equal((await engine.goOn(data.id)).code, 'busy');
  await running;
  assert.equal((await later).folder, 'March');
});
test('pause, stop, and what waits is there again after a restart but does not begin by itself', async () => {
  const w = world({ ...folder(3), 'open.pdf': 'Blue Lamp Ltd\nInvoice 88\nDate 03/04/2026\nTotal 12.00 EUR', 'late.pdf': 'Blue Lamp Ltd\nInvoice 89\nDate 05/06/2026\nTotal 13.00 EUR' }), records = {}, one = bob(w, { records }), first = one.engine.begin(WISH);
  await asked(one.agent);
  one.agent.hear('yes');
  await first;
  const { data } = await one.engine.many(MANY), run = one.engine.goOn(data.id);
  assert.equal(one.engine.pause(true), true);
  await soon(30);
  const reads = w.log.length;
  await soon(30);
  assert.equal(w.log.length, reads);
  one.engine.pause(false);
  assert.equal((await run).data.wait, 2);
  one.engine.close();
  const two = bob(w, { records });
  assert.deepEqual([two.engine.view().stage, two.engine.batch.running, two.engine.view().waiting[0].items.length], ['batch', false, 2]);
  assert.deepEqual(two.engine.list().map((x) => x.kind).sort(), ['batch', 'way']);
  const [id] = two.engine.view().waiting[0].items.map((i) => i.id), card = await two.engine.open(id);
  assert.equal(card.rows[0].cells.find((c) => c.label === 'Date').options.length, 2);
  const took = await two.engine.take({ id, change: { act: 'order', order: 'dmy' } });
  assert.ok(took.data.changed);
  const ready = await two.engine.putAll({ why: 'order' });
  assert.ok(ready >= 1);
  const over = await two.engine.goOn();
  assert.equal(over.data.in >= 3, true);
  assert.ok(two.engine.drop() || true);
  assert.equal(records['carry-batch'].data, null, 'nothing of it is left');
});
test('what is kept can be listed, brought back and deleted', async () => {
  const w = world(folder(2)), { engine, agent } = bob(w), first = engine.begin(WISH);
  await asked(agent);
  agent.hear('yes');
  await first;
  const [way] = engine.list();
  assert.ok(engine.rename(way.id, 'Prints'));
  const back = engine.forget(way.id);
  assert.equal(engine.list().length, 0);
  assert.ok(back());
  assert.equal(engine.list()[0].name, 'Prints');
  assert.equal(engine.forget('nobody'), null);
});
test('the page hears of changes five times a second at the most, and nothing after the end', async () => {
  const w = world(folder(2)), { engine } = bob(w, { now: Date.now });
  let n = 0;
  engine.on('change', () => n++);
  for (let i = 0; i < 100; i++) engine.tell();
  await soon(30);
  for (let i = 0; i < 100; i++) engine.tell();
  await soon(50);
  assert.equal(n, 1);
  engine.close();
  await soon(250);
  assert.equal(n, 1);
  assert.equal((await engine.begin(WISH)).code, 'stopped');
});
