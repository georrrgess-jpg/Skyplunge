'use strict';
// Synthetic PDFs and pixels, with a private throwaway folder and no real user data.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument, PDFName, PDFString, degrees, decodePDFRawStream } = require('pdf-lib/dist/pdf-lib.min.js');
const { openDocument } = require('../src/main/paperwork/documents');
const { locate } = require('../src/main/paperwork/doc-layout');
const { form: prepare, review } = require('../src/main/paperwork/form');
const { encode } = require('../src/main/ocr/pixels');

function fixture(name, bytes) {
  const file = path.join(fs.mkdtempSync(path.join(home, 'form-')), name);
  fs.writeFileSync(file, bytes);
  return file;
}

async function assertPrivate(bytes) {
  const source = Buffer.from(bytes);
  const tail = source.subarray(-64).toString('latin1');
  const marker = /\n%BobPrivateForm\nstartxref\n(\d+)\n%%EOF\s*$/.exec(tail);
  assert.ok(marker, 'marked before startxref');
  const at = Number(marker[1]);
  assert.match(source.subarray(at, at + 32).toString('latin1'), /^(?:xref\b|\d+\s+\d+\s+obj\b)/);
  const result = {};
  await require('../src/main/library/pdf').pdf(bytes, result, { see: () => assert.fail('Private forms must not be queued for OCR') });
  assert.deepEqual(result, { privateForm: true });
}
async function form(draw) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  await draw?.(doc, page, doc.getForm());
  return doc.save();
}
function paper(w = 1000, h = 1000) {
  const gray = Buffer.alloc(w * h, 255);
  const mark = (x, y, width, height = 1) => {
    for (let j = y; j < y + height; j++) gray.fill(0, j * w + x, j * w + x + width);
  };
  const box = (x, y, width, height) => {
    mark(x, y, width + 1, 2);
    mark(x, y, 2, height);
    mark(x, y + height, width + 1, 2);
    mark(x + width, y, 2, height);
  };
  return { mark, box, image: () => encode({ w, h, gray }) };
}
const word = (text, x, y, w = 94, h = 20) => ({ text, x, y, w, h });

function studio({ pages = 1, image = paper().image(), words = [] } = {}) {
  const canvas = { bytes: image, w: image.readUInt32BE(16), h: image.readUInt32BE(20) };
  return {
    pdfopen: async () => ({ pages }), pdfclose: async () => {}, picture: async () => canvas,
    pdfpage: async () => canvas, pdfwords: async () => words,
  };
}

test('mapped PDF widgets write a new editable document, preserve prefilled fields and keep each attempt independent', async () => {
  const bytes = await form((doc, page, fields) => {
    const name = fields.createTextField('firstName');
    name.addToPage(page, { x: 100, y: 301, width: 120, height: 20 });
    const city = fields.createTextField('Town');
    city.setText('Example');
    city.addToPage(page, { x: 100, y: 241, width: 120, height: 20 });
    const box = fields.createCheckBox('Email');
    box.addToPage(page, { x: 100, y: 181, width: 16, height: 16 });
  });
  const file = fixture('local.pdf', bytes);
  const view = await openDocument(file, { ctx: { parts: { toolkit: { inside: { darkroom: studio() } } } } });
  assert.equal(view.pages[0].width, 1000);
  assert.match(view.pages[0].image, /^data:image\/png;base64,/);
  const [name, town, email] = view.fields;
  assert.equal(name.label, 'First name');
  assert.equal(name.page, 0);
  assert.ok(Math.abs(name.x - 250) <= 2 && Math.abs(name.y - 197.5) <= 2);
  assert.match(town.blocked, /filled/);
  assert.equal(email.kind, 'checkbox');
  assert.ok(Object.isFrozen(town));
  await assert.rejects(view.render({ [town.id]: 'Changed' }), /can’t be filled/);
  await assert.rejects(view.render({ unknown: 'Changed' }), /can’t be filled/);
  const native = await view.render({ [name.id]: 'Sample', [email.id]: true });
  await assertPrivate(native);
  const a = await PDFDocument.load(native);
  assert.equal(a.getForm().getTextField('firstName').getText(), 'Sample');
  assert.equal(a.getForm().getTextField('Town').getText(), 'Example');
  assert.ok(a.getForm().getCheckBox('Email').isChecked());
  const b = await PDFDocument.load(await view.render({ [name.id]: 'Other' }));
  assert.equal(b.getForm().getTextField('firstName').getText(), 'Other');
  assert.equal(b.getForm().getCheckBox('Email').isChecked(), false);
  assert.deepEqual(fs.readFileSync(file), Buffer.from(bytes));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['local.pdf']);
  view.close();
  await assert.rejects(view.render({ [name.id]: 'Changed' }), { name: 'AbortError' });
});

test('an action, a link, a signature, XFA or a bad page count stops a PDF before the local canvas sees it', async () => {
  let opened = 0;
  const darkroom = { ...studio(), pdfopen: async () => (++opened, { pages: 1 }) };
  for (const draw of [
    (d) => d.addJavaScript('Test', 'void 0'),
    (d) => d.catalog.set(PDFName.of('Names'), d.context.obj({ Metadata: { S: 'URI' } })),
    (d) => d.catalog.set(PDFName.of('Names'), d.context.obj({ Metadata: { Subtype: 'Link' } })),
    (d) => d.catalog.set(PDFName.of('Names'), d.context.obj({ Metadata: { Type: 'Sig' } })),
    (d) => d.catalog.set(PDFName.of('Names'), d.context.obj({ Metadata: { XFA: 2 } })),
    (d) => { d.context.trailerInfo.Encrypt = d.context.register(d.context.obj({ Filter: 'Standard' })); },
    (d, page, fields) => {
      const f = fields.createTextField('Company');
      f.addToPage(page, { x: 14, y: 34, width: 120, height: 18 });
      f.acroField.getWidgets()[0].dict.set(PDFName.of('A'), d.context.obj({ S: 'Named', N: 'NextPage' }));
    },
    (d) => { for (let i = 0; i < 12; i++) d.addPage(); },
  ]) {
    await assert.rejects(openDocument(fixture('active.pdf', await form(draw)), { darkroom }), /plain copy|12 pages|protected/);
  }
  assert.equal(opened, 0);
});

test('existing, secret, duplicated, declaration and signature controls stay out of the write set', async () => {
  const bytes = await form((doc, page, fields) => {
    let y = 340;
    const add = (f) => (f.addToPage(page, { x: 110, y: (y -= 28), width: 120, height: 18 }), f);
    add(fields.createTextField('Display name')).enablePassword();
    add(fields.createTextField('City')).enableReadOnly();
    add(fields.createTextField('Email')).acroField.dict.set(PDFName.of('TU'), PDFString.of('I hereby declare'));
    add(add(fields.createTextField('Last name')));
    add(fields.createTextField('SocialSecurityNumber'));
    add(fields.createTextField('Bank Account'));
    add(fields.createTextField('Signature'));
    add(fields.createTextField('Name')).acroField.dict.set(PDFName.of('FT'), PDFName.of('Sig'));
    add(fields.createTextField('Card Number'));
    add(fields.createCheckBox('I certify'));
    add(fields.createCheckBox('Yes'));
  });
  const view = await openDocument(fixture('protected.pdf', bytes), { darkroom: studio() });
  assert.equal(view.fields.length, 12);
  for (const f of view.fields) {
    assert.ok(f.blocked, f.label);
    await assert.rejects(view.render({ [f.id]: f.kind === 'checkbox' ? true : 'Text' }), /can’t be filled/);
  }
});

test('an innocent widget name cannot override the visible word Signature', async () => {
  const bytes = await form((_, page, fields) => fields.createTextField('First name').addToPage(page, { x: 115, y: 300, width: 100, height: 18 }));
  const view = await openDocument(fixture('innocent.pdf', bytes), {
    darkroom: studio({ words: [{ s: 'Signature', x: 54, y: 95, w: 56, h: 11 }] }),
  });
  assert.equal(view.fields[0].label, 'Signature');
  assert.match(view.fields[0].blocked, /sign/);
});

test('signature and declaration warnings override a closer Full name label in preview, review and the writer', async () => {
  const bytes = await form((_, page, fields) => {
    fields.createTextField('fullName').addToPage(page, { x: 72, y: 322.4, width: 112, height: 13.6 });
    fields.createTextField('City').addToPage(page, { x: 72, y: 140, width: 112, height: 13.6 });
  });
  const file = fixture('manual.pdf', bytes);
  for (const warning of [
    word('Electronic Signature', 45, 110, 250),
    word('I authorize the release of my records', 45, 110, 360),
    word('Authorization', 45, 110, 230),
    word('By typing my name I authorize disclosure', 45, 110, 380),
    word('Full name __________________ (Signature)', 45, 110, 480),
    word('Full name __________________ I agree', 45, 110, 480),
    word('Sign below to accept terms', 45, 110, 250),
    word('By typing your name', 175, 222, 210),
    word('I certify', 486, 168, 100),
    word('Consent and ID', 488, 215, 158),
    word('S1gnature', 230, 105, 111),
  ]) {
    const words = [word('Full name', 80, 166, 90), warning].map(({ text, x, y, w, h }) => ({
      s: text, x: x / 2.5, y: (y + h * 0.82) / 2.5, w: w / 2.5, h: h / 2.5,
    }));
    const source = await openDocument(file, { darkroom: studio({ words }) });
    const session = prepare(source, 'manual.pdf', { fullName: 'Example', city: 'Town' }, false);
    const [name, city] = session.view.fields;
    assert.equal(name.label, 'Full name', warning.text);
    assert.match(name.blocked, /sign|declaration/, warning.text);
    assert.equal(name.key, '', warning.text);
    assert.deepEqual(session.packet.labels, []);
    assert.throws(() => review(session, [{ id: name.id, key: 'fullName', value: 'Example', confirmed: true }]));
    await assert.rejects(source.render({ [source.fields[0].id]: 'Example' }), /can’t be filled/);
    assert.equal(city.key, 'city');
    assert.ok(!city.blocked);
    assert.equal(review(session, [{ id: city.id, key: city.key, value: 'Town', confirmed: true }]).rows.length, 1);
    source.close();
  }
});

test('a scanned name stays manual beside a signature warning, while a separate column remains usable', () => {
  const p = paper();
  p.box(180, 160, 280, 34);
  p.box(740, 160, 205, 34);
  const fields = locate({ image: p.image(), width: 1000, height: 1000, scale: 1, words: [
    word('Full name', 80, 166, 90), word('Electronic Signature', 45, 110, 250), word('City', 658, 166, 63),
  ] });
  assert.equal(fields[0].label, 'Full name');
  assert.match(fields[0].blocked, /sign/);
  assert.equal(fields[1].label, 'City');
  assert.ok(!fields[1].blocked);
});

test('a selectable heading does not hide scanned labels, and a personal declaration stays manual', async () => {
  const p = paper();
  p.box(200, 180, 320, 50);
  p.box(200, 350, 320, 50);
  const image = p.image();
  const bytes = await form(async (doc, page) => {
    page.drawImage(await doc.embedPng(image), { x: 0, y: 0, width: 400, height: 400 });
    page.drawText('Page one', { x: 5, y: 380 });
  });
  const view = await openDocument(fixture('mixed.pdf', bytes), {
    darkroom: studio({ image, words: [{ s: 'Page one', x: 5, y: 20, w: 50, h: 10 }] }),
    reader: { read: async () => ({ lines: [
      [word('City', 105, 195, 55)], [word('I certify the above', 35, 270, 350)], [word('Name', 105, 365, 65)],
    ] }) },
  });
  const [city, name] = view.fields;
  assert.equal(city.label, 'City');
  assert.ok(city.guess && !city.blocked);
  assert.equal(name.label, 'Name');
  assert.match(name.blocked, /declaration/);
  await assert.rejects(view.render({ [name.id]: 'Test' }), /can’t be filled/);
});

test('a local scan finds empty rules, adjacent grid cells and protected or already marked boxes, then writes a PDF', async () => {
  const p = paper();
  p.box(210, 95, 300, 43);
  p.box(510, 95, 300, 43);
  p.mark(210, 200, 360, 2);
  p.box(210, 240, 240, 40);
  p.mark(250, 247, 2, 21);
  p.box(210, 310, 290, 40);
  p.box(210, 375, 24, 24);
  const image = p.image();
  const words = [
    word('First', 211, 65, 43), word('name', 263, 65, 53),
    word('Last name', 516, 65), word('City', 150, 177, 47),
    word('Company', 97, 252, 99), word('SSN', 145, 318, 50), word('Phone', 249, 378),
  ];
  let reads = 0;
  const reader = { read: async ({ data, signal, full }) => {
    reads++;
    assert.equal(full, false);
    assert.equal(signal.aborted, false);
    assert.deepEqual(data, image);
    return { lines: [words], angle: 0 };
  } };
  const view = await openDocument(fixture('scan.png', image), { reader, darkroom: studio({ image }) });
  assert.equal(reads, 1);
  assert.deepEqual(view.fields.map((f) => f.label), ['First name', 'Last name', 'City', 'Company', 'SSN', 'Phone']);
  const [first, last, city, company, ssn, phone] = view.fields;
  for (const f of [first, last, city, phone]) assert.ok(f.guess && !f.blocked, f.label + ' ' + f.blocked);
  assert.match(company.blocked, /marked/);
  assert.match(ssn.blocked, /private/);
  assert.equal(phone.kind, 'checkbox');
  const values = { [first.id]: 'Sample', [city.id]: 'City', [phone.id]: true };
  const copy = await view.render(values);
  await assertPrivate(copy);
  assert.deepEqual(copy, await view.render(values));
  const pdf = await PDFDocument.load(copy);
  assert.equal(pdf.getPageCount(), 1);
  const streams = pdf.getPage(0).node.Contents();
  const ink = Array.from({ length: streams.size() }, (_, i) =>
    Buffer.from(decodePDFRawStream(streams.lookup(i)).decode()).toString('latin1')).join('\n');
  for (const s of ['Sample', 'City']) assert.ok(ink.includes('<' + Buffer.from(s).toString('hex').toUpperCase() + '> Tj'));
});

test('cropped and rotated native pages use the same viewport as the reader', async () => {
  for (const rotation of [0, 90, 180, 270]) {
    const bytes = await form((_, page, fields) => {
      page.setCropBox(50, 50, 300, 300);
      page.setRotation(degrees(rotation));
      fields.createTextField('City').addToPage(page, { x: 100, y: 270, width: 65, height: 20 });
    });
    const view = await openDocument(fixture('rotated.pdf', bytes), { darkroom: studio({ image: paper(750, 750).image() }) });
    const f = view.fields[0];
    const [x, y] = [[50, 60], [220, 50], [185, 220], [60, 185]][rotation / 90];
    assert.ok(Math.abs(f.x - x * 2.5) < 2 && Math.abs(f.y - y * 2.5) < 2, rotation);
    assert.equal(f.w > f.h, rotation % 180 === 0);
  }
});

test('a changed source, cancelled read, spoofed image, unsupported type and unreviewed answer stop before publication', async () => {
  const file = fixture('changes.pdf', await form((_, page, fields) => fields.createTextField('City').addToPage(page, { x: 110, y: 300, width: 120, height: 18 })));
  const darkroom = studio();
  const view = await openDocument(file, { darkroom });
  const id = view.fields[0].id;
  await assert.rejects(view.render({ [id]: '1234567890123456' }), /private/);
  await assert.rejects(view.render({ [id]: '000-00-0000' }), /private/);
  await assert.rejects(view.render({ [id]: 'password' }), /private/);
  await assert.rejects(view.render({ [id]: '試験' }), /font/);
  await assert.rejects(view.render({ [id]: 'Sample\nanother line' }), /private/);
  fs.appendFileSync(file, ' ');
  await assert.rejects(view.render({ [id]: 'Town' }), /changed/);
  await assert.rejects(openDocument(file, { darkroom, signal: AbortSignal.abort() }), { name: 'AbortError' });
  await assert.rejects(openDocument(fixture('not-form.exe', ''), { darkroom }), /Choose a PDF/);
  await assert.rejects(openDocument(fixture('fake.png', '<svg></svg>'), { darkroom }), /Choose a PNG/);
  const huge = paper().image();
  huge.writeUInt32BE(60000, 16);
  await assert.rejects(openDocument(fixture('too-large.png', huge), { darkroom }), /megapixels/);
  let closed = false;
  const ctl = new AbortController();
  await assert.rejects(openDocument(file, {
    darkroom: { ...darkroom, pdfpage: async () => (ctl.abort(), new Promise(() => {})), pdfclose: async () => { closed = true; } },
    signal: ctl.signal,
  }), { name: 'AbortError' });
  assert.ok(closed);
});

test('scan controls with unlabeled or overlapping regions cannot be edited', () => {
  const pic = paper();
  pic.box(100, 120, 220, 45);
  const args = { image: pic.image(), width: 1000, height: 1000, words: [], scale: 1 };
  assert.match(locate(args)[0].blocked, /yourself/);
  const f = { x: 140, y: 131, w: 150, h: 30, key: 'City', kind: 'text' };
  const two = locate({ ...args, native: [f, { ...f, x: f.x + 5 }] });
  assert.ok(two.every((s) => s.blocked));
  const hidden = locate({ ...args, native: [{ ...f, hidden: true }], words: [word('City', 34, 130, 55)] });
  assert.deepEqual(hidden, []);
  const unknown = locate({ ...args, native: [f], scanned: true });
  assert.match(unknown[0].blocked, /printed label/);
});

test('lookalikes in a scanned signature or password label may only block a field', () => {
  const p = paper();
  const labels = ['S1gnature', 'Slgnature', 'Pa55w0rd', 'Acc0unt', 'C0nsent'];
  const words = labels.map((s, i) => {
    p.box(250, 50 + i * 90, 170, 36);
    return word(s, 132, 56 + i * 90);
  });
  const fields = locate({ image: p.image(), width: 1000, height: 1000, words, scale: 1 });
  assert.deepEqual(fields.map((f) => f.label), labels);
  assert.ok(fields.every((f) => f.blocked));
});
