'use strict';
// The one question about looking around a new program, as it really goes: said on the bar, answered in words, kept.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

/** Bob on a desktop with a program that he has never seen, which gets one press during a job. */
async function desk(t) {
  const b = await everyone(t, { bare: true }), { agent, talk, ctx } = b;
  await new Promise((r) => setTimeout(r, 50));
  return { ...b, agent, talk, ctx, offers: (o) => ctx.parts.forward.mention('', { wait: 4000, offer: { learn: false, ...o } }) };
}
const until = async (fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 50)); return fn(); };

test('a question that is asked once hears that it was said, and a no reaches it', async (t) => {
  const b = await desk(t), heard = [];
  b.offers({ question: 'Shall I have a look around Spectrafold?', request: 'Have a look around Spectrafold', said: () => heard.push('said'), no: () => heard.push('no') });
  assert.ok(await until(() => heard.length));
  assert.deepEqual(heard, ['said']);
  assert.match(String(b.captions.at(-1)?.text ?? b.captions.at(-1)), /look around Spectrafold/);
  await b.talk.submit('no');
  assert.deepEqual(heard, ['said', 'no']);
});

test('a yes becomes the request, and only because it was asked: the same words out of nowhere are not taken for one', async (t) => {
  const b = await desk(t), { programs } = b.talk.daily;
  assert.equal(programs.match('Have a look around Spectrafold', { direct: 'spoken' }), undefined);
  assert.ok(programs.match('Have a look around this program', { direct: 'spoken' }));
  assert.ok(programs.match('Get to know this app', { direct: 'typed' }));
  for (const text of ['have a look around the house', 'learn this poem', 'forget this program', 'which programs are open', 'show me the program for tonight']) assert.equal(programs.match(text, { direct: 'spoken' }), undefined, text);
});

test('“the programs you know” is found by every name people have for it', async (t) => {
  const { pageFor } = require('../src/main/self/pages');
  for (const text of ['open the page with the programs you know', 'show me your program guides', 'where are the programs you know', 'open your program guides page', 'show me the apps you have learned']) assert.equal(pageFor(text)?.page, 'programs', text);
  assert.ok(t);
});
