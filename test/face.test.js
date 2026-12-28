'use strict';
// What Bob's face shows: which activity for which request and command, that it never flickers, and that every one of
// them can be drawn at every size without costing more than a face may.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { rig, sleep } = require('./rig');
const { Doing, fromWords, fromOp, fromLabel, fromPlace, HOLD_MS, GLIMPSE_MS } = require('../src/main/doing');
const load = (f) => import(pathToFileURL(path.join(__dirname, '../src/renderer', f)).href);

// ------------------------------------------------------------------ which ---
const SAID = {
  maths: ['what’s 15 percent of 80', 'hey bob what is 12 times 14', 'help me with my math homework', 'can you solve this equation for me', 'convert 5 miles to kilometers', 'explain this math problem to me'],
  write: ['write me an essay about the civil war', 'finish my assignment for english', 'can you fill out this worksheet', 'make this sound more professional'],
  read: ['read this article to me', 'summarize this page'], search: ['look up how old the pyramids are', 'compare three good laptops', 'google what time the game starts'],
  code: ['write a python script that renames files', 'help me with my arduino project', 'fix the bug in line 40'], mail: ['send an email to my teacher', 'check my inbox', 'do i have any new mail'],
  calendar: ['what’s on my calendar tomorrow', 'am i free on friday'], remind: ['remind me to take out the trash at 8', 'don’t let me forget to call mom'], timer: ['set a timer for 10 minutes', 'start a stopwatch', 'let me know when 25 minutes are up'],
  music: ['play some music', 'throw on some jazz', 'skip this song'], sound: ['turn the volume down', 'its too loud turn it down'], draw: ['draw me a cat'], chart: ['make a flowchart of the water cycle'],
  look: ['what’s on my screen', 'what does this error mean'], windows: ['put chrome and word side by side', 'move this window to my other monitor', 'swap these two windows'], open: ['open youtube', 'open up google chrome'],
  files: ['tidy my downloads folder', 'find the pdf i downloaded yesterday'], shop: ['find the cheapest ps5', 'order more printer paper'], weather: ['will it rain tomorrow', 'do i need a jacket today'], remember: ['remember that my locker code is 4412', 'keep that in mind'],
  teach: ['explain how photosynthesis works', 'show me how to crop a picture'], photo: ['take a screenshot'], translate: ['translate this to spanish'], list: ['make a shopping list'], undo: ['undo that'], score: ['who won the lakers game'], build: ['show me a 3d model of the heart'],
  '': ['hey bob', 'never mind', 'yeah go ahead', 'click the blue button', 'who was the third president', 'no the other one', 'close that', 'i’m bored'],
};
test('the words of a request tell what it is about, and nothing is made up when they do not', () => {
  for (const [name, list] of Object.entries(SAID)) for (const text of list) assert.equal(fromWords(text), name, text);
});

test('commands, labels and programs speak for themselves', () => {
  for (const [cmd, name] of [[{ op: 'mail', act: 'list' }, 'mail'], [{ op: 'fill', text: 'a' }, 'maths'], [{ op: 'type', text: 'cats' }, ''], [{ op: 'type', text: 'The war began in the spring of 1861.' }, 'write'], [{ op: 'click', x: 1, y: 1 }, ''], [{ op: 'widget', how: 'timer' }, 'timer'], [{ op: 'widget', how: 'list' }, 'list'], [{ op: 'open', target: 'https://www.google.com/search?q=cats' }, 'search'], [{ op: 'open', target: 'Spotify' }, 'open'], [null, '']]) assert.equal(fromOp(cmd), name, JSON.stringify(cmd));
  for (const [label, name] of [['Playing Thriller', 'music'], ['Checking the weather', 'weather'], ['Waiting for the internet', 'wait'], ['Drawing a cat', 'draw'], ['Reading a mail', 'read'], ['Taking it back', 'undo'], ['On it', ''], ['Thinking', ''], ['', '']]) assert.equal(fromLabel(label), name, label);
  for (const [w, name] of [[{ exe: 'WINWORD.EXE', title: 'Essay - Word' }, 'write'], [{ exe: 'code', title: 'app.js' }, 'code'], [{ exe: 'chrome', title: 'Inbox (3) - Gmail - Google Chrome' }, 'mail'], [{ exe: 'chrome', title: 'amazon prices - Google Search - Google Chrome' }, 'search'], [{ exe: 'chrome', title: 'Lakers history - Google Chrome' }, ''], [null, '']]) assert.equal(fromPlace(w), name, w?.title);
});

test('there is a face for everything that can be decided', async () => {
  const { ACTS } = await load('bob-acts.js');
  for (const name of [...Object.keys(SAID).filter(Boolean), 'wait', 'stuck', 'long', 'cheer', 'proud', 'sorry', 'confused', 'laugh', 'surprise', 'curious']) assert.ok(ACTS[name], name);
});

// ------------------------------------------------------------------- when ---
/** A clock that only moves when told, and what was shown on it */
function desk({ front = null, stuck = 0 } = {}) {
  let now = 1000, timers = [];
  const at = { front, stuck }, seen = [];
  const d = new Doing({ front: () => at.front, stuck: () => at.stuck, now: () => now, setTimer: (f, ms) => { const t = { f, at: now + ms }; timers.push(t); return t; }, clearTimer: (t) => (timers = timers.filter((x) => x !== t)) });
  d.on('show', (w) => seen.push({ at: now, name: w?.name || '', ...w }));
  const wait = (ms) => {
    for (const end = now + ms; ;) {
      const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) return void (now = end);
      timers = timers.filter((t) => t !== next);
      now = next.at;
      next.f();
    }
  };
  return { d, at, seen, wait, names: () => seen.map((s) => s.name), waiting: () => timers.length };
}
const think = { state: 'thinking', detail: '' }, act = (detail) => ({ state: 'acting', detail });

test('a sum that is solved at once still shows him at it, with the answer', () => {
  const { d, seen, wait, waiting } = desk();
  d.asked('what is 12 times 14');
  d.caption({ kind: 'done', text: '168.', mood: 'happy' });
  d.state({ state: 'ready' });
  assert.deepEqual(seen.map((s) => [s.name, s.answer]), [['maths', '168']]);
  wait(5000);
  assert.deepEqual([seen.at(-1).name, waiting()], ['', 0], 'and then he is himself, with no clock left running');
});

test('what he really does counts for more than the words', () => {
  const { d, at, names, wait } = desk();
  d.asked('write my essay about bees');
  d.begin({ text: 'write my essay about bees' });
  d.state(think);
  assert.deepEqual(names(), ['write']);
  wait(3000);
  d.op({ op: 'mail', act: 'read' });
  d.state(act('Reading a mail'));
  assert.equal(names().at(-1), 'mail');
  wait(3000);
  at.front = { exe: 'code', title: 'bees.py' };
  d.op({ op: 'click' });
  d.state(act('Clicking Run'));
  wait(1000);
  assert.equal(names().at(-1), 'code', 'and the program in front for more than what was asked');
});

test('what is in front before he has done anything is only what they were at', () => {
  const { d, names, wait } = desk({ front: { exe: 'winword', title: 'Essay - Word' } });
  d.asked('compare three good laptops for me');
  d.state(think);
  wait(4000);
  assert.deepEqual(names(), ['search']);
});

test('it does not flicker, however fast the steps follow each other', () => {
  const { d, seen, wait } = desk();
  d.asked('find out about bees and mail it to Ana');
  d.begin({ text: 'find out about bees and mail it to Ana' });
  const steps = [{ op: 'browse' }, { op: 'read' }, { op: 'click' }, { op: 'mail', act: 'draft' }, { op: 'key' }, { op: 'write', text: 'x' }, { op: 'open', target: 'Chrome' }, { op: 'scroll' }];
  for (let i = 0; i < 200; i++) {
    d.state(think);
    wait(60);
    d.op(steps[(i * 7) % steps.length]);
    d.state(act('Going on'));
    wait(90);
  }
  assert.ok(seen.length > 3, 'something is to be seen');
  for (let i = 1; i < seen.length; i++) if (seen[i].name !== seen[i - 1].name) assert.ok(seen[i].at - seen[i - 1].at >= HOLD_MS, `${seen[i - 1].name} was up for ${seen[i].at - seen[i - 1].at} ms`);
  assert.ok(seen.every((s) => s.name), 'nor does he forget in between what he is at');
});

test('a page that takes long, and a way that does not work', () => {
  const { d, at, names, wait } = desk();
  d.asked('open my school site');
  d.state(act('Opening school'));
  wait(2000);
  d.op({ op: 'wait' });
  wait(600);
  assert.ok(!names().includes('wait'), 'a short wait is not worth a face');
  wait(1500);
  assert.equal(names().at(-1), 'wait');
  at.stuck = 2;
  wait(1500);
  d.state(think);
  assert.equal(names().at(-1), 'stuck');
  at.stuck = 0;
  wait(1600);
  d.op({ op: 'write', text: 'x' });
  assert.equal(names().at(-1), 'write', 'and out of it again');
});

test('a long job shows how far it is, ties the band on, and ends in a cheer', () => {
  const { d, seen, wait } = desk();
  d.asked('finish my assignment');
  d.begin({ text: 'finish my assignment' });
  d.state(think);
  d.stages({ steps: ['a', 'b', 'c'], at: 1 });
  assert.deepEqual([seen.at(-1).at, seen.at(-1).of], [1, 3]);
  wait(46e3);
  d.stages({ steps: ['a', 'b', 'c'], at: 2 });
  assert.deepEqual([seen.at(-1).name, seen.at(-1).long, seen.at(-1).at], ['write', true, 2]);
  d.caption({ kind: 'done', text: 'It is all filled in.' });
  assert.equal(seen.at(-1).name, 'cheer');
  assert.equal(seen.at(-1).of, undefined, 'the ring has gone');
  d.stages(null);
  d.state({ state: 'ready' });
  wait(6000);
  assert.equal(seen.at(-1).name, '');
});

test('how it went, and what was said, show in his face', () => {
  for (const [asked, said, name] of [['tell me a joke', 'Why did the chicken cross?', 'laugh'], ['you’re amazing bob', 'Happy to help!', 'proud'], ['guess what i won', 'Congratulations!', 'surprise'], ['do you ever dream', 'Of tidy desktops.', 'curious'], ['open the thing', 'Sorry, I couldn’t find that.', 'sorry'], ['blorp the fizz', 'I didn’t quite catch that.', 'confused'], ['who was the third president', 'Thomas Jefferson.', '']]) {
    const { d, seen } = desk();
    d.asked(asked);
    d.caption({ kind: 'done', text: said });
    assert.equal(seen.at(-1)?.name || '', name, asked);
  }
  const { d, seen } = desk();
  d.asked('what’s the weather');
  d.caption({ kind: 'done', text: 'It’s 2 degrees and snowy.', card: { type: 'weather', icon: 'snow' } });
  assert.deepEqual([seen.at(-1).name, seen.at(-1).kind], ['weather', 'snow']);
  assert.ok(GLIMPSE_MS < 4000);
});

test('asleep he does nothing, and nothing is left running', () => {
  const { d, seen, wait, waiting } = desk();
  d.asked('play some music');
  d.state(act('Playing Thriller'));
  d.state({ state: 'off' });
  assert.equal(seen.at(-1).name, '');
  assert.equal(waiting(), 0);
  wait(9000);
  assert.equal(seen.at(-1).name, '');
});

test('it hears the real agent and session', async (t) => {
  const b = rig(t), shown = [];
  require('../src/main/parts/doing')({ agent: b.agent, talk: b.talk, input: b.input, home: { tell: (_page, d) => shown.push(d.doing?.name || '') }, windows: () => ({}), send() {} });
  await b.talk.start({ voice: false });
  await b.talk.submit('what is 6 times 7');
  assert.deepEqual(shown, ['maths']);
  b.script.push({ text: 'mail list\ndone All read.\n' });
  b.talk.submit('see if Dana answered my email');
  await b.idle();
  await sleep(10);
  assert.ok(shown.includes('mail'), shown.join());
});

// -------------------------------------------------------------------- how ---
/** A canvas that counts what is painted, and a clock */
function stage({ calm = false } = {}) {
  let now = 1000, asked = [], timers = [];
  const count = { clears: 0, calls: 0 };
  const canvas = (seen) => {
    const ctx = new Proxy({}, {
      get: (o, k) => (k in o ? o[k] : /^create/.test(k) ? () => ({ addColorStop(at, c) { assert.ok(at >= 0 && at <= 1); assert.doesNotMatch(c, /NaN|undefined/); } }) : k === 'measureText' ? () => ({ width: 100 }) : (...a) => {
        if (seen) count[k === 'clearRect' ? 'clears' : 'calls']++;
        if (k === 'fillText') (count.words ||= []).push(a[0]);
        for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)} got ${v}`);
        if (k === 'arc') assert.ok(a[2] >= 0, 'a circle has a size');
        if (k === 'ellipse') assert.ok(a[2] >= 0 && a[3] >= 0, 'an ellipse has a size');
      }),
      set: (o, k, v) => ((o[k] = v), typeof v === 'string' && assert.doesNotMatch(v, /NaN|undefined/), true),
    });
    return { width: 1, height: 1, style: {}, getContext: () => ctx };
  };
  const real = Object.fromEntries(['setTimeout', 'clearTimeout', 'performance', 'window', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'OffscreenCanvas'].map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: { devicePixelRatio: 1 }, matchMedia: () => ({ matches: calm }), performance: { now: () => now },
    requestAnimationFrame: (f) => (asked.push(f), asked.length), cancelAnimationFrame: () => (asked = []),
    OffscreenCanvas: class { constructor() { Object.assign(this, canvas(false)); } }, setTimeout: (f, ms) => timers.push({ f, at: now + ms }), clearTimeout: () => (timers = []),
  });
  const run = (seconds) => {
    let frames = 0;
    for (const end = now + seconds * 1000; now < end;) {
      now += 1000 / 60;
      const due = timers.filter((x) => x.at <= now);
      timers = timers.filter((x) => x.at > now);
      due.forEach((x) => x.f());
      const list = asked;
      asked = [];
      list.forEach((f) => (frames++, f(now)));
    }
    return frames;
  };
  return { canvas: () => canvas(true), count, run, done: () => Object.assign(globalThis, real) };
}

test('his calendar shows today and the days after it, never a day this month has not', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js'), b = new Bob(s.canvas(), { size: 84 }), now = new Date();
  b.setState('acting');
  b.setDoing({ name: 'calendar', at: 2, of: 5, long: true });
  s.run(9);
  b.stop();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), days = [0, 1, 2, 3].map((i) => String(((now.getDate() - 1 + i) % last) + 1));
  const seen = [...new Set(s.count.words)].filter((w) => /^\d+$/.test(w));
  assert.equal(seen[0], days[0]);
  assert.ok(seen.length > 1, 'the leaf is turned');
  assert.deepEqual(seen.filter((d) => !days.includes(d)), []);
});

test('every activity can be drawn at every size, comes and goes, and melts into the next', async (t) => {
  const s = stage();
  t.after(s.done);
  const [{ Bob }, { ACTS }] = await Promise.all([load('bob.js'), load('bob-acts.js')]);
  for (const size of [20, 40, 84, 300]) {
    const b = new Bob(s.canvas(), { size });
    b.setState('acting');
    for (const name of Object.keys(ACTS)) for (const more of name === 'weather' ? ['clear', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm'].map((kind) => ({ kind, night: size === 84 })) : name === 'maths' ? [{}, { answer: '1,048,576' }] : [{}]) {
      b.setDoing({ name, ...more, at: 2, of: 5, long: true });
      s.run(size === 84 ? 3.5 : 0.4);
      b.setDoing({ name, ...more, at: 3, of: 5, long: true });
      s.run(0.1);
    }
    b.setDoing({ name: 'no such thing' });
    s.run(1);
    b.setDoing(null);
    b.setState('ready');
    s.run(2);
    assert.equal(b.things.size, 0, 'nothing is left lying about');
    b.stop();
  }
});

test('at work he is drawn thirty times a second, whatever he has in his hands, and with few strokes', async (t) => {
  const s = stage();
  t.after(s.done);
  const [{ Bob }, { ACTS }] = await Promise.all([load('bob.js'), load('bob-acts.js')]);
  const b = new Bob(s.canvas(), { size: 84 });
  b.setState('acting');
  for (const name of Object.keys(ACTS).filter((n) => !['cheer', 'proud'].includes(n))) {
    b.setDoing({ name });
    s.run(2);
    s.count.clears = s.count.calls = 0;
    s.run(2);
    assert.ok(s.count.clears > 50 && s.count.clears < 66, `${name}: ${s.count.clears / 2} a second`);
    assert.ok(s.count.calls / s.count.clears < 700, `${name}: ${Math.round(s.count.calls / s.count.clears)} calls a picture`);
  }
});

test('it shows over neither a question nor somebody who speaks, and not for ever', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js');
  const b = new Bob(s.canvas(), { size: 84 });
  b.setState('acting');
  b.setDoing({ name: 'write' });
  assert.equal(b.act, 'write');
  for (const state of ['asking', 'hearing', 'error', 'off']) {
    b.setState(state);
    assert.equal(b.act, '', state);
  }
  b.setState('hearing');
  s.run(5);
  assert.equal(b.act, 'listen', 'somebody who talks for long has his whole ear');
  b.setState('ready');
  b.setDoing({ name: 'music' });
  s.run(14);
  assert.equal(b.act, '', 'with nothing going on it ends by itself');
});

test('patient, about to start, and several jobs at once have different expressions without hiding an approval', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js');
  const b = new Bob(s.canvas(), { size: 84 });
  const faces = new Set();
  for (const [state, mood] of [['yielding', 'patient'], ['soon', 'poised'], ['acting', 'busy'], ['asking', 'asking'], ['off', 'asleep']]) {
    b.setState(state, true);
    s.run(1);
    assert.equal(b.mood, mood);
    faces.add(JSON.stringify(b.target()));
  }
  assert.equal(faces.size, 5);
  b.setState('acting', false);
  assert.equal(b.mood, 'acting');
  b.stop();
});

test('with reduced motion he holds the thing still', async (t) => {
  const s = stage({ calm: true });
  t.after(s.done);
  const [{ Bob }, { ACTS }] = await Promise.all([load('bob.js'), load('bob-acts.js')]);
  const b = new Bob(s.canvas(), { size: 84 });
  b.setState('acting');
  for (const name of Object.keys(ACTS)) {
    b.setDoing({ name });
    s.run(1);
    assert.equal(s.run(10), 0, name);
    assert.ok(b.things.has(name), `${name} is there`);
    assert.equal(b.sparks.length, 0);
  }
});

test('left alone he tires, and still hardly needs a picture', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js');
  const b = new Bob(s.canvas(), { size: 84 });
  b.setState('ready');
  s.run(5 * 60);
  assert.ok(b.tired);
  const minutes = 15; // what he does comes by chance, so two minutes may have more of it than most
  const frames = s.run(minutes * 60);
  assert.ok(frames > 20 && frames < minutes * 3600 * 0.2, `${frames} of ${minutes * 3600}`);
  b.level = 0.5;
  assert.ok(!b.tired, 'a voice, and he is there');
  b.level = 0;
});

test('his small habits never come twice in a row', async () => {
  const { whimFor, WHIMS } = await load('bob-acts.js');
  for (const mood of ['awake', 'tired']) {
    let last = [];
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const w = whimFor(((i * 0.618) % 1), last, mood);
      assert.ok(!last.includes(w.name));
      last = [w.name, ...last].slice(0, 3);
      seen.add(w.name);
    }
    assert.ok(seen.size >= 6, `${mood}: ${[...seen]}`);
  }
  assert.ok(WHIMS.length > 10);
});

test('a held smile can sleep between pictures, then releases on time even if the pointer intervenes', async (t) => {
  const s = stage();
  t.after(s.done);
  const [{ Bob }, { WHIMS }] = await Promise.all([load('bob.js'), load('bob-acts.js')]);
  const b = new Bob(s.canvas(), { size: 84 });
  const smile = WHIMS.find((w) => w.name === 'smile');
  b.fancy = { ...smile, left: smile.time };
  b.nextBlink = 8;
  s.run(0.85);
  assert.ok(b.now.arc > 0.99);
  assert.equal(s.run(0.6), 0);
  b.lookAt(0.8, -0.5);
  s.run(0.55);
  assert.equal(b.fancy, null);
  s.run(0.7);
  assert.ok(Math.abs(b.now.arc) < 0.01);
  b.stop();
});

test('the wandering light keeps an idle pace and gives the pointer his attention immediately', async (t) => {
  const s = stage();
  t.after(s.done);
  const [{ Bob }, { WHIMS }] = await Promise.all([load('bob.js'), load('bob-acts.js')]);
  const b = new Bob(s.canvas(), { size: 84 });
  const glow = WHIMS.find((w) => w.name === 'glow');
  b.fancy = { ...glow, left: glow.time };
  b.nextBlink = 8;
  const callbacks = s.run(1);
  assert.ok(callbacks > 20 && callbacks < 36, `${callbacks} animation requests in a second`);
  assert.ok(b.turn > 0.9 && b.eye.x < -0.3);
  b.lookAt(0.85, -0.1);
  assert.equal(b.fancy, null);
  s.run(0.65);
  assert.ok(b.eye.x > 0.8);
  assert.equal(s.run(0.5), 0);
  b.stop();
});

test('a steady level settles, and sleep drops stale sound until he wakes', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js');
  const b = new Bob(s.canvas(), { size: 84 });
  b.nextBlink = 8;
  b.level = 0.22;
  s.run(0.5);
  assert.ok(b.smoothLevel > 0.2);
  for (let i = 0; i < 60; i++) {
    b.level = 0.22;
    assert.equal(s.run(1 / 60), 0);
  }
  b.setState('off');
  s.run(2);
  assert.ok(b.now.moon > 0.99);
  b.level = 0.9;
  b.speaking = true;
  assert.equal(s.run(60), 0);
  assert.equal(b.level, 0);
  b.setState('muted');
  s.run(0.08);
  assert.ok(b.now.moon > 0 && b.now.moon < 1, 'the moon fades as he opens his eyes');
  s.run(1);
  assert.ok(Math.abs(b.now.moon) < 0.01 && b.now.rest > 0.8);
  b.stop();
});

test('reducing motion mid-celebration cancels the movement, even with voice and pointer events', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Bob } = await load('bob.js');
  const b = new Bob(s.canvas(), { size: 84 });
  b.setState('acting');
  b.setDoing({ name: 'cheer' });
  assert.ok(s.run(0.15) <= 10, 'the burst did not start another animation loop');
  assert.ok(b.sparks.length);
  b.calm = { matches: true };
  s.run(0.1);
  assert.equal(b.sparks.length, 0);
  assert.equal(b.things.get('cheer').v, 0);
  assert.equal(b.bounce, 0);
  b.setState('hearing');
  b.speaking = true;
  s.run(0.1);
  b.level = 0.8;
  b.lookAt(-0.9, 0.8);
  assert.equal(s.run(60), 0);
  assert.equal(b.smoothLevel, 0);
  b.stop();
});
