'use strict';
// The parts of the templates one by one: gaps and how they are written, lining up, where a value comes from, Excel files,
// lists of other tools, noticing a text that comes again, what is said, and the marks in the letters they type.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const g = require('../src/main/templates/gaps');
const { distance } = require('../src/main/templates/align');
const { measure, FAMILIES } = require('./templates-bench');
const { gather } = require('../src/main/templates/where');
const { load, yaml } = require('../src/main/templates/import');
const { Often } = require('../src/main/templates/near');
const { parse } = require('../src/main/templates/voice');
const { earlier, like } = require('../src/main/templates/kin');
const office = require('../src/main/templates/office');
const { make } = require('../src/main/rules/pages');
const { Marks, wrong } = require('../src/main/writing/marks');
const { letters } = require('../src/main/writing/letters');
const now = new Date(2026, 9, 1);

test('dates and amounts look the way they looked in the first text', () => {
  const date = (as, said) => g.settle({ kind: 'date', as }, said, now).text;
  assert.equal(date('Monday, October 13', 'in two weeks'), 'Thursday, October 15');
  assert.equal(date('13.10.2026', 'October 5'), '05.10.2026');
  assert.equal(date('2026-10-13', 'tomorrow'), '2026-10-02');
  assert.match(g.settle({ kind: 'date' }, 'whenever', now).wrong, /which day/);
  const sum = (as, said) => g.settle({ kind: 'amount', as }, said).text;
  assert.equal(sum('$1,250.00', '980'), '$980.00');
  assert.equal(sum('1.250,00 €', '12400,5'), '12.400,50 €');
  assert.equal(sum('$1,250.00', '€ 20'), '€ 20');
  assert.equal(g.fill('Hi ‹name: person›, ‹day: date›', { name: 'Tom' }), 'Hi Tom, ‹day›');
});

test('every gap in texts it has never seen is found, and nothing else is', () => {
  const r = measure(FAMILIES.slice(8), 2);
  assert.ok(r.found / r.gaps > 0.97 && r.extra <= 2, JSON.stringify({ ...r, bad: r.bad.slice(0, 5) }));
});

test('a date that always lies two weeks ahead is said like that', () => {
  const d = (m, day) => new Date(2026, m, day);
  assert.equal(distance([[d(5, 15), d(5, 1)], [d(6, 22), d(6, 8)], [d(7, 14), d(6, 31)]]), 'in two weeks');
  assert.equal(distance([[d(5, 15), d(5, 1)], [d(6, 30), d(6, 8)]]), '');
});

test('gaps are filled from the mail, the row, the calendar, the people and the clipboard, and only what is certain counts as known', async () => {
  const gaps = (s) => g.each(s), at = { hwnd: 1, field: 'mail', name: 'Message body' };
  const ctx = {
    uia: { outline: async () => ({ items: [{ name: 'To', value: 'Paula Winter <paula@example.com>', x: 0, y: 0, w: 9, h: 9 }] }) },
    clip: { isSecret: async () => false, clipboard: { readText: async () => 'blue' } },
    parts: {
      office: { inside: { office: { on: true, can: () => true, front: () => 'excel', ask: async (k, what) => (what === 'here' ? { sheet: 'Orders', at: 4, head: ['Customer', 'Order number', 'Total', 'Due'], row: ['Paula Winter', 'A-1001', '1250', '2026-10-20T00:00:00'] } : { name: 'Orders.xlsx' }) } } },
      calendar: { items: () => [{ id: 1, title: 'Kick-off with Paula', day: '2026-10-08', time: '10:00', minutes: 60, repeat: 'once', until: '', color: 'blue', alert: null, place: 'Room 4' }] },
      names: { names: () => ['Tom Hill'] },
    },
  };
  const t = 'Hi ‹receiver: person›, ‹order number›, ‹total: amount, as $1.00›, ‹due date: date, as October 13, 2026›, ‹color: red | blue›, ‹meeting› at ‹time›, ‹file›, ‹valid until: date, in two weeks, as 2026-10-13›';
  const v = await gather(ctx, gaps(t), { at, now });
  const flat = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, [x.value, x.sure]]));
  assert.deepEqual(flat, { receiver: ['Paula Winter', true], 'order number': ['A-1001', true], total: ['$1,250.00', true], 'due date': ['October 20, 2026', false], color: ['blue', false], meeting: ['Kick-off with Paula', false], time: ['10:00 AM', false], file: ['Orders.xlsx', false], 'valid until': ['2026-10-15', true] });
  // The row of somebody else is not the row that is meant.
  const other = await gather(ctx, gaps('‹receiver: person› ‹order number›'), { at, now, said: 'Tom' });
  assert.equal(other.receiver.value, 'Tom Hill');
  assert.equal(other['order number'].from, 'what you copied');
  // What is marked as private on the clipboard, and what looks like a secret, stays out.
  ctx.clip.isSecret = async () => true;
  assert.equal((await gather(ctx, gaps('‹color: red | blue›'), { now })).color, undefined);
});

test('an Excel file keeps its look, a number stays a number, and formulas are worked out anew', () => {
  const sheet = '<worksheet xmlns="x"><sheetData><row r="1"><c r="A1" s="3" t="s"><v>0</v></c></row><row r="2"><c r="B2" s="2"><v>1250</v></c><c r="C2"><f>B2*2</f><v>2500</v></c></row></sheetData></worksheet>';
  const src = make({ 'xl/workbook.xml': '<workbook><sheets><sheet name="A"/></sheets></workbook>', 'xl/worksheets/sheet1.xml': sheet, 'xl/sharedStrings.xml': '<sst><si><r><rPr><b/></rPr><t>For Miller</t></r></si></sst>', 'xl/styles.xml': '<styleSheet><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>' });
  const { text, places } = office.textOf(src, 'a.xlsx');
  assert.equal(text, 'For Miller\n1250');
  assert.deepEqual(places, ['A1', 'B2']);
  const t = office.make(src, 'a.xlsx', [{ from: 4, to: 10, words: '‹company›' }, { from: 11, to: 15, words: '‹price: amount›' }]);
  assert.equal(office.textOf(t, 'a.xlsx').text, 'For ‹company›\n‹price: amount›');
  const { bytes, open } = office.fill(t, 'a.xlsx', { price: g.settle({ kind: 'amount' }, '980') });
  assert.deepEqual(open, ['company']);
  const b = require('../src/main/rules/pages').book(bytes);
  assert.match(b.get('xl/worksheets/sheet1.xml'), /<c r="B2" s="2"><v>980<\/v><\/c><c r="C2"><f>B2\*2<\/f>/);
  assert.match(b.get('xl/worksheets/sheet1.xml'), /<c r="A1" s="3" t="inlineStr"><is><r><rPr><b\/><\/rPr>/);
  assert.match(b.get('xl/workbook.xml'), /fullCalcOnLoad="1"/);
  assert.throws(() => office.textOf(Buffer.from('nothing'), 'a.docx'), /can’t read/);
});

test('lists of other tools: what looks special and isn’t stays as it was', () => {
  const texts = (name, s) => load(Buffer.from(s), name).items.map((i) => i.text);
  // AutoHotkey: a count that would fill the memory, options that hold until they are changed, and ";" in the text.
  const [many] = texts('a.ahk', '::a::x{Enter 999999999}y\n');
  assert.equal(many.length, 202);
  assert.deepEqual(texts('a.ahk', '#Hotstring R\n#Hotstring C\n::a::{Enter} stays\n:R0:b::one{Space}two\n#Hotstring R0\n::c::one{Space}two\n'), ['{Enter} stays', 'one two', 'one two']);
  assert.deepEqual(load(Buffer.from('#Hotstring X\n::a::Run "calc"\n:X0:b::text\n'), 'a.ahk').items.map((i) => i.mark), ['b'], 'a line that would be run is no text');
  assert.deepEqual(texts('a.ahk', '::a::Best;Tom\n::b::Best `; Tom ; my own note\n::c::\n(\nfirst ; second\n; third\n)\n'), ['Best;Tom', 'Best ; Tom', 'first ; second\n; third']);
  // YAML: \\U has eight digits, \\u four.
  assert.deepEqual(yaml('a: "\\U0001F600 \\u00e9 \\u00E9 \\x41"\nb: "\\UFFFFFFFF"\n'), { a: '\u{1f600} \u00e9 \u00e9 A', b: '\ufffd' });
  // A CSV of any tool, and one of TextExpander.
  const url = 'https://example.org/%d0%b1?q=a%20b';
  assert.deepEqual(texts('any.csv', `shortcut,text\nu,${url}\np,50%discount %b today\n`), [url, '50%discount %b today']);
  assert.deepEqual(texts('any.csv', `u,${url}\np,50%discount today\n`), [url, '50%discount today']);
  assert.deepEqual(texts('te.csv', `u,${url} %filltext:name=person%,A\nd,on %m/%d/%Y,B\n`), [`${url} ‹person›`, 'on ‹date: date, today, as 10/13/2026›']);
  assert.match(texts('te.csv', 'd,%m/%d/%Y,B\nx,something quite long,C\n')[0], /^‹date/);
  assert.equal(load(Buffer.from('shortcut,text\nr,%shell:rm%\n'), 'any.csv').items.length, 0);
});
test('lists of other tools: gaps are kept, programs are never taken over', () => {
  const all = (name, s) => load(Buffer.from(s), name);
  assert.deepEqual(yaml('a: 1 # c\nb:\n- x\n- "y: z"\nc: {d: [e, "f"]}\nt: |-\n  one\n    two\n'), { a: '1', b: ['x', 'y: z'], c: { d: ['e', 'f'] }, t: 'one\n  two' });
  assert.throws(() => all('x.yml', 'matches:\n  - trigger: &a "x"\n'), /line \d/);
  const e = all('b.yml', 'matches:\n  - trigger: ":d"\n    replace: "{{d}}"\n    vars:\n      - {name: d, type: date, params: {format: "%Y-%m-%d", offset: 86400}}\n  - trigger: ":r"\n    replace: "{{s}}"\n    vars:\n      - {name: s, type: script}\n');
  assert.deepEqual([e.items[0].text, e.skipped[0].mark], ['‹date: date, tomorrow, as 2026-10-13›', ':r']);
  const x = all('te.csv', '";sig","Hello %filltext:name=person% %filltop%","Sig"\n";run","%shell:rm%","No"\n');
  assert.equal(x.items[0].text.startsWith('Hello ‹person›'), true);
  assert.equal(x.skipped[0].mark, ';run');
  const a = all('a.ahk', '::btw::by the way\n:X:q::Run "calc"\n::z::\n{\nMsgBox 1\n}\n');
  assert.deepEqual([a.items.length, a.skipped.length], [1, 2]);
  assert.throws(() => all('x.pxp', 'x'), /Export/);
  const plist = all('g.textexpander', '<?xml version="1.0"?><plist><dict><key>snippetsTE2</key><array><dict><key>abbreviation</key><string>;a</string><key>label</key><string>A</string><key>plainText</key><string>one &amp; two</string><key>snippetType</key><integer>0</integer></dict><dict><key>abbreviation</key><string>;b</string><key>plainText</key><string>tell</string><key>snippetType</key><integer>2</integer></dict></array></dict></plist>');
  assert.deepEqual([plist.items, plist.skipped.length], [[{ mark: ';a', text: 'one & two', name: 'A' }], 1]);
  const w = load(make({ 'word/document.xml': '<d/>', 'word/glossary/document.xml': '<w:glossaryDocument xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docParts><w:docPart><w:docPartPr><w:name w:val="sig1"/></w:docPartPr><w:docPartBody><w:p><w:r><w:t>Best,</w:t></w:r></w:p><w:p><w:r><w:t>Tom</w:t></w:r></w:p></w:docPartBody></w:docPart></w:docParts></w:glossaryDocument>' }), 'Normal.dotm');
  assert.deepEqual(w.items, [{ mark: 'sig1', text: 'Best,\nTom', name: 'sig1' }]);
});

test('a text that comes again is noticed from numbers alone', () => {
  const o = new Often(), t = (n, d) => `Hi ${n}, thank you for your order. It leaves our house on ${d} and should be with you two days later. Write to me if anything is missing.`;
  assert.deepEqual([o.saw(t('Paula', 'Monday')), o.saw('Something else that is long enough to count but has nothing to do with orders or parcels at all, really.'), o.saw(t('Tom', 'Friday')), o.saw(t('Ina', 'Tuesday'))], [1, 1, 2, 3]);
  o.done(t('Ina', 'Tuesday'));
  assert.equal(o.saw(t('Kim', 'Sunday')), 0);
  assert.equal(o.saw('Too short'), 0);
  assert.ok(!/order|Paula/.test(JSON.stringify(o.state)));
  assert.notDeepEqual(new Often().saw(t('Paula', 'Monday')) && new Often().salt, o.salt);
  assert.equal(new Often(o.state).saw(t('Paula', 'Monday'), Date.now() + 40 * 864e5), 1, 'after a month they are gone');
});

test('earlier texts come from the files and the sent mail, and only those that go the same way', async () => {
  const mine = 'Hi Paula, thank you for your interest in the garden house. The offer is valid until October 13. Please call me with any questions about delivery.';
  const mails = [{ n: 1, account: { id: 1 }, ref: 1, subject: 'Offer', date: new Date(2026, 5, 1) }, { n: 2, account: { id: 1 }, ref: 2, subject: 'Lunch', date: new Date() }];
  const ctx = { settings: { get: () => true }, parts: { connections: { mail: { all: new Map(), accounts: () => [1], list: async (q) => (assert.equal(q.folder, 'sent'), { mails, failed: [] }), read: async (n) => ({ text: n === 1 ? mine.replace('Paula', 'Tom').replace('October 13', 'June 14') : 'Shall we have lunch together tomorrow at the usual place around noon?' }) } } } };
  const { found } = await earlier(ctx, mine);
  assert.deepEqual(found.map((f) => [f.from, f.name]), [['mail', 'Offer']]);
  assert.equal(like('a b', 'a b'), 0);
});

test('only what is meant for a template goes to it', () => {
  const list = () => [{ name: 'Offer' }, { name: 'Thank you' }], what = (s) => parse(s, list)?.do || null;
  for (const s of ['make this a template', 'Bob, turn this mail into a template, please', 'save the selected text as a template', 'make a template from this document']) assert.equal(what(s), 'make', s);
  for (const s of ['the offer mail for Miller', 'insert the thank you template', 'use my offer template for Paula Winter', 'offer template', 'write the thank you mail to Tom']) assert.equal(what(s), 'use', s);
  for (const s of ['open the offer', 'the offer', 'send the offer to Miller', 'write a mail to Miller', 'make a presentation from this template', 'the reminder mail for Miller', 'insert a table', 'what is a template', 'thank you', 'type thank you']) assert.equal(what(s), null, s);
});

test('marks: whole ones only, the longer one first, forgotten with the field', () => {
  const m = new Marks([';offer', ';offer2', 'brb', ';ö']), type = (s) => { let hit = null; for (const c of s) hit = m.char(c) || hit; return hit; };
  assert.equal(type('hello ;offer'), null, ';offer2 may be on its way');
  assert.deepEqual(m.still(), { mark: ';offer', after: '' });
  assert.deepEqual(type(';OFFER2'), { mark: ';offer2', after: '' });
  assert.deepEqual(type(' ;offer '), { mark: ';offer', after: ' ' });
  assert.equal(type('xbrb '), null, 'in the middle of a word');
  assert.deepEqual(type(' brb '), { mark: 'brb', after: ' ' });
  assert.deepEqual(type('é;ö'), { mark: ';ö', after: '' });
  type(';off');
  m.clear();
  assert.equal(type('er '), null);
  type(';offx');
  m.back();
  assert.deepEqual(type('er '), { mark: ';offer', after: ' ' });
  assert.ok(m.last.length <= 8);
  assert.match(wrong('the'), /So short/);
  assert.match(wrong(';A', [';a']), /another/);
  assert.equal(wrong(';offer'), '');
});

test('nobody listens in a password box, a private window or a program on the list', async () => {
  let field = { type: 50004, password: false, readonly: false }, w = { id: 7, exe: 'notepad.exe', title: 'Notes' }, worker;
  const sent = [], ctx = { input: { raw: { foreground: () => w.id, frontWindow: () => w } }, uia: { focused: async () => field, focusedIsPassword: async () => field.password, address: async () => ({ hidden: false, address: 'a.example' }) }, parts: {} };
  const hits = [], l = letters(ctx, { marks: () => [';a'], blocked: () => ['putty'], found: (h) => hits.push(h), failed() {} }, { make: () => (worker = Object.assign(new EventEmitter(), { postMessage: (m) => sent.push(m) })) });
  l.start();
  const ask = async () => { worker.emit('message', { place: 1, hwnd: 7 }); await new Promise((r) => setTimeout(r, 30)); return sent.at(-1).listen; };
  assert.equal(await ask(), true);
  field = { type: 50004, password: true };
  assert.equal(await ask(), false);
  field = { type: 50026 };
  assert.equal(await ask(), true, 'a box on a page');
  field = { type: 50000, readonly: true };
  assert.equal(await ask(), false, 'a button');
  field = { type: 50004, readonly: false };
  w = { ...w, exe: 'putty.exe' };
  assert.equal(await ask(), false);
  w = { ...w, exe: 'chrome.exe', title: 'New Incognito tab', private: true };
  assert.equal(await ask(), false);
  l.stop();
  assert.equal(sent.at(-1), 'stop');
});

test('in a browser nobody listens before it has said that the window is no private one, and it is asked only once', async () => {
  let w = { id: 7, exe: 'chrome', title: 'Mail - Google Chrome' }, field = { type: 50004, name: 'Message Body', password: false, readonly: false }, worker, said = { hidden: false, address: 'a.example' };
  const sent = [], asked = [];
  const ctx = { input: { raw: { foreground: () => w.id, frontWindow: () => w, pidOf: () => 9 }, windowInfo: () => ({ y: 0, scale: 1 }) }, parts: {},
    uia: { focused: async () => field, focusedIsPassword: async () => field.password, address: async (id, _info, o) => (asked.push([id, !!o?.privacy]), typeof said === 'function' ? said(o) : said) } };
  const l = letters(ctx, { marks: () => [';a'], blocked: () => [], found() {}, failed() {} }, { make: () => (worker = Object.assign(new EventEmitter(), { postMessage: (m) => sent.push(m) })) });
  l.start();
  const ask = async () => { worker.emit('message', { place: 1, hwnd: w.id }); await new Promise((r) => setTimeout(r, 30)); return sent.at(-1).listen; };
  for (let i = 0; i < 20; i++) assert.equal(await ask(), true);
  assert.deepEqual(asked.splice(0), [[7, true]], 'not with every box');
  w = { ...w, id: 8 };
  said = { hidden: true, address: '' };
  assert.equal(await ask(), false, 'a private window with an ordinary title');
  assert.equal(await ask(), false);
  assert.equal(asked.splice(0).length, 1);
  w = { ...w, id: 9 };
  said = null;
  assert.equal(await ask(), false, 'it does not answer');
  said = (o) => (o?.privacy ? null : { hidden: false, address: '' });
  assert.equal(await ask(), true, 'an app in a window of its own has no address bar');
  l.stop();
});

test('a box that is called like a secret is left alone, and a chat or a document about money is not', () => {
  const { secretBox } = require('../src/main/writing/context');
  for (const name of ['Password', 'Passwort', 'Enter your PIN', 'cardNumber', 'CVV', 'Security code', 'One-time code', 'API key', 'IBAN', 'Mot de passe']) assert.ok(secretBox({ name, type: 50004 }), name);
  for (const name of ['', 'Message #billing', 'Message Secret Santa', 'Subject', 'Message Body', 'Search', 'Payment terms', 'Notes', 'Description', 'Billing address', 'Reply to the bank']) assert.ok(!secretBox({ name, type: 50004 }), name);
  assert.ok(!secretBox({ name: 'Password policy - draft.docx', type: 50030 }));
});

test('Caps Lock is followed by its own key, and an accent and its letter are one', () => {
  const { CapsLock, Accents, compose } = require('../src/main/writing/letters-keys');
  const caps = new CapsLock(0);
  for (const down of [true, true, true, false]) caps.key(down);
  assert.equal(caps.on, true, 'held down it turns once');
  caps.key(true);
  assert.equal(caps.on, false);
  for (const [a, c, want] of [['´', 'e', 'é'], ['`', 'A', 'À'], ['^', 'o', 'ô'], ['¨', 'u', 'ü'], ['~', 'n', 'ñ'], ["'", 'c', 'ç'], ['ˇ', 's', 'š'], ['´', 'x', '´x'], ['^', ' ', '^'], ['^', '^', '^^'], ['´', 'é', 'é']]) assert.equal(compose(a, c), want);
  const typed = (mark, keys) => {
    const m = new Marks([mark]), accents = new Accents();
    let hit = null;
    for (const k of keys) for (const c of accents.next(k) ?? (m.clear(), '')) hit = m.char(c) || hit;
    return hit?.mark || (m.waits && m.still()?.mark) || '';
  };
  const text = (s) => [...s].map((c) => ({ text: c }));
  assert.equal(typed(';café', [...text(';caf'), { accent: '´' }, { text: 'e' }]), ';café');
  assert.equal(typed(';^a', [...text(';'), { accent: '^' }, { text: ' ' }, ...text('a')]), ';^a');
  assert.equal(typed(';ab', [...text(';a'), null, ...text('b')]), '', 'an arrow key in between');
});
