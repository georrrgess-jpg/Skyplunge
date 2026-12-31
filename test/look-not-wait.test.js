'use strict';
// Where he used to wait a fixed time he now looks: whether the program has the keyboard back, and whether the page can be read yet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');

test('after his own box is closed he goes on as soon as the program has the keyboard, and never types into his own window', async (t) => {
  const b = rig(t);
  await b.talk.start({ voice: false });
  const signal = new AbortController().signal, took = async () => { b.composer.on = true; const from = performance.now(); await b.agent.yieldToUser(signal); return performance.now() - from; };
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }];
  b.input.userIdleFor = () => 1e6;
  const quick = [];
  for (let i = 0; i < 5; i++) quick.push(await took());
  assert.ok(Math.min(...quick) < 70, quick.join());
  b.input.raw = { ownWindow: (id) => id === 2 };
  assert.ok(await took() >= 85, 'his own window is still in front');
  b.input.raw = null;
  b.input.windows = [];
  assert.ok(await took() >= 85, 'nothing is in front yet');
});

test('a page that gives its words a moment later is read a moment later', async (t) => {
  const b = rig(t);
  await b.talk.start();
  b.input.windows = [{ id: 2, title: 'News - Google Chrome', exe: 'chrome', front: true }];
  let asked = 0;
  b.uia.text = async () => (++asked < 2 ? '' : 'Rain until noon.');
  b.script.push({ text: 'read\n' }, { text: 'done It rains until noon.\n' });
  const from = Date.now();
  b.talk.submit('What does the page say about rain, and is it dry in the afternoon on the page?');
  for (let i = 0; i < 200 && !b.captions.some((c) => /rains/.test(c)); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(asked >= 2 && Date.now() - from < 1800, `${asked} ${Date.now() - from}`);
});
