'use strict';
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const { writeXlsx } = require('../src/main/toolkit/sheets');
const { book } = require('../src/main/rules/pages');
const { sample, chosen } = require('../src/main/detective/read');
const { engine, lock } = require('../src/main/detective/engine');
const { local, packet, unpack } = require('../src/main/detective/questions');
const { catalog } = require('../src/main/detective/catalog');
const { Room } = require('../src/main/detective/room');
const part = require('../src/main/parts/detective');

const csv = (s, name = 'private.csv') => ({ kind: 'csv', name, data: Buffer.from(s) });
function open(t, ...files) {
  const db = engine(catalog(files));
  t.after(db.close);
  return { ...db, say: (text) => db.answer(local(db.report, text)) };
}

test('Lookup duplicates block aggregation, unmatched keys remain counted and visible', (t) => {
  const first = csv('Customer ID,Amount\nA,10\nB,5\nA,20');
  const unsafe = open(t, first, csv('Customer ID,Region\nA,West\nA,East\nB,North'));
  assert.throws(() => unsafe.say('total amount by region'), /twice/);
  const ok = open(t, first, csv('Customer ID,Region\nA,West'));
  const result = ok.say('total amount by region');
  assert.equal(result.value, 35);
  assert.deepEqual(result.series.map((x) => [x.label, x.result]), [['West', 30], ['Unmatched or blank', 5]]);
  assert.equal(result.joins[0].unmatched, 1);
});

test('Two lookups keep the fact table at its original grain before filters', (t) => {
  const d = open(t, csv('Order ID,Client ID,Item ID,Amount\nA,1,X,5\nB,2,Y,9\nC,1,Y,10'), csv('Client ID,City\n1,Milan\n2,Rome'), csv('Item ID,Category\nX,Storage\nY,Food'));
  const field = (name) => d.report.tables.flatMap((x) => x.fields).find((f) => f.name === name).id;
  const base = local(d.report, 'sum amount by city');
  const got = d.answer({ ...base, filters: [{ field: field('Category'), op: 'eq', value: 'Food' }] });
  assert.equal(got.joins.length, 2);
  for (const j of got.joins) assert.deepEqual([j.before.n, j.after.n, j.before.total, j.after.total], [3, 3, 24, 24]);
  assert.equal(got.filtered, 1);
  assert.equal(got.value, 19);
});

test('SQLite denies writes, file attachment, pragmas, arbitrary functions and schema inspection', () => {
  const db = new DatabaseSync(':memory:', { allowExtension: false });
  try {
    db.exec('CREATE TABLE t0(t0c0 TEXT); INSERT INTO t0 VALUES (1)');
    lock(db, [{ id: 't0' }]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM t0').get().n, 1);
    for (const forbidden of ['INSERT INTO t0 VALUES (5)', 'DELETE FROM t0', 'SELECT * FROM sqlite_schema', 'SELECT random()',
      "ATTACH DATABASE ':memory:' AS second", 'PRAGMA query_only=OFF', "SELECT load_extension('test')", 'CREATE TEMP TABLE other(x)']) {
      assert.throws(() => db.prepare(forbidden), /authorized|prohibited/i, forbidden);
    }
  } finally { db.close(); }
});

test('Only enumerated operations and profile fields can enter SQL, filter values are parameters', (t) => {
  const d = open(t, csv("Amount,City\n1,Paris\n9,London"));
  const plan = local(d.report, 'sum amount by city');
  const filter = { field: plan.group, op: 'eq', value: "Paris' OR 1=1 --" };
  for (const payload of [{ sql: 'DELETE' }, { from: 'sqlite_master' }, { value: 't0c1)' }, { op: 'toString' }, { group: '1--' },
    { order: 'ASC;SELECT' }, { bucket: 'month' }, { limit: -1 }, { filters: [{ ...filter, op: ' LIKE ' }] }]) {
    assert.throws(() => d.answer({ ...plan, ...payload }), /did not match/);
  }
  assert.throws(() => d.answer({ ...plan, filters: [filter] }), /No rows remain/);
  assert.equal(d.answer(plan).value, 10);
});

test('Mixed units are stopped in cash, Excel formats and separate currency columns', (t) => {
  for (const values of ['$25\n€15', '100 kg\n20 lb']) {
    const d = open(t, csv('Amount\n' + values));
    assert.throws(() => d.say('Total amount'), /mixes units/);
  }
  const workbook = writeXlsx([{ name: 'Balances', rows: [['Name', 'Amount'], ['Amy', '$12'], ['Jo', '€16']] }]);
  const excel = open(t, { name: 'Books.xlsx', kind: 'xlsx', data: workbook });
  assert.throws(() => excel.say('Total amount'), /mixes units/);
  const d = open(t, csv('Amount,Currency\n50,GBP\n20,USD'));
  assert.throws(() => d.say('Total amount'), /different units/);
  assert.equal(d.answer({ ...local(d.report, 'total amount'), filters: [{ field: 't0c1', op: 'eq', value: 'GBP' }] }).unit, 'GBP');
});

test('Leading zeros, broken rows, decimals, missing values and percentages', (t) => {
  const d = open(t, csv('Code;Value;Rate\n01;6,50;10%\n1;10;25%\n02;;25%\n03;#REF!;10%'));
  assert.equal(d.say('Count distinct code').value, 3);
  assert.throws(() => d.say('Total rate'), /Percentages/);
  assert.equal(d.say('Average rate').display, '20%');
  const answer = d.say('Total value');
  assert.equal(answer.value, 16.5);
  assert.deepEqual([answer.excluded, answer.filtered, answer.issues[0].row], [1, 1, 5]);
  assert.throws(() => catalog([csv('Label,Value\n"unterminated,99')]), /closing quote/);
  assert.throws(() => catalog([csv('A,A\n1,2')]), /distinct heading/);
});

test('Hidden worksheets are excluded and no spreadsheet scripts run', (t) => {
  const bytes = writeXlsx([{ name: 'Visible', rows: [['Amount', 'Note'], ['30', '=2+2']] }, { name: 'Private', rows: [['Amount', 'Note'], ['90', 'secret']] }]);
  const b = book(bytes);
  const data = b.with({ 'xl/workbook.xml': b.get('xl/workbook.xml').replace('name="Private"', 'name="Private" state="hidden"') });
  const d = open(t, { name: 'Test.xlsm', kind: 'xlsm', data });
  assert.match(d.report.skipped[0], /hidden/);
  assert.equal(d.say('Total amount').value, 30);
  assert.doesNotMatch(JSON.stringify(d.report.tables), /secret|2\+2/);
});

test('Question preview contains headings, kinds, synthetic values and opaque filter tokens only', (t) => {
  const d = open(t, csv('Customer,Amount,Password,Date\nNora,99113,secret,2026-01-02\nElena,90256,other,2025-01-03', 'Confidential Client List.csv'));
  const packetHere = packet(d.report, 'What is total amount for "Nora" in 2026?');
  const outbound = JSON.stringify(packetHere.body);
  assert.doesNotMatch(outbound, /Nora|Elena|Password|secret|2026|Confidential|99113|90256|Client List/);
  assert.match(outbound, /@0 in @1/);
  const proposed = { from: 't0', op: 'sum', value: 't0c0', filters: [{ field: 't0c1', op: 'eq', value: '@0' }, { field: 't0c2', op: 'year', value: '@1' }] };
  assert.equal(d.answer(unpack(proposed, packetHere.tokens, d.report)).value, 99113);
  assert.throws(() => unpack({ ...proposed, filters: [] }, packetHere.tokens, d.report), /left out/);
  assert.throws(() => unpack({ ...proposed, filters: [{ field: 't0c1', op: 'eq', value: 'Elena' }] }, packetHere.tokens, d.report), /verify/);
});

test('Time limit and Stop both terminate the worker', async (t) => {
  const slow = new Room(sample());
  await assert.rejects(slow.ask({ open: true }, t.signal, 0), /too long/);
  assert.equal(slow.closed, true);
  const room = new Room(sample()), stop = new AbortController();
  const result = room.ask({ open: true }, stop.signal);
  stop.abort();
  await assert.rejects(result, /Stopped/);
  assert.equal(room.closed, true);
});

test('Folder scope excludes temporary workbooks and nested folders. Duplicate and unsafe files fail closed.', async (t) => {
  const dir = fs.mkdtempSync(path.join(home, 'nd-')), file = path.join(dir, 'orders.csv');
  fs.writeFileSync(file, 'Amount\n10');
  fs.writeFileSync(path.join(dir, '~$test.xlsx'), 'temp');
  fs.mkdirSync(path.join(dir, 'archive'));
  fs.writeFileSync(path.join(dir, 'archive', 'old.csv'), 'Amount\n500');
  const got = await chosen({}, { path: dir }, t.signal);
  assert.deepEqual(got.map((f) => f.name), ['orders.csv']);
  await assert.rejects(chosen({}, { files: [file, file] }, t.signal), /twice/);
  await assert.rejects(chosen({}, { path: '\\\\example.invalid\\private' }, t.signal), /local/);
  await assert.rejects(chosen({}, { files: ['\\\\example.invalid\\private\\data.csv'] }, t.signal), /local/);
});

function harness(t, deps = {}) {
  const dir = fs.mkdtempSync(path.join(home, 'detective-')), pages = {}, events = [];
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false });
  const talk = Object.assign(new EventEmitter(), { use() {} });
  const ctx = {
    home: { page: (name, page) => { pages[name] = page; }, window: () => win, tell: (name, message) => events.push(message), open() {} },
    settings: { keyGeneration: 1, key: () => 'first' }, talk, agent: {}, app: { getPath: () => dir },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('#' + s), decryptString: (b) => b.toString().slice(1) } },
  };
  const api = part(ctx, deps), page = pages.detective;
  let id;
  const enter = () => { id = page.enter(); };
  enter();
  t.after(() => page.leave(id));
  const call = (action, data = {}) => page[action]({ id, data });
  return { dir, ctx, win, talk, api, call, enter, events };
}

test('One deliberate AI call, exact preview, reused local filters, encrypted question and fresh workbooks', async (t) => {
  const sent = [];
  const { call, dir, api, ctx, enter, talk } = harness(t, { ask: async (_, instructions, body, signal, max, cost) => {
    sent.push(body);
    cost(0.004);
    return { from: 't0', op: 'sum', value: 't0c0', group: 't1c1' };
  } });
  await call('open', { sample: true });
  const { preview } = await call('ask', { model: true, text: 'Total amount by region' });
  assert.equal(sent.length, 0);
  await assert.rejects(call('confirm', { id: 'wrong' }), /Review/);
  const first = await call('confirm', { id: preview.id });
  assert.equal(first.answer.cost, 0.004);
  assert.deepEqual(sent, [preview.body]);
  await assert.rejects(call('confirm', { id: preview.id }), /Review/);
  assert.equal((await call('ask', { text: 'Only 2026' })).answer.value, 1620);
  assert.equal((await call('ask', { text: 'Without returns' })).answer.value, 1685);
  const saved = await call('save');
  const id = saved.saved[0].id;
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'detective-private.json'), 'utf8'), /Amount USD|Total amount|Orders.csv|2026-03|Region/);
  const files = sample().map((x) => {
    const file = path.join(dir, 'next-' + x.name);
    fs.writeFileSync(file, x.data.toString().replace('A1,Sale,260', 'A1,Sale,310'));
    return file;
  });
  await call('open', { files: files.reverse() });
  assert.equal((await call('repeat', { id })).answer.value, 1735);
  fs.writeFileSync(files[1], 'Different\n20');
  await call('open', { files });
  await assert.rejects(call('repeat', { id }), /headings/);
  assert.equal(sent.length, 1);
  ctx.settings.key = () => 'second';
  ctx.settings.keyGeneration++;
  talk.emit('account-changed');
  assert.equal(api.list().length, 0);
  assert.throws(() => call('view'), /Return/);
  enter();
  await call('open', { sample: true });
  await assert.rejects(call('repeat', { id }), /no longer available/);
  ctx.settings.key = () => 'first';
  ctx.settings.keyGeneration++;
  talk.emit('account-changed');
  api.drop(id);
  assert.equal(api.list().length, 0);
});

test('Leaving or changing accounts revokes a pending request and suppresses stale reports', async (t) => {
  let release, started;
  const ready = new Promise((resolve) => { started = resolve; });
  const { call, talk, events, enter } = harness(t, { ask: () => new Promise((resolve) => { started(); release = () => resolve({ op: 'count', from: 't0' }); }) });
  await call('open', { sample: true });
  const { preview } = await call('ask', { model: true, text: 'Count rows' });
  const pending = call('confirm', { id: preview.id });
  await ready;
  talk.emit('account-changed');
  release();
  await assert.rejects(pending, /Stopped/);
  assert.deepEqual(events, [{ expired: true }]);
  enter();
  assert.equal(call('view').report, undefined);
});

test('Direct voice follow-ups stay scoped to the front page and idle data is released', async (t) => {
  const { call, talk, events, win } = harness(t, { idle: 10 });
  const skill = talk.daily.detective;
  assert.equal(skill.match('Only 2026'), undefined);
  assert.ok(skill.match('Open Number Detective'));
  await call('open', { sample: true });
  await call('ask', { text: 'Total amount' });
  skill.match('Only 2026', { direct: 'spoken' }).run();
  assert.deepEqual(events[0], { wish: 'Only 2026' });
  skill.match('Without returns', { direct: 'spoken', wasAsked: true }).run();
  assert.equal(events.length, 1);
  win.isFocused = () => false;
  assert.equal(skill.match('Only 2026'), undefined);
  await new Promise((done) => setTimeout(done, 45));
  assert.deepEqual(events[1], { idle: true });
  assert.equal(call('view').report, undefined);
});

test('A private column stays out of the AI request, which says so, and can still be counted and grouped on this PC', (t) => {
  const d = open(t, csv('Patient Name,Medical Diagnosis,SSN,DOB,Region,Amount\nNora,Flu,123-45-6789,1990-01-02,West,10\nElena,Flu,987-65-4321,1980-01-03,East,20'));
  const { body, held } = packet(d.report, 'total amount by medical diagnosis in West');
  assert.doesNotMatch(JSON.stringify(body), /diagnosis|patient|ssn|dob|nora|flu|west/i);
  assert.match(JSON.stringify(body), /Amount.*Region/);
  assert.deepEqual(held.map((f) => [f.id, f.name, f.why]), [['t0c1', 'DOB', 'personal details'], ['t0c2', 'Medical Diagnosis', 'health details'], ['t0c3', 'Patient Name', 'personal details'], ['t0c5', 'SSN', 'a private number or code']]);
  assert.equal(d.say('total amount by medical diagnosis').series[0].result, 30);
  assert.equal(d.say('count distinct ssn').value, 2);
  assert.deepEqual(packet(open(t, csv('Region,Credit card fee,Votes\nWest,2,3')).report, 'total votes').held, []);
});
