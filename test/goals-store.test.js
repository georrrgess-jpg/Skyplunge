'use strict';
// How goals are kept: encrypted, whole after a crash, not at all where nothing may be written, and gone when they are dropped.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Goals, sound, stepOf, ready, progress, straighten } = require('../src/main/goals/store');
const { record } = require('../src/main/daily/common');
const example = require('./goals-example');
const { step } = example;

const hide = (s) => Buffer.from(Buffer.from(s).map((b) => b ^ 90));
function rig(t, { can = () => true, unsaid = () => false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-goals-')), file = path.join(dir, 'goals-private.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const safeStorage = { isEncryptionAvailable: () => can(), encryptString: hide, decryptString: (b) => hide(b).toString() }, told = [];
  let now = example.NOW;
  const open = () => new Goals({ db: () => record({ app: { getPath: () => dir }, electron: { safeStorage } }, 'goals'), unsaid, now: () => (now += 1000), changed: (id) => told.push(id) });
  return { dir, file, open, told, files: () => fs.readdirSync(dir).sort(), text: () => fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('') };
}
const trip = { title: 'Trip to Lisbon', wish: 'Get me ready for my trip to Lisbon', steps: [step('s1', 'Compare hotels', 'bob', { uses: ['city'] }), step('s2', 'Pack', 'you', { needs: ['s1'] })], facts: [{ key: 'city', label: 'City', value: 'Lisbon' }], limit: 0.5 };

test('kept over a restart, encrypted, and nothing is read or written before there is a reason', (t) => {
  const r = rig(t), a = r.open();
  assert.deepEqual([a.list(), r.files()], [[], []]);
  const g = a.add(trip);
  assert.match(g.id, /^[a-z]{8}$/);
  assert.deepEqual([g.state, g.private, a.kept, r.told], ['draft', false, true, [g.id]]);
  assert.ok(!r.text().includes('Lisbon'));
  assert.deepEqual(r.open().get(g.id), g);
  assert.throws(() => { g.steps[0].title = 'x'; }, TypeError, 'nobody changes one by accident');
  for (const x of example.goals) assert.deepEqual(sound(x), x);
});

test('titles of their own, eight open ones, forty in all', (t) => {
  const a = rig(t).open();
  assert.deepEqual([a.add(trip).title, a.add(trip).title, a.add(trip).title], ['Trip to Lisbon', 'Trip to Lisbon 2', 'Trip to Lisbon 3']);
  for (let i = 0; i < 5; i++) a.add({ ...trip, title: `Goal ${i}` });
  assert.throws(() => a.add(trip), /Eight goals/);
  for (const g of a.list()) a.put({ ...g, state: 'done', steps: g.steps.map((s) => ({ ...s, state: 'done' })) });
  const [oldest] = a.list().slice(-1);
  for (let i = 0; i < 33; i++) { const g = a.add({ ...trip, title: `More ${i}` }); a.put({ ...g, state: 'done', steps: g.steps.map((s) => ({ ...s, state: 'skipped' })) }); }
  assert.deepEqual([a.list().length, a.get(oldest.id)], [40, null]);
  assert.throws(() => a.add({}), /what the goal is/);
});

test('how a step goes is written at once; after a crash it is open again and its money counts as spent', (t) => {
  const r = rig(t), a = r.open(), { id } = a.add({ ...trip, state: 'on' });
  a.mark(id, 's1', { state: 'going', hold: 0.07, tries: 1 });
  const b = r.open(), g = b.get(id);
  assert.deepEqual([stepOf(g, 's1').state, stepOf(g, 's1').hold, stepOf(g, 's1').tries, g.spent], ['open', 0, 1, 0.07]);
  assert.equal(r.open().get(id).spent, 0.07, 'counted once, however often he is started');
  b.mark(id, 's1', { state: 'done', hold: 0 }, { spent: 0.05, note: 'Compared' });
  assert.deepEqual([b.get(id).spent, b.get(id).log.at(-1).text, b.get(id).state], [0.12, 'Compared', 'on']);
  b.mark(id, 's2', { state: 'done' });
  assert.equal(b.get(id).state, 'done', 'all of it is over');
  b.mark(id, 's2', { state: 'open' });
  assert.equal(b.get(id).state, 'on');
  assert.equal(b.mark('nobody', 's1', { state: 'done' }), null);
  assert.equal(b.mark(id, 's9', { state: 'done' }, { spent: 0.01 }).spent, 0.13, 'what a step that was dropped has cost is spent all the same');
});

test('undo: the change goes, what was done meanwhile stays where it had nothing to do with it', (t) => {
  const a = rig(t).open(), { id } = a.add({ ...trip, state: 'on', steps: [...trip.steps, step('s3', 'Find games', 'bob')] }), before = a.get(id);
  assert.deepEqual([a.can(id), a.back(id)], [false, null]);
  a.put({ ...before, facts: [{ ...before.facts[0], value: 'Porto' }] });
  assert.ok(a.can(id));
  a.mark(id, 's1', { state: 'done' }, { spent: 0.07 });
  a.mark(id, 's3', { state: 'done' }, { spent: 0.02 });
  const g = a.back(id);
  assert.deepEqual([g.facts[0].value, stepOf(g, 's1').state, stepOf(g, 's3').state, g.spent], ['Lisbon', 'open', 'done', 0.09]);
  for (let i = 0; i < 14; i++) a.put({ ...a.get(id), title: `T${i}` });
  let n = 0;
  while (a.back(id)) n++;
  assert.deepEqual([n, a.get(id).title], [10, 'T3']);
  a.put({ ...a.get(id), title: 'By Bob' }, { undo: false, note: 'Moved on' });
  assert.deepEqual([a.can(id), a.get(id).log.at(-1).text], [false, 'Moved on']);
});

test('forgetting takes the file and its copies along, and it can come back until he is closed', async (t) => {
  const r = rig(t), a = r.open(), one = a.add(trip), two = a.add({ ...trip, title: 'Birthday' });
  a.put({ ...a.get(one.id), steps: one.steps.map((s) => (s.id === 's2' ? { ...s, task: 'task-9' } : s)) });
  await new Promise((done) => setTimeout(done, 2200)); // the copy is made in the meantime
  assert.ok(r.files().includes('goals-private.json.bak'));
  assert.equal(a.drop(one.id), true);
  assert.deepEqual(r.files(), ['goals-private.json']);
  assert.deepEqual(r.open().list().map((g) => g.title), ['Birthday']);
  assert.equal(a.drop(one.id), false);
  a.drop(two.id);
  assert.deepEqual(r.files(), []);
  const g = a.back(one.id);
  assert.deepEqual([g.title, stepOf(g, 's2').task, r.open().list().length], ['Trip to Lisbon', '', 1], 'its task went with it, so it gets a new one');
});

test('Windows cannot encrypt, or the disk is full: it stays in memory and is said', (t) => {
  let can = false;
  const r = rig(t, { can: () => can }), a = r.open(), g = a.add(trip);
  assert.deepEqual([g.private, a.kept, r.files()], [true, false, []]);
  a.mark(g.id, 's1', { state: 'done' });
  assert.equal(stepOf(a.get(g.id), 's1').state, 'done');
  can = true;
  const b = a.add({ ...trip, title: 'Later' });
  assert.deepEqual([b.private, a.kept, r.open().list().map((x) => x.title)], [false, true, ['Later']]);
  const none = new Goals();
  assert.equal(none.add(trip).private, true);
  const full = new Goals({ db: { read: () => ({}), put() { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); }, list: () => [] } }), f = full.add(trip);
  assert.deepEqual([f.private, full.kept], [false, false]);
});

test('in a private session nothing is written, not even later, but deleting works', (t) => {
  let quiet = false;
  const r = rig(t, { unsaid: () => quiet }), a = r.open(), { id } = a.add({ ...trip, state: 'on' }), was = r.text();
  quiet = true;
  const secret = a.add({ ...trip, title: 'Surprise' });
  a.put({ ...a.get(id), title: 'Secret place' });
  a.mark(id, 's1', { state: 'done' }, { spent: 0.05 });
  assert.deepEqual([secret.private, a.get(id).private, r.text()], [true, true, was]);
  quiet = false;
  const other = a.add({ ...trip, title: 'Open' }), kept = r.open();
  assert.deepEqual(kept.list().map((g) => g.title).sort(), ['Open', 'Trip to Lisbon']);
  assert.deepEqual([kept.get(id).spent, stepOf(kept.get(id), 's1').state], [0.05, 'done'], 'what a job has brought is no secret, only what they have changed');
  a.back(id);
  assert.deepEqual([a.get(id).title, a.get(id).private], ['Trip to Lisbon', false]);
  quiet = true;
  a.drop(id);
  assert.deepEqual(r.open().list().map((g) => g.id), [other.id]);
});

test('a broken file is put aside, and one that Windows will not open is not written over', (t) => {
  const r = rig(t);
  fs.writeFileSync(r.file, '{ "accounts": [');
  assert.deepEqual(r.open().list(), []);
  assert.ok(r.files().includes('goals-private.json.broken'));
  fs.writeFileSync(r.file, JSON.stringify({ accounts: [{ id: 'x', kind: 'goals', secret: 'AAAA' }] }));
  fs.rmSync(`${r.file}.broken`);
  const a = r.open();
  assert.deepEqual([a.list(), a.trouble], [[], 'unreadable']);
  a.add(trip);
  assert.match(fs.readFileSync(`${r.file}.broken`, 'utf8'), /AAAA/);
  assert.equal(r.open().list().length, 1);
});

test('whatever stands in a file, what comes out is a goal or nothing', () => {
  for (const bad of [null, 1, 'x', [], {}, { title: '' }, { steps: 3 }]) assert.equal(sound(bad), null);
  const g = sound({ title: 'A\nB', kind: 'x', state: 'gone', due: { day: '2027-02-30' }, limit: NaN, spent: -4, facts: [{ key: 'due', value: 'x' }, { key: 'a b' }, { key: 'pin', value: 'My password is hunter22!' }, { key: 'pin', value: 'again' }], log: [{}, { text: 'x', at: 'y' }],
    steps: [null, { title: 'a', id: 's1', needs: ['s2', 's1', 'q'], who: 'robot', minutes: 'x' }, { title: 'b', id: 's2', needs: ['s1'], who: 'bob', make: '../x', out: { files: ['C:\\a.txt', 7, 'x\ny'], sources: [{ url: 'javascript:alert(1)' }, { url: 'https://example.com' }], table: { rows: Array.from({ length: 99 }, () => ['1']) } } }, { title: 'c', id: 's1' }, { title: 'd', id: 'x/y' }] });
  assert.deepEqual([g.title, g.kind, g.state, g.due, g.limit, g.spent, g.log.length], ['A B', 'other', 'draft', null, 0, 0, 1]);
  assert.deepEqual(g.facts.map((f) => f.key), ['pin']);
  assert.ok(!g.facts[0].value.includes('hunter22'), 'no password is kept');
  assert.deepEqual(g.steps.map((s) => [s.id, s.who, s.needs]), [['s1', 'you', ['s2']], ['s2', 'bob', []], ['s3', 'you', []]]);
  assert.deepEqual([g.steps[1].make, g.steps[1].out.files, g.steps[1].out.sources.length, g.steps[1].out.table.rows.length], ['text', ['C:\\a.txt'], 1, 40]);
  assert.deepEqual(sound(g), g);
  const ring = straighten([{ id: 'a', needs: ['c'] }, { id: 'b', needs: ['a'] }, { id: 'c', needs: ['b'] }]);
  assert.equal(ring.flatMap((s) => s.needs).length, 2);
});

test('which steps could begin, the most urgent first, and how far it is by effort', () => {
  const g = sound({ title: 'x', state: 'on', due: { day: '2027-03-09', sure: true }, steps: [step('s1', 'a', 'bob'), step('s2', 'b', 'bob', { latest: 10 }), step('s3', 'c', 'bob', { needs: ['s1'] }), step('s4', 'd', 'bob', { earliest: 5 }), step('s5', 'e', 'bob', { state: 'stale' }), step('s6', 'f', 'bob', { state: 'stale', redo: true }), step('s7', 'g', 'you'), step('s8', 'h', 'bob', { state: 'failed' })] });
  assert.deepEqual(ready(g, '2027-02-18').map((s) => s.id), ['s2', 's1', 's6']);
  assert.ok(ready(g, '2027-03-04').some((s) => s.id === 's4'));
  assert.deepEqual(ready(null, '2027-02-18'), []);
  const half = progress({ steps: [{ state: 'done', minutes: 60 }, { state: 'open', minutes: 15 }, { state: 'open', minutes: 5 }, { state: 'skipped', minutes: 60 }] });
  assert.deepEqual([half.done, half.all, Math.round(half.part * 100)], [1, 3, 67]);
});
