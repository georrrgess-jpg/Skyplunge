'use strict';
// A synthetic browser on a scaled left-hand monitor. Real verification and
// OCR matching run against local buffers, with no desktop, key or service.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const lens = require('../src/main/parts/lens');
const { request, matches } = require('../src/main/easier/reading');

test('typing a follow-up on the bar keeps the browser point, changing the tab retires it', async (t) => {
  const { s, api, ask, island } = browser(t);
  await api.point(-480,234);
  api.composer(true,island);
  s.front = 99;
  assert.equal(api.recognizes(again),true);
  s.front = 41;
  api.composer(false,island);
  s.address.address = 'https://en.wikipedia.org/wiki/Moon';
  assert.match(await ask(again),/changed/);
  assert.deepEqual(s.shown,[]);
});

const word = (text, x, y, w = 44) => ({ text, x, y, w, h: 16 });
const point = 'Hey Bob, could you point out “solar wind” in this Wikipedia article?';
const again = 'I still can’t see it.';
const page = [
  [word('The', 12, 210, 20), word('Solar', 36, 210), word('wind,', 84, 210), word('travels', 132, 210)],
  [word('solar', 12, 248), word('wind', 60, 248)],
];

function browser(t, talk = Object.assign(new EventEmitter(), { active: true, use() {} })) {
  const s = {
    id: 41, pid: 102, front: 41, over: 41, title: 'Sun - Wikipedia - Google Chrome',
    area: { x: -600, y: 24, w: 480, h: 300 }, address: { hidden: false, address: 'https://en.wikipedia.org/wiki/Sun' },
    list: [{ name: 'Article', type: 50020 }], focus: { password: false }, lines: page,
    now: 0, stamp: 1, cursor: { x: -480, y: 234 }, pictures: [], reads: [], shown: [], cleared: [],
  };
  const input = Object.assign(new EventEmitter(), {
    raw: {
      foreground: () => s.front, pidOf: () => s.pid, frontWindow: () => ({ id: s.id, exe: 'chrome', title: s.title }),
      inputStamp: () => s.stamp, cursor: () => s.cursor, exeOfWindow: () => 'chrome',
    },
    foreground: () => s.front, cursor: () => s.cursor,
    frame: () => ({ ...s.area }), titleOf: () => s.title, windowAt: () => s.over, windowInfo: () => ({ scale: 1.5 }),
  });
  const display = { id: 7, bounds: { x: -800, y: 0, width: 800, height: 600 } };
  const island = Object.assign(new EventEmitter(), {
    isDestroyed: () => false, getNativeWindowHandle: () => Buffer.from([99, 0, 0, 0]),
  });
  const ctx = {
    talk, input, isWin: true, windows: () => ({ island }), onQuit: (fn) => t.after(fn), electron: { powerMonitor: new EventEmitter() },
    settings: { get: (k) => k === 'styleKit' ? { marker: 'gold' } : null },
    screen: { getDisplayNearestPoint: () => display }, toDip: ({ x, y }) => ({ x: Math.round(x / 1.5), y: Math.round(y / 1.5) }),
    eyes: { restricted: () => !!s.paused },
    parts: { signals: { show: (d, kind, data) => s.shown.push({ d, kind, data }), clear: (kind) => s.cleared.push(kind) } },
    uia: {
      focused: () => s.focus, address: (_, info, opts) => opts.privacy && s.address,
      scout: { async ask(msg) {
        if (msg.kind === 'outline') return s.list;
        s.pictures.push(msg);
        const { w, h } = s.area;
        return { w, h, bits: new Uint8Array(w * h * 4).fill(s.shade ?? 10) };
      } },
    },
    translation: { wrap: (bits) => (s.wrapped = bits) },
    agent: { reader: { able: true, async read({ plain, signal }) {
      s.reads.push({ plain, signal });
      await s.duringRead?.();
      return { w: 480, h: 300, lines: s.lines, angle: s.angle };
    } } },
  };
  const api = lens(ctx, { now: () => s.now, later(fn, ms) { s.timer = { fn, ms }; return 0; } });
  async function tick(ms = s.timer.ms) {
    s.now += ms;
    const { fn } = s.timer;
    s.timer = null;
    await fn();
  }
  const ask = async (text, opts) => (await talk.lens.match(text, { direct: 'typed', ...opts }).run()).answer;
  return { s, ctx, api, ask, tick, island, mark: () => s.shown.at(-1)?.data };
}

test('literal reading requests leave unrelated commands and unprompted follow-ups alone', () => {
  assert.deepEqual(request(point), { mode: 'mark', query: 'solar wind' });
  assert.deepEqual(request('Underline the phrase Solar wind on this page'), { mode: 'underline', query: 'Solar wind' });
  assert.deepEqual(request('Highlight every occurrence of “wind”'), { mode: 'all', query: 'wind' });
  assert.deepEqual(request(again, true), { mode: 'focus' });
  for (const text of [again, 'next match', 'help more', 'highlight the whole line', '“point out Mercury”',
    'type point out Venus', 'point out that', 'point out Saturn and click it', 'point out ' + 'x'.repeat(97)]) {
    assert.equal(request(text, false), null, text);
  }
});

test('whole words can wrap within a column but never across a mask, column gap or invalid box', () => {
  const view = { w: 480, h: 300 };
  const wrapped = [[word('Its', 10, 50), word('Earth’s', 60, 50)], [word('orbit.', 12, 72)]];
  const [hit] = matches(wrapped, "earth's orbit", view);
  assert.deepEqual(hit.marks, [{ x: 60, y: 50, w: 44, h: 16 }, { x: 12, y: 72, w: 44, h: 16 }]);
  assert.deepEqual(hit.lines[0], { x: 10, y: 50, w: 94, h: 16 });
  assert.deepEqual(matches(wrapped, 'orb', view), []);
  assert.deepEqual(matches(wrapped, 'orbit', view, [{ x: 54, y: 70, w: 20, h: 12 }]), []);
  for (const middle of [[], [word('bad', -1, 60)], [word('bad', NaN, 60)], [word('bad', 450, 60)]]) {
    const x = middle.length ? 58 : 240;
    assert.deepEqual(matches([[word('solar', 10, 60), ...middle, word('wind', x, 60)]], 'solar wind', view), []);
  }
  assert.equal(matches([Array.from({ length: 110 }, (_, i) => word('a', 4 * i, 10, 3))], 'a', view).length, 100);
});

test('the real session answers privately with a mark, a spotlight and then the full line', async (t) => {
  const b = require('./rig').rig(t), a = browser(t, b.talk), local = [];
  b.talk.on('local-caption', (c) => local.push(c));
  await b.talk.start();
  for (const options of [{}, { direct: 'typed', by: { id: 5 } }, { direct: 'typed', reviewed: true }, { direct: 'typed', whole: true }]) {
    await b.talk.submit(point, options);
  }
  b.talk.onPartial('Point out solar wind', true);
  assert.equal(a.s.pictures.length, 0);
  await b.talk.submit(point, { direct: 'typed', anchor: 41 });
  assert.equal(local.at(-1).read, false);
  assert.match(local.at(-1).text, /1 of 2/);
  assert.equal(a.s.shown[0].kind, 'reading');
  assert.equal(a.s.shown[0].d.id, 7);
  assert.deepEqual(a.mark(), { mode: 'mark', index: 0, count: 2, ink: 'gold', boxes: [{ x: 424, y: 156, w: 61, h: 11 }] });
  const turn = {};
  b.talk.speechStart();
  b.talk.speechEnd(true);
  await b.talk.onFinal(again, turn);
  assert.equal(turn.lens, true);
  assert.equal(local.at(-1).read, true);
  assert.equal(a.mark().mode, 'focus');
  b.talk.onRevised('Point out another word', turn);
  assert.equal(a.s.reads.length, 2);
  await b.talk.submit('Highlight the whole line', { direct: 'typed' });
  assert.equal(a.mark().mode, 'line');
  assert.deepEqual(a.mark().boxes, [{ x: 408, y: 156, w: 109, h: 11 }]);
  assert.deepEqual([b.requests, b.asides, b.log], [[], [], []]);
  assert.doesNotMatch(JSON.stringify([b.agent.history, b.talk.lastLine, b.captions, a.s.shown]), /solar|wind|wikipedia|travels/i);
  assert.ok(a.s.pictures.every((m) => m.kind === 'picture' && m.single && m.hwnds.length === 1 && m.hwnds[0] === 41));
  assert.ok(a.s.reads.every((r) => r.plain));
});

test('repeated matches wrap and every follow-up checks the current page again', async (t) => {
  const { s, ask, mark, api } = browser(t);
  await ask(point);
  for (const [text, index] of [['previous match', 1], ['next one', 0], ['show the last occurrence', 1], ['first result', 0]]) {
    await ask(text);
    assert.equal(mark().index, index);
    assert.equal(mark().boxes[0].y, index ? 181 : 156);
  }
  await ask('Show all of them');
  assert.equal(mark().mode, 'all');
  assert.equal(mark().boxes.length, 2);
  s.lines = [page[1]];
  await ask('Next match');
  assert.deepEqual([mark().count, mark().index, mark().mode, mark().boxes[0].y], [1, 0, 'mark', 181]);
  s.lines = [];
  assert.match(await ask(again), /visible|scroll/i);
  assert.equal(s.shown.length, 7);
  assert.equal(s.cleared.at(-1), 'reading');
  assert.equal(api.recognizes(again), false);
});

test('a partly covered page reports only the marks it could show', async (t) => {
  const { ctx, ask, mark } = browser(t);
  ctx.input.windowAt = (_, y) => y < 260 ? 41 : 72;
  const answer = await ask('Highlight every occurrence of “solar wind”');
  assert.match(answer, /covered|obscured/i);
  assert.doesNotMatch(answer, /2 visible/i);
  assert.equal(mark().boxes.length, 1);
});

test('the trusted composer can hold a typed follow-up, but another foreground window ends it', async (t) => {
  for (const switched of [false, true]) {
    const { s, ask, mark, island, api, tick } = browser(t);
    await ask(point);
    api.composer(true, island);
    s.front = 99;
    await tick(2000);
    assert.equal(s.cleared.at(-1), 'reading');
    assert.equal(s.pictures.length, 2);
    assert.equal(api.recognizes(again), true);
    if (switched) {
      s.front = 112;
      await tick();
      assert.equal(api.recognizes(again), false);
      assert.equal(s.pictures.length, 2);
    } else {
      s.front = 41;
      api.composer(false, island);
      await ask(again, { anchor: 41 });
      assert.equal(mark().mode, 'focus');
      assert.equal(s.reads.length, 2);
    }
    assert.equal(island.listenerCount('blur'), 0);
  }
});

test('a wheel turn retires stale marks without another picture until the user asks again', async (t) => {
  const { s, tick, ask, mark } = browser(t);
  await ask(point);
  s.stamp++;
  s.cursor = { x: -460, y: 204 };
  await tick();
  assert.equal(s.cleared.length, 0);
  s.stamp++;
  s.lines = [page[1]];
  await tick();
  assert.deepEqual(s.cleared, ['reading']);
  assert.equal(s.pictures.length, 2);
  await ask(again);
  assert.equal(mark().mode, 'focus');
  assert.equal(mark().boxes[0].y, 181);
  assert.equal(s.reads.length, 2);
});

test('control names still use accessibility, while quoted words use reading', async (t) => {
  const { s, ctx, ask } = browser(t);
  const calls = [];
  ctx.uia.outline = async (id) => { calls.push(['outline', id]); return { hwnd: id, items: [] }; };
  ctx.uia.controls = async (id) => { calls.push(['controls', id]); return { items: [] }; };
  await ask('Highlight the links on this page');
  await ask('Point to the Save button in this window');
  await ask('Point to the text box on this page');
  assert.deepEqual(calls, [['outline', 41], ['controls', 41], ['controls', 41]]);
  assert.equal(s.pictures.length, 0);
  await ask('Highlight “links” on this page');
  assert.equal(s.reads.length, 1);
});

test('a recent pointer target can be spotlighted without another move, click or screenshot', async (t) => {
  const { s, ctx, api, ask, mark, tick } = browser(t);
  const item = { type: 50000, name: 'Save', x: -480, y: 234, w: 50, h: 24 };
  const input = [];
  ctx.uia.controls = async () => ({ items: [item], total: 1, enabled: 1 });
  ctx.uia.lookAt = async () => ({ ...item, mine: true });
  ctx.input.glide = async (x, y) => input.push(['glide', x, y]);
  ctx.input.click = async () => input.push(['click']);
  assert.match(await ask('Point to the Save button in this window'), /pointed/i);
  assert.equal(api.recognizes('next match'), false);
  await ask(again, { direct: 'spoken' });
  assert.equal(mark().pointer, true);
  assert.equal(mark().mode, 'focus');
  const [box] = mark().boxes;
  assert.deepEqual([box.x + box.w / 2, box.y + box.h / 2], [480, 156]);
  assert.deepEqual(input, [['glide', -480, 234]]);
  assert.deepEqual([s.pictures, s.reads], [[], []]);
  s.stamp++;
  await tick();
  assert.equal(api.recognizes(again), false);
});

test('a point from a different typed window or behind another window cannot be replayed', async (t) => {
  for (const anchor of [41, 65]) {
    const { s, api, ask } = browser(t);
    await api.point(-480, 234);
    if (anchor === 41) s.over = 65;
    assert.match(await ask(again, { anchor }), /changed|again/i);
    assert.deepEqual([s.pictures, s.reads, s.shown], [[], [], []]);
  }
});

test('direct input, an idle session and the original foreground are required before a picture', async (t) => {
  const { s, ctx, ask } = browser(t);
  for (const opts of [{ direct: null }, { direct: 'job' }, { direct: 'spoken', practice: true }, { anchor: 50 }]) {
    assert.match(await ask(point, opts), /directly|window changed/i);
  }
  ctx.agent.running = true;
  assert.match(await ask(point), /finish/i);
  ctx.agent.running = false;
  s.paused = true;
  assert.match(await ask(point), /paused/i);
  s.paused = false;
  assert.match(await ask('Point out “password is example”'), /private/i);
  s.address.hidden = true;
  assert.match(await ask(point), /private/i);
  s.address.hidden = false;
  s.focus.password = true;
  assert.match(await ask(point), /private/i);
  s.focus.password = false;
  s.title = 'Incognito - Google Chrome';
  assert.match(await ask(point), /private/i);
  assert.deepEqual([s.pictures, s.reads, s.shown], [[], [], []]);
});

test('browser chrome and edit fields are blanked before OCR and excluded from matches', async (t) => {
  const { s, ask } = browser(t);
  s.list.push({ type: 50004, x: -535, y: 242, w: 120, h: 20 });
  s.lines = [[word('solar wind', 18, 84)], page[0]];
  assert.match(await ask(point), /visible|scroll/i);
  const pixel = (x, y) => s.wrapped[4 * (y * 480 + x)];
  assert.deepEqual([pixel(18, 84), pixel(45, 210), pixel(260, 250)], [255, 255, 10]);
  assert.equal(s.shown.length, 0);
});

test('switching tabs or windows, scrolling during OCR, obstruction and failed OCR cannot paint an old mark', async (t) => {
  for (const change of [
    (s) => { s.front++; }, (s) => { s.pid++; }, (s) => { s.area.x++; }, (s) => { s.title = 'Another article'; },
    (s) => { s.address.address += '_new'; }, (s) => { s.shade = 230; }, (s) => { s.over = 72; },
    (s) => { s.angle = 90; }, () => { throw new Error('private failure detail'); },
  ]) {
    const { s, ask, api } = browser(t);
    s.duringRead = () => change(s);
    const answer = await ask(point);
    assert.match(answer, /changed|moved|view|line up|safely/i);
    assert.doesNotMatch(answer, /private failure detail/);
    assert.equal(s.shown.length, 0);
    assert.equal(api.recognizes(again), false);
  }
});

test('clearing during recognition invalidates its late result', async (t) => {
  const { s, ctx, ask, api } = browser(t);
  s.duringRead = () => ctx.talk.emit('clear');
  await ask(point);
  assert.equal(s.reads.length, 1);
  assert.equal(s.shown.length, 0);
  assert.equal(api.recognizes(again), false);
});

test('active highlights and follow-ups end on timeout, loss of focus, lock, stop, or an explicit clear', async (t) => {
  for (const end of [
    async ({ tick }) => tick(30000),
    async ({ s, tick }) => { s.front = 70; await tick(); },
    async ({ s, tick }) => { s.paused = true; await tick(); },
    ({ ctx }) => ctx.electron.powerMonitor.emit('lock-screen'),
    ({ ctx }) => ctx.talk.emit('stopped'),
    ({ ctx }) => ctx.talk.emit('account-changed'),
    ({ ask }) => ask('Clear spotlight'),
  ]) {
    const a = browser(t);
    await a.ask(point);
    assert.equal(a.api.recognizes(again), true);
    await end(a);
    assert.deepEqual(a.s.cleared, ['reading']);
    assert.equal(a.api.recognizes(again), false);
    assert.equal(a.s.reads.length, 1);
  }
});
