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
