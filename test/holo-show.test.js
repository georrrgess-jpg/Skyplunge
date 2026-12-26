'use strict';
// A hologram on its way to the page: built once, grown part by part, never begun again, and explained when that was asked for.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const holoPart = require('../src/main/parts/holo');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what, ms = 4000) => {
  for (const t0 = Date.now(); !fn(); await sleep(5)) assert.ok(Date.now() - t0 < ms, `${what} took too long`);
};
const LINES = ['about: It floats.', 'Body: ball 1 yellow - Hollow', 'Head: ball 0.6 at 0 1.4 0 yellow - Looks at you', 'nonsense', '(Eye): ball 0.1 at 0.3 1.5 0.5 black', 'Beak: cone 0.2 0.4 at 0 1.4 0.7 orange - Says nothing'];

/** The part with a pretend window, whose page keeps what it is told. @param slow it is not ready until ready() is called */
function bench(t, { mode = 'off', slow = false, board = null } = {}) {
  const heard = {}, sent = [], skills = [];
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isDestroyed: () => false, isVisible: () => true, getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1040 }) });
  for (const k of ['setAlwaysOnTop', 'setContentProtection', 'setIgnoreMouseEvents', 'setBounds', 'showInactive', 'hide', 'destroy']) win[k] = () => {};
  const speaker = Object.assign(new EventEmitter(), { said: [], stops: 0, playing: false, rest: 0, mode: () => mode, left: () => speaker.rest, say: (x) => speaker.said.push(x), stop: () => (speaker.stops++, speaker.emit('silence')) });
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s) });
  const agent = Object.assign(new EventEmitter(), { running: false, wish: '', remember() {}, lore: [] });
  const input = Object.assign(new EventEmitter(), { listWindows: () => [] });
  const ready = () => heard['holo:ready']();
  const api = holoPart({
    app: { getPath: () => '' }, screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, settings: { view: () => ({}) }, input, agent, talk, speaker, FLOATING: {}, eyes: { current: () => ({ workArea: win.getBounds() }) }, windows: () => ({}), parts: { canvas: board },
    makeWindow: () => (slow || setImmediate(ready), win), send: (w, channel, data) => sent.push({ channel, data: structuredClone(data) }), listen: (_, channel, fn) => (heard[channel] = fn),
  });
  t.after(() => (talk.emit('stopped'), api.close()));
  const of = (name) => sent.filter((s) => s.channel === `holo:${name}`).map((s) => s.data);
  /** What stands on the page after all that it was told */
  const page = () => sent.reduce((parts, { channel, data }) => (channel === 'holo:show' || channel === 'holo:swap' ? [...data.parts] : channel === 'holo:close' ? [] : data?.part ? [...parts, data.part] : parts), []).map((p) => p.name);
  const write = async (title, lines = LINES, end = true) => {
    api.start(title);
    for (const l of lines) api.add(l), await sleep(2);
    if (end) api.finish();
    await sleep(5);
  };
  return { api, agent, talk, speaker, sent, of, page, write, ready, heard, say: (text) => skills[0].match(text), picks: () => of('do').filter((d) => d.do === 'pick' && d.value).map((d) => d.value) };
}

test('one that is being written comes up once, and grows', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck');
  assert.equal(b.of('show').length, 1);
  assert.equal(b.of('swap').length, 0);
  assert.deepEqual(b.page(), ['Body', 'Head', 'Eye', 'Beak']);
  assert.equal(b.of('more').filter((m) => m.done).length, 1);
  assert.equal(b.of('more').at(-1).model.about, 'It floats.');
});

test('parts written while the window is still opening are there once each', async (t) => {
  const b = bench(t, { slow: true });
  await b.write('Rubber duck', LINES.slice(0, 4), false);
  assert.deepEqual(b.sent, []);
  b.ready();
  await sleep(5);
  b.api.add(LINES[4]);
  b.api.add(LINES[5]);
  b.api.finish();
  await sleep(5);
  assert.equal(b.of('show').length, 1);
  assert.deepEqual(b.page(), ['Body', 'Head', 'Eye', 'Beak']);
});

test('all written before the window is open, it is whole at once', async (t) => {
  const b = bench(t, { slow: true });
  await b.write('Rubber duck');
  b.ready();
  await sleep(5);
  assert.equal(b.of('show').length, 1);
  assert.deepEqual(b.page(), ['Body', 'Head', 'Eye', 'Beak']);
  assert.equal(b.of('show')[0].writing, false);
});

test('closed while it is being written, it does not come back', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck', LINES.slice(0, 3), false);
  b.api.close();
  LINES.slice(3).forEach((l) => b.api.add(l));
  b.api.finish();
  await sleep(5);
  assert.equal(b.of('show').length, 1);
  assert.equal(b.api.current(), null);
});

test('written a second time, the first stays until the new one is whole, and then gives way in one go', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck', LINES.slice(0, 3), false); // the reply broke off here
  await b.write('Rubber duck', LINES, false);
  assert.deepEqual(b.page(), ['Body', 'Head']);
  b.api.finish();
  await sleep(5);
  assert.equal(b.of('show').length, 1);
  assert.equal(b.of('swap').length, 1);
  assert.deepEqual(b.page(), ['Body', 'Head', 'Eye', 'Beak']);
  assert.equal(b.api.current().writing, false);
});

test('a second time that comes to nothing leaves the first one whole', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck', LINES.slice(0, 3), false);
  b.api.start('Rubber duck');
  assert.throws(() => b.api.finish());
  await sleep(5);
  assert.equal(b.api.current().writing, false);
  assert.equal(b.of('more').filter((m) => m.done).length, 1);
});

test('what goes round a part that is named only later is put right at the end', async (t) => {
  const b = bench(t);
  await b.write('Pair', ['Moon: ball 0.2 at 3 0 0 orbits Home 5s', 'Home: ball 1']);
  assert.equal(b.of('show').length, 1);
  assert.equal(b.of('swap').length, 1);
  assert.equal(b.of('swap')[0].parts[0].orbit.of, b.of('swap')[0].parts[1].id);
});

test('asked for again, one that stands there is only turned to the front', async (t) => {
  const b = bench(t);
  await b.say('show me a hologram of the Earth').run();
  await b.say('show me a hologram of the Earth').run();
  assert.equal(b.of('show').length, 1);
  assert.ok(b.of('do').some((d) => d.do === 'reset'));
});

test('to be explained in 3D, one that he knows comes up and is told part by part', async (t) => {
  const b = bench(t, { mode: 'natural' });
  const told = await b.say('Explain how a volcano works in 3D').run();
  assert.equal(told.answer, '', 'the tour says it, and nothing else speaks over it');
  assert.deepEqual(b.speaker.said, [b.api.current().about]);
  b.speaker.playing = true;
  await sleep(200);
  b.speaker.playing = false; // the sound stops for a moment, with more of it to come
  b.speaker.rest = 3000;
  await sleep(900);
  assert.equal(b.speaker.said.length, 1, 'a gap is not the end');
  b.speaker.rest = 0;
  await until(() => b.speaker.said.length === 2, 'the first part');
  assert.equal(b.picks().length, 1);
  assert.ok(b.speaker.said[1].startsWith(b.api.state().picked || b.api.current().parts.find((p) => p.id === b.picks()[0]).name));
});

test('one that was built because they wanted it explained is told when the job is over, and only then', async (t) => {
  const b = bench(t, { mode: 'natural' });
  b.agent.wish = 'Give me a 3D explanation of a rubber duck';
  await b.write('Rubber duck');
  await sleep(500);
  assert.deepEqual(b.speaker.said, []);
  b.agent.emit('finished');
  await until(() => b.speaker.said.length === 1, 'its voice');
  assert.equal(b.speaker.said[0], 'It floats.');
  b.talk.emit('stopped');
  // Only wanted to be seen, it is not talked about.
  b.agent.wish = 'Show me a hologram of a cat';
  await b.write('Cat');
  b.agent.emit('finished');
  await sleep(600);
  assert.equal(b.speaker.said.length, 1);
});

test('stopped meanwhile, it does not begin to talk', async (t) => {
  const b = bench(t, { mode: 'natural' });
  b.agent.wish = 'explain a rubber duck in 3D';
  await b.write('Rubber duck');
  b.talk.epoch++;
  b.agent.emit('finished');
  await sleep(600);
  assert.deepEqual(b.speaker.said, []);
});

test('a cough in the middle is not the end of it, a new request is; next and back go through it', async (t) => {
  const b = bench(t, { mode: 'natural' });
  await b.write('Rubber duck');
  assert.ok(b.api.tour());
  await b.say('next').run();
  assert.match(b.speaker.said.at(-1), /^Body/);
  await b.say('next').run();
  assert.match(b.speaker.said.at(-1), /^Head/);
  await b.say('go back').run();
  assert.match(b.speaker.said.at(-1), /^Body/);
  const n = b.speaker.said.length;
  b.speaker.emit('silence');
  assert.equal(b.api.state().touring, false);
  await until(() => b.speaker.said.length === n + 1, 'going on', 4000);
  assert.match(b.speaker.said.at(-1), /^Body/);
  b.speaker.emit('silence');
  b.talk.request++;
  await sleep(2900);
  assert.equal(b.speaker.said.length, n + 1);
});

test('moved or made larger while it is explained, he goes on explaining, and the part stays lit', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck');
  b.api.tour();
  await until(() => b.picks().length, 'the first part');
  for (const step of [{ act: 'size', value: 1.25 }, { act: 'place', value: 'left' }, { act: 'zoom', value: 1.4 }, { act: 'names', value: false }]) {
    b.api.act(step);
    assert.equal(b.api.state().touring, true, step.act);
  }
  assert.equal(b.of('do').filter((d) => d.do === 'pick' && !d.value).length, 0);
  b.api.act({ act: 'apart', value: 1 });
  assert.equal(b.api.state().touring, false, 'taken apart it is another thing to look at');
});

test('written once more it stays apart as they had it, and a part of it can come to the front', async (t) => {
  const b = bench(t);
  await b.write('Rubber duck');
  b.api.act({ act: 'apart', value: 1 });
  await b.write('Rubber duck', [...LINES, 'Tail: cone 0.2 0.3 at 0 0.2 -1 yellow - Up']);
  assert.equal(b.of('swap').at(-1).keep.apart, 1);
  assert.equal(b.api.state().apart, 1);
  assert.equal(b.api.bring('the tail'), 'Tail');
  assert.equal(b.of('do').at(-1).do, 'front');
  assert.equal(b.api.bring('wheel'), null);
  assert.equal(b.api.bring(''), '');
});

test('it does not stand in front of an explanation on the board', async (t) => {
  const closed = [], b = bench(t, { board: { current: () => ({ id: 'explain1' }), close: (id) => closed.push(id), attention: () => ({}) } });
  b.agent.explainer = { now: () => ({ id: 'explain1' }) };
  await b.say('show me a hologram of the Earth').run();
  assert.deepEqual(closed, ['explain1']);
});
