'use strict';
// Bob is ahead of the end of a sentence, and never ahead of what they mean.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { ears, utter, used, sound } = require('./speech');
const { Ear, syllables } = require('../src/main/ear');

async function ready(t, options = {}) {
  const b = rig(t, options);
  await b.talk.start();
  ears(b.talk);
  if (options.used !== false) used(b.talk);
  b.input.windows = [{ id: 1, title: 'News - Google Chrome', exe: 'chrome', front: true }, { id: 2, title: 'Spotify Premium', exe: 'spotify' }];
  b.times = [];
  const { push } = b.log;
  b.log.push = (...a) => (b.times.push(Date.now()), push.apply(b.log, a));
  /** @returns when the first thing was done, in ms after the last sound */
  b.hear = async (parts, how = {}) => {
    b.log.length = b.times.length = 0;
    const marks = await utter(b.talk, parts, how);
    await sleep(how.wait ?? 700);
    await b.idle();
    return b.times.length ? b.times[0] - marks.last : null;
  };
  return b;
}
const presses = (b, key) => b.log.filter((l) => l === `key ${key}`).length;

test('syllables, near enough to tell that a word is missing', () => {
  for (const [text, n] of [['turn it up', 3], ['turn it up to fifty', 6], ['pause the music', 4], ['scroll down a little', 5], ['next song', 2], ['the volume, please', 4], ['open Spotify settings', 7], ['wanted', 2], ['turned', 1]]) assert.equal(syllables(text), n, text);
  assert.equal(syllables('set it to 50'), null, 'nobody knows how a number was said');
  assert.equal(syllables(''), null);
});

test('the ear: quiet is measured by how loud they talk, and he has to know how fast they are', () => {
  const ear = new Ear(), loud = sound(true), hush = sound(false);
  const say = (ms) => {
    ear.start();
    for (let i = 0; i < ms / 32; i++) ear.hear(loud);
    return [1, 2, 3, 4, 5].map(() => ear.hear(hush));
  };
  assert.deepEqual(say(512), [false, false, false, true, false]);
  assert.equal(ear.voiced, 512);
  assert.equal(ear.complete('turn it up'), false, 'a stranger');
  for (let i = 0; i < 3; i++) ear.learn('pause the music', 700);
  assert.equal(ear.complete('turn it up'), true);
  say(1024);
  assert.equal(ear.complete('turn it up'), false, 'there is more to come');
  assert.equal(ear.complete('turn it up to fifty'), true);
  ear.learn('turn it up', 9000); // with a long pause in it
  ear.learn('yes', 400);
  assert.equal(ear.paces.length, 3);
});

test('what can’t go wrong is done before the turn is over, and only once', async (t) => {
  const b = await ready(t);
  const at = await b.hear('Turn it up.', { lag: 100 });
  assert.ok(at < 256, `after ${at} ms, and the microphone alone takes 256`);
  assert.equal(presses(b, 'volumeup'), 5);
  await b.hear('Skip this song.', { lag: 100 });
  assert.equal(presses(b, 'nexttrack'), 1);
  assert.deepEqual(b.captions.slice(-2), ['Volume up', 'Next track']);
  assert.equal(b.requests.length, 0);
});

test('a sentence that goes on after a breath: the first part counts, and is not done twice', async (t) => {
  const b = await ready(t);
  await b.hear(['Turn it up', 200, 'a lot.'], { lag: 100 });
  assert.equal(presses(b, 'volumeup'), 10);
  await b.hear(['Turn it up', 200, 'to fifty.'], { lag: 100 });
  assert.ok(b.captions.at(-1).endsWith('volume at 50%'), b.captions.at(-1));
  await b.hear(['Scroll down', 200, 'a little.'], { lag: 100 });
  assert.equal(b.log.filter((l) => l === 'scroll').length, 1);
});

test('traps: beginnings that mean something else in the end are never acted on', async (t) => {
  const b = await ready(t);
  for (const [parts, wrong] of [
    [['Open Spotify', 200, 'settings.'], /focus|launch|open/], [['Close it', 200, 'no wait.'], /key|close/], [['Turn it up', 'side down.'], /volume/], [['Turn it', 200, 'up side down.'], /volume/],
    [['Shuffle my', 200, 'deck slides.'], /key/], [['Pause the music', 200, 'when the timer ends.'], /key/], [['Mute', 200, 'my microphone.'], /key/], [['Skip', 200, 'the meeting.'], /key/], [['Go back', 200, 'to the start of the document.'], /alt\+left/],
    [['Send it', 200, 'to Dana tomorrow.'], /key/], [['Delete it', 200, 'from my calendar.'], /key/], [['Close', 200, 'the tab with the news.'], /key ctrl\+w|key alt/],
  ]) for (const lag of [80, 240]) {
    await b.hear(parts, { lag, wait: 250 });
    assert.ok(!b.log.some((l) => wrong.test(l)), `${parts.join(' … ')} (${lag} ms): ${b.log.join(', ')}`);
    b.talk.stopEverything();
  }
});

test('words that trail far behind are waited for, by how long the voice was heard', async (t) => {
  const b = await ready(t);
  // "Turn it up." has arrived, with a full stop, and the rest is on its way.
  const { talk } = b, { stt } = talk;
  talk.speechStart();
  for (let i = 0; i < 32; i++) talk.audio(sound(true));
  stt.onEvent({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'x', delta: 'Turn it up.' });
  for (let i = 0; i < 8; i++) talk.audio(sound(false));
  await sleep(60);
  talk.speechEnd(true);
  await sleep(120);
  assert.equal(b.log.length, 0);
});

test('nothing is done early for a stranger, while a job runs, with a question open, or when everything has to be asked', async (t) => {
  const b = await ready(t, { used: false });
  assert.ok((await b.hear('Turn it up.', { lag: 60 })) > 400);
  const c = await ready(t, { approval: 'always' });
  await c.hear('Turn it up.', { lag: 60 });
  assert.equal(c.log.length, 0);
  c.talk.stopEverything();
  const d = await ready(t);
  d.script.push({ text: 'say On it.\n', ms: 60000 });
  d.talk.submit('format the letter nicely');
  await sleep(20);
  assert.ok((await utter(d.talk, 'Turn it up.', { lag: 60 }).then(() => d.log.length)) === 0);
  d.talk.stopEverything();
});

test('what was understood is on the bar before the turn is over, and leaves again when nothing comes of it', async (t) => {
  const b = await ready(t), seen = [];
  b.talk.on('state', (s) => seen.push([Date.now(), s.state, s.detail]));
  const marks = await utter(b.talk, 'Open Spotify.', { lag: 100 });
  const shown = seen.find(([, s]) => s === 'acting');
  assert.ok(shown && shown[0] < marks.over, 'shown early');
  await sleep(600);
  assert.equal(b.talk.state, 'ready');
  seen.length = 0;
  b.talk.speechStart();
  for (let i = 0; i < 27; i++) b.talk.audio(sound(true));
  b.talk.onPartial('Open Spotify.');
  for (let i = 0; i < 5; i++) b.talk.audio(sound(false));
  await sleep(60);
  assert.equal(b.talk.state, 'acting');
  b.talk.speechEnd(false);
  await sleep(1600);
  assert.equal(b.talk.state, 'ready');
});

test('the picture for the model is got ready while their words are still being written down', async (t) => {
  const b = await ready(t), did = [];
  b.screen.prepare = () => did.push('picture');
  b.agent.lookAtTabs = () => did.push('tabs');
  b.talk.speechStart();
  did.length = 0; // what he did when they began
  b.talk.speechEnd(false);
  assert.deepEqual(did, [], 'a cough');
  b.talk.speechStart();
  did.length = 0;
  b.talk.speechEnd(true);
  assert.deepEqual(did, ['picture', 'tabs']);
  b.script.push({ text: 'say On it.\n', ms: 60000 });
  b.talk.onFinal('format the letter nicely');
  await sleep(20);
  b.talk.speechStart();
  did.length = 0;
  b.talk.speechEnd(true);
  assert.deepEqual(did, [], 'at work he looks for himself');
  b.talk.stopEverything();
});
