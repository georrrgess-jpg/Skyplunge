'use strict';
// The controls of the live typing: when they come up, where they stand, what each of them does, and that the
// document keeps the keyboard. The part and the panel are the real ones; the desktop is a stand-in (pen-rig.js).
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rig, until, sleep, MONITOR, SECOND } = require('./pen-rig');
const { placeFor, lineOf, PAD } = require('../src/main/pen/panel');
const { overlap } = require('../src/main/placing/layout');

const FAST = { liveStyle: 'own', liveOwn: { speed: 240, slips: 0, thinks: 0, steady: 100, rephrase: 0 } };
const TEXT = 'This is the first sentence of it. Here comes the second one, which is a little longer. And the third one ends it.';
const start = async (r, text = TEXT) => {
  r.says('do', { what: 'start', value: { text, window: '7' } });
  await until(() => r.pen.now?.arrived && r.doc.text.length > 3);
};
const over = (r) => until(() => !r.pen.now && !r.part.inside.typist.busy, 20000);

test('it comes up when it is asked for, in any of these words, and never by itself', async (t) => {
  for (const words of ['open the live typing controls', 'show the typing panel', 'let me control the typing', 'typing controls', 'Bob, could you show me the typing controls please']) {
    const r = rig({ settings: FAST });
    t.after(r.end);
    assert.equal(r.wins.length, 0, 'no window before');
    await r.said(words);
    assert.ok(r.panel.shown && r.wins.length === 1, words);
  }
  const r = rig({ settings: FAST });
  t.after(r.end);
  // Neither when typing begins, nor while he is steered, nor when it is over.
  const done = r.pen.write(TEXT, { signal: new AbortController().signal });
  await until(() => r.pen.now?.arrived);
  for (const words of ['slower', 'pause', 'go on', '200 words a minute', 'faster']) assert.notEqual(await r.said(words), null, words);
  await done;
  assert.equal(r.wins.length, 0);
  for (const words of ['type faster', 'open the controls', 'show me the panel', 'what are the typing controls of Word']) assert.equal(r.skill.match(words), null, words);
});

test('the button on the settings page opens it', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  assert.equal(await r.pages.typing.open(), true);
  assert.ok(r.panel.shown);
  const page = fs.readFileSync(path.join(__dirname, '../src/renderer/settings.html'), 'utf8'), script = fs.readFileSync(path.join(__dirname, '../src/renderer/settings.js'), 'utf8');
  assert.match(page, /id="penOpen"/);
  assert.match(script, /\$\('penOpen'\)\.onclick.*page: 'typing', name: 'open'/);
});

test('it is a window that never takes the keyboard by itself, and that Bob does not see', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await until(() => r.wins[0].visible);
  assert.equal(r.wins[0].focusable, false);
  assert.equal(r.wins[0].hidden, true, 'left out of pictures of the screen');
  assert.equal(r.input.window, 7);
  await start(r);
  assert.equal(r.input.window, 7, 'the document has it while he types');
  r.says('do', { what: 'tune', value: { speed: 100 } });
  r.says('do', { what: 'style', value: 'quick' });
  r.says('do', { what: 'back' });
  assert.equal(r.input.window, 7, 'and while things are pressed');
  // They want him and his things in a recording, and later no more.
  for (const seen of [true, false]) {
    r.values.seen = seen;
    r.ctx.broadcast();
    assert.equal(r.wins[0].hidden, !seen);
  }
});

test('closing it does not stop the typing', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.said('open the typing controls');
  await start(r);
  await r.said('close the typing panel');
  assert.equal(r.panel.shown, false);
  assert.ok(r.pen.now, 'he goes on');
  await over(r);
  assert.equal(r.doc.text, TEXT);
  assert.match(r.captions.at(-1).text, /it reads as it should/, 'and what came of it is told on the bar instead');
});

test('what is given to it goes to the chosen window, and what came of it stands in the panel', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  r.input.window = 8;
  await r.part.open();
  await until(() => r.last('state'));
  const { places } = r.last('state');
  assert.deepEqual(places.map((p) => [p.id, !!p.no]), [['8', true], ['7', false]], 'the one in front first; a spreadsheet is no place for it');
  await start(r);
  assert.equal(r.input.window, 7);
  assert.ok(r.last('state').typing);
  await over(r);
  await sleep(20);
  assert.equal(r.doc.text, TEXT);
  assert.equal(r.last('state').typing, false);
  assert.match(r.last('state').note.text, /it reads as it should/);
  assert.equal(r.last('state').note.tone, 'yes');
  assert.equal(r.captions.length, 0, 'not said twice');
  r.says('do', { what: 'start', value: { text: 'x', window: '8' } });
  await until(() => /spreadsheet/.test(r.last('state').note.text));
  assert.equal(r.last('state').starting, false);
});

test('“where I click next” waits for their click, and stop calls it off', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  r.says('do', { what: 'start', value: { text: TEXT, window: 'click' } });
  await until(() => r.last('state')?.aiming);
  r.says('do', { what: 'stop' });
  await until(() => r.last('state').aiming === false && !r.last('state').starting);
  assert.equal(r.pen.now, null);
  r.says('do', { what: 'start', value: { text: TEXT, window: 'click' } });
  await until(() => r.last('state').aiming);
  r.doc.click(0);
  await until(() => r.pen.now);
  await over(r);
  assert.equal(r.doc.text, TEXT);
});

test('the page is told every letter that goes by, but the whole text only once', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  await over(r);
  const sent = r.wins[0].sent, sources = sent.filter((s) => s.channel === 'pen:source'), left = sent.filter((s) => s.channel === 'pen:now').map((s) => s.data.left);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].data.text, TEXT);
  assert.ok(left.length > 15, `${left.length} looks at it`);
  assert.deepEqual(left, [...left].sort((a, b) => b - a), 'it only ever gets less');
});

test('writing in it makes him wait, and he goes on with the changed text in the document', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('keys', true);
  assert.equal(r.input.window, 99, 'the panel has the keyboard');
  assert.equal(r.pen.view().state, 'holds');
  await sleep(60);
  const there = r.doc.text, from = r.pen.lettersLeft(), rest = r.pen.remains();
  r.says('do', { what: 'text', value: { text: rest.replace('And the third one ends it.', 'It ends otherwise'), from } });
  const next = r.pen.remains();
  r.says('do', { what: 'text', value: { text: `${next}.`, from: next.length } }); // letter by letter, as it is written
  await sleep(250);
  assert.equal(r.doc.text, there, 'nothing was typed meanwhile');
  r.says('keys', false);
  assert.equal(r.input.window, 7, 'the document has it again');
  await over(r);
  assert.equal(r.doc.text, TEXT.replace('And the third one ends it.', 'It ends otherwise.'));
});

test('they leave it for their document with a click, and he goes on', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('keys', true);
  r.wins[0].focused = false;
  r.input.window = 7;
  r.wins[0].emit('blur');
  await until(() => !r.panel.typing);
  assert.equal(r.wins[0].focusable, false);
  await over(r);
  assert.equal(r.doc.text, TEXT);
});

test('play, pause, back a sentence and the rest at once', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('do', { what: 'play' });
  assert.equal(r.pen.view().state, 'waits');
  await sleep(40);
  const there = r.doc.text;
  await sleep(150);
  assert.equal(r.doc.text, there);
  // While the keyboard is still in the panel, play gives it back; he could not go on otherwise.
  r.says('keys', true);
  r.says('do', { what: 'play' });
  assert.equal(r.input.window, 7);
  assert.equal(r.pen.view().state, 'types');
  await until(() => r.doc.text.length > 45);
  r.says('do', { what: 'back' });
  await until(() => r.doc.text.length < 40);
  r.says('do', { what: 'rest' });
  await over(r);
  assert.equal(r.doc.text, TEXT);
});

test('stop leaves the rest there: to go on with, to change, or to forget', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('do', { what: 'stop' });
  await over(r);
  await until(() => r.last('state').left && !r.last('state').typing);
  assert.equal(r.last('state').note.text, '', 'the panel shows that itself');
  const { rest } = r.last('state').left;
  assert.ok((r.doc.text + rest).replace(/\s/g, '') === TEXT.replace(/\s/g, ''));
  r.says('do', { what: 'text', value: { text: rest.replace('ends it', 'is new'), from: rest.length } });
  r.says('do', { what: 'left' });
  await until(() => r.pen.now);
  await over(r);
  assert.equal(r.doc.text, TEXT.replace('ends it', 'is new'));
  r.pen.keepLeft({ rest: 'x', words: 1, ends: '', at: Date.now() });
  r.says('do', { what: 'forget' });
  assert.equal(r.pen.left, null);
});

test('a slider makes a style of their own, that is kept and does not spoil the named ones', async (t) => {
  const r = rig({ settings: { liveStyle: 'calm' } });
  t.after(r.end);
  await r.part.open();
  for (const speed of [80, 90, 100]) r.says('do', { what: 'tune', value: { speed } });
  await until(() => r.last('state')?.style.speed === 100);
  assert.equal(r.values.liveStyle, 'calm', 'not written at each step');
  await until(() => r.values.liveStyle === 'own');
  assert.equal(r.values.liveOwn.speed, 100);
  assert.equal(r.values.liveOwn.thinks, 45, 'the rest of it is as it was');
  r.says('do', { what: 'style', value: 'natural' });
  assert.equal(r.values.liveStyle, 'natural');
  await sleep(10);
  assert.equal(r.last('state').style.speed, 62);
  assert.equal(r.last('state').own.speed, 100, 'theirs is still there');
  r.says('do', { what: 'style', value: 'own' });
  assert.equal(r.part.pen.style.speed, 100);
  // Nonsense from anywhere changes nothing.
  r.says('do', { what: 'tune', value: { speed: 'fast', nothing: 3 } });
  r.says('do', { what: 'style', value: '__proto__' });
  r.says('do', { what: 'constructor' });
  assert.equal(r.values.liveStyle, 'own');
});

test('a style that is chosen while he types counts from there on', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('do', { what: 'style', value: 'demo' });
  await until(() => r.last('now')?.speed === 110);
  await until(() => r.last('state').style.key === 'demo');
  r.says('do', { what: 'tune', value: { speed: 230 } });
  await until(() => r.last('now').speed === 230);
  await over(r);
  assert.equal(r.doc.text, TEXT);
});

test('the rest in other words: the model is asked once, and what it cost is said', async (t) => {
  const asked = [];
  const r = rig({ settings: { ...FAST, liveOwn: { ...FAST.liveOwn, speed: 90 } }, writer: { change: async (text, wish, { onCost }) => (asked.push([text, wish]), onCost(0.0021, 'write'), await sleep(30), 'A short end.') } });
  t.after(r.end);
  await r.part.open();
  await start(r);
  r.says('do', { what: 'reword', value: '  make the rest shorter ' });
  r.says('do', { what: 'reword', value: 'again' }); // pressed twice
  await until(() => /cost/.test(r.last('state')?.note?.text));
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0], ['Here comes the second one, which is a little longer. And the third one ends it.', 'make the rest shorter']);
  assert.match(r.last('state').note.text, /The rest is shorter now: 3 words instead of 16\. That cost 0\.2¢\./);
  assert.equal(r.desk.cost, 0.0021, 'and it is counted with all else');
  r.pen.steer('speed', 240);
  await over(r);
  assert.equal(r.doc.text, 'This is the first sentence of it. A short end.');
});

// --- where it stands -------------------------------------------------------------------------------------------
const size = { width: 384, height: 480 }, box = (p) => ({ x: p.x, y: p.y, ...size });

test('it goes beside the document, and in no case over the line that is written', () => {
  const doc = { x: 60, y: 20, width: 900, height: 800 }, caret = { x: 500, y: 300, width: 1, height: 18 };
  const beside = placeFor({ size, displays: [MONITOR], here: MONITOR, doc, caret });
  assert.equal(overlap(box(beside), doc), 0);
  // The document fills the screen.
  const full = { x: 0, y: 0, width: 1600, height: 860 };
  for (const [x, y] of [[300, 120], [800, 430], [1300, 800], [1300, 150], [200, 800], [20, 20]]) {
    const at = { x, y, width: 1, height: 18 }, p = placeFor({ size, displays: [MONITOR], here: MONITOR, doc: full, caret: at });
    assert.equal(overlap(box(p), lineOf(at)), 0, `${x}, ${y}`);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + size.width <= 1600 && p.y + size.height <= 860);
  }
});

test('it comes back where they have put it, on that monitor, unless the text is written there or the monitor is gone', () => {
  const doc = { x: 0, y: 0, width: 1600, height: 860 }, spot = { id: 2, bounds: SECOND.bounds, x: 700, y: 300 };
  const p = placeFor({ size, spot, displays: [MONITOR, SECOND], here: MONITOR, doc });
  assert.deepEqual([p.x, p.y, p.display.id], [2300, 300, 2]);
  // Windows may give the monitor another number.
  assert.equal(placeFor({ size, spot, displays: [MONITOR, { ...SECOND, id: 9 }], here: MONITOR, doc }).display.id, 9);
  assert.equal(placeFor({ size, spot, displays: [MONITOR], here: MONITOR, doc }).display.id, 1);
  const mine = { id: 1, bounds: MONITOR.bounds, x: 600, y: 200 }, caret = { x: 700, y: 300, width: 1, height: 18 };
  assert.deepEqual((({ x, y }) => [x, y])(placeFor({ size, spot: mine, displays: [MONITOR], here: MONITOR, doc })), [600, 200]);
  assert.equal(overlap(box(placeFor({ size, spot: mine, displays: [MONITOR], here: MONITOR, doc, caret })), lineOf(caret)), 0);
  // It was larger then than there is room for now.
  const low = placeFor({ size, spot: { ...mine, y: 800 }, displays: [MONITOR], here: MONITOR });
  assert.ok(low.y + size.height <= 860);
});

test('dragged by hand it stays there, also the next time, and lets clicks through beside it', async (t) => {
  const r = rig({ settings: FAST, displays: [MONITOR, SECOND] });
  t.after(r.end);
  await r.part.open();
  const { x, y } = r.panel.box();
  r.desk.pointer = { x: x + 50, y: y + 10 };
  await until(() => r.wins[0].through === false);
  r.says('grab');
  r.desk.pointer = { x: 1800, y: 210 };
  await until(() => r.panel.box().x === 1750);
  r.says('drop');
  assert.deepEqual([r.panel.box().x, r.panel.box().y], [1750, 200]);
  assert.deepEqual([r.values.penAt.spot.id, r.values.penAt.spot.x, r.values.penAt.spot.y], [2, 150, 200]);
  assert.deepEqual([r.wins[0].bounds.x, r.wins[0].bounds.y], [1750 - PAD, 200 - PAD]);
  r.desk.pointer = { x: 20, y: 20 };
  await until(() => r.wins[0].through === true);
  r.panel.hide();
  await r.part.open();
  assert.deepEqual([r.panel.box().x, r.panel.box().y], [1750, 200]);
  // Off the edge it cannot go.
  r.says('nudge', { x: 200, y: -200 });
  r.says('nudge', { x: 0, y: -200 });
  assert.ok(r.panel.box().y >= 0);
});

test('it steps aside when the text comes to where it stands, and that is not kept as their choice', async (t) => {
  const doc = [{ id: 7, exe: 'winword', title: 'Letter.docx - Word', x: 0, y: 0, w: 1600, h: 860 }];
  const r = rig({ settings: { ...FAST, liveOwn: { ...FAST.liveOwn, speed: 60 } }, windows: doc, caret: { x: 300, y: 300, w: 1, h: 18 } });
  t.after(r.end);
  await r.part.open();
  await start(r);
  const was = r.panel.box();
  r.desk.caret = { x: was.x + 100, y: was.y + 200, w: 1, h: 18 };
  r.panel.lookedAt = 0;
  await until(() => overlap(r.panel.box(), lineOf({ x: r.desk.caret.x, y: r.desk.caret.y, width: 1, height: 18 })) === 0);
  assert.equal(r.values.penAt.spot, undefined);
  // Where they have just put it themselves, it stays.
  r.panel.to({ x: 600, y: 200 });
  r.desk.caret = { x: 700, y: 400, w: 1, h: 18 };
  r.panel.lookedAt = 0;
  await sleep(150);
  assert.deepEqual([r.panel.box().x, r.panel.box().y], [600, 200]);
});

test('larger, smaller, and as little as can be', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  r.panel.size(1.25);
  assert.equal(r.values.penAt.k, 1.25);
  assert.equal(r.wins[0].bounds.width, Math.round(384 * 1.25) + 2 * PAD);
  await sleep(5);
  assert.equal(r.last('size').wide, 384, 'its page is laid out as before and drawn larger');
  for (let i = 0; i < 4; i++) r.panel.size(0.75);
  assert.equal(r.values.penAt.small, true);
  await sleep(5);
  assert.equal(r.last('state').small, true);
  r.panel.size(0);
  assert.deepEqual([r.values.penAt.small, r.values.penAt.k], [false, 1]);
  // At twice the size of the letters it still fits the screen.
  const big = rig({ settings: FAST, large: 2 });
  t.after(big.end);
  await big.part.open();
  assert.ok(big.wins[0].bounds.height - 2 * PAD <= MONITOR.workArea.height);
});

test('F6 brings the keyboard to it, and Escape on its page gives it back', async (t) => {
  const r = rig({ settings: FAST });
  t.after(r.end);
  await r.part.open();
  const one = r.ctx.reach.all.find((x) => /typing/.test(x.name));
  assert.ok(one.shown());
  one.take(true);
  assert.equal(r.input.window, 99);
  r.says('keys', false);
  assert.equal(r.input.window, 7);
});
