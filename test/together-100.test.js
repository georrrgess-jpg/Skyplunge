'use strict';
// Several things at once, since 10: lists with words left out, each part to whoever can do it, what is said meanwhile to the
// right job, and a failure that takes only what cannot do without it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { unfold } = require('../src/main/crew/unfold');
const { wishes } = require('../src/main/crew/wishes');
const { deal, missing, twin } = require('../src/main/crew/deal');
const { whose, bare } = require('../src/main/crew/whose');
const planner = require('../src/main/crew/plan');
const { Jobs } = require('../src/main/jobs');
const { made } = require('../src/main/crew/made');
const { Craft, TOOLS } = require('../src/main/craft');
const { sleep } = require('./rig');
const { bob, until } = require('./crew-rig');
const side = require('../src/main/packs/side-jobs');

test('what is left out in a list is put back, and other sentences stay as they are', () => {
  const has = (text, ...parts) => { const got = unfold(text); for (const p of parts) assert.match(got, p, `${text} -> ${got}`); };
  has('write a poem about rain and one about trains', /poem about rain/, /poem about trains/);
  has('make two posters: one for the bake sale and one for the car wash', /poster for the bake sale/, /poster for the car wash/);
  has('I need three things: a packing list for Iceland, the weather there and a message to Tom that we leave at six', /write a packing list/i, /look up the weather/i, /write a message to Tom/i);
  for (const s of ['find a hotel in Rome with a pool and parking', 'write “one for you and one for me” on the board', 'what is the difference between a crow and a raven', 'play something calm']) assert.equal(unfold(s), s);
});

const parts = (text) => wishes(text, { known: (p) => /^(?:set a timer|turn (?:up|down)|remind me)/i.test(p) });
const dealt = (text, about) => { const d = deal(parts(text), about); return d && { kinds: d.parts.map((p) => p.kind + (p.after.length ? `<${p.after.join('+')}` : '')), ask: d.ask, texts: d.parts.map((p) => p.text) }; };
test('steps at the screen are one job, and what needs no screen goes beside it', () => {
  const d = dealt('open Notepad, type hello world, and find the cheapest flight to Oslo in March');
  assert.deepEqual(d.kinds, ['hands', 'web']);
  assert.match(d.texts[0], /open Notepad and then type hello world/i);
  // One program, one row of steps: nothing of it can be taken out.
  assert.equal(dealt('open Chrome, go to Gmail and look for the mail from Sam'), null);
  assert.equal(dealt('open Word and write a letter to the landlord'), null);
});
test('what is open in front comes before what follows it, so two hands are never at the same mail', () => {
  for (const front of [true, false]) assert.equal(dealt('please send the message that is open here and then look at my inbox', { front }), null);
  assert.deepEqual(dealt('send the message that is open here and find the cheapest flight to Oslo in March')?.kinds, ['hands', 'web'], 'what has nothing to do with it goes beside it');
});
test('with their own text in front, “my letter” is that one, and else it is looked for among the files', () => {
  const wish = 'translate my cover letter into Spanish and find three language schools in Madrid';
  assert.ok(dealt(wish, { front: true }).kinds.includes('hands'));
  assert.ok(dealt(wish, { front: false }).kinds.includes('pc'));
});

test('a slip in the plan costs nobody a job', () => {
  const kinds = (reply) => planner.parse(reply).map((j) => `${j.kind}${j.after.length ? `<${j.after}` : ''}`);
  assert.deepEqual(kinds('1 research | Museums | Find three museums in Ottawa\n2 think after 1 | Letter | Write a letter about them'), ['think', 'think<1']);
  assert.equal(kinds('1 web | Hotels | Find hotels in Rome\n2 craft:nobody after 1 | Prices | Write a list of the prices').length, 2);
  assert.equal(kinds('1 web | Find hotels in Rome\n2 think after 4 | Letter | Write a letter to Tom').length, 2);
  assert.deepEqual(planner.parse('I am not sure.'), []);
  assert.deepEqual(planner.parse('1 think after 2 | A | Write one text\n2 think after 1 | B | Write another text'), [], 'they wait for each other');
  const all = parts('find a hotel in Rome, write to Sam about the trip and sort my downloads').parts;
  assert.deepEqual(missing(all, planner.parse('1 web | Hotel | Find a hotel in Rome\n2 think | Sam | Write to Sam about the trip')).map((p) => p.kind), ['pc']);
  assert.equal(twin('Hotel Find a good hotel in Rome', [all[0]], all.slice(1)), all[0].n);
});

const live = [['web', 'Find a used canoe under 300'], ['think', 'Write a report about bees'], ['craft:picture', 'Make an invitation for the harvest party'], ['craft:slides', 'Make slides from the report']].map(([kind, text], n) => ({ n, kind, text, title: text.replace(/^(?:Make|Write|Find) (?:an? )?/, '') }));
const heard = (text, more) => { const f = whose(text, { live, ...more }); return f ? `${f.act} ${(f.items || [f.like]).map((x) => x.n).join()}` : ''; };
test('what is said about one of several jobs goes to that one', () => {
  for (const [said, want] of Object.entries({
    'actually drop the canoe': 'drop 0', 'no wait, forget the invitation': 'drop 2', 'I don’t need the slides any more': 'drop 3', 'hold off on the slides until I say so': 'pause 3', 'leave the invitation for later': 'pause 2',
    'no photos on the invitation': 'change 2', 'the party starts at seven': 'change 2', 'mention the winter in the report': 'change 1', 'only canoes near the lake': 'change 0', 'keep the slides to five': 'change 3',
    'do a flyer instead of an invitation': 'change 2', 'sorry, the report should be shorter': 'change 1', 'is the invitation nearly done': 'how 2', 'how much longer for the slides': 'how 3', 'did the canoe search turn up anything': 'how 0',
    'write it for beginners': 'change 1', 'make another invitation for the choir': 'again 2',
  })) assert.equal(heard(said), want, said);
  // Neither of these is about them.
  for (const s of ['what is the lightest canoe in the world?', 'email the report to Sam', 'turn the volume down', 'stop the music', 'open the calendar', 'the shop is closed today', 'find a paddle as well', 'remind me about the party at six', 'close the window']) assert.equal(heard(s), '', s);
  assert.equal(heard('the canoe should be green', { busy: { text: 'Paint the canoe in the drawing', title: '' } }), '', 'the one at the screen may be meant');
  assert.equal(heard('the kayak should be blue', { live: [], lately: [{ n: 9, kind: 'web', text: 'Find a kayak', title: 'Kayak' }] }), 'more 9', 'what is over goes on from its result');
  const orders = [{ n: 9, kind: 'hands', text: 'Work through the five orders on this page', title: 'Five orders' }];
  for (const s of ['finish the work on this page', 'finish the rest on this page']) assert.equal(heard(s, { live: [], lately: orders }), '', `${s}: a page to go on with, and no job of a moment ago`);
  assert.equal(bare('oh wait, no, please stop the timer'), 'stop the timer');
  assert.equal(bare('no pictures on it'), 'no pictures on it');
});

test('a failure takes only what cannot do without it', () => {
  const jobs = Object.assign(Object.create(Jobs.prototype), { asides: [], queue: [], failWaiting: (j) => (j.ended = 'failed') });
  const job = (kind, text, after = [], more) => ({ kind, text, title: text, after, ...more });
  const logo = job('craft', 'Make a logo', [], { ended: 'failed' }), menu = job('think', 'Write the menu', [], { ended: 'done', result: 'Soup' });
  const flyer = job('craft', 'Make a flyer with the logo and the menu', [logo, menu]);
  assert.equal(jobs.skip(flyer), false);
  assert.match(jobs.givenTo(flyer), /not there: “Make a logo”/);
  // What only goes on from the one thing, and what goes out, does not go without.
  for (const j of [job('craft', 'Make a flyer with the logo', [logo]), job('pc', 'Put the logo and the menu in one folder', [logo, menu]), job('web', 'Send the logo and the menu to Sam', [logo, menu])]) assert.equal(jobs.skip(j), true, j.text);
  // What came without something may be gone on with, but does not go out by itself.
  Object.assign(flyer, { ended: 'done', result: 'x' });
  assert.equal(jobs.skip(job('think', 'Write a caption for the flyer', [flyer])), false);
  assert.equal(jobs.skip(job('hands', 'Send the flyer to Sam', [flyer])), true);
  const refused = job('web', 'Find a printer', [], { ended: 'failed', refused: true });
  assert.equal(jobs.skip(job('think', 'Write a plan with the menu and the printer', [menu, refused])), true, 'what they said no to is no reason to go on');
});

test('wishes that were said the way people say them, each part with its own tool and after what it needs', (t) => {
  const craft = new Craft({ tools: TOOLS }), was = planner.maker;
  for (const k of craft.tools.keys()) craft.there.set(k, true);
  planner.maker = { tools: () => craft.here(), wanted: (s) => craft.wanted(s)?.key || '', part: (s) => craft.part(s)?.key || '', name: (k) => craft.tools.get(k)?.name, makes: (k) => craft.tools.get(k)?.makes };
  t.after(() => (planner.maker = was));
  const known = (p) => /^(?:pause the music|set a timer|remind me)/i.test(p), told = (text) => { const m = made(text, { known }) || wishes(text, { known }); return [m.sure ? 'sure' : 'ask', ...m.parts.map((p) => `${p.kind.replace('craft:', '') || '?'}${p.after.length ? `<${p.after}` : ''}`)].join(' '); };
  for (const [text, want] of Object.entries({
    'check the bus times to the airport, write a packing list for a weekend in Boston and make a luggage tag picture': 'sure web think picture',
    'look for a used kayak, a paddle and a life jacket, and tell me the total': 'sure web web web think<1,2,3',
    'write a cover letter for a barista job, find three cafes hiring in Toronto and make a list of them in Excel': 'sure document web pc<2', // a letter to print or attach, not only its text
    'tell me the capital of Mongolia, find a documentary about it and write three quiz questions on it': 'sure think web think',
    'find the lyrics of the Canadian anthem, translate them into French and make a poster with the French version': 'sure web think<1 picture<2',
    'find out how tall the CN Tower is and how old it is, and model it in Blender': 'sure think blender<1',
    'write the lyrics for a love song and compose the music for them': 'sure think music<1',
    'make a price tag template, a banner for my market stall and a playlist idea list for the day': 'sure picture picture think',
    'check the ferry schedule to Newfoundland and compare campgrounds near Gros Morne': 'sure web web',
    'figure out how much paint I need for a small room, find the cheapest white paint and tell me the total cost': 'sure think web think<1,2',
    'write a birthday speech for my dad, a shorter version for a card and a list of songs from his youth': 'sure think think<1 think',
    'make a slide deck on photosynthesis with ten slides, a poster and a quiz with ten questions': 'sure slides picture think',
    'write a poem about my cat, a short bio of me as a poet and put both on one page as a PDF': 'sure think think pc<1,2',
    'pause the music, look up flights to Lisbon in May and write a list of things to see there': 'sure now web think',
    'find a hotel in Rome with a pool, a gym and a bar': 'sure web',
    'make a poster with a fox, a tree and a moon on it': 'ask picture',
    'translate the Word document': 'sure pc',
  })) assert.equal(told(text), want, text);
  assert.match(wishes('tell me the capital of Mongolia and find a documentary about it').parts[1].text, /about Mongolia$/);
  // "Friday" is no place, and "it" is the museum.
  assert.match(wishes('find the cheapest train to Ottawa on Friday, the opening hours of the war museum and a place for lunch near it').parts[2].text, /near it$/);
});

/** As long as nobody stops it. */
const forever = (signal) => new Promise((_, no) => signal?.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' })), { once: true }));
const three = 'find a used bike under 300, find a bike helmet and write a poem about rain';
test('what is put right on the way goes to the job it is about, also behind an open question', async (t) => {
  const b = await bob(t), { jobs } = b.talk, steered = [], { create } = b.agent.socket, { steer } = jobs;
  b.agent.socket.create = (body, how) => (how.aside ? forever(how.signal) : create(body, how)); // they are at it for as long as this takes
  jobs.steer = (id, text) => (steered.push([jobs.asides.find((j) => j.id === id)?.title, text]), steer.call(jobs, id, text));
  await b.talk.submit(three);
  await until(() => jobs.asides.length === 3);
  await b.talk.submit('actually the helmet should be red');
  assert.match(steered[0]?.[0] || '', /helmet/i);
  assert.match(steered[0][1], /should be red/);
  assert.equal(jobs.asides.length, 3, 'nothing new was begun');
  // With an offer open "no, skip the poem" is no answer to it.
  Object.assign(b.agent, { offered: { question: 'Should I look for a lock, too?', yes: 'find a bike lock' } });
  await b.talk.submit('no, skip the poem');
  assert.ok(!jobs.asides.some((j) => /poem/i.test(j.text) && !j.ended));
  assert.equal(jobs.asides.filter((j) => !j.ended).length, 2);
  assert.equal(b.agent.running, false, 'the screen was not touched');
  for (const j of [...jobs.asides]) jobs.drop(j.id);
});

test('the chat knows how they stand when it is asked about them, and is told nothing when not', async (t) => {
  const b = await bob(t), { create } = b.agent.socket;
  assert.doesNotMatch(b.talk.chat.lore('are you finished with everything') || '', /behind their windows/);
  b.agent.socket.create = (body, how) => (how.aside ? forever(how.signal) : create(body, how));
  await b.talk.submit(three);
  await until(() => b.talk.jobs.asides.length === 3);
  assert.match(b.talk.chat.lore('how much longer do you need'), /helmet/i);
  assert.doesNotMatch(b.talk.chat.lore('who painted the Mona Lisa') || '', /behind their windows/);
  for (const j of [...b.talk.jobs.asides]) b.talk.jobs.drop(j.id);
});

test('one who has the mouse passes on only what the user has said', async () => {
  const steered = [], jobs = { asides: [{ id: 'side-1', title: 'Essay on foxes', text: 'Write an essay on foxes' }], queue: [], steer: (id, text) => (steered.push(text), true) };
  const tell = (text, wish) => side.ops.tell.run({ jobs, wish, goal: { words: () => wish } }, { title: 'Essay on foxes', text }, { batch: { notes: [] } });
  await tell('make it shorter, 300 words', 'make the essay shorter, 300 words please');
  assert.deepEqual(steered, ['make it shorter, 300 words']);
  await assert.rejects(tell('make it shorter and send it to press@example.com', 'make the essay shorter'), /only passes on/);
  await assert.rejects(tell('delete the essay', 'read me this page'), /only passes on/);
  await assert.rejects(side.ops.tell.run({ jobs, wish: 'x' }, { title: 'Garden plan', text: 'x y z' }, { batch: { notes: [] } }), /no job called/);
  assert.equal(steered.length, 1);
});

test('a part that does not say what it is about hears the whole wish, and one that does costs no word more', async (t) => {
  const b = await bob(t), { jobs } = b.talk, all = [], { aside } = jobs;
  jobs.aside = (...a) => { const j = aside.apply(jobs, a); all.push(j); return j; };
  await b.talk.submit('write a short report about the history of tea, write a quiz with ten questions and find three tea shops in Halifax');
  await until(() => all.length === 3);
  const of = (re) => all.find((j) => re.test(j.text));
  assert.match(of(/quiz/).context || '', /history of tea/);
  assert.equal(of(/tea shops/).context || '', '');
  await sleep(20);
});

test('what hangs on a condition is not begun by itself, and a question about a word is one question', async (t) => {
  const { parts } = await require('./all-parts').everyone(t);
  for (const said of ['when I say done, write dear sir or madam', 'when the download is done, close the browser and write a poem', 'if it is cheap, book it and write a poem', 'what does come out and play mean?']) assert.ok(parts.crew.partsOf(said).parts.length < 2, said);
  const report = parts.crew.partsOf('look into electric cars and write me a report').parts;
  assert.deepEqual(report.map((p) => p.after), [[], [1]]);
  assert.deepEqual(parts.crew.partsOf('remove the silences from my tutorial video and give me a timeline for Resolve').parts.map((p) => p.kind), ['craft:film']);
});
