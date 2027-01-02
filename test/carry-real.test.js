'use strict';
// The way that test/windows-carry.js goes on a real desktop, here with all of Bob on a pretend one: real files, a page that shows
// in its title what stands in its boxes, and the questions answered as somebody would.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { page } = require('./carry-over/page');

const INVOICE = ['Harbour Print Ltd', 'Invoice number: HP-2041', 'Invoice date: 14 March 2026', 'Subtotal 165.50', 'VAT 20% 33.10', 'Total due 198.60', ''].join('\r\n');
const LIST = 'Date;Supplier;Invoice no.;Net;VAT;Total\r\n03.02.2026;Willow Garden Ltd;4502;90,00;18,00;108,00\r\n20.02.2026;Fern Stationery Ltd;5512;40,00;8,00;48,00\r\n', ROW = '14.03.2026;Harbour Print Ltd;HP-2041;165,50;33,10;198,60\r\n';
const MEMBER = 'Member details\nFirst name: Dana\nLast name: Fox\nE-mail: dana.fox@example.com\nPhone: 020 5550 1234';
const PUT = 'put this invoice into my carrytest expenses sheet';

/** @returns Bob, the list, and say(text) → { said, asked }. `no` tells which questions get a no */
async function ready(t, { no = () => false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-carry-')), list = path.join(dir, 'Carrytest expenses.csv'), words = { 31: INVOICE, 32: MEMBER };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(list, LIST);
  const b = await everyone(t, { real: true, bare: true, folders: { documents: dir, userData: dir } }), { talk, agent, input, uia, ctx } = b, captions = [], questions = [];
  ctx.files.find = async () => [{ file: list, score: 3 }];
  const p = page({ uia }, [{ name: 'First name' }, { name: 'Last name' }, { name: 'E-mail' }, { name: 'Phone' }, { name: 'Card number' }, { button: 'Submit' }], { title: 'Register [||||] - Google Chrome' }), { setIn } = uia, values = () => p.boxes.slice(0, 5).map((x) => x.value).join('|');
  uia.text = async (id) => words[id] ?? '';
  uia.setIn = async (...a) => { const got = await setIn(...a); setTimeout(() => (p.win.title = `Register [${values()}] - Google Chrome`), 15); return got; };
  input.windows = [{ id: 31, exe: 'notepad', title: 'Harbour Print.txt - Notepad', front: true }];
  talk.on('caption', (c) => ['done', 'error', 'ask', 'say'].includes(c.kind) && c.text && captions.push(c.text));
  talk.on('approval', (a) => { if (a) questions.push(a.question), setTimeout(() => agent.answer(!no(a.question)), 20); });
  const say = async (text) => {
    const n = captions.length, q = questions.length;
    await talk.submit(text);
    for (const end = Date.now() + 8000; Date.now() < end && (captions.length === n || agent.running || agent.approval);) await sleep(10);
    await sleep(30);
    return { said: captions.slice(n).join(' / '), asked: questions.slice(q) };
  };
  return { ...b, p, say, values, toPage: () => { input.windows = [p.win, { id: 32, exe: 'chrome', title: 'Member details - Google Chrome', front: false }]; }, now: () => fs.readFileSync(list, 'utf8').slice(LIST.length), was: () => fs.readFileSync(list, 'utf8') === LIST };
}

test('the same invoice once more is asked about; with a no there is one row, and one "undo that" takes it out without a question', async (t) => {
  const d = await ready(t, { no: (q) => /already/.test(q) });
  assert.equal((await d.say(PUT)).asked.length, 1);
  assert.equal(d.now(), ROW);
  const twice = await d.say(PUT);
  assert.deepEqual(twice, { said: 'This invoice is in row 4 already, so I left it out.', asked: ['This one is in row 4 already. Add it anyway?'] });
  assert.equal(d.now(), ROW);
  const back = await d.say('undo that');
  assert.match(back.said, /^Taken back/);
  assert.deepEqual(back.asked, []);
  assert.ok(d.was(), 'byte for byte');
});

test('added a second time after a yes, "undo that" takes out the second row only, and "the one before" the first', async (t) => {
  const d = await ready(t);
  await d.say(PUT);
  await d.say(PUT);
  assert.equal(d.now(), ROW + ROW);
  assert.match((await d.say('undo that')).said, /^Taken back/);
  assert.equal(d.now(), ROW);
  assert.match((await d.say('and the one before that')).said, /^Taken back/);
  assert.ok(d.was());
});

test('a page that shows its boxes in its title is filled to the last one, and emptied again with a word', async (t) => {
  const d = await ready(t);
  d.toPage();
  const { said, asked } = await d.say('fill in this form with the details from member details page');
  assert.equal(d.values(), 'Dana|Fox|dana.fox@example.com|020 5550 1234|', said);
  assert.match(said, /^Done\. Four boxes are filled and checked/);
  assert.equal(asked.length, 1);
  assert.deepEqual(d.p.pressed, []);
  await d.say('undo that');
  assert.equal(d.values(), '||||');
  assert.equal(d.requests.length + d.asides.length, 0, 'all of it without the model');
});
