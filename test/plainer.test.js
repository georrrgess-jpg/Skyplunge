'use strict';
// Said the long way round, two things in one breath, "and tomorrow?", "don't", "pardon?": what used to go to
// the model with a picture of the screen, or did the wrong thing. See src/main/plainer.js.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const { readings, pieces, onward, refused, pardon } = require('../src/main/plainer');
const { charge: power } = require('../src/main/system');
const { things } = require('../src/main/widgets/phrases');

const MODEL = /^(?:agent|question)$/;
const all = async (t, texts) => {
  const b = await everyone(t), out = [];
  for (const text of texts) {
    const got = await b.route(text, { wait: 30 });
    out.push(got);
    await sleep(420); // the card of a timer
  }
  return { b, out, list: () => b.on.tasks?.list?.items || b.tasks?.list?.items || [] };
};

test('what is wrapped around a request does not send it to the model', { timeout: 60000 }, async (t) => {
  for (const text of ['do us a favour and open youtube', 'bob mate can you stick the volume up a bit', "quickly open chrome for me I'm in a hurry", 'please you open youtube for me', 'I need chrome', 'make the volume more low', 'set a timer for ten minutes actually make it fifteen']) {
    const { out: [got] } = await all(t, [text]);
    assert.ok(!MODEL.test(got.who), `${text} => ${got.who}`);
  }
});

test('nothing is read into what is not a request, or is only half of one', () => {
  const known = (text) => readings(text);
  assert.ok(!known('I need word').some((r) => /^open/.test(r)));
  assert.ok(!known('I want signal').some((r) => /^open/.test(r)));
  assert.ok(!known('can I have it').some((r) => /^open/.test(r)));
  assert.deepEqual(known('close this', ).slice(-1), ['close this window']);
  assert.deepEqual(readings('close this', { browser: true }).slice(-1), ['close this tab']); // not all of their tabs
  // What hangs on something else is one request, and is not cut.
  for (const text of ['if it rains tell me and close the window', 'when the download is done open it and tell me', 'open chrome']) assert.deepEqual(pieces(text), [], text);
  assert.deepEqual(pieces('pause the music and set a timer for five minutes')[0], ['pause the music', 'set a timer for five minutes']);
});

test('two requests in one breath are both done, and told in one line', { timeout: 60000 }, async (t) => {
  const { b, out: [got] } = await all(t, ['set a timer for ten minutes and remind me to call mum tomorrow at five']);
  assert.ok(!got.all.some((w) => MODEL.test(w)), got.all.join('+'));
  const lines = b.captions?.filter((c) => c.kind === 'done') || [];
  if (lines.length) assert.match(lines.at(-1).text, /10 minutes.*call mum/i);
});

test('a job that takes a while is not torn from what follows it', { timeout: 60000 }, async (t) => {
  const { out: [got] } = await all(t, ['do my weekly invoice for Miller and then print it']);
  assert.ok(MODEL.test(got.who), got.who);
});

test('the last answer goes on', () => {
  const sum = { kind: 'sum', text: 'what is 15 percent of 80', answer: '12.' };
  assert.deepEqual(onward('times three', sum), ['12 times 3']);
  assert.deepEqual(onward('and plus ten', sum), ['12 plus 10']);
  assert.deepEqual(onward('open chrome', sum), []);
  assert.deepEqual(onward('and tomorrow', { kind: 'sky', place: 'Paris', when: 'now' }), ["what's the weather tomorrow in Paris"]);
  assert.deepEqual(onward('and in london', { kind: 'fact', text: 'what time is it in tokyo', answer: '' }), ['what time is it in london']);
  assert.deepEqual(onward('and until easter', { kind: 'fact', text: 'how many days until christmas', answer: '' }), ['how many days until easter']);
  assert.deepEqual(onward('and tomorrow', null), []);
});

test('what they do not want is not done, and does not take the model', { timeout: 60000 }, async (t) => {
  for (const text of ["don't set a timer", "I don't want a timer"]) {
    const { b } = await all(t, [text]);
    assert.equal(b.store?.items?.length || 0, 0, text);
  }
  assert.equal(refused("don't open chrome"), 'open chrome');
  for (const text of ["don't forget to buy milk", "don't let me forget the milk", "don't open links in edge any more", 'don’t worry about it', "don't use commas in the letter"]) assert.equal(refused(text), '', text);
});

test('"make" keeps an arrangement of windows only when it says so', () => {
  const { understand } = require('../src/main/spaces/phrases');
  const c = { find: () => null, recent: null };
  for (const text of ['make this window full screen', 'make the screen brighter', 'make this bigger']) assert.equal(understand(text, c), null, text);
  assert.equal(understand('make this my work setup', c)?.act, 'save');
  assert.equal(understand('save this as my work setup', c)?.act, 'save');
});

test('"cancel that" takes back the reminder they have just made', { timeout: 60000 }, async (t) => {
  const { out } = await all(t, ['remind me to call mum at 5', 'cancel that']);
  assert.match(out[1].said || '', /Deleted “Call mum”/);
});

test('"pardon?" gets the last line again', { timeout: 60000 }, async (t) => {
  const { out } = await all(t, ["what's 15 percent of 80", 'sorry, what did you say']);
  assert.equal(out[1].said, out[0].said);
  assert.ok(pardon('say that again please') && !pardon('say that to Dana') && !pardon('what did she say'));
});

test('a row without commas is several things, and what belongs together stays together', () => {
  assert.deepEqual(things('eggs butter and flour'), ['Eggs', 'Butter', 'Flour']);
  assert.deepEqual(things('milk eggs and bread'), ['Milk', 'Eggs', 'Bread']);
  assert.deepEqual(things('orange juice and olive oil'), ['Orange juice', 'Olive oil']);
  assert.deepEqual(things('chicken soup'), ['Chicken soup']);
});

test('what he says is put the way one would say it', { timeout: 60000 }, async (t) => {
  const { phrase } = require('../src/main/session');
  assert.equal(phrase(['Opened Discord', 'Opened Spotify']), 'Opened Discord and Spotify');
  assert.equal(phrase(['Switched to chrome', 'Moved it to the left']), 'Switched to Chrome and moved it to the left');
  assert.equal(phrase(['Searched youtube for “cats”']), 'Searched YouTube for “cats”');
  const { toYou } = require('../src/main/memory/facts');
  assert.equal(toYou("my sister's birthday is the 4th of march"), "your sister's birthday is the 4th of March");
  const { out } = await all(t, ['remind me to call mum at five no at six']);
  assert.match(out[0].said, /at 6 PM to call mum\.$/);
});

test('"another two minutes" is for the timer that runs', { timeout: 60000 }, async (t) => {
  const { out } = await all(t, ['set a timer for five minutes', 'another two minutes', 'cancel it']);
  assert.match(out[1].said, /7 minutes left/);
  assert.equal(out[2].said, 'Timer cancelled.');
  const { out: [none] } = await all(t, ['kill the timer']);
  assert.match(none.said, /no timer running/);
  const { out: more } = await all(t, ['cancel all my timers', 'clear the timers']);
  for (const x of more) assert.match(x.said, /no timer running/);
});

test('the battery, as Windows tells it', () => {
  const raw = (mains, flag, level, left) => { const b = Buffer.alloc(12); b[0] = mains; b[1] = flag; b[2] = level; b.writeInt32LE(left, 4); return b; };
  assert.deepEqual(power(raw(0, 1, 63, 7200)), { level: 63, charging: false, minutes: 120 });
  assert.deepEqual(power(raw(1, 8, 40, -1)), { level: 40, charging: true, minutes: 0 });
  assert.deepEqual(power(raw(1, 128, 255, -1)), { none: true });
  assert.equal(power(raw(1, 255, 255, -1)), null);
});
