'use strict';
// "When this, do that": how a rule is written and read, what it would do, what it does with real files, and how it is taken back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rig, sleep } = require('./rig');
const { parse, sentence } = require('../src/main/rules/rule');
const { found, forName, nameOf, dateIn, money, fill } = require('../src/main/rules/fields');
const { about, Reading } = require('../src/main/rules/reading');
const { Store } = require('../src/main/rules/store');
const { Rules } = require('../src/main/rules/engine');
const { Work } = require('../src/main/rules/work');
const { Watch } = require('../src/main/rules/watch');
const { rulesSkill, understand, MAKES } = require('../src/main/rules/talk');
const { Where } = require('../src/main/undo/where');
const { book, make } = require('../src/main/rules/pages');
const sheet = require('../src/main/rules/sheet');
const bin = require('../src/main/undo/bin');
const pack = require('../src/main/packs/rules');

const LINE = 'Invoices ; when file in Downloads kind document about invoice ; rename {date} {vendor} {amount} ; move Documents\\Invoices\\{year} ; row Documents\\Invoices.csv: Date={date} | Vendor={vendor} | Amount={amount}';
const INVOICE = 'INVOICE\nInvoice number: A-1042\nInvoice date: December 5, 2026\nLamp 100.00\nTotal due: $129.00\n';
const until = async (ok, what, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (await ok()) return;
  assert.fail(`waited in vain for ${what}`);
};

/** A user's folders, and the rules at work in them. */
function world(t, { answers = {}, list = [] } = {}) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-rules-'))), asked = [], said = [], jobs = [], opened = [];
  for (const d of ['Downloads', 'Documents', 'Desktop']) fs.mkdirSync(path.join(home, d));
  const at = (...p) => path.join(home, ...p), put = (name, text = INVOICE) => (fs.writeFileSync(at('Downloads', name), text), at('Downloads', name));
  const where = new Where({ folder: (n) => at(n[0].toUpperCase() + n.slice(1)), home, cloud: [], never: [at('own')] });
  const begin = () => {
    const store = new Store(at('own', 'rules.json'));
    const once = { data: async (brief, material, ask) => (asked.push({ brief, material, ask }), typeof answers === 'function' ? answers(material) : { fits: true, vendor: 'Acme', ...answers }) };
    const work = new Work({ where, keep: at('own', 'copies'), tell: (x) => said.push(x), open: async (x) => opened.push(x), job: (x, file) => jobs.push([x, file]) });
    const rules = new Rules({ store, work, reading: new Reading({ once }), where, tell: (x) => said.push(x), again: 60 });
    const watch = (rules.watch = new Watch({ store, where, input: { listWindows: () => list }, mail: () => null, may: (id) => !store.done.includes(id), times: { still: 40, look: 60, apps: 20 }, on: { file: (...a) => rules.arrived(...a), app: (r) => rules.happened(r), mail: (r, m) => rules.mailed(r, m), gone: (r) => rules.gone(r), back: (r) => rules.back(r) } }));
    t.after(() => (watch.stop(), clearTimeout(store.timer)));
    return { store, rules, watch };
  };
  const was = bin.trash, trash = async (f) => (fs.mkdirSync(at('bin'), { recursive: true }), fs.renameSync(f, at('bin', path.basename(f))));
  bin.trash = trash;
  t.after(() => (bin.trash = was));
  return { home, at, put, where, asked, said, jobs, opened, trash, begin, ...begin() };
}

test('he looks at folders, programs and mails only while a rule needs it', async (t) => {
  const w = world(t), { watch, store } = w, runs = () => ['timer', 'apps', 'post'].filter((k) => watch[k]).join();
  await watch.start();
  assert.equal(runs(), '');
  const file = store.add(parse(LINE)), app = store.add(parse('Quiet calls ; when app opens Zoom ; do pause the music'));
  assert.equal(runs(), '', 'they are not switched on yet');
  store.set(file.id, { on: true });
  assert.equal(runs(), 'timer');
  store.set(app.id, { on: true });
  assert.equal(runs(), 'timer,apps');
  await watch.look();
  assert.equal(watch.ears.size, 1);
  store.set(file.id, { on: false });
  assert.equal(runs(), 'apps');
  await watch.look();
  assert.equal(watch.ears.size, 0);
  store.remove(app.id);
  assert.equal(runs(), '');
  watch.stop();
  store.set(file.id, { on: true });
  assert.equal(runs(), '');
});

test('a rule in one line becomes a trigger and steps, and a sentence', () => {
  const r = parse(LINE);
  assert.deepEqual(r.trigger, { type: 'file', dir: 'Downloads', kind: 'document', named: '', about: 'invoice' });
  assert.deepEqual(r.steps[2].cells[1], { head: 'Vendor', value: '{vendor}' });
  assert.equal(sentence(r), 'When an invoice lands in Downloads, rename it to “date vendor amount”, move it to Documents › Invoices › year and add a row to Invoices.csv.');
  assert.deepEqual(parse('Quiet calls ; when app opens Zoom ; do pause the music').trigger, { type: 'app', what: 'opens', app: 'Zoom' });
  assert.deepEqual(parse('Boss ; when mail from Dana Reed about budget ; tell Dana wrote: {subject}').trigger, { type: 'mail', from: 'Dana Reed', about: 'budget' });
  assert.deepEqual(parse('Shots ; when file in My Stuff\\In box kind photos named shot ; move Pictures').trigger, { type: 'file', dir: 'My Stuff\\In box', kind: 'picture', named: 'shot', about: '' });
  for (const [bad, why] of [['x ; when file in Downloads', /something to do/], ['x ; when it rains ; tell hi', /no beginning/], ['x ; when app opens Zoom ; move Documents', /begin with a file/], ['x ; when file in Downloads ; rename a\\b', /without a folder/], ['x ; when app opens Zoom ; tell {vendor}', /not known/], ['x ; when file in Downloads ; delete it', /not "delete"/]]) assert.throws(() => parse(bad), why);
});

test('dates and sums are only taken where they can be read in one way', () => {
  assert.equal(dateIn('5 December 2026'), '2026-12-05');
  assert.equal(dateIn('05.12.2026'), '2026-12-05');
  assert.equal(dateIn('13/02/2026'), '2026-02-13');
  assert.equal(dateIn('03/04/2026'), '', 'March or April');
  assert.equal(dateIn('31.02.2026'), '');
  assert.deepEqual(['$1,299.50', '1.299,50 EUR', '1 299', '12.5'].map(money), ['1299.50', '1299.50', '1299.00', '12.50']);
  assert.deepEqual(found(INVOICE), { date: '2026-12-05', amount: '129.00', number: 'A-1042' });
  assert.equal(found('Total: 10.00\nTotal due: 12.00').amount, undefined, 'two totals');
});

test('a paper from Berlin or Milan is not read as an American one, and one from Ohio is', () => {
  const { read } = require('../src/main/rules/papers'), day = (place) => read(`Invoice 7\n${place}\nInvoice date: 03/04/2026\nTotal 12.00`).date;
  for (const place of ['Musterweg 3, DE 10115 Berlin', 'Hauptstr. 1 in 20095 Hamburg', '12345 pieces or 20099', 'Via Roma 1, 20121 Milano, MI 20121', 'Palermo, PA 90100', 'Customer in 46201 lots']) assert.equal(day(place), undefined, place);
  for (const place of ['Columbus, OH 43004', 'Philadelphia, PA 19104-1234', 'WILMINGTON DE 19801', 'Sales tax 1.00']) assert.equal(day(place), '2026-03-04', place);
  assert.equal(day('London, VAT 20%'), '2026-04-03');
});

test('an invoice that has been paid still has its total', () => {
  const { read } = require('../src/main/rules/papers'), total = (...lines) => read(`Invoice 7\n${lines.join('\n')}`).amount;
  assert.equal(total('Total 120.00', 'Payment received -120.00', 'Amount due 0.00'), '120.00');
  assert.equal(total('Subtotal 100.00', 'Tax 20.00', 'Total 120.00', 'Paid 120.00', 'Amount due $0.00'), '120.00');
  assert.equal(total('Total due 0.00'), '0.00');
  assert.equal(total('Total 120.00', 'Amount paid 50.00', 'Amount due 70.00'), undefined, 'which one is meant?');
});

test('what stands in a document can neither leave its folder nor become a formula', () => {
  assert.equal(forName('..\\..\\Windows\\evil.exe'), '.-.-Windows-evil.exe');
  assert.equal(nameOf('CON'), 'CON_');
  assert.equal(nameOf('a<b>:"c"?*. '), 'a b c');
  assert.throws(() => fill('{vendor} {date}', { date: 'x', vendor: '' }), /could not find the vendor/);
  assert.match(sheet.csvWith('', [{ head: 'A', value: '=HYPERLINK("x")' }]).text, /"'=HYPERLINK\(""x""\)"/);
  assert.equal(sheet.csvWith('', [{ head: 'A', value: '-12.50' }]).row, '-12.50');
});

test('what a paper is about is told by how such papers call themselves', () => {
  assert.ok(about('invoice', 'ACME Ltd\nAmount due 12.00'));
  assert.ok(about('invoices', 'Rechnung Nr. 12'));
  assert.ok(!about('invoice', 'My holiday in Rome'));
  assert.ok(!about('invoice', 'Billy the kid'), 'a bill is a word of its own');
  assert.ok(about('biology homework', 'Homework for Monday, Biology'));
});

test('a row in a CSV goes under its headings, in the way that the file is written', () => {
  const cells = [{ head: 'Amount', value: '12.50' }, { head: 'Vendor', value: 'A; B' }];
  assert.equal(sheet.csvWith('Date;Vendor;Amount\nx;y;1\n', cells).text, 'Date;Vendor;Amount\nx;y;1\n;"A; B";12.50\n');
  assert.equal(sheet.csvWith('', cells).text, 'Amount,Vendor\r\n12.50,A; B\r\n');
});

test('a row in an Excel sheet leaves all else as it is, looks like the one above, and can be taken out again', async (t) => {
  const { at } = world(t), file = at('Documents', 'Old.xlsx');
  const xml = '<worksheet><dimension ref="A1:C2"/><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" s="7"><v>46000</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" s="8"><v>5</v></c></row><row r="3" s="1"/><row r="4"/></sheetData><tableParts/></worksheet>';
  const data = make({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId9"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId9" Target="worksheets/one.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Date</t></si><si><r><t>Ven</t></r><r><t>dor</t></r></si><si><t>Amount</t></si></sst>', 'xl/worksheets/one.xml': xml, 'xl/vbaProject.bin': 'macro \u0001',
    'xl/worksheets/_rels/one.xml.rels': '<Relationships><Relationship Id="r1" Type="http://x/table" Target="../tables/table1.xml"/></Relationships>', 'xl/tables/table1.xml': '<table id="1" ref="A1:C2"><autoFilter ref="A1:C2"/></table>',
  });
  fs.writeFileSync(file, data);
  const row = await sheet.add(file, [{ head: 'Vendor', value: '=1+1 & <Co>' }, { head: 'date', value: '2026-12-05' }, { head: 'Amount', value: '129.00' }, { head: 'Note', value: 'n' }], { keep: at('own', 'copy.xlsx') });
  const b = book(fs.readFileSync(file)), now = b.get('xl/worksheets/one.xml');
  assert.match(now, /<row r="3"><c r="A3" s="7"><v>46361<\/v><\/c><c r="B3" t="inlineStr"><is><t xml:space="preserve">=1\+1 &amp; &lt;Co&gt;<\/t><\/is><\/c><c r="C3" s="8"><v>129\.00<\/v><\/c><c r="D3" t="inlineStr">.*<\/row><row r="4"\/>/);
  assert.equal(sheet.serial('2026-12-05'), 46361);
  assert.match(now, /<dimension ref="A1:D3"\/>/);
  assert.equal(b.get('xl/tables/table1.xml'), '<table id="1" ref="A1:C3"><autoFilter ref="A1:C3"/></table>');
  assert.equal(b.get('xl/vbaProject.bin'), 'macro \u0001');
  assert.deepEqual(fs.readFileSync(at('own', 'copy.xlsx')), data, 'a copy of how it was');
  assert.equal(require('../src/main/library/zip').open(fs.readFileSync(file)).text('xl/worksheets/one.xml'), now, 'others can read it too');
  assert.equal(await sheet.takeOut(file, row), true);
  assert.doesNotMatch(book(fs.readFileSync(file)).get('xl/worksheets/one.xml'), /46361/);
  assert.equal(await sheet.takeOut(file, row), false);
  fs.writeFileSync(at('Documents', '~$Old.xlsx'), '');
  await assert.rejects(sheet.add(file, [{ head: '', value: 'x' }]), { held: true });
});

test('the test run shows it and touches nothing; once it is on, a file goes all the way, once', async (t) => {
  const w = world(t);
  w.put('scan 7.txt');
  w.put('holiday.txt', 'My holiday in Rome was lovely and long.');
  const before = fs.readdirSync(w.at('Downloads'));
  const { rule, test: tried } = await w.rules.define(parse(LINE));
  assert.deepEqual(tried.examples.map((x) => [x.name, x.to, x.folder, x.rows[0].cells.map((c) => c.value).join()]), [['scan 7.txt', '2026-12-05 Acme 129.00.txt', 'Documents › Invoices › 2026', '2026-12-05,Acme,129.00']]);
  assert.equal(rule.on, false);
  assert.deepEqual(fs.readdirSync(w.at('Downloads')), before);
  assert.ok(!fs.existsSync(w.at('Documents', 'Invoices')));
  assert.equal(w.asked.length, 1, 'nobody was asked about the holiday');
  assert.match(w.rules.told(rule, tried), /Test run, nothing touched: scan 7\.txt → 2026-12-05 Acme/);

  await w.rules.switch(rule.id, true);
  assert.equal(rule.first, false, 'they have seen what it does');
  w.watch.start();
  w.put('new.txt.crdownload');
  await sleep(200);
  assert.equal(w.store.runs.length, 0, 'it is still coming, and the old ones are old');
  fs.renameSync(w.at('Downloads', 'new.txt.crdownload'), w.at('Downloads', 'new.txt'));
  const there = w.at('Documents', 'Invoices', '2026', '2026-12-05 Acme 129.00.txt');
  await until(() => w.store.runs[0]?.state === 'done', 'the first run');
  assert.ok(fs.existsSync(there));
  assert.equal(fs.readFileSync(w.at('Documents', 'Invoices.csv'), 'utf8'), '\ufeffDate,Vendor,Amount\r\n2026-12-05,Acme,129.00\r\n');
  w.put('again.txt');
  await until(() => w.store.runs[1]?.state === 'done', 'the second run');
  assert.ok(fs.existsSync(there.replace('.txt', ' (2).txt')), 'nothing is written over');

  assert.match(await w.rules.undo(), /as it was/);
  assert.ok(fs.existsSync(w.at('Downloads', 'again.txt')));
  assert.equal(fs.readFileSync(w.at('Documents', 'Invoices.csv'), 'utf8').split('\r\n').length, 3, 'its row is gone, the other stays');
  await sleep(250);
  assert.equal(w.store.runs.length, 2, 'what was put back is not taken up again');
});

test('what arrives while Bob is closed is found; what a rule has filed starts no other', async (t) => {
  const w = world(t);
  w.put('old.txt');
  const { rule } = await w.rules.define(parse(LINE)), other = (await w.rules.define(parse('Tidy ; when file in Documents\\Invoices ; move Desktop').name ? { ...parse('Tidy ; when file in Documents ; move Desktop') } : null)).rule;
  await w.rules.switch(rule.id, true);
  await w.rules.switch(other.id, true);
  await w.watch.look();
  w.watch.stop();
  w.store.close();
  w.put('meanwhile.txt');
  const next = w.begin();
  await next.watch.start();
  await until(() => next.store.runs[0]?.state === 'done', 'the one from in between');
  await sleep(250);
  assert.deepEqual(next.store.runs.map((r) => [r.name, path.basename(r.file)]), [['Invoices', 'meanwhile.txt']]);
  assert.ok(fs.existsSync(w.at('Documents', 'Invoices.csv')), 'the sheet that it made is not new either');
});

test('a copy that a rule puts into the folder it watches does not start it again', async (t) => {
  const w = world(t), { rule } = await w.rules.define(parse('Twice ; when file in Downloads ; copy Downloads'));
  await w.rules.switch(rule.id, true);
  rule.first = false;
  await w.watch.start();
  w.put('one.txt');
  await until(() => w.store.runs[0]?.state === 'done', 'the copy');
  await sleep(400);
  assert.deepEqual([w.store.runs.length, fs.readdirSync(w.at('Downloads')).sort()], [1, ['one (2).txt', 'one.txt']]);
});

test('after the end nothing of it goes on, though a file was still arriving', async (t) => {
  const w = world(t), { rule } = await w.rules.define(parse(LINE));
  await w.rules.switch(rule.id, true);
  await w.watch.start();
  w.put('half.txt');
  await w.watch.look();
  assert.ok(w.watch.looks.size > 0);
  w.watch.stop();
  assert.deepEqual([w.watch.looks.size, w.watch.ears.size], [0, 0]);
});

test('with nothing to show, the first one is asked about; a no pauses the rule', async (t) => {
  const w = world(t), { rule, test: tried } = await w.rules.define(parse(LINE)), asks = [];
  assert.match(tried.why, /no such file/);
  w.rules.on('asks', (_r, run, text) => asks.push([run.id, text]));
  await w.rules.switch(rule.id, true);
  w.watch.start();
  w.put('a.txt');
  await until(() => asks.length, 'the question');
  assert.match(asks[0][1], /I would call it “2026-12-05 Acme 129\.00\.txt”, move it to Documents › Invoices › 2026 and add a row to Invoices\.csv\. Shall I\?/);
  assert.ok(fs.existsSync(w.at('Downloads', 'a.txt')));
  await w.rules.answer(asks[0][0], true);
  assert.equal(w.store.runs[0].state, 'done');
  w.put('b.txt');
  await until(() => w.store.runs[1]?.state === 'done', 'the next, without a question');
});

test('a sheet that is open is waited for, and the rest is done meanwhile', async (t) => {
  const w = world(t);
  w.put('x.txt');
  const { rule } = await w.rules.define(parse(LINE)), lock = w.at('Documents', '~$Invoices.csv');
  fs.writeFileSync(w.at('Documents', 'Invoices.csv'), 'Date,Vendor,Amount\n');
  fs.writeFileSync(lock, '');
  await w.rules.switch(rule.id, true);
  w.watch.start();
  w.put('y.txt');
  await until(() => w.store.runs[0]?.state === 'waiting', 'the wait');
  assert.ok(!fs.existsSync(w.at('Downloads', 'y.txt')));
  await sleep(200);
  assert.equal(w.said.length, 1, 'told once');
  fs.renameSync(lock, w.at('Desktop', 'closed'));
  await until(() => w.store.runs[0].state === 'done', 'the row');
  assert.equal(fs.readFileSync(w.at('Documents', 'Invoices.csv'), 'utf8'), 'Date,Vendor,Amount\n2026-12-05,Acme,129.00\n');
});

test('a value that cannot be found, a place out of bounds and a flood stop it', async (t) => {
  const w = world(t, { answers: () => ({ fits: true, vendor: 'unknown' }) });
  await assert.rejects(w.rules.define(parse('X ; when file in Downloads ; move ~\\AppData\\Roaming')), /belongs to Windows/);
  await assert.rejects(w.rules.define(parse('X ; when file in Downloads ; move own')), /belongs to Windows|which folder/);
  w.put('a.txt');
  const { rule, test: tried } = await w.rules.define(parse(LINE));
  assert.match(tried.examples[0].problem, /could not find the vendor/);
  await w.rules.switch(rule.id, true);
  w.watch.start();
  w.put('b.txt');
  await until(() => w.store.runs[0]?.state === 'failed', 'the failure');
  assert.ok(fs.existsSync(w.at('Downloads', 'b.txt')), 'nothing was done by halves');

  const all = (await w.rules.define(parse('All ; when file in Desktop ; move Documents\\{name}'))).rule;
  Object.assign(w.rules, { most: 2 });
  await w.rules.switch(all.id, true);
  all.first = false;
  await w.watch.look();
  for (const n of 'abcd') fs.writeFileSync(w.at('Desktop', `${n}.bin`), n);
  await until(() => w.store.runs.filter((r) => r.rule === all.id).length === 4, 'all four');
  assert.equal(all.on, false);
  assert.match(all.why, /2 times within an hour/);
  assert.equal(w.said.filter((s) => /paused the rule/.test(s)).length, 1);
  await sleep(5);
  await w.rules.switch(all.id, true);
  await until(() => w.store.runs.filter((r) => r.rule === all.id && r.state === 'done').length === 4, 'the others after a yes');
});

test('a program that opens starts a rule once; one that was open does not', async (t) => {
  const list = [{ id: 1, title: 'Spotify', exe: 'spotify' }], w = world(t, { list });
  const a = (await w.rules.define(parse('Calls ; when app opens Zoom ; tell Quiet please ; do pause the music'))).rule, b = (await w.rules.define(parse('Bye ; when app closes Spotify ; tell Gone'))).rule;
  await w.rules.switch(a.id, true);
  await w.rules.switch(b.id, true);
  w.watch.start();
  await sleep(80);
  assert.deepEqual(w.said, []);
  list.push({ id: 2, title: 'Zoom', exe: 'zoom' });
  await until(() => w.jobs.length, 'the job');
  list.shift();
  await until(() => w.said.length === 2, 'the goodbye');
  await sleep(80);
  assert.deepEqual([w.said, w.jobs], [['Quiet please', 'Gone'], [['pause the music', '']]]);
});

test('a mail starts a rule only when it is new and fits', async (t) => {
  const w = world(t), { rule } = await w.rules.define(parse('Boss ; when mail from Dana about budget ; tell {from}: {subject} ; row Documents\\Mails.csv: From={from} | Subject={subject}'));
  const mails = [{ key: 'a', n: 1, subject: 'Budget old', from: { name: 'Dana' }, date: 1 }];
  w.watch.mail = () => ({ list: async () => ({ mails }), read: async (n) => mails.find((m) => m.n === n) });
  await w.rules.switch(rule.id, true);
  rule.first = false;
  mails.unshift({ key: 'b', n: 2, subject: 'Lunch?', text: 'Noon', from: { name: 'Dana' }, date: 2 }, { key: 'c', n: 3, subject: '=cmd the budget', text: 'x', from: { name: 'Dana' }, date: 3 });
  await w.watch.mails();
  await until(() => w.said.length, 'the word');
  assert.deepEqual(w.said, ['Dana: =cmd the budget']);
  assert.match(fs.readFileSync(w.at('Documents', 'Mails.csv'), 'utf8'), /Dana,'=cmd the budget/);
});

test('what is said about rules is understood here', () => {
  const says = (t) => { const g = understand(t); return g && `${g.act}:${g.name}`; };
  assert.deepEqual(['What rules do I have?', 'pause the invoice rule', 'Bob, switch the invoices rule back on, please', 'delete my screenshot rule', 'test the invoice rule', 'undo that rule run', 'undo what the invoice rule did', 'resume that rule'].map(says), ['list:', 'off:invoice', 'on:invoices', 'remove:screenshot', 'test:invoice', 'undo:', 'undo:invoice', 'on:']);
  for (const t of ['what are the rules of chess', 'stop', 'undo that', 'delete the invoice', 'start a timer', 'when an invoice lands in Downloads, rename it']) assert.equal(understand(t), null, t);
  for (const t of ['When an invoice lands in Downloads, rename it and add it to my sheet', 'whenever I open Zoom, pause the music', 'every time a screenshot is saved on my desktop, move it to Pictures', 'when Spotify closes, tell me']) assert.ok(MAKES.test(t), t);
  for (const t of ['When did the invoice arrive, do you know?', 'when does my lease end', 'when I say work mode, open Word', 'once upon a time there was a king', 'when you are done, open Spotify', 'When is my flight, and when does it land']) assert.ok(!MAKES.test(t), t);
});

test('through the agent: one sentence makes a rule, only the user’s yes switches it on', async (t) => {
  const w = world(t), r = rig(t), pages = [];
  const skill = rulesSkill({ rules: w.rules, request: () => r.talk.request || 0, page: () => pages.push(1) });
  r.talk.use(skill);
  pack.rules = { define: async (cmd) => { const { rule, test: tried } = await w.rules.define(cmd); skill.offer(rule.id); return w.rules.told(rule, tried); } };
  t.after(() => (pack.rules = null));
  w.put('scan.txt');
  r.script.push({ text: `rule ${LINE}\nend\n` }, { text: 'done It would file scan.txt under Invoices. Shall I switch it on?\n' });
  const go = async (text) => {
    r.talk.submit(text);
    await sleep(40);
    for (let i = 0; i < 300 && (r.agent.running || r.talk.busy); i++) await sleep(10);
    await sleep(20);
  };
  await go('when an invoice lands in Downloads, rename it, file it and add it to my sheet');
  assert.match(JSON.stringify(r.requests[0].input), /# When this, do that/);
  assert.match(r.lastText(), /scan\.txt → 2026-12-05 Acme 129\.00\.txt/);
  assert.equal(w.store.rules[0].on, false);
  const sent = r.requests.length;
  await go('yes, switch it on');
  assert.equal(w.store.rules[0].on, true);
  await go('pause the invoice rule');
  assert.equal(w.store.rules[0].on, false);
  await go('what rules do I have?');
  assert.equal(pages.length, 1);
  assert.equal(r.requests.length, sent, 'without the model');
  assert.match(r.captions.at(-1), /one rule\. Invoices, which is off/);
});

test('wired as in the app: the page, the words, the reading and a start with files that came meanwhile', async (t) => {
  const { everyone } = require('./all-parts');
  const w = world(t), b = await everyone(t, { bare: true, without: ['rules'] }), { ctx, talk } = b, pages = {}, shown = [], quit = [];
  ctx.app = { getPath: (n) => (n === 'userData' ? w.at('own') : n === 'home' ? w.home : w.at(n[0].toUpperCase() + n.slice(1))), isPackaged: false };
  Object.assign(ctx.home, { page: (name, handlers) => (pages[name] = handlers), tell: (name, view) => shown.push(view), open: (name) => shown.push(name) });
  ctx.onQuit = (fn) => quit.push(fn);
  process.env.BOB_TEST = '1';
  t.after(() => (delete process.env.BOB_TEST, (pack.rules = null)));
  delete b.agent.send; // here the model is really asked
  bin.trash = w.trash; // that of the others only pretends
  const part = (ctx.parts.rules = require('../src/main/parts/rules')(ctx)), page = pages.rules, { store } = part;
  t.after(() => quit.forEach((fn) => fn()));
  part.watch.times = { still: 40, look: 60, apps: 1000 };
  w.put('scan.txt');
  const say = async (text) => {
    talk.submit(text);
    await sleep(60);
    await until(() => !b.agent.running && !talk.busy, `an answer to ${text}`, 6000);
  };
  b.chats.push('{"fits": true, "vendor": "Harbor Lamps"}');
  b.script.push({ text: `rule ${LINE}\nend\n` }, { text: 'done It would file scan.txt. Shall I switch it on?\n' });
  await say('when an invoice lands in Downloads, rename it, file it and add it to my sheet');
  assert.equal(store.rules.length, 1);
  const [rule] = store.rules, [seen] = page.view().rules;
  assert.equal(seen.test.examples[0].to, '2026-12-05 Harbor Lamps 129.00.txt');
  assert.deepEqual(seen.reads, ['vendor', 'amount']);
  assert.equal(rule.on, false);
  await say('what rules do I have?');
  assert.equal(shown.at(-1) === 'rules' || shown.includes('rules'), true);
  await page.switch({ id: rule.id, on: true });
  await until(() => rule.on, 'the switch');
  b.chats.push('{"fits": true, "vendor": "Northside Print"}');
  w.put('next.txt');
  await until(() => store.runs[0]?.state === 'done', 'the run', 9000);
  assert.ok(fs.existsSync(w.at('Documents', 'Invoices', '2026', '2026-12-05 Northside Print 129.00.txt')));
  await say('undo that rule run');
  await until(() => store.runs[0].state === 'undone', 'the undo'); // a busy PC begins with it a little later
  assert.ok(fs.existsSync(w.at('Downloads', 'next.txt')));
  // What a rule reads by itself comes out of the day's limit for the tasks, and beyond that nothing is read.
  const money = ctx.parts.tasks.inside.list, spent = money.spentToday();
  assert.ok(spent > 0, 'the reading was counted');
  money.spend(ctx.settings.get('budget'));
  w.put('late.txt');
  const late = () => store.runs.find((r) => /late/.test(r.file));
  await until(() => late()?.state === 'failed', 'the run beyond the limit', 9000);
  assert.match(late().why, /limit of \$/);
  assert.ok(fs.existsSync(w.at('Downloads', 'late.txt')), 'left where it was');
  money.spent.usd = spent;
  b.chats.push('{"fits": true, "vendor": "Harbor Lamps"}', '{"fits": true, "vendor": "Harbor Lamps"}');
  await page.edit({ id: rule.id, name: 'Bills', trigger: { dir: 'Downloads', kind: 'any', named: '', about: 'invoice' }, steps: ['{vendor} {date}', 'Documents\\Bills', 'Documents\\Bills.csv: Date={date}'] });
  assert.deepEqual([rule.name, rule.on, rule.steps[1].to, rule.steps[2].cells.length], ['Bills', false, 'Documents\\Bills', 1]);
  await assert.rejects(page.edit({ id: rule.id, steps: ['a\\b'] }), /without a folder/);
  await say('delete the bills rule');
  assert.equal(store.rules.length, 0);
});

test('a rule is spoken of and changed in the words that people use', async (t) => {
  const says = (s) => { const g = understand(s); return g && `${g.act}:${g.all ? 'all' : g.name}`; };
  for (const [s, want] of [['pause all my rules', 'off:all'], ['turn all my rules back on', 'on:all'], ['put the invoice rule on hold', 'off:invoice'], ['no more invoice rule', 'off:invoice'], ['go on with the invoice rule', 'on:invoice'], ['I don’t need the invoice rule anymore', 'remove:invoice'], ['scrap the invoice rule', 'remove:invoice'],
    ['what would the invoice rule do', 'test:invoice'], ['give the invoice rule a try', 'test:invoice'], ['the invoice rule got that wrong, undo it', 'undo:invoice'], ['take back what the rule did', 'undo:'], ['what did my rules do today', 'did:all'], ['when did the invoice rule last run', 'did:invoice'], ['is the invoice rule still on', 'did:invoice'],
    ['what do my rules do', 'list:'], ['what do you do automatically', 'list:'], ['how many rules do I have', 'list:'], ['make the invoice rule only for PDFs', 'amend:invoice'], ['remove the last step from the invoice rule', 'amend:invoice'], ['rename the invoice rule to Bills', 'amend:invoice']]) assert.equal(says(s), want, s);
  for (const s of ['if a PDF lands in Downloads, move it to Documents', 'whenever there’s a new screenshot, move it to Pictures', 'automatically move new screenshots into Pictures', 'every new PDF in Downloads should go to Documents', 'from now on, put every invoice in my invoices folder', 'as soon as a mail from Dana comes in, tell me', 'move every new screenshot to Pictures from now on', 'I want every invoice that lands in Downloads to be renamed', 'make a rule that moves screenshots to Pictures', 'set up an automation for my invoices']) assert.ok(MAKES.test(s.replace('’', "'")) && pack.when.test(s.replace('’', "'")), s);
  for (const s of ['if it rains tomorrow, remind me to take an umbrella', 'move all files to the trash', 'sort all my downloads', 'make a rule of thumb table', 'explain the rule of three', 'if you get a mail from Dana, what does she say?', 'make the text only bold']) assert.ok(!MAKES.test(s) && !understand(s), s);

  const w = world(t), skill = rulesSkill({ rules: w.rules, page() {}, work() { assert.fail('not for the model'); } }), ask = async (s) => (await skill.match(s)?.run())?.answer || '';
  w.put('scan.txt');
  const { rule } = await w.rules.define(parse(LINE));
  skill.offer(rule.id);
  assert.match(await ask('make it only for PDFs'), /an invoice \(PDF\) lands[^]*Shall I switch it on\?/);
  assert.match(await ask('and take the last step out'), /move it to Documents › Invoices › year\. Shall/);
  assert.match(await ask('put them in my Bills folder instead'), /move it to Documents › Bills\./);
  assert.match(await ask('call it Paper bills'), /called “Paper bills”/);
  assert.match(await ask('remove the fifth step'), /only 2 steps/);
  assert.equal(skill.match('put it in the calendar'), null);
  assert.equal(skill.match('take the bins out'), null);
  for (const s of ['delete the bills folder', 'delete the list', 'get rid of the old spreadsheet', 'call it a day', 'send it to Ana instead']) assert.equal(skill.match(s), null, `${s}: a request of its own, right after a rule was made`);
  assert.equal(w.store.get(rule.id).on, false, 'none of it switches it on');
  await ask('make it for any file');
  assert.match(await ask('yes, turn it on'), /is on/);
  assert.match(await ask('what have my rules done so far'), /have done nothing so far/);
  await ask('pause all my rules');
  assert.equal(w.store.get(rule.id).on, false);
});

test('all rules are deleted after one clear yes, and only those that he asked about', async (t) => {
  const says = (s) => { const g = understand(s); return g && `${g.act}:${g.all ? 'all' : g.name}`; };
  for (const s of ['delete all my rules', 'Delete all of my rules.', 'forget all of the rules', 'Remove every rule.', 'get rid of all my automations', 'clear my rules', 'delete all the rules I have', 'I don’t need any rules anymore', 'wipe all my rules please']) assert.equal(says(s), 'remove:all', s);
  for (const s of ['turn off all my rules', 'turn off all of my rules', 'turn every rule off', 'stop every rule']) assert.equal(says(s), 'off:all', s);
  for (const s of ['delete all my rules except the invoice rule', 'delete all my files', 'delete all of the lines in my rules', 'delete everything', 'remove all rules in outlook', 'delete the rules of the game']) assert.equal(says(s), null, s);

  const w = world(t);
  let n = 0;
  const skill = rulesSkill({ rules: w.rules, page() {}, request: () => n }), ask = async (s) => (n++, (await skill.match(s)?.run())?.answer || '');
  assert.match(await ask('delete all my rules'), /no rules yet/);
  const add = (name) => w.store.add({ ...parse(LINE), name });
  add('Bills');
  assert.match(await ask('delete all my rules'), /only rule, “Bills”\?/);
  assert.match(await ask('no'), /it stays/);
  add('Papers');
  assert.match(await ask('delete all my rules'), /all 2 rules\?/);
  for (const s of ['great', 'fine', 'stop']) {
    assert.doesNotMatch(await ask(s), /deleted/, s);
    assert.doesNotMatch(await ask('yes'), /deleted/, `a yes after “${s}” is about something else`);
    assert.equal(w.store.rules.length, 2);
    await ask('delete all my rules');
  }
  assert.match(await ask('no thanks'), /they all stay/);
  await ask('remove every rule');
  add('Made meanwhile');
  assert.match(await ask('yes, delete them'), /All 2 rules are deleted/);
  assert.deepEqual(w.store.rules.map((r) => r.name), ['Made meanwhile']);
});

test('a file that is open elsewhere waits, a folder that was moved is told, and a clock that is set back stops nothing', async (t) => {
  const w = world(t), rule = (await w.rules.define(parse('All ; when file in Downloads ; move Documents\\{name}'))).rule, real = fs.promises.rename;
  await w.rules.switch(rule.id, true);
  rule.first = false;
  let open = true;
  fs.promises.rename = async (...a) => { if (open) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return real(...a); };
  t.after(() => (fs.promises.rename = real));
  // Forty runs of tomorrow, from before the clock was set right.
  for (let i = 0; i < 40; i++) w.store.runs.push({ id: `x${i}`, rule: rule.id, state: 'done', began: Date.now() + 86400e3, at: Date.now() + 86400e3, back: [], values: {} });
  await w.watch.start();
  w.put('letter.txt');
  await until(() => w.store.runs.some((r) => r.state === 'waiting'), 'the wait');
  assert.match(w.said.join(), /open in another program.*I’ll go on with “All” as soon as it is free/);
  open = false;
  await until(() => w.store.runs.some((r) => r.state === 'done' && !/^x/.test(r.id)), 'the move'); // to its end: the folder it comes from is taken away next
  assert.ok(fs.readdirSync(w.at('Documents')).length);
  assert.equal(rule.on, true);

  w.watch.times.gone = 50;
  fs.renameSync(w.at('Downloads'), w.at('Elsewhere'));
  await until(() => rule.away, 'the missing folder');
  assert.match(rule.why, /can’t find the folder Downloads/);
  await sleep(150);
  assert.equal(w.said.filter((x) => /not there any more/.test(x)).length, 1, 'once');
  assert.equal(rule.on, true, 'a drive may come back');
  fs.renameSync(w.at('Elsewhere'), w.at('Downloads'));
  await until(() => !rule.away && !rule.why, 'the folder that is back');
});

test('a file that nobody may read yet is not taken for an empty one', async (t) => {
  const w = world(t), { rule } = await w.rules.define(parse(LINE)), { open } = fs.promises;
  await w.rules.switch(rule.id, true);
  rule.first = false;
  let shut = true;
  fs.promises.open = async (f, ...a) => { if (shut && /scan/.test(f)) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return open(f, ...a); };
  t.after(() => (fs.promises.open = open));
  await w.watch.start();
  w.put('scan.txt');
  await sleep(300);
  assert.equal(w.store.runs.length, 0);
  assert.ok(w.watch.shut.size, 'it is waited for');
  shut = false;
  await until(() => w.store.runs[0]?.state === 'done', 'the invoice');
  assert.equal(w.watch.shut.size, 0);
});
