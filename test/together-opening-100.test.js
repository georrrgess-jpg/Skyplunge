'use strict';
// What stands around the wishes and in front of them: an opening that is no order, conditions, "show me before you print", what
// a thing is made of, and the program that stands open. Nobody is asked anything here; the last one does the work itself.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Craft, TOOLS } = require('../src/main/craft');
const { made } = require('../src/main/crew/made');
const { wishes, starts } = require('../src/main/crew/wishes');
const { opening } = require('../src/main/crew/opening');
const { checked, pointsAt, madeBy } = require('../src/main/crew/at-hand');
const notes = require('../src/main/crew/own-notes');
const planner = require('../src/main/crew/plan');
const { world } = require('./made-world');

const known = (p) => /^(?:set an? (?:timer|alarm)|turn (?:up|down)|remind me|take a screenshot|play|dim|put on)\b/i.test(p);
function real(t, { front = '', mine = [] } = {}) {
  const craft = new Craft({ tools: TOOLS }), was = planner.maker, had = planner.notes;
  for (const k of craft.tools.keys()) craft.there.set(k, true);
  planner.maker = { tools: () => craft.here(), wanted: (s) => craft.wanted(s)?.key || '', part: (s) => craft.part(s)?.key || '', name: (k) => craft.tools.get(k)?.name, makes: (k) => craft.tools.get(k)?.makes, atHand: (s) => pointsAt(s) || madeBy(s, front) };
  planner.notes = (s) => notes.meant(s, mine).length > 0;
  t.after(() => Object.assign(planner, { maker: was, notes: had }));
}
const parts = (said) => (made(said, { known }) || wishes(said, { known })).parts;
const short = (said) => parts(said).map((p) => `${p.kind.replace('craft:', '') || '?'}${p.after.length ? `<${p.after.join()}` : ''}`).join(' ');

test('what is said before the first order is taken off, and hides none of the wishes', () => {
  const says = {
    'Right, before the weekend: find a hotel in Ghent, and write a poem about rain.': 2,
    'Ugh, I’m late, find out when the museum opens and write a note to my boss that I’m sick.': 2,
    'We’re off to Porto from the ninth to the thirteenth of April. Find three hotels near the river, and write a packing list.': 2,
    'Two things. Find me a flight to Oslo, and write a poem about rain.': 2,
    'One, find a hotel in Rome. Two, write a poem about rain.': 2,
    'My sister is coming on Friday. Find a good cake recipe and write a welcome note for her.': 2,
    'Good morning, busy day. Compare three e-bikes, write a story about a fox and find a dentist in Leeds.': 3,
  };
  for (const [said, n] of Object.entries(says)) assert.equal(wishes(said, { known }).parts.length, n, said);
  assert.match(parts('We’re off to Porto from the ninth to the thirteenth of April. Find three hotels near the river, and write a poem.')[0].text, /in Porto from the ninth/, 'the search says where');
  // With one wish behind it, and where nothing may begin yet, the sentence stays as it was said.
  for (const said of ['We’re off to Porto. Find a hotel.', 'I’ll tell you a few things, don’t do anything until I say go. Find a hotel and write a poem.', 'I’d like a poster for the party', 'I need to write a letter to the bank']) assert.ok(wishes(said, { known }).parts.length < 2 || !opening(said, starts).said, said);
  assert.equal(opening('I’m going to keep writing here, so don’t get in my way. Compare two phones and find a case', starts).behind, true);
  assert.equal(opening('My sister is coming. Compare two phones and find a case', starts).behind, false);
});

test('“show me before you print” belongs to the job before it and is none of its own', (t) => {
  for (const said of ['Show me before you print', 'let me see it first', 'don’t send it until I’ve read it', 'ask me before you order anything', 'check with me first', 'make sure I see it before it goes out', 'book nothing yet', 'show me the draft before you send it']) assert.equal(checked(said), true, said);
  for (const said of ['show me how to print', 'tell me the weather before you go', 'tell me before the meeting what to say', 'show me my photos', 'check my mail before the meeting', 'don’t forget the milk', 'write nothing but the truth']) assert.equal(checked(said), false, said);
  real(t);
  assert.deepEqual(parts('Make a poster for the choir concert. Show me before you print.').map((p) => p.text), ['Make a poster for the choir concert. Show me before you print']);
  const [mail, hotel] = parts('Write a letter to the bank, let me read it before you send it, and find a hotel in Rome.');
  assert.match(mail.text, /let me read it before you send it/);
  assert.equal(hotel.kind, 'web');
});

test('what stands open is where it is done, and the program in front makes its own things', (t) => {
  for (const said of ['fill it in, the form is open', 'make labels for the kids, the file is open there', 'put a hat on the dog in Paint', 'draw a red border around my picture in Paint']) assert.equal(pointsAt(said), true, said);
  for (const said of ['find out if the museum is open today', 'find a pharmacy that is open on Sunday', 'make a flyer from my text in Word', 'write a poem in Word', 'model a fox in Blender']) assert.equal(pointsAt(said), false, said);
  for (const [said, app] of [['make name labels for the kids', 'LabelPrinter.exe'], ['design a badge for Tom', 'Badge Maker'], ['make a movie', 'MovieMaker.exe']]) assert.equal(madeBy(said, app), true, app);
  for (const [said, app] of [['make a poster', 'chrome.exe'], ['make a photo book', 'Photos.exe'], ['make a movie poster', 'MovieMaker.exe'], ['make some music', 'Music.exe'], ['make a word cloud', 'winword.exe']]) assert.equal(madeBy(said, app), false, app);
  real(t, { front: 'LabelPrinter.exe' });
  assert.equal(short('Make name labels for the kids and find a cake recipe'), 'front web');
  assert.equal(short('Make a poster for the party and find a cake recipe'), 'picture web');
});

test('one clause fetches what the next one makes something of', (t) => {
  real(t);
  const says = {
    'Take the survey from my notes, the one about getting to work, and make an infographic, with a pie.': 'pc picture<1',
    'From my notes on volcanoes, make slides and a quiz.': 'pc slides<1 think<1',
    'Use that table, make a chart and a poster, and look up trains to Bergen.': 'hands notebook<1 picture<1 web',
    'Get the dates from that mail and make a poster.': 'hands picture<1',
    'Grab the opening hours from their website and make a sign.': 'web picture<1',
    'Use my logo and make a business card.': 'picture',
    // What has a subject of its own needs nothing of it.
    'Take a screenshot and make a poster about cats.': 'now picture',
    'Make a poster about the bake sale and a slide deck about bees.': 'picture slides',
    'Make a picture of a fox, make it my wallpaper, and compose a slow waltz to go with it.': 'picture pc<1 music',
    'Model a metronome in Blender, make the render my wallpaper, and write me a slow waltz to go with it. Then put the render and the waltz together as a short film.': 'blender pc<1 music film<1,3',
  };
  for (const [said, is] of Object.entries(says)) assert.equal(short(said), is, said);
  const mine = [{ title: '', text: 'Survey way to work, 45 people. Bike 42 %, bus 38 %.' }, { title: 'Shopping', text: '- milk' }];
  real(t, { mine });
  assert.equal(short('Take the survey from my notes, the one about getting to work, and make an infographic, with a pie.'), 'picture', 'his own notes are handed along, and nobody looks for them');
});

test('the notes that are meant go along, and no others', () => {
  const list = [{ title: '', text: 'Survey way to work: bike 42 %' }, { title: 'Shopping', text: '- milk\n- bread' }, { title: '', text: 'Call the landlord' }];
  assert.match(notes.told('make an infographic from the survey in my notes', list), /bike 42 %/);
  assert.doesNotMatch(notes.told('make an infographic from the survey in my notes', list), /milk|landlord/);
  assert.match(notes.told('make a poster of my shopping list', list), /milk/);
  assert.equal(notes.told('make a poster about work', list), '', 'nobody spoke of notes');
  assert.equal(notes.told('make a quiz from my notes on volcanoes', list), '');
  assert.match(notes.told('make a poster from my note', list.slice(2)), /landlord/, 'the only one there is');
});

test('papers of their own are looked for on the PC, and what hangs on a finding stays with it', () => {
  for (const said of ['Find the invoice from Hollis Plumbing', 'Compare contract A and contract B', 'Print the Q1 figures']) assert.equal(parts(`${said}, and write a poem about rain`)[0].kind, 'pc', said);
  for (const said of ['Find invoice templates online', 'Compare three phones']) assert.notEqual(parts(`${said}, and write a poem about rain`)[0].kind, 'pc', said);
});

test('a note of theirs reaches the one who makes a picture of it', async (t) => {
  const w = await world(t, {});
  try {
    w.ctx.parts.widgets = { inside: { store: { items: [{ kind: 'note', title: 'Note', data: { text: 'Survey way to work, 45 people. Bike 42 %, bus 38 %.' } }] } } };
    await w.tell('Take the survey from my notes, the one about getting to work, and make an infographic, with a pie');
    await w.over();
    assert.deepEqual([...new Set(w.made.map((m) => m.key))], ['picture']);
    assert.ok(w.asked.some((a) => a.aside && /Bike 42 %/.test(JSON.stringify(a.body.input))));
  } finally { await w.end(); }
});

test('who keeps writing gets no mouse for a thing that could not be done at once after all', async (t) => {
  const { bob, until } = require('./crew-rig'), b = await bob(t, { ends: 'all' });
  // It knows the sentence, and finds no such folder only when it is at it.
  b.talk.skills.push({ order: 1, brief: true, match: (text) => (/^make a copy of my letter/i.test(text) ? { care: 'soon', run: async () => null } : null) });
  b.talk.submit('I’m going to keep writing here, so don’t get in my way. Write a poem about rain, find a hotel in Rome, and make a copy of my letter into the Archive folder');
  await until(() => b.talk.jobs.asides.length > 2 || b.agent.ran?.length);
  const copy = b.talk.jobs.asides.find((j) => /copy of my letter/.test(j.text));
  assert.equal(copy?.kind, 'pc');
  assert.equal(b.talk.jobs.queue.length, 0);
});
