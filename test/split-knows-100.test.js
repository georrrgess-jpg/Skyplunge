'use strict';
// What people say before they come to the point is often what all of it is about: "the car needs new tyres, size 205 55 16, find
// the best three and make a comparison table". Whoever gets a part of such a wish has to know it, or nobody takes the wish apart.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { bob } = require('./crew-rig');
const { opening, inFront } = require('../src/main/crew/opening');
const { wishes, starts } = require('../src/main/crew/wishes');
const { made } = require('../src/main/crew/made');
const planner = require('../src/main/crew/plan');
const { Craft, TOOLS } = require('../src/main/craft');

/** With all the tools there, in their own words. */
function tools(t) {
  const craft = new Craft({ tools: TOOLS }), was = planner.maker;
  for (const k of craft.tools.keys()) craft.there.set(k, true);
  planner.maker = { tools: () => craft.here(), wanted: (s) => craft.wanted(s)?.key || '', part: (s) => craft.part(s)?.key || '', name: (k) => craft.tools.get(k)?.name, makes: (k) => craft.tools.get(k)?.makes };
  t.after(() => (planner.maker = was));
}

/** The jobs that came of it, each with all that it is told. */
async function jobs(t, text) {
  const b = await bob(t), got = [];
  const { jobs: all } = b.agent;
  for (const how of ['aside', 'lineUp']) {
    const was = all[how];
    all[how] = function (said, options = {}) { got.push({ said, knows: `${said}\n${options.context || ''}` }); return was.call(this, said, options); };
  }
  const { web } = b.ctx.parts, start = web.start;
  web.start = (said, options = {}) => { got.push({ said, knows: `${said}\n${options.context || ''}` }); return start(said, options); };
  await b.talk.submit(text);
  return got;
}

test('the opening says whether it is what the wishes are about', () => {
  const tells = (t) => opening(t, starts).tells;
  for (const t of ['The car needs new tyres, find the best three and make a comparison table', 'Our tap drips, look up how to fix it and make a list', 'My flight was cancelled, find out what I am owed and write a complaint',
    "It's for my sister, she's vegan, find a cake recipe and write a card", 'Two things for the school fair: find a bouncy castle and write a flyer text']) assert.equal(tells(t), true, t);
  for (const t of ['Right, find a recipe and write a card', 'Two things: find a recipe and write a card', "I'm going to keep writing here, so don't get in my way. Find a recipe and write a card", 'Find a recipe and write a card',
    'The lights should be off, find a recipe and write a card']) assert.equal(tells(t), false, t);
});

test('two who each have their own idea of an order do not get the answer of the other', () => {
  const t = 'Well, polish the silver and find a recipe for soup';
  assert.equal(opening(t, () => false).said, '');
  assert.equal(opening(t, (p) => /^(?:polish|find)/i.test(p)).said, 'Well,');
});

test('what would be done without its subject stays one wish', (t) => {
  tools(t);
  for (const said of ['There is a contract in my downloads, read it, and write me a summary', 'We have forty photos from the trip, pick the best ten and make a collage', 'The invoices for March are in my documents, add them up and write a mail to my accountant',
    'I need a hotel in Porto for two nights, cheap, near the river, find me three and make a table', "There's an email from the school about the trip, read it and put the dates in my calendar"]) {
    assert.equal(wishes(said).parts.length, 0, said);
    assert.equal(made(said)?.parts?.length || 0, 0, said);
  }
  // "Read it" comes before what is made of it, also where nothing is said in front.
  assert.ok(!wishes('Read it and write me a summary').sure);
});

test('each job knows what the wish is about', async (t) => {
  for (const [text, word] of [['My essay is about the Cold War, two pages, find three good sources and write an outline', 'Cold War'], ['The car needs new tyres, size 205 55 16, find the best three and make a comparison table', 'tyres'],
    ['My flight was cancelled, find out what I am owed and write a complaint to the airline', 'flight']]) {
    const got = await jobs(t, text);
    assert.ok(got.length, text);
    for (const j of got) assert.ok(j.knows.includes(word), `${j.said}: ${word}`);
  }
});

test('a shorter reading does not lose what stands in front', async (t) => {
  const b = await bob(t);
  for (const text of ['Grandpa turns eighty in March, find a nice restaurant and write a short speech', 'The lease ends in May, find three flats near the station and write a letter to the landlord',
    'The wifi drops every evening, find out why that happens and write a mail to the provider']) assert.equal(b.talk.readAs(text).text, text);
  assert.equal(inFront('Hey Bob, find a recipe', 'find a recipe'), '');
  assert.equal(inFront('If you could be so kind, find a recipe', 'find a recipe'), '');
});
