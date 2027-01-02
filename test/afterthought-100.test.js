'use strict';
// What comes to their mind while something is made, or right after (src/main/crew/afterthought.js): it goes to the one who makes
// it, on this PC, and what is a wish of its own does not.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { afterthought } = require('../src/main/crew/afterthought');

const FLYER = { kind: 'craft:poster', text: 'Make a flyer for the flea market on Saturday', title: 'Flyer for the flea market' }, PAGE = { kind: 'craft:program', text: 'Build a web page for the choir', title: 'Choir page' };
const act = (said, items = [FLYER]) => { const r = afterthought(said, items); return r ? `${r.act}${r.items.length < items.length ? ` ${r.items[0].title}` : ''}` : ''; };

test('a change of the thing that is made goes to it, in the words they use', () => {
  for (const said of ['Oh, and use our template, it’s on the desktop', 'And leave the prices out, we don’t know them yet', 'It should be A3', 'Also mention the parking', 'They must not be too bright', 'And without the clip art please', 'The title should be red', 'Put the sponsor at the bottom',
    'Make the letters bigger', 'Don’t forget the address', 'No emojis', 'And keep it on one page']) assert.equal(act(said), 'sure', said);
  assert.equal(afterthought('Oh, and use our template, it’s on the desktop', [FLYER]).text, 'use our template, it\'s on the desktop');
});

test('of several the one that they name, and a question with its name in front is a change', () => {
  assert.equal(act('The flea market flyer, can the tables be six euros instead?', [FLYER, PAGE]), 'sure Flyer for the flea market');
  assert.equal(act('The choir page you made for me, I want the dates on top', [FLYER, PAGE]), 'sure Choir page');
  assert.equal(act('It should be A3', [FLYER, PAGE]), 'sure', 'of both, so that he asks which');
});

test('a few words without a deed are asked about, and nobody guesses', () => {
  for (const said of ['Doors at eight', 'The title in red please', 'Tables six euros each']) assert.equal(act(said), 'perhaps', said);
});

test('a wish of its own, a word to him and a place elsewhere stay what they are', () => {
  for (const said of ['Call mum at six', 'And what about Tom?', 'Thanks, looks good', 'Open the calculator', 'And add milk to my shopping list', 'Write a letter to the bank', 'I am tired', 'Should I take an umbrella?', 'Find a hotel in Rome', 'Put the meeting in my calendar', 'Send it to Anna', 'Turn the volume down', 'You are great', 'And remind me at six',
    'Is it good?', 'Hello']) assert.equal(act(said), '', said);
  assert.equal(afterthought('It should be A3', []), null);
  for (const s of ['put the flyer into Canva', 'put both into Tinkercad']) assert.equal(act(s), '', `${s}: it goes there as it is`);
});

test('in the session: into the one who makes it, without a look at the screen, and after it is done as a new version', async (t) => {
  const { world } = require('./made-world'), w = await world(t, {});
  try {
    await w.tell('Make a flyer for the flea market on Saturday in Graz');
    await w.over();
    const made = w.made.length, before = w.asked.filter((a) => !a.aside).length;
    await w.tell('And leave the prices out');
    await w.over();
    assert.ok(w.made.length > made, 'a new version');
    assert.equal(w.asked.filter((a) => !a.aside).length, before, 'nobody at the screen was asked');
    assert.ok(w.asked.some((a) => a.aside && /leave the prices out/i.test(JSON.stringify(a.body.input))));
  } finally { await w.end(); }
});

test('“the same colours as for the flowers” ties the one to the other, and only when both are theirs', () => {
  const { alike } = require('../src/main/crew/remarks');
  const live = [['flowers', 'Make a web page for a flower shop', 'Web page for a flower shop'], ['yoga', 'Make a web page for a yoga studio', 'Web page for a yoga studio'], ['poster', 'Make a poster for the concert', 'Concert poster']].map(([n, text, title]) => ({ n, kind: 'craft:program', text, title }));
  const tied = (said, about = { live }, done) => { const r = alike(said, about, done); return r ? `${r.into.n} from ${r.from.n}` : ''; };
  const is = { 'Use the same colours for the yoga one as for the flowers': 'yoga from flowers', 'Make the yoga page look like the flower page': 'yoga from flowers', 'The yoga page should have the same font as the flower page': 'yoga from flowers', 'Give the yoga page the same style as the flower shop': 'yoga from flowers',
    'Use the colours of the flower page for the concert poster': 'poster from flowers', 'Match the poster to the yoga page': 'poster from yoga', 'Make the yoga page in the style of the concert poster': 'yoga from poster', 'The poster should go with the flower shop': 'poster from flowers', 'Make the yoga page like a garden': '', 'Use the same colours as last time for the poster': '' };
  for (const [said, want] of Object.entries(is)) assert.equal(tied(said), want, said);
  assert.equal(tied('Use the same colours for the yoga one as for the flowers', { live: live.slice(1) }, live.slice(0, 1)), 'yoga from flowers', 'the other is done already');
});

test('the one that is to look like another gets the files of that one', async (t) => {
  const { world } = require('./made-world'), w = await world(t, {});
  try {
    await w.tell('Make a flyer for the flower shop in Graz');
    await w.over();
    await w.tell('Make a poster for the yoga studio in Linz');
    await w.over();
    await w.tell('Make the yoga poster look like the flower shop flyer');
    const job = w.jobs.asides.at(-1) || w.jobs.results.at(-1);
    assert.match(job.text, /look like the flower shop flyer/);
    assert.equal(job.after.length, 1);
    await w.over();
    const seen = w.asked.filter((a) => a.aside).map((a) => JSON.stringify(a.body.input)).find((x) => /look like the flower shop flyer/.test(x));
    assert.match(seen, /poster\.png: picture[^"]*from “flyer for the flower shop/, 'the other one lies beside it, and is named');
  } finally { await w.end(); }
});

test('two rounds of one thing are one name: nobody is asked which of them, and “drop it” ends both', async (t) => {
  const { bob, until } = require('./crew-rig'), b = await bob(t), { jobs } = b.talk, { create } = b.agent.socket;
  const forever = (signal) => new Promise((_, no) => signal?.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' })), { once: true }));
  b.agent.socket.create = (body, how) => (how.aside ? forever(how.signal) : create(body, how)); // they are at it for as long as this takes
  await b.talk.submit('Write an essay about foxes and write a report about harbour towns');
  await until(() => jobs.asides.length > 1);
  await b.talk.submit('The essay should have the same structure as the report');
  const rounds = () => jobs.asides.filter((j) => /essay/i.test(`${j.title} ${j.text}`) && !j.ended);
  assert.equal(rounds().length, 2);
  assert.equal(rounds()[1].after.length, 2, 'it waits for both');
  const steered = [], { steer } = jobs;
  jobs.steer = (id, text) => (steered.push(id), steer.call(jobs, id, text));
  await b.talk.submit('Make the essay shorter');
  assert.equal(steered.length, 1, 'without a question which of the two');
  assert.ok(steered.every((id) => rounds().some((j) => j.id === id)));
  const [first, second] = rounds();
  assert.equal(jobs.leadsTo(second, first), true);
  assert.equal(jobs.leadsTo(first, second), false);
  await b.talk.submit('Drop the essay');
  await until(() => !rounds().length);
});

test('“and make it funnier” is about the essay they spoke of a moment ago, and what is for the PC stays there', async (t) => {
  const { everyone } = require('./all-parts'), b = await everyone(t), { jobs } = b.talk;
  const job = (id, kind, title, text, more) => ({ id, kind, title, text, state: 'background', at: Date.now() - 30e3, spent: { usd: 0.01 }, after: [], steps: [], detail: 'Thinking', ...more });
  const say = async (s) => { jobs.asides.splice(0, 9, job('j1', 'craft', 'Low-poly fox', 'Build a low-poly fox in Blender', { tool: 'blender' }), job('j2', 'think', 'Essay about foxes', 'Write an essay about foxes')); return b.route(s); };
  await say('make the essay shorter');
  for (const s of ['make it funnier', 'and make it a bit friendlier', 'it should be in British English', 'no jokes in it', 'put the same header on the essay as on the fox']) { const r = await say(s); assert.match(String(r.said), /“Essay about foxes”/, s); }
  for (const s of ['what time is it', 'turn it up', 'write a poem about rain', 'open it', 'send it to Dana']) assert.ok(!(await say(s)).all.includes('crew'), s);
  jobs.asides.length = 0;
});

test('praise makes nothing: “I like the jingle” had another jingle made, for money', async (t) => {
  const { praises } = require('../src/main/crew/made');
  for (const s of ['I like the jingle', 'I love the logo', 'the jingle is great', 'nice jingle', 'Great poster!', 'what a lovely poster', 'I really like your flyer a lot', 'The film turned out amazing', 'Oh wow, I love how the poster looks']) assert.equal(praises(s), true, s);
  for (const s of ['I like the poster but make it red', 'make a nice poster', 'I’d like the jingle shorter', 'The logo is too big', 'great poster for the fair, now a flyer', 'I love the logo with more blue', 'I would like a jingle']) assert.equal(praises(s), false, s);
  const { world } = require('./made-world'), w = await world(t, {});
  try {
    await w.tell('make a jingle');
    await w.over();
    const made = w.made.length;
    for (const s of ['I like the jingle', 'nice jingle']) { await w.tell(s); await w.over(); }
    assert.equal(w.made.length, made);
  } finally { await w.end(); }
});
