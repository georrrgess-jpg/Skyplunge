'use strict';
// What Bob does inside a PDF, on invented papers: signing, filling in, changing words, pages, scans and Word, read again with
// another reader each time. Blacking out has its own file, pdf-black.test.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, PDFName, StandardFonts, degrees } = require('pdf-lib/dist/pdf-lib.min.js');
const made = require('./pdf-made');
const { dark } = require('./pdf-dark');
const { JOBS } = require('../src/main/pdf/jobs');
const { frame } = require('../src/main/pdf/frame');
const { Walker, every } = require('../src/main/pdf/walk');
const { proof } = require('../src/main/pdf/fake');
const { open } = require('../src/main/pdf/open');
const { second } = require('../src/main/pdf/second');
const ink = require('../src/main/pdf/ink');
const { decode } = require('../src/main/ocr/pixels');
const { open: unzip } = require('../src/main/library/zip');

const run = async (job, bytes, o = {}, read = null) => {
  const { ask } = await dark();
  return JOBS[job]({ bytes, name: 'paper.pdf', ...o }, { ask: (name, args) => (name === 'pdfread' ? (read ? read(args) : null) : ask(name, args)), report() {} });
};
/** What pdf.js reads, as somebody else would. */
async function text(bytes) {
  const { ask } = await dark(), key = `t${Math.random()}`, { pages } = await ask('pdfopen', { key, bytes }), out = [];
  await ask('pdfclose', { key });
  const eyes = await second(bytes);
  for (let n = 1; n <= pages; n++) out.push((await eyes.items(n)).map((w) => w.str).join(' ').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1'));
  await eyes.close();
  return out;
}
/** How much ink there is in a place, as it is seen. */
async function dotsIn(bytes, page, r) {
  const { ask } = await dark(), key = `d${Math.random()}`;
  await ask('pdfopen', { key, bytes });
  const pic = decode((await ask('pdfpage', { key, page, dpi: 72, to: 'png', crop: r })).bytes);
  await ask('pdfclose', { key });
  return pic.gray.reduce((n, v) => n + (v < 128), 0) / pic.gray.length;
}
const strokes = [Array.from({ length: 50 }, (_, i) => [20 + i * 5, 60 + Math.sin(i / 3) * 28, 0.5]), [[30, 20], [80, 24], [60, 90]]];

test('a point goes from the page to the eye and back, however the page is turned, cropped or scaled', async () => {
  const doc = await PDFDocument.create();
  for (const turn of [0, 90, 180, 270]) {
    const page = doc.addPage([600, 800]);
    page.setCropBox(50, 70, 400, 500);
    page.setRotation(degrees(turn));
    if (turn === 180) page.node.set(PDFName.of('UserUnit'), doc.context.obj(2));
    const f = frame(page), k = turn === 180 ? 2 : 1;
    assert.deepEqual([f.w, f.h], turn % 180 ? [500 * k, 400 * k] : [400 * k, 500 * k]);
    for (const p of [[10, 20], [200, 300]]) { const back = f.toView(f.toPage(p)); assert.ok(Math.hypot(back[0] - p[0], back[1] - p[1]) < 1e-6, `turned by ${turn}`); }
    const top = f.toPage([0, 0]);
    assert.deepEqual(top.map(Math.round), { 0: [50, 570], 90: [50, 70], 180: [450, 70], 270: [450, 570] }[turn]);
  }
});

test('he finds the line of the tenant and not that of the club, with the one for place and date beside it', async () => {
  const { spots } = await run('where', await made.contract(), { signer: 'Rowan Ellery', ratio: 3 }), [best] = spots;
  assert.match(best.label, /tenant/);
  assert.deepEqual([best.page, best.x, best.sure, best.both], [1, 320, true, true]);
  assert.equal(Math.round(best.date.x), 72);
  assert.ok(best.seat.y < 640 && best.seat.y + best.seat.h > 638, 'it stands on the line');
  // Without a line it is said that he only guesses.
  const none = await run('where', await made.paper([{ rows: [['Hello there', 72, 100]] }]), {});
  assert.deepEqual([none.spots[0].how, none.spots[0].sure], ['none', false]);
});

test('a signature with date and place comes onto the page where it was put, also on one that is turned', async () => {
  const sig = ink.drawn(strokes), flat = await made.contract(), doc = await PDFDocument.load(flat);
  doc.getPage(0).setRotation(degrees(270));
  for (const [bytes, at] of [[flat, { x: 330, y: 600, w: 120, h: 40 }], [await doc.save(), { x: 400, y: 300, w: 120, h: 40 }]]) {
    assert.equal(await dotsIn(bytes, 1, at), 0, 'it was empty');
    const got = await run('sign', bytes, { image: sig.bytes, items: [{ kind: 'signature', page: 1, ...at }, { kind: 'text', page: 1, x: at.x, y: at.y - 20, text: 'Portsend, March 2, 2026', size: 11 }] });
    assert.ok(await dotsIn(got.bytes, 1, at) > 0.02, 'the signature is there');
    assert.match((await text(got.bytes))[0], /Portsend, March 2, 2026/);
    assert.match((await text(got.bytes))[0], /Garden Lease Agreement/);
  }
});

test('a signature is drawn as a line, and lifted off a photo with shadows and a dark table', async () => {
  const { canvas } = await dark(), sig = ink.drawn(strokes), c = canvas.createCanvas(1200, 800), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1200, 800);
  g.addColorStop(0, '#f4f0e6');
  g.addColorStop(1, '#a5a096');
  x.fillStyle = '#3b2f28';
  x.fillRect(0, 0, 1200, 800);
  x.fillStyle = g;
  x.fillRect(50, 40, 1100, 720);
  x.drawImage(await canvas.loadImage(sig.bytes), 400, 300, 420, (420 * sig.h) / sig.w);
  const got = ink.lift(decode(await c.encode('png')));
  assert.ok(Math.abs(got.w - 420) < 30, `${got.w} wide`);
  assert.ok(Math.abs(got.w / got.h - sig.w / sig.h) < 0.4);
  assert.throws(() => ink.lift({ w: 200, h: 100, gray: new Uint8Array(20000).fill(240) }), /no signature/);
  assert.throws(() => ink.drawn([]), /Draw your signature/);
  assert.throws(() => ink.drawn([[[5, 5]]]), /whole signature/);
});

test('lines and boxes of a printed form are found with their names, and what is typed stands on them', async () => {
  for (const scan of [false, true]) {
    let bytes = await made.lined(), read = null;
    if (scan) ({ bytes, read } = await made.scan(bytes));
    const { fields } = await run('blanks', bytes, {}, read), of = (label) => fields.find((f) => f.label === label);
    assert.deepEqual(fields.map((f) => f.label), ['Name', 'Street', 'City', 'Phone', 'I would like a plot in the shade', 'I have my own tools', 'Date', 'Signature'], scan ? 'a scan' : 'a file');
    const got = await run('fill', bytes, { printed: [{ ...of('Name'), text: 'Rowan Ellery' }, { ...of('City'), text: 'Portsend' }, { ...of('I have my own tools') }] });
    assert.match((await text(got.bytes))[0], /Rowan Ellery.*Portsend.*X|X.*Rowan Ellery|Rowan Ellery/);
    assert.ok(await dotsIn(got.bytes, 1, { x: 112, y: 128, w: 80, h: 12 }) > 0.05);
    assert.equal(await dotsIn(got.bytes, 1, { x: 112, y: 158, w: 80, h: 10 }), 0, 'and nothing on the next one');
    await assert.rejects(run('fill', bytes, { printed: [{ ...of('Phone'), text: 'a very long answer that no line of this length can ever hold in letters one can read' }] }), /too long/);
  }
});

test('real fields take text, a choice, a tick and one of several, and other programs see it', async () => {
  const bytes = await made.fielded(), { fields } = await run('blanks', bytes), id = (label) => fields.find((f) => f.label === label).id;
  assert.deepEqual(fields.map((f) => f.kind), ['text', 'text', 'choice', 'check', 'radio', 'radio']);
  const got = await run('fill', bytes, { answers: [{ id: id('Your name'), value: 'Žofie Dvořák' }, { id: id('Remarks'), value: 'The gate does not close when it rains for long, and the hose near plot 14 leaks.' }, { id: id('Size'), value: 'Large' }, { id: id('Yes, send me news'), value: true }, { id: id('Evening'), value: true }] });
  const form = (await PDFDocument.load(got.bytes)).getForm();
  assert.equal(form.getTextField('person.name').getText(), 'Žofie Dvořák');
  assert.deepEqual(form.getDropdown('size').getSelected(), ['Large']);
  assert.equal(form.getCheckBox('news').isChecked(), true);
  assert.equal(form.getRadioGroup('time').getSelected(), 'evening');
  assert.ok(await dotsIn(got.bytes, 1, { x: 162, y: 120, w: 80, h: 14 }) > 0.04, 'one sees the name');
  await assert.rejects(run('fill', bytes, { answers: [{ id: 'gone', value: 'x' }] }), /has changed/);
});

test('a word, a date and an amount are changed, the rest of the line follows, and nothing else moves', async () => {
  const bytes = await made.contract(), was = await text(bytes);
  const { spots } = await run('spots', bytes, { from: 'Monday' });
  assert.equal(spots.length, 1);
  assert.match(spots[0].line, /due on Monday, March 2/);
  const one = await run('change', bytes, { from: 'Monday', to: 'Wednesday' });
  assert.equal(one.places[0].same, true, 'in the same type');
  assert.deepEqual(await text(one.bytes), was.map((t) => t.replace('Monday', 'Wednesday')));
  const two = await run('change', bytes, { from: '$180.00', to: '$1,240.50' });
  assert.match((await text(two.bytes))[0], /yearly fee is \$1,240\.50, due/);
  await assert.rejects(run('change', bytes, { from: 'Tuesday', to: 'Friday' }), (e) => e.code === 'none');
});

test('two changes on one line both find their room, and what stands between and behind them moves along', async () => {
  const lines = ['From Monday to Friday, then Monday again and home.', 'It costs 5 now'], bytes = await made.paper([{ rows: [[lines[0], 72, 100], [lines[1], 72, 140]] }]);
  // Each letter stands where the one before it ends: nothing lies on top of anything else, and no gap is torn open.
  const spread = async (b) => {
    const doc = await open(b, 'x', { need: 'own' }), w = new Walker(doc), { runs } = require('../src/main/pdf/lines');
    const run = runs([...every(w.page(doc.getPages()[0]), 'glyphs')].filter((g) => g.text)).find((r) => /^F/.test(r.glyphs[0].text));
    return { text: run.glyphs.map((g) => g.text).join('').replace(/ +/g, ' '), off: Math.max(...run.glyphs.slice(1).map((g, i) => Math.abs(g.lay.from - run.glyphs[i].lay.to))) };
  };
  for (const [to, gap] of [['Wednesday', 4], ['May', 4], ['Sat', 4]]) {
    const got = await run('change', bytes, { from: 'Monday', to }), now = await spread(got.bytes);
    assert.equal(got.places.length, 2);
    assert.equal(now.text, lines[0].replace(/Monday/g, to));
    assert.ok(now.off < gap, `${to}: the letters lie ${now.off} apart`);
    assert.equal((await text(got.bytes))[0].replace(/\s+/g, ' '), lines.join(' ').replace(/Monday/g, to));
  }
  // On the right edge a line grows to the left, both times.
  const right = await made.paper([{ rows: [['Paid 10 of 10', 400, 100], ['Sum 9999', 421.4, 120], ['Rest 999', 424.5, 140]] }]), wide = await run('change', right, { from: '10', to: '1000' });
  assert.match((await text(wide.bytes))[0], /Paid 1000 of 1000/);
  // Together they would run over the edge of the page, though each of them alone would not.
  const full = await made.paper([{ rows: [['ab and ' + 'some words that fill the line up to its end with '.repeat(2) + 'ab', 20, 100]] }]);
  await assert.rejects(run('change', full, { from: 'ab', to: 'somewhat longer' }), (e) => e.code === 'long');
});

test('he changes nothing on papers that prove something, and says why; ordinary papers that only speak of money are no proof', async () => {
  const receipt = await made.paper([{ rows: [['Receipt', 72, 80, 18, true], ['Fernhill Hardware, 12 Mill Road', 72, 110], ['Receipt no. 20391', 72, 130], ['Garden hose', 72, 170], ['$24.90', 400, 170], ['Total', 72, 200], ['$24.90', 400, 200], ['Paid by card', 72, 220]] }]);
  await assert.rejects(run('change', receipt, { from: '$24.90', to: '$94.90' }), (e) => e.code === 'proof' && /receipt/i.test(e.message));
  await assert.rejects(run('spots', receipt, { from: '$24.90' }), (e) => e.code === 'proof');
  await assert.rejects(run('fill', receipt, { printed: [{ page: 1, x: 72, y: 300, w: 100, h: 14, how: 'free', text: 'Second hose $40' }] }), (e) => e.code === 'proof');
  const papers = {
    'Certificate of Completion\nThis is to certify that Rowan Ellery has successfully completed the course': 1, 'Account Statement\nHarbor Savings Bank\nOpening balance $200.00\nClosing balance $120.00\nIBAN DE89 3704 0044 0532 0130 00': 1,
    'INVOICE\nInvoice number 2207\nBill to: Rowan Ellery\nSubtotal $80.00\nTotal due $86.40': 1, 'Earnings Statement\nPay period 03/01 - 03/15\nGross pay $2,100.00\nNet pay $1,700.00': 1, 'Bachelor of Science\nThe University of Portsend has conferred upon Rowan Ellery the degree': 1,
    'Minutes of the garden club\nWe talked about the receipt for the hose and the invoice of the plumber. The bank was closed.': 0, 'How to read an invoice\nThis guide explains what an invoice number is and why the total can differ.': 0, 'Garden Lease Agreement\nThe yearly fee is $180.00 and is due in March.': 0,
    'Dear Rowan,\nthank you for your letter. The total of all fees was $80.00 last year.\nKind regards': 0, 'Birthday invitation\nCome to our garden on May 3 at 4 pm.': 0,
  };
  for (const [t, is] of Object.entries(papers)) assert.equal(!!proof(t, { big: t.split('\n')[0] }), !!is, t);
});

test('a statement, a check, a transcript, a pay slip in Spanish or German, a test result and a till receipt are such papers too', async () => {
  const yes = [
    'HARBOR SAVINGS BANK, N.A.\nPrimary Account: 0011\nCHECKING SUMMARY\nBeginning Balance $1,234.00\nDeposits and Additions $100.00\nEnding Balance $1,334.00', 'EUR Statement\nGenerated on the 1 Mar 2024\nBalance summary\nMoney out Money in Closing balance', 'Harbor Bank\nPay to the order of Rowan Ellery\nAmount $200.00',
    'Harbor University\nOffice of the Registrar\nStudent: Rowan Ellery\nMath 101 Grade C\nGPA 2.9', 'Report Card\nStudent: Rowan\nMath C\nEnglish D', 'University of Harbor\nThe Senate confers upon\nRowan Ellery\nBachelor of Science\nwith all rights',
    'NÓMINA\nTrabajador: Rowan Ellery\nSalario bruto 2.000,00\nLíquido a percibir 1.600,00', 'NOMINA\nTrabajador: Rowan Ellery\nLiquido a percibir 1.600,00', 'Abrechnung der Brutto/Netto-Bezüge\nGesamtbrutto 3.000,00\nAuszahlungsbetrag 2.100,00',
    'COVID-19 test result\nPatient: Rowan Ellery\nResult: Positive', 'Transaction details\nPaid by Rowan\nGross amount $20.00\nTransaction ID 5PX', 'Harbor Markt\nSumme EUR 12,30\nGeg. BAR 20,00\nRückgeld 7,70\nMwSt',
    'Northfield Veterinary Clinic\nPatient: Biscuit\nHeartworm score: 3', 'Portsend Driving Academy\nCandidate: Rowan Ellery\nMarks 34',
  ], no = [
    'Garden club\nStudents are welcome. The bank by the pond needs paint. Total cost about $80.', 'Residential Lease\nThe rent is $900 per month and is due on the first.', 'Concert ticket swap\nRow 4, seat 5', 'School trip\nDear parents,\nplease give your child $5 for the bus. Kind regards, Harbor School',
    'Application form\nHarbor College\nStudent: ________\nDate of birth: ________', 'Recipe: apple cake\nTotal time 50 minutes',
  ];
  for (const t of yes) assert.ok(proof(t, { big: [t.split('\n')[0]] }), t);
  for (const t of no) assert.equal(proof(t, { big: [t.split('\n')[0]] }), null, t);
  const paper = await made.paper([{ rows: [['Harbor University', 72, 80, 18, true], ['Office of the Registrar', 72, 110], ['Student: Rowan Ellery', 72, 130], ['Math 101   Grade C', 72, 160], ['GPA 2.9', 72, 180]] }]);
  await assert.rejects(run('change', paper, { from: 'GPA 2.9', to: 'GPA 3.9' }), (e) => e.code === 'proof');
});

test('a scan of such a paper is read first, and one that nobody can read gets no text of its own', async () => {
  const paper = await made.paper([{ rows: [['INVOICE', 72, 80, 20, true], ['Invoice no. 4411', 72, 110], ['Bill to: Rowan Ellery', 72, 126], ['Total due  $120.00', 72, 176]] }]), letter = await made.contract();
  const own = { printed: [{ page: 1, x: 300, y: 176, w: 200, h: 20, how: 'free', text: 'Total due $9,120.00', size: 12 }] }, stamp = { text: 'PAID $9,120', at: 'top right', color: 'red', date: '' }, refused = (e) => e.code === 'proof';
  const { ask } = await require('./pdf-dark').dark(), job = (name, bytes, o, read) => JOBS[name]({ bytes, name: 'paper.pdf', ...o }, { ask: (n, a) => (n === 'pdfread' ? (read ? read(a) : null) : ask(n, a)), report() {} });
  const bill = await made.scan(paper), other = await made.scan(letter);
  await assert.rejects(job('fill', bill.bytes, own, bill.read), (e) => refused(e) && /invoice/.test(e.message));
  await assert.rejects(job('stamp', bill.bytes, stamp, bill.read), refused);
  await assert.rejects(job('fill', bill.bytes, own), (e) => refused(e) && /can’t read it here/.test(e.message));
  assert.ok((await job('stamp', bill.bytes, { ...stamp, text: 'Copy' })).bytes.length, 'a stamp that nobody can take for something else');
  assert.ok((await job('fill', other.bytes, own, other.read)).bytes.length, 'an ordinary scan takes text as before');
});

test('pages in another order, turned, taken out or twice, with everything on them', async () => {
  const bytes = await made.letter(), was = await text(bytes), got = await run('arrange', bytes, { list: [{ page: 2, turn: 90 }, { page: 1 }, { page: 1 }] });
  assert.deepEqual(await text(got.bytes).then((t) => t.slice(1)), [was[0], was[0]]);
  assert.equal((await PDFDocument.load(got.bytes)).getPage(0).getRotation().angle, 90);
  const less = await run('arrange', bytes, { list: [{ page: 2 }] });
  assert.ok(!Buffer.from(less.bytes).includes('Juniper') && less.bytes.length < bytes.length, 'the page that went is not hidden in the file');
  await assert.rejects(run('arrange', bytes, { list: [] }), /At least one page/);
  // A form keeps its fields.
  const form = await run('arrange', await made.fielded(), { list: [{ page: 1, turn: 180 }] });
  assert.equal((await PDFDocument.load(form.bytes)).getForm().getFields().length, 5);
});

test('numbers and a stamp come onto the pages as they are seen', async () => {
  const bytes = await made.letter(), n = await run('numbers', bytes, { form: 'page n of m', at: 'bottom center' });
  assert.deepEqual((await text(n.bytes)).map((t) => /Page (\d) of 2/.exec(t)?.[1]), ['1', '2']);
  const skip = await run('numbers', bytes, { form: 'n', at: 'top right', skip: true, from: 2 });
  assert.match((await text(skip.bytes))[1], / 2$|2 /);
  const s = await run('stamp', bytes, { text: 'COPY', at: 'top right', color: 'red', first: true });
  assert.deepEqual((await text(s.bytes)).map((t) => t.includes('COPY')), [true, false]);
});

test('a crooked scan is laid straight, one that lies on its side is turned, and its words can be searched', async () => {
  const { look } = require('../src/main/ocr/improve'), paper = await made.letter(), crooked = await made.scan(paper, { tilt: 2.3 });
  const got = await run('straighten', crooked.bytes, {}, crooked.read);
  assert.equal(got.tilts.length, 2);
  for (const t of got.tilts) assert.ok(Math.abs(t.degrees - 2.3) < 0.4, `${t.degrees}`);
  const { ask } = await dark();
  await ask('pdfopen', { key: 's', bytes: got.bytes });
  assert.ok(Math.abs(look(decode((await ask('pdfpage', { key: 's', page: 1, dpi: 150, to: 'png' })).bytes)).tilt) < 0.4);
  const side = await made.scan(paper, { turn: 90 }), turned = await run('straighten', side.bytes, {}, side.read);
  assert.deepEqual(turned.turns.map((t) => t.turn), [270, 270]);
  const found = await run('searchable', crooked.bytes, {}, crooked.read), page = (await text(found.bytes))[0];
  assert.match(page, /account ?5519 ?0042 ?7718/);
  assert.ok(await dotsIn(found.bytes, 1, { x: 0, y: 0, w: 612, h: 792 }) - (await dotsIn(crooked.bytes, 1, { x: 0, y: 0, w: 612, h: 792 })) < 1e-4, 'one sees nothing of it');
  await assert.rejects(run('searchable', found.bytes, {}, crooked.read), /already/);
  await assert.rejects(run('searchable', crooked.bytes), /no reader for pictures/);
  await assert.rejects(run('straighten', paper), /no scanned page/);
});

test('a PDF becomes a Word document with its words, also from a scan', async () => {
  const scan = await made.scan(await made.letter());
  for (const [bytes, read] of [[await made.contract(), null], [scan.bytes, scan.read]]) {
    const got = await run('word', bytes, {}, read);
    assert.equal(Buffer.from(got.bytes).toString('latin1', 0, 2), 'PK');
    assert.match(unzip(Buffer.from(got.bytes)).text('word/document.xml').replace(/<[^>]+>/g, ''), read ? /5519 0042 7718/ : /made between Harbor Garden Club/);
  }
});

test('three sizes to compare, each smaller than the one before', async () => {
  const { bytes } = await made.scan(await made.letter(), { dpi: 220, quality: 95 }), got = await run('sizes', bytes);
  assert.equal(got.was, bytes.length);
  assert.equal(got.levels.length, 3);
  assert.ok(got.levels[0].length > got.levels[1].length && got.levels[1].length > got.levels[2].length, got.levels.map((l) => l.length).join());
  for (const l of got.levels) assert.equal((await PDFDocument.load(l)).getPageCount(), 2);
});

test('nothing is lost on the way to Word without a word: answers in fields, letters on their side, pages with one counted line', async () => {
  const { bytes } = await run('fill', await made.fielded(), { answers: (await run('blanks', await made.fielded())).fields.filter((f) => /name/i.test(f.label)).map((f) => ({ id: f.id, value: 'Rowan Ellery' })) });
  const read = (b) => { const x = unzip(Buffer.from(b)); return { text: x.text('word/document.xml').replace(/<[^>]+>/g, ' '), pictures: x.names.filter((k) => /media\//.test(k)).length }; };
  assert.match(read((await run('word', bytes)).bytes).text, /Rowan Ellery/);
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const n of [1, 2, 3, 4]) doc.addPage([612, 792]).drawText(`Garden bed ${n}`, { x: 72, y: 740, size: 12, font });
  doc.getPages()[0].drawText('Harbor Garden Club, plan of the beds', { x: 72, y: 600, size: 12, font });
  doc.getPages()[0].drawText('Up the side', { x: 40, y: 300, size: 12, font, rotate: degrees(90) });
  const got = read((await run('word', await doc.save())).bytes);
  for (const n of [1, 2, 3, 4]) assert.match(got.text, new RegExp(`Garden bed ${n}`));
  assert.equal(got.pictures, 1, 'what lies on its side is a picture');
});

test('a file with a password stays closed without it, and the copy keeps it', async () => {
  const { save } = require('../src/main/pdf/open'), locked = await open(await made.contract(), 'x');
  locked.lock = { password: 'garden gate 7', as: 'user', p: -4 };
  const bytes = await save(locked);
  assert.ok(!Buffer.from(bytes).includes('Mira Fensworth'));
  await assert.rejects(run('about', bytes), (e) => e.code === 'locked');
  await assert.rejects(run('about', bytes, { password: 'wrong' }), (e) => e.code === 'locked');
  assert.equal((await run('about', bytes, { password: 'garden gate 7' })).pages.length, 1);
  const got = await run('change', bytes, { password: 'garden gate 7', from: 'Monday', to: 'Friday' });
  await assert.rejects(run('about', got.bytes), (e) => e.code === 'locked');
  const { bytes: free } = await run('bare', got.bytes, { password: 'garden gate 7' });
  assert.match((await text(free))[0], /due on Friday/);
});

test('what the owner of a file has forbidden is forbidden in the copy as well', async () => {
  const { save } = require('../src/main/pdf/open'), doc = await open(await made.contract(), 'x');
  doc.lock = { password: '', as: 'user', p: -4 & ~8 }; // pages may be put in order, words may not be changed
  const bytes = await save(doc);
  await assert.rejects(open(bytes, 'x'), (e) => e.code === 'owner');
  const again = await save(await open(bytes, 'x', { need: 'pages' }));
  await assert.rejects(open(again, 'x'), (e) => e.code === 'owner');
  assert.match((await text(again))[0], /due on Monday/, 'everybody may still read it');
  const { pick } = require('../src/main/toolkit/pdf');
  await assert.rejects(open(await pick(await open(bytes, 'x', { need: 'pages' }), [1]), 'x'), (e) => e.code === 'owner');
});

test('a copy that was made with the owner’s password opens for everybody who could read it before, and stays as locked', async () => {
  const { save } = require('../src/main/pdf/open'), { rc4 } = require('../src/main/pdf/crypt'), { PDFWriter, PDFName, PDFHexString } = require('pdf-lib/dist/pdf-lib.min.js');
  const NO = -4 & ~8;
  for (const theirs of ['', 'reader word']) {
    const doc = await open(await made.contract(), 'x');
    doc.lock = { password: 'owner word', user: theirs, as: 'owner', p: NO };
    const bytes = await save(doc);
    if (!theirs) assert.match((await text(bytes))[0], /due on Monday/);
    await assert.rejects(run('change', bytes, { password: theirs, from: 'Monday', to: 'Friday' }), (e) => e.code === 'owner');
    const got = await run('change', bytes, { password: 'owner word', from: 'Monday', to: 'Friday' });
    if (theirs) await assert.rejects(run('about', got.bytes), (e) => e.code === 'locked');
    const about = await run('about', got.bytes, { password: theirs });
    assert.equal(about.forbidden, true, 'what was forbidden stays forbidden');
    assert.match((await text((await run('bare', got.bytes, { password: theirs })).bytes))[0], /due on Friday/);
    await assert.rejects(run('change', got.bytes, { password: theirs, from: 'Friday', to: 'Monday' }), (e) => e.code === 'owner');
    assert.match((await text((await run('bare', (await run('change', got.bytes, { password: 'owner word', from: 'Friday', to: 'Monday' })).bytes, { password: 'owner word' })).bytes))[0], /due on Monday/);
  }
  // The older kind, as many programs still write it.
  const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex'), md5 = (b) => require('node:crypto').createHash('md5').update(b).digest(), pad = (s) => Buffer.concat([Buffer.from(s, 'latin1'), PAD]).subarray(0, 32), id = Buffer.alloc(16, 7);
  for (const theirs of ['', 'reader word']) {
    const doc = await open(await made.contract(), 'x'), { context } = doc, p = Buffer.alloc(4), again = (k, n) => { for (let i = 0; i < n; i++) k = md5(k); return k; }, turns = (k, b) => { for (let i = 0; i < 20; i++) b = rc4(k.map((x) => x ^ i), b); return b; };
    p.writeInt32LE(NO);
    const o = turns(again(md5(pad('owner word')), 50), pad(theirs)), key = again(md5(Buffer.concat([pad(theirs), o, p, id])), 50), u = Buffer.concat([turns(key, md5(Buffer.concat([PAD, id]))), Buffer.alloc(16)]), hex = (b) => PDFHexString.of(Buffer.from(b).toString('hex'));
    await doc.flush();
    const { PDFRawStream, PDFDict, PDFArray, PDFString } = require('pdf-lib/dist/pdf-lib.min.js');
    for (const [ref, it] of context.enumerateIndirectObjects()) {
      const own = md5(Buffer.concat([key, Buffer.from([ref.objectNumber & 255, ref.objectNumber >> 8, 0, 0, 0])])), isText = (v) => v instanceof PDFString || v instanceof PDFHexString;
      const walk = (v) => { if (v instanceof PDFRawStream) walk(v.dict); else if (v instanceof PDFDict) for (const [k, x] of v.entries()) isText(x) ? v.set(k, hex(rc4(own, Buffer.from(x.asBytes())))) : walk(x); else if (v instanceof PDFArray) for (let i = 0; i < v.size(); i++) isText(v.get(i)) ? v.set(i, hex(rc4(own, Buffer.from(v.get(i).asBytes())))) : walk(v.get(i)); };
      walk(it);
      if (it instanceof PDFRawStream) context.assign(ref, PDFRawStream.of(it.dict, new Uint8Array(rc4(own, Buffer.from(it.contents)))));
    }
    context.trailerInfo.ID = context.obj([hex(id), hex(id)]);
    context.trailerInfo.Encrypt = context.register(context.obj({ Filter: 'Standard', V: 2, R: 3, Length: 128, P: NO }));
    const d = context.lookup(context.trailerInfo.Encrypt);
    d.set(PDFName.of('O'), hex(o)), d.set(PDFName.of('U'), hex(u));
    const bytes = await PDFWriter.forContext(context, Infinity).serializeToBuffer();
    assert.equal((await run('about', bytes, { password: theirs })).forbidden, true, 'the test has locked it as it should');
    const got = await run('change', bytes, { password: 'owner word', from: 'Monday', to: 'Friday' });
    if (theirs) await assert.rejects(run('about', got.bytes), (e) => e.code === 'locked');
    assert.equal((await run('about', got.bytes, { password: theirs })).forbidden, true);
    assert.match((await text((await run('bare', got.bytes, { password: theirs })).bytes))[0], /due on Friday/);
  }
});
