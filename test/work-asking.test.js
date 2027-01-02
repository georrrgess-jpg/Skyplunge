'use strict';
// Answers to several open questions in the words that people use, with other wishes in the same breath.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');
const { each, matter } = require('../src/main/crew/asking');

const mail = { question: 'Shall I send the mail to the landlord?', job: { title: 'Mail to the landlord' } }, photos = { question: 'Shall I delete the 14 double photos?', job: { title: 'Double photos' } };
const table = { question: 'Book the table at Luigi’s for 7?', job: { title: 'Table for four' } }, all = [mail, photos, table];
const at = (text, list = all, past) => { const m = each(text, list, past); return m && list.map((q) => (m.has(q) ? m.get(q) : null)); };

test('naming one of them is a yes to it, and to keep a thing is a no to deleting it', () => {
  for (const [text, yes] of [
    ['The mail. Keep the photos.', [true, false, null]], ['the mail', [true, null, null]], ['just the photos', [false, true, false]], ['leave the photos alone and send the mail', [true, false, null]], ['the photos yes, the mail no', [false, true, null]],
    ['No, keep the photos', [null, false, null]], ['Send the mail but keep the double photos', [true, false, null]], ['don’t delete the photos', [null, false, null]], ['ok the mail, not the photos, and book the table', [true, false, true]],
  ]) assert.deepEqual(at(text), yes, text);
  for (const text of ['the weather', 'The mail?', 'The landlord called', 'keep it', 'keep the mail', 'send the mail to Anna instead', 'yes', 'no']) assert.equal(at(text), null, text);
  assert.deepEqual(at('no, the mail'), [null, null, null], 'that may be either, so it is asked');
  assert.deepEqual(at('The mail. Keep the photos.', [photos], [mail]), [false], 'the mail has had its yes already');
  assert.deepEqual(all.map(matter), ['the mail', 'the 14 double photos', 'the table']);
});

const asks = (b, { question, job }, log) => b.talk.jobs.aside(job.title, { title: job.title, kind: 'pc', work: async (j, signal) => {
  const yes = await b.crew.asking.ask(question, signal, j);
  log.push(`${job.title}: ${yes}`);
  return yes ? 'It is done.\n\nDone.' : 'I left it.\n\nLeft.';
} });
test('a yes with other wishes behind it approves nothing while two questions are open: he asks which, and does the rest', async (t) => {
  const b = await bob(t), log = [], said = [];
  b.talk.on('caption', (c) => said.push(c.text));
  const jobs = [asks(b, mail, log), asks(b, photos, log)];
  await until(() => b.agent.approval);
  b.say('Yes, and what time is it?');
  await until(() => said.some((s) => /The mail or the 14 double photos\? Or both\?/.test(s)) && said.some((s) => /\b(?:AM|PM)\b|\d:\d\d/.test(s)));
  assert.deepEqual(log, []);
  assert.ok(b.agent.approval, 'the question still stands');
  b.say('The mail. Keep the photos.');
  await Promise.all(jobs.map((j) => j.over));
  assert.deepEqual(log.sort(), ['Double photos: false', 'Mail to the landlord: true']);
});
test('which of them was asked is still known after something else was said in between, and other words are no answer', async (t) => {
  const b = await bob(t), log = [], a = b.crew.asking, q = (x, id) => ({ ...x, id, choice: Date.now(), told: 0 });
  const was = a.open;
  a.open = [q(mail, 91), q(photos, 92)];
  assert.deepEqual(a.heard('The mail. Keep the photos.').all.map(([x, yes]) => [x.id, yes]), [[91, true], [92, false]]);
  for (const s of ['yes', 'open the mail', 'what is in the mail?', 'make it darker']) assert.equal(a.heard(s), null, s);
  a.open.forEach((x) => (x.choice = Date.now() - 1e7));
  assert.equal(a.heard('The mail. Keep the photos.'), null, 'long after that it is no answer any more');
  a.open = was;
  assert.deepEqual(log, []);
});
