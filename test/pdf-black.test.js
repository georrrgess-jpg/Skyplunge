'use strict';
// "Take out my address and all account numbers": found everywhere, and really gone afterwards. Each file here hides the same
// invented number in another way, and other readers look for it in the copy, down to the points of the pictures.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { PDFDocument, PDFName, PDFString, PDFHexString, PDFRawStream, degrees, StandardFonts } = require('pdf-lib/dist/pdf-lib.min.js');
const made = require('./pdf-made');
const { dark } = require('./pdf-dark');
const { JOBS } = require('../src/main/pdf/jobs');
const { second } = require('../src/main/pdf/second');
const { open } = require('../src/main/pdf/open');
const { decode } = require('../src/main/ocr/pixels');

const NUMBER = '5519 0042 7718', BARE = NUMBER.replace(/ /g, '');
const run = async (job, bytes, o = {}, read = null) => {
  const { ask } = await dark();
  return JOBS[job]({ bytes, name: 'paper.pdf', ...o }, { ask: (name, args) => (name === 'pdfread' ? (read ? read(args) : null) : ask(name, args)), report() {} });
};
/** All that anybody could dig out of a file: each object unpacked, and what pdf.js reads on each page. */
async function dig(bytes) {
  const doc = await PDFDocument.load(bytes), out = [Buffer.from(bytes).toString('latin1')], eyes = await second(bytes);
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream) { try { out.push(zlib.inflateSync(Buffer.from(o.contents)).toString('latin1')); } catch {} out.push(String(o.dict)); } else out.push(String(o));
  }
  for (let n = 1; n <= eyes.pages; n++) out.push((await eyes.items(n)).map((i) => i.str).join(''));
  await eyes.close();
  // Words in a field or a note are written in another way, and in a stream of letters they may stand in hex.
  const all = out.join('\n');
  return `${all}\n${all.replace(/<(?:feff)?([0-9a-f]{8,})>/gi, (_, h) => Buffer.from(h, 'hex').toString('latin1').replace(/\0/g, ''))}`.replace(/\s/g, '');
}
async function gone(bytes, words, how) {
  const all = await dig(bytes);
  for (const w of words) assert.ok(!all.toLowerCase().includes(w.replace(/\s/g, '').toLowerCase()), `${how}: “${w}” is still in it`);
}
/** Looks for the number, takes it out and looks again. */
async function black(bytes, { said = 'all account numbers', read, ...o } = {}) {
  const got = await run('find', bytes, { said, ...o }, read);
  return { found: got, ...(await run('erase', bytes, { places: got.places, told: [...new Set(got.places.flatMap((p) => p.texts))] }, read)) };
}
const page = async (fn, turn = 0) => {
  const doc = await PDFDocument.create(), p = doc.addPage([612, 792]), font = await doc.embedFont(StandardFonts.Helvetica);
  p.drawText('Harbor Garden Club, this line stays', { x: 72, y: 700, size: 12, font });
  await fn(doc, p, font);
  if (turn) p.setRotation(degrees(turn));
  return doc.save({ useObjectStreams: false });
};

test('an address and account numbers are found on each page, in headers and footers, and nowhere in the copy', async (t) => {
  // At 04:11:19 UTC the PDF timestamps themselves contain 04111. Keep the full byte search.
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 31, 12, 30) });
  const known = { fullName: 'Rowan Ellery', street: '48 Juniper Lane', city: 'Portsend', region: 'ME', postalCode: '04111' };
  const got = await black(await made.letter(), { said: 'my address and all account numbers', known });
  assert.deepEqual(got.found.places.map((p) => [p.page, p.kind]), [[1, 'address'], [1, 'address'], [1, 'account'], [1, 'account'], [1, 'account'], [1, 'account'], [2, 'address'], [2, 'address'], [2, 'account']]);
  assert.deepEqual(got.found.places.filter((p) => p.page === 2).slice(0, 2).map((p) => p.text), ['48 Juniper Lane', 'Portsend']);
  assert.deepEqual(got.found.places.slice(0, 2).map((p) => p.text), ['48 Juniper Lane', 'Portsend, ME 04111']);
  await gone(got.bytes, [NUMBER, 'Juniper', '04111', '4111 1111', 'DE89', 'Mira Fensworth'], 'a letter');
  const all = await dig(got.bytes);
  for (const stays of ['please pay the fee', 'See you on Wednesday', 'Everything else is on the board', 'rowan.ellery@example.com']) assert.ok(all.includes(stays.replace(/\s/g, '')), stays);
  assert.deepEqual(got.pictures, [], 'no page had to become a picture');
});

test('a name that is not known yet is asked for, and what is not there is said', async () => {
  const got = await run('find', await made.letter(), { said: 'my phone number and my name' });
  assert.ok(got.missing.length, 'he says what he does not know');
  assert.ok(got.places.some((p) => p.kind === 'phone'), 'and shows every phone number');
  assert.equal((await run('find', await made.letter(), { said: 'the word umbrella' })).places.length, 0);
  assert.equal((await run('find', await made.letter(), { said: 'Wednesday' })).places.length, 1);
  await assert.rejects(run('erase', await made.letter(), { places: [] }), /nothing marked/);
});

test('it is taken out of whatever holds it', async (t) => {
  const inside = {
    'letters that are set one by one': (doc, p, font) => { let x = 72; for (const c of `Account ${NUMBER}`) (c !== ' ' && p.drawText(c, { x, y: 600, size: 12, font })), (x += font.widthOfTextAtSize(c, 12) + 0.6); },
    'letters on a page that is turned': [(doc, p, font) => p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }), 90],
    'letters that stand on their side': (doc, p, font) => p.drawText(`Account ${NUMBER}`, { x: 300, y: 200, size: 12, font, rotate: degrees(90) }),
    'two lines': (doc, p, font) => { p.drawText('Account 5519 0042', { x: 72, y: 600, size: 12, font }); p.drawText('7718', { x: 72, y: 586, size: 12, font }); p.drawText(`Account ${NUMBER}`, { x: 72, y: 500, size: 12, font }); },
    'a drawing that is used twice': async (doc, p, font) => {
      const inner = await PDFDocument.create(), q = inner.addPage([300, 40]);
      q.drawText(`Account ${NUMBER}`, { x: 4, y: 10, size: 12, font: await inner.embedFont(StandardFonts.Helvetica) });
      const [x] = await doc.embedPdf(await inner.save());
      p.drawPage(x, { x: 72, y: 600 });
      p.drawPage(x, { x: 72, y: 300, xScale: 0.8, yScale: 0.8 });
    },
    'a field': (doc, p, font) => { p.drawText('Account number:', { x: 72, y: 606, size: 11, font }); const f = doc.getForm().createTextField('acc'); f.setText(NUMBER); f.addToPage(p, { x: 150, y: 600, width: 200, height: 20 }); },
    'a note': (doc, p, font) => { p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }); p.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [300, 300, 320, 320], Contents: PDFHexString.fromText(`ask about account ${NUMBER}`), T: PDFString.of('Mira Fensworth') }))])); },
    'words behind the page': (doc, p, font) => { p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }); const r = doc.context.register(doc.context.flateStream(`BT 3 Tr /${[...p.node.Resources().lookup(PDFName.of('Font')).keys()][0].decodeText()} 12 Tf 72 400 Td (Account ${NUMBER}) Tj ET`)); p.node.set(PDFName.of('Contents'), doc.context.obj([...p.node.Contents().asArray(), r])); },
    'the title, an attachment and a bookmark': async (doc, p, font) => {
      p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font });
      doc.setTitle(`Letter about ${NUMBER}`);
      await doc.attach(Buffer.from(`account ${NUMBER}`), 'numbers.txt', {});
      const item = doc.context.nextRef(), top = doc.context.register(doc.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 }));
      doc.context.assign(item, doc.context.obj({ Title: PDFString.of(`Account ${NUMBER}`), Parent: top, Dest: [p.ref, PDFName.of('Fit')] }));
      doc.catalog.set(PDFName.of('Outlines'), top);
    },
  };
  for (const [name, what] of Object.entries(inside)) await t.test(name, async () => {
    const [fn, turn] = Array.isArray(what) ? what : [what, 0], got = await black(await page(fn, turn));
    assert.ok(got.found.places.length, 'it was found');
    await gone(got.bytes, [NUMBER, 'Mira Fensworth'], name);
    assert.ok((await dig(got.bytes)).includes('thislinestays'), 'the rest is there');
  });
});

test('an older version that is kept in the file goes as well', async () => {
  const first = Buffer.from(await page((doc, p, font) => p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }))), text = first.toString('latin1');
  // Somebody "deleted" the line by hand: the new page stands behind the old one, as editors do it.
  const root = /\/Root (\d+) 0 R/.exec(text)[1], size = +/\/Size (\d+)/.exec(text)[1], kid = /\/Type \/Page\b[\s\S]*?\/Contents (?:\[ )?(\d+) 0 R/.exec(text)[1], body = 'BT /F1 12 Tf 72 600 Td (nothing here) Tj ET', at = first.length;
  const add = `${kid} 0 obj\n<< /Length ${body.length} >>\nstream\n${body}\nendstream\nendobj\n`, xref = at + add.length, last = /startxref\s+(\d+)/.exec(text)[1];
  const bytes = Buffer.concat([first, Buffer.from(`${add}xref\n${kid} 1\n${String(at).padStart(10, '0')} 00000 n \ntrailer\n<< /Size ${size} /Root ${root} 0 R /Prev ${last} >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1')]);
  assert.equal((await run('about', bytes)).hidden.versions, 1, 'he says that there is one');
  const { bytes: clean } = await run('clean', bytes);
  assert.equal(Buffer.from(clean).toString('latin1').split('%%EOF').length - 1, 1);
  await gone(clean, [NUMBER], 'the older version');
});

test('in a scan the points of the picture are painted over, also when it is crooked', async () => {
  for (const tilt of [0, 2.3, -1.4]) {
    const { bytes, read } = await made.scan(await made.letter(), { tilt }), got = await black(bytes, { read });
    assert.equal(got.found.places.filter((p) => p.page === 1).length, 4, `tilted by ${tilt}`);
    // All that is left of the pictures, looked at point by point: within each place there is one color.
    const { ask } = await dark();
    await ask('pdfopen', { key: 'b', bytes: got.bytes });
    for (const p of got.found.places) for (const r of p.seen) {
      const { gray } = decode((await ask('pdfpage', { key: 'b', page: p.page, dpi: 150, to: 'png', crop: { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 } })).bytes);
      assert.ok(Math.max(...gray) < 60, `${p.text} is black all over`);
    }
    await ask('pdfclose', { key: 'b' });
  }
});

test('a place that was drawn by hand goes too, and a scan that nobody can read is said to be unread', async () => {
  const bytes = await made.contract(), got = await run('erase', bytes, { places: [], drawn: [{ page: 1, x: 60, y: 104, w: 480, h: 18 }] });
  const all = await dig(got.bytes);
  assert.ok(!all.includes('madebetween') && all.includes('Theplotisnumber14'));
  const { bytes: scan } = await made.scan(bytes), seen = await run('find', scan, { said: 'all account numbers' });
  assert.deepEqual(seen.unread, [1]);
});

test('a word whose letters stand far apart is found as well', async () => {
  const bytes = await page((doc, p, font) => {
    let x = 72;
    for (const c of 'ROWAN ELLERY') { p.drawText(c, { x, y: 600, size: 14, font }); x += font.widthOfTextAtSize(c, 14) + 5; }
  });
  const got = await black(bytes, { said: 'Rowan Ellery' });
  assert.equal(got.found.places.length, 1);
  assert.equal(got.letters, 12, 'with the space between the two');
});

test('objects whose number was used before open in every reader afterwards', async () => {
  const bytes = Buffer.from(await page((doc, p, font) => p.drawText('Account no. ' + NUMBER, { x: 72, y: 600, size: 12, font }))).toString('latin1');
  // The type of the letters gets a number that was used once before, as in a file that was saved in several goes.
  const type = /(\d+) 0 obj\s*<<\s*\/Type \/Font/.exec(bytes)[1], old = bytes.replace(new RegExp(`\\b${type} 0 (obj|R)`, 'g'), `${type} 1 $1`);
  const got = await black(Buffer.from(old, 'latin1'));
  assert.equal(got.found.places.length, 1);
  await gone(got.bytes, [NUMBER], 'a number used anew');
  assert.ok([...(await PDFDocument.load(got.bytes)).context.enumerateIndirectObjects()].every(([ref]) => ref.generationNumber === 0));
});

// What stands behind what is shown. Each of these was once left in the copy without a word.
const utf16 = (s) => 'FEFF' + [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
const { PDFDict } = require('pdf-lib/dist/pdf-lib.min.js');
const orders = (doc, p, s) => p.node.addContentStream(doc.context.register(doc.context.flateStream(s)));
const pattern = (cut) => (doc, p, font) => {
  p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font });
  const fonts = p.node.Resources().lookup(PDFName.of('Font')), tile = doc.context.register(doc.context.flateStream(`BT /${fonts.keys()[0].decodeText()} 12 Tf 2 5 Td ${cut ? '[(5519 0)-10(042 7)-10(718)] TJ' : `(${NUMBER}) Tj`} ET`, { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 200, 20], XStep: 200, YStep: 20, Resources: { Font: fonts } }));
  p.node.Resources().set(PDFName.of('Pattern'), doc.context.obj({ P1: tile }));
  orders(doc, p, '/Pattern cs /P1 scn 72 300 200 20 re f');
};
test('it is not left behind what is shown: in the texts for a screen reader, in patterns, in names and in photos', async (t) => {
  const line = (p, font) => p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font });
  const other = (s) => (doc, p, font) => { line(p, font); orders(doc, doc.addPage([612, 792]), s); };
  const cases = {
    'a text in hex on another page': other(`/Span <</ActualText <${utf16(`Account ${NUMBER}`)}>>> BDC 72 500 100 8 re f EMC`),
    'a text in octal on another page': other(`/Span <</ActualText (\\376\\377${[...NUMBER].map((c) => `\\000${c}`).join('')})>> BDC 72 500 100 8 re f EMC`),
    'a text for a picture and for a short word': other(`/Span <</Alt (${NUMBER}) /E (${NUMBER})>> BDC EMC /Tag <</X (${NUMBER})>> DP`),
    'what a program notes for itself': other(`/Artifact <</Contents (${NUMBER})>> BDC EMC`),
    'a remark between two orders': other(`% ${NUMBER}\n0 0 1 1 re f`),
    'a text in a form on the same page': (doc, p, font) => {
      line(p, font);
      p.node.setXObject(PDFName.of('Fx'), doc.context.register(doc.context.flateStream(`/Span <</ActualText <${utf16(NUMBER)}>>> BDC 0 0 100 8 re f EMC`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 20] })));
      orders(doc, p, 'q 1 0 0 1 72 400 cm /Fx Do Q');
    },
    'a text in a list beside the page': (doc, p, font) => {
      line(p, font);
      const q = doc.addPage([612, 792]);
      orders(doc, q, '/Span /M0 BDC 72 500 100 8 re f EMC');
      q.node.Resources().set(PDFName.of('Properties'), doc.context.obj({ M0: { ActualText: PDFHexString.fromText(NUMBER) } }));
    },
    'a pattern': pattern(false), 'a pattern whose letters were moved one by one': pattern(true),
    'the name of a place in the file': (doc, p, font) => { line(p, font); doc.catalog.set(PDFName.of('Dests'), doc.context.obj({ [BARE]: [p.ref, PDFName.of('Fit')] })); },
    'the place and owner in a photo': async (doc, p, font) => { line(p, font); p.drawImage(await doc.embedJpg(await photo(NUMBER)), { x: 10, y: 10, width: 50, height: 50 }); },
  };
  for (const [name, fn] of Object.entries(cases)) await t.test(name, async () => {
    const got = await black(await page(fn));
    await gone(got.bytes, [NUMBER, '5519 0'], name);
    assert.equal(got.pictures.length, name.startsWith('a pattern') ? 1 : 0, 'only a page with a pattern becomes a picture');
  });
});
/** A small JPEG with something in it that a camera would write. */
async function photo(text) {
  const { canvas } = await dark(), c = canvas.createCanvas(40, 40);
  c.getContext('2d').fillRect(4, 4, 20, 20);
  const b = await c.encode('jpeg', 80), seg = (m, s) => { const d = Buffer.from(s, 'latin1'); return Buffer.concat([Buffer.from([255, m, (d.length + 2) >> 8, (d.length + 2) & 255]), d]); };
  return Uint8Array.from(Buffer.concat([b.subarray(0, 2), seg(0xe1, `Exif\0\0GPS 52.5200 ${text}`), seg(0xed, `Photoshop 3.0\0${text}`), seg(0xfe, text), b.subarray(2), Buffer.from(`after the end ${text}`)]));
}
test('“hidden details out” takes place and owner out of a photo, and who made a layer, while the layer and the picture stay', async () => {
  const WHO = 'Mira Fensworth', bytes = await page(async (doc, p) => {
    p.drawImage(await doc.embedJpg(await photo(WHO)), { x: 72, y: 300, width: 50, height: 50 });
    const layer = doc.context.register(doc.context.obj({ Type: 'OCG', Name: PDFString.of('Plan'), Usage: { CreatorInfo: { Creator: PDFString.of(WHO) } } }));
    doc.catalog.set(PDFName.of('OCProperties'), doc.context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
    p.node.Resources().set(PDFName.of('Properties'), doc.context.obj({ L0: layer }));
    orders(doc, p, `/OC /L0 BDC 200 300 40 40 re f EMC /Artifact <</Creator (${WHO})>> BDC EMC`);
  }), { bytes: clean } = await run('clean', bytes);
  await gone(clean, [WHO, 'GPS 52.52'], 'the hidden details');
  const all = await dig(clean);
  assert.ok(all.includes('/OC/L0BDC') && /\/Name\((?:Plan)\)|Plan/.test(all), 'what is switched off stays off');
  const { ask } = await dark(), of = async (key, b) => { await ask('pdfopen', { key, bytes: b }); return decode((await ask('pdfpage', { key, page: 1, dpi: 72, to: 'png' })).bytes).gray; };
  assert.deepEqual(Buffer.from(await of('was', bytes)), Buffer.from(await of('is', clean)), 'it looks the same to the last point');
});
test('what is blacked out by hand goes from bookmarks and notes too, and he says where else it stands', async () => {
  const bytes = await page((doc, p, font) => {
    p.drawText('Rowan Ellery', { x: 72, y: 600, size: 20, font });
    const item = doc.context.nextRef(), top = doc.context.register(doc.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 }));
    doc.context.assign(item, doc.context.obj({ Title: PDFString.of('Rowan Ellery'), Parent: top, Dest: [p.ref, PDFName.of('Fit')] }));
    doc.catalog.set(PDFName.of('Outlines'), top);
    p.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [400, 300, 420, 320], Contents: PDFString.of('ask Rowan Ellery') }))]));
    doc.addPage([612, 792]);
    doc.addPage([612, 792]).drawText('Signed: Rowan Ellery', { x: 72, y: 500, size: 12, font });
  }), got = await run('erase', bytes, { places: [], drawn: [{ page: 1, x: 60, y: 165, w: 300, h: 40 }] });
  assert.deepEqual([got.words, got.same, got.pictures], [['Rowan Ellery'], [3], []]);
  const doc = await PDFDocument.load(got.bytes);
  for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof PDFDict) for (const k of ['Title', 'Contents']) assert.ok(!/Ellery/.test(o.lookup(PDFName.of(k))?.decodeText?.() || ''), k);
  const eyes = await second(got.bytes), texts = [];
  for (const n of [1, 3]) texts.push((await eyes.items(n)).map((i) => i.str).join(''));
  await eyes.close();
  assert.deepEqual([/Ellery/.test(texts[0]), /Ellery/.test(texts[1])], [false, true], 'what they did not mark stays');
});

// A type in which each letter is some number, as most programs write it. Only the table that comes with it tells what they mean.
const coded = (s) => [...s].map((c) => (c.charCodeAt(0) + 0x120).toString(16).padStart(4, '0')).join('');
function numbered(doc, { table = true } = {}) {
  const { context } = doc, child = context.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'Invented', CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 }, DW: 500 });
  const map = context.register(context.flateStream('/CIDInit /ProcSet findresource begin 12 dict begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0140> <019F> <0020> endbfrange endcmap end end'));
  return context.register(context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'Invented', Encoding: 'Identity-H', DescendantFonts: [context.register(child)], ...(table && { ToUnicode: map }) }));
}
/** A tick box that says something only while it is ticked, which it is not. */
function ticked(doc, p, text, { table, key = 'N', at = [300, 300, 400, 320], hang = true, flag = 0 } = {}) {
  const { context } = doc, look = (s) => context.register(context.flateStream(s, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 20], Resources: { Font: { C0: numbered(doc, { table }) } } }));
  const states = context.obj({ Yes: look(`BT /C0 10 Tf 2 5 Td <${coded(text)}> Tj ET`), Off: look('0 0 10 10 re S') });
  const box = context.register(context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Btn', T: PDFString.of('news'), Rect: at, F: flag, AS: flag ? 'Yes' : 'Off', AP: key === 'N' ? { N: states } : { N: { Off: states.get(PDFName.of('Off')) }, [key]: states } }));
  if (hang) p.node.set(PDFName.of('Annots'), context.obj([box]));
  doc.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [box] }));
}
const codedIn = async (bytes, text) => (await dig(bytes)).includes(coded(text));
const mark = (doc, p, title) => {
  const item = doc.context.nextRef(), top = doc.context.register(doc.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 }));
  doc.context.assign(item, doc.context.obj({ Title: PDFString.of(title), Parent: top, Dest: [p.ref, PDFName.of('Fit')] }));
  doc.catalog.set(PDFName.of('Outlines'), top);
};
const titles = async (bytes) => (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().flatMap(([, o]) => (o instanceof PDFDict && o.has(PDFName.of('Title')) ? [o.lookup(PDFName.of('Title')).decodeText()] : []));

test('it does not stay in how a field would look when it is ticked or pressed, in whatever way it is written there', async (t) => {
  for (const [name, more] of [['ticked', {}], ['pressed', { key: 'D' }], ['ticked, in a type that nobody can read', { table: false }], ['in a field that hangs on no page', { hang: false }], ['in a field that is hidden', { flag: 2, table: false }]]) await t.test(name, async () => {
    const bytes = await page((doc, p, font) => { p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }); ticked(doc, doc.addPage([612, 792]), NUMBER, more); });
    assert.ok(await codedIn(bytes, NUMBER));
    const told = await black(bytes);
    assert.equal(await codedIn(told.bytes, NUMBER), false, 'found by its words');
    const drawn = await run('erase', bytes, { places: [], drawn: [{ page: 1, x: 60, y: 175, w: 300, h: 30 }] });
    assert.equal(await codedIn(drawn.bytes, NUMBER), false, 'marked by hand');
    assert.deepEqual([told.pictures, drawn.pictures], [[], []]);
    const doc = await PDFDocument.load(told.bytes), field = doc.getForm().getFields()[0];
    assert.equal(field.getName(), 'news', 'the box itself is still there');
  });
  // What has nothing to do with it keeps its looks.
  const other = await page((doc, p, font) => { p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font }); ticked(doc, doc.addPage([612, 792]), 'Send me news'); });
  assert.equal(await codedIn((await black(other)).bytes, 'Send me news'), true);
});

test('letters that are only numbers are read by their table, on the page too, and he says where nobody can read them', async () => {
  const write = (table) => page((doc, p) => {
    p.node.Resources().lookup(PDFName.of('Font')).set(PDFName.of('C0'), numbered(doc, { table }));
    orders(doc, p, `BT /C0 12 Tf 72 600 Td <${coded(`Account ${NUMBER}`)}> Tj ET`);
    mark(doc, p, NUMBER);
  });
  const known = await black(await write(true));
  assert.equal(known.found.places.length, 1);
  assert.equal(await codedIn(known.bytes, NUMBER), false);
  const blind = await write(false);
  assert.deepEqual((await run('find', blind, { said: 'all account numbers' })).unread, [1]);
  const got = await run('erase', blind, { places: [], drawn: [{ page: 1, x: 60, y: 175, w: 300, h: 30 }] });
  assert.equal(await codedIn(got.bytes, NUMBER), false, 'it is gone from the page');
  assert.deepEqual(got.blind, [1], 'but he could not look for it elsewhere, and says so');
});

test('a short code that is covered by hand goes from bookmarks and fields too, and ordinary short words do not take anything along', async () => {
  const build = (text, title) => page((doc, p, font) => {
    p.drawText(text, { x: 72, y: 600, size: 20, font });
    mark(doc, p, title);
    const f = doc.getForm().createTextField('code');
    f.setText('123');
    f.addToPage(doc.addPage([612, 792]), { x: 100, y: 100, width: 80, height: 20 });
    f.setFontSize(12);
  });
  for (const text of ['123', 'PIN: 123', 'CVV 123']) {
    const got = await run('erase', await build(text, text === '123' ? 'My code 123' : text.startsWith('PIN') ? 'the 123' : 'CVV 123'), { places: [], drawn: [{ page: 1, x: 60, y: 165, w: 300, h: 40 }] });
    assert.deepEqual(await titles(got.bytes), [''], text);
    if (text.startsWith('CVV')) continue;
    const doc = await PDFDocument.load(got.bytes), field = doc.getForm().getTextField('code');
    assert.ok(!field.getText(), 'the field does not say it any more');
    assert.match(field.acroField.getDefaultAppearance(), /12 Tf/);
    assert.deepEqual(got.same, [2], 'where one still sees it is told');
  }
  const got = await run('erase', await build('the', 'All about the garden'), { places: [], drawn: [{ page: 1, x: 60, y: 165, w: 300, h: 40 }] });
  assert.deepEqual(await titles(got.bytes), ['All about the garden']);
  const twelve = await run('erase', await build('12', 'Plan'), { places: [], drawn: [{ page: 1, x: 60, y: 165, w: 300, h: 40 }] });
  assert.match((await PDFDocument.load(twelve.bytes)).getForm().getTextField('code').acroField.getDefaultAppearance(), /12 Tf/, 'the size of the letters is no secret');
});

test('what is covered by hand on a scan is read first, so that it goes from the bookmarks as well', async () => {
  const { bytes, read } = await made.scan(await made.contract()), doc = await PDFDocument.load(bytes);
  mark(doc, doc.getPage(0), 'Lease of Rowan Ellery');
  const marked = await doc.save(), drawn = [{ page: 1, x: 60, y: 622, w: 0, h: 0 }];
  // “Rowan Ellery lives at …” stands on this line; the box ends behind the name.
  Object.assign(drawn[0], { x: 70, y: 141, w: 65, h: 16 });
  const got = await run('erase', marked, { places: [], drawn }, read);
  assert.deepEqual([got.words, got.blind], [['Rowan Ellery'], []]);
  assert.deepEqual(await titles(got.bytes), ['']);
  const alone = await run('erase', marked, { places: [], drawn });
  assert.deepEqual([alone.words, alone.blind], [[], [1]], 'without a reader he says that he could not look');
});

test('a social security number goes in each way of writing it, on every page, and dates stay dates', async () => {
  const ways = ['123-45-6789', '123 45 6789', '123456789'], bytes = await page((doc, p, font) => {
    p.drawText(`SSN: ${ways[0]}, signed 12-04-2025`, { x: 72, y: 600, size: 12, font });
    for (const w of ways.slice(1)) doc.addPage([612, 792]).drawText(`On file: ${w}`, { x: 72, y: 600, size: 12, font });
  }), got = await black(bytes, { said: 'my social security number' });
  assert.deepEqual(got.found.places.map((p) => [p.page, p.text]), [[1, ways[0]], [2, ways[1]], [3, ways[2]]]);
  await gone(got.bytes, ways, 'a social security number');
  assert.ok((await dig(got.bytes)).includes('signed12-04-2025'));
  const { literal } = require('../src/main/pdf/seek'), finds = (said, t) => literal(said).test(t);
  for (const [said, there] of [['123-45-6789', '123456789'], ['12-34-5678', '12 34 5678'], ['99-10-2044', '99102044'], ['4410-22-9981', '4410229981']]) assert.ok(finds(said, there), `${said} / ${there}`);
  for (const [said, not] of [['12-04-2025', '12042025'], ['2025-04-12', '20250412'], ['4.12.25', '41225'], ['1/2/2026', '122026']]) assert.ok(!finds(said, not), `${said} / ${not}`);
  assert.ok(finds('12-04-2025', 'on 12-04-2025.'));
});

test('a picture in a drawing that lies in another drawing stays when something else on the page is blacked out', async () => {
  const bytes = await page(async (doc, p, font) => {
    p.drawText(`Account ${NUMBER}`, { x: 72, y: 600, size: 12, font });
    const img = await doc.embedJpg(await photo('nothing')), form = (s) => doc.context.register(doc.context.flateStream(s, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100] }));
    await img.embed();
    for (const [name, ref] of [['MyImg', img.ref], ['F2', form('q 100 0 0 100 0 0 cm /MyImg Do Q')], ['F1', form('/F2 Do')]]) p.node.setXObject(PDFName.of(name), ref);
    orders(doc, p, 'q 1 0 0 1 72 300 cm /F1 Do Q');
  }), got = await black(bytes), { ask } = await dark(), ink = async (key, b) => { await ask('pdfopen', { key, bytes: b }); const { gray } = decode((await ask('pdfpage', { key, page: 1, dpi: 72, to: 'png', crop: { x: 72, y: 392, w: 100, h: 100 } })).bytes); await ask('pdfclose', { key }); return gray; };
  const was = await ink('w', bytes);
  assert.ok(Math.min(...was) < 60, 'it was there');
  assert.deepEqual(Buffer.from(await ink('n', got.bytes)), Buffer.from(was));
  assert.deepEqual(got.pictures, []);
});

test('what he could not read under a box is said first, and then he does not claim that nothing is left', async () => {
  const { erased } = await import('../src/renderer/home/pdf-words.js');
  const blind = erased({ places: 2, pictures: [{ page: 1 }], blind: [1, 3] });
  assert.match(blind, /^All 2 places are gone\. I could not read what lay under your box on page 1 and 3, so look yourself/);
  assert.doesNotMatch(blind, /nothing left/);
  assert.equal(erased({ places: 1, pictures: [], blind: [] }), 'It is gone. I read the copy again and found nothing left.');
  assert.match(erased({ places: 1, pictures: [{ page: 2 }] }), /nothing left\. Page 2 is a picture now/);
});
