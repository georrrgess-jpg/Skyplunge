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
  let least = Infinity;
  for (let i = 0; i < 4 && least >= 250; i++) { // on a busy PC any pause can take longer, but none is shorter than it was meant to be: it was 300
    const b = rig(t), asked = [];
    await b.talk.start();
    b.input.windows = [{ id: 2, title: 'News - Google Chrome', exe: 'chrome', front: true }];
    b.uia.text = async () => (asked.push(performance.now()), asked.length < 2 ? '' : 'Rain until noon.');
    b.script.push({ text: 'read\n' }, { text: 'done It rains until noon.\n' });
    b.talk.submit('What does the page say about rain, and is it dry in the afternoon on the page?');
    for (let k = 0; k < 500 && !b.captions.some((c) => /rains/.test(c)); k++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(b.captions.some((c) => /rains/.test(c)) && asked.length >= 2);
    least = Math.min(least, asked[1] - asked[0]);
  }
  assert.ok(least < 250, String(least));
});
