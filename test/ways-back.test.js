'use strict';
// What was taken out of a list in his window by one press comes back the way it was: the main process keeps the last of each.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { whole } = require('./whole');
const { Rules } = require('../src/main/rules/engine');
const { Store } = require('../src/main/rules/store');

test('a way, a trick and a word that were forgotten come back in their place, and only once', async (t) => {
  const pages = new Map(), b = await whole(t, { pages }), learned = pages.get('learned'), keys = (list) => learned.list()[list].map((x) => x.key);
  b.agent.routines.list = ['a', 'b', 'c'].map((key) => ({ key, ask: key, lines: ['open x'], at: 1 }));
  learned.dropWay('b');
  assert.deepEqual(keys('ways'), ['c', 'a']);
  learned.undrop();
  assert.deepEqual(keys('ways'), ['c', 'b', 'a']);
  assert.throws(() => learned.undrop(), /can’t be brought back/);

  b.agent.lessons.list = ['one', 'two'].map((but) => ({ app: 'word', not: 'press Save', but, n: 1, at: 1 }));
  learned.dropTrick(['word', 'press Save', 'one'].join('\n'));
  assert.equal(keys('tricks').length, 1);
  learned.undrop();
  assert.deepEqual(learned.list().tricks.map((x) => x.but), ['two', 'one']);
});

test('a rule that was deleted is there again, switched as it was', async () => {
  const store = new Store(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-back-')), 'rules.json')), rules = new Rules({ store, work: {}, reading: {}, where: {}, tell() {} }), switched = [];
  rules.switch = async (id, on) => (switched.push([id, on]), store.set(id, { on }));
  const [first, second] = ['Invoices', 'Photos'].map((name) => store.add({ name, trigger: { type: 'app', app: 'Zoom' }, steps: [] }));
  store.set(first.id, { on: true });
  rules.remove(first.id);
  assert.deepEqual(store.rules.map((r) => r.name), ['Photos']);
  await rules.restore();
  assert.deepEqual(store.rules.map((r) => [r.name, r.on]), [['Invoices', true], ['Photos', false]]);
  assert.deepEqual(switched, [[first.id, true]], 'it is switched on as if by hand, so what it watches begins anew');
  rules.remove(second.id);
  await rules.restore();
  assert.equal(switched.length, 1, 'one that was off stays off');
  await assert.rejects(rules.restore(), /can’t be brought back/);
  clearTimeout(store.timer);
});

test('the sign of a kind of file goes by its ending, and nothing else is asked for', async (t) => {
  const pages = new Map();
  await whole(t, { pages });
  const files = pages.get('files');
  if (!files) return t.skip('this Bob has no library here');
  for (const end of ['../x', 'exe', '', 'PDF ']) assert.equal(await files.kind(end), '');
});
