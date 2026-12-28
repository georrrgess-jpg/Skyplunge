'use strict';
// Invented papers for the tests of PDFs: a contract, a letter, a form that is only lines, one with fields, and scans of them,
// with somebody who "reads" the scans. All names, numbers and addresses are made up.
const { PDFDocument, StandardFonts, rgb, degrees } = require('pdf-lib');
const { dark } = require('./pdf-dark');
const { reading } = require('../src/main/pdf/reading');

const LETTER = [612, 792];
/** @param rows [text, x, y from the top, size, bold] */
async function paper(sheets, { size = LETTER, title = '', author = '', more } = {}) {
  const doc = await PDFDocument.create(), sans = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  if (title) doc.setTitle(title);
  if (author) doc.setAuthor(author);
  for (const { rows = [], lines = [], boxes = [], turn = 0 } of sheets) {
    const page = doc.addPage(size), h = size[1];
    for (const [text, x, y, s = 11, b] of rows) page.drawText(text, { x, y: h - y, size: s, font: b ? bold : sans });
    for (const [x, y, w] of lines) page.drawLine({ start: { x, y: h - y }, end: { x: x + w, y: h - y }, thickness: 0.8, color: rgb(0, 0, 0) });
    for (const [x, y, w, hh] of boxes) page.drawRectangle({ x, y: h - y - hh, width: w, height: hh, borderWidth: 0.8, borderColor: rgb(0, 0, 0), color: rgb(1, 1, 1) });
    if (turn) page.setRotation(degrees(turn));
  }
  await more?.(doc, { sans, bold });
  return doc.save();
}

const contract = () => paper([{ rows: [
  ['Garden Lease Agreement', 72, 80, 18, true],
  ['This agreement is made between Harbor Garden Club and Rowan Ellery.', 72, 116],
  ['The plot is number 14 on the south side. The yearly fee is $180.00, due on Monday, March 2.', 72, 134],
  ['Rowan Ellery lives at 48 Juniper Lane, Portsend, ME 04111 and can be reached at 207-555-0148.', 72, 152],
  ['Water is included from April to October. Tools stay in the shed.', 72, 170],
  ['Place, date', 72, 652, 9], ['Signature of the tenant (Rowan Ellery)', 320, 652, 9], ['Signature of the club', 72, 722, 9],
], lines: [[72, 640, 180], [320, 640, 200], [72, 710, 180]] }], { title: 'Garden lease', author: 'Mira Fensworth' });

const letter = () => paper([
  { rows: [['Harbor Garden Club', 72, 40, 9], ['Rowan Ellery, 48 Juniper Lane, Portsend, ME 04111', 72, 100], ['Dear Rowan,', 72, 160],
    ['please pay the fee to account 5519 0042 7718 by Friday. Your card 4111 1111 1111 1111 was not charged.', 72, 180],
    ['Our own account is DE89 3704 0044 0532 0130 00 if you prefer to send it from abroad.', 72, 198], ['Write to rowan.ellery@example.com or call 207-555-0148.', 72, 216], ['See you on Wednesday!', 72, 252],
    ['Account 5519 0042 7718', 72, 760, 8]] },
  { rows: [['Harbor Garden Club', 72, 40, 9], ['Everything else is on the board in the shed.', 72, 100], ['48 Juniper Lane, Portsend', 72, 130], ['Account 5519 0042 7718', 72, 760, 8]] },
], { title: 'Fee for Rowan Ellery', author: 'Mira Fensworth' });

const lined = () => paper([{ rows: [['Membership Application', 72, 80, 18, true], ['Name:', 72, 140], ['Street:', 72, 170], ['City:', 72, 200], ['Phone:', 330, 200], ['I would like a plot in the shade', 96, 240], ['I have my own tools', 96, 262], ['Date:', 72, 330], ['Signature:', 330, 330]],
  lines: [[112, 142, 380], [112, 172, 380], [112, 202, 190], [372, 202, 120], [112, 332, 150], [392, 332, 140]], boxes: [[72, 230, 12, 12], [72, 252, 12, 12]] }]);

const fielded = () => paper([{ rows: [['Plot Survey', 72, 80, 18, true], ['Your name', 72, 130], ['Remarks', 72, 170], ['Size', 72, 260], ['Yes, send me news', 96, 300], ['Morning', 96, 330], ['Evening', 196, 330]] }], { more: async (doc) => {
  const form = doc.getForm(), page = doc.getPage(0), h = LETTER[1], at = (x, y, width, height) => ({ x, y: h - y - height, width, height });
  form.createTextField('person.name').addToPage(page, at(160, 118, 260, 18));
  const many = form.createTextField('remarks');
  many.enableMultiline();
  many.addToPage(page, at(160, 158, 300, 70));
  const pick = form.createDropdown('size');
  pick.addOptions(['Small', 'Medium', 'Large']);
  pick.addToPage(page, at(160, 248, 120, 18));
  form.createCheckBox('news').addToPage(page, at(72, 290, 12, 12));
  const time = form.createRadioGroup('time');
  time.addOptionToPage('morning', page, at(72, 320, 12, 12));
  time.addOptionToPage('evening', page, at(172, 320, 12, 12));
} });

/**
 * The same pages as if they had come out of a scanner.
 * @param tilt in degrees  @param turn in quarters, how it was laid in
 * @returns { bytes, read }: `read` is the real way to the words of a scan, with somebody in the place of the reader of Windows who
 *   knows what is on them, and tells the places as roughly as it does
 */
async function scan(bytes, { tilt = 0, turn = 0, dpi = 150, quality = 82 } = {}) {
  const { ask, room, canvas } = await dark(), key = `scan${Math.random()}`, { pages } = await ask('pdfopen', { key, bytes }), doc = await PDFDocument.create(), sheets = [], pen = canvas.createCanvas(8, 8).getContext('2d');
  canvas.GlobalFonts.registerFromPath(require('node:path').join(require.resolve('pdfjs-dist/package.json'), '../standard_fonts/LiberationSans-Regular.ttf'), 'Paper');
  pen.font = '100px Paper';
  const wide = (t) => pen.measureText(t).width;
  for (let n = 1; n <= pages; n++) {
    const pic = await ask('pdfpage', { key, page: n, dpi, to: 'png' }), img = await canvas.loadImage(Buffer.from(pic.bytes)), flat = turn % 180 === 0, c = canvas.createCanvas(flat ? pic.w : pic.h, flat ? pic.h : pic.w), x = c.getContext('2d'), a = ((tilt + turn) * Math.PI) / 180;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2);
    x.rotate(a);
    x.drawImage(img, -pic.w / 2, -pic.h / 2);
    const jpg = await doc.embedJpg(await c.encode('jpeg', quality)), page = doc.addPage([(c.width / dpi) * 72, (c.height / dpi) * 72]);
    page.drawImage(jpg, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    // Each word on its own, as readers of pictures tell them, on the paper as it lies now.
    const k = dpi / 72, lines = [];
    for (const w of await ask('pdfwords', { key, page: n })) {
      const line = [], all = wide(w.s);
      let before = '';
      for (const t of w.s.split(/(\s+)/)) {
        if (t.trim()) {
          const W = (wide(t) / all) * w.w * k, px = (w.x + (wide(before) / all) * w.w) * k + W / 2 - pic.w / 2, py = (w.y - w.h * 0.36) * k - pic.h / 2, H = w.h * k * 0.8;
          line.push({ text: t, x: (c.width / 2 + px * Math.cos(a) - py * Math.sin(a) - W / 2) / c.width, y: (c.height / 2 + py * Math.cos(a) + px * Math.sin(a) - H / 2) / c.height, w: W / c.width, h: H / c.height });
        }
        before += t;
      }
      if (line.length) lines.push(line);
    }
    sheets.push(lines);
  }
  await ask('pdfclose', { key });
  let now = 1;
  // Turned paper is only read once it stands upright: it is as wide as the first one was, and not as this one is.
  const reader = { read: async ({ data }) => {
    const w = Buffer.from(data).readUInt32BE(16), h = Buffer.from(data).readUInt32BE(20), [pw, ph] = [doc.getPage(now - 1).getWidth(), doc.getPage(now - 1).getHeight()], same = Math.abs(w / h - pw / ph) < 0.02;
    if (turn && (same || reader.tried++ < (turn === 270 ? 0 : 1))) return { w, h, angle: 0, lines: [] };
    return { w, h, angle: 0, lines: sheets[now - 1].map((l) => l.map((b) => ({ text: b.text, x: b.x * w, y: b.y * h, w: b.w * w, h: b.h * h }))) };
  }, tried: 0 };
  const read = reading({ darkroom: room, reader: () => reader });
  return { bytes: await doc.save(), read: (args) => { now = args.page; reader.tried = 0; return read(args); } };
}

module.exports = { paper, contract, letter, lined, fielded, scan };
