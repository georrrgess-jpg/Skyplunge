'use strict';
// Listening only for his name while nobody needs him, and telling talk in the room from a request.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('node:events');
const { rig, sleep } = require('./rig');
const { Wake } = require('../src/main/wake');
const { chatter } = require('../src/main/chatter');
const { judge } = require('../src/main/addressed');

const STORY = ['And then she told me that it was over between them.', 'They had been married for twenty years, he said.', 'Nobody thought he would ever come back to the village.', 'Good evening and welcome to the six o’clock news.', 'Police say the man was last seen on Tuesday.'];

test('no request in any of the collections is taken for talk in the room', () => {
  const dir = path.join(__dirname, 'corpus'), all = new Set();
  // [chrome] and the like say what is in front, and are not said. Those of dialects, levels and facts are texts that lie in a document, and nobody's request.
  const walk = (x) => (typeof x === 'string' ? all.add(x.replace(/^(?:\[[^\]]*\] ?)+/, '')) : x && typeof x === 'object' && Object.values(x).forEach(walk));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !/^manner-(?:dialects|levels|facts)\b/.test(x))) walk(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(all.size > 3000);
  assert.deepEqual([...all].filter(chatter), []);
  for (const said of ['Remember that my boss is Karen.', 'My wife is Eva and she likes tulips.', 'The kids won’t go to sleep.', 'She said the meeting was moved, so put it at three.', 'He told me to send him the report.', 'They were here a minute ago, my files.', 'I’m cold.', 'Call mum.', 'Tell her that he was late.', 'A birthday card for my mum.', 'Why did they say he was guilty?', 'It was better before.']) assert.equal(chatter(said), false, said);
});

test('stories, the television and calls are told by their words', () => {
  for (const said of [...STORY, 'Coming up after the break, how to save on heating.', 'Mum, I already told you about it.', 'Okay, I’ll call you back in ten minutes.']) assert.equal(chatter(said), true, said);
});

function pass(t, ms) {
  for (; ms > 0; ms -= 1000) t.mock.timers.tick(1000);
}
const turn = () => new Promise(setImmediate);

async function room(t, { doze = 10, wakeWord = false } = {}) {
  const r = rig(t), told = [], bar = [], mics = [], values = { wakeWord, micId: '', doze };
  const w = new Wake({
    settings: { get: (k) => values[k], key: () => 'k' }, talk: r.talk, agent: r.agent, power: new EventEmitter(),
    capture: (ch, d) => told.push([ch, d]), bar: (_c, s) => bar.push(s), typing: () => false,
    wake: () => r.talk.start({ voice: true }), rest: () => r.talk.end(), mic: () => mics.push(!r.talk.dozing),
  });
  await r.talk.start();
  r.talk.stt.wanted = true;
  r.talk.lastTalk = 0;
  return { ...r, w, told, bar, mics, values, name: () => told.filter(([c]) => c === 'wake').at(-1)?.[1].on };
}

const LONG = 25, AGAIN = 12; // sentences for others in a row, see wake.js
const chat = (e, n, from = 0) => {
  for (let i = from; i < from + n; i++) (e.talk.lastTalk = e.agent.repliedAt = 0), e.say(STORY[i % STORY.length]);
  e.talk.ears.unclaimed(); // what he has shown last, and nobody took up
};

test('talk that isn’t for him costs no model, and after a long while of it he listens only for his name', async (t) => {
  const e = await room(t);
  chat(e, LONG - 1);
  assert.equal(e.talk.dozing || false, false, 'three sentences are no reason to stop listening');
  chat(e, 1, LONG - 1);
  await sleep(10);
  assert.equal(e.requests.length + e.asides.length, 0);
  assert.equal(e.talk.dozing, true);
  assert.equal(e.talk.active, true, 'he has forgotten nothing');
  assert.deepEqual([e.bar.at(-1), e.name(), e.mics.at(-1)], ['doze', true, false]);
  assert.match(e.captions.at(-1), /dozing/);
  // Nothing gets in any more
  let sent = 0;
  e.talk.stt.audio = () => sent++;
  e.talk.speechStart();
  e.talk.audio(new Uint8Array(1536));
  e.talk.speechEnd(true);
  assert.equal(sent, 0);
});

test('called, he is back at once with what was said along with his name', async (t) => {
  const e = await room(t);
  chat(e, LONG);
  e.w.called({ call: 'hey' });
  assert.deepEqual([e.talk.dozing, e.mics.at(-1), e.name()], [false, true, false]);
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Hey Bob, open Chrome.');
  await e.answered();
  assert.ok(e.log.some((l) => /launch|browser/.test(l)), e.log.join());
  // It only sounded like him: he goes on dozing, awake, and says nothing.
  chat(e, AGAIN);
  assert.equal(e.talk.dozing, true, 'sooner than the first time');
  const n = e.captions.length;
  e.w.called({ call: 'bob' });
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Bob told me about it.');
  assert.deepEqual([e.talk.dozing, e.talk.active, e.captions.length, e.requests.length], [true, true, n, 0]);
});

test('what the model finds was not for him counts as well, and a request in between begins the count anew', async (t) => {
  const e = await room(t);
  const hear = async (s, text) => (e.script.push({ text }), e.say(s), await e.answered(), await e.idle());
  chat(e, LONG - 4);
  await hear('make the first row of this table green', 'ignore\n');
  await hear('make the title of this bold', 'done Fine.\n');
  chat(e, LONG - 4);
  assert.equal(e.talk.dozing || false, false);
  await hear('make the second row of this table blue', 'ignore\n');
  assert.equal(e.talk.dozing || false, false);
  chat(e, 3);
  await sleep(10);
  assert.equal(e.talk.dozing, true);
});

test('said twice, it was for him; and in a talk with him the same words are for him', async (t) => {
  const e = await room(t);
  e.say(STORY[0]);
  assert.equal(e.requests.length, 0);
  e.say(STORY[0]);
  await e.answered();
  await e.idle();
  assert.equal(e.requests.length + e.asides.length, 1);
  const whose = (s, scene) => judge(s, { bob: 'awake', quiet: Infinity, ...scene }).act;
  assert.equal(whose('And the blue one as well.', { room: 5000, others: 'Which cushions did you buy?' }), 'show');
  assert.equal(whose('And the blue one as well.', { quiet: 4000, theirs: 'make the red box bigger', his: 'It is bigger.' }), 'do');
  assert.equal(whose('To my sister.', { quiet: 4000, bob: 'asked', question: 'To whom?' }), 'do');
});

test('after ten minutes without a word for him he dozes off, and whatever comes from him opens his ears', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = await room(t);
  e.talk.setState('ready');
  e.w.watch();
  pass(t, 9 * 60e3);
  e.talk.emit('caption', { kind: 'done', text: 'Here.' });
  pass(t, 9 * 60e3);
  assert.equal(e.talk.dozing || false, false);
  pass(t, 2 * 60e3);
  assert.equal(e.talk.dozing, true);
  assert.equal(e.captions.length, 1, 'only the bar says it');
  e.talk.emit('caption', { kind: 'say', text: 'Your pasta timer is over.' });
  assert.equal(e.talk.dozing, false, '“stop” has to be heard');
  pass(t, 11 * 60e3);
  assert.equal(e.talk.dozing, true);
  e.talk.setState('thinking');
  assert.equal(e.talk.dozing, false);
  e.talk.setState('ready');
  pass(t, 11 * 60e3);
  e.talk.emit('stir');
  assert.equal(e.talk.dozing, false, 'a click or the shortcut');
});

test('it can be switched off, and “keep listening” holds until he rests', async (t) => {
  const e = await room(t, { doze: 0 });
  chat(e, LONG + 5);
  assert.equal(e.talk.dozing || false, false);
  const f = await room(t);
  chat(f, LONG);
  f.talk.emit('stir', true);
  chat(f, LONG);
  assert.equal(f.talk.dozing, false);
});

test('called by name, he goes back to rest when the room talks on', async (t) => {
  const e = await room(t, { wakeWord: true });
  e.talk.end();
  e.w.called();
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Hey Bob, what time is it?');
  await e.answered();
  e.talk.voice.heardPlaying(false);
  e.talk.voice.said = [];
  e.talk.lastTalk = 0;
  chat(e, 3);
  assert.equal(e.talk.active, false);
});
