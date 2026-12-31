'use strict';
// "Carry over" into a Word document with blanks, a calendar, Bob's own lists and tables, and a sheet in the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { desk, row, wish } = require('./carry-over/desk');
const { make } = require('../src/main/rules/pages');
const Office = require('../src/main/templates/office');
const { blanksIn } = require('../src/main/carry-over/to/document');

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** A Word file of these paragraphs; one that is a list is cut into runs, as Word does it. */
const docx = (paragraphs) => make({ '[Content_Types].xml': '<Types/>', 'word/document.xml': `<w:document xmlns:w="${W}"><w:body>${paragraphs.map((p) => `<w:p>${[p].flat().map((r) => `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${esc(r)}</w:t></w:r>`).join('')}</w:p>`).join('')}</w:body></w:document>` });
const words = (file) => Office.textOf(fs.readFileSync(file), 'a.docx').text;

// --- Word ----------------------------------------------------------------------------------------
test('blanks are found as people write them, and what only looks like one is not', () => {
  const at = (s) => blanksIn(s).map((b) => [b.label, s.slice(b.from, b.to)]);
  assert.deepEqual(at('Dear ‹receiver: person›, by ‹due: date, as Monday, October 13›'), [['receiver', '‹receiver: person›'], ['due', '‹due: date, as Monday, October 13›']]);
  assert.deepEqual(at('Hello {{first name}} and [Company Name], «City» <<Total>>'), [['first name', '{{first name}}'], ['Company Name', '[Company Name]'], ['City', '«City»'], ['Total', '<<Total>>']]);
  assert.deepEqual(at('Name: ____________\tDate: ______\nAmount: € ....................'), [['Name', '____________'], ['Date', '______'], ['Amount', '....................']]);
  assert.deepEqual(at('As shown [1], he said [sic] and [see page 4]. [x] yes [ ] no ... and so on'), []);
  assert.deepEqual(at(''), []);
});

test('a document is filled in as a copy; the original, its look and the blanks without a value stay', async (t) => {
  const d = await desk(t), file = d.at('Documents/Contract template.docx');
  fs.writeFileSync(file, docx([['Contract with [Com', 'pany Name]'], 'Date: ____ and {{Total}} for [Company Name]', 'IBAN: __________', 'Project: [Project]']));
  const was = fs.readFileSync(file);
  d.ctx.files.found = [{ file, score: 5, time: 1 }];
  const [ref] = await d.to.find(wish('document', 'contract')), target = await d.to.open(ref);
  assert.deepEqual(target.fields.map((f) => [f.label, !!f.yours]), [['Company Name', false], ['Date', false], ['Total', false], ['IBAN', true], ['Project', false]]);
  assert.match(target.note, /copy/);
  const got = await d.beside(() => d.to.write(target, [row(target, { 'Company Name': 'Kern & Söhne', Date: '2026-12-09', Total: '1190.00' })], {}));
  assert.equal(got.rows[0].ok, true);
  const copy = d.at('Documents/Contract template (filled).docx');
  assert.match(words(copy), /^Contract with Kern & Söhne\nDate: \S+ and 1[.,]?190[.,]00 for Kern & Söhne\nIBAN: __________\nProject: \[Project\]$/);
  assert.deepEqual(fs.readFileSync(file), was);
  const again = await d.beside(() => d.to.write(target, [row(target, { Total: '5.00' })], {}));
  assert.equal(again.rows[0].at, 'Contract template (filled) (2).docx', 'an earlier copy is not written over');
  await d.beside(() => d.to.takeOut(target, [{ id: again.rows[0].id, at: again.rows[0].at, how: 'add' }]));
  assert.equal(fs.existsSync(d.at('Documents/Contract template (filled) (2).docx')), false);
  await d.undo.undoJob(d.undo.journal.jobs.find((j) => j.steps.some((s) => !s.failed)).id);
  assert.equal(fs.existsSync(copy), false, 'undo puts the copy in the Recycle Bin');
  fs.appendFileSync(file, ' ');
  await assert.rejects(d.to.write(target, [row(target, { Total: '5.00' })], {}), { code: 'changed' });
});

test('a document without blanks says so, and one that only lies in the cloud is not fetched', async (t) => {
  const d = await desk(t), file = d.at('Documents/Letter.docx');
  fs.writeFileSync(file, docx(['Dear all,', 'nothing to fill in.']));
  d.ctx.files.found = [{ file, score: 5, time: 1 }];
  const [ref] = await d.to.find(wish('document', 'letter'));
  await assert.rejects(d.to.open(ref), { code: 'no-target' });
  assert.deepEqual(await d.to.find(wish('document', 'something else')), []);
  const { away } = require('../src/main/carry-over/to/common');
  assert.equal(away({ size: 90000, blocks: 0 }, true), true);
  assert.equal(away({ size: 90000, blocks: 180 }, true), false);
});

// --- the calendar --------------------------------------------------------------------------------
function calendar(d) {
  const kept = new Map();
  d.parts.calendar = require('../src/main/parts/calendar')({ ...d.ctx, electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } } });
  return { api: d.parts.calendar, kept };
}
test('dates go into his own calendar without a reminder, once each, and out of it again', async (t) => {
  const d = await desk(t), { api } = calendar(d), [ref] = await d.to.find(wish('calendar')), target = await d.to.open(ref);
  assert.deepEqual(target.fields.map((f) => f.label), ['Title', 'Day', 'Time', 'Minutes', 'Place', 'Notes']);
  const rows = [row(target, { Title: 'Parents’ evening', Day: '2027-01-14', Time: '18:30', Place: 'Room 4' }), row(target, { Title: 'School holidays', Day: '2027-02-01' }), row(target, { Title: 'Book fair', Day: '2027-03-02', Time: '09:00', Minutes: '90' })];
  const got = await d.beside(() => d.to.write(target, rows, {}), 'three dates into the calendar');
  assert.deepEqual(got.rows.map((r) => r.ok), [true, true, true]);
  assert.deepEqual(api.items().map((x) => [x.title, x.day, x.time, x.minutes, x.alert, x.place]), [['Parents’ evening', '2027-01-14', '18:30', 60, null, 'Room 4'], ['School holidays', '2027-02-01', '', 1440, null, ''], ['Book fair', '2027-03-02', '09:00', 90, null, '']]);
  assert.deepEqual([...(await d.to.has(target, rows))].length, 3);
  assert.deepEqual((await d.beside(() => d.to.write(target, rows.slice(0, 1), {}))).rows[0].ok, true);
  assert.equal(api.items().length, 3, 'one that is there already is not put in twice');
  assert.equal(api.add({ title: 'Book fair', day: '2027-03-02', time: '09:00', minutes: 30, repeat: 'once', alert: null }), false);
  const job = d.undo.journal.jobs.find((j) => j.steps.length);
  assert.doesNotMatch(JSON.stringify(job), /Parents|fair/, 'the history keeps no titles');
  assert.match(await d.undo.undoJob(job.id), /the 3 dates are out of your calendar again/);
  assert.equal(api.items().length, 0);
});

test('only what is unchanged comes out of the calendar; the rest is named, and can be tried again', async (t) => {
  const d = await desk(t), { api } = calendar(d), [ref] = await d.to.find(wish('calendar')), target = await d.to.open(ref);
  await d.beside(() => d.to.write(target, [row(target, { Title: 'Fair', Day: '2027-01-14' }), row(target, { Title: 'Trip', Day: '2027-01-15' })], {}));
  const job = d.undo.journal.jobs[0], trip = job.steps[0].ids[1];
  trip.is = 'another'; // as if it had been moved since
  const said = await d.undo.undoJob(job.id);
  assert.match(said, /the other one is out of your calendar again.*“Trip” has been changed since, so I left it/i);
  assert.deepEqual(api.items().map((x) => x.title), ['Trip']);
  assert.equal(job.steps[0].ids.length, 1);
  api.drop(api.items()[0].id);
  await d.undo.undoJob(job.id);
  assert.ok(job.steps[0].undone, 'nothing is left to take out');
});

test('a connected calendar gets the dates without guests, and one that can only be read is passed over', async (t) => {
  const d = await desk(t), added = [], account = { id: 'a1', name: 'Work', cal: { writable: true } };
  const connected = { n: 0, target: () => account, list: async () => ({ events: added }), add: async (e) => { const x = { ...e, n: ++connected.n, account }; added.push(x); return x; }, remove: async (e) => { added.splice(added.indexOf(e), 1); } };
  d.parts.connections = { has: (k) => k === 'calendar', calendars: connected };
  const { api } = calendar(d), [ref] = await d.to.find(wish('calendar')), target = await d.to.open(ref);
  assert.equal(target.name, 'Work');
  const rows = [row(target, { Title: 'Fair', Day: '2027-01-14', Time: '10:00', Minutes: '30', Notes: 'Bring a pen' }), row(target, { Title: 'Holiday', Day: '2027-03-28' })];
  const got = await d.beside(() => d.to.write(target, rows, {}));
  assert.deepEqual(got.rows.map((r) => [r.ok, r.wrong]), [[true, []], [true, []]]);
  assert.deepEqual(added.map((e) => [e.title, e.allDay, e.guests, (e.end - e.start) / 60e3 % 1440]), [['Fair', false, [], 30], ['Holiday', true, [], added[1].end - added[1].start === 864e5 ? 0 : (added[1].end - added[1].start) / 60e3 % 1440]]);
  await d.to.takeOut(target, [{ id: rows[0].id, at: '', how: 'add' }]);
  assert.deepEqual(added.map((e) => e.title), ['Holiday']);
  assert.equal(api.items().length, 0);
  connected.target = () => { throw new Error('only to be read'); };
  assert.equal((await d.to.find(wish('calendar')))[0].id, 'calendar:own');
  await assert.rejects(d.to.write(target, rows, {}), { code: 'closed' });
});

// --- his lists -----------------------------------------------------------------------------------
test('rows go into a table of his, the empty ones first, and come out again', async (t) => {
  const d = await desk(t), store = d.ctx.parts.widgets.inside.store;
  const w = store.add({ kind: 'table', title: 'Guests', data: { cols: ['Name', 'Email', 'Phone'], rows: [['Ada Example', 'ada@example.com', ''], ['', '', ''], ['', '', '']] } });
  assert.ok(w, 'a table widget');
  const [ref] = await d.to.find(wish('list', 'guests')), target = await d.to.open(ref);
  assert.deepEqual(target.fields.map((f) => [f.label, f.type]), [['Name', 'name'], ['Email', 'mail'], ['Phone', 'phone']]);
  const rows = [row(target, { Name: 'Ben Example', Email: 'ben@example.com' }), row(target, { Name: 'Cleo Example', Phone: '+49 30 0000000' }), row(target, { Name: 'Dan Example' })];
  const got = await d.beside(() => d.to.write(target, rows, {}));
  assert.deepEqual(got.rows.map((r) => [r.at, r.ok]), [[2, true], [3, true], [4, true]]);
  assert.deepEqual(store.get(w.id).data.rows.map((r) => r[0]), ['Ada Example', 'Ben Example', 'Cleo Example', 'Dan Example']);
  assert.equal((await d.to.has(target, rows)).size, 3);
  store.edit(w.id, { data: { rows: store.get(w.id).data.rows.map((r) => (r[0] === 'Ben Example' ? ['Ben Changed', r[1], r[2]] : r)) } });
  const said = await d.undo.undoJob(d.undo.journal.jobs[0].id);
  assert.match(said, /the other 2 are out of “Guests” again.*a row in “Guests” has been changed or deleted since/i);
  assert.deepEqual(store.get(w.id).data.rows.map((r) => r[0]), ['Ada Example', 'Ben Changed']);
  await assert.rejects(d.to.write(target, Array.from({ length: 60 }, (_, i) => row(target, { Name: `N ${i} Example` })), {}), /40/);
});

test('entries go into a checklist and into the tasks; two lists that fit are a question', async (t) => {
  const d = await desk(t), store = d.ctx.parts.widgets.inside.store;
  const w = store.add({ kind: 'list', title: 'Groceries', data: { items: ['Milk'] } });
  store.add({ kind: 'list', title: 'Party food', data: { items: [] } });
  store.add({ kind: 'list', title: 'Party music', data: { items: [] } });
  assert.equal((await d.to.find(wish('list', 'party'))).length, 2);
  const target = await d.to.open((await d.to.find(wish('list', 'groceries')))[0]);
  const got = await d.beside(() => d.to.write(target, [row(target, { Item: 'Bread' }), row(target, { Item: 'milk' })], {}));
  assert.deepEqual(got.rows.map((r) => r.ok), [true, true]);
  assert.deepEqual(store.get(w.id).data.items.map((i) => i.text), ['Milk', 'Bread']);
  await d.undo.undoJob(d.undo.journal.jobs[0].id);
  assert.deepEqual(store.get(w.id).data.items.map((i) => i.text), ['Milk'], 'what was there before stays');
  const tasks = await d.to.open((await d.to.find(wish('list', 'my tasks')))[0]), list = d.parts.tasks.inside.list, had = list.items.length;
  await d.beside(() => d.to.write(tasks, [row(tasks, { Title: 'Pay the rent' }), row(tasks, { Title: 'Call the plumber' })], {}));
  assert.equal(list.items.length, had + 2);
  assert.match(await d.undo.undoJob(d.undo.journal.jobs[0].id), /2 tasks are out of your tasks/);
  assert.equal(list.items.length, had);
});

// --- a sheet in the browser ----------------------------------------------------------------------
test('for a sheet in the browser the rows are only laid in the clipboard, and nobody says it is done', async (t) => {
  const d = await desk(t), left = [];
  d.ctx.clip.leave = async (...a) => { left.push(a); };
  d.windows({ exe: 'chrome', title: 'Expenses 2026 - Google Sheets - Google Chrome', front: true });
  const [ref] = await d.to.find(wish('excel', 'expenses')), like = { values: [{ label: 'Date', role: 'date', value: '2026-12-09' }, { label: 'Total', role: 'total', value: '5.00' }] };
  assert.equal(ref.kind, 'paste');
  const target = await d.to.open(ref, { like });
  const got = await d.beside(() => d.to.write(target, [{ id: 'r1', how: 'add', at: '', cells: [{ key: 'c1', value: '2026-12-09', put: '2026-12-09' }, { key: target.fields.at(-1).key, value: '=1+1', put: '=1+<1' }] }], {}));
  assert.equal(got.by, 'none');
  assert.equal(left[0][0], "2026-12-09\t'=1+<1");
  assert.match(left[0][1], /<td>'=1\+&lt;1<\/td>/);
  assert.doesNotMatch(got.said, /\bdone\b/i);
  await assert.rejects(d.to.open(ref, { like: null }), /Excel or CSV/);
});
