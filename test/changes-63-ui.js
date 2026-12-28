'use strict';
// "Compare two versions" in Bob's window, with the real comparison behind it: the whole in one sentence, a decision by a
// click on the change itself, a Word copy with only what was taken, and nothing sent before a yes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');

const mine = ['Supply agreement', 'The supplier may deliver on any working day.', 'Either side may object within three days of delivery.', 'The price is $1,250.00 for each delivery.', 'Payment is due by June 15.', 'Damaged goods go back at the cost of the supplier.'].join('\n');
const theirs = mine.replace('may deliver', 'must deliver').replace('three days', 'ten days').replace('$1,250.00', '$1,450.00');

for (const [width, theme] of [[1180, 'dark'], [520, 'light']]) test(`two files dropped, one change kept, a copy saved, ${theme} at ${width}`, { skip, timeout: 60000 }, async (t) => {
  const answers = [{ output: [{ type: 'message', content: [{ type: 'output_text', text: '{"explanations":[]}' }] }] }];
  const r = await open(t, { page: 'changes', width, theme, once: () => answers.shift() }), { p } = r;
  await p.getByText('Drop both files here').waitFor();
  await clean(r, 'compare ' + width);
  // One file alone waits for the other one.
  await r.drop(r.file('Agreement new.txt', theirs));
  await p.getByText('And the earlier version?').waitFor();
  await clean(r, 'compare one file ' + width);
  await r.drop(r.file('Agreement old.txt', mine));
  await p.locator('.dk-stage').waitFor();
  const gist = await p.locator('.dk-gist').innerText();
  assert.match(gist, /“must deliver” instead of “may”/);
  assert.match(gist, /raised the price to \$1,450\.00/);
  assert.match(gist, /ten instead of three days/);
  await clean(r, 'compare changes ' + width);
  assert.equal(await p.getByRole('radio', { name: 'Side by side' }).count() > 0, width > 760);
  // The change itself is the button.
  await p.locator('.dk-mark', { hasText: 'ten' }).first().click();
  const card = p.locator('.dk-bubble');
  assert.match(await card.innerText(), /three.*ten/s);
  assert.equal(await card.getByRole('button', { name: 'Take theirs' }).getAttribute('aria-pressed'), 'true');
  await clean(r, 'compare card ' + width);
  await card.getByRole('button', { name: 'Keep mine' }).click();
  await p.getByText('You keep 1 change as yours and take the other 2.').waitFor();
  assert.equal(await p.locator('.dk-mark.stays').innerText(), 'three');
  await p.keyboard.press('Escape');
  r.state.target = path.join(r.dir, 'Agreement reviewed.docx');
  await r.press('Save my copy');
  await p.getByText('Which kind of copy?').waitFor();
  await clean(r, 'compare save ' + width);
  await r.press('Choose where to save');
  await p.getByText('Saved as Agreement reviewed.docx.').waitFor();
  assert.ok(fs.statSync(r.state.target).size > 1000);
  assert.equal(fs.readFileSync(path.join(r.dir, 'Agreement old.txt'), 'utf8'), mine);
  const saved = r.calls.findLast((c) => c.name === 'save').data.data;
  assert.deepEqual([saved.omit.length, saved.tracked], [1, true]);
  await r.press('Write to them');
  await p.locator('dialog[open] textarea').waitFor();
  assert.match(await p.locator('dialog[open] textarea').inputValue(), /“may object within three days of delivery” is now/);
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  await r.press('Explain them to me');
  await p.getByText('Explain these changes?').waitFor();
  assert.equal(r.state.sent.length, 0);
  await clean(r, 'compare explain ' + width);
  await r.press('Cancel');
  assert.equal(r.state.sent.length, 0);
});

test('the example, without a key: every kind of change, and the way back to the start', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t, { page: 'changes', key: false }), { p } = r;
  await r.press(/What changed in this lease/);
  await p.locator('.dk-stage').waitFor();
  await p.locator('.seg', { hasText: 'One text' }).getByText('One text').click();
  assert.equal(await p.locator('.dk-pair').count(), 0);
  await r.press('Next change');
  assert.equal(await p.locator('.dk-item[aria-current]').count(), 1);
  await r.press('Explain them to me');
  await p.getByText(/needs your OpenAI key/).waitFor();
  await r.press('Other files');
  await p.getByText('Drop both files here').waitFor();
  r.fine();
});
