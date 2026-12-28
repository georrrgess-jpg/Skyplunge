'use strict';
// What only shows when the parts of 7.0 are together: a yes that would have been taken for another question, lines that would
// have been done twice, an offer that he would have turned down for them, and sentences that two parts want at the same time.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');

const asks = (b, title, text, question, log) => b.talk.jobs.aside(text, { title, kind: 'pc', work: async (job, signal) => {
  const yes = await b.crew.asking.ask(question, signal, job);
  log.push(`${title}: ${yes}`);
  return yes ? 'It is done.\n\nDone.' : 'I left it.\n\nLeft.';
} });
/** Two jobs with a question each on one card, and what became of them after an answer. */
async function card(t, said) {
  const b = await bob(t), log = [];
  asks(b, 'Hotel in Rome', 'find a hotel in Rome but do not book it before I say so', 'Book the room at Nova for 90 dollars?', log);
  asks(b, 'Mail to Dana', 'write a mail to Dana and send it', 'Send the mail to Dana?', log);
  await until(() => b.agent.approval);
  b.say(said);
  await new Promise((r) => setTimeout(r, 400));
  return { log: log.sort(), open: !!b.agent.approval, said: b.captions.at(-1) || '' };
}

test('on a card with two questions “do not book it” is a no, also when the job had those very words in it', async (t) => {
  for (const said of ['do not book it', 'don’t book it', 'don’t do the hotel']) assert.deepEqual((await card(t, said)).log, ['Hotel in Rome: false'], said);
});

test('“send it” is a yes to the one that sends, and not to the one that books', async (t) => {
  for (const said of ['send it', 'yes, send it', 'yes, send the mail', 'yes, the mail', 'yes please, send it']) {
    const r = await card(t, said);
    assert.deepEqual([r.log, r.open], [['Mail to Dana: true'], true], said);
  }
  assert.deepEqual((await card(t, 'yes, but only the mail')).log, ['Hotel in Rome: false', 'Mail to Dana: true']);
  assert.deepEqual((await card(t, 'yes, but not the hotel')).log, ['Hotel in Rome: false'], 'and what was not spoken of stays open');
});

test('“just write the mail” is no yes to sending it: then he asks which one is meant, and nothing is done', async (t) => {
  for (const said of ['just write the mail', 'ok find a hotel in Rome', 'yes, delete it', 'yes, that one']) {
    const r = await card(t, said);
    assert.deepEqual([r.log, r.open], [[], true], said);
    assert.match(r.said, /first .* second/i, said);
  }
});

test('a plain yes, “do it” and “yes to both” are still for both', async (t) => {
  for (const said of ['yes', 'yes, please', 'do it', 'go ahead', 'yes to both', 'yes, all of them']) assert.deepEqual((await card(t, said)).log, ['Hotel in Rome: true', 'Mail to Dana: true'], said);
  for (const said of ['no', 'no, neither', 'stop', 'never mind']) assert.deepEqual((await card(t, said)).log, ['Hotel in Rome: false', 'Mail to Dana: false'], said);
});
