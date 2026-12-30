'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Tables, csv } = require('../src/main/evidence/tables');
const { readDocument } = require('../src/main/evidence/reader');
const install = require('../src/main/parts/evidence');
const { protect } = require('../src/main/private-view');

const quote = (value) => ({ value, quote: 'Total: ' + value, where: 'Line 1' });
const settings = { key: () => true };
const blank = { name: 'My table', fields: ['Total'] };
function data(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-evidence-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  const document = (name, text) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, text);
    return file;
  };
  const files = [document('one.txt', 'Total: $14.00\nOutside the chosen columns'), document('two.txt', 'Total: $15.00')];
  return { dir, files, document, file: path.join(dir, 'tables.json') };
}
const finish = (db) => db.work?.done;

test('duplicate picks read once, only citations are saved and a relaunch never starts work', async (t) => {
  const { files, file } = data(t);
  const db = new Tables(file, { readDocument });
  const id = await db.start({ ...blank, files: files.concat(files) });
  await finish(db);
  const view = db.view(id);
  assert.equal(view.table.total, 2);
  assert.equal(view.table.failed, 0);
  assert.deepEqual(view.table.rows.map((r) => r.cells[0]?.value), ['$14.00', '$15.00']);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('Outside the chosen columns'));
  assert.ok(!JSON.stringify(view).includes(path.basename(path.dirname(file))));
  const next = new Tables(file, { readDocument });
  assert.equal(next.work, undefined);
  assert.deepEqual(next.view(id), view);
  await assert.rejects(next.start({ id, files }), /new document/);
  await next.drop(id);
  assert.equal(fs.readFileSync(file, 'utf8'), '[]');
  assert.ok(files.every((f) => fs.existsSync(f)));
});

test('pause interrupts a worker, resume after restart reads only unfinished rows, remove wins over completion', async (t) => {
  const { file, files } = data(t);
  const signals = new EventEmitter(), reads = [];
  const read = async (file, fields, { signal }) => {
    reads.push(file);
    if (file === files[1] && reads.length === 2) {
      const stop = once(signal, 'abort');
      signals.emit('second');
      await stop;
    }
    return { cells: [quote('15')] };
  };
  const db = new Tables(file, { readDocument: read });
  const second = once(signals, 'second');
  const id = await db.start({ ...blank, files });
  await second;
  await assert.rejects(db.start({ ...blank, files }), /still reading another table/);
  await db.pause();
  assert.equal(db.view(id).table.done, 1);
  const next = new Tables(file, { readDocument: read });
  await next.start({ id });
  await finish(next);
  assert.deepEqual(reads, [files[0], files[1], files[1]]);
  assert.equal(next.view(id).table.done, 2);
  const later = await next.start({ ...blank, files });
  await next.drop(later);
  assert.deepEqual(next.summaries().map((v) => v.id), [id]);
});

test('selective retry, refresh and add preserve checked cells in unchanged files', async (t) => {
  const { file, files, document } = data(t);
  const reads = [];
  const db = new Tables(file, { readDocument: async (f) => {
    reads.push(f);
    if (reads.length === 2) throw new Error('Unreadable document');
    return { cells: [quote('3')] };
  } });
  const id = await db.start({ ...blank, files });
  await finish(db);
  assert.equal(db.view(id).table.failed, 1);
  const request = { id, row: db.view(id).table.rows[0].id, index: 0, checked: true };
  await db.check(request);
  for (const mode of ['retry', 'refresh']) { await db.start({ id, mode }); await finish(db); }
  assert.deepEqual(reads, [files[0], files[1], files[1]]);
  const more = document('three.txt', 'Total: $33');
  await db.start({ id, files: [files[1], more] });
  await finish(db);
  assert.equal(db.view(id).table.rows[0].cells[0].checked, true);
  fs.appendFileSync(files[0], ' changed');
  await assert.rejects(db.check(request), /moved or changed/);
  await db.start({ id, mode: 'refresh' });
  await finish(db);
  assert.deepEqual(reads.slice(3), [more, files[0]]);
  assert.equal(db.view(id).table.rows[0].cells[0].checked, undefined);
});

test('changed while reading, unverifiable values, oversized sets and secret material fail closed', async (t) => {
  const { files, file } = data(t);
  const db = new Tables(file, { readDocument: async (f) => {
    if (f === files[1]) fs.appendFileSync(f, ' +');
    return { cells: [{ ...quote('4'), value: 'invented' }, quote('password: sample-placeholder')] };
  } });
  for (const fields of [[], ['total', ' Total '], [null], ['x'.repeat(81)], Array.from({ length: 9 }, (_, i) => 'X' + i)]) {
    await assert.rejects(db.start({ ...blank, fields, files }));
  }
  await assert.rejects(db.start({ ...blank, files: Array.from({ length: 61 }, (_, i) => file + i) }));
  const id = await db.start({ ...blank, fields: ['One', 'Two'], files });
  await finish(db);
  const rows = db.view(id).table.rows;
  assert.deepEqual(rows[0].cells, [null, null]);
  assert.match(rows[0].warning, /left out/);
  assert.equal(rows[1].state, 'failed');
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /invented|sample-placeholder/);
});

test('CSV quotes delimiters, protects formula prefixes and allows leaving every passage out', () => {
  const table = { fields: ['+test', 'Total'], rows: [{ file: '=sum.csv', state: 'ready',
    cells: [{ value: '  @link', where: '\t1', quote: 'text "quoted",\nmore', conflict: true }, quote('15')] }] };
  const copy = csv(table);
  for (const text of ["'+test", "'=sum.csv", "'  @link", "'\t1", '""quoted"",\nmore', 'Multiple values']) assert.ok(copy.includes(text), text);
  assert.doesNotMatch(csv(table, false), /quoted|Line 1/);
});

function rig(t, reader) {
  const fixture = data(t), { dir, files } = fixture, events = new EventEmitter(), win = new EventEmitter(), talk = new EventEmitter();
  let page, paid = 0, menu;
  const capture = [], sent = [], shown = [];
  Object.assign(win, { isFocused: () => true, isVisible: () => true, isDestroyed: () => false, setContentProtection: (value) => capture.push(value) });
  talk.use = (handler) => { menu = handler; };
  const destination = path.join(dir, 'copy.csv');
  const dialog = { showOpenDialog: async () => ({ filePaths: files }), showSaveDialog: async () => ({ filePath: destination }) };
  const ctx = {
    electron: { dialog }, talk, app: { getPath: () => dir }, settings, agent: { spent: 0, limit: 1 }, shell: { showItemInFolder: (p) => shown.push(p) },
    home: { page: (_, api) => { page = api; }, window: () => win, tell: (_, data) => { if (data.finished) events.emit('done'); }, open: () => {} },
    evidence: {
      readDocument: reader || (async () => ({ passages: [{ text: 'Fee: 25', where: 'p. 1' }], cells: [quote('15'), null] })),
      answers: {
        prepare: (passages, fields) => ({ fields, excerpts: passages.map((p) => p.text) }),
        answer: async (_, data) => { sent.push(data); paid++; return [{ value: '25', quote: 'Fee: 25', where: 'p. 1' }]; },
      },
    },
  };
  const part = install(ctx);
  async function build() {
    const { session } = await page.enter(), choices = await page.choose({ session });
    assert.deepEqual(choices.map((p) => p.name), ['one.txt', 'two.txt']);
    assert.deepEqual(Object.keys(choices[0]).sort(), ['id', 'name']);
    const done = once(events, 'done');
    const v = await page.start({ session, name: 'Costs', fields: ['Total', 'Fee'], ids: [choices[0].id] });
    await done;
    assert.equal(v.table.total, 1);
    return { session, id: v.table.id, row: v.table.rows[0].id };
  }
  return { ...fixture, build, page, part, win, paid: () => paid, sent, capture, shown, menu, ctx, destination, events };
}
test('spoken pause and resume read only remaining documents and never say the contents or names', async (t) => {
  const seen = [], pending = Promise.withResolvers();
  const { page, menu, events, paid } = rig(t, async (file, fields, { signal }) => {
    seen.push(path.basename(file));
    if (seen.length === 2) {
      pending.resolve();
      await once(signal, 'abort');
      signal.throwIfAborted();
    }
    return { cells: [quote('12')] };
  });
  const { session } = await page.enter();
  const choices = await page.choose({ session });
  const first = await page.start({ ...blank, session, ids: choices.map((c) => c.id) });
  await pending.promise;
  assert.equal(menu.match('resume my evidence table', { wasAsked: true }), null);
  assert.equal(menu.match('compare my invoices', { practice: true }), null);
  assert.match((await menu.match('pause my evidence table').run()).answer, /Paused/);
  const status = await menu.match('how far along is my evidence table').run();
  assert.match(status.answer, /1 of 2/);
  assert.doesNotMatch(status.answer, /one\.txt|two\.txt|My table/);
  const done = once(events, 'done');
  await menu.match('resume my evidence table').run();
  await done;
  assert.deepEqual(seen, ['one.txt', 'two.txt', 'two.txt']);
  assert.equal((await page.enter()).table.id, first.table.id);
  assert.match((await menu.match('resume the evidence table').run()).answer, /no paused/);
  assert.equal(paid(), 0);
});
test('the native picker is the only way in, export cannot overwrite and repeated exports share a copy', async (t) => {
  const { build, page, destination, shown, files, part } = rig(t);
  const arg = await build();
  await assert.rejects(page.start({ ...arg, ids: files }), /again/);
  await assert.rejects(page.start({ ...arg, id: undefined, name: 'Try', fields: ['Fee'], files }), /documents|files/);
  await page.show(arg);
  assert.deepEqual(shown, [files[0]]);
  fs.writeFileSync(destination, 'Keep this');
  assert.deepEqual(await page.save(arg), { name: 'copy (2).csv', reused: false });
  assert.deepEqual(await page.save(arg), { name: 'copy (2).csv', reused: true });
  assert.equal(fs.readFileSync(destination, 'utf8'), 'Keep this');
  await page.remove(arg);
  assert.deepEqual(part.list(), []);
  assert.ok(files.every((f) => fs.existsSync(f)));
});
test('no automatic model request, only reviewed missing fields sent once, local evidence stays intact', async (t) => {
  const { build, page, paid, sent } = rig(t);
  const arg = await build();
  const packet = await page.prepare(arg);
  assert.equal(paid(), 0);
  await assert.rejects(page.send({ ...arg, token: 'bad' }), /once more/);
  const send = () => page.send({ ...arg, token: packet.token, excerpts: ['unreviewed'] });
  const result = await Promise.allSettled([send(), send()]);
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1);
  assert.deepEqual(sent, [{ fields: ['Fee'], excerpts: ['Fee: 25'] }]);
  const next = await page.view(arg);
  assert.deepEqual(next.table.rows[0].cells.map((c) => [c.value, c.origin]), [['15', 'local'], ['25', 'ai']]);
  await assert.rejects(send(), /once more/);
  assert.equal(paid(), 1);
});
test('leaving, stopping, budget limits, loss of focus and changed sources all block transmission', async (t) => {
  const { build, page, paid, capture, ctx, files, win } = rig(t);
  const arg = await build();
  for (const action of [() => page.cancel(arg), () => ctx.talk.emit('stopped'), () => { ctx.agent.spent = 1; },
    () => { win.isFocused = () => false; }, () => page.leave(arg.session), () => fs.appendFileSync(files[0], 'change')]) {
    const packet = await page.prepare(arg);
    await action();
    await assert.rejects(page.send({ ...arg, token: packet.token }));
    ctx.agent.spent = 0; win.isFocused = () => true;
    if (!capture.at(-1)) arg.session = (await page.enter()).session;
  }
  assert.equal(paid(), 0);
  win.emit('closed');
  assert.deepEqual(capture, [true, false, true, false]);
  await assert.rejects(page.prepare(arg));
});

test('camera and document previews keep screenshot protection through overlapping page transitions', async (t) => {
  const { page, win, capture } = rig(t);
  const camera = protect(win), { session } = await page.enter();
  camera();
  assert.deepEqual(capture, [true]);
  const next = protect(win);
  page.leave(session);
  assert.deepEqual(capture, [true]);
  next();
  next();
  assert.deepEqual(capture, [true, false]);
});

test('sensitive values in adjacent columns never become local quotes or CSV values', async (t) => {
  const { file, files } = data(t);
  const leaked = { value: 'Paper', quote: '| Vendor | PIN |\n| --- | --- |\n| Paper | 9988 |', where: 'Page 1' };
  const db = new Tables(file, { readDocument: async () => ({ cells: [leaked] }) });
  await assert.rejects(db.start({ ...blank, files, fields: ['PIN'] }), /private/);
  const id = await db.start({ ...blank, files, fields: ['Vendor'] });
  await finish(db);
  assert.equal(db.view(id).table.rows[0].cells[0], null);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /9988/);
  assert.doesNotMatch(csv(db.list[0]), /9988/);
});

for (const diskFull of [false, true]) test('a cancelled reply leaves no staged result, including a failed sync (disk full ' + diskFull + ')', async (t) => {
  const { build, page, dir } = rig(t);
  const arg = await build(), packet = await page.prepare(arg);
  const file = path.join(dir, 'evidence-tables.json'), open = fs.promises.open;
  const delayed = Promise.withResolvers(), gate = Promise.withResolvers();
  t.mock.method(fs.promises, 'open', async (name, ...args) => {
    const handle = await open(name, ...args);
    if (name === file + '.new') {
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        await sync();
        delayed.resolve();
        await gate.promise;
        if (diskFull) throw Object.assign(new Error('No space'), { code: 'ENOSPC' });
      };
    }
    return handle;
  });
  const sent = page.send({ ...arg, token: packet.token });
  await delayed.promise;
  page.cancel(arg);
  gate.resolve();
  await assert.rejects(sent, diskFull ? { code: 'ENOSPC' } : { name: 'AbortError' });
  assert.equal(fs.existsSync(file + '.new'), false);
  const restored = new Tables(file, { readDocument });
  assert.equal(restored.view(arg.id).table.rows[0].cells[1], null);
});

test('removing another table never waits for an unrelated worker or interrupts it', async (t) => {
  const { file, files } = data(t), gate = Promise.withResolvers();
  let paused = false;
  const db = new Tables(file, { readDocument: async () => {
    if (paused) await gate.promise;
    return { cells: [quote('40')] };
  } });
  const id = await db.start({ ...blank, files });
  await finish(db);
  paused = true;
  const other = await db.start({ ...blank, files });
  try {
    assert.equal(db.pause(id), undefined);
    await db.drop(id);
    assert.equal(db.work.id, other);
    assert.equal(db.work.control.signal.aborted, false);
  } finally { gate.resolve(); await finish(db); }
  assert.equal(db.view(other).table.done, files.length);
  assert.equal(db.list.length, 1);
});

test('files from the door of Documents wait on the page with their columns, and a kept table opens again', async (t) => {
  const { page, part, menu, events, files, dir, ctx } = rig(t), used = [];
  ctx.parts = { documents: { used: (x) => used.push(x) } };
  part.give(files, { preset: { name: 'Invoices', fields: ['Total', 'Fee'] } });
  const first = await page.enter(), { session } = first;
  assert.deepEqual([first.given.preset.name, first.given.files.map((f) => f.name)], ['Invoices', ['one.txt', 'two.txt']]);
  assert.ok(!JSON.stringify(first).includes(path.basename(dir)), 'only the name of a file reaches the page');
  const done = once(events, 'done');
  const { table } = await page.start({ session, ids: first.given.files.map((f) => f.id), ...first.given.preset });
  await done;
  assert.deepEqual(used, [{ tool: 'evidence', name: 'Invoices', ref: table.id }]);
  page.leave(session);
  assert.equal((await page.enter()).given, undefined, 'only once');
  part.give([], { ref: table.id });
  const { session: later, table: kept } = await page.enter();
  assert.equal(kept.id, table.id);
  // Files dropped on the page while it is open.
  part.give([files[0]]);
  assert.deepEqual((await page.given({ session: later })).map((f) => f.name), ['one.txt']);
  assert.throws(() => page.given({ session: 'other' }));
  for (const s of ['table from files', 'make a table from my files', 'put these invoices into a table', 'how far is my table from files']) assert.ok(menu.match(s), s);
  for (const s of ['put these names into a table', 'make a table with names and scores', 'continue the table']) assert.equal(menu.match(s), null, s);
});

test('tables that were made before a column or value counted as private still open, without that value', async (t) => {
  const { file, files } = data(t);
  const db = new Tables(file, { readDocument: async () => ({ cells: [{ value: 'Paper', quote: 'Vendor: Paper', where: 'Page 1' }] }) });
  await db.start({ ...blank, files, fields: ['Vendor'] });
  await finish(db);
  const list = JSON.parse(fs.readFileSync(file, 'utf8')), was = list[0].rows[0];
  list[0].fields = ['Vendor', 'IBAN'];
  for (const r of list[0].rows) r.cells = [r.cells[0], null];
  was.cells = [was.cells[0], { value: '123456789', quote: 'SSN: 123456789', where: 'Page 1', conflict: false }];
  fs.writeFileSync(file, JSON.stringify(list));
  const again = new Tables(file, { readDocument: async () => ({ cells: [] }) });
  assert.equal(again.list.length, 1);
  assert.deepEqual(again.list[0].rows[0].cells.map((c) => c?.value), ['Paper', undefined]);
  await assert.rejects(again.start({ ...blank, files, fields: ['IBAN'] }), /private codes or account numbers/);
});
