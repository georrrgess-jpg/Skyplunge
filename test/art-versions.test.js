'use strict';
// Several versions of a picture: how they arrive, what is said to them, mixing two into one, comparing, the strip of all
// there have been, and what the board shows while a picture is on its way.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bench, PNG } = require('./art-bench');
const { sleep } = require('./rig');
const { aboutTakes, aboutPast, mixPrompt, colsFor, calledBy } = require('../src/main/art/versions');

test('what is said to versions that hang side by side', () => {
  const mix = (t) => { const a = aboutTakes(t, 3); return a?.kind === 'mix' ? [a.base, a.from, a.what] : null; };
  for (const [text, want] of [
    ['the light of the first with the colours of the second', [0, 1, 'colours']], ['Take the first one but with the light of the third', [0, 2, 'light']], ['number two with the sky of number one', [1, 0, 'sky']],
    ['mix one and three', [0, 2, '']], ['combine the first and the second', [0, 1, '']], ['mix them', [0, 1, '']], ['version 3 in the style of version 1', [2, 0, 'style']], ['the composition of the second and the mood of the first', [1, 0, 'light']],
  ]) assert.deepEqual(mix(text), want, text);
  assert.equal(aboutTakes('the light of the first with the colours of the second', 3).keep, 'light');
  for (const text of ['one and two', 'the first and the second', 'mix the flour and the eggs', 'mix one and four', 'the colours of the rainbow', 'number two', 'the second one']) assert.equal(mix(text), null, text);
  assert.deepEqual(aboutTakes('show me the second one bigger', 3), { kind: 'large', open: 1 });
  assert.deepEqual(aboutTakes('show me all of them again', 3), { kind: 'large', all: true });
  assert.deepEqual(aboutTakes('compare one and three', 3), { kind: 'versus', a: 0, b: 2 });
  assert.deepEqual(aboutTakes('none of these', 3), { kind: 'again', n: 3 });
  for (const text of ['show me the fourth one bigger', 'all right', 'what time is it', 'compare the prices']) assert.equal(aboutTakes(text, 3), null, text);
  assert.deepEqual(aboutPast('compare it with the one before'), { kind: 'versus', to: 'back' });
  assert.deepEqual([aboutPast('what did you change?')?.to, aboutPast('compare it with the original')?.to, aboutPast('compare the prices')], ['back', 0, null]);
});

test('they come one by one, each in its place, and none is held back for the others', async (t) => {
  const s = await bench(t, { delay: 30 });
  await s.ask('make a picture of a teapot in three versions');
  const counts = s.b.shows.filter((x) => x.extra?.takes).map((x) => x.extra.takes.list.filter(Boolean).length);
  assert.equal(counts[0], 0, 'three empty papers at once');
  assert.ok(counts.includes(1) && counts.includes(2), 'then as they are done');
  assert.equal(counts.at(-1), 3);
  assert.deepEqual([s.b.item.extra.takes.n, s.b.item.extra.takes.cols, s.b.item.waiting], [3, 2, null]);
  assert.equal(s.b.item.extra.past, undefined, 'nothing to go back to yet');
  assert.deepEqual([colsFor(2, [3, 2]), colsFor(3, [2, 3]), colsFor(3, [3, 2]), colsFor(4, [3, 2]), colsFor(4, [9, 16])], [2, 3, 2, 2, 4]);
});

test('one is taken by hand or by voice, another after all, and the strip leads back to all of them', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a teapot in three versions');
  s.b.press({ id: s.b.item.id, action: 'take:1' });
  assert.equal(s.studio.version.did, 'Number 2');
  await s.ask('no, the third one');
  assert.equal(s.studio.version.did, 'Number 3');
  await sleep(5);
  const { past } = s.b.item.extra;
  assert.equal(s.studio.pressed('versus:0:1'), true);
  assert.deepEqual(s.b.item.extra.versus.words, ['Number 1', 'Number 2']);
  assert.deepEqual([past.at, past.list.map((v) => v.label)], [1, ['3 versions', 'Number 3']]);
  assert.ok(past.list.every((v) => v.thumb));
  s.b.press({ id: s.b.item.id, action: 'past:0' });
  assert.equal(s.b.item.extra.takes.n, 3);
  assert.equal(s.fake.asked.length, 3, 'nothing of this is paid for');
  s.b.press({ id: s.b.item.id, action: 'past:9' });
  assert.equal(s.studio.now.at, 0);
});

test('two are mixed: the first stays, the other gives what was named, and what is his own needs no question', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a teapot in three versions');
  await s.ask('the light of the first with the colours of the second');
  const { images, prompt } = s.fake.asked[3];
  assert.equal(images.length, 2);
  assert.match(prompt, /Picture 1 stays.*above all its light/);
  assert.match(prompt, /From picture 2 take its palette/);
  assert.equal(s.questions.length, 0);
  assert.equal(s.studio.version.did, '1 with the colours of 2');
  s.b.press({ id: s.b.item.id, action: 'mix:2:0:style' });
  for (let i = 0; i < 200 && !s.studio.job; i++) await sleep(2);
  await s.settled();
  assert.match(s.fake.asked[4].prompt, /its technique/);
  assert.equal(s.studio.version.did, '3 with the style of 1');
  assert.match(mixPrompt({ what: 'the sky' }, { wish: 'a barn' }), /only this from it: the sky/);
});

test('changes are named in the strip, and two versions can be laid over each other', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a teapot');
  await s.ask('make the background darker');
  await s.ask('black and white');
  assert.deepEqual(s.studio.past().list.map((v) => v.label), ['The first one', 'Make the background darker', 'Black and white']);
  await s.ask('compare it with the one before');
  assert.deepEqual(s.b.item.extra.versus.words, ['Before', 'Now']);
  s.b.press({ id: s.b.item.id, action: 'backto' });
  assert.equal(s.b.item.extra.versus, undefined);
  assert.equal(s.b.item.extra.past.at, 2);
  await s.ask('make a picture of a boat');
  assert.match(s.studio.versus({ to: 'back' }).text, /only this one/);
  assert.equal(calledBy({ kind: 'format', format: 'square' }), 'Square');
});

test('while it is on its way he sketches his own idea; a change keeps the picture in sight', async (t) => {
  const s = await bench(t, { delay: 900 });
  void s.talk.submit('make a picture of a fox in the snow');
  for (let i = 0; i < 160 && !s.b.extras.some((x) => x.making?.sketch); i++) await sleep(5);
  const { sketch, wash, since, took } = s.b.extras.find((x) => x.making?.sketch).making;
  assert.ok(sketch.strokes.length && sketch.strokes.every((x) => /^M/.test(x.d)));
  assert.equal(wash, PNG);
  assert.ok(Date.now() - since < 5000);
  assert.equal(took, 0, 'he does not know yet how long it takes, and says nothing');
  await s.settled();
  s.fake.delay = 10;
  await s.ask('make the snow deeper');
  const { making } = s.b.shows.findLast((x) => x.waiting).extra;
  assert.equal(making.change, true);
  assert.ok(making.took >= 850, 'as long as the last one really took');
});

test('a picture he does not know gets their words on the paper, and stopping leaves nothing behind', async (t) => {
  const s = await bench(t, { delay: 400 });
  void s.talk.submit('make a picture of quantum foam on a tuesday');
  for (let i = 0; i < 100 && !s.b.shows.length; i++) await sleep(5);
  assert.match(s.b.shows[0].extra.making.words, /quantum foam/);
  await sleep(60);
  assert.equal(s.b.extras.length, 0);
  await s.talk.submit('stop');
  await s.settled();
  assert.equal(s.b.item?.image, undefined);
});
