'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { helpFor } = require('../src/main/features');
const { command } = require('../src/main/daily/desktop');
const { request } = require('../src/main/easier/lens');
const { forPaint } = require('../src/main/art/paint-said');
const pack = require('../src/main/packs/features');

test('Session answers tool questions locally without opening, watching, drawing or recording a model turn', async (t) => {
  const b = await everyone(t, { bare: true });
  const captions = [], asked = [], changes = [];
  b.talk.on('caption', (c) => captions.push(c));
  b.talk.on('asked', (text) => asked.push(text));
  b.ctx.home.fullScreen = b.ctx.settings.set = b.uia.lookAt = () => changes.push('action');
  const history = structuredClone(b.agent.history);
  for (const [text, expected] of [
    ['How do I use Pointer lens?', /Show nearby controls.*30 seconds.*Press 1/],
    ['Bob, how can I show nearby controls?', /Describe 1.*Hide numbers/],
    ['What are button alerts?', /Export button is ready.*five minutes.*without pressing.*Cancel button alert/],
    ['How do I use Cost coach?', /open Cost.*today and this month.*dearest/],
    ['How does Pantry match work?', /Dinner planner.*Open Pantry match.*fewest missing/],
    ['How can I make Bob full screen?', /Make Bob full screen.*F11.*exit/],
    ['How do I draw in Paint with Bob?', /Draw an apple in Paint.*PNG.*Pictures\/Bob.*with my mouse/],
    ['What is Session Saver?', /cheapest way today.*until midnight.*Windows voice.*Back to normal today/],
    ['How do I use Ctrl+K in Bob?', /Ctrl\+K.*Files.*Calculate.*Tools/],
    ['How do I click the button in the right row?', /Show buttons in the row.*Press 1/],
    ['How do I remove duplicate lines with Bob?', /Remove duplicate lines.*preview.*Copy/],
    ['How can I swap one dinner in Dinner planner?', /Dinner planner.*Swap.*Faster.*Replace dinner/],
  ]) {
    await b.talk.submit(text, { direct: 'typed' });
    assert.equal(captions.length, 1, text);
    const caption = captions.pop();
    assert.match(caption.text, expected, text);
    assert.equal(caption.voice, '', text);
  }
  await b.talk.onFinal('How do I set up a button alert?');
  assert.match(captions.at(-1).text, /Cancel button alert/);
  assert.equal(b.parts.lens.watching(), false);
  assert.deepEqual([asked, changes, b.opened, b.requests, b.log], [[], [], [], [], []]);
  assert.deepEqual(b.agent.history, history);
});

test('Home gives the same help without a key, while explicit actions keep their own routes', async (t) => {
  const b = await everyone(t, { bare: true, pages: new Map() });
  b.ctx.settings.key = () => '';
  await b.parts.start.run('Where is Cost coach?', true);
  assert.match(b.captions.at(-1), /open Cost/);
  assert.deepEqual(b.opened, []);
  await b.parts.start.run('Open Cost coach', true);
  assert.deepEqual(b.opened, ['coach']);
  assert.equal(b.requests.length, 0);
  for (const page of ['coach', 'dinner', 'lens', 'paint']) assert.throws(() => pack.ops.bob.parse('open ' + page));
});

test('Only explicit help about Bob’s tools matches', () => {
  for (const [text, example] of [
    ['Could you explain the Pointer lens feature?', /Show nearby controls/],
    ['What do your button alerts do?', /Export button/],
    ['Tell me about Bob’s Cost coach', /open Cost/],
    ['Show me how to use Pantry match', /Dinner planner/],
    ['How do I exit fullscreen in Bob?', /F11/],
    ['How can I get Bob to draw in MS Paint?', /PNG/],
  ]) assert.match(helpFor(text), example, text);
  for (const text of ['What is Paint?', 'How do I draw in Paint?', 'How do I crop a photo in Paint?',
    'How do I make Chrome full screen?', 'What is fullscreen?', 'How does a lens work?',
    'Where is the pantry?', 'What do button alerts mean in my car?', 'How do I use Cost coach and change my settings?',
    'Open Cost coach full screen', 'How can I reduce my API costs?', 'Can you draw an apple in Paint?']) {
    assert.equal(helpFor(text), null, text);
  }
});

test('The examples remain commands, including questions handled by Desktop tools and Pointer lens', () => {
  for (const text of ['Make Bob full screen', 'Open Pantry match', 'Open Pantry match full screen',
    'What can I cook with what I have?', 'How do I use the dinner planner?', 'Where is your meal planning app?']) {
    assert.ok(command(text), text);
    assert.equal(helpFor(text), null, text);
  }
  for (const text of ['Show nearby controls', 'What can I click near my cursor?', 'Open Pointer lens',
    'Tell me when the Export button is ready', 'Button alert status', 'Cancel button alert', 'Describe 1', 'Press 1', 'Hide numbers']) {
    assert.ok(request(text, 2), text);
    assert.equal(helpFor(text), null, text);
  }
  for (const text of ['Draw an apple in Paint', 'Draw an apple in Paint with my mouse']) {
    assert.ok(forPaint(text), text);
    assert.equal(helpFor(text), null, text);
  }
});
