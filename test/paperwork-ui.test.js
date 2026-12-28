'use strict';
// "Fill in a form" in Bob's window, with the real part behind it and a pretend form, browser and model: one yes for all
// the answers he is sure of, a yes of its own for a guess, new answers kept for next time, and nothing filled in, saved or
// sent before the person said so.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');

/** The printed part of a form. The answers on it have to come from the page. */
function drawn() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 720, height: 560 }), c = canvas.getContext('2d');
  c.fillStyle = 'white';
  c.fillRect(0, 0, 720, 560);
  c.fillStyle = '#1f334f';
  c.font = 'bold 28px Arial';
  c.fillText('Weekend workshop', 40, 50);
  c.font = '20px Arial';
  const fields = ['Full name', 'Email', 'Town', 'Emergency contact', 'Contact details', 'Signature'].map((label, i) => {
    const y = 84 + i * 76;
    c.fillText(label, 40, y + 30);
    c.strokeRect(239, y - 1, 442, 46);
    return { id: 'f' + i, label, kind: 'text', x: 240, y, w: 440, h: 44, page: 0, guess: i === 2 };
  });
  return { image: canvas.toDataURL(), width: 720, height: 560, fields };
}
async function rig(t, options) {
  const saved = [], filled = [], made = {};
  const r = await open(t, { page: 'paperwork', once: () => ({ output: [{ type: 'message', content: [{ text: '["email"]' }] }] }), ...options, ctx: { paperwork: {
    documents: { extensions: ['pdf'], openDocument: async () => ({ pages: [made.page], fields: made.fields, render: async (values) => { saved.push(values); return Buffer.from('filled'); } }) },
    web: { openWeb: async () => ({ site: 'workshops.example.org', pages: [{ width: 800, height: 500 }], fields: made.fields, fill: async (values) => { filled.push(values); return { filled: Object.keys(values).length, skipped: 0 }; } }) },
  } } });
  const { fields, ...page } = await r.p.evaluate(drawn);
  Object.assign(made, { fields, page });
  return Object.assign(r, { saved, filled });
}
async function aboutMe(r, values) {
  const { p } = r;
  await p.locator('.k-row, .row').filter({ hasText: 'About me' }).getByRole('button').click();
  await p.getByText('Fields of your own').waitFor();
  for (const [name, value] of Object.entries(values)) await p.getByLabel(new RegExp('^' + name)).first().fill(value);
}

for (const [width, theme] of [[1180, 'dark'], [520, 'light']]) test(`a known form: one yes for the sure ones, one for the guess, and the new answer kept, ${theme} at ${width}`, { skip, timeout: 75000 }, async (t) => {
  const r = await rig(t, { width, theme }), { p } = r;
  await p.locator('.k-drop[data-guide=open]').getByText('Drop a form here').waitFor();
  await clean(r, 'form ' + width);
  await aboutMe(r, { 'Full name': 'Aster Vale', Email: 'aster@example.org', City: 'Albany', Phone: '123-45-6789' });
  await r.press('Save');
  // A number that looks like an ID is refused at its own box, and nothing is kept.
  await p.getByText(/number/i).first().waitFor();
  assert.equal(fs.existsSync(path.join(r.dir, 'paperwork.json')), false);
  await p.getByLabel(/^Phone/).fill('');
  await clean(r, 'form about me ' + width);
  await r.press('Save');
  await p.getByText(/Kept\. I put this into every form/).waitFor();
  assert.doesNotMatch(fs.readFileSync(path.join(r.dir, 'paperwork.json'), 'utf8'), /Aster|Albany/);
  assert.doesNotMatch(await p.locator('#page').innerText(), /Aster|Albany/);
  const file = r.file('Workshop.pdf', 'original');
  await r.drop(file);
  await p.getByText('I am sure of 2 answers. One more is only a guess, in yellow.').waitFor();
  assert.equal(await p.locator('.pw-row').count(), 5, 'the signature has no box here');
  assert.match(await p.locator('.pw-yours').innerText(), /Signature/);
  assert.equal(await p.locator('.pw-box[data-is=guess]').innerText(), 'Albany');
  assert.equal(await p.getByRole('button', { name: 'Save a copy' }).isDisabled(), true);
  await clean(r, 'form answers ' + width);
  await r.press('All of these are right');
  assert.equal(await p.locator('.pw-row[data-is=ok]').count(), 2);
  await r.press('Save with 2 answers', { exact: true }).catch(() => {});
  assert.deepEqual(r.saved, [], 'a dialog that was cancelled saves nothing');
  assert.equal(await p.locator('.dk-stage[data-guide=review]').count(), 1);
  await p.locator('.pw-row[data-is=guess]').getByRole('button', { name: 'That’s right' }).click();
  await p.getByLabel('Emergency contact').fill('Linden Vale, 202-555-0133');
  await p.getByRole('button', { name: 'Save with 4 answers' }).waitFor();
  await clean(r, 'form ready ' + width);
  if (width > 760) {
    await p.getByRole('switch', { name: 'Compare with the original' }).click();
    assert.equal(await p.locator('.pw-sheet').count(), 2);
    await clean(r, 'form beside the original ' + width);
  }
  r.state.target = path.join(r.dir, 'Workshop-filled.pdf');
  await r.press('Save with 4 answers');
  await p.getByText('Saved as Workshop-filled.pdf.').waitFor();
  assert.deepEqual(r.saved, [{ f0: 'Aster Vale', f1: 'aster@example.org', f2: 'Albany', f3: 'Linden Vale, 202-555-0133' }]);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  // What he did not know yet is offered once, and stands in the next form by itself.
  await p.getByText('Keep this new answer for next time?').waitFor();
  await clean(r, 'form saved ' + width);
  await r.press('Keep them');
  await p.getByText('1 answer kept.').waitFor();
  await r.press('Another form');
  await r.drop(file);
  await p.getByText(/I am sure of 3 answers/).waitFor();
  assert.equal(await p.getByLabel('Emergency contact').inputValue(), 'Linden Vale, 202-555-0133');
  assert.equal(r.state.sent.length, 0);
  r.fine();
});

test('a web form, a box he asks about, and everything about me deleted again', { skip, timeout: 60000 }, async (t) => {
  const r = await rig(t, {}), { p } = r;
  await aboutMe(r, { 'Full name': 'Aster Vale', Email: 'aster@example.org' });
  await r.press('Save');
  await p.getByText(/Kept\. I put this/).waitFor();
  await r.press('Read it from my browser');
  await p.getByText('What I found on workshops.example.org.').waitFor();
  await clean(r, 'form in the browser');
  // Only the words of the boxes go out, and only after a look at them.
  await r.press('Ask about unclear boxes');
  const box = p.locator('dialog[open]');
  await box.getByText('Contact details', { exact: false }).first().waitFor();
  assert.doesNotMatch(await box.innerText(), /Aster|example\.org/);
  assert.equal(r.state.sent.length, 0);
  await box.getByRole('button', { name: 'Send these words' }).click();
  await p.getByText(/more answer.* to look at, in yellow/).waitFor();
  assert.equal(r.state.sent.length, 1);
  assert.doesNotMatch(JSON.stringify(r.state.sent), /Aster|workshops/);
  await r.press('All of these are right');
  await r.press('Fill in 2 answers');
  assert.match(await box.innerText(), /I never send the form/);
  assert.equal(r.filled.length, 0);
  await clean(r, 'form before filling in');
  await box.getByRole('button', { name: 'Fill them in' }).click();
  await p.getByText('2 answers filled in.').waitFor();
  assert.deepEqual(r.filled, [{ f0: 'Aster Vale', f1: 'aster@example.org' }]);
  await r.press('Another form');
  await p.locator('.k-row, .row').filter({ hasText: 'About me' }).getByRole('button').click();
  await r.press('Delete all of it');
  await p.locator('dialog[open]').getByRole('button', { name: 'Delete all of it' }).click();
  await p.getByText('Everything about you is deleted.').waitFor();
  assert.equal(fs.existsSync(path.join(r.dir, 'paperwork.json')), false);
  // When the page goes away, nothing typed stays in it.
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await p.waitForFunction(() => !document.querySelector('.pw-row'));
  r.fine();
});

test('the example is filled in without a key, and says itself that it is only one', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t, { page: 'paperwork', key: false }), { p } = r;
  await r.press(/A club registration/);
  await p.getByText('I am sure of 6 answers. One more is only a guess, in yellow.').waitFor();
  await r.press('All of these are right');
  await r.press('Save with 6 answers');
  await p.getByText(/only an example/).waitFor();
  r.fine();
});
