'use strict';
// Google Docs and others do not say that nothing is selected, so he tries to copy, and nothing comes. How long he waits for it goes by
// how long that program has needed until now. See patience() in src/main/text/selected.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { Selected } = require('../src/main/text/selected');

const DOCS = { id: 7, title: 'Essay - Google Docs - Google Chrome', exe: 'chrome', front: true }, OTHER = { id: 8, title: 'Draft - Scrivener', exe: 'scrivener', front: true };

async function room(t) {
  const b = rig(t), press = b.input.combo;
  await b.talk.start({ voice: false });
  b.input.windows = [DOCS];
  b.uia.selection = async () => ({ known: true, text: '', type: 50030 });
  const its = { text: 'some words here', after: 30 }, selected = new Selected({ input: b.input, uia: b.uia, clip: b.agent.clip, clipboard: b.board, agent: b.agent });
  b.input.combo = async (keys) => {
    await press?.call(b.input, keys);
    if (keys.join() === 'ctrl,c' && its.text) setTimeout(() => b.board.writeText(its.text), its.after);
  };
  const take = async () => { const from = Date.now(), s = await selected.take({ write: true }); return [s?.text || '', Date.now() - from]; };
  return { ...b, its, selected, take };
}

test('a program that copies quickly is not waited for long once that is known', async (t) => {
  const b = await room(t), docs = b.selected.look();
  assert.equal(b.selected.patience(docs), 600);
  for (let i = 0; i < 3; i++) assert.equal((await b.take())[0], 'some words here');
  const known = b.selected.patience(docs);
  assert.ok(known >= 240 && known < 400, String(known));
  b.its.text = '';
  const [text, ms] = await b.take();
  assert.equal(text, '');
  assert.ok(ms >= 235 && ms < 560, String(ms));
  assert.ok(b.agent.thrift.goesOn['copy gdocs'] > 0, 'and it is still known tomorrow');
  assert.ok(new Selected({ input: b.input, uia: b.uia, clip: b.agent.clip, clipboard: b.board, agent: b.agent }).patience(docs) < 400);
});

test('a slow one gets its time, and one that nobody knows as much as ever', async (t) => {
  const b = await room(t), docs = b.selected.look();
  for (const ms of [40, 300, 60, 50]) b.selected.learns('gdocs', ms);
  assert.equal(b.selected.patience(docs), 600);
  for (let i = 0; i < 6; i++) b.selected.learns('gdocs', 110);
  assert.equal(b.selected.patience(docs), 275);
  b.input.windows = [OTHER];
  assert.equal(b.selected.patience(b.selected.look()), 600);
  await sleep(1);
});
