'use strict';
// What people say while he types for them, the styles he types in, and the text that outlives a stop and a restart.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { wish, panelWish, leftWish } = require('../src/main/pen/steer');
const { STYLES, styleOf, sound } = require('../src/main/pen/styles');
const { plan } = require('../src/main/pen/slips');
const { Left } = require('../src/main/pen/left');
const { told } = require('../src/main/pen/typist');
const { dice } = require('./pen-paper');
const { rig, until, sleep } = require('./pen-rig');

const FAST = { liveStyle: 'own', liveOwn: { speed: 240, slips: 0, thinks: 0, steady: 100, rephrase: 0 } };
const TEXT = 'This is the first sentence of it. Here comes the second one, which is a little longer. And the third one ends it.';
const settings = (values) => ({ get: (k) => values[k] });
const over = (r) => until(() => !r.pen.now && !r.part.inside.typist.busy, 20000);

test('what they say while he types', () => {
  const all = {
    'faster': ['faster'], 'a bit slower please': ['slower'], 'pause': ['wait'], 'Go on.': ['on'], 'skip to the end': ['rest'], 'put the rest in at once': ['rest'],
    '80 words a minute': ['speed', 80], 'type at a hundred and twenty words per minute': ['speed', 120], 'make it ninety wpm': ['speed', 90], 'twice as fast': ['times', 2],
    'no more mistakes': ['style', { slips: 0 }], 'stop making typos': ['style', { slips: 0 }], 'fewer slips': ['style', { slips: 2 }], 'stop thinking so long': ['style', { thinks: 0 }], 'more steadily': ['style', { steady: 82 }],
    'type calmly': ['named', 'calm'], 'use the demo style': ['named', 'demo'],
    'go back to the last sentence': ['back', 1], 'go back two sentences': ['back', 2], 'type that sentence again': ['back', 1],
    'change the ending to see you on Monday': ['ending', 'See you on Monday'], 'end it with “All the best”': ['ending', 'All the best'],
  };
  for (const [text, [how, value]] of Object.entries(all)) {
    const got = wish(text);
    assert.equal(got?.how, how, text);
    if (value !== undefined) assert.deepEqual(got.value, value, text);
  }
  for (const text of ['make the rest shorter', 'more casual', 'make it a bit friendlier', 'shorter from here on', 'make the ending funnier']) assert.equal(wish(text)?.how, 'reword', text);
  // Said to him about something else.
  for (const text of ['what is a word a minute', 'make the rest of the slides blue', 'open my last document', 'how fast is a cheetah', 'read the last sentence to me', 'turn the volume down', 'pause the music', 'what are typical mistakes in English', 'end the call', 'close the door']) assert.equal(wish(text), null, text);
});

test('what they say about the panel, and about a text that was not finished', () => {
  for (const text of ['open the live typing controls', 'show the typing panel', 'let me control the typing', 'typing controls', 'where is the typing panel']) assert.equal(panelWish(text), 'open', text);
  for (const text of ['close the typing panel', 'hide the typing controls']) assert.equal(panelWish(text), 'close', text);
  for (const text of ['open the control panel', 'show me the controls', 'open the panel', 'practise typing with me', 'open a typing game']) assert.equal(panelWish(text), '', text);
  assert.equal(panelWish('show me the controls', true), 'open', 'while he types it can only be these');
  for (const text of ['type the rest', 'go on typing', 'carry on where you left off typing']) assert.equal(leftWish(text), 'on', text);
  assert.equal(leftWish('go on'), '', 'that may be about anything');
  assert.equal(leftWish('go on', true), 'on', 'but not just after he has stopped');
  assert.equal(leftWish('forget the unfinished typing'), 'forget');
  assert.equal(leftWish('delete that text'), '');
});

test('the styles, one of their own, and what was set before there were styles', () => {
  assert.equal(styleOf(settings({ liveSpeed: 'natural', liveSlips: 'natural' })).key, 'natural');
  assert.deepEqual((({ key, slips }) => [key, slips])(styleOf(settings({ liveSpeed: 'quick', liveSlips: 'none' }))), ['quick', 0]);
  assert.equal(styleOf(settings({ liveSpeed: 'steady' })).speed, STYLES.calm.speed);
  assert.equal(styleOf(settings({ liveStyle: 'demo', liveSpeed: 'steady' })).speed, 110, 'the style counts once there is one');
  const own = styleOf(settings({ liveStyle: 'own', liveOwn: { speed: 77, slips: 3, kinds: { twice: false }, format: 'end' } }));
  assert.deepEqual([own.key, own.speed, own.slips, own.kinds.twice, own.kinds.near, own.format], ['own', 77, 3, false, true, 'end']);
  assert.equal(styleOf(settings({ liveStyle: 'own', liveOwn: {} })).key, 'natural', 'nothing of theirs yet');
  assert.deepEqual(sound({ speed: 9999, slips: -3, thinks: 'x', other: 1 }), { speed: 240, slips: 0 });
});

const typed = (steps) => steps.reduce((s, x) => (x.back ? s.slice(0, -1) : [...s, x.put]), []).join('');
const PROSE = 'The house by the lake was quiet, and nobody had opened the windows since the summer. We went there with the children because they wanted to see the water once more.\n\nIt was early when we arrived. Several boats lay on the grass, and the wind had turned them over. '.repeat(12);

test('the kinds of slips are those that are wanted, and those of the keyboard in use', () => {
  const kinds = (on) => Object.fromEntries(['near', 'swap', 'twice', 'missed', 'word'].map((k) => [k, k === on]));
  // Every wrong start, with what should have stood there.
  const wrongs = (o) => {
    const out = [];
    let doc = [];
    const steps = plan(PROSE, { slips: 20, random: dice(5), ...o });
    steps.forEach((s, i) => {
      if (s.back && !steps[i - 1].back) out.push(doc.join(''));
      doc = s.back ? doc.slice(0, -1) : [...doc, s.put];
    });
    assert.equal(doc.join(''), PROSE);
    return out.map((d) => {
      let k = 0;
      while (d[k] === PROSE[k]) k++;
      return { got: d[k], want: PROSE[k], before: PROSE[k - 1] };
    });
  };
  assert.equal(plan(PROSE, { slips: 0, random: dice(3) }).some((s) => s.back), false, 'none is none');
  const twice = wrongs({ kinds: kinds('twice') });
  assert.ok(twice.length > 20 && twice.every((w) => w.got === w.before), 'a letter typed twice');
  const near = wrongs({ kinds: kinds('near') }), german = wrongs({ kinds: kinds('near'), rows: ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm'] });
  assert.ok(near.length > 20);
  // On a German keyboard the z lies between t and u, and the y at the lower left.
  const by = (all, c) => all.filter((w) => w.got.toLowerCase() === c).map((w) => w.want.toLowerCase());
  assert.ok(by(german, 'z').length && by(german, 'z').every((c) => 'tughj'.includes(c)), `z for ${by(german, 'z')}`);
  assert.ok(by(near, 'z').every((c) => 'asx'.includes(c)), `z for ${by(near, 'z')}`);
  // How many there are goes by the number: about so many in a hundred words.
  const words = PROSE.split(/\s+/).length, few = wrongs({ slips: 3 }).length;
  assert.ok(few > words * 0.01 && few < words * 0.06, `${few} in ${words} words`);
});

test('steadiness, thinking pauses and a better word now and then', () => {
  const waits = (o) => plan(PROSE, { slips: 0, random: dice(9), ...o }).map((s) => s.wait), spread = (list) => {
    const m = list.reduce((a, b) => a + b) / list.length;
    return Math.sqrt(list.reduce((a, b) => a + (b - m) ** 2, 0) / list.length) / m;
  };
  assert.ok(spread(waits({ steady: 95 })) < spread(waits({ steady: 30 })) * 0.6);
  const takes = (thinks) => waits({ thinks }).reduce((x, y) => x + y), none = takes(0);
  assert.ok(takes(30) > none * 1.005 && takes(100) > takes(30) * 1.1, `${none}, ${takes(30)}, ${takes(100)}`);
  const better = plan(PROSE, { slips: 0, rephrase: 100, random: dice(9) });
  assert.ok(better.some((s) => s.back), 'he goes back for it');
  assert.equal(typed(better), PROSE);
});

test('what was not finished is there after a restart, for a week, and not from a private time', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'left-')), 'typing.json'), left = { rest: 'the rest of it.', ends: 'So far, ', words: 4, at: Date.now(), app: 'word', title: 'Letter' };
  const a = new Left({ file });
  assert.equal(a.load(), null);
  await a.keep(left);
  assert.equal(new Left({ file }).load().rest, left.rest);
  await a.keep(null);
  assert.equal(fs.existsSync(file), false);
  await a.keep({ ...left, at: Date.now() - 8 * 86400e3 });
  const old = new Left({ file });
  assert.equal(old.load(), null);
  await old.line;
  assert.equal(fs.existsSync(file), false, 'nor does it lie there any longer');
  const hidden = new Left({ file, secret: () => true });
  await hidden.keep(left);
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, '{"rest": 5');
  assert.equal(new Left({ file }).load(), null, 'spoiled');
});

test('stopped, closed and started again, he goes on right there', async (t) => {
  const r = rig({ settings: { ...FAST } });
  const run = r.pen.write(TEXT, { signal: r.talk.stopped.signal }).catch((e) => e);
  await until(() => r.doc.text.length > 40);
  r.quit(); // Windows is shut down in the middle of it
  r.end();
  const there = r.doc.text;
  const again = rig({ settings: { ...FAST }, folder: r.folder, doc: { text: there } });
  t.after(again.end);
  assert.ok(again.pen.left, 'it is known');
  assert.equal(again.part.left().here, false);
  assert.match(await again.said('type the rest'), /it reads as it should/);
  assert.equal(again.doc.text, TEXT);
  r.talk.stopEverything();
  await run;
});

test('steered by voice, with and without the panel', async (t) => {
  for (const panel of [false, true]) {
    const r = rig({ settings: { ...FAST } });
    t.after(r.end);
    if (panel) await r.part.open();
    const run = r.pen.write(TEXT, { signal: r.talk.stopped.signal });
    await until(() => r.doc.text.length > 12);
    assert.equal(await r.said('80 words a minute'), '80 words a minute.');
    assert.equal(r.pen.view().speed, 80);
    assert.equal(await r.said('900 words a minute'), '240 words a minute, which is as fast as I go.');
    assert.equal(await r.said('pause'), 'I’ll wait. Say go on.');
    const there = r.doc.text;
    await sleep(120);
    assert.equal(r.doc.text, there, 'not a letter more');
    await r.said('go on');
    assert.equal(await r.said('no more mistakes'), 'No more slips.');
    assert.equal(r.pen.now.how.slips, 0);
    assert.equal(await r.said('use the demo style'), 'Demo.');
    await r.said('240 words a minute');
    await until(() => r.doc.text.length > 60);
    assert.equal(await r.said('go back to the last sentence'), 'One sentence back.');
    await until(() => r.doc.text.length < 50);
    assert.equal(await r.said('change the ending to that is all'), 'I’ll end it like that.');
    await run;
    assert.equal(r.doc.text.trim(), 'This is the first sentence of it. Here comes the second one, which is a little longer. That is all.', `panel: ${panel}`);
  }
});

test('“go on” is about the typing just after it was stopped, and “type the rest” always', async (t) => {
  const r = rig({ settings: { ...FAST } });
  t.after(r.end);
  assert.equal(r.skill.match('go on'), null);
  assert.equal(r.skill.match('type the rest'), null, 'there is nothing to type');
  const run = r.pen.write(TEXT, { signal: r.talk.stopped.signal }).catch((e) => e);
  await until(() => r.doc.text.length > 20);
  r.talk.stopEverything();
  await run;
  assert.equal(r.skill.match('go on', { running: true }), null, 'he is at something else');
  assert.match(await r.said('go on'), /it reads as it should/);
  assert.equal(r.doc.text, TEXT);
  r.pen.keepLeft({ rest: 'x', ends: '', words: 1, at: Date.now() });
  assert.equal(await r.said('forget the unfinished typing'), 'Okay, the rest is forgotten.');
  assert.equal(r.pen.left, null);
});

test('one pair of hands: another job comes first, and nothing begins during one', async (t) => {
  const r = rig({ settings: { ...FAST } });
  t.after(r.end);
  const { typist } = r.part.inside;
  r.agent.running = true;
  assert.match((await typist.start(TEXT)).refused, /busy with something else/);
  r.agent.running = false;
  const run = typist.start(TEXT);
  await until(() => r.doc.text.length > 10);
  assert.match((await typist.start('Another one')).refused, /still typing the other text/);
  r.agent.running = true;
  r.agent.emit('begin');
  await sleep(40);
  const there = r.doc.text;
  await sleep(150);
  assert.equal(r.doc.text, there);
  assert.equal(r.pen.view().state, 'holds');
  r.agent.running = false;
  assert.match((await run).answer, /it reads as it should/);
  assert.equal(r.doc.text, TEXT);
});

test('he starts neither on a button nor in a password box nor in a window that does not come', async (t) => {
  const r = rig({ settings: { ...FAST } });
  t.after(r.end);
  const { typist } = r.part.inside;
  r.uia.focused = async () => ({ type: 50000, runtime: '9' });
  assert.match((await typist.start(TEXT, { window: 7 })).refused, /Click into the text first/);
  r.uia.focused = async () => ({ type: 50004, runtime: '1.2' });
  r.doc.secret = true;
  assert.match((await typist.start(TEXT, { window: 7 })).answer, /password box, so nothing was typed/);
  r.doc.secret = false;
  r.input.focusWindow = () => false;
  assert.match((await typist.start(TEXT, { window: 8 })).refused, /couldn’t get to that window/);
  assert.equal(r.doc.text, '');
});

test('what came of it is said as it is', () => {
  const minutes = () => 'a minute';
  assert.match(told({ sure: true }, minutes).answer, /I compared it: it reads as it should/);
  assert.match(told({ sure: false, wrong: [{ want: 'colour', have: 'color' }] }, minutes).answer, /one place differs: “color” should be “colour”/);
  assert.match(told({ sure: false, wrong: null }, minutes).answer, /not quite what I typed/);
  assert.match(told({ sure: null }, minutes).answer, /I can’t read text in that program/);
});

test('it is there to be watched: the rule stands in the lines for the model, and in the panel', () => {
  const { text = '', lines = '', tell = '' } = require('../src/main/packs/live-typing'), all = [text, lines, tell].map(String).join(' ') + fs.readFileSync(path.join(__dirname, '../src/main/packs/live-typing.js'), 'utf8');
  assert.match(all, /It is there to be watched, not to deceive\. When they say that somebody is to believe they typed or wrote it themselves, such as a teacher or an examiner, or that it has to get past an AI detector: use/);
  assert.match(all, /Never promise anything about detectors/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/renderer/pen-panel.html'), 'utf8'), /Made to be watched\. Not for making a teacher, an examiner or an AI detector believe that you typed it/);
});

test('the same wishes in the words of somebody else', () => {
  const { wish } = require('../src/main/pen/steer');
  for (const t of ['tone it down a bit from here', 'can the rest be shorter', 'the last sentence again in other words', 'less jargon please', 'a touch more professional', 'keep it simple from here on', 'that sentence is too long']) assert.equal(wish(t)?.how, 'reword', t);
  assert.equal(wish('the last sentence again in other words').part, 'last');
  assert.equal(wish('apply that to the whole text').how, 'all');
  assert.equal(wish('how many minutes left').how, 'takes');
  for (const t of ['how many minutes left in the game', 'can the meeting be shorter', 'drop me a line tomorrow', 'stop at the next station', 'more coffee', 'too loud', 'the last paragraph of the contract worries me']) assert.ok(!wish(t), t);
});

test('what somebody says of how it sounds, what goes out, and what is no wish at all', () => {
  const all = {
    'that sounds too stiff': ['reword', 'rest'], 'too flowery': ['reword', 'rest'], 'this sounds boring': ['reword', 'rest'], 'That’s too formal': ['reword', 'rest'], 'make it livelier from here': ['reword', 'rest'], 'a bit simpler, but keep the date as it is': ['reword', 'rest'],
    'take this paragraph out': ['drop', 'stood'], 'delete that sentence': ['drop', 'stood'],
    'no, the rest as it was before': ['undo'], 'go back to the original wording': ['undo'], 'undo that': ['undo'],
    'as fast as you can': ['speed'], 'normal speed again': ['normal'], 'make the rest simpler and type a bit faster': ['both'],
  };
  for (const [text, [how, part]] of Object.entries(all)) {
    const got = wish(text);
    assert.equal(got?.how, how, text);
    if (part) assert.equal(got.part, part, text);
  }
  assert.equal(wish('add a line about the parking at the end').where, 'end');
  for (const text of ['that is boring', 'this coffee is too strong', 'pause and play some music', 'say goodbye to Ben and Nora', 'make it bigger', 'never mind', 'keep the dates', 'the room is too cold']) assert.equal(wish(text), null, text);
});
