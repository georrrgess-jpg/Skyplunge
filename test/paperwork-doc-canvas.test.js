'use strict';
// Exercise Bob's actual offline canvas and PDF.js using only in-memory synthetic
// pages. Run this file directly with --ocr on Windows to also use local OCR.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument, rgb } = require('pdf-lib/dist/pdf-lib.min.js');
const { playwright } = require('./access-checks');
const { openDocument } = require('../src/main/paperwork/documents');
const { form, review } = require('../src/main/paperwork/form');

const tool = playwright();
async function canvas(t) {
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage(), root = path.dirname(require.resolve('pdfjs-dist/package.json'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'forms.invalid') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Local canvas</title>' });
    const file = path.resolve(root, url.pathname.slice('/pdfjs/'.length));
    if (!url.pathname.startsWith('/pdfjs/') || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
    return route.fulfill({ path: file, contentType: file.endsWith('.mjs') ? 'text/javascript' : file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' });
  });
  await page.goto('https://forms.invalid/');
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, '../src/renderer/darkroom.js'), 'utf8') });
  const rpc = (op) => async (args) => {
    const value = await page.evaluate(async ({ op, args }) => {
      if (args.bytes) args.bytes = Uint8Array.from(atob(args.bytes), (c) => c.charCodeAt(0));
      const value = await globalThis.darkroom[op](args);
      if (value?.bytes) {
        let raw = '';
        for (let i = 0; i < value.bytes.length; i += 16384) raw += String.fromCharCode(...value.bytes.subarray(i, i + 16384));
        value.bytes = btoa(raw);
      }
      return value;
    }, { op, args: { ...args, ...(args.bytes && { bytes: Buffer.from(args.bytes).toString('base64') }) } });
    if (value?.bytes) value.bytes = Buffer.from(value.bytes, 'base64');
    return value;
  };
  return Object.fromEntries(['pdfopen', 'pdfpage', 'pdfwords', 'pdfclose', 'picture'].map((n) => [n, rpc(n)]));
}

async function original() {
  const doc = await PDFDocument.create(), form = doc.getForm(), black = rgb(0, 0, 0);
  const native = doc.addPage([400, 400]), flat = doc.addPage([400, 400]);
  const captions = ['First name', 'Town', 'Signature'];
  for (const [i, label] of captions.entries()) {
    const y = 334 - i * 59;
    for (const page of [native, flat]) page.drawText(label, { x: 27, y, size: 14 });
    const f = form.createTextField(['firstName', 'Text2', 'Other'][i]);
    f.addToPage(native, { x: 124, y: y - 6, width: 220, height: 24 });
    if (i === 1) flat.drawLine({ start: { x: 124, y: y - 6 }, end: { x: 344, y: y - 6 }, thickness: 1, color: black });
    else flat.drawRectangle({ x: 124, y: y - 6, width: 220, height: 24, borderWidth: 1, borderColor: black });
  }
  native.drawText('Country', { x: 27, y: 157, size: 14 });
  native.drawLine({ start: { x: 124, y: 151 }, end: { x: 344, y: 151 }, thickness: 1, color: black });
  return doc.save();
}

test('the PDF canvas aligns native fields and printed blanks and checks the copy with a second reader',
  { skip: tool ? false : 'Requires the optional Playwright test tools', timeout: 65000 }, async (t) => {
    const darkroom = await canvas(t), file = path.join(home, 'two-types.pdf');
    await assert.rejects(darkroom.pdfopen({ key: 'bad', bytes: Buffer.from('Invalid PDF') }), /unreadable/);
    await darkroom.pdfclose({ key: 'bad' });
    fs.writeFileSync(file, await original());
    const view = await openDocument(file, { darkroom });
    assert.equal(view.pages.length, 2);
    const document = form(view, 'example.pdf', { firstName: 'Test', city: 'Sampletown', country: 'Example' }, false);
    assert.deepEqual(document.packet.labels, []);
    for (const index of [0, 1]) {
      const fields = view.fields.filter((f) => f.page === index);
      assert.deepEqual(fields.map((f) => f.label), ['First name', 'Town', 'Signature', ...(index ? [] : ['Country'])]);
      const [name, town, sign] = fields;
      assert.ok(Math.abs(name.x - 310) < 4 && Math.abs(name.y - 120) < 4);
      assert.ok(!name.blocked && !town.blocked, JSON.stringify(fields));
      assert.match(sign.blocked, /sign/i);
      if (index) assert.ok(name.guess && town.guess);
      else assert.ok(fields[3].guess && !fields[3].blocked);
    }
    const { values } = review(document, document.view.fields.filter((f) => !f.blocked).map((f) => ({
      id: f.id, key: f.key, value: document.view.values[f.key], confirmed: true,
    })));
    const copy = await view.render(values);
    const page = await PDFDocument.load(copy);
    assert.equal(page.getForm().getTextField('firstName').getText(), 'Test');
    assert.equal(page.getForm().getTextField('Text2').getText(), 'Sampletown');
    assert.ok(!page.getForm().getTextField('Other').getText());
    await darkroom.pdfopen({ key: 'copy', bytes: copy });
    try {
      const mixed = await darkroom.pdfwords({ key: 'copy', page: 1 });
      assert.ok(mixed.some((i) => i.s === 'Example' && i.x > 124 && i.y > 231 && i.y < 250));
      const words = await darkroom.pdfwords({ key: 'copy', page: 2 });
      assert.ok(words.some((i) => i.s === 'Test' && i.x > 124 && i.y > 48 && i.y < 72), JSON.stringify(words));
      assert.ok(words.some((i) => i.s === 'Sampletown' && i.x > 124 && i.y < 131));
    } finally {
      await darkroom.pdfclose({ key: 'copy' });
    }
    const bytes = Buffer.from(view.pages[1].image.split(',')[1], 'base64');
    for (const to of ['jpg', 'webp']) {
      const scan = path.join(home, 'synthetic.' + to);
      fs.writeFileSync(scan, (await darkroom.picture({ bytes, to })).bytes);
      const lines = [[{ text: 'First name', x: 65, y: 138, w: 155, h: 32 }]];
      const preview = await openDocument(scan, { darkroom, reader: { read: async () => ({ lines }) } });
      assert.ok(preview.fields.some((f) => f.label === 'First name' && f.guess && !f.blocked), to);
      preview.close();
    }
    if (process.argv.includes('--ocr')) {
      const { Recogniser } = require('../src/main/ocr/recogniser');
      const png = path.join(home, 'synthetic.png');
      fs.writeFileSync(png, bytes);
      const reader = new Recogniser();
      try {
        const scan = await openDocument(png, { darkroom, reader });
        assert.deepEqual(scan.fields.map((f) => f.label.toLowerCase()), ['first name', 'town', 'signature']);
        assert.ok(!scan.fields[0].blocked && !scan.fields[1].blocked && scan.fields[2].blocked);
        const result = await scan.render({ [scan.fields[1].id]: 'Sampletown' });
        await darkroom.pdfopen({ key: 'scan', bytes: result });
        try {
          const words = await darkroom.pdfwords({ key: 'scan', page: 1 });
          assert.ok(words.some((w) => w.s === 'Sampletown' && w.x > 154 && w.y > 132 && w.y < 165));
        } finally {
          await darkroom.pdfclose({ key: 'scan' });
        }
        scan.close();
        t.diagnostic('Local Windows OCR identified the printed boxes and the underline.');
      } finally {
        reader.end();
      }
    }
    view.close();
  });
