'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Pace, partsOf, clicksOf } = require('../src/main/pace');
const { asQuestion } = require('../src/main/packs/offer');
const { namedIn, ownEngine, Browsers } = require('../src/main/browsers');

test('a click or two per call, three times over, is noticed once', () => {
  const p = new Pace(), step = () => p.after({ lines: ['press Next'], acts: 1 });
  assert.equal(step(), '');
  assert.equal(step(), '');
  assert.match(step(), /one call/);
  assert.equal(step(), '');
  assert.equal(p.after({ lines: ['press Next', 'expect Name', 'type Dana', 'press Save'], acts: 3 }), '');
  assert.equal(step(), '', 'real work in between counts');
});

test('looking twice without doing anything is noticed, waiting and reading are not', () => {
  const p = new Pace();
  assert.equal(p.after({ lines: ['look'] }), '');
  assert.match(p.after({ lines: ['zoom 1 2 3 4'] }), /likeliest step/);
  for (let i = 0; i < 4; i++) assert.equal(p.after({ lines: ['until Finished'] }), '');
  for (let i = 0; i < 4; i++) assert.equal(p.after({ lines: ['read'] }), '');
});

test('a stage that drags on is questioned, trouble has its own advice', () => {
  const p = new Pace(), big = (stage, trouble) => p.after({ lines: ['write x'], acts: 1, stage, trouble });
  for (let i = 0; i < 6; i++) assert.equal(big(1), '');
  assert.match(big(1), /Stage 1 has taken 7/);
  for (let i = 0; i < 6; i++) assert.equal(big(2), '');
  assert.equal(big(2, true), '');
});

test('a request in its parts', () => {
  assert.deepEqual(partsOf('Open the report, copy the totals and email them to Dana'), ['Open the report', 'copy the totals', 'email them to Dana']);
  assert.equal(partsOf('Open Chrome. Go to amazon and search for desk lamps, then add the cheapest to my cart').length, 4);
  for (const t of ['open YouTube and play some jazz', 'write an essay about cats, dogs and birds', 'Buy milk, eggs and bread', 'click save', 'write "go home, open the door, then call me"']) assert.deepEqual(partsOf(t), [], t);
});

test('an offer is a question, and a yes to it the request', () => {
  assert.deepEqual(asQuestion('Add the flight to your calendar.'), { question: 'Should I add the flight to your calendar?', request: 'Yes, add the flight to your calendar' });
  assert.equal(asQuestion('Want me to email it to Dana?').question, 'Should I email it to Dana?');
});

test('which browser a sentence names, and whether for good', () => {
  const is = (t, use, lasting) => { const r = namedIn(t); assert.deepEqual([r.use, r.lasting && r.only], [use, lasting], t); };
  for (const t of ['use Chrome', 'always use Chrome', 'use chrome not edge', 'I said use Chrome instead of Edge', 'make Chrome my default browser', 'open links in Chrome', 'my browser is Chrome', "don't use edge use chrome", 'add to your memory that I use Chrome']) is(t, 'chrome', true);
  for (const t of ['open YouTube in Chrome', 'open the link in Chrome', 'switch to chrome', 'no, in Chrome']) is(t, 'chrome', false);
  for (const t of ['close edge', 'go to the edge of the table', 'find me a chrome extension', 'is chrome open', 'what is on the edge of town']) is(t, null, false);
  assert.equal(namedIn('never open anything in Edge').not, 'edge');
});

const having = (...keys) => Object.assign(new Browsers(), { preferred: 'edge', find(name) { const k = name ? require('../src/main/browsers').keyFor(name) : this.usual(); return keys.includes(k) ? { key: k } : null; } });

test('their browser wins over the one Windows says', () => {
  const b = having('edge', 'chrome');
  assert.equal(b.find().key, 'edge');
  b.heard('open YouTube in Chrome');
  assert.equal(b.find().key, 'chrome');
  b.heard('and now the weather in Rome');
  assert.equal(b.find().key, 'chrome', 'for the rest of the session');
  assert.equal(b.meant('Microsoft Edge'), 'chrome', 'the model alone does not decide on another');
  b.heard('open that in Edge');
  assert.equal(b.find().key, 'edge', 'unless they name it');
  assert.equal(b.meant('Microsoft Edge'), 'Microsoft Edge');
});

test('said twice, or as a rule, it is kept for good', () => {
  const b = having('edge', 'chrome'), kept = [];
  b.learned = (k) => kept.push(`learned ${k}`);
  b.decided = (k) => kept.push(`decided ${k}`);
  b.heard('open YouTube in Chrome');
  assert.deepEqual(kept, []);
  b.heard('search for lamps in Chrome');
  assert.deepEqual(kept, ['learned chrome']);
  b.heard('stop opening links in Edge');
  assert.deepEqual(kept, ['learned chrome', 'decided chrome']);
});

test('a search goes to Google unless they name another engine', () => {
  assert.equal(ownEngine('https://www.bing.com/search?q=desk+lamps&form=x', 'find desk lamps'), 'https://www.google.com/search?q=desk%20lamps');
  assert.match(ownEngine('https://www.bing.com/search?q=desk', 'search bing for desk'), /bing/);
  assert.equal(ownEngine('https://www.bing.com/maps', ''), 'https://www.bing.com/maps');
});

test('a plain click needs no thinking', () => {
  const same = { 'click save': ['save'], 'Click the Save button.': ['Save'], 'press next': ['next'], 'click on Submit please': ['Submit'], 'click File then Save as': ['File', 'Save as'], 'click New, then click Blank document': ['New', 'Blank document'], 'can you hit cancel': ['cancel'] };
  for (const [t, names] of Object.entries(same)) assert.deepEqual(clicksOf(t), names, t);
  for (const t of ['click it', 'click the blue button', 'click the second link', 'press enter', 'press F5', 'click there', 'click on my name', 'click the button in the top right', 'click save and close the window', 'press play', 'click', 'click through the slides', 'click File then tell me what is in it']) assert.deepEqual(clicksOf(t), [], t);
});

test('a named control can have a direction or state, without widening the shortcut to keys or vague clicks', () => {
  const names = ['the Edit button to the right of Search', 'the bottom left Open button', 'unchecked News checkbox', 'second Download from the right', 'Save under Billing address'];
  for (const name of names) assert.deepEqual(clicksOf(`please click ${name}`), [name]);
  for (const phrase of ['the button in the top right', 'the second link', 'the leftmost blue button', 'the rightmost Enter key',
    'the top right icon', 'F5 next to Search', 'the last tab', 'it below Save', 'Edit above Search and send it', 'Save on the right then click Open',
    'Edit to the right of Search twice', 'the leftmost Save|Discard', 'the rightmost Save\npress Delete', 'Save above Search if ready']) {
    assert.deepEqual(clicksOf(`click ${phrase}`), [], phrase);
  }
});

test('a spoken direction takes the local press route and a tied column is never guessed', async (t) => {
  const { desk, el, KINDS: { BUTTON, EDIT } } = require('./aim-rig');
  const hits = [], edit = (x, y) => el(BUTTON, 'Edit', x, y, { onClick: () => hits.push([x, y]) });
  const r = await desk(t, [edit(120, 150), el(EDIT, 'Search', 350, 150), edit(600, 150)]);
  await r.talk.submit('click the Edit button to the right of Search');
  await r.idle();
  assert.deepEqual(hits, [[600, 150]]);
  assert.equal(r.requests.length, 0);
  r.things.push(edit(600, 260));
  await r.talk.submit('click the rightmost Edit button');
  await r.idle();
  assert.deepEqual(hits, [[600, 150]]);
});

test('without a word, the browser that is open counts more than what Windows says', () => {
  const b = having('edge', 'chrome');
  b.running = () => ['winword', 'chrome'];
  assert.equal(b.usual(), 'chrome');
  b.running = () => ['chrome', 'msedge'];
  assert.equal(b.usual(), 'edge');
  b.running = () => ['winword'];
  assert.equal(b.usual(), 'edge');
});
