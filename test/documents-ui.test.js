'use strict';
// The door "Documents" in Bob's window, with the real parts behind it: what was dropped is recognized, lies ready in the
// right tool with one press, and stands among the last documents afterwards. No page of it is wider than the window.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clean, open, skip } = require('./documents-home');

const lease = (rent, days) => ['Lease agreement', 'The tenant pays ' + rent + ' each month, on the first day of the month.', 'Either side may end the lease within ' + days + ' days.', 'The tenant keeps the garden in good order and waters it in summer.', 'Repairs to the roof and to the heating are paid by the owner.'].join('\n');
const invoice = (n) => `Invoice\nVendor: Paper Mill ${n}\nInvoice number: ${100 + n}\nDue date: March ${n}, 2027\nTotal: $${n * 120}.00`;

test('two versions of a lease: dropped, recognized, compared, and among the last documents afterwards', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, {}), { p } = r;
  await p.getByText('Drop your files here').waitFor();
  assert.equal(await p.locator('.k-tool').count(), 9);
  assert.equal(await p.locator('.k-tool', { hasText: 'Carry over' }).count(), 1);
  for (const name of ['Compare two versions', 'Review a long text', 'Table from files', 'Fill in a form', 'Work on a PDF', 'Work through comments', 'Check a spreadsheet', 'Number Detective']) assert.equal(await p.locator('.k-tool', { hasText: name }).count(), 1, name);
  await clean(r, 'documents');
  await r.drop(r.file('Lease March.txt', lease('$1,200', 'three')), r.file('Lease April.txt', lease('$1,350', 'ten')));
  await p.locator('.dk-found').waitFor();
  assert.match(await p.locator('.dk-found').innerText(), /two versions/i);
  await clean(r, 'documents found');
  await r.press('Compare the two');
  await p.locator('.dk-stage').waitFor();
  assert.match(await p.locator('.dk-gist').innerText(), /\$1,200.*\$1,350/);
  assert.equal(r.state.sent.length, 0);
  await p.evaluate(() => [...document.querySelectorAll('nav button, #nav button, aside button')].find((b) => /Documents/.test(b.textContent)).click());
  await p.getByText('Your last documents').waitFor();
  const last = p.locator('.row', { hasText: 'Lease April.txt' }).first();
  assert.match(await last.innerText(), /Compare two versions/i);
  await clean(r, 'documents with last ones');
  await last.getByRole('button', { name: /Forget/ }).click();
  await p.locator('#view').getByText(/is out of the list/).waitFor();
  await r.press('Undo');
  await last.getByRole('button', { name: /Open again/ }).click();
  await p.locator('.dk-stage').waitFor();
  r.fine();
});

test('several invoices become a table with one press, and a type he can’t read is said plainly', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { width: 520, theme: 'light' }), { p } = r;
  await p.getByText('Drop your files here').waitFor();
  await clean(r, 'documents narrow');
  await r.drop(r.file('song.mp3', 'x'));
  await p.locator('.k-drop').getByText(/can’t|only/).first().waitFor();
  assert.deepEqual(await p.locator('.dk-found').count(), 0);
  await r.drop(...[1, 2, 3].map((n) => r.file(`Bill ${n}.txt`, invoice(n))));
  await p.locator('.dk-found').waitFor();
  await clean(r, 'documents found narrow');
  await p.locator('.dk-found .btn.flow').click();
  await p.locator('.ev-cell', { hasText: 'Paper Mill 3' }).waitFor();
  assert.match(await p.locator('.ev-grid').innerText(), /\$360\.00/);
  r.fine();
});

test('the example opens a comparison without a key and without cost', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t, { key: false }), { p } = r;
  await r.press(/What changed in this lease/);
  await p.locator('.dk-stage').waitFor();
  assert.ok(await p.locator('.dk-mark').count() > 3);
  assert.equal(r.state.sent.length, 0);
  r.fine();
});
