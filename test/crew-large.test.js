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

// --- another way, and what is told ------------------------------------------------------------------
test('a site that lets nobody in is given up for another one, once, and what waits for it goes on from there', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.times.anew = 1;
  b.answers.push({ re: /tried once and did not work out: I couldn’t get in there/, replies: [`done Three hotels, from 80 dollars.\n${HOTELS}`] }, { re: /hotels in Rome/, replies: ['done I couldn’t get in there.'] });
  const find = b.crew.start({ kind: 'web', title: 'Hotels', text: 'Find three hotels in Rome' }, { group: 7 });
  const sheet = b.crew.start({ kind: 'pc', title: 'Sheet', text: 'Compare them in a sheet' }, { group: 7, after: [find] });
  await Promise.all([find.over, sheet.over]);
  assert.deepEqual([find.retried, find.ended, sheet.ended], [true, 'done', 'done']);
  assert.equal(b.ctx.parts.web.results().length, 1, 'the first try is not kept as a result');
});

test('a helper that has pressed something is not sent a second time', async (t) => {
  const b = await bob(t);
  b.ctx.Browser = null;
  for (const [touched, tries] of [[false, 2], [true, 1]]) {
    let n = 0;
    const job = b.talk.jobs.aside('Look at the shop', { kind: 'web', work: async (j) => ((j.harmless = !touched), n++, 'I couldn’t find it there.') });
    await job.over;
    assert.equal(n, tries);
  }
});

test('what could not begin because of another job is told along with that one, and the rest goes on', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.times.anew = 1;
  b.answers.push({ re: /hotels in Rome/, replies: ['done I couldn’t get in there.', 'done I couldn’t get in there either.'] }, { re: /poem/, replies: ['The poem is ready.\n\nRain falls on the roof.'] });
  const find = b.crew.start({ kind: 'web', title: 'Hotels', text: 'Find three hotels in Rome' }, { group: 7 });
  b.crew.start({ kind: 'pc', title: 'Compare them in a sheet', text: 'Compare them in a sheet' }, { group: 7, after: [find] });
  b.crew.start({ kind: 'think', title: 'Poem', text: 'Write a poem about rain' }, { group: 7 });
  await until(() => b.captions.length > 0);
  await until(() => !jobs.busy);
  assert.equal(b.captions.length, 1, b.captions.join(' | '));
  assert.equal(b.captions[0], 'One of three is done. The poem is ready. I couldn’t get in there either. So I haven’t begun “Compare them in a sheet”.');
});

const { telling } = require('../src/main/crew/telling');
const over = (title, line, more = {}) => ({ title, line, result: line && `${line} And more.`, ended: line ? 'done' : 'failed', after: [], ...more });
const tells = (jobs, more = {}) => telling(jobs, { finished: (j) => j.ended === 'done' && !j.partial && !j.card?.ready, ...more });

test('the last word is true to the count: what needs them, what is not complete and what failed is never called done', () => {
  const a = over('Hotels', 'Three hotels from 80 dollars.'), b = over('Sheet', 'The sheet is in Documents.'), form = over('Order', 'The order is filled in. The last press is yours.', { card: { ready: true } }), half = over('Report', 'Here is the report.', { partial: true }), bad = over('Flights', '', { problem: 'the site was down' });
  assert.deepEqual([tells([a, b, over('Poem', 'The poem is ready.'), form]).title, tells([form, a, b]).text.split('.')[0]], ['Three done, 1 needs you', 'Two are done and one needs you']);
  assert.match(tells([a, half]).text, /Here is the report\. That one isn’t complete, so please check it\./);
  assert.equal(tells([a, half]).done, 1);
  const many = tells([over('Letter', 'The letter to Dana is ready.', { after: [a] }), b, over('Poem', 'A poem.'), over('Tidy the desktop', 'It is tidy.'), over('Zip', 'It is zipped.'), bad]);
  assert.equal(many.text, 'The letter to Dana is ready. Five of six are done: Letter, Sheet, Poem and two more. I couldn’t finish “Flights”: the site was down.');
  assert.ok(!/All/.test(many.text));
  assert.equal(tells([a], { all: [a], open: 2 }).title, '1 of 3 jobs done', 'and as long as others are at it, nothing sounds as if it were all');
});

// --- questions --------------------------------------------------------------------------------------
const { each } = require('../src/main/crew/asking');
test('an answer to several questions says what is meant for which, and what it leaves out stays open', () => {
  const list = [{ job: { title: 'Tidy my desktop', text: 'Tidy my desktop' } }, { job: { title: 'Tidy my downloads', text: 'Tidy my downloads' } }, { job: { title: 'Letter to the bank', text: 'Send the letter to the bank' } }];
  const at = (t, l = list) => { const m = each(t, l); return m && l.map((q) => (m.has(q) ? m.get(q) : null)); };
  assert.deepEqual(at('yes to all'), [true, true, true]);
  assert.deepEqual(at('both', list.slice(0, 2)), [true, true]);
  assert.deepEqual(at('no to all of them'), [false, false, false]);
  assert.deepEqual(at('yes to the first, no to the second'), [true, false, null]);
  assert.deepEqual(at('yes to the first and the third, no to the rest'), [true, false, true]);
  assert.deepEqual(at('only the second one'), [false, true, false]);
  assert.deepEqual(at('yes to the downloads'), [null, true, null]);
  assert.deepEqual(at('yes to the letter, not the desktop'), [false, null, true]);
  for (const t of ['yes', 'no', 'what is the second one about?', 'yes to the invoice', 'the first', 'open Spotify']) assert.equal(at(t), null, t);
});

const asks = (b, title, question, log) => b.talk.jobs.aside(title, { title, kind: 'pc', work: async (job, signal) => {
  const yes = await b.crew.asking.ask(question, signal, job);
  log.push(`${title}: ${yes}`);
  return yes ? 'It is done.\n\nDone.' : 'I left it.\n\nLeft.';
} });
test('two jobs that ask at the same time are one card, and one yes is enough', async (t) => {
  const b = await bob(t), log = [], cards = [];
  b.agent.on('approval', (a) => cards.push(a));
  const jobs = [asks(b, 'Tidy my desktop', 'Move 14 files to the Recycle Bin?', log), asks(b, 'Back up my photos', 'Replace the older copy?', log)];
  await until(() => cards.length);
  assert.equal(cards[0].question, 'Two questions. “Tidy my desktop”: Move 14 files to the Recycle Bin? “Back up my photos”: Replace the older copy? Yes to both?');
  assert.deepEqual(cards[0].items.map((i) => [i.title, i.question]), [['Tidy my desktop', 'Move 14 files to the Recycle Bin?'], ['Back up my photos', 'Replace the older copy?']]);
  b.agent.answer(true, '', cards[0].id);
  await Promise.all(jobs.map((j) => j.over));
  assert.deepEqual([cards.length, ...log.sort()], [1, 'Back up my photos: true', 'Tidy my desktop: true']);
});

test('one of them can be answered alone: its job goes on, and the other question stands', async (t) => {
  const b = await bob(t), log = [], cards = [];
  b.agent.on('approval', (a) => cards.push(a));
  const [desk, photos] = [asks(b, 'Tidy my desktop', 'Move 14 files to the Recycle Bin?', log), asks(b, 'Back up my photos', 'Replace the older copy?', log)];
  await until(() => cards.length);
  b.say('yes to the first');
  await desk.over;
  assert.deepEqual(log, ['Tidy my desktop: true']);
  assert.ok(b.agent.approval && !photos.ended);
  b.say('no to the second');
  await photos.over;
  assert.equal(log[1], 'Back up my photos: false');
  assert.equal(b.agent.approval, null);
});

test('a job that asks nothing goes on while a card waits for an answer', async (t) => {
  const b = await bob(t), log = [];
  b.answers.push({ re: /poem/, replies: ['The poem is ready.\n\nRain falls on the roof.'] });
  const ask = asks(b, 'Tidy my desktop', 'Move 14 files to the Recycle Bin?', log), poem = b.talk.jobs.aside('Write a poem about rain');
  await poem.over;
  assert.ok(!ask.ended && !log.length);
  await until(() => b.agent.approval);
  b.agent.answer(true);
  await ask.over;
});

// --- taking turns -----------------------------------------------------------------------------------
test('what most of the wish still waits for goes first', () => {
  const { byTurn } = require('../src/main/crew/claims');
  const j = (text, kind, behind) => ({ text, kind, behind, since: Date.now() });
  const all = [j('a poem', 'think', 0), j('one that a letter waits for', 'web', 1), j('one that a sheet and then a letter wait for', 'web', 3)];
  assert.deepEqual(byTurn(all, { waited: (x) => x.behind }).map((x) => x.behind), [3, 1, 0]);
});

test('two that each have the window which the other needs do not wait for ever', async () => {
  const { Hand } = require('../src/main/crew/hand');
  const taken = new Map([['1', 'side-1'], ['2', 'side-2']]), desk = { isFront: () => false, idleFor: () => 1e6 }, lent = [];
  const hand = (id) => Object.assign(new Hand({ desk, id, taken, busy: () => false, ask: async () => '', on: { lend: (wait) => (lent.push(id), wait()) } }), { signal: new AbortController().signal });
  const first = hand('side-1'), second = hand('side-2');
  let late = false;
  const waits = second.mine(1).then(() => (late = true));
  await first.mine(2);
  assert.equal(taken.get('2'), 'side-1', 'the one that came later has let go');
  assert.equal(late, false);
  assert.deepEqual(lent.sort(), ['side-1', 'side-2'], 'and whoever waits lends its place');
  for (const [k, id] of taken) if (id === 'side-1') taken.delete(k);
  await waits;
  assert.equal(taken.get('1'), 'side-2');
});
