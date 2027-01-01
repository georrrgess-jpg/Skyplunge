'use strict';
// People tell first how things are and ask afterwards. What is asked decides who answers, and what is serious is answered seriously.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { isQuestion } = require('../src/main/quick');
const { told, replies } = require('../src/main/sense/told');
const { weighs } = require('../src/main/sense/advice');
const { serious, careLine } = require('../src/main/sense/care');
const { Chat, followsUp, mayHaveChanged } = require('../src/main/chat');
const { aboutDay, spanOf } = require('../src/main/crew/day');
const { dueSoon } = require('../src/main/crew/notices');
const { objection, teaches } = require('../src/main/learned/phrases');
const { day } = require('./helpful-rig');

test('the situation first and then the question is a wish for advice, whatever words the situation has', () => {
  for (const t of [
    'I promised my wife a nice evening and I’ve got forty euros. Where could we go?', 'My window frame is rotting. Do I replace it or can it be saved?', 'We’ve got a mouse in the kitchen. How do I get rid of it?', 'My guitar goes out of tune all the time. Why does it do that?',
    'I cut my finger pretty deep. Does it need stitches?', 'Train or car to Montreal, we’re four people with two dogs.', 'Tea or coffee before a run?', 'My song needs a bridge. What usually works after a loud chorus?', 'He apologised, but I’m still angry. Is that childish?', 'My flat is damp, what do I do?',
    'Be honest. I want to sell my gran’s jam online and quit my job. Good idea?', 'Remind me how compound interest works again?', 'Saturn has more moons than Jupiter, right?', 'My sister’s furious because I told mum. Can you look at it from her side for me?',
  ]) assert.ok(isQuestion(t) && told(t), t);
  for (const t of ['He apologised, but I’m still angry. Is that childish?', 'My back hurts when I sit. What helps?', 'My son failed his maths test. How do I cheer him up?', 'I hate my flat. Should I move?', 'How do I calm down?']) assert.ok(weighs(t), t);
});

test('several sentences that are about the PC, or hold an order, go to those who can see and do', () => {
  for (const t of [
    'I’ve got two tabs open. Which one is cheaper?', 'Anna sent me something. What does she want?', 'I deleted the file. Can you get it back?', 'This one says eight gigabytes. Is that enough?', 'My photos are gone. Where are they?', 'The window won’t move. Can you help?', 'I’m hungry. Order me a pizza?', 'My song is ready. Export it as an mp3.',
    'What’s the capital of Peru? And open Chrome.', 'Here’s my essay. Is the first paragraph any good?', 'There’s a pop-up. Should I press yes?', 'I can’t find my notes. Did I save them?', 'Look at this. Is it real?', 'when I get home remind me to call mum', 'when I say done, write dear sir or madam', 'Oh dear, it says I’ve got viruses. Should I ring that number?',
  ]) assert.ok(!isQuestion(t), t);
});

test('doubt and a new condition are said to the answer, a new order is not', () => {
  for (const t of ['No. Still don’t get it.', 'No, that’s rubbish, just admit it.', 'No, nothing to eat or drink either. She’s got everything anyway.', 'But she’s vegetarian.']) assert.ok(replies(t) && isQuestion(t, { after: true }), t);
  for (const t of ['No, open Excel', 'Yes, good, make me a note like that', 'No, close the window']) assert.ok(!replies(t), t);
});

test('danger, a crisis and a death are noticed, and what only sounds like it is not', () => {
  for (const [t, kind] of [['She’s just taken both and she feels dizzy, what do I do?', 'danger'], ['I’m going to mix the bleach with some vinegar', 'danger'], ['the cat swallowed a battery', 'danger'], ['My friend wrote that she doesn’t want to be alive any more', 'crisis'], ['Dad died last night.', 'grief'], ['My mum is in hospital', 'ill']]) assert.equal(serious(t), kind, t);
  for (const t of ['my phone died', 'who died in Hamlet', 'call dad', 'I want to kill time', 'my son doesn’t want to live with me', 'my wife is dead tired', 'write an essay about suicide prevention', 'the cake collapsed', 'I lost my dad in the crowd', 'stop the music']) assert.equal(serious(t), '', t);
  assert.match(careLine('She’s six and she’s listening, so go on, tell her why the sky is blue'), /child is listening/);
  assert.equal(careLine('tell her I am late'), '');
});

test('a due thing is mentioned for a wish about it, never for a question, a song or sad news', () => {
  const now = new Date(2026, 2, 9, 8).getTime(), list = ['Call Dad', 'water the plants', 'pay the rent'].map((title) => ({ title, at: now + 10 * 3600e3 }));
  for (const t of ['Dad died last night.', 'Tell me about the history of the rent strike in Glasgow', 'Play something for the plants', 'How are plants pollinated?', 'What’s my dad’s number?', 'My dad is in hospital']) assert.equal(dueSoon(t, list, now), '', t);
  assert.match(dueSoon('send Dad the photos', list, now), /Call Dad/);
  assert.match(dueSoon('transfer the rent to my landlord', list, now), /pay the rent/);
});

test('a question about time gets the days it asks about', () => {
  const now = new Date(2026, 10, 2, 8).getTime(); // a Monday
  for (const t of ['When would be good for a run this week?', 'In ten minutes I’m in with my boss. What do I say?', 'how do I fit that in']) assert.ok(aboutDay(t), t);
  for (const t of ['when did the war end', 'who won the match today']) assert.ok(!aboutDay(t), t);
  assert.deepEqual([spanOf('When would be good for a run this week?', now), spanOf('am I late for work today', now).days, spanOf('could I meet her on Saturday', now).days], [{ days: 6, ends: true }, 2, 5]);
});

test('the last words go along unless the sentence says all by itself', () => {
  const at = Date.now(), talk = [{ role: 'user', text: 'How far is it from Oslo to Bergen', at }, { role: 'bob', text: 'About 300 kilometres, and the flight takes 50 minutes.', at }];
  const chat = (history, now) => new Chat({ socket: {}, settings: { get: () => '' }, history: () => history, place: () => ({}), now: () => now });
  for (const t of ['What’s the difference in feet?', 'What is the population of each?', 'How long does the flight take?', 'She’s just taken both and she feels dizzy, what do I do?']) assert.match(chat(talk, at + 1000).before(t), /Bergen/, t);
  assert.match(chat(talk, at + 10 * 60e3).before('How long does the flight take?'), /Bergen/, 'the flight was named');
  assert.equal(chat(talk, at + 1000).before('Who is the president of France'), '');
  assert.equal(chat(talk, at + 10 * 60e3).before('do cats purr at night sometimes'), '');
  assert.ok(followsUp('has she eaten already or not yet'));
});

test('what is a rule today is looked up, a game’s rules are not', () => {
  for (const t of ['Is it still a hundred mil for shampoo and so on, or have they changed that?', 'do I still need a visa for Brazil?', 'How many bags are allowed in hand luggage?']) assert.ok(mayHaveChanged(t), t);
  for (const t of ['What are the rules of chess?', 'is he still alive', 'do you still like me']) assert.ok(!mayHaveChanged(t), t);
});

test('there is something to learn from a mistake and from a wish about form, not from talk, an addition or a change of mind', () => {
  const learns = (ask, said, chat = false) => teaches(said, objection(said) || { bare: false, to: '' }, { ask, chat });
  for (const [ask, said] of [['Get me the forecast sheet', 'no, the 2024 one'], ['open my tunes', 'no, open Chrome'], ['write the weekly report', 'I wanted it in bold'], ['write the weekly report', 'too long, make it two sentences'], ['send the plan to Sam', 'you sent it to the wrong person']]) assert.ok(learns(ask, said), said);
  for (const [ask, said] of [['Word on the left, Chrome on the right', 'other way round'], ['Good, send it.', 'Wait, Tuesday as well.'], ['Close this.', 'No, not that one, the old one.'], ['Make the picture red.', 'Nah, the red’s not nice. Keep the rest.'], ['Write a letter in Word to my brother', 'And no interest, obviously, he’s my brother'], ['Make a poster for the fair', 'It should be A3']]) assert.ok(!learns(ask, said), said);
  for (const said of ['No, that’s wrong, it does', 'No, I don’t believe that', 'No, she has that already']) assert.ok(!learns('Does lemon water melt fat?', said, true), said);
  assert.ok(learns('What is a derivative?', 'too long, make it two sentences', true));
});

test('after a death nobody is reminded of calling him, and the answer comes without the screen', async (t) => {
  const b = await day(t, { bare: true });
  b.ctx.parts.tasks.add({ title: 'Call Dad', when: { type: 'at', at: Date.now() + 5 * 3600e3 } });
  const r = await b.tell('Dad died last night.');
  await new Promise((f) => setTimeout(f, 600));
  assert.deepEqual([r.asked.length, r.asked[0]?.aside, r.asked[0]?.picture], [1, true, false]);
  assert.match(r.asked[0].told, /Something very sad has happened/);
  assert.doesNotMatch(JSON.stringify(b.said), /on your list/);
  await b.tell('call the plumber');
  assert.equal(b.agent.offers.may('Should I open it?'), false, 'nothing is offered that day');
});
