'use strict';
// What is said in the middle of his work: half a sentence that belongs to the only job there is, and a word to somebody in the
// room, which must not end one.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { midway } = require('./midway-rig');
const { onlyOne } = require('../src/main/crew/only-one');
const { strangeReason } = require('../src/main/crew/to-whom');
const { asksThem } = require('../src/main/crew/asks-them');
const sideJobs = require('../src/main/packs/side-jobs');

const HOTELS = ['web', 'Find cheap hotels in Lisbon for the first week of May', 'Cheap hotels in Lisbon'], CARD = ['craft:picture', 'Make a birthday card for Leo', 'Birthday card for Leo'], OWLS = ['think', 'Write an essay about owls', 'Essay about owls'];
const of = ([, text, title]) => ({ text, title });

test('"cancel it" with a reason that is about none of his jobs is not taken for an order at once', () => {
  const strange = (t) => !!strangeReason(t, [of(OWLS)]);
  for (const t of ['nah, cancel it, I’m not going on Saturday anyway', 'forget it, he never answers anyway', 'I’m staying home on Friday, so cancel it', 'forget that, the bus is gone', 'never mind, we’re eating at home', 'cancel it because she is allergic', 'forget it, Anna won’t come', 'drop it, he said no already', 'cancel it, we already ate']) assert.ok(strange(t), t);
  for (const t of ['cancel it, I don’t need it any more', 'drop it, we already have one', 'cancel it, I found one already', 'cancel it, I found one myself', 'cancel it, it’s too late now', 'drop it, owls are boring', 'scrap it, the teacher wants a poem', 'cancel it, this takes forever', 'cancel it', 'cancel the essay, he is ill', 'forget it, I want slides about bees', 'cancel it. Make a poem', 'stop it, mum is calling']) assert.ok(!strange(t), t);
});

test('a word to somebody in the room drops no job: he asks, and a yes drops it', async (t) => {
  const b = await midway(t, [OWLS]), said = 'nah, cancel it, I’m not going on Saturday anyway';
  const r = await b.say(said);
  assert.deepEqual(r.did, []);
  assert.match(r.said, /^Was that for me\? Then I drop “Essay about owls”/);
  assert.deepEqual((await b.say('no')).left, ['Essay about owls']);
  await b.say(said);
  assert.deepEqual((await b.say('yes')).did, ['drop Essay about owls']);
});

test('who says his name, types it, gives a reason that fits or was just talking with him is not asked', async (t) => {
  for (const [said, how] of [['Bob, cancel it, I’m not going on Saturday anyway'], ['cancel it, I don’t need it any more'], ['cancel it, I’m not going on Saturday anyway', { spoken: false }], ['cancel it, I’m not going on Saturday anyway', { spoken: true, named: true }]]) {
    const b = await midway(t, [OWLS]);
    if (how) await b.talk.submit(said, how); else await b.say(said);
    assert.deepEqual(b.did, ['drop Essay about owls'], said);
  }
  const b = await midway(t, [OWLS]);
  await b.say('what is nine times nine');
  assert.deepEqual((await b.say('cancel it, I’m not going on Saturday anyway')).did, ['drop Essay about owls']);
});

test('half a sentence that says how it is to be belongs to the only job', () => {
  const act = (t, job = HOTELS) => onlyOne(t, of(job))?.act || '';
  for (const t of ['Actually, no, Porto. And make it the second week.', 'wait, in June, not May', 'oh, and nothing over 100 euros', 'and something with a pool', 'sorry, I meant Porto', 'oh and for five people']) assert.equal(act(t), 'sure', t);
  for (const t of ['Oh, and no balloons', 'no, not Leo, Theo', 'oh and make it funny']) assert.equal(act(t, CARD), 'sure', t);
  assert.equal(act('Oh, and we’re five people, not four.', ['', 'Make a packing list for a trip for 4 people']), 'sure');
  for (const t of ['No, Madrid.', 'Oh and near the beach', 'no, tomorrow', 'no, not Anna, Lisa']) assert.equal(act(t), 'perhaps', `${t}: one small question`);
  for (const t of ['no, thanks', 'no, Tom, leave it', 'oh, and add milk to my list', 'and what about Tom?', 'No, no, no', 'oh, and mum is coming at six', 'and no more coffee for me', 'actually, never mind', 'oh, and turn down the volume', 'no way', 'and for the kids, set a timer', 'no, he said Friday', 'and then we went to Spain', 'with a pool']) assert.equal(act(t, CARD), '', `${t}: nothing for the job`);
});

test('it goes into the job without a look at the screen, and not when something else was spoken of since', async (t) => {
  let b = await midway(t, [CARD]);
  assert.deepEqual((await b.say('Oh, and no balloons')).did, ['change Birthday card for Leo: No balloons']);
  b = await midway(t, [HOTELS]);
  assert.deepEqual((await b.say('Actually, no, Porto. And make it the second week.')).did, ['change Cheap hotels in Lisbon: No, Porto. And make it the second week']);
  // Long after the last word between them, half a sentence may be for somebody in the room: then only what takes up the job goes into it at once.
  b = await midway(t, [HOTELS]);
  for (const j of b.talk.jobs.asides) j.since = j.at;
  assert.ok(!(await b.say('no, not in the kitchen')).did.some((d) => /^(?:change|model)/.test(d)), 'the small question decides, and not the screen');
  assert.match((await b.say('actually, in June, not May')).did.join(), /^change Cheap hotels in Lisbon: [^,]*in June, not May$/i);
  b = await midway(t, [HOTELS]);
  await b.say('what is nine times nine');
  assert.ok(!(await b.say('oh, and with a pool')).did.some((d) => /^change/.test(d)), 'it was about something else');
});

test('whoever has the mouse may pass on two sentences of theirs, and never one turned round', async () => {
  const told = [], run = (wish, text) => { const job = { id: 1, title: 'Cheap hotels in Lisbon' }; return sideJobs.ops.tell.run({ wish, goal: null, jobs: { asides: [job], queue: [], steer: (id, s) => told.push(s) } }, { title: 'hotels in Lisbon', text }, { batch: { notes: [] } }); };
  await run('Actually, no, Porto. And make it the second week.', 'no, Porto. And make it the second week');
  assert.deepEqual(told, ['no, Porto. And make it the second week']);
  await assert.rejects(run('Not in Porto. And make it the second week.', 'in Porto. And make it the second week'), /copy that piece/);
  await assert.rejects(run('Porto, please. And make it cheap.', 'Porto. And book it'), /copy that piece/);
});

const TWO = [['craft:picture', 'Make a poster for the fair', 'Poster for the fair'], ['web', 'Find a used bike under 200 euros', 'Used bike under 200 euros']];
test('"only do the bike for now" lets the others wait, and changes nothing about the bike', async (t) => {
  for (const s of ['Only do the bike for now.', 'Pause the poster and only do the bike for now.', 'focus on the bike for now']) {
    const b = await midway(t, TWO), r = await b.say(s);
    assert.deepEqual([r.left, r.did], [['(paused) Poster for the fair', 'Used bike under 200 euros'], ['pause Poster for the fair']], s);
    assert.match(r.said, /“Used bike under 200 euros” goes on/);
  }
  const b = await midway(t, TWO);
  assert.deepEqual((await b.say('only do the bike in red for now')).left, ['Poster for the fair', 'Used bike under 200 euros'], 'more than its name: that is how it is to be');
});

test('a question about what is being made goes to the small chat, which knows how the jobs stand, and not to the screen', async (t) => {
  const ask = (s, named = false) => asksThem(s, { jobs: TWO.map(of), named });
  assert.deepEqual(['Which of those is going to be ready first?', 'what’s done first?', 'Which one takes longest?'].map((s) => ask(s)), ['first', 'first', 'longest']);
  for (const s of ['Is it going to have the date on it?', 'will it be in colour?', 'How many of them are you looking at?']) assert.equal(ask(s), 'chat', s);
  for (const s of ['Can you put it on the page?', 'What does it say on the screen?', 'Is that page going to load?', 'Who won it?', 'Is it raining?', 'Do I have it on my calendar?', 'What will he say?']) assert.equal(ask(s), '', s);
  assert.equal(asksThem('Is it going to have the date on it?', { jobs: [] }), '', 'nothing under way');
  let b = await midway(t, TWO);
  const chat = [], was = b.talk.answers.ask.bind(b.talk.answers);
  b.talk.answers.ask = (s, o) => (chat.push(s), was(s, o));
  let r = await b.say('Is it going to have the date on it?');
  assert.deepEqual([r.did, chat], [[], ['Is it going to have the date on it?']]);
  assert.match(b.talk.chat.lore('Is it going to have the date on it?'), /Asked for: “Make a poster for the fair”/);
  b = await midway(t, TWO);
  r = await b.say('Which of those is going to be ready first?');
  assert.deepEqual(r.did, []);
  assert.match(r.said, /Poster for the fair.*Used bike|Used bike.*Poster/);
});

test('one that did not work out is tried again where it was done, never at the mouse', async (t) => {
  for (const [said, same] of [['Try the grades again.', true], ['have another go at the grades', true], ['try again', true], ['try the router again', false]]) {
    const b = await midway(t, []), begun = [], aside = b.talk.jobs.aside.bind(b.talk.jobs);
    aside('Make a spreadsheet with the exam grades', { title: 'Spreadsheet with the exam grades', kind: 'pc', work: async () => { throw new Error('The folder is read-only.'); } });
    await new Promise((r) => setTimeout(r, 80));
    b.talk.jobs.aside = (text, o) => (begun.push([text, o.kind]), aside(text, { ...o, work: () => new Promise(() => {}) }));
    const { did } = await b.say(said);
    assert.deepEqual(begun, same ? [['Make a spreadsheet with the exam grades', 'pc']] : [], said);
    if (same) assert.ok(!did.some((d) => /^model/.test(d)), said);
  }
});
