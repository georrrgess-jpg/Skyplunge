'use strict';
// How things stand, asked the way people ask each other, is answered from what Bob knows of his jobs: without the model.
const test = require('node:test'), assert = require('node:assert/strict');
const { day, sleep } = require('./helpful-rig');
const { stands, bestOf } = require('../src/main/crew/stand');

test('what is asked is told apart from what only sounds like it', () => {
  const kind = (s) => stands(s)?.kind;
  for (const s of ['Everything alright back there?', 'how are things going with everything?', 'Hey Bob, give me a status report please', 'what’s happening in the background', 'How far along are you?', 'Any progress?', 'Can I get a quick rundown on what you’re doing?', 'where do we stand', 'you still busy?', 'How much longer do you need?', 'catch me up on your work', 'is it all going okay?'] ) assert.equal(kind(s), 'all', s);
  for (const s of ['What did you find so far?', 'What’s the cheapest so far?', 'Anything good yet?', 'show me what you have so far']) assert.equal(kind(s), 'found', s);
  for (const s of ['You can stop there.', 'That’s plenty, you can stop looking.', 'No need to look any further', 'stop searching']) assert.equal(kind(s), 'enough', s);
  assert.deepEqual(stands('Are you still working on that biology thing?'), { kind: 'still', name: 'biology' });
  assert.deepEqual(stands('Did you finish the biology slides?'), { kind: 'still', finished: true, name: 'biology slides' }, 'here a yes would mean that it is done');
  for (const s of ['everything okay', 'All good.', 'How are you?', 'what is going on in France', 'how’s it going', 'give me an update on the election', 'stop there and turn left', 'stop the music', 'what have you found in my mail', 'how do things stand in the league', 'list all my tasks', 'the best film so far']) assert.equal(kind(s), undefined, s);
});

test('the best find is the cheapest one where there are prices, and the first one otherwise', () => {
  assert.equal(bestOf({ head: ['airline', 'price'], rows: [['ITA 9:40', '112 €'], ['Ryan 7:10', '89 €']] }), '2 so far. The cheapest: Ryan 7:10, 89 €.');
  assert.equal(bestOf({ head: ['hotel', 'per night'], rows: [['Sol', '$1,120'], ['Mar', '$95.50']] }), '2 so far. The cheapest: Mar, $95.50.');
  assert.equal(bestOf({ head: ['breed', 'size'], rows: [['Beagle', 'small'], ['Boxer', 'big']] }), '2 so far. The first: Beagle, small.');
  assert.equal(bestOf({ notes: ['one', 'The museum opens at ten.'] }), 'So far: The museum opens at ten.');
  assert.equal(bestOf({}), '');
});

const working = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' }))));
async function busy(t, title, more = {}) {
  const b = await day(t, { bare: true }), { jobs } = b.talk;
  const job = jobs.aside(title, { title, kind: 'web', work: async (j, signal) => { Object.assign(j, { state: 'background', detail: 'page 3', ...more }); return working(signal); } });
  await sleep(60);
  return { b, job, jobs, ask: (s) => b.tell(s, { max: 900 }) };
}

test('an everyday question is answered from the jobs, with what failed and why', async (t) => {
  const { b, ask, jobs } = await busy(t, 'Dog breeds');
  await jobs.aside('Model a chair', { title: '3D chair', work: async () => { throw new Error('Blender isn’t on this PC.'); } }).over;
  await sleep(1500);
  const a = await ask('Everything okay over there?');
  assert.equal(a.asked.length, 0);
  assert.match(a.said.join(' '), /Dog breeds.*“3D chair” did not work out: Blender isn’t on this PC/s);
  const still = await ask('Are you still on that dog thing?');
  assert.equal(still.asked.length, 0);
  assert.match(still.said.join(' '), /^Yes\. “Dog breeds”/);
  assert.equal(jobs.asides.length, 1, 'and the job goes on');
  b.talk.stopEverything();
});

test('what has been found is told in between, and “you can stop there” ends the search with it', async (t) => {
  let enough = 0;
  const { b, ask, jobs } = await busy(t, 'Flight to Rome', { found: () => ({ head: ['airline', 'price'], rows: [['ITA', '112 euros'], ['Ryan', '89 euros']], notes: [] }), satisfy: () => enough++ });
  const a = await ask('What have you found so far?');
  assert.equal(a.asked.length, 0);
  assert.match(a.said.join(' '), /cheapest: Ryan, 89 euros/);
  assert.equal(enough, 0);
  const c = await ask('That’s enough, you can stop there.');
  assert.equal(c.asked.length, 0);
  assert.equal(enough, 1);
  assert.match(c.said.join(' '), /I stop there\..*89 euros/);
  b.talk.stopEverything();
  assert.equal(jobs.asides.length, 0);
});

test('without a job, such a question is not taken for one about jobs', async (t) => {
  const b = await day(t, { bare: true });
  assert.ok(!/under way right now/.test((await b.tell('What have you found so far?')).said.join(' ')));
});
