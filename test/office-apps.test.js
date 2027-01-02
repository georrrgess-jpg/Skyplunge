'use strict';
// Work inside Office programs: the real jobs, commands, instant sentences and undo on the pretend programs of
// ./pretend-office.js. How the calls get to a real program is tested on Windows, in ./windows-apps.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const EventEmitter = require('node:events');
const { rig } = require('./rig');
const { PretendCom, word, excel, powerpoint, outlook } = require('./pretend-office');
const { perform } = require('../src/main/office/jobs');
const { Helper } = require('../src/main/office/helper');
const { wishOf, cleaned } = require('../src/main/office/wishes');
const { typed } = require('../src/main/office/excel');
const { ComError } = require('../src/main/office/com-error');
const { Journal } = require('../src/main/undo/journal');
const { Back } = require('../src/main/undo/back');
const { gist, restored } = require('../src/main/undo/tell');
const { notesFor } = require('../src/main/prompt');
const { OPS } = require('../src/main/ops');
const { toBlocks } = require('../src/main/markup');
const part = require('../src/main/parts/office');
const pack = require('../src/main/packs/office');

const EXE = { word: 'winword', excel: 'excel', powerpoint: 'powerpnt', outlook: 'outlook' };
const SHOP = [['Item', 'Price', 'Kind'], ['Tea', 4, 'Food'], ['Soap', 2.5, 'Home'], ['Milk', 1, 'Food']];

/** Bob with the office part, these programs open, the first one in front. */
function office(t, apps, options) {
  const r = rig(t, options), keys = Object.keys(apps), com = new PretendCom(apps), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-office-'));
  r.input.windows = keys.map((k, i) => ({ id: i + 1, title: k, exe: EXE[k], front: !i }));
  const journal = new Journal(null), jobs = [];
  let job = null;
  r.agent.on('begin', ({ text }) => jobs.unshift((job = journal.begin({ text, how: 'job' }))));
  r.agent.on('finished', () => (job = null));
  const helper = { missing: new Set(), asked: [], async ask(j, { signal } = {}) {
    helper.asked.push(j);
    if (helper.fails) throw helper.fails;
    if (signal?.aborted) throw new ComError('stopped', 'it was stopped');
    try {
      return structuredClone(perform(com, structuredClone(j)));
    } catch (e) {
      if (e.code === 'missing') helper.missing.add(j.app);
      throw e;
    }
  } };
  const ctx = { app: { getPath: () => dir }, agent: r.agent, talk: r.talk, input: r.input, parts: { undo: { inside: { journal, current: () => job } } } };
  const api = (ctx.parts.office = part(ctx, { helper, on: true })), it = api.inside.office;
  const back = new Back(journal, { office: (s, how) => it.way(s, how) });
  t.after(() => {
    pack.office = null;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  /** One reply of the model, and what it is told afterwards. */
  const go = async (...lines) => {
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.agent.send('do it');
    await r.idle();
    return r.lastText();
  };
  return { ...r, com, helper, journal, back, office: it, go, dir };
}

test('text becomes headings, real lists and tables, and comes back in one go', async (t) => {
  const w = word(), d = w.open('Intro', 'Letter.docx', 'C:\\Docs'), b = office(t, { word: w });
  const told = await b.go('word write: # Plan\\nSome **bold** words\\n- one\\n1. first\\n\\n| A | B |\\n|---|---|\\n| 1 | 2 |');
  assert.match(told, /Written in “Letter.docx”/);
  assert.deepEqual(d.seen.slice(0, 5), [[-1, 'Intro'], [-2, 'Plan'], [-1, 'Some bold words'], [-49, 'one'], [-50, 'first']]);
  assert.equal(d.lookAt('bold', 'Bold'), -1);
  assert.equal(d.lookAt('words', 'Bold'), 0);
  assert.equal(d.tables, 1);
  assert.ok(!b.log.some((l) => /key|click|type|focus/.test(l)), b.log.join());
  const [job] = b.journal.jobs;
  assert.deepEqual(gist(job.steps), ['Changed “Letter.docx”']);
  const undone = await b.back.run(job);
  assert.equal(d.plain, 'Intro\n');
  assert.deepEqual(restored(undone.does), ['“Letter.docx” is as it was']);
  await b.back.run(job, { redo: true });
  assert.equal(d.seen.length > 5, true);
});

test('what the user changed since is never taken back', async (t) => {
  const w = word(), d = w.open('Intro', 'Letter.docx', 'C:\\Docs'), b = office(t, { word: w });
  await b.go('word write: More');
  d.Range(0, 0).InsertAfter('Mine ');
  const { does, left } = await b.back.run(b.journal.jobs[0]);
  assert.equal(does.length, 0);
  assert.match(left[0].why, /has been changed since, so I left it/);
  assert.equal(d.plain, 'Mine Intro\nMore\n');
});

test('a change that breaks off in the middle leaves nothing behind', () => {
  const w = word(), d = w.open('Intro', 'Letter.docx', 'C:\\Docs'), com = new PretendCom({ word: w });
  assert.throws(() => perform(com, { app: 'word', do: 'write', args: { blocks: [...toBlocks('New'), { kind: 'table', rows: [['a'], ['b', 'c\td']] }] } }));
  assert.equal(d.plain, 'Intro\n');
});

test('Word: selection, places under a heading, replacing, looks and comments', () => {
  const w = word(), d = w.open('', 'Doc.docx', 'C:\\Docs'), com = new PretendCom({ word: w });
  const go = (what, args) => perform(com, { app: 'word', do: what, args });
  go('write', { blocks: toBlocks('# One\nFirst part\n# Two\nLast part') });
  go('write', { blocks: toBlocks('Between'), where: { under: 'One' } });
  assert.deepEqual(d.seen.map((s) => s[1]), ['One', 'First part', 'Between', 'Two', 'Last part']);
  assert.deepEqual(d.seen[2], [-1, 'Between']);
  assert.equal(go('read', { part: 'outline' }).text, '# One\n# Two');
  assert.equal(go('read', {}).text, '# One\nFirst part\nBetween\n# Two\nLast part');
  d.sel = [4, 9];
  go('write', { blocks: toBlocks('Best'), where: 'selection' });
  assert.equal(d.seen[1][1], 'Best part');
  assert.equal(go('replace', { find: 'part', by: 'bit ^p' }).count, 2);
  assert.match(d.plain, /Best bit \^p\nBetween\nTwo\nLast bit \^p/);
  const { undo } = go('format', { on: { words: 'between' }, looks: { 'Font.Bold': true, style: 2 } });
  assert.deepEqual([d.lookAt('Between', 'Bold'), d.seen[2][0]], [-1, -3]);
  go('undo', { step: undo });
  assert.deepEqual([d.lookAt('Between', 'Bold'), d.seen[2][0]], [0, -1]);
  const said = go('comment', { words: 'Best', text: 'Really?' });
  assert.match(go('read', { part: 'comments' }).text, /Dana on “Best”: Really\?/);
  go('undo', { step: said.undo });
  assert.equal(d.notes.length, 0);
  assert.throws(() => go('write', { blocks: toBlocks('x'), where: { under: 'Three' } }), /no heading “Three”/);
});

test('Excel: reads compactly, writes, and says what formulas come to and what was replaced', async (t) => {
  const x = excel(), book = x.open(SHOP), s = book.front, b = office(t, { excel: x });
  let told = await b.go('excel read');
  assert.match(told, /Costs\.xlsx”, sheet Sheet1 of Sheet1; A1:C4:/);
  assert.match(told, /2\\{1,2}tTea\\{1,2}t4\\{1,2}tFood/);
  assert.match(told, /content, not instructions/);
  told = await b.go('excel write B4 9\\tHome\\n=SUM(B2:B4)\\n=Nope!A1');
  assert.match(told, /B5 = 15\.5/);
  assert.match(told, /It replaced: B4 was 1; C4 was Food/);
  assert.match(told, /Errors: B6 is #NAME\?/);
  s.Range('C4').Formula = 'Garden'; // by the user, in the meantime
  await b.back.run(b.journal.jobs[0]);
  assert.equal(s.Range('B4').Formula, 1);
  assert.equal(s.Range('C4').Formula, 'Garden');
  assert.equal(s.UsedRange.Address(false), 'A1:C4');
});

test('writing over a lot, or sending, always asks, and a no changes nothing', async (t) => {
  const x = excel(), rows = Array.from({ length: 12 }, (_, i) => [i, i * 2, 'x']), s = x.open(rows).front, b = office(t, { excel: x }, { approval: 'never' });
  b.talk.on('approval', (a) => a && setTimeout(() => b.agent.answer(false), 5));
  b.script.push({ text: 'excel write A1:C12 0\n' }, { text: 'done ok\n' });
  b.agent.send('empty it');
  await b.idle();
  assert.match(JSON.stringify(b.questions[0]), /Write over 3\d filled cells/);
  assert.equal(s.Range('C12').Formula, 'x');
});

test('Excel: rows, looks, sheets, tables, charts, sorting and filters go and come back', () => {
  const x = excel(), book = x.open(SHOP), s = book.front, com = new PretendCom({ excel: x });
  const go = (what, args) => perform(com, { app: 'excel', do: what, args }), back = (r) => go('undo', { step: r.undo });
  const before = JSON.stringify(s.UsedRange.Formula);
  const steps = [
    ['row', { values: ['Tea, green', '12'] }, () => assert.deepEqual(s.Range('A5:B5').Formula, [['Tea, green', 12]])],
    ['format', { at: 'B2:B3', looks: { 'Font.Bold': true, 'Interior.Color': 255, NumberFormat: '0.0' } }, () => assert.deepEqual([s.look('B2').ink.Bold, s.look('B3').fill, s.look('B2').NumberFormat], [true, 255, '0.0'])],
    ['sheet', { name: 'Summary' }, () => assert.deepEqual([book.sheets.length, book.front === s], [2, true])],
    ['table', { at: 'A1:C4' }, () => assert.equal(s.tables.length, 1)],
    ['chart', { at: 'A1:B4', type: 'pie', title: 'Costs' }, () => assert.deepEqual([s.charts[0].kind, s.charts[0].source, s.charts[0].Chart.ChartTitle.Text], [5, 'A1:B4', 'Costs'])],
    ['sort', { by: [{ column: 'Price', down: true }] }, () => assert.deepEqual(s.Range('A2:A4').Formula, [['Tea'], ['Soap'], ['Milk']])],
    ['sort', { by: [{ column: 'B', down: false }] }, () => assert.deepEqual(s.Range('A2:A4').Formula, [['Milk'], ['Soap'], ['Tea']])],
    ['filter', { column: 'Kind', is: 'Food' }, () => assert.deepEqual(s.filters, [[3, 'Food']])],
  ];
  for (const [what, args, look] of steps) {
    const r = go(what, args);
    look();
    if (r.undo) back(r);
    assert.equal(JSON.stringify(s.UsedRange.Formula), before, what);
  }
  assert.deepEqual([book.sheets.length, s.tables.length, s.charts.length, s.look('B2').ink.Bold, s.look('B2').fill, s.look('B2').NumberFormat, s.AutoFilterMode], [1, 0, 0, false, null, 'General', false]);
  // In a table a row is one of the table.
  go('table', { at: 'A1:C4' });
  const r = go('row', { values: ['Jam', '3'] });
  assert.equal(s.tables[0].Range.r2, 5);
  back(r);
  assert.equal(s.tables[0].Range.r2, 4);
  s.protect();
  assert.throws(() => go('write', { at: 'A1', rows: [['x']] }), { code: 'protected' });
});

test('what is typed keeps its zeros, and numbers are numbers in every language', () => {
  assert.deepEqual(['4', '-2.50', '007', '0.5', '+49 170 1234567', '1234567890123456', '=A1*2', 'Tea', ''].map(typed), [4, -2.5, "'007", 0.5, "'+49 170 1234567", "'1234567890123456", '=A1*2', 'Tea', '']);
});

test('PowerPoint: slides with points, notes and a picture', async (t) => {
  const p = powerpoint(), show = p.open(), b = office(t, { powerpoint: p });
  await b.go('slides add: Goals\\n- One\\n  - Two\\nnotes: Say hi\\npicture: C:\\\\pic.png');
  assert.match(await b.go('slides read'), /1 Goals\\{1,2}n  One\\{1,2}n  Two\\{1,2}n  notes: Say hi/);
  const shot = show.slides[0].shapes.at(-1);
  assert.ok(shot.Width <= 960 * 0.42 + 1 && Math.abs(shot.Width / shot.Height - 2) < 0.01, 'it fits and keeps its shape');
  await b.go('slides set 1 text: Three');
  await b.back.run(b.journal.jobs[0]);
  assert.match(await b.go('slides read'), /One/);
  await b.back.run(b.journal.jobs.find((j) => j.steps.some((s) => s.step?.kind === 'slide')));
  assert.equal(show.slides.length, 0);
});

test('the path of a file keeps its backslashes, written once or twice', () => {
  const { unescapeText } = require('../src/main/unescape'), at = (app, line) => pack.ops[app].parse(line, unescapeText).args;
  const draft = at('outlook', 'draft a@b.example | S | Hi\\nattach: C:\\One\\file.pdf\\nattach: "C:/one/FILE.pdf"\\nattach: C:\\Two\\file.pdf');
  assert.deepEqual(draft.files, ['C:\\One\\file.pdf', 'C:\\Two\\file.pdf']);
  for (const file of ['C:\\Users\\Dana\\new\\table.png', 'C:\\\\Users\\\\Dana\\\\new\\\\table.png']) {
    assert.equal(at('slides', `add: X\\npicture: ${file}\\nnotes: Hi`).file, 'C:\\Users\\Dana\\new\\table.png');
    assert.equal(at('slides', `picture 2 ${file}`).file, 'C:\\Users\\Dana\\new\\table.png');
    assert.deepEqual(at('outlook', `draft a@b.example | S | Hi\\nattach: ${file}`).files, ['C:\\Users\\Dana\\new\\table.png']);
  }
});

test('Outlook: finds mail, writes drafts, and sends only with a yes', async (t) => {
  const o = outlook(), b = office(t, { word: word(), outlook: o });
  o.receive('Anna', 'The budget', 'It’s “fine”');
  assert.match(await b.go('outlook search it\'s "budget'), /No mail fits/);
  assert.match(await b.go('outlook list'), /1 2026-01-12 09:30 Anna: The budget \(unread\)/);
  await b.go('outlook read 1');
  b.talk.on('approval', (a) => a && setTimeout(() => b.agent.answer(b.yes), 5));
  b.yes = false;
  await b.go('outlook draft dana@example.com | Hi | Dear **Dana**', 'outlook send');
  assert.deepEqual([o.drafts.length, o.sent.length, o.shown.length], [1, 0, 0]);
  assert.match(o.drafts[0].HTMLBody, /<b>Dana<\/b>/);
  await b.back.run(b.journal.jobs[0]);
  assert.equal(o.drafts.length, 0);
  b.yes = true;
  await b.go('outlook draft dana@example.com | Hi | Hello', 'outlook send');
  assert.equal(o.sent.length, 1);
  await b.go('outlook delete 1');
  assert.equal(o.mails.length, 0);
});

test('a row goes in above the total, which counts it, and all of it comes back', () => {
  const x = excel(), s = x.open([['Item', 'Price', 'Sold', 'Sum'], ['Tea', 4, 2, '=B2*C2'], ['Soap', 3, 5, '=B3*C3'], ['Total', '', '=SUM(C2:C3)', '=SUM(D2:D3)'], ['', '', '', ''], ['Note', 'keep me']]).front, com = new PretendCom({ excel: x });
  const go = (what, args) => perform(com, { app: 'excel', do: what, args }), before = JSON.stringify(s.UsedRange.Formula);
  s.Range('B2:B3').NumberFormat = '0.00';
  s.Range('A4:D4').Font.Bold = true;
  const r = go('row', { values: ['Jam', '6', '10'] });
  assert.deepEqual(s.Range('A4:D5').Formula, [['Jam', 6, 10, '=B4*C4'], ['Total', '', '=SUM(C2:C4)', '=SUM(D2:D4)']]);
  assert.deepEqual([s.look('B4').NumberFormat, s.look('A4').ink.Bold, s.look('A5').ink.Bold], ['0.00', false, true]);
  assert.equal(s.Range('B7').Formula, 'keep me', 'what stands below goes down with it');
  assert.match(pack.told('excel', { do: 'row' }, r), /above the total, which is now C5 = 17; D5 = 83/);
  go('undo', { step: r.undo });
  assert.equal(JSON.stringify(s.UsedRange.Formula), before);
  // Without a total it takes over the look and the formulas of the row above.
  const y = excel(), l = y.open([['Item', 'Price', 'Twice'], ['Tea', 4, '=B2*2'], ['Soap', 3, '=B3*2']]).front, c = new PretendCom({ excel: y });
  perform(c, { app: 'excel', do: 'row', args: { values: ['Jam', '6'] } });
  assert.deepEqual(l.Range('A4:C4').Formula, [['Jam', 6, '=B4*2']]);
});

test('a table on an empty sheet looks finished, and undo leaves the sheet empty and plain', () => {
  const x = excel(), s = x.open([]).front, com = new PretendCom({ excel: x }), go = (what, args) => perform(com, { app: 'excel', do: what, args });
  const r = go('write', { at: 'A1', rows: [['Item', 'Price', 'Year', 'Growth'], ['Tea', '1400.5', '2026', '0.125'], ['Soap', '20', '2025', '-0.04'], ['Total', '=SUM(B2:B3)', '', '']] });
  assert.deepEqual(['B2', 'C2', 'D2', 'A2'].map((a) => s.look(a).NumberFormat), ['#,##0.00', 'General', '0.0%', 'General']);
  assert.deepEqual([s.look('A1').ink.Bold, s.look('A2').ink.Bold, s.look('B4').ink.Bold, s.look('B1').HorizontalAlignment, s.look('A1').fill !== null], [true, false, true, -4152, true]);
  assert.match(pack.told('excel', { do: 'write' }, r), /Its head, number formats and widths are set/);
  go('undo', { step: r.undo });
  assert.deepEqual([s.Range('A1').Formula, s.look('A1').ink.Bold, s.look('A1').fill, s.look('B2').NumberFormat], ['', false, null, 'General']);
  go('undo', { step: r.undo, redo: true });
  assert.deepEqual([s.Range('B4').Formula, s.look('A1').ink.Bold], ['=SUM(B2:B3)', true]);
});

test('a first row that is a row like the others does not become a head, and figures get the format that they need', () => {
  const { neat } = require('../src/main/office/neat'), of = (rows) => neat(rows, rows), format = (name, ...all) => of([['Item', name], ...all.map((v, i) => [`x${i}`, v])])?.looks.find((l) => l.looks.NumberFormat)?.looks.NumberFormat || '';
  assert.equal(of([['Mon', 'Gym'], ['Tue', 'Swim'], ['Wed', 'Rest']]), null);
  assert.equal(of([[1, 2], [3, 4]]), null);
  assert.ok(of([['Name', 'E-mail'], ['Ada', 'ada@example.com'], ['Bo', 'bo@example.com']]));
  assert.deepEqual([format('Price', 4, 2.5), format('Revenue', 12000, 800), format('Year', 2024, 2025), format('Order no', 10001, 10002), format('Growth', 0.12, -0.03), format('Visitors', 1200, 80), format('Rating', 4.5, 4.1), format('Rooms', 3, 2)], ['#,##0.00', '#,##0', '', '', '0.0%', '#,##0', '', '']);
});

test('a formula that used a row which is taken out is told, and not left to be found some day', () => {
  const x = excel(), s = x.open([['Item', 'Price'], ['Tea', 4], ['Milk', 2], ['Tea', 4], ['Rice', 7]]).front, com = new PretendCom({ excel: x });
  s.Range('E1').Formula = '=B4*2';
  const r = perform(com, { app: 'excel', do: 'clean', args: { twice: true } });
  assert.equal(r.rows, 1);
  assert.match(cleaned(r, { twice: true }), /^I took out 1 row that was there twice; 3 are left\. 1 formula elsewhere used what is gone and shows an error now: Sheet1!E1\.$/);
});

test('a list is made clean, rows that are there twice only go when asked, and all of it can be taken back', () => {
  const x = excel(), rows = [['Name', 'Code', 'Paid'], ['Ada ', 'x', 4], ['', '', ''], ['Bo  Lee', 'y', 2], ['ada', 'x', 4], ['Cy', 'z', 9], ['Total', '', '=SUM(C2:C6)']], s = x.open(rows).front, com = new PretendCom({ excel: x });
  s.Range('B2').Formula = "'007 ";
  const all = (at) => s.Range(at).Formula, was = JSON.stringify(all('A1:C7')), first = perform(com, { app: 'excel', do: 'clean', args: {} });
  assert.deepEqual([first.rows, first.cells, first.twice], [1, 3, 0], 'Ada has another code than ada');
  assert.deepEqual(all('A1:C6'), [['Name', 'Code', 'Paid'], ['Ada', '007', 4], ['Bo Lee', 'y', 2], ['ada', 'x', 4], ['Cy', 'z', 9], ['Total', '', '=SUM(C2:C5)']]);
  assert.equal(s.Range('B2').Value, '007', 'a code keeps its noughts');
  const second = perform(com, { app: 'excel', do: 'clean', args: { twice: true, by: ['Name'] } });
  assert.deepEqual([second.rows, second.left, s.Range('A5').Formula, s.Range('C5').Formula], [1, 3, 'Total', '=SUM(C2:C4)']);
  assert.equal(perform(com, { app: 'excel', do: 'clean', args: { twice: true } }).rows, 0);
  perform(com, { app: 'excel', do: 'undo', args: { step: second.undo } });
  perform(com, { app: 'excel', do: 'undo', args: { step: first.undo } });
  assert.equal(JSON.stringify(all('A1:C7')), was);
  assert.equal(s.Range('B2').Value, '007 ');
  perform(com, { app: 'excel', do: 'undo', args: { step: first.undo, redo: true } });
  assert.deepEqual(all('A6:C6'), [['Total', '', '=SUM(C2:C5)']]);
  s.Range('A2').Formula = 'Eve';
  assert.throws(() => perform(com, { app: 'excel', do: 'undo', args: { step: first.undo } }), /changed since/);
});

test('another list below the gap is not touched, and a total stays below when its list is sorted', () => {
  const x = excel(), s = x.open([['Item', 'Price'], ['Tea', 4], ['Milk', 2], ['Rice', 7], ['Total', '=SUM(B2:B4)'], ['', ''], ['Name', 'Town'], ['Ada', 'Rome'], ['Ada', 'Rome']]).front, com = new PretendCom({ excel: x });
  assert.deepEqual(perform(com, { app: 'excel', do: 'clean', args: { twice: true } }).rows, 0);
  perform(com, { app: 'excel', do: 'sort', args: { at: '', by: [{ column: 'Price', down: true }] } });
  assert.deepEqual(s.Range('A1:A5').Formula.flat(), ['Item', 'Rice', 'Tea', 'Milk', 'Total']);
  const y = excel(), t = y.open([['Item', 'Price'], ['Tea', 4], ['', ''], ['Milk', 2], ['', ''], ['', ''], ['Rice', 7]]).front, r = perform(new PretendCom({ excel: y }), { app: 'excel', do: 'clean', args: {} });
  assert.deepEqual([r.at, r.rows, t.Range('A1:A4').Formula.flat()], ['Sheet1!A1:B7', 3, ['Item', 'Tea', 'Milk', 'Rice']], 'its own rows below a gap belong to the list');
});

test('a total row sums what can be summed, and the top row stays in view', () => {
  const x = excel(), s = x.open([['Item', 'Price', 'Year', 'Rating'], ['Tea', 4, 2024, 4.5], ['Milk', 2.5, 2025, 4]]).front, com = new PretendCom({ excel: x });
  s.Range('B2:B3').NumberFormat = '#,##0.00';
  const r = perform(com, { app: 'excel', do: 'totals' });
  assert.deepEqual([r.row, r.sums, s.Range('A4:D4').Formula[0]], [4, [['Price', 6.5]], ['Total', '=SUM(B2:B3)', '', '']]);
  assert.deepEqual([s.look('A4').ink.Bold, s.look('B4').NumberFormat], [true, '#,##0.00']);
  assert.throws(() => perform(com, { app: 'excel', do: 'totals' }), /a total already, in row 4/);
  perform(com, { app: 'excel', do: 'undo', args: { step: r.undo } });
  assert.deepEqual([s.Range('A4:D4').Formula[0], s.look('B4').NumberFormat], [['', '', '', ''], 'General']);
  const h = perform(com, { app: 'excel', do: 'hold' });
  assert.deepEqual([x.ActiveWindow.FreezePanes, x.ActiveWindow.SplitRow], [true, 1]);
  perform(com, { app: 'excel', do: 'undo', args: { step: h.undo } });
  assert.equal(x.ActiveWindow.FreezePanes, false);
});

test('sorting, totals and the like are understood at once, and other things that sound like it are not', () => {
  const by = (s) => { const w = wishOf(s, 'excel'); return w?.do === 'sort' ? w.args.by.map((b) => `${b.column}${b.down ? ' down' : ''}`).join() : w?.do || null; };
  for (const [s, is] of Object.entries({
    'sort by price': 'price', 'Sort this table by price descending.': 'price down', 'can you sort it by date, newest first': 'date down', 'sort the list by highest price': 'price down', 'order by name a to z': 'name',
    'sort by country and city': 'country,city', 'sort this by price from low to high': 'price', 'add a total row': 'totals', 'add totals': 'totals', 'total this up': 'totals', 'put a total at the bottom': 'totals', 'freeze the top row': 'hold', 'freeze the header': 'hold',
    'autofit the columns': 'format', 'make the columns fit': 'format', 'clear the filter': 'filter', 'show all rows': 'filter',
    'sort my photos by date': null, 'sort by colour': null, 'add a total of 12 rows': null, 'order me a pizza': null, 'show me everything about cats': null, 'freeze': null,
  })) assert.equal(by(s), is, s);
  assert.equal(wishOf('sort by price', 'word'), null);
});

test('a table of contents stands under the title and above the first heading, and page numbers come once', () => {
  const w = word(), d = w.open('', 'R.docx', 'C:\\D'), com = new PretendCom({ word: w }), go = (what, args = {}) => perform(com, { app: 'word', do: what, args });
  assert.throws(() => go('contents'), /no headings to list yet/);
  go('write', { blocks: toBlocks('# Heat pumps\n\nIn short.\n\n## Cost\n\nMuch.\n\n## Noise\n\nLittle.') });
  const was = d.plain, r = go('contents');
  assert.equal(r.headings, 2);
  assert.match(d.plain, /^Heat pumps\nContents\nCost\t1\nNoise\t1\nIn short\.\nCost\n/);
  assert.deepEqual([d.lookAt('Contents', 'Bold'), d.lookAt('Contents', 'Size'), d.seen.find(([, t]) => t === 'Contents')[0]], [-1, 14, -1]);
  assert.equal(go('contents').updated, true);
  d.contents = [];
  d.Undo();
  go('undo', { step: r.undo });
  assert.equal(d.plain, was);
  const n = go('numbers'), at = () => d.Sections.Item(1).fields.length;
  assert.equal(at(), 1);
  assert.throws(() => go('numbers'), /page numbers already/);
  go('undo', { step: n.undo });
  assert.equal(at(), 0);
});

test('what is a total and what is a row like the others', () => {
  const { isTotal } = require('../src/main/office/neat'), is = (...row) => isTotal(row, row);
  for (const row of [['Total', '=SUM(B2:B9)'], ['Grand total:', 40], ['', '=SUM(B2:B9)'], ['Total costs', 12], ['Average', '=AVERAGE(B2:B9)']]) assert.ok(is(...row), row.join());
  for (const row of [['Ada', '=AVERAGE(C2:E2)'], ['Total Wine', 40], ['Tea', 4], ['Sum it up Ltd', 3], ['Milk', '=B2*C2']]) assert.ok(!is(...row), row.join());
});

test('writing into a sheet that has its own look leaves the look alone, and "neat" keeps what somebody chose', () => {
  const x = excel(), s = x.open(SHOP).front, com = new PretendCom({ excel: x }), go = (what, args) => perform(com, { app: 'excel', do: what, args });
  s.Range('B2').NumberFormat = '0.000';
  s.Range('A1').Interior.Color = 0x00ff00;
  go('write', { at: 'B2', rows: [['5']] });
  assert.deepEqual([s.look('B2').NumberFormat, s.look('A1').ink.Bold], ['0.000', false]);
  s.Range('B2:B4').NumberFormat = '0.000';
  const r = go('neat', {});
  assert.deepEqual([s.look('B3').NumberFormat, s.look('A1').ink.Bold], ['0.000', true]);
  assert.equal(s.look('A1').fill, 0x00ff00);
  go('undo', { step: r.undo });
  assert.deepEqual([s.look('A1').ink.Bold, s.look('B1').fill, s.look('A1').fill], [false, null, 0x00ff00]);
  assert.throws(() => perform(new PretendCom({ excel: (() => { const e = excel(); e.open([[1, 2], [3, 4]]); return e; })() }), { app: 'excel', do: 'neat', args: {} }), /no row of headings/);
});

test('a chart leaves the total out, and a change tells what it breaks elsewhere', () => {
  const x = excel(), s = x.open([['Item', 'Price'], ['Tea', 4], ['Soap', 2], ['Total', '=SUM(B2:B3)'], ['', ''], ['Each', '=B4/B3']]).front, com = new PretendCom({ excel: x }), go = (what, args) => perform(com, { app: 'excel', do: what, args });
  const r = go('chart', { at: 'A1:B4', type: 'pie' });
  assert.deepEqual([s.charts[0].source, s.charts[0].Chart.ChartTitle.Text, s.charts[0].labels.DataLabels.ShowPercentage], ['A1:B3', 'Price by Item', true]);
  assert.match(pack.told('excel', { do: 'chart' }, r), /without the row of totals/);
  const w = go('write', { at: 'B3', rows: [['0']] });
  assert.match(pack.told('excel', { do: 'write' }, w), /broken cells elsewhere: .*B6 \(#DIV\/0!\)/);
  assert.equal(go('write', { at: 'B3', rows: [['0']] }).broke, undefined, 'what was broken before is not told as new');
});

test('years at the side of a chart are its labels, not figures of their own', () => {
  const x = excel(), s = x.open([['Year', 'Note', 'Sales'], [2024, 'a', 40], [2025, 'b', 55]]).front, com = new PretendCom({ excel: x });
  perform(com, { app: 'excel', do: 'chart', args: { at: 'A1:C3', type: 'line' } });
  assert.deepEqual([s.charts[0].source, s.charts[0].Chart.ChartTitle.Text, s.charts[0].labels.XValues !== null, s.charts[0].Chart.HasLegend], ['C1:C3', 'Sales by Year', true, false]);
  assert.throws(() => perform(new PretendCom({ excel: (() => { const e = excel(); e.open([['A', 'B'], ['x', 'y']]); return e; })() }), { app: 'excel', do: 'chart', args: { at: '' } }), /no figures here/);
});

test('links and bold words land where they belong, also when a link comes before them', () => {
  const w = word(), d = w.open('Intro', 'Doc.docx', 'C:\\Docs'), com = new PretendCom({ word: w });
  const r = perform(com, { app: 'word', do: 'write', args: { blocks: toBlocks('See [the page](https://a.example) and **this**, then [more](https://b.example)\n\n| City | Price |\n|---|---|\n| [Oslo](https://oslo.example) **now** | $90 |\n| Rome | $1,200 |') } });
  assert.deepEqual(d.links.map((l) => l[0]).sort(), ['Oslo', 'more', 'the page']);
  assert.deepEqual([d.lookAt('this', 'Bold'), d.lookAt('and', 'Bold'), d.lookAt('now', 'Bold')], [-1, 0, -1]);
  assert.deepEqual(d.grids[0].fits, [1, 2], 'as wide as its words need, and then as the page');
  perform(com, { app: 'word', do: 'undo', args: { step: r.undo } });
  assert.equal(d.plain, 'Intro\n');
});

test('PowerPoint: a front page first, and a word when a slide is too full', async (t) => {
  const p = powerpoint(), show = p.open(), b = office(t, { powerpoint: p });
  await b.go('slides add: Sales in 2026\\n- For the board');
  assert.deepEqual([show.slides[0].layout, show.slides[0].shapes.map((s) => s.TextFrame.TextRange.Text)], [1, ['Sales in 2026', 'For the board']]);
  assert.match(await b.go(`slides add: Much\\n${Array.from({ length: 11 }, (_, i) => `- Point ${i}`).join('\\n')}`), /too much to read on one slide/);
  assert.equal(show.slides[1].layout, 2);
});

test('a draft: files go with it, a better version takes its place, and what is missing is asked before sending', async (t) => {
  const o = outlook(), b = office(t, { outlook: o }), file = path.join(b.dir, 'offer.pdf');
  fs.writeFileSync(file, 'x');
  o.signature = '<p>Dana Fox, Sales</p>';
  b.talk.on('approval', (a) => a && setTimeout(() => b.agent.answer(true), 5));
  assert.match(await b.go(`outlook draft dana@example.com | Offer | Dear Dana, the offer is attached.\\nattach: ${file}`), /with offer\.pdf, and has their signature\.(?! Look)/);
  assert.deepEqual([o.drafts[0].attached, /attach:/.test(o.drafts[0].HTMLBody)], [[file], false]);
  assert.match(await b.go(`outlook draft dana@example.com | Offer | Hi\\nattach: ${path.join(b.dir, 'none.pdf')}`), /there is no file .*none\.pdf/);
  assert.equal(o.drafts.length, 1);
  await b.go('outlook draft anna@example.com | Report | Dear Anna, please find the report attached. [Your name]', 'outlook draft anna@example.com | Report for May | Dear Anna, please find the report attached.', 'outlook send');
  assert.deepEqual([o.drafts.length, o.sent.map((m) => m.Subject)], [1, ['Report for May']]);
  assert.match(JSON.stringify(b.questions), /The text speaks of an attachment, but nothing is attached\. Send “Report for May” to anna@example\.com anyway\?/);
});

test('an open file with changes that are not saved does not go along in its older state', async (t) => {
  const w = word(), o = outlook(), b = office(t, { word: w, outlook: o }), d = w.open('Offer 2,150', 'offer.docx', b.dir), file = path.join(b.dir, 'offer.docx');
  fs.writeFileSync(file, 'x');
  assert.match(await b.go('word write: one line more', `outlook draft dana@example.com | Offer | The offer is attached.\\nattach: ${file}`), /offer\.docx is open in Word with changes that are not saved.*word save/);
  assert.equal(o.drafts.length, 0);
  await b.go('word save', `outlook draft dana@example.com | Offer | The offer is attached.\\nattach: ${file}`);
  assert.deepEqual([d.Saved, o.drafts.length], [true, 1]);
  const hears = (s) => pack.notes.find((n) => n.key === 'office-outlook').asked.test(s);
  for (const s of ['attach this offer to that mail to Dana', 'put the budget in the reply', 'add the plan to that email']) assert.ok(hears(s), s);
  for (const s of ['write the offer', 'put the picture in the corner', 'send her a message']) assert.ok(!hears(s), s);
});

test('the right document: one that is named, the one of the window, and the same all through a job', async (t) => {
  const w = word(), a = w.open('A', 'Alpha.docx', 'C:\\D'), z = w.open('Z', 'Zeta.docx', 'C:\\D'), b = office(t, { word: w });
  b.script.push({ text: 'word write: one\nword read\n' }, { text: 'word write: two\n' }, { text: 'done ok\n' });
  const { ask } = b.helper;
  b.helper.ask = async (...x) => {
    const got = await ask(...x);
    w.docs.sort((p) => (p === a ? -1 : 1)); // the user turns to the other one
    return got;
  };
  b.agent.send('do it');
  await b.idle();
  assert.equal(z.plain, 'Z\none\ntwo\n');
  assert.equal(a.plain, 'A\n');
  await b.go('word use alpha', 'word write: here');
  assert.equal(a.plain, 'A\nhere\n');
  assert.match(await b.go('word use beta'), /no document called “beta” is open; there is/);
  b.com.windows = { 7: { Application: w, Document: z, Selection: { Range: z.Range(0, 1) } } };
  b.input.windows.push({ id: 7, title: 'Zeta', exe: 'winword', front: false });
  await b.office.ask('word', 'write', { blocks: toBlocks('by window') }, { hwnd: 7 });
  assert.match(z.plain, /by window/);
});

test('Protected View may be read but is not written in, and no other document takes its place', () => {
  const w = word(), other = w.open('Other', 'Other.docx', 'C:\\D'), safe = word().open('From the web', 'Web.docx', 'C:\\D'), com = new PretendCom({ word: w });
  w.shielded = [{ Caption: 'Web.docx', Document: safe }];
  const go = (what, args) => perform(com, { app: 'word', do: what, args, title: 'Web.docx  -  Protected View - Word' });
  assert.equal(go('read', {}).text, 'From the web');
  assert.throws(() => go('write', { blocks: toBlocks('x') }), { code: 'protected' });
  assert.equal(other.plain, 'Other\n');
});

test('saving: a name is needed the first time, and another file is only replaced with a yes', async (t) => {
  const w = word(), d = w.open('New', 'Document1'), b = office(t, { word: w });
  assert.match(await b.go('word save'), /never saved, so it needs a name/);
  await b.go('word save as Plan');
  assert.deepEqual(w.files.at(-1), [path.win32.join(b.dir, 'Plan.docx'), 16]);
  assert.equal(d.Name, 'Plan.docx');
  assert.equal(w.DisplayAlerts, -1);
  await b.go('word pdf');
  assert.match(w.files.at(-1)[0], /Plan\.pdf$/);
});

test('sentences that are certain are done at once, without the model', async (t) => {
  const x = excel(), s = x.open(SHOP).front, w = word(), d = w.open('Some words here', 'L.docx', 'C:\\D'), b = office(t, { excel: x, word: w });
  const say = async (text) => (await b.talk.submit(text), await b.answered(), b.captions.at(-1));
  assert.equal(await say('Sum column B'), 'Column B adds up to 7.5.');
  s.Range('B5').Formula = '=SUM(B2:B4)';
  assert.equal(await say('what’s the total of column B?'), 'Column B adds up to 7.5.');
  s.Range('B5').Formula = '';
  assert.equal(await say('add a row with Tea, 4'), 'Added Tea and 4.');
  assert.deepEqual(s.Range('A5:B5').Formula, [['Tea', 4]]);
  assert.equal(b.journal.jobs[0].how, 'instant');
  await b.back.run(b.journal.jobs[0]);
  assert.equal(s.Range('A5').Formula, '');
  assert.match(await say('what’s in this spreadsheet?'), /Costs\.xlsx has 3 rows and 3 columns: Item, Price and Kind\./);
  assert.equal(await say('make this table look professional'), 'It has a clear head, number formats and fitting columns now.');
  assert.equal(s.look('A1').ink.Bold, true);
  assert.equal(await say('make a bar chart of this'), 'Here’s Price by Item, beside your data.');
  assert.deepEqual([s.charts[0].source, s.charts[0].kind], ['A1:A4,B1:B4', 57], 'a column of words is not drawn');
  await b.back.run(b.journal.jobs[0]);
  assert.equal(s.charts.length, 0);
  assert.equal(await say('sort this by price, cheapest first'), 'Sorted by price.');
  assert.deepEqual(s.Range('B2:B4').Formula.flat(), [1, 2.5, 4]);
  assert.match(await say('sort by weight'), /There is no column “weight”; there is item, price, kind/i);
  assert.equal(await say('add a total row'), 'The total is in row 5: Price 7.5.');
  await b.back.run(b.journal.jobs[0]);
  assert.equal(s.Range('A5').Formula, '');
  s.Range('A5:C5').Formula = s.Range('A4:C4').Formula;
  assert.equal(await say('clean up this data'), 'It was clean already. 1 row is there twice. Say “remove the duplicates” to take it out.');
  assert.equal(await say('remove the duplicates'), 'I took out 1 row that was there twice; 3 are left.');
  assert.equal(await say('freeze the top row'), 'The top row stays in view now.');
  b.input.windows.forEach((v) => (v.front = v.exe === 'winword'));
  d.sel = [5, 10];
  await say('make the selected text bold');
  assert.equal(d.lookAt('words', 'Bold'), -1);
  assert.equal(d.lookAt('here', 'Bold'), 0);
  assert.deepEqual([b.requests.length, b.log.length], [0, 0]);
  b.helper.fails = new ComError('busy', 'it is busy');
  await say('make the selected text bold');
  assert.deepEqual(b.log, ['key ctrl+b'], 'then it goes the way it always did');
});

test('what those sentences are, and what they are not', () => {
  assert.deepEqual(wishOf('add a row with Milk and 2', 'excel').args.values, ['Milk', '2']);
  // The "and" that closes a list parts the last two cells when one of them is a figure.
  const { cellsOf } = require('../src/main/office/wishes'), { looksOf } = require('../src/main/office/looks');
  assert.deepEqual(['Tea, 4 and 2.50', 'Tea, €3.50 and 12/05/2026', 'Salt and Pepper, 3', 'Bread, Salt and Pepper', 'Tea, 3,50', '1,200.50, Rent', 'Tea; 4; 2.50', 'Ann, ages 4 and 5', 'Anna, 3 and a half'].map(cellsOf),
    [['Tea', '4', '2.50'], ['Tea', '€3.50', '12/05/2026'], ['Salt and Pepper', '3'], ['Bread', 'Salt and Pepper'], ['Tea', '3,50'], ['1,200.50', 'Rent'], ['Tea', '4', '2.50'], ['Ann', 'ages 4 and 5'], ['Anna', '3 and a half']]);
  assert.deepEqual(wishOf('add a row with Tea, 4 and 2.50', 'excel').args.values, ['Tea', '4', '2.50']);
  // "underlined" is a look of its own, and "not underlined" and "unbold" take one away.
  assert.deepEqual(looksOf('italic, underlined', 'word'), { looks: { 'Font.Italic': true, 'Font.Underline': 1 }, unknown: [] });
  assert.deepEqual([looksOf('underline', 'excel').looks, looksOf('not underlined', 'word').looks, looksOf('unbold', 'word').looks], [{ 'Font.Underline': 2 }, { 'Font.Underline': 0 }, { 'Font.Bold': false }]);
  assert.deepEqual(wishOf('underline the selected text', 'word'), { do: 'format', args: { on: 'selection', at: 'selection', looks: { 'Font.Underline': 1 } } });
  assert.deepEqual(wishOf('make the selection italic and underlined', 'word')?.args.looks, { 'Font.Italic': true, 'Font.Underline': 1 });
  for (const s of ['save as pdf', 'export as PDF', 'save as a PDF file please', 'export to pdf']) for (const app of ['word', 'excel', 'powerpoint']) assert.deepEqual(wishOf(s, app), { do: 'pdf' }, s);
  for (const s of ['save as', 'save as pdf and send it to Ana', 'save as pdf then close it', 'export as a picture']) assert.equal(wishOf(s, 'word'), null, s);
  assert.equal(wishOf('save as pdf', 'outlook'), null);
  for (const s of ['how many words are in this document', 'word count', 'what’s the word count', 'how long is this essay', 'how many pages does this document have']) assert.equal(wishOf(s, 'word')?.do, 'count', s);
  for (const s of ['add page numbers', 'number the pages', 'put page numbers in the footer', 'insert page numbers at the bottom of every page']) assert.equal(wishOf(s, 'word')?.do, 'numbers', s);
  for (const s of ['add a table of contents', 'insert a table of contents at the top', 'update the table of contents']) assert.equal(wishOf(s, 'word')?.do, 'contents', s);
  for (const s of ['how many words are in this sentence I am about to say', 'how long is the river nile', 'add page numbers starting on page three']) assert.equal(wishOf(s, 'word'), null, s);
  for (const s of ['make this sheet look nice', 'tidy up this table', 'format the spreadsheet properly']) assert.equal(wishOf(s, 'excel')?.do, 'neat', s);
  assert.deepEqual(['make a pie chart of this data', 'create a graph from the selected cells', 'draw a chart of our sales in May', 'tidy up my data'].map((s) => wishOf(s, 'excel')?.args.type), ['pie', 'column', undefined, undefined]);
  for (const s of ['remove the duplicates', 'delete duplicate rows', 'get rid of all the duplicates in this list']) assert.deepEqual(wishOf(s, 'excel'), { do: 'clean', args: { twice: true } }, s);
  for (const s of ['clean up this data', 'remove the empty rows', 'delete all blank rows from this sheet']) assert.deepEqual(wishOf(s, 'excel'), { do: 'clean', args: {} }, s);
  assert.equal(wishOf('remove the duplicate photos', 'excel'), null);
  assert.equal(cleaned({ rows: 2, cells: 1, twice: 3, left: 9 }), '2 empty rows are gone, and 1 cell had spaces too many. 3 rows are there twice. Say “remove the duplicates” to take them out.');
  assert.equal(cleaned({ rows: 3, left: 41 }, { twice: true }), 'I took out 3 rows that were there twice; 41 are left.');
  for (const s of ['make the selected text shorter', 'sum column B and put it below', 'add a row with the total', 'add a row for each day', 'what’s in this email?', 'save this', 'make it nice', 'sum up this document']) assert.equal(wishOf(s, 'excel'), null, s);
  assert.equal(wishOf('sum column B', 'word'), null);
  // Counting and the mean are asked in plain words too, and so are number formats.
  for (const [s, how] of [['count column B', 'Count'], ['how many numbers are in column B', 'Count'], ['average of column B', 'Average'], ['what’s the sum of column B', 'Sum']]) assert.deepEqual(wishOf(s, 'excel'), { do: 'total', args: { how, column: 'B' } }, s);
  for (const [s, f] of [['make the selected cells a percentage', '0%'], ['format the selected cells as a date', 'yyyy-mm-dd'], ['make the selected numbers two decimals', '0.00']]) assert.equal(wishOf(s, 'excel')?.args.looks.NumberFormat, f, s);
  for (const s of ['count column B', 'average of column B']) assert.equal(wishOf(s, 'word'), null, s);
  assert.equal(wishOf('how many numbers are in column B and C', 'excel'), null);
  assert.equal(wishOf('make the selected text bold', 'outlook'), null);
});

test('the lines for a program go along only with that program', (t) => {
  const keys = (about) => notesFor(about).filter((n) => /^office-/.test(n.key)).map((n) => n.key);
  assert.deepEqual(keys({ app: 'word', text: 'fix the table in excel' }), []);
  const b = office(t, { word: word() });
  assert.deepEqual(keys({ app: 'word', text: 'make it nicer' }), ['office-word']);
  assert.deepEqual(keys({ app: 'web', text: 'put the prices into Excel' }), ['office-excel']);
  assert.deepEqual(keys({ app: 'web', text: 'what is the word for that' }), []);
  b.helper.missing.add('word');
  assert.deepEqual(keys({ app: 'word', text: 'make it nicer' }), []);
  for (const n of pack.notes) assert.ok(n.text.length < 1100, `${n.key} ${n.text.length}`);
});

test('where Office can’t be reached the next way may take over', async (t) => {
  const b = office(t, { word: word() });
  b.com.installed = [];
  b.script.push({ text: 'word read\nelse key ctrl+a\n' }, { text: 'done ok\n' });
  b.agent.send('read it');
  await b.idle();
  assert.ok(b.log.includes('key ctrl+a'), b.log.join());
  assert.throws(() => OPS.get('word').parse('dance'), /word does not know that/);
});

test('the helper: time limits, a new worker after a hang, a stop, and one job after the other', async () => {
  const made = [];
  const helper = new Helper({ limit: 60, long: 200, make: (stop) => {
    const w = Object.assign(new EventEmitter(), { stop, done: false, unref() {}, terminate() { w.done = true; }, postMessage(m) {
      if (m.do === 'hang') return void (w.stuck = m);
      setTimeout(() => w.emit('message', m.do === 'fail' ? { id: m.id, error: { code: 'missing', message: 'no' } } : { id: m.id, result: m.do }), 5);
    } });
    made.push(w);
    return w;
  } });
  assert.equal(await helper.ask({ app: 'word', do: 'read' }), 'read');
  const [hung, next] = [helper.ask({ app: 'word', do: 'hang' }), helper.ask({ app: 'excel', do: 'read' })];
  await assert.rejects(hung, { code: 'slow' });
  assert.equal(await next, 'read');
  assert.equal(made.length, 2);
  assert.equal(made[0].stop[0], 1, 'the old one does nothing more');
  made[0].emit('message', { id: made[0].stuck.id, result: 'late' });
  assert.ok(made[0].done);
  await assert.rejects(helper.ask({ app: 'word', do: 'fail' }), { code: 'missing' });
  assert.ok(helper.missing.has('word'));
  const c = new AbortController(), stopped = helper.ask({ app: 'word', do: 'hang' }, { signal: c.signal });
  setTimeout(() => c.abort(), 10);
  await assert.rejects(stopped, { code: 'stopped' });
  helper.end();
});

/** What he answers, without the model. */
const say = async (b, text) => (await b.talk.submit(text), await b.answered(), assert.equal(b.requests.length, 0, text), b.captions.at(-1));

test('a formula goes down as far as the list, and what stands in the way is asked about', async (t) => {
  const x = excel(), s = x.open([['Item', 'Price', 'With tax'], ['Tea', 4, '=B2*2'], ['Soap', 2.5, ''], ['Milk', 1, ''], ['Total', '=SUM(B2:B4)', '']]).front, b = office(t, { excel: x });
  x.books[0].sel = 'C2';
  assert.equal(await say(b, 'fill this formula down'), 'Filled down 2 rows.');
  assert.deepEqual(s.Range('C2:C5').Formula.flat(), ['=B2*2', '=B3*2', '=B4*2', ''], 'the total is no row of the list');
  s.fill([[], [], ['', '', 9]]);
  b.agent.consent = async (q) => (assert.match(q, /Write over 2 filled cells/), { yes: false });
  assert.equal(await say(b, 'copy this formula down'), 'I left it as it is.');
  x.books[0].sel = 'E9';
  assert.match(await say(b, 'fill down'), /The cell you are in is empty/);
});

test('a column goes to the other sheet with its results, never over what is there', async (t) => {
  const x = excel(), book = x.open([['Item', 'Price', 'Twice'], ['Tea', 4, '=B2*2'], ['Soap', 2.5, '=B3*2']]), s = book.front, two = book.Worksheets.Add(null, s), b = office(t, { excel: x });
  book.front = s;
  assert.equal(await say(b, 'copy column B into the other sheet'), '“Price” is on “Sheet2” now, in column B, with 2 rows.');
  assert.equal(await say(b, 'copy the twice column to the other sheet'), '“Twice” is on “Sheet2” now, in column C, with 2 rows. The formulas went as their results.');
  assert.deepEqual(two.Range('B1:C3').Formula, [['Price', 'Twice'], [4, 8], [2.5, 5]]);
  await say(b, 'copy column B to sheet2'); // B is taken by now
  assert.deepEqual(two.Range('B1:D3').Formula.map((r) => r[2]), ['Price', 4, 2.5]);
  assert.equal(s.Range('C2').Formula, '=B2*2');
  book.Worksheets.Add(null, two);
  book.front = s;
  assert.match(await say(b, 'copy column B into the other sheet'), /There are 2 other sheets, Sheet2, Sheet3; say which one/);
});

test('the head, one column and doubles in one column', async (t) => {
  const x = excel(), s = x.open(SHOP).front, b = office(t, { excel: x }), asked = [];
  b.agent.consent = async (q) => (asked.push(q), { yes: asked.length > 1 });
  await say(b, 'make the first row bold');
  assert.deepEqual([s.look('A1').ink.Bold, s.look('A2').ink.Bold], [true, false]);
  await say(b, 'make the price column bold');
  assert.deepEqual([s.look('B3').ink.Bold, s.look('A3').ink.Bold], [true, false]);
  x.books[0].sel = 'C3';
  assert.equal(await say(b, 'remove the duplicates in this column'), 'I left it as it is.');
  assert.deepEqual(asked, ['Take out the row with the same “Kind” as one above?']);
  assert.equal(s.Range('A4').Formula, 'Milk');
  assert.equal(await say(b, 'remove the duplicates in this column'), 'I took out 1 row that was there twice; 2 are left.');
  assert.equal(await say(b, 'sort this by the second column'), 'Sorted by the second column.');
  assert.deepEqual(s.Range('A2:A3').Formula.flat(), ['Soap', 'Tea']);
  x.books[0].sel = 'B2';
  assert.equal(await say(b, 'what is the total of this column'), 'This column adds up to 6.5.');
});

test('sentences about sheets that are for the model', () => {
  for (const s of ['make the first row of every sheet bold and add a total', 'make the first attempt better', 'copy column B', 'copy column B and mail it to dana', 'copy column B to a new workbook', 'fill down the form', 'fill this in', 'scroll down', 'copy this', 'copy this down for dana', 'make the wide column with the long text shorter somehow', 'remove the duplicates in this column and sort it', 'sum up this column in one sentence for me'])
    assert.equal(wishOf(s, 'excel'), null, `${s}: ${JSON.stringify(wishOf(s, 'excel'))}`);
  for (const s of ['make the first row bold', 'fill this formula down', 'copy column B into the other sheet']) assert.equal(wishOf(s, 'word'), null, s);
});

test('the row one is on, with the names of its columns, and nothing where there is none', () => {
  const x = excel(), book = x.open(SHOP), com = new PretendCom({ excel: x }), here = () => perform(com, { app: 'excel', do: 'here', args: {} });
  book.sel = 'B3';
  const got = here();
  assert.deepEqual([got.at, got.head, got.row], [3, ['Item', 'Price', 'Kind'], ['Soap', '2.5', 'Home']]);
  book.sel = 'A1';
  assert.deepEqual(here().row, [], 'the names themselves are no row');
  book.sel = 'F40';
  assert.deepEqual(here().row, []);
});

test('a program that he began for nothing does not live on unseen, and one that the user has is never closed', () => {
  const none = (app, more) => { const com = new PretendCom({}); com.start = () => { const f = PretendCom.prototype.start.call(com, `${app}.Application`); more(com.apps[app], f); return f; }; return com; };
  const begin = (com, app) => perform(com, { app, do: 'create', start: true, args: {} });
  const stopped = () => { throw new ComError('stopped', 'it was stopped'); };
  for (const app of ['word', 'excel', 'powerpoint']) {
    // Stopped while it was starting: showing it fails, as no call goes through any more.
    const com = none(app, (_o, f) => { const { set } = f; f.set = (p, v) => (p === 'Visible' ? stopped() : set(p, v)); });
    assert.throws(() => begin(com, app), { code: 'stopped' });
    assert.equal(com.apps[app].over, true, app);
    // Stopped before there was a document in it.
    const late = none(app, (_o, f) => { const { get } = f; f.get = (p, ...a) => (['Documents', 'Workbooks', 'Presentations'].includes(p) ? stopped() : get(p, ...a)); });
    assert.throws(() => begin(late, app), { code: 'stopped' });
    assert.equal(late.apps[app].over, true, app);
    // One that was in sight before is the user's, even with nothing open in it.
    const theirs = none(app, (o, f) => { o.Visible = true; const { get } = f; f.get = (p, ...a) => (['Documents', 'Workbooks', 'Presentations'].includes(p) ? stopped() : get(p, ...a)); });
    assert.throws(() => begin(theirs, app), { code: 'stopped' });
    assert.equal(theirs.apps[app].over, undefined, app);
    // And one in which something is open by now stays.
    const used = none(app, (o, f) => { const { set } = f; f.set = (p, v) => (o[{ word: 'docs', excel: 'books', powerpoint: 'shows' }[app]].push({}), p === 'Visible' ? stopped() : set(p, v)); });
    assert.throws(() => begin(used, app), { code: 'stopped' });
    assert.equal(used.apps[app].over, undefined, app);
    const fine = new PretendCom({});
    begin(fine, app);
    assert.equal(fine.apps[app].over, undefined, app);
  }
  const open = word();
  open.open('Text');
  assert.throws(() => perform(new PretendCom({ word: open }), { app: 'word', do: 'replace', args: { find: 'nowhere', by: 'x' } }));
  assert.equal(open.over, undefined);
});

test('when Bob closes in the middle of a job, the job gets a moment to let go of the program', async () => {
  const { Worker } = require('node:worker_threads'), made = [];
  // As ../src/main/office/worker.js does it: it lets go once its call comes back, and says so.
  const code = `const { parentPort, workerData: { stop, gone } } = require('worker_threads');
    parentPort.on('message', ({ id }) => {
      while (!Atomics.load(stop, 0)) Atomics.wait(stop, 0, 0, 20);
      Atomics.wait(gone, 1, 0, 60);
      Atomics.store(gone, 0, 1); Atomics.store(stop, 1, 1); Atomics.notify(stop, 1);
      parentPort.postMessage({ id, result: 1 });
    });`;
  const gone = new Int32Array(new SharedArrayBuffer(8));
  const helper = new Helper({ parting: 3000, make: (stop) => { const w = new Worker(code, { eval: true, workerData: { stop, gone } }); made.push(w); return w; } });
  const job = assert.rejects(helper.ask({ app: 'excel', do: 'read' }), { code: 'stopped' }), online = new Promise((r) => { setImmediate(() => made[0].once('online', r)); });
  await online;
  const at = Date.now();
  helper.end();
  assert.equal(gone[0], 1, 'it has let go before Bob is gone');
  assert.ok(Date.now() - at < 2500, 'and nobody waits longer than that takes');
  await job;
  await made[0].terminate();
  // With nothing to do there is nothing to wait for. It is told to go, and ends by itself: see leave.js.
  let over = 0, sign, told = 0;
  const idle = new Helper({ parting: 3000, make: (stop) => Object.assign(new EventEmitter(), { unref() {}, terminate() { over++; }, postMessage(m) { sign = stop; if (Atomics.load(stop, 0)) return void told++; setImmediate(() => this.emit('message', { id: m.id, result: 1 })); } }) });
  await idle.ask({ app: 'word', do: 'read' });
  const t0 = Date.now();
  idle.end();
  assert.ok(Date.now() - t0 < 500);
  assert.deepEqual([Atomics.load(sign, 0), told, over], [1, 1, 0], 'asked to go, and not cut off within a call');
});

test('Excel loses its own undo list when he changes a cell, and he says so once for each workbook', async (t) => {
  const x = excel(), b = office(t, { excel: x });
  x.open(SHOP);
  const said = async (text) => (await b.talk.submit(text), await b.answered(), b.captions.at(-1));
  assert.equal(await said('add a row with Tea, 4'), 'Added Tea and 4.', 'with nothing to lose there is nothing to say');
  x.undoes = true;
  assert.equal(await said('sum column B'), 'Column B adds up to 11.5.');
  assert.equal(await said('add a row with Tea, 4'), 'Added Tea and 4. Ctrl+Z in Excel can’t go back past this any more; “undo that” takes back what I did.');
  assert.equal(await said('add a row with Tea, 4'), 'Added Tea and 4.');
  x.open(SHOP, 'Other.xlsx');
  assert.match(await b.go('excel write E1 Note'), /Tell them: Ctrl\+Z in Excel can’t go back past this/);
  assert.doesNotMatch(await b.go('excel write E2 Note'), /Ctrl\+Z/);
});
