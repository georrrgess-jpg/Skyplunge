'use strict';
// "Work through comments" in Bob's window, with the real reader and writer behind it: the small ones in one go and back,
// a question that waits for its answer, a copy with tracked changes, and a PDF as a list beside its text.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');
const { document, pdf } = require('./comments-make');
const { read } = require('../src/main/comments/docx');

const answer = (body) => {
  const { groups, answer: said } = JSON.parse(body.input[0].content[0].text), one = (g) => ({ after: g.long || !g.passage.length ? null : g.passage.map((s) => s.replace(/\.$/, ', as we all know.')), reply: 'Changed, thank you.' });
  return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(/myAnswer|"not"|"answer"/.test(body.input[0].content[0].text) || said ? one(groups[0]) : { groups: groups.map((g, i) => ({ id: g.id, kind: i % 4 === 1 ? 'question' : 'large', ask: 'Until when does this hold?', clash: '', ...one(g) })), opposed: [] }) }] }], usage: { input_tokens: 900, output_tokens: 200 } };
};
for (const [width, theme] of [[1180, 'dark'], [1180, 'light'], [480, 'light'], [480, 'dark']]) test(`the example from the first comment to the copy, ${theme} at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const r = await open(t, { page: 'comments', width, theme, once: answer }), { p } = r, still = () => p.evaluate(() => { document.getElementById('toast').hidden = true; });
  await p.getByText('Drop the document here').waitFor();
  await clean(r, `comments ${theme} ${width}`);
  await p.getByText('Two people read a guide for guests').click();
  await p.getByRole('heading', { name: 'A question to you' }).waitFor();
  await clean(r, `comments question ${theme} ${width}`);
  // He waits: without an answer nothing is taken for a yes.
  await r.press('Answer it');
  await p.getByText('There is no change, no answer').waitFor();
  await p.getByLabel('Your answer', { exact: true }).fill('Until eleven on Sundays.');
  await r.press('Answer it');
  await p.getByText('Up to which age do children wear a life vest?').waitFor();
  await p.locator('.cm-item', { hasText: 'Delete this sentence' }).click();
  await p.getByText('Jonas Weber wants to keep this, and Mira Holt does not.').waitFor();
  await clean(r, `comments opinion ${theme} ${width}`);
  await r.press('Skip');
  await r.press(/Do all the small ones/);
  await clean(r, `comments small ones ${theme} ${width}`);
  await r.press('Yes, do them all');
  await p.getByRole('button', { name: 'Undo' }).click();
  await p.getByRole('button', { name: 'Do all the small ones (2)' }).waitFor();
  await r.press(/Do all the small ones/);
  await r.press('Yes, do them all');
  await still();
  await p.locator('.cm-item', { hasText: 'This is stiff' }).click();
  await r.press('My own words');
  await p.locator('.cm-own').fill('More towels? Ask at the reception.');
  await clean(r, `comments own words ${theme} ${width}`);
  await r.press('Yes, my words');
  r.state.target = path.join(r.dir, 'Guide answered.docx');
  await r.press('Save the copy with 4 answers');
  await clean(r, `comments save ${theme} ${width}`);
  await r.press('Choose where');
  await p.getByText('Saved as Guide answered.docx').waitFor();
  await still();
  assert.match(await p.locator('#page').innerText(), /2 are still open/);
  await clean(r, `comments saved ${theme} ${width}`);
  const doc = read(fs.readFileSync(r.state.target));
  assert.match(doc.rows.map((x) => x.text).join('\n'), /you’re here[^]*More towels\? Ask at the reception\.[^]*about three hours/);
  assert.deepEqual([doc.threads.filter((x) => x.done).length, r.state.sent.length], [3, 0]);
});
test('a document of one’s own: sorted after a look at what is sent, and another version', { skip, timeout: 90000 }, async (t) => {
  const r = await open(t, { page: 'comments', theme: 'light', once: answer }), { p } = r;
  await p.getByText('Drop the document here').waitFor();
  await r.drop(r.file('Notes.docx', document(5).bytes));
  await p.locator('.cm-card h2').waitFor();
  await clean(r, 'comments not sorted');
  await r.press('Sort them all');
  await p.locator('dialog[open]').waitFor();
  assert.equal(r.state.sent.length, 0);
  assert.doesNotMatch(await p.locator('dialog[open]').innerText(), /Mira|Weber/);
  await clean(r, 'comments sort');
  await r.press('Send and sort');
  await p.getByText('Sorted. That cost less than 1 cent.').waitFor();
  assert.equal(r.state.sent.length, 1);
  await clean(r, 'comments sorted');
  await p.locator('.dk-cap:has-text("Clear, but larger") + div .cm-item').first().click();
  await r.press('Other version');
  await p.getByText('Here is a version.').waitFor();
  await clean(r, 'comments version');
});
test('a PDF is a list beside its text, and nothing is written', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'comments', theme: 'dark', once: answer }), { p } = r;
  await p.getByText('Drop the document here').waitFor();
  await r.drop(r.file('Rules.pdf', pdf([['Opening hours', '', 'The library opens at nine every day. On Sundays it', 'stays closed.']], [{ line: 2, on: 'opens at nine', who: 'Mira', text: 'should be "opens at ten"' }, { line: 3, on: 'stays closed', who: 'Tom', text: 'Really?' }])));
  await p.getByText('In a PDF I only read.').waitFor();
  assert.equal(await p.getByRole('button', { name: /Save the copy|^Yes/ }).count(), 0);
  assert.match(await p.locator('.cm-page mark').innerText(), /On Sundays it stays closed/);
  await clean(r, 'comments pdf');
});
test('no comments, and a file that is none', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'comments', theme: 'light', width: 480, once: answer }), { p } = r;
  await p.getByText('Drop the document here').waitFor();
  await r.drop(r.file('Broken.docx', 'only words'));
  await p.getByText(/I can’t read this Word document/).waitFor();
  await clean(r, 'comments broken');
  await r.drop(r.file('Plain.pdf', pdf([['No remarks here.']], [])));
  await p.getByText('There are no comments in this document.').waitFor();
  await clean(r, 'comments none');
});
