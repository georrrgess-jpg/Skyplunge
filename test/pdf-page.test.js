'use strict';
// "Work on a PDF" as somebody sees it: from the example to a saved copy with each of its tools, in both looks and in narrow
// and wide windows, with the mouse and with the keyboard.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const made = require('./pdf-made');
const { open, clean, skip } = require('./pdf-home');
const { open: read } = require('../src/main/pdf/open');
const { Walker } = require('../src/main/pdf/walk');
const { lettersOf, textOf } = require('../src/main/pdf/find');

const ABOUT = { fullName: 'Rowan Ellery', street: '48 Juniper Lane', city: 'Portsend', postalCode: '04111' };
const tab = (r, name) => r.p.locator('nav.tabs button', { hasText: name }).click();
const key = (r, name) => r.p.locator(`[data-key="${name}"]`);
const main = async (r) => { await r.p.locator('.pd-foot .btn').click(); await r.drawn(); };
const said = (r) => r.p.locator('.dk-line').innerText();
async function texts(file, password) {
  const doc = await read(fs.readFileSync(file), 'x', { password, need: 'copy' }), w = new Walker(doc);
  return doc.getPages().map((p) => textOf(lettersOf(w, p).list).replace(/\s+/g, ' '));
}
async function shown(r, file) {
  r.state.picked = [file];
  r.state.target = path.join(r.dir, 'out.pdf');
  await r.p.locator('.k-drop input[type=file]').setInputFiles(file);
  await r.quiet();
}
const box = (r, sel, n = 0) => r.p.locator(sel).nth(n).boundingBox();
async function drag(r, from, to) {
  await r.p.mouse.move(...from);
  await r.p.mouse.down();
  await r.p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await r.p.mouse.move(...to, { steps: 4 });
  await r.p.mouse.up();
}

for (const [theme, width] of [['dark', 1180], ['light', 1440], ['dark', 460], ['light', 700]]) test(`each tool in a ${theme} window of ${width}`, { skip }, async (t) => {
  const r = await open(t, { theme, width, about: ABOUT }), at = (s) => clean(r, `pdf ${theme} ${width} ${s}`);
  await r.p.waitForSelector('.k-drop');
  await at('start');
  await r.sample();
  await at('open');
  await r.press('Draw it');
  await r.p.waitForTimeout(350);
  await r.sign();
  await at('pad');
  await r.press('Keep it');
  await r.drawn();
  assert.equal(await r.p.locator('.pd-move.signature').count(), 1);
  assert.equal(await r.p.locator('.pd-move.text').innerText(), `Portsend, ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`);
  await at('sign');
  await main(r);
  assert.match(await said(r), /^Signed/);
  assert.deepEqual(r.asked, [{ question: 'Put your signature on “Garden lease (example).pdf”, page 2?', how: { local: true } }]);
  await tab(r, 'Black out');
  await key(r, 'said').fill('my address and all account numbers');
  await key(r, 'look').click();
  await r.drawn();
  assert.equal(await r.p.locator('.pd-tick').count(), 6, 'street, town, postal code, and the number in the text and in both footers');
  await at('black');
  await main(r);
  assert.match(await said(r), /^All 6 places are gone/);
  await at('gone');
  await tab(r, 'Fill in');
  await r.drawn();
  await at('fill');
  await tab(r, 'Change text');
  await key(r, 'from').fill('Monday, March 2');
  await key(r, 'to').fill('Friday, March 6');
  await r.press('Find it');
  await r.drawn();
  await at('change');
  await main(r);
  assert.match(await said(r), /^Changed in 1 place, in the same type/);
  await tab(r, 'Pages');
  await r.drawn();
  await at('pages');
  await tab(r, 'Stamp');
  await r.press('Stamp it');
  await r.drawn();
  await at('stamp');
  await tab(r, 'Scan and size');
  await r.press('Compare sizes');
  await r.drawn();
  await at('more');
  await r.p.getByRole('radio', { name: 'Both' }).click();
  await r.drawn();
  assert.equal(await r.p.locator('.pd-leaf').count(), 4);
  await at('both');
  r.state.target = path.join(r.dir, 'lease.pdf');
  await r.press('Save a copy');
  await r.quiet();
  const [one, two] = await texts(r.state.target);
  assert.match(one, /Friday, March 6/);
  for (const gone of ['Juniper', 'Portsend', '04111', '5519']) assert.ok(!(one + two.replace(/Portsend, \w+ \d+, \d+/, '')).includes(gone), gone);
  assert.match(two, /Portsend, \w+ \d+, \d{4}/, 'the place that was written when it was signed stays');
});

test('the signature can be dragged, moved with the keys, resized and taken away', { skip }, async (t) => {
  const r = await open(t, { about: ABOUT });
  await r.sample();
  await r.press('Draw it');
  await r.p.waitForTimeout(350);
  await r.sign();
  await r.press('Keep it');
  await r.drawn();
  const a = await box(r, '.pd-move.signature');
  await drag(r, [a.x + a.width / 2, a.y + a.height / 2], [a.x + a.width / 2 - 60, a.y + a.height / 2 + 90]);
  const b = await box(r, '.pd-move.signature');
  assert.ok(Math.abs(b.x - a.x + 60) < 2 && Math.abs(b.y - a.y - 90) < 2, 'where it was let go');
  const g = await box(r, '.pd-move.signature .pd-grip');
  await drag(r, [g.x + 7, g.y + 7], [g.x + 47, g.y + 7]);
  const c = await box(r, '.pd-move.signature');
  assert.ok(c.width > b.width + 30 && Math.abs(c.width / c.height - b.width / b.height) < 0.1, 'larger, in the same shape');
  await r.p.locator('.pd-move.signature').focus();
  await r.p.keyboard.press('Shift+ArrowRight');
  const d = await box(r, '.pd-move.signature');
  assert.ok(d.x > c.x + 6);
  assert.match(await r.p.locator('.pd-move.signature').getAttribute('aria-label'), /on page 2\. The arrow keys move it/);
  await r.p.keyboard.press('Delete');
  assert.equal(await r.p.locator('.pd-move.signature').count(), 0);
  assert.ok(await r.p.locator('.pd-foot .btn').isDisabled(), 'nothing to sign with');
  await key(r, 'free').click();
  assert.equal(await r.p.locator('.pd-move.signature').count(), 1);
  r.fine();
});

test('a no to the question leaves the document as it was', { skip }, async (t) => {
  const r = await open(t, { yes: false });
  await r.sample();
  await r.press('Draw it');
  await r.p.waitForTimeout(350);
  await r.sign();
  await r.press('Keep it');
  await r.drawn();
  await main(r);
  assert.equal(await said(r), 'Not signed. Nothing was changed.');
  assert.ok(await r.p.getByRole('button', { name: 'Save a copy' }).isDisabled());
  assert.ok(!r.ran.includes('sign'));
});

test('places that somebody marks by hand go as well, and one tick less stays', { skip }, async (t) => {
  const r = await open(t);
  await r.sample();
  await tab(r, 'Black out');
  await key(r, 'said').fill('Rowan Ellery');
  await key(r, 'said').press('Enter');
  await r.drawn();
  assert.equal(await r.p.locator('.pd-tick').count(), 2);
  await r.p.locator('.pd-tick input').nth(1).uncheck();
  await key(r, 'hand').click();
  await r.p.waitForTimeout(100);
  await r.p.locator('.dk-reader .k-desk').evaluate((e) => (e.scrollTop = 0));
  const l = await box(r, '.pd-leaf'), k = l.width / 612, at = (x, y) => [l.x + x * k, l.y + y * k];
  await drag(r, at(68, 95 - 12), at(330, 112)); // the heading
  assert.equal(await r.p.locator('.pd-move.box').count(), 1);
  assert.equal(await r.p.locator('.pd-foot .btn').innerText(), 'Black out 2 places');
  await main(r);
  r.state.target = path.join(r.dir, 'hand.pdf');
  await r.press('Save a copy');
  await r.quiet();
  const [one, two] = await texts(r.state.target);
  assert.ok(!one.includes('Garden Lease Agreement') && !one.includes('Rowan Ellery') && one.includes('Harbor Garden Club'));
  assert.match(two, /Rowan Ellery/, 'the one without its tick');
  r.fine();
});

test('pages are put in order by dragging and with the keys', { skip }, async (t) => {
  const r = await open(t);
  await r.sample();
  await tab(r, 'Pages');
  await r.drawn();
  const [a, b] = [await box(r, '.pd-thumb'), await box(r, '.pd-thumb', 1)];
  await drag(r, [a.x + a.width / 2, a.y + 60], [b.x + b.width * 0.8, b.y + 70]);
  assert.match(await r.p.locator('.pd-thumb').first().getAttribute('aria-label'), /^Page 2, now 1 of 2/);
  await r.p.locator('.pd-thumb').first().focus();
  await r.p.keyboard.press('Control+ArrowRight');
  assert.match(await r.p.locator('.pd-thumb').first().getAttribute('aria-label'), /^Page 1/);
  await r.p.keyboard.press('Control+ArrowLeft');
  await key(r, 'right').click();
  await main(r);
  assert.match(await said(r), /in your order/);
  await tab(r, 'Sign');
  await r.p.getByRole('radio', { name: 'Both' }).click();
  await r.drawn();
  assert.deepEqual(await r.p.locator('.pd-leaf').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['Page 2 as it was', 'Page 1', 'Page 1 as it was', 'Page 2'], 'what belongs together stands side by side');
  await r.press('Undo');
  await r.drawn();
  assert.ok(await r.p.getByRole('button', { name: 'Save a copy' }).isDisabled());
  r.fine();
});

test('a form is filled in, with what is in About me on a wish, and a scan is laid straight and made smaller', { skip }, async (t) => {
  const scan = await made.scan(await made.letter(), { tilt: 2.3, dpi: 130 }), r = await open(t, { about: ABOUT, read: scan.read });
  await shown(r, r.file('form.pdf', await made.lined()));
  await r.drawn();
  await tab(r, 'Fill in');
  await r.drawn();
  await r.p.getByRole('button', { name: 'Put them in' }).click();
  assert.equal(await r.p.locator('.pd-side .input').first().inputValue(), 'Rowan Ellery');
  await key(r, 'text').click();
  await key(r, 'own0').fill('Gate code is on the board');
  await r.p.locator('.pd-move.text').focus();
  for (let i = 0; i < 12; i++) await r.p.keyboard.press('Shift+ArrowDown'); // to where nothing is printed
  await main(r);
  assert.match(await said(r), /^Your answers are in/);
  await r.press('Save a copy');
  await r.quiet();
  const all = (await texts(r.state.target)).join(' ');
  assert.match(all, /Rowan Ellery/);
  assert.match(all, /Gate code is on the board/);
  await r.press('Another PDF');
  await r.quiet();
  await shown(r, r.file('scan.pdf', scan.bytes));
  await r.drawn();
  await tab(r, 'Scan and size');
  await key(r, 'straight').click();
  await r.drawn();
  assert.match(await said(r), /laid straight/);
  await key(r, 'sizes').click();
  await r.drawn();
  await clean(r, 'pdf sizes of a scan');
  await key(r, 'size2').check();
  await r.drawn();
  await main(r);
  assert.match(await said(r), /^Now it has \d+ KB instead of/);
  r.fine();
});

test('a file with a password asks for it, and the copy has the same one', { skip }, async (t) => {
  const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js'), { save } = require('../src/main/pdf/open'), r = await open(t);
  const doc = await PDFDocument.load(await made.contract());
  doc.lock = { password: 'pear tree', p: -4 };
  await shown(r, r.file('locked.pdf', await save(doc)));
  await clean(r, 'pdf locked');
  await r.p.locator('.pd-lock input').fill('apple tree');
  await r.press('Open it');
  await r.quiet();
  assert.match(await r.p.locator('.pd-lock').innerText(), /not the password/);
  await r.p.locator('.pd-lock input').fill('pear tree');
  await r.press('Open it');
  await r.drawn();
  await tab(r, 'Stamp');
  await r.press('Stamp it');
  await r.drawn();
  await r.press('Save a copy');
  await r.quiet();
  await assert.rejects(texts(r.state.target), /password/);
  assert.match((await texts(r.state.target, 'pear tree')).join(' '), /COPY/);
});

test('a receipt can’t be changed, and leaving an unsaved copy is asked first', { skip }, async (t) => {
  const r = await open(t);
  await shown(r, r.file('receipt.pdf', await made.paper([{ rows: [['Hollow Oak Hardware', 72, 80, 16, true], ['Receipt no. 1184', 72, 120], ['Garden hose 24.90', 72, 150], ['Total 24.90', 72, 180], ['Paid by card', 72, 210]] }])));
  await r.drawn();
  await tab(r, 'Change text');
  await clean(r, 'pdf proof');
  assert.match(await r.p.locator('.pd-side').innerText(), /receipt/i);
  assert.equal(await key(r, 'from').count(), 0);
  await tab(r, 'Stamp');
  await r.p.getByRole('textbox', { name: 'What it says' }).fill('PAID');
  await r.press('Stamp it');
  await r.quiet();
  assert.match(await said(r), /proves something/);
  await r.p.getByRole('textbox', { name: 'What it says' }).fill('COPY');
  await r.press('Stamp it');
  await r.drawn();
  await r.press('Another PDF');
  assert.match(await r.p.locator('dialog[open]').innerText(), /not saved yet/);
  await r.press('Leave it');
  await r.p.waitForSelector('.k-drop');
  r.fine();
});

test('a very long file name without a blank stays in the window', { skip }, async (t) => {
  for (const width of [1180, 460]) {
    const r = await open(t, { width });
    await shown(r, r.file('Quarterly_report_of_the_northern_harbor_association_with_all_corrections_final_version_27_approved.pdf', await made.paper([{ rows: [['Minutes of the harbor association', 72, 80, 16, true], ['The gate stays open until eight.', 72, 120]] }])));
    await r.drawn();
    await clean(r, `pdf long name ${width}`);
    assert.ok(await r.p.evaluate(() => [...document.querySelectorAll('.page-head *')].every((e) => e.getBoundingClientRect().right <= innerWidth)), `the head ends in the window at ${width}`);
  }
});
