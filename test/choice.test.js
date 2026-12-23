'use strict';
// Their browser, their memory and the next step, in whole conversations.
const test = require('node:test');
const assert = require('node:assert/strict');
const { whole, sleep } = require('./whole');

const WORD = { id: 2, title: 'Letter - Word', exe: 'winword', front: true };

async function ready(t) {
  const b = await whole(t), { Browsers, keyFor } = require('../src/main/browsers');
  const browsers = Object.assign(new Browsers(), { preferred: 'edge', asked: Date.now(), started: [], find(name) { const key = name ? keyFor(name) : this.wanted() || this.preferred; return ['edge', 'chrome'].includes(key) ? { key, exe: key === 'edge' ? 'msedge' : key } : null; } });
  browsers.launch = async function (name, url) { const f = this.find(name); if (f) this.started.push(`${f.key} ${url || ''}`.trim()); return f; };
  b.agent.browsers = browsers;
  b.agent.raise = async () => {};
  b.talk.on('prefer', (p) => Object.assign(b.agent.settings.values || (b.saved ||= {}), p));
  const { get } = b.agent.settings;
  b.saved ||= {};
  b.agent.settings.get = (k) => (k in b.saved ? b.saved[k] : get.call(b.agent.settings, k));
  b.talk.on('prefer', (p) => Object.assign(b.saved, p));
  b.ctx.parts.browsers = require('../src/main/parts/browsers')(b.ctx);
  await b.talk.start();
  b.input.windows = [WORD];
  return { ...b, browsers };
}

test('"always use Chrome" is kept, and every page after it opens there', async (t) => {
  const b = await ready(t);
  await b.talk.submit('open youtube');
  assert.match(b.browsers.started.at(-1), /^edge /);
  await b.talk.submit('No, I said use Chrome!');
  assert.equal(b.saved.browser, 'chrome');
  assert.match(b.browsers.started.at(-1), /^chrome .*youtube/, 'the page that went wrong comes along');
  assert.match(b.captions.at(-1), /Chrome/);
  await b.talk.submit('open wikipedia');
  assert.match(b.browsers.started.at(-1), /^chrome /);
});

test('the model is told once, and its own choice of a browser does not count', async (t) => {
  const b = await ready(t);
  b.saved.browser = 'chrome';
  b.script.push({ text: 'open example.com in edge\ndone ok\n' });
  b.talk.submit('find me the page with the opening hours of the museum');
  await sleep(30);
  await b.idle();
  assert.match(JSON.stringify(b.requests[0].input), /Their browser is Chrome/);
  assert.deepEqual(b.browsers.started, ['chrome https://example.com']);
});

test('a yes to the next step does it, a no is the end of it', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key f5\noffer Add the trip to your calendar\ndone Booked.\n' }, { text: 'key f6\ndone Added.\n' });
  b.talk.submit('refresh the panel with the trip in it');
  await sleep(30);
  await b.idle();
  assert.equal(b.captions.at(-1), 'Booked. Should I add the trip to your calendar?');
  b.talk.submit('yes please');
  await sleep(30);
  await b.idle();
  assert.match(JSON.stringify(b.requests[1].input), /Yes, add the trip to your calendar/);
  b.script.push({ text: 'key f5\noffer Print it\ndone Ready.\n' });
  b.talk.submit('refresh the panel with the trip in it');
  await sleep(30);
  await b.idle();
  const n = b.requests.length;
  await b.talk.submit('no thanks');
  assert.equal(b.requests.length, n);
  assert.equal(b.captions.at(-1), 'Okay.');
});

test('a request of several parts goes along in its parts, and dawdling is told', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key f5\n' }, { text: 'key f6\n' }, { text: 'key f7\n' }, { text: 'done ok\n' });
  b.talk.submit('Refresh the panel, copy the totals into the letter and email them to Dana');
  for (let i = 0; i < 100 && b.requests.length < 4; i++) await sleep(50);
  assert.match(JSON.stringify(b.requests[0].input), /Parts of this request: 1\. Refresh the panel  2\. copy the totals into the letter  3\. email them to Dana/);
  b.agent.halt();
});
