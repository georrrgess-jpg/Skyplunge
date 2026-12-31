'use strict';
// A completed step is not by itself evidence that the requested result exists.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Master } = require('../src/main/master/run');
const proof = require('../src/main/master/proof');
const { inBoxes, stands } = require('../src/main/master/account');
const folder = () => fs.mkdtempSync(path.join(home, 'outcome-'));
const stage = (props = {}) => ({ id: 's1', name: 'Send report', proof: [], from: 0, to: 1, risky: true, ways: [], ...props });
function job(stages = [stage()], lines = ['press Send']) {
  const results = [], skill = { name: 'update', grade: 'mastered', params: [], lines, master: { stages, marks: {}, known: [] } };
  const agent = { settings: { get: () => 'always' }, trail: { entries: [] }, inbox: [], ended: { op: 'done' } };
  const master = new Master({ agent, store: { get: () => skill, ran: (_, r) => results.push(r) } });
  const item = { values: {} }, run = master.play.begin(skill, [item]);
  return { master, run, item, results, skill };
}
test('an earlier result, filled boxes and mastery cannot certify an unconfirmed send', async () => {
  const { master, item, run, results, skill } = job();
  run.saw = true;
  run.looked.add('To');
  master.play.look = async () => null;
  await master.play.stage({ signal: {}, tryLine: async () => true }, 0, 's1');
  const reply = master.told(run, skill);
  assert.doesNotMatch(reply, /: done/);
  assert.match(reply, /couldn’t check/);
  assert.ok(!item.ok && !results[0]?.ok);
});
test('the model finishing a blind recovery cannot promote the job or teach a replacement', async () => {
  const { master, run, results } = job();
  Object.assign(run, { following: true, gaveUp: { stage: 's1' } });
  assert.match(await master.owed('Done!'), /couldn’t check/);
  assert.equal(master.finished(), null);
  assert.ok(!results[0]?.ok);
});
test('a missing source is not evidence of a deletion and two downloads are ambiguous', async () => {
  const dir = folder(), files = [{ is: 'nofile', file: path.join(dir, 'gone.txt') }, { is: 'any', file: path.join(dir, '*.pdf') }];
  const was = await proof.before(files);
  for (const n of ['a','b']) fs.writeFileSync(path.join(dir, n + '.pdf'), n);
  assert.deepEqual((await proof.shown(files, was, { ms: 160 })).missing, files);
  assert.equal(files[1].found, undefined);
});
test('waiting for the second file also checks that the first did not disappear', async () => {
  const dir = folder(), files = ['a','b'].map(n => ({ is: 'file', file: path.join(dir,n) }));
  fs.writeFileSync(files[0].file,'first');
  setTimeout(() => { fs.unlinkSync(files[0].file); fs.writeFileSync(files[1].file,'second'); }, 190);
  assert.ok(!(await proof.shown(files, [], { ms: 490 })).ok);
});
test('a correct value in the wrong spreadsheet cell cannot pass a save check', async () => {
  const s = stage({ risky: false, to: 3 }), { master, item } = job([s], ['cell B2', 'type {amount}', 'key ctrl+s']);
  item.values.amount = '45';
  const f = path.join(folder(), 'Sheet.csv'), check = () => master.play.inside(s, item, [{ is: 'changed', file: f }]);
  fs.writeFileSync(f, 'Item,Total\nA,450\nB,45');
  assert.match(await check(), /B2/);
  fs.writeFileSync(f, 'Item,Total\nA,45\nB,450');
  assert.equal(await check(), '');
});
test('a form cannot pass on a substring, a different sign, an extra recipient or a truncated match', () => {
  for (const [value, holds] of [['12','312'],['25','-25'],['West','Northwest'],['x@y.org','x@y.org, z@y.org'],['0.5','0:5'],['a'.repeat(300),'a'.repeat(199)+'b']])
    assert.equal(inBoxes([{ box: 'Field', value }],[{ name:'Field', value:holds }]).seen.length, 0, holds);
  assert.equal(stands('12', 'Item 312'), false);
  assert.equal(stands('12', 'Item 12.'), true);
});

test('the source of a copy follows the name even when two files share size and time', () => {
  const { difference } = require('../src/main/master/effects');
  const entry = { size: 21, time: 42, dir: false };
  const was = new Map([['a.pdf', entry],['b.pdf', entry]]);
  const copy = (name) => difference(was, new Map([...was, [path.join('folder', name), entry]]))[0];
  assert.equal(copy('b.pdf').file, 'b.pdf');
  assert.equal(copy('c.pdf').what, 'made');
});
test('a receipt already on screen cannot confirm a new send', async () => {
  const { master, item, run, skill } = job([stage({ proof: [{ is: 'word', text: 'Sent' }] })]);
  master.agent.input = { foreground: () => 1, foregroundTitle: () => 'Sent' };
  master.play.look = async () => null;
  let presses = 0;
  await master.play.stage({ signal: {}, acts: [], tryLine: async () => ++presses }, 0, 's1');
  assert.equal(presses, 1);
  assert.equal(item.ok, false);
  assert.match(master.told(run, skill), /confirmation is new/);
});
test('an unconfirmed job inside a larger request cannot turn into a final done', async () => {
  const { master } = job();
  master.agent.trail.uncheckedSkill = 'whether the report was sent';
  assert.match(await master.owed('Done!'), /couldn’t verify whether the report was sent/);
});

test('negative wording, an unrelated button and a window switch cannot count as receipts', async () => {
  const p = [{ is: 'word', text: 'Sent' }];
  let id = 1, label = 'Not sent';
  const input = { foreground: () => id, foregroundTitle: () => 'Unsent - Mail' };
  const uia = { sees: async () => true, find: async () => ({ name: label }) };
  const shown = () => proof.shown(p, [], { ms: 0, input, uia });
  assert.equal((await shown()).ok, false);
  label = 'Sent';
  assert.equal((await shown()).ok, true);
  uia.find = async () => { id++; return { name: label }; };
  assert.equal((await shown()).ok, false);
});

test('a settings command needs one matching control in the same window with the requested state', async () => {
  const { master } = job();
  const items = [{ name: 'Output device', value: 'Speakers' }, { name: 'Bluetooth', on: true }];
  master.agent.input = { foreground: () => 8 };
  master.play.look = async () => ({ id: 8, exe: 'SystemSettings', items });
  const read = l => master.play.settingRead(l);
  assert.equal(await read('set Bluetooth: off'), false);
  assert.equal(await read('set Bluetooth: on'), true);
  assert.equal(await read('set Output device: Speakers'), true);
  assert.equal(await read('set Output device: Headphones'), false);
  items.push({ name: 'Bluetooth', on: true });
  assert.equal(await read('set Bluetooth: on'), false);
  master.agent.input.foreground = () => 9;
  assert.equal(await read('set Output device: Speakers'), false);
});

test('a real workbook keeps blank rows and multi-letter addresses, and ambiguous sheets cannot pass', async () => {
  const { writeXlsx } = require('../src/main/toolkit/sheets');
  const { cells, checkCells } = require('../src/main/master/account');
  const file = path.join(folder(), 'Report.xlsx');
  const rows = [['Item'], [], [...Array(26).fill(''), '17', 'OK']];
  const wanted = cells(['cell AA3', 'type {number}\\tOK'], { number: '17' });
  fs.writeFileSync(file, writeXlsx([{ name: 'Report', rows }]));
  assert.equal(await checkCells(file, wanted), '');
  fs.writeFileSync(file, writeXlsx([{ name: 'Report', rows }, { name: 'Other', rows: [['Different']] }]));
  assert.equal(await checkCells(file, wanted), null);
  const s = stage({ risky: false, to: 2 });
  const { master, item } = job([s], ['cell AA3', 'type 17']);
  assert.equal(await master.play.inside(s, item, [{ is: 'changed', file }]), '');
  assert.match(item.unchecked, /saved cells/);
});
