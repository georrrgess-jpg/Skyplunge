'use strict';
// The model's part of a taught job: what it is told, when it is asked at all, and that what it once answered still leads
// to the right thing. The answers lie in blind/master/answers.json; blind/master/letters.js says how they came about.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { crowded, fitted, offer } = require('../src/main/master/offer');
const { wanted } = require('../src/main/teach/run');
const { follows } = require('../src/main/master/relate');

const p = (key, label, value, more = {}) => ({ key, label, value, kind: 'text', ask: false, ...more });
const skill = (name, params, more = {}) => ({ id: name, name, wordings: [], about: '', params, master: { stages: [] }, ...more });
const booking = skill('room booking', [p('purpose', 'Purpose', 'Team lunch', { ask: true }), p('date', 'Date', '01/14/2027', { kind: 'date', ask: true }), p('room', 'Room', 'Garden room', { kind: 'choice', options: ['Garden room', 'Blue room'] })]);

test('a value that has swallowed the others goes to the model, a plain one does not', () => {
  assert.equal(crowded(booking, { purpose: 'Board meeting' }), false);
  assert.equal(crowded(booking, { purpose: 'the blue room, board meeting' }), true);
  const list = skill('packing list', [p('name', 'Name', 'Ottawa', { ask: true }), p('line_4', 'Line 4', 'Umbrella')]);
  assert.equal(crowded(list, { name: 'Halifax' }), false);
  assert.equal(crowded(list, { name: 'Halifax with a scarf' }), true);
  const ticket = skill('repair ticket', [p('subject', 'Subject', 'Printer jammed', { ask: true }), p('priority', 'Priority', 'High', { kind: 'choice' })]);
  assert.equal(crowded(ticket, { subject: 'low priority', priority: 'door stuck' }), true);
  assert.equal(crowded(ticket, { subject: 'Door stuck', priority: 'Low' }), false);
});

test('a part of a sentence goes into the sentence that was shown', () => {
  assert.equal(fitted('Please send 20 boxes of paper.', '6 boxes of envelopes'), 'Please send 6 boxes of envelopes.');
  assert.equal(fitted('Please send 20 boxes of paper.', 'We need nothing this month'), 'We need nothing this month');
  assert.equal(fitted('Ottawa', 'Halifax'), 'Halifax');
  assert.equal(fitted('Milk\nBread\nApples', 'rice, soap and tea'), 'Rice\nSoap\nTea');
  assert.equal(fitted('8:30', 'opening at 9:00'), '9:00');
  assert.equal(fitted('Milk\nBread\nApples', 'Milk Bread Apples'), 'Milk\nBread\nApples');
});

test('the model is told the jobs with their last values, the lines in order, and to ask which line is meant', () => {
  const list = skill('packing list', [p('line_4', 'Line 4', 'Umbrella'), p('line_2', 'Line 2', 'Passport'), p('name', 'Name', 'Ottawa', { ask: true }), p('zip', 'Zip', 'x.zip', { made: true })]);
  const said = offer('I need a packing list for Calgary', [booking, list]);
  assert.match(said, /`skill packing list \| Line 2: Passport \| Line 4: Umbrella \| Name: Ottawa` \(new each time: Name\)/);
  assert.match(said, /Instead of which one/);
  assert.doesNotMatch(said, /x\.zip/);
  assert.doesNotMatch(offer('book the blue room', [booking]), /Instead of which one/);
  assert.equal(offer('anything', []), '');
});

test('a lone value goes to the one that looked like it, and a file name is no width', () => {
  const lesson = skill('piano lesson', [p('title', 'Title', 'Scales', { ask: true }), p('start', 'Start time', '16:00', { ask: true })]);
  assert.equal(wanted('do my piano lesson at 17:30', [lesson]).values.start, '17:30');
  const picture = skill('website picture', [p('width', 'Width', '1024', { kind: 'amount' })]);
  assert.equal(wanted('do my website picture with garden.png', [picture]), null);
  assert.equal(wanted('do my website picture with 800', [picture]).values.width, '800');
});

test('a name that was given a capital gets one again', () => {
  const params = [p('file', 'File', 'garden.png', { kind: 'file' }), p('file_name', 'File name', 'Garden web', { of: 'file', like: '{} web', cap: true })];
  assert.equal(follows(params, { file: 'harbor.png' }).file_name, 'Harbor web');
});

// Thirty sentences in other words, each with what somebody who knew only the letter answered to it.
for (const [set, answers] of [['blind', 'answers.json'], ['blind2', 'answers-2.json']]) test(`nine in ten jobs that are asked for in other words are done right with the answers of a small model, and nothing is sent twice: ${set}`, { timeout: 240000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-letters-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, 'result.json');
  await new Promise((done, no) => execFile(process.execPath, [path.join(__dirname, 'master-bench.js'), '--set', set, '--run', 'xyz', '--jobs', '4', '--letters', dir, '--answers', path.join(__dirname, 'blind/master', answers), '--json', out], (e) => (e ? no(e) : done())));
  const runs = JSON.parse(fs.readFileSync(out, 'utf8')).demos.flatMap((d) => d.runs.map((r) => ({ ...r, name: d.name })));
  assert.equal(runs.length, 30);
  const wrong = runs.filter((r) => !r.ok).map((r) => `${r.name} ${r.id}: ${r.why}`);
  assert.ok(wrong.length <= 3, wrong.join('\n'));
  assert.ok(!wrong.some((w) => (w.match(/"subject"/g) || []).length > 1), wrong.join('\n'));
});

// A busy PC tells late that there is a new file, and by then they have gone on. He must not wait for that file a second time.
test('a job that was shown on a PC with a slow disk is done all the same', { timeout: 120000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-slow-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const ms of [120, 300]) {
    const out = path.join(dir, `${ms}.json`);
    await new Promise((done, no) => execFile(process.execPath, [path.join(__dirname, 'master-bench.js'), '--set', 'blind2', '--only', 'flyer', '--run', 'xyz', '--jobs', '1', '--letters', dir, '--answers', path.join(__dirname, 'blind/master/answers-2.json'), '--json', out], { env: { ...process.env, BOB_SLOW_DISK: String(ms), NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${JSON.stringify(path.join(__dirname, 'slow-disk.js').replace(/\\/g, '/'))}` } }, (e) => (e ? no(e) : done())));
    const [demo] = JSON.parse(fs.readFileSync(out, 'utf8')).demos;
    assert.deepEqual(demo.runs.filter((r) => !r.ok).map((r) => `${ms} ms, ${r.id}: ${r.why}`), []);
  }
});

test('a file that is seen in its new place before the old one is empty has moved', () => {
  const { settled } = require('../src/main/master/effects'), from = path.join('Pictures', 'a.jpg'), to = path.join('Flyers', 'a.jpg');
  assert.deepEqual(settled([{ what: 'copied', file: from, to }, { what: 'gone', file: from }]), [{ what: 'moved', file: from, to }]);
  assert.deepEqual(settled([{ what: 'copied', file: from, to }]), [{ what: 'copied', file: from, to }]);
});

test('what was chosen in the list of a web page is seen in its box afterwards', () => {
  const { distil } = require('../src/main/teach/distil');
  const at = { was: { items: [{ name: 'Size', type: 50003, value: 'Small' }] } }, then = { was: { items: [{ name: 'Size', type: 50003, value: 'Medium' }] } };
  const acts = [
    { k: 'screen', title: 'Bob order - Edge', exe: 'msedge', browser: true, url: 'https://shop.example.com/order' },
    { k: 'click', name: 'Size', type: 50003, ...at }, { k: 'click', name: 'Bob order', type: 50030, ...at },
    { k: 'click', name: 'Note', type: 50004, ...then }, { k: 'text', field: { name: 'Note', type: 50004 }, text: 'The roof is done', ...then }, { k: 'click', name: 'Save', type: 50000, ...then },
  ];
  const lines = distil(acts).steps.map((s) => s.line);
  assert.ok(lines.includes('set Size: Medium'), lines.join(' / '));
  // Opened and left as it was: nothing was chosen.
  const same = distil(acts.map((a) => (a.was ? { ...a, ...at } : a))).steps.map((s) => s.line);
  assert.ok(!same.some((l) => /Medium|Small/.test(l)), same.join(' / '));
});

test('a cell of the row that is written over again is part of the row', () => {
  const { prune } = require('../src/main/master/understand');
  const { steps, left, mended } = prune([
    { line: 'cell A3', exe: 'excel' }, { line: 'type 12/30/2026\\t41025\\t518.7\\n', exe: 'excel', parts: [{ text: '12/30/2026' }, { text: '41025' }, { text: '518.7' }] },
    { line: 'cell B3', exe: 'excel' }, { line: 'type 41052\\n', exe: 'excel', text: '41052', parts: [{ text: '41052' }] }, { line: 'key ctrl+s', exe: 'excel' },
  ]);
  assert.deepEqual(steps.map((s) => s.line), ['cell A3', 'type 12/30/2026\\t41052\\t518.7\\n', 'key ctrl+s']);
  assert.deepEqual(mended, [{ was: '41025', now: '41052' }]);
  assert.match(left.join(), /41025/);
});
