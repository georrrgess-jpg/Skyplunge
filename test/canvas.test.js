'use strict';
// The board without a window: what it promises to the other parts of Bob.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const makeBoard = require('../src/main/parts/canvas');
const { boardPhrase } = require('../src/main/drawing/phrases');
const { Clip } = require('../src/main/clip');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function bench(t) {
  const sent = [], heard = {}, skills = [], log = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const win = {
    webContents: { on() {} }, visible: false, through: true, on: (e, fn) => (win[`on${e}`] = fn), isDestroyed: () => false, isVisible: () => win.visible, getBounds: () => ({ x: 0, y: 0, width: 1000, height: 700 }), setBounds() {}, setAlwaysOnTop() {},
    setContentProtection: (on) => (win.secret = on), setIgnoreMouseEvents: (on) => (win.through = on), showInactive: () => (win.visible = true), hide: () => (win.visible = false),
  };
  let made = 0;
  const input = Object.assign(new EventEmitter(), { listWindows: () => [{ id: 1, title: 'Letter - Word', exe: 'winword', front: true }], bobMovedLast: false });
  const values = { accent: '#FFB020', boardDark: false };
  const ctx = {
    app: { getPath: () => dir }, input, agent: Object.assign(new EventEmitter(), { note: (n) => log.push(`note ${n}`), approval: null }), ROOT: path.join(__dirname, '..'), FLOATING: { focusable: false },
    screen: { point: { x: 5, y: 5 }, getCursorScreenPoint: () => ctx.screen.point }, eyes: { current: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 700 } }) },
    settings: { get: (k) => values[k], set: (p) => Object.assign(values, p), view: () => values },
    clipboard: {
      write: async ([i]) => void (ctx.copied = i.parts), writeText: async (s) => void (ctx.copied = { 'text/plain': s }), clear: () => (ctx.copied = {}),
      read: async () => [{ types: Object.keys(ctx.copied || {}), getType: async (k) => ctx.copied[k] }], readText: async () => (await ctx.copied?.['text/plain']?.text?.()) ?? ctx.copied?.['text/plain'] ?? '',
    },
    ClipboardItem: class { constructor(parts) { this.parts = parts; } },
    talk: { inked: false, request: 1, use: (s) => skills.push(s), perform: async (s) => (log.push(s.kind), (ctx.pasted = Object.keys(ctx.copied))) },
    makeWindow: (page, options) => {
      made++;
      assert.equal(page, 'canvas');
      assert.equal(options.focusable, false);
      setTimeout(() => heard['canvas:ready'](), 1);
      return win;
    },
    send: (w, channel, data) => {
      sent.push({ channel, data });
      if (channel === 'canvas:export') setTimeout(() => heard['canvas:made']({ job: data.job, data: new Uint8Array([1, 2, 3]) }), 1);
      if (channel === 'canvas:strokes') setTimeout(() => heard['canvas:made']({ job: data.job }), 1);
    },
    listen: (_w, channel, fn) => (heard[channel] = fn), windows: () => ({}), onSettings: (fn) => (heard.settings = fn), onQuit: (fn) => t.after(fn),
  };
  ctx.clip = new Clip(ctx);
  const board = makeBoard(ctx);
  const say = async (text) => {
    ctx.talk.request++;
    const found = skills[0].match(text, {});
    return found ? found.run() : undefined;
  };
  return { board, ctx, win, sent, heard, log, dir, values, say, windows: () => made, last: (c) => sent.filter((s) => s.channel === c).at(-1)?.data };
}
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text font-family="Nunito">Hi</text></svg>';

test('shows a picture, changes it under the same id, and says what is there', async (t) => {
  const b = bench(t);
  assert.equal(b.board.current(), null);
  assert.equal(b.windows(), 0, 'no window before it is needed');
  const id = b.board.show({ kind: 'picture', title: 'A cat', waiting: { title: 'Painting a cat' } });
  await sleep(10);
  assert.equal(b.last('canvas:show').waiting.title, 'Painting a cat');
  assert.ok(b.win.visible && b.win.secret, 'visible, but not for a camera');
  assert.equal(b.board.show({ id, image: 'data:image/png;base64,AAAA', source: 'picture a cat' }), id);
  await sleep(10);
  assert.equal(b.last('canvas:show').waiting, null, 'the wait is over');
  assert.equal(b.last('canvas:show').title, 'A cat');
  const now = b.board.current();
  assert.deepEqual([now.id, now.kind, now.title, now.source, now.image], [id, 'picture', 'A cat', 'picture a cat', 'data:image/png;base64,AAAA']);
  assert.equal(b.board.close('another'), false);
  assert.ok(b.board.close());
  assert.equal(b.board.current(), null);
});

test('buttons reach whoever added them', async (t) => {
  const b = bench(t), pressed = [];
  b.board.onAction((a) => pressed.push(a));
  const id = b.board.show({ kind: 'picture', title: 'A cat', svg: SVG, actions: [{ id: 'again', label: 'Another one' }] });
  await sleep(10);
  assert.deepEqual(b.last('canvas:show').actions, [{ id: 'again', label: 'Another one' }]);
  await b.heard['canvas:act']({ name: 'action', id: 'again' });
  assert.deepEqual(pressed, [{ id, action: 'again' }]);
});

test('strokes resolve when they are painted, and only for what is on the board', async (t) => {
  const b = bench(t);
  const id = b.board.show({ kind: 'picture', title: 'A cat', svg: SVG });
  await b.board.strokes(id, { width: 10, height: 10, strokes: [{ d: 'M0 0L5 5', color: '#f00', width: 1 }], ms: 100 });
  assert.equal(b.last('canvas:strokes').strokes.length, 1);
  const before = b.sent.length;
  await b.board.strokes('gone', { width: 10, height: 10, strokes: [] });
  assert.equal(b.sent.length, before);
});

test('copies and saves, with the typeface inside an SVG and never over an older file', async (t) => {
  const b = bench(t);
  await assert.rejects(b.board.copy(), /nothing on the board/);
  b.board.show({ kind: 'diagram', title: 'Plan: A/B?', svg: SVG });
  await b.board.copy();
  assert.equal(b.ctx.copied['image/png'].size, 3);
  assert.equal(b.last('canvas:export').scale, 2);
  assert.match(b.last('canvas:export').svg, /@font-face/);
  await b.board.copy(null, 'svg');
  assert.match(await b.ctx.copied['text/plain'].text(), /^<svg [^>]*><style>@font-face/);
  const one = await b.board.save(), two = await b.board.save();
  assert.equal(path.basename(one), 'Plan A B.png');
  assert.equal(path.basename(two), 'Plan A B (2).png');
  assert.equal(path.dirname(one), path.join(b.dir, 'Bob'));
});

test('takes the mouse only while the user is on the panel, never from Bob himself', async (t) => {
  const b = bench(t);
  b.board.show({ kind: 'picture', title: 'A cat', svg: SVG });
  await sleep(10);
  b.heard['canvas:rect']({ x: 100, y: 100, w: 300, h: 200 });
  await sleep(70);
  assert.equal(b.win.through, true);
  b.ctx.screen.point = { x: 200, y: 200 };
  await sleep(70);
  assert.equal(b.win.through, false);
  b.ctx.input.bobMovedLast = true;
  b.ctx.input.emit('glide', { x: 200, y: 200 });
  assert.equal(b.win.through, true, 'Bob clicks what is underneath');
  await sleep(70);
  assert.equal(b.win.through, true);
  b.ctx.input.bobMovedLast = false;
  await sleep(70);
  b.heard['canvas:out']();
  assert.equal(b.win.through, true, 'at once when the pointer leaves');
});

test('nothing lies outside of the paper while a diagram grows', async (t) => {
  const { SceneView, paperFor } = await import('../src/renderer/canvas-scene.js');
  const frames = [], view = Object.create(SceneView.prototype), box = () => view.at.split(' ').map(Number);
  view.svg = { setAttribute: (_n, v) => (view.at = v) };
  Object.assign(globalThis, { requestAnimationFrame: (fn) => frames.push(fn), cancelAnimationFrame: () => (frames.length = 0) });
  t.after(() => (delete globalThis.requestAnimationFrame, delete globalThis.cancelAnimationFrame));
  // As its lines arrive, in the middle of the motion before.
  let room = null;
  for (const need of [{ w: 300, h: 200 }, { w: 320, h: 420 }, { w: 640, h: 430 }, { w: 620, h: 900 }]) {
    room = paperFor(need, true, room);
    view.zoomTo(room, need, false);
    // The clock of a frame may stand a little before that of the page.
    for (const ms of [-9, 5, 90, 200]) {
      const [, , w, h] = box();
      assert.ok(w >= need.w && h >= need.h, `${need.w}x${need.h} on ${w}x${h}`);
      frames.shift()?.(performance.now() + ms);
    }
  }
  assert.deepEqual(paperFor({ w: 300, h: 190 }, true, room), room, 'and it is not a new sheet for every line');
  const end = paperFor({ w: 620, h: 900 }, false, room);
  view.zoomTo(end, end, false);
  while (frames.length) frames.shift()(performance.now() + 2000);
  assert.deepEqual(box(), [0, 0, 620, 900]);
});

const bar = { kind: 'diagram', shown: 'bar', title: 'Sales by quarter' };

test('understands what people say about it', () => {
  const act = (s, o) => boardPhrase(s, { on: bar, fresh: true, ...o })?.act;
  for (const s of ['Copy that.', 'copy the diagram', 'Bob, can you copy the chart to my clipboard please?', 'copy it as a picture', 'copy the sales chart', 'copy the chart you made']) assert.equal(act(s), 'copy', s);
  for (const s of ['Save the diagram', 'save that', 'download the chart', 'save the picture to my computer', 'save the new bar chart']) assert.equal(act(s), 'save', s);
  for (const s of ['Close the diagram', 'hide the chart', 'close the board', 'clear the board', 'put the chart away']) assert.equal(act(s), 'close', s);
  for (const s of ['Put it in my document', 'insert the chart into this document', 'paste the chart here', 'add the diagram to my Word document']) assert.equal(act(s), 'insert', s);
  const get = (s, o) => boardPhrase(s, { on: bar, fresh: true, ...o });
  assert.deepEqual(get('make it bigger'), { act: 'view', arg: 'bigger' });
  assert.deepEqual(get('make it a bit smaller'), { act: 'view', arg: 'smaller' });
  assert.deepEqual(get('Move it to the left'), { act: 'view', arg: 'left' });
  assert.deepEqual(get('make the diagram dark'), { act: 'look', arg: true });
  assert.deepEqual(get('zoom in'), { act: 'view', arg: 'in' });
  assert.deepEqual(get('make it a table'), { act: 'kind', arg: 'table' });
  // With something drawn on the screen, "it" is that.
  assert.equal(act('make it bigger', { inked: true }), undefined);
  assert.equal(act('make the diagram bigger', { inked: true }), 'view');
  // Not about the board at all, or about something else than what is there.
  for (const s of ['close it', 'close the window', 'save the document', 'copy the first paragraph', 'copy the file', 'put it in the bin', 'remove the last row', 'close the tab', 'save it as budget', 'paste it here', 'paste that in my document', 'copy the pie chart', 'save the mind map', 'close the revenue chart', 'delete the table', 'copy the table', 'save the plan']) assert.equal(act(s), undefined, s);
});

test('what is said later, about their own documents, is left alone', () => {
  const act = (s, on = bar, more) => boardPhrase(s, { on, ...more })?.act;
  const everyday = ['save it', 'copy this', 'copy that', 'zoom in', 'zoom out', 'paste it here', 'put it in my document', 'make it bigger', 'make this a pie chart', 'move it to the left', 'make it dark', 'remove the table', 'clear the table', 'copy the table', 'copy the chart', 'close the chart', 'save the picture', 'insert the image here', 'delete the picture', 'clear the canvas', 'turn it sideways'];
  for (const on of [bar, { kind: 'diagram', shown: 'table', title: 'Phones' }, { kind: 'picture', title: 'A cat' }]) for (const s of everyday) assert.equal(act(s, on), undefined, `${s} (${on.shown})`);
  // What can only be on the board is understood at any time.
  for (const [s, on, want] of [['copy the diagram', bar, 'copy'], ['close the board', bar, 'close'], ['save the mind map', { kind: 'diagram', shown: 'mind', title: 'Trip' }, 'save'], ['hide the flowchart', { kind: 'diagram', shown: 'flow', title: 'Order' }, 'close'], ['copy the chart you made', bar, 'copy'], ['save the drawing', { kind: 'picture', title: 'A cat' }, 'save'], ['copy the picture of the cat', { kind: 'picture', title: 'A cat' }, undefined]]) assert.equal(act(s, on), want, s);
  // Still at the same window, "the chart" is the one on the board, but "it" may be anything.
  assert.equal(act('copy the chart', bar, { near: true }), 'copy');
  assert.equal(act('copy it', bar, { near: true }), undefined);
  assert.equal(act('remove the chart', bar, { near: true }), undefined);
});

test('"it" is the board right after it was drawn, and no longer once they do something else', async (t) => {
  const b = bench(t);
  let front = 1;
  b.ctx.input.listWindows = () => [{ id: front, title: 'Letter', front: true }];
  b.board.show({ kind: 'picture', title: 'A cat', svg: SVG });
  await sleep(10);
  assert.match((await b.say('save it')).answer, /Saved/);
  assert.match((await b.say('copy that')).answer, /Copied/, 'one after the other');
  front = 2;
  assert.equal(await b.say('save it'), undefined, 'another window');
  assert.match((await b.say('save the drawing')).answer, /Saved/);
  assert.match((await b.say('copy it')).answer, /Copied/, 'they came back to it');
  b.ctx.talk.request += 1; // something else was asked for in between
  assert.equal(await b.say('zoom in'), undefined);
  b.heard['canvas:rect']({ x: 0, y: 0, w: 300, h: 200 });
  await sleep(70);
  b.ctx.screen.point = { x: 150, y: 90 };
  await sleep(120);
  assert.equal(await b.say('zoom in').then((r) => r?.answer), '', 'they moved the pointer onto it');
});

test('a pointer says that they look at the board only when they moved it there, and only for a while', async (t) => {
  const b = bench(t), real = Date.now;
  let late = 0;
  t.mock.method(Date, 'now', () => real() + late);
  b.ctx.screen.point = { x: 990, y: 690 }; // what the system says until it has looked again
  b.board.show({ kind: 'diagram', title: 'Coffee', svg: SVG });
  await sleep(10);
  b.heard['canvas:rect']({ x: 100, y: 100, w: 300, h: 200 });
  await sleep(70);
  b.ctx.screen.point = { x: 150, y: 120 }; // where it has been all the time
  await sleep(70);
  const chores = () => (b.ctx.talk.request += 2), theirs = async (why) => { for (const s of ['save it', 'copy this', 'make it bigger']) assert.equal(await b.say(s), undefined, `${s}: ${why}`); };
  chores();
  assert.equal(b.win.through, false, 'the board can be used at once all the same');
  await theirs('the pointer lay there before');
  b.ctx.screen.point = { x: 152, y: 121 };
  await sleep(70);
  await theirs('somebody touched the table');
  b.heard['canvas:rect']({ x: 120, y: 60, w: 320, h: 260 });
  await sleep(70);
  await theirs('the board moved, not the pointer');
  b.ctx.input.gliding = true;
  b.ctx.screen.point = { x: 220, y: 160 };
  await sleep(70);
  assert.equal(b.win.through, true, 'Bob on his way to something underneath');
  Object.assign(b.ctx.input, { gliding: false, bobMovedLast: true });
  await sleep(70);
  b.ctx.input.bobMovedLast = false;
  await sleep(70);
  await theirs('Bob moved it');
  b.ctx.screen.point = { x: 260, y: 180 };
  await sleep(70);
  assert.match((await b.say('copy this')).answer, /Copied/, 'now they did');
  chores();
  late = 14000;
  assert.match((await b.say('copy this')).answer, /Copied/);
  chores();
  late = 16000;
  await theirs('that was a while ago');
  b.ctx.screen.point = { x: 200, y: 150 };
  await sleep(70);
  b.ctx.screen.point = { x: 700, y: 600 };
  await sleep(70);
  await theirs('they moved on');
  // A click or a drag on it counts as well.
  b.heard['canvas:hold'](true);
  b.heard['canvas:hold'](false);
  assert.match((await b.say('copy this')).answer, /Copied/);
  chores();
  // New settings paint it again, which is no sign of the user.
  b.board.onLook(() => b.board.show({ kind: 'diagram', title: 'Coffee', svg: SVG, id: b.board.current().id }));
  b.heard.settings(b.values);
  await theirs('only the paint is new');
});

test('what was wrong with a diagram is forgotten when the job is stopped', async (t) => {
  t.after(() => sleep(30)); // the board opens a moment later
  const { agent } = bench(t).ctx, { run } = require('../src/main/packs/drawing').ops.diagram;
  agent.sketch.begin('bar Costs');
  for (const l of ['Rent: $1,200', 'Food: 450 €']) agent.sketch.add(l);
  const said = await run(agent, { end: true }, { batch: { notes: [] } }).catch((e) => e.message);
  assert.match(said, /different units/);
  agent.lastReport = `Ran 3 commands. ${said} 1 later command was not run.`;
  agent.emit('finished');
  assert.equal(agent.lastReport, 'Ran 3 commands.  1 later command was not run.');
});

test('phrases do nothing without a board, and work at once with one', async (t) => {
  const b = bench(t);
  assert.equal(await b.say('copy that'), undefined);
  b.board.show({ kind: 'diagram', title: 'Plan', svg: SVG });
  await sleep(10);
  assert.match((await b.say('copy that')).answer, /Copied/);
  await b.ctx.clipboard.writeText('what they had copied');
  assert.match((await b.say('put it in my document')).answer, /There you go/);
  assert.equal(b.log.at(-1), 'paste');
  assert.deepEqual(b.ctx.pasted, ['image/png']);
  await sleep(900);
  assert.equal(await b.ctx.clipboard.readText(), 'what they had copied', 'and it is there again');
  await b.say('make it dark');
  assert.equal(b.values.boardDark, true);
  await b.say('close the diagram');
  assert.equal(b.board.current(), null);
});
