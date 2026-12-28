'use strict';
// Large wishes: how they are taken apart without the model, what one job hands on to the next, what is made on this PC
// without the model, and what goes on when something fails. The figures for 25 whole wishes are in large-bench.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { wishes } = require('../src/main/crew/wishes');
const { openingOf } = require('../src/main/crew/plan');
const { given } = require('../src/main/crew/given');
const maker = require('../src/main/crew/maker');

const known = (p) => /^(?:remind me|set a timer)/i.test(p);
const apart = (t) => { const r = wishes(t, { known }); return [r.sure, ...r.parts.map((p) => `${p.kind}${p.after.length ? `<${p.after}` : ''}: ${p.text}`)]; };
const HOTELS = '| Hotel | Price | Rating |\n|---|---|---|\n| [Nova](https://nova.example/a) | 90 dollars | 4.1 |\n| [Alba](https://alba.example/b) | 80 dollars | 4.6 |\n| [Lido](https://lido.example/c) | 120 dollars | 4.8 |';
const done = (more) => ({ ended: 'done', kind: 'web', after: [], title: 'Find three hotels in Rome', line: 'Three hotels, from 80 dollars.', ...more });

// --- taking apart ------------------------------------------------------------------------------
test('three lists to look for are three searches, and the table waits for all of them', () => {
  const r = apart('Find four podcasts about history, four about science and four about sport, make a table with links and save it in my documents');
  assert.equal(r[0], true);
  assert.deepEqual(r.slice(1, 4).map((s) => s.split(':')[0]), ['web', 'web', 'web']);
  assert.match(r[2], /four podcasts about science/i, 'the second is told what there should be four of');
  assert.match(r[4], /^pc<1,2,3: make a table/i);
  assert.equal(r.length, 5, 'the table and saving it are one job');
});

test('"a report of each" is one job for each, and what is made of them waits for all', () => {
  const r = apart('Research solar panels, heat pumps and home batteries, make a report of each, combine the reports into one Word document and write a summary email to my husband');
  assert.equal(r[0], true);
  assert.deepEqual(r.slice(1).map((s) => s.split(':')[0]), ['think', 'think', 'think', 'pc<1,2,3', 'think<1,2,3']);
});

test('a letter goes on from what was found and not from the sheet that is made of it', () => {
  const r = apart('Find three hotels in Rome, compare them in a sheet, write to Dana which one I’d take, and tidy my downloads meanwhile');
  assert.deepEqual([r[0], ...r.slice(1).map((s) => s.split(':')[0])], [true, 'web', 'pc<1', 'think<1', 'pc']);
});

test('more than a plan can hold is not cut short in silence', () => {
  const many = Array.from({ length: 14 }, (_, i) => `find a hotel in Town${'ABCDEFGHIJKLMN'[i]}`).join(', ');
  assert.equal(wishes(`${many} and write a poem about rain`, { known }).sure, false);
});

test('a search that is plain is made before the model is asked, and nothing that belongs to them', () => {
  assert.equal(openingOf('Find three hotels in Rome'), 'search three hotels in Rome');
  assert.equal(openingOf('Find a cheap flight to Oslo and tell me the airline'), 'search cheap flight to Oslo');
  for (const t of ['Find my last order on amazon.com', 'Check my account', 'Write a poem about rain', 'Find it']) assert.equal(openingOf(t), '', t);
});

// --- what is handed on ------------------------------------------------------------------------------
test('all rows with their addresses reach the next job, also through a file that was made of them', () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ cells: [`Hotel number ${i} by the river`, `${80 + i} dollars`, '4.2'], href: `https://hotels.example/a/rather/long/address/${i}` }));
  const found = done({ result: 'x', data: { table: { head: ['Hotel', 'Price', 'Rating'], rows }, text: '' } });
  const [said] = given([found], { fits: () => true });
  for (const i of [0, 20, 39]) assert.ok(said.includes(`https://hotels.example/a/rather/long/address/${i} |`), `row ${i}`);
  const file = done({ kind: 'pc', title: 'Compare them in a sheet', line: 'The sheet is ready.', result: 'The sheet is ready.', after: [found], data: { files: ['C:\\Documents\\Bob\\Hotels.xlsx'], table: null, text: '' } });
  const both = given([file], { fits: () => true });
  assert.equal(both.length, 2);
  assert.match(both[0], /Hotels\.xlsx/);
  assert.match(both[1], /Hotel number 39/);
});

test('rows that do not fit are counted and never cut in the middle', () => {
  const rows = Array.from({ length: 300 }, (_, i) => ({ cells: [`Hotel number ${i} by the river`, `${80 + i} dollars`], href: `https://hotels.example/${i}` }));
  const [said] = given([done({ result: 'x', data: { table: { head: ['Hotel', 'Price'], rows } } })], { fits: () => true, all: 5000 });
  assert.ok(said.length < 5600);
  const n = Number(/\((\d+) more rows are not here/.exec(said)[1]), shown = said.match(/hotels\.example\/\d+ \|$/gm).length;
  assert.equal(n + shown, 300);
});

// --- made on this PC -----------------------------------------------------------------------------
test('which words ask for nothing but a file of what is there', () => {
  const as = (t) => maker.wanted(t)?.as || null;
  assert.deepEqual(['Compare them in a sheet', 'Make a Word document of it', 'Save it as a PDF', 'Put all of them in a sheet with prices', 'Make a table with links and save it in my documents'].map(as), ['xlsx', 'docx', 'pdf', 'xlsx', 'xlsx']);
  for (const t of ['Put them in my budget sheet', 'Make a sheet with a chart of them', 'Zip it', 'Put them in a sheet sorted by price', 'Make a Word document of it in French', 'Add them to the sheet']) assert.equal(as(t), null, t);
});

test('a total is only written when the figures can be added up for certain', () => {
  const at = (...cells) => maker.summed({ head: ['Name', 'Price'], rows: cells.map((c, i) => ({ cells: [`n${i}`, c], href: '' })) })?.rows.at(-1).cells || null;
  assert.deepEqual(at('$90', '$80.50'), ['Total', '$170.50']);
  assert.equal(at('$90', '€80'), null);
  assert.equal(at('90', 'on request'), null);
  assert.equal(at('$90-120', '$80'), null);
});

test('“compare them in a sheet” is a file without the model, with every row and link, and it can be opened', async (t) => {
  const b = await bob(t);
  b.answers.push({ re: /three hotels in Rome/, replies: [`done Three hotels, from 80 dollars.\n${HOTELS}`] });
  b.talk.submit('Find three hotels in Rome and compare them in a sheet');
  await until(() => !b.talk.jobs.busy && b.crew.past.length === 2);
  const made = b.crew.past.find((p) => p.kind === 'pc'), dir = path.join(b.dir, 'Bob');
  assert.equal(made.state, 'done');
  const [file] = fs.readdirSync(dir);
  assert.match(file, /hotels in Rome.*\.xlsx$/i);
  assert.ok(fs.statSync(path.join(dir, file)).size > 500);
  assert.equal(made.usd, 0, 'and it has cost nothing');
  assert.match(made.line, /is in Documents, in the folder Bob, with 3 rows/);
  assert.equal(made.show.files[0]?.file, path.join(dir, file), 'and it is there to be opened');
  assert.match(b.captions.at(-1), /3 rows/);
});

// --- without the internet, and after sleep ----------------------------------------------------------
const gone = () => Object.assign(new Error('No connection to OpenAI.'), { code: 'network' });
/** A line that can be cut. @returns { cut(on), knocks } */
function cable(b) {
  const { socket } = b.agent, { create } = socket, s = { off: false, knocks: 0, asked: 0 };
  b.talk.jobs.line.times = { first: 10, most: 10, tries: 400, say: 60 };
  socket.ready = async () => { s.knocks++; if (s.off) throw gone(); };
  socket.create = async (body, how) => { s.asked++; if (s.off) throw gone(); return create.call(socket, body, how); };
  return s;
}

test('when the internet goes, the jobs wait for it, say so once, and go on by themselves', async (t) => {
  const b = await bob(t), line = cable(b), { jobs } = b.talk;
  b.answers.push({ re: /poem/, replies: ['Here is your poem.\n\nRain falls on the roof.'] }, { re: /toast/, replies: ['Here is your toast.\n\nTo the two of you, for ever.'] });
  line.off = true;
  const both = [jobs.aside('Write a poem about rain'), jobs.aside('Write a toast for the wedding')];
  await until(() => both.every((j) => j.offline));
  let items = null;
  b.agent.on('jobs', (e) => (items = e.items));
  jobs.show();
  assert.ok(items.filter((i) => i.detail === 'Waiting for the internet').length >= 2);
  await until(() => b.captions.some((c) => /internet is gone/.test(c)));
  const asked = line.asked;
  line.off = false;
  await Promise.all(both.map((j) => j.over));
  assert.deepEqual(both.map((j) => j.ended), ['done', 'done']);
  assert.equal(line.asked - asked, 2, 'nobody asked OpenAI while there was no line');
  assert.equal(b.captions.filter((c) => /internet is gone/.test(c)).length, 1);
});

test('an internet that stays away ends the wait, and the job can be tried again', async (t) => {
  const b = await bob(t), line = cable(b);
  Object.assign(b.talk.jobs.line.times, { tries: 3 });
  line.off = true;
  const job = b.talk.jobs.aside('Write a poem about rain');
  await job.over;
  assert.equal(job.ended, 'failed');
  assert.match(job.problem, /internet didn’t come back/);
  assert.ok(!job.retryBlocked);
});

test('a night of sleep is not time that a job has taken', () => {
  const beat = new (require('../src/main/crew/line').Beat)(() => true);
  beat.go();
  assert.equal(beat.look(beat.at + 5000), 0);
  assert.equal(beat.look(beat.at + 9000), 0, 'a busy PC is a little late');
  assert.ok(beat.look(beat.at + 8 * 3600e3) > 7.9 * 3600e3);
  beat.stop();
});

test('a reply that was cut off is asked for again only when there was no internet at all', async (t) => {
  for (const down of [true, false]) {
    const b = await bob(t), line = cable(b), { create } = b.agent.socket;
    let n = 0;
    b.answers.push({ re: /poem/, replies: ['Here is your poem.\n\nRain falls on the roof.'] });
    b.agent.socket.create = async (body, how) => {
      if (n++) return create(body, how);
      line.off = down;
      how.onDelta('text', 'Here is');
      setTimeout(() => (line.off = false), 40);
      throw gone();
    };
    const job = b.talk.jobs.aside('Write a poem about rain');
    await job.over;
    assert.deepEqual([job.ended, n], down ? ['done', 2] : ['failed', 1]);
  }
});
