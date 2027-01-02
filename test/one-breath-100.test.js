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

test('two days in front of two things are two reminders, and a day inside a thing is none', async (t) => {
  for (const [s, n] of [['Remind me every Monday to water the plants and on Fridays to put the bins out', 2], ['remind me on Monday to call Ben and on Friday to pay the rent', 2], ['remind me tomorrow to call Ben and on Friday at ten to pay the rent', 2], ['remind me on Monday to call Ben and ask him about Friday', 1], ['remind me on Mondays to water the plants and feed the cat', 1]]) {
    const { turn, b } = await someone(t);
    await turn(s);
    const all = (b.list?.items || b.list?.tasks || b.parts.tasks?.list?.items || []).filter((x) => x.title && x.title !== 'Milk'); // there from the start
    assert.equal(all.length, n, `${s}: ${all.map((x) => x.title)}`);
    assert.ok(!all.some((x) => n > 1 && /(?:mon|fri)day/i.test(x.title)), s);
  }
});

test('what stands on a list is nothing that he does, and buying least of all', () => {
  for (const s of ['Make a to-do list with call the bank, fix the bike and buy stamps', 'make a checklist: pack the tent, charge the lamp and order gas']) assert.equal(wishes(s).parts.length, 1, s);
  assert.deepEqual(wishes('make a to-do list with call the bank and buy stamps and print it').parts.map((p) => p.text), ['Make a to-do list with call the bank and buy stamps', 'Print it']);
  for (const s of ['make a guest list with Anna, Ben and Cleo, and write the invitation', 'make a list of the best tents and write a story about a robot', 'make a shopping list with milk and eggs and find a recipe']) assert.equal(wishes(s).parts.length, 2, s);
  assert.equal(wishes('make a packing list for Norway and find a cheap flight').parts.length, 2);
});

test('an hour that is in the answer waits for the answer', () => {
  const known = (p) => /calendar|timer/i.test(p), kinds = (s) => wishes(s, { known }).parts.map((p) => p.kind);
  assert.deepEqual(kinds('Look up when the museum opens on Sunday and put a visit in my calendar for an hour after that'), ['think', 'hands']);
  assert.deepEqual(kinds('Look up when the museum opens on Sunday and put a dentist visit in my calendar for Friday at three'), ['think', 'now']);
  const { sort } = require('../src/main/jobs');
  assert.equal(sort('set a timer for five minutes and remind me an hour after that'), null, 'it says when, and not that it has to wait');
  assert.equal(sort('open Spotify after that')?.kind, 'later');
});

test('two orders about jobs in one breath are both done, be one of the jobs over already or not', async (t) => {
  const b = await midway(t, [POSTER, FERRY]), lists = () => b.widgets.inside.store.items.filter((w) => w.kind === 'list').map((w) => w.data.items.map((i) => i.text));
  assert.deepEqual((await b.say('put the poster on hold and add sponge and soap to my shopping list')).did, ['pause Poster for the school concert']);
  assert.deepEqual(lists(), [['Sponge', 'Soap']]);
  const c = await midway(t, [REPORT, SLIDES, FERRY]);
  assert.deepEqual((await c.say('the report can be short, the presentation should be green, and forget the ferry')).did, ['change Report about honey bees: The report can be short', 'change Presentation about volcanoes: The presentation should be green', 'drop Cheap ferry from Dover to Calais']);
  assert.deepEqual((await (await midway(t, [REPORT, SLIDES, FERRY])).say('the presentation should be green, and skip the ferry that leaves at night')).did, ['change Presentation about volcanoes: The presentation should be green', 'change Cheap ferry from Dover to Calais: Skip the ferry that leaves at night'], 'one of them, and not the search');
});

test('all but one of them', async (t) => {
  for (const [s, did] of [['drop everything except the presentation', 'drop'], ['forget all but the presentation, please', 'drop'], ['stop everything but the presentation', 'pause']]) {
    const b = await midway(t, [REPORT, SLIDES, FERRY]);
    assert.deepEqual((await b.say(s)).did, [`${did} Report about honey bees`, `${did} Cheap ferry from Dover to Calais`], s);
  }
});

test('“when the speech is finished read it to me” is no question, and about no video', () => {
  const { onceOver } = require('../src/main/language'), { isQuestion } = require('../src/main/quick'), video = require('../src/main/video/phrases');
  for (const s of ['when the speech is finished read it to me slowly', 'once the lecture is over, turn off the lights']) { assert.ok(onceOver(s), s); assert.ok(!isQuestion(s), s); assert.equal(video.read(s), null, s); }
  for (const s of ['when is the speech over?', 'when the speech is over', 'when the film is over at ten?', 'what do I do when the cake is done?']) assert.ok(!onceOver(s), s);
});

test('why they ask which job is first is no part of the question', () => {
  const { asksThem } = require('../src/main/crew/asks-them'), jobs = [{ title: 'Kettles', text: 'Compare kettles' }, { title: 'Flyer', text: 'Make a flyer' }];
  assert.equal(asksThem('which one is done first? I have to leave in ten minutes', { jobs }), 'first');
  assert.notEqual(asksThem('which one is done first? I want you to print that one', { jobs }), 'first', 'that is a wish');
});

test('“forget it, my neighbour got it”, right after a reminder, takes the reminder back and no job', async (t) => {
  for (const [first, then] of [['remind me at four to pick up the parcel', 'actually forget it, my neighbour got it'], ['set a timer for ten minutes', 'oh, cancel that, I found the other one']]) {
    const b = await midway(t, [POSTER]), open = () => b.ctx.parts.tasks.inside.list.open().length, before = open();
    await b.say(first);
    assert.equal(open(), before + 1, first);
    assert.deepEqual([(await b.say(then)).did, open()], [[], before], then);
  }
  const b = await midway(t, [POSTER]);
  await b.say('remind me at four to pick up the parcel');
  assert.deepEqual((await b.say('make that half past four, and add that I need my passport for it')).did.filter((d) => /^change/.test(d)), [], 'the poster has nothing to do with it');
  // Said of the poster itself it still goes there.
  assert.deepEqual((await midway(t, [POSTER]).then((x) => x.say('forget it, I found one'))).did, ['drop Poster for the school concert']);
});
