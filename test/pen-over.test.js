'use strict';
// A text that stands in a document is rewritten live where it stands: what is alike is not touched, a stop leaves whole
// sentences, one undo brings all of their own text back, and where he cannot be sure he leaves it alone.
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, inOther } = require('./pen-bench');
const { until } = require('./pen-rig');
const { steps } = require('../src/main/pen/over');

const WAS = 'The old house stands by the river. Nobody has lived there for 40 years. Most people never see it.', BEFORE = 'Before it.\n\n', AFTER = '\n\nAfter it.';
/** Their text stands in the middle of a document and is selected. @param o { doc, s: more about what was selected, stop: after so many letters } */
const over = (was, is, o, look) => play({ doc: { text: BEFORE + was + AFTER, ...o.doc } }, async (r) => {
  const { doc } = r, ac = new AbortController(), { type } = doc.input, keys = [];
  doc.picked = [BEFORE.length, BEFORE.length + was.length];
  doc.at = doc.picked[1];
  doc.input.type = async (c, ...a) => {
    await type(c, ...a);
    keys.push(c);
    if (keys.length === o.stop) ac.abort();
    await o.on?.(r, keys.length);
  };
  const made = await r.part.over({ win: { id: 7, title: 'Letter', exe: 'winword' }, app: 'word', told: true, seen: was, text: was, since: Date.now(), ...o.s }, { was, is, rich: o.rich }, { signal: ac.signal }), text = doc.text;
  doc.input.type = type;
  return look({ r, doc, made, text, keys: keys.join(''), file: path.join(r.folder, 'typing.json') });
});

test('only what differs is typed, and one undo brings all of it back', async () => {
  await over(WAS, inOther(WAS), {}, async ({ doc, made, text, keys }) => {
    assert.equal(text, BEFORE + inOther(WAS) + AFTER);
    assert.deepEqual([made.whole, made.did, made.of, made.stopped], [true, 2, 2, false]);
    assert.doesNotMatch(keys, /40 years/, 'the sentence that stays is not typed again');
    assert.equal(made.now, inOther(WAS));
    assert.equal(await made.undo(), true);
    assert.equal(doc.text, BEFORE + WAS + AFTER);
  });
});

test('a stop: whole sentences, said in numbers, and their own text again in one step', async () => {
  const many = `${WAS} The quiet is long.`;
  await over(many, inOther(many), { stop: 45 }, async ({ doc, made, text }) => {
    assert.equal(text, BEFORE + inOther('The old house stands by the river.') + many.slice(34) + AFTER);
    assert.equal(made.answer, 'Stopped. 1 of 3 sentences is new. Say “undo” for your own text.');
    await made.undo();
    assert.equal(doc.text, BEFORE + many + AFTER);
  });
  await over(many, inOther(many), { stop: 4 }, async ({ made, text }) => {
    assert.equal(text, BEFORE + many + AFTER);
    assert.equal(made.answer, 'Stopped. It’s your own text again.');
  });
});

test('where the program lets nobody read or select, all of it is typed anew, and a stop keeps the rest', async () => {
  const blind = { doc: { blind: true, app: 'gdocs' }, s: { app: 'gdocs', told: false } };
  await over(WAS, inOther(WAS), blind, async ({ text, made }) => {
    assert.equal(text, BEFORE + inOther(WAS) + AFTER);
    assert.equal(made.whole, true);
  });
  await over(WAS, inOther(WAS), { ...blind, stop: 50 }, async ({ text, made }) => {
    assert.equal(text, BEFORE + inOther('The old house stands by the river.') + WAS.slice(34) + AFTER);
    assert.equal(made.stopped, true);
  });
});

test('changed by them meanwhile: he stops, and what they wrote stays', async () => {
  const on = (r, n) => n === 20 && (r.doc.text = r.doc.text.replace('Most people never see it.', 'Few people know of it.'));
  await over(WAS, inOther(WAS), { on }, async ({ text, made }) => {
    assert.match(text, /Few people know of it\./);
    assert.match(text, /by the river\. Nobody has/);
    assert.match(made.answer, /changed, so I stopped/);
  });
});

test('a sentence that stands there twice is found all the same', async () => {
  const was = 'It is old. The door is big. It is old. The window is small.', is = 'It is former. The door is large. It is ancient. The window is little.';
  await over(was, is, {}, async ({ text, doc, made }) => {
    assert.equal(text, BEFORE + is + AFTER);
    await made.undo();
    assert.equal(doc.text, BEFORE + was + AFTER);
  });
});

test('nothing is touched in another window, a password field, a table or what cannot be changed', async () => {
  const no = async (o, prep) => over(WAS, inOther(WAS), o, async ({ made, text }) => {
    assert.equal(made, null, JSON.stringify(o));
    assert.equal(text, BEFORE + WAS + AFTER);
  });
  await no({ doc: { secret: true } });
  await no({ s: { win: { id: 8, title: 'Numbers', exe: 'excel' } } });
  await no({ s: { cell: true } });
  await no({ s: { terminal: true } });
  await no({ s: { editable: false } });
});

test('their own text is kept on the disk only while it is at stake', async () => {
  let kept = '';
  const on = async (r, n) => {
    if (n !== 30) return;
    await until(() => fs.existsSync(path.join(r.folder, 'typing.json')), 600e3); // the disk takes real time
    kept = JSON.parse(fs.readFileSync(path.join(r.folder, 'typing.json'), 'utf8')).rest;
  };
  await over(WAS, inOther(WAS), { on }, async ({ r, file }) => {
    await until(() => !fs.existsSync(file), 600e3);
    r.quit();
    assert.equal(kept, WAS);
    assert.ok(!fs.existsSync(file));
  });
});

test('two sentences that become one, one that becomes two, and paragraphs', () => {
  const join = (list, k) => list.map((s) => s[k]).join('');
  for (const [was, is] of [
    ['One is here. Two is there. Three stays.', 'One is here and two is there. Three stays.'], ['One is long and wide. Three stays.', 'One is long. It is wide. Three stays.'],
    ['One is here.\n\nTwo is there.', 'One is here. Two is there.'], ['A stays. B goes. C stays.', 'A stays. C stays.'], ['A stays.', 'A stays. B comes.'],
  ]) {
    const list = steps(was, is);
    assert.equal(join(list, 'was'), was);
    assert.equal(join(list, 'is').trim(), is.trim(), was);
    assert.ok(list.filter((s) => !s.same).every((s) => s.was.trim() && s.is.trim()), 'something can be selected, and something is typed');
  }
});
