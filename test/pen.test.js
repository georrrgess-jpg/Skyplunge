'use strict';
// Typing like a person: what stands there in the end is the text, whatever happens on the way.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { plan, EVERY } = require('../src/main/pen/slips');
const { strokes, handOf } = require('../src/main/pen/layout');
const { Pen, minutes } = require('../src/main/pen/pen');
const { steering } = require('../src/main/pen/steer');
const { rig, sleep } = require('./rig');

const dice = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const TEXT = 'We moved into the house on Fern Street in March, before the heating worked. My sister thought it was a mistake, and for about a week she was right: “never again,” she said (twice). Then spring came from the south, and the garden turned out to be better than the kitchen. It’s 3,200 square feet; mail me at ann@example.com or see https://example.com/a_b. ¿Qué tal? 👩‍👩‍👧 done.\nNow their dog sleeps there, quite happy with it.';
/** What a program shows. One that corrects words does so as soon as a word is over. */
function carry(steps, corrects = false) {
  const out = [];
  for (const s of steps) {
    if (s.back) out.pop();
    else {
      if (corrects && /[\s.,;:!?)]/.test(s.put)) {
        const word = /[A-Za-z]+$/.exec(out.join(''))?.[0];
        if (word && !TEXT.includes(word) && !/^(?:form|if|in|it|quiet|then|there|of|not|or)$/.test(word)) out.push('!!');
      }
      out.push(s.put);
    }
  }
  return out.join('');
}

test('whatever slips there are, the text is right in the end, and no wrong word is ever left standing', () => {
  let slips = 0, late = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const steps = plan(TEXT, { random: dice(seed * 7919) });
    assert.equal(carry(steps), TEXT, `seed ${seed}`);
    assert.equal(carry(steps, true), TEXT, `a program that corrects words, seed ${seed}`);
    for (let i = 1; i < steps.length; i++) if (steps[i].back && !steps[i - 1].back) {
      slips++;
      if (steps[i - 1].put && steps.slice(Math.max(0, i - 6), i).some((s) => s.put === ' ')) late++;
    }
  }
  const words = TEXT.split(/\s+/).length * 400;
  assert.ok(words / slips > EVERY.natural * 0.7 && words / slips < EVERY.natural * 2.2, `one in ${words / slips} words`);
  assert.ok(late > 0, 'some are seen a word later');
  assert.ok(!plan(TEXT, { slips: 'none' }).some((s) => s.back));
});

test('it takes as long as a person takes, in an uneven rhythm', () => {
  for (const speed of [42, 62, 95]) {
    const steps = plan(TEXT, { speed, random: dice(5) }), ms = steps.reduce((n, s) => n + s.wait, 0), wpm = Array.from(TEXT).length / 5 / (ms / 60e3);
    assert.ok(Math.abs(wpm - speed) < speed * 0.06, `${wpm} for ${speed}`);
    const w = steps.map((s) => s.wait).sort((a, b) => a - b);
    assert.ok(w[Math.floor(w.length * 0.95)] > w[Math.floor(w.length * 0.2)] * 2, 'not a metronome');
    assert.ok(w[0] >= 24 && w.at(-1) < 9000);
  }
  assert.deepEqual([minutes(30e3), minutes(70e3), minutes(200e3)], ['under a minute', 'about a minute', 'about 3 minutes']);
});

const short = (list) => list.map((s) => s.text ?? (s.keys ? `<${s.keys.join('+')}>` : `[${s.paste}]`)).join('');
const DOC = '# Plan\nWe **start** now.\n\nThen we *rest*.\n- one\n  - deeper\n- two\n1. first\n2. second\n| a | b |\n|---|---|\n| 1 | 2 |\nEnd.';

test('headings, bold words and lists are made with the keys of the program', () => {
  assert.equal(short(strokes(DOC, handOf('gdocs'))),
    '<ctrl+alt+1>Plan<enter>We <ctrl+b>start<ctrl+b> now.<enter><enter>Then we <ctrl+i>rest<ctrl+i>.<enter><ctrl+shift+8>one<enter><tab>deeper<enter><shift+tab>two<enter><enter><ctrl+shift+7>first<enter>second<enter><enter>[| a | b |\n|---|---|\n| 1 | 2 |]End.');
  assert.equal(short(strokes(DOC, handOf('word'))),
    '<ctrl+alt+1>Plan<enter>We <ctrl+b>start<ctrl+b> now.<enter>Then we <ctrl+i>rest<ctrl+i>.<enter><ctrl+shift+l>one<enter><tab>deeper<enter><shift+tab>two<enter><ctrl+shift+n>[1. first\n2. second]<enter>[| a | b |\n|---|---|\n| 1 | 2 |]End.');
  assert.match(short(strokes(DOC, handOf('word', { english: false }))), /^\[# Plan\]<enter>\[We \*\*start\*\* now\.\]/, 'in other languages the shortcuts are others');
  assert.equal(short(strokes('# Plan\nWe **start**.\n\n- one\n  - two\n1. a\n2. b', handOf('notepad'))), 'Plan<enter>We start.<enter><enter>- one<enter>  - two<enter>1. a<enter>2. b');
  assert.equal(short(strokes('Hi\nthere', handOf('whatsapp'))), 'Hi<shift+enter>there', 'enter would send it');
  assert.equal(short(strokes('Hi\nthere', handOf('web', { browser: true }))), 'Hi<shift+enter>there');
  assert.equal(short(strokes('\nHi\n', handOf('notepad'))), '<enter>Hi<enter>', 'set off from what is there');
  assert.equal(short(strokes('Ask @Ann today', handOf('gdocs'))), 'Ask @Ann<esc> today');
  assert.equal(short(strokes('See [the site](https://a.b/c).', handOf('gdocs'))), 'See the site (https://a.b/c).');
});

function desk(over = {}) {
  let shown = '';
  const input = Object.assign(new EventEmitter(), {
    window: 7, down: false, raw: { anyKeyDown: () => input.down, buttonDown: () => false, cursor: () => ({ x: 0, y: 0 }) },
    foreground: () => input.window,
    type: async (s) => void (shown += s),
    combo: async ([k]) => void (k === 'backspace' ? (shown = shown.slice(0, -1)) : k === 'enter' ? (shown += '\n') : 0),
  });
  const values = { liveSpeed: 'natural', liveSlips: 'natural', ...over }, stop = new AbortController();
  const pen = new Pen({ input, settings: { get: (k) => values[k] }, agent: { app: () => 'notepad', insert: async () => {} }, random: dice(11) });
  return { pen, input, stop, signal: stop.signal, get shown() { return shown; }, set shown(v) { shown = v; } };
}
const LONG = 'The morning market opens before the sun is properly up, and the first people there are always the bakers. '.repeat(2).trim();

test('it is typed in the end, and can be hurried', async () => {
  const d = desk(), done = d.pen.write(LONG, { signal: d.signal, speed: 1500 });
  await sleep(250);
  assert.ok(d.shown.length > 2 && d.shown.length < LONG.length);
  assert.ok(d.pen.steer('faster'));
  await done;
  assert.equal(d.shown, LONG);
  assert.ok(!d.pen.steer('faster'), 'nothing to hurry any more');
});

test('it waits when told, goes on, and puts the rest in at once', async () => {
  const d = desk(), done = d.pen.write(`${LONG}\nBye.`, { signal: d.signal, speed: 600 });
  await sleep(200);
  d.pen.steer('wait');
  await sleep(150);
  const { shown } = d;
  await sleep(250);
  assert.equal(d.shown, shown);
  d.pen.steer('on');
  await sleep(400);
  assert.ok(d.shown !== shown);
  d.pen.steer('rest');
  await done;
  assert.equal(d.shown, `${LONG}\nBye.`);
});

test('stopped anywhere, no wrong letters stay, and the rest can follow', async () => {
  for (const ms of [120, 260, 410, 530]) {
    const d = desk(), done = d.pen.write(LONG, { signal: d.signal, speed: 1200 });
    await sleep(ms);
    d.stop.abort();
    await assert.rejects(done, { name: 'Aborted' });
    assert.ok(LONG.startsWith(d.shown), d.shown);
    assert.match(d.pen.about(), /live rest/);
    await d.pen.write('', { rest: true, signal: new AbortController().signal, speed: 20000 });
    assert.equal(d.shown, LONG);
    assert.equal(d.pen.about(), '');
  }
});

test('a key or a click of theirs stops it at once, a move of the mouse does not', async () => {
  let d = desk(), done = d.pen.write(LONG, { signal: d.signal, speed: 900 });
  await sleep(150);
  d.input.emit('user', { x: 1, y: 1, pressed: false });
  await sleep(700);
  assert.ok(d.pen.now, 'still at it');
  d.input.down = true;
  await assert.rejects(done, (e) => e.name === 'Aborted' && e.message === 'user');
  const { shown } = d;
  await sleep(80);
  assert.equal(d.shown, shown, 'not even to put a slip right');
  d = desk();
  done = d.pen.write(LONG, { signal: d.signal, speed: 900 });
  await sleep(100);
  d.input.window = 9;
  const before = d.shown;
  await sleep(300);
  assert.ok(d.shown.length - before.length <= 1, 'nothing goes to another window');
  d.input.window = 7;
  d.pen.steer('rest');
  await done;
  assert.equal(d.shown, LONG);
});

test('they put something right meanwhile: he waits, and goes on by himself once his place is free again', async () => {
  const d = desk();
  let asked = 0;
  d.pen.before = async (words) => (asked++, d.shown.endsWith(words));
  d.pen.times = { still: 120, givesUp: 900, atMost: 5000 };
  const told = [];
  d.pen.on('state', (s) => told.push(s));
  const done = d.pen.write(LONG, { signal: d.signal, speed: 900 });
  await sleep(300);
  d.input.emit('user', { x: 1, y: 1, pressed: true });
  d.shown += 'xy'; // two letters by accident
  await sleep(300);
  assert.ok(d.shown.endsWith('xy'), 'nothing is typed behind them');
  assert.ok(told.some((s) => /until you are done/.test(s)));
  d.input.emit('user', { x: 1, y: 1, pressed: true });
  d.shown = d.shown.slice(0, -2);
  d.input.window = 9; // a look at something else
  await sleep(250);
  d.input.window = 7;
  d.pen.steer('faster');
  await sleep(400);
  d.pen.steer('rest');
  await done;
  assert.equal(d.shown, LONG);
  assert.ok(asked < 12);
});

test('when the cursor stays somewhere else, or nobody can tell, he stops and keeps the rest', async () => {
  for (const answer of [false, null]) {
    const d = desk();
    d.pen.before = async () => answer;
    d.pen.times = { still: 60, givesUp: 300, atMost: 5000 };
    const done = d.pen.write(LONG, { signal: d.signal, speed: 900 });
    await sleep(250);
    d.input.emit('user', { x: 1, y: 1, pressed: true });
    const { shown } = d;
    await assert.rejects(done, (e) => e.name === 'Aborted' && e.message === 'user');
    assert.equal(d.shown, shown);
    assert.match(d.pen.about(), /words are left/);
  }
});

test('words the hands know go by quicker than long ones, and a new paragraph takes a breath', () => {
  const text = 'the understanding of that arrangement was not extraordinary for them.\nThen the conversation about the neighbourhood began with this one. '.repeat(12).trim();
  const steps = plan(text, { slips: 'none', random: dice(5) }), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  const known = [], long = [], lines = [];
  let at = 0;
  for (const w of text.match(/\s+|\S+/g)) {
    const own = steps.slice(at, (at += [...w].length)).map((s) => s.wait);
    if (/^(?:the|that|with|this)$/.test(w)) known.push(...own.slice(1));
    if (w.length > 9) long.push(...own.slice(1));
    if (w === 'Then') lines.push(own[0]);
  }
  assert.ok(mean(known) < mean(long) * 0.85, `${mean(known)} ${mean(long)}`);
  assert.ok(mean(lines) > mean(long) * 4, 'before a new paragraph');
});

test('what people say to somebody who types', () => {
  const says = { faster: ['faster', 'Type faster please', 'speed it up', 'can you go a bit faster?'], slower: ['slow down', 'slower'], wait: ['pause', 'hold on', 'Wait a bit', 'pause the typing'], on: ['go on', 'continue', 'okay, keep going', 'resume typing'], rest: ['put the rest in', 'just paste the rest', 'finish it', 'skip to the end', 'put it all in at once'] };
  for (const [how, list] of Object.entries(says)) for (const t of list) assert.equal(steering(t), how, t);
  for (const t of ['stop', 'pause the music', 'play faster music', 'what is the rest of the plan', 'open word', 'finish it with a joke']) assert.equal(steering(t), '', t);
});

const pack = require('../src/main/packs/live-typing');
function office(t, values = {}) {
  const r = rig(t), told = [];
  r.input.windows = [{ id: 1, title: 'Untitled - Notepad', exe: 'notepad', front: true }];
  Object.assign(pack, { refusedAt: 0, pen: { speed: 62, write: async (text, how) => (told.push([text, how.speed, how.slips, !!how.rest]), { ms: 60e3 }), about: () => '' } });
  t.after(() => Object.assign(pack, { pen: null, refusedAt: 0 }));
  const get = r.agent.settings.get;
  r.agent.settings.get = (k) => values[k] ?? get(k);
  return Object.assign(r, { told });
}
const go = async (r, text) => {
  const sent = r.requests.length;
  r.talk.submit(text);
  for (let i = 0; i < 200 && r.requests.length === sent; i++) await sleep(10);
  for (let i = 0; i < 300 && r.agent.running; i++) await sleep(10);
};
const STORY = 'Once there was a lighthouse keeper who could not swim. '.repeat(5).trim();

test('`live` types, also over several lines, and with what is wanted', async (t) => {
  const r = office(t);
  r.script.push({ text: 'live +slow +clean First\\nsecond\nthird line of it\ndone Typed.\n' });
  await go(r, 'type it out like a person');
  assert.deepEqual(r.told, [['First\nsecond\nthird line of it', 42, 'none', false]]);
  assert.match(JSON.stringify(r.requests[0].input), /# Live typing/);
});

test('he begins to type while the model still writes, and keeps all of it in his books', async (t) => {
  for (const breaks of [false, true]) {
    const r = office(t), seen = [];
    pack.pen.write = async (text, { feed }) => {
      seen.push(text, feed.open);
      while (feed.open) await sleep(5);
      seen.push(feed.all, feed.broken);
      return { ms: 60e3, sure: true, wrong: [], broken: feed.broken };
    };
    const reply = 'live Once there was a keeper.\\nHe could not swim. Nobody knew.\ndone Typed.\n', create = r.agent.socket.create;
    let n = 0;
    r.agent.socket.create = async (body, o) => {
      if (n++) return create(body, o);
      r.requests.push(body);
      const half = breaks ? 52 : reply.length;
      for (const part of reply.slice(0, half).match(/[^]{1,6}/g)) await sleep(3), o.onDelta('tool', part);
      if (breaks) throw Object.assign(new Error('The line is gone.'), { code: 'closed' });
      return { id: 'r1', usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    };
    await go(r, 'type it out like a person');
    assert.deepEqual(seen.slice(0, 2), ['Once there was a keeper.', true], 'before the reply is over');
    assert.equal(seen[3], breaks);
    if (breaks) assert.match(seen[2], /^Once there was a keeper\.\nHe could/);
    else {
      assert.equal(seen[2], 'Once there was a keeper.\nHe could not swim. Nobody knew.');
      assert.ok(r.agent.trail.entries.some((e) => JSON.stringify(e).includes('Nobody knew.')), 'the whole line is kept, not its beginning');
    }
  }
});

test('the model is told what was compared, and called right only then', async (t) => {
  const notes = async (did) => {
    const r = office(t);
    pack.pen.write = async () => ({ ms: 60e3, letters: 9, ...did });
    r.script.push({ text: 'live Some words that are typed\nlook\n' }, { text: 'done Typed.\n' });
    await go(r, 'type it out like a person');
    for (let i = 0; i < 200 && r.requests.length < 2; i++) await sleep(10);
    return JSON.stringify(r.requests.map((q) => q.input));
  };
  assert.match(await notes({ sure: true, wrong: [], mended: 0 }), /compared it with the document: it reads as it should/);
  assert.match(await notes({ sure: false, wrong: [{ want: 'colour', have: 'color' }] }), /not the same everywhere: “color” instead of “colour”\. Put that right, or tell them/);
  assert.match(await notes({ sure: null, wrong: null }), /could not be read in this program, so it is not compared/);
});

test('he asks before he offers it, a no puts it in at once and is remembered', async (t) => {
  const r = office(t);
  const questions = [];
  r.agent.on('approval', (a) => {
    questions.push(a.question);
    setTimeout(() => r.agent.answer(questions.length === 1), 10);
  });
  for (const n of [1, 2, 3]) {
    r.script.push({ text: `live +ask ${STORY}\ndone There it is.\n` });
    await go(r, `write a story number ${n}`);
  }
  assert.equal(questions.length, 2, 'not a third time');
  assert.match(questions[0], /type it out live.*about a minute/);
  assert.equal(r.told.length, 1);
  assert.equal(r.pasted.length, 2);
});

test('short texts are not asked about, a spreadsheet is no place for it', async (t) => {
  const r = office(t);
  r.script.push({ text: 'live +ask Hi there.\ndone Ok.\n' });
  await go(r, 'write a note');
  assert.equal(r.pasted.length, 1);
  r.input.windows = [{ id: 1, title: 'Book1 - Excel', exe: 'excel', front: true }];
  r.script.push({ text: `live ${STORY}\ndone Ok.\n` });
  await go(r, 'type it out live');
  assert.equal(r.told.length, 0);
  assert.match(r.lastText(), /this is a spreadsheet; use fill/);
});

test('how they write goes along when something is to be written', async (t) => {
  const r = office(t, { ownWords: 'hey folks, quick one' });
  await go(r, 'open notepad and write a letter to the landlord');
  assert.match(JSON.stringify(r.requests[0].input), /hey folks, quick one/);
});
