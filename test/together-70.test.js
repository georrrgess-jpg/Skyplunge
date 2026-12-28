'use strict';
// Several things of his on the screen at once: the reference board, something in 3D, a building plan. "It", "next",
// "close this" and "undo that" are about the one they had to do with last, and never about the document behind them.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { until } = require('./crew-rig');
const { collections, HOUSES, FLICKR } = require('./refs-world');

/** Bob with all his parts and with made-up collections. @returns { …, say(text): who took it, up(): what stands there } */
async function together(t, options) {
  const awake = setInterval(() => {}, 50), b = await everyone(t, options), { refs, holo } = b.parts, net = collections({ files: () => HOUSES, open: () => FLICKR });
  t.after(() => (clearInterval(awake), refs.close(), holo.close())); // what is up looks for the pointer all the time
  refs.inside.finder.shelves.fetch = refs.inside.pictures.fetch = net;
  return {
    ...b, net,
    say: async (text) => (await b.route(text, { wait: 20 })).who,
    up: () => [refs.current() && `pictures${refs.current().open ? ', one of them large' : ''}`, holo.current() && (holo.current().plan ? 'plan' : 'hologram')].filter(Boolean),
  };
}

test('with the reference board up “close this” closes that, and not the document behind it', async (t) => {
  const b = await together(t);
  await b.say('show me references for a craftsman house');
  assert.deepEqual(b.up(), ['pictures']);
  assert.equal(await b.say('close this'), 'refs');
  assert.deepEqual(b.up(), []);
  // With one of them large, it is that one first.
  await b.say('show me references for a craftsman house');
  await b.say('the second one');
  assert.deepEqual(b.up(), ['pictures, one of them large']);
  await b.say('close it');
  assert.deepEqual(b.up(), ['pictures']);
  await b.say('close it');
  assert.deepEqual(b.up(), []);
});

test('“undo that” after a picture was taken off the board brings it back, and undoes nothing in their document', async (t) => {
  const b = await together(t), names = () => b.parts.refs.current().items.map((x) => x.title);
  await b.say('show me references for a craftsman house');
  const was = names();
  await b.say('remove the second one');
  assert.ok(!names().includes(was[1]));
  assert.equal(await b.say('undo that'), 'refs');
  assert.deepEqual(names(), was);
  assert.ok(!b.log.some((x) => /ctrl z/i.test(x)));
});

test('with pictures and a hologram up “close it” is about the one they had to do with last', async (t) => {
  const b = await together(t);
  await b.say('show me a hologram of the solar system');
  await b.say('show me references for a craftsman house');
  await b.say('the second one');
  await b.say('close it');
  assert.deepEqual(b.up(), ['pictures', 'hologram']);
  await b.say('show me a hologram of the solar system');
  await b.say('close it');
  assert.deepEqual(b.up(), ['pictures']);
});

test('“next” and “back” go through the plan that they are building by, not through the pictures beside it', async (t) => {
  const b = await together(t), step = () => b.parts.holo.current().plan.i;
  await b.say('show me references for a craftsman house');
  await b.say('how do i build a bookshelf');
  await b.say('the second one');
  await b.say('next step');
  assert.equal(await b.say('next'), 'buildplan');
  assert.equal(step(), 1);
  await b.say('back');
  assert.equal(step(), 0);
});

test('minutes later “save it” and “delete it” are about their own document again', async (t) => {
  const b = await together(t), { refs } = b.parts, now = Date.now;
  await b.say('show me references for a craftsman house');
  await b.say('the second one');
  await b.say('back');
  t.after(() => (Date.now = now));
  Date.now = () => now() + 5 * 60e3;
  const { match } = b.talk.skills.find((s) => s.part === 'refs' && s.order === 7.3), kept = refs.current().items.length;
  for (const said of ['save it', 'delete it', 'delete these', 'close this', 'undo that']) assert.equal(match(said, {}), null, said);
  assert.ok(match('the second one', {}), 'which picture is plain');
  assert.equal(refs.current().items.length, kept);
});

test('a yes is for the job that has just asked, and does not begin the building plan that hangs there', async (t) => {
  const b = await together(t, { busy: true }), { asking } = b.parts.crew;
  await b.say('how do i build a bookshelf');
  assert.deepEqual(b.up(), ['plan']);
  let answered = null;
  void asking.ask('Move 14 files to the Recycle Bin?', null, { id: 'a1', title: 'Tidy my desktop', text: 'tidy my desktop' }).then((yes) => (answered = yes));
  await until(() => asking.open.some((q) => q.told));
  assert.equal(await b.say('no'), 'crew');
  await until(() => answered !== null);
  assert.equal(answered, false);
  void asking.ask('Move 3 files to the Recycle Bin?', null, { id: 'a2', title: 'Tidy my desktop', text: 'tidy my desktop' }).then((yes) => (answered = `second: ${yes}`));
  await until(() => asking.open.some((q) => q.told && !q.answered));
  await b.say('yes');
  await until(() => answered !== false);
  assert.equal(answered, 'second: true');
  assert.equal(await b.say('yes'), 'buildplan', 'and with no question open it begins the plan');
});

test('in the middle of a quiz a yes to the question of a job is no answer to the card', async (t) => {
  const b = await together(t, { busy: true }), { asking } = b.parts.crew, { study } = b.parts, answers = [];
  study.decks.add({ name: 'Biology', cards: [{ q: 'What makes most of the energy of a cell?', a: 'the mitochondria' }, { q: 'Where are the genes?', a: 'in the nucleus' }] });
  await b.say('quiz me on biology');
  assert.ok(study.quiz.going);
  for (const [i, said] of ['yes', 'no'].entries()) {
    void asking.ask(`Move ${i + 3} files to the Recycle Bin?`, null, { id: `a${i}`, title: 'Tidy my desktop', text: 'tidy my desktop' }).then((yes) => answers.push(yes));
    await until(() => asking.open.some((q) => q.told && !q.answered));
    assert.equal(await b.say(said), 'crew');
    await until(() => answers.length > i);
  }
  assert.deepEqual(answers, [true, false]);
  assert.equal(study.quiz.now.done, 0);
  assert.ok(!study.quiz.now.flipped);
});

test('“photos of it” after he has drawn a dog are photos of a dog, and not of what was asked for', async (t) => {
  const b = await together(t);
  await b.say('draw a dog');
  await until(() => b.parts.canvas.current());
  await sleep(400);
  assert.equal(await b.say('show me photos of it'), 'visual');
  assert.equal(b.parts.refs.current().subject, 'a dog');
});

test('when nothing comes of “draw it like the second one”, the board is there again', async (t) => {
  const b = await together(t);
  await b.say('show me references for a craftsman house');
  assert.equal(await b.say('draw it like the second one'), 'art'); // there is nothing here that could read a picture
  await sleep(300);
  assert.match(b.captions.map((c) => c.text || c).join('\n'), /could not be read/);
  assert.deepEqual(b.up(), ['pictures']);
});

test('what turns out to be nothing for the hologram goes on to whoever it is for', async (t) => {
  const b = await together(t);
  await b.say('show me a hologram of a volcano');
  b.parts.holo.once.data = async () => ({ other: true });
  const { who, tried } = await b.route('add milk and eggs', { wait: 60 });
  assert.equal(who, 'agent', JSON.stringify(tried));
  assert.ok(!b.captions.some((c) => /did not work out/.test(c.text || c)));
});
