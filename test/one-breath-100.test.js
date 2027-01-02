'use strict';
// Several wishes in one breath, things that wait for one another, and what is said about jobs under way: from the comparison of
// Bob 10 with the one before him, sentence by sentence. Each of these went to the wrong one, was lost, or was done too early.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { midway } = require('./midway-rig');
const { someone } = require('./a-turn');
const { wishes } = require('../src/main/crew/wishes');
const { unfold, whenOver } = require('../src/main/crew/unfold');
const { moreToDo, reasoned } = require('../src/main/talk/reason');
const { partOf } = require('../src/main/craft/parts');
const { remarks } = require('../src/main/crew/remarks');
const { afterthought } = require('../src/main/crew/afterthought');

const REPORT = ['think', 'Write a report about honey bees', 'Report about honey bees'], POSTER = ['craft:picture', 'Make a poster for the school concert', 'Poster for the school concert'], FERRY = ['web', 'Find a cheap ferry from Dover to Calais', 'Cheap ferry from Dover to Calais'];
const SLIDES = ['craft:slides', 'Make a presentation about volcanoes', 'Presentation about volcanoes'];
const short = (r) => r.parts.map((p) => `${p.kind}${p.after.length ? `<${p.after}` : ''}`).join(' ');

test('another thing to find is nothing that a poster could be made', async (t) => {
  const b = await midway(t, [REPORT, POSTER, FERRY]);
  assert.deepEqual((await b.say('drop the ferry')).did, ['drop Cheap ferry from Dover to Calais']);
  for (const s of ['find a train instead', 'look for a bus instead']) assert.deepEqual((await b.say(s)).did.filter((d) => /^change/.test(d)), [], s);
});

test('what is said of two jobs in one sentence goes to each of them', async (t) => {
  const b = await midway(t, [REPORT, POSTER]);
  assert.deepEqual((await b.say('the concert is on the 14th of June by the way, and the report only needs one page')).did, ['change Poster for the school concert: The concert is on the 14th of June', 'change Report about honey bees: The report only needs one page']);
  assert.deepEqual((await b.say('the concert is on the 14th and the 15th of June')).did, ['change Poster for the school concert: The concert is on the 14th and the 15th of June']);
});

test('what is to be done when a job is over waits for it, with all that is said after it', async (t) => {
  const b = await midway(t, [SLIDES]), waits = () => b.talk.jobs.queue.filter((j) => j.after?.length).map((j) => j.text);
  const done = async (s) => { const r = await b.say(s), now = waits(); for (const j of [...b.talk.jobs.queue]) b.talk.jobs.drop(j.id); return { did: r.did.filter((d) => !/^drop/.test(d)), now }; };
  for (const [s, want] of [['when that’s done open it and start the slideshow', ['Open it and start the slideshow']], ['when that’s finished turn off the music', ['Turn off the music']], ['once it’s done, tell me and turn the music down', ['Turn the music down']]]) {
    const r = await done(s);
    assert.deepEqual([s, r.now, r.did], [s, want, []]);
  }
  const two = await midway(t, [SLIDES, REPORT]), r = await two.say('when the report is done print it and drop the presentation');
  assert.deepEqual(r.did, ['drop Presentation about volcanoes']);
  assert.ok(two.talk.jobs.queue.some((j) => j.text === 'Print it' && j.after?.length === 1));
});

test('made first and then sent, whatever stands between', () => {
  for (const s of ['make a poster for the fair and when it is ready email it to Karen', 'make a poster for the fair, and once it’s done print it', 'make a poster for the fair and, when that’s done, print it']) assert.match(unfold(s), /fair, then (?:email it to Karen|print it)$/, s);
  // What goes on by itself tells nobody that it is over: there "then" would be at once.
  for (const s of ['set a timer for ten minutes and when it’s done, turn off the music', 'play this song and when it’s finished, lock the computer', 'start the download and when it’s done, shut down the PC']) { assert.ok(!/, then /.test(unfold(s)), s); assert.ok(whenOver(s), s); }
  for (const s of ['make a poster and, when that’s done, print it', 'open Word and when that’s done set a timer for 5 minutes', 'when is the film over?']) assert.ok(!whenOver(s), s);
});

test('a note is written and a mail is sent by whoever can reach them, and a file goes to the one who needs it', () => {
  assert.equal(short(wishes('translate good night into Italian and write it on a note')), 'think hands<1');
  assert.equal(short(wishes('find the receipt for the washing machine and email it to the shop')), 'pc hands<1');
  assert.equal(short(wishes('write a toast for the wedding and use my notes from last year')), 'pc');
  assert.equal(short(wishes('write a poem about rain and write it on a card')), 'think think<1', 'a card is made');
  assert.ok(wishes('write a poem about rain, use my notes and make slides about frogs').parts.length !== 2, 'whose notes these are is not known');
  assert.equal(partOf('make slides out of it with five pages', () => true), 'slides');
});

test('one that waits for the end of a song, and a day that is said only once', async (t) => {
  const { b } = await someone(t), read = (s) => b.talk.reading(b.talk.heardAs(s).text);
  for (const s of ['set a timer for ten minutes and when it’s done, turn off the music', 'play this song and when it’s finished, lock the computer']) assert.ok(!read(s).parts, s);
  assert.deepEqual(read('what’s the weather tomorrow and do I need an umbrella').parts?.at(-1).match(/tomorrow/)?.[0], 'tomorrow');
  // Kept whole for whoever knows both: on its own the second half would be a note, or nobody's.
  for (const s of ['write a note that the plumber comes on Monday at ten, and put it in the calendar too', 'mute the sound and unmute it in half an hour']) assert.ok(!read(s).parts, s);
});

test('a second order with a strange verb is no reason, and a length is a detail', () => {
  assert.ok(moreToDo('it lasts an hour and blitz the crumbs for it'), 'an order');
  assert.ok(!moreToDo('my head aches and it hurts a lot'), 'a reason');
  assert.equal(reasoned('put a meeting in on Tuesday at two, it takes an hour and a half'), null);
  assert.equal(reasoned('add bread to my list, we have run out').order, 'add bread to my list');
});

test('“print it” behind a list or a note of his means that one, and not the window in front', async (t) => {
  const keys = (r) => r.log.filter((l) => /ctrl\+p/.test(l));
  const a = await someone(t);
  assert.deepEqual(keys(await a.turn('create a shopping list with apples, rice and soap and print it')), []);
  assert.equal(a.lists().length, 1);
  const b = await someone(t), r = await b.turn('print it');
  assert.ok(b.b.talk.understand('print it').complete && r.where === 'here', 'with nothing of his own, the one in front');
  await b.turn('create a shopping list with rice');
  assert.ok(!b.b.talk.understand('print it').complete);
  assert.ok(b.b.talk.understand('print the page').complete);
});

test('what hangs on the answer is not searched for as well', async (t) => {
  const { b: { talk } } = await someone(t);
  assert.ok(!talk.understand('Look up how long salmon keeps in the fridge, and if it is more than two days remind me on Thursday to eat it').complete);
  for (const s of ['google what to do if it rains in Rome', 'google how to tell if an egg is bad and why']) assert.ok(talk.understand(s).complete, s);
});

test('a second thought about a list that is not clear goes to the model, and fails nowhere on the way', async (t) => {
  const { turn, lists } = await someone(t), r = await turn('Add milk to the list, wait, we still have milk, add bread instead');
  assert.equal(r.where, 'model');
  assert.ok(!/failed/.test(r.said), r.said);
  assert.deepEqual(lists(), []);
  assert.deepEqual((await someone(t)).b.talk.reading('Add bread and butter to my shopping list, oh no leave out the butter').parts, undefined);
});

test('how many jobs there are is told beside another wish, and who a thing is for is asked about', () => {
  const live = [['web', 'Look up the best tents', 'Best tents'], ['think', 'Write a story about a lost robot', 'Story about a lost robot']].map(([kind, text, title], i) => ({ n: i + 1, kind, text, title, job: {} }));
  for (const busy of [false, true]) { const r = remarks('set a timer for 5 minutes, and how many jobs are running?', { live, busy }); assert.deepEqual([r.deeds.map((d) => d.act), r.rest], [['state'], ['set a timer for 5 minutes']]); }
  assert.equal(remarks('how many things are on the list', { live }), null);
  const slides = [{ kind: 'craft:slides', text: 'Make a presentation about volcanoes', title: 'Presentation about volcanoes' }];
  assert.equal(afterthought('it’s for ten year olds so keep it simple, and no more than eight slides', slides)?.act, 'perhaps');
  assert.equal(afterthought('it’s bin day, so put the bins out', slides)?.act, 'perhaps', 'never without asking');
  assert.equal(afterthought('we have guests so tell me a joke, and make it short', slides), null);
});
