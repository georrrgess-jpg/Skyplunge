'use strict';
// A synthetic foreground window and a local text-only transport. These tests
// neither open a real window nor use anyone's screen, credentials or credit.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const install = require('../src/main/parts/translation');
const { Translation } = require('../src/main/translation/session');
const { current, inspect, snapshot, read } = require('../src/main/translation/target');
const { linesOf, sentences, compare, unchanged, privateLine } = require('../src/main/translation/layout');
const { cacheKey, parse, prepare, translate } = require('../src/main/translation/request');
const { protect } = require('../src/main/private-view');

const word = (text, x = 20, y = 160, w = 110, h = 14) => ({ x, y, w, h, text });
const image = (v = 245) => ({ w: 400, h: 256, bits: new Uint8Array(400 * 256 * 4).fill(v) });
const pixel = (x, y) => (400 * y + x) * 4;
const mockWindow = () => Object.assign(new EventEmitter(), {
  webContents: new EventEmitter(), isDestroyed() { return !!this.gone; }, isFocused: () => true,
  isVisible() { return !!this.shown && !this.gone; }, showInactive() { this.shown = true; },
  setAlwaysOnTop() {}, setIgnoreMouseEvents(v, o) { this.clickThrough = v && o.forward; },
  setContentProtection(v) { this.protected = v; }, destroy() { this.gone = true; this.emit('closed'); },
});
function lab() {
  const data = {
    source: { id: 44, exe: 'notepad', front: true, title: 'New paper' },
    title: 'New paper', front: 44, pid: 227, area: { x: -400, y: 100, w: 400, h: 256 },
    address: { hidden: false, address: 'https://example.org/news' },
    focus: { password: false }, list: [{ type: 50020, name: 'Page' }],
    frame: image(), lines: [[word('Próxima estación')]], windows: {}, heard: {}, sent: [], asks: [], calls: [], paid: [], ocr: [],
  };
  const home = mockWindow(), island = Object.assign(mockWindow(), {
    getNativeWindowHandle: () => Buffer.from([97, 0, 0, 0, 0, 0, 0, 0]),
  });
  home.showInactive();
  const talk = Object.assign(new EventEmitter(), {
    request: 1, active: true, use(skill) { data.skill = skill; }, addCost(...args) { data.paid.push(args); },
  });
  const ctx = {
    isWin: true, talk, settings: { key: () => true }, parts: {}, electron: { powerMonitor: new EventEmitter() }, windows: () => ({ island }),
    input: {
      raw: { foreground: () => data.front, pidOf: () => data.pid, frontWindow: () => ({ ...data.source }) },
      listWindows: () => [data.source], titleOf: () => data.title, frame: () => ({ ...data.area }), focusWindow(id) { data.front = id; },
      windowInfo: () => ({ ...data.area, scale: 1 }),
    },
    uia: {
      address: (id, info, opts) => opts?.privacy ? data.address : null, focused: () => data.focus,
      scout: { async ask(msg) {
        data.asks.push(msg);
        if (msg.kind === 'outline') return data.list;
        if (msg.kind !== 'picture') throw new Error('Unexpected request');
        data.afterPicture?.();
        return structuredClone(data.frame);
      } },
    },
    translation: { wrap: async (bits) => { data.wrapped = bits; return Buffer.from('local'); } },
    agent: {
      limit: 1, spent: 0,
      reader: { able: true, ready: async () => ({ all: ['es-ES', 'en-US'] }),
        read: async (request) => { data.ocr.push(request); data.afterRead?.(); return { w: 400, h: 256, lines: data.lines }; } },
      thrift: { session: 3, pick: () => ({ model: 'fake', tier: 'default', effort: 'low' }), cost: () => 0.0015 },
      socket: { async once(body, options) {
        options.beforeSend?.();
        const sent = JSON.parse(body.input[0].content[0].text);
        data.calls.push({ body, sent, options });
        if (data.reply) return data.reply(options);
        const text = JSON.stringify(sent.groups.flat().map(([n]) => [n, 'Next stop ' + n]));
        return { output: [{ type: 'message', content: [{ text }] }] };
      } },
    },
    screen: { screenToDipRect: (_, box) => box, getDisplayMatching: () => ({ workArea: { x: -800, y: 0, width: 800, height: 600 } }) },
    makeWindow(name, box) {
      const win = data.windows[name] = Object.assign(mockWindow(), { box });
      queueMicrotask(() => data.heard[name === 'translation' ? 'translation:sheet' : 'translation:ready']());
      return win;
    },
    send: (win, name, value) => data.sent.push({ win, name, value }),
    listen: (_, name, fn) => { data.heard[name] = fn; },
    home: { tell() {}, page: (_, handlers) => { data.page = handlers; }, window: () => home },
  };
  return { data, ctx, home, island };
}

test('spatial grouping respects columns, sentence ends, RTL, ink weight and edge colors', () => {
  const frame = image();
  for (let y = 20; y < 34; y++) frame.bits.fill(16, pixel(20, y), pixel(96, y));
  const rows = linesOf([
    [word('Viaje', 20, 20, 56), word('a la', 82, 20, 44), word('Menú', 250, 20, 50)],
    [word('estación.', 22, 39, 91)], [word('Salida', 20, 57)], [word('نص', 210, 199, 24), word('عربي', 170, 199, 34)],
  ], frame);
  assert.deepEqual(sentences(rows).map((s) => s.map((l) => l.text)), [['Viaje a la', 'estación.'], ['Menú'], ['Salida'], ['نص عربي']]);
  assert.equal(rows[0].bg, 'rgb(245, 245, 245)');
  assert.equal(rows[0].fg, 'rgb(16, 16, 16)');
  assert.equal(rows[0].weight, 700);
  assert.equal(rows[1].weight, 400);
  assert.equal(rows[0].size, 17);
  assert.ok(rows.at(-1).rtl);
});

test('a full stop without a space is not an address, and real addresses, paths and mails still stay on the PC', () => {
  const ordinary = ['Mr.Smith', 'Mr. Smith is here.', 'Node.js', 'Vue.js and Node.js work together', 'Bonjour . Comment allez-vous ?', 'Bonjour .', 'C’est la fin.Le lendemain il part.',
    'Das ist aus.De facto beginnt es neu.', 'Es war spät.Es regnete.', 'z.B. so', 'S.A.S. Dupont', 'St.Pauli', 'Dr.med. Weber', 'usw.und so weiter', 'ASP.NET', 'Installez .NET', 'Choose a file: report.pdf',
    'Version 2.10.3', 'Kapitel 3.Einleitung', 'Привет.Как дела?', 'Fin.Vraiment?', 'Sí . No . Tal vez', 'Bitte warten...Danke', 'Page 3.5', 'U.S.A. today'];
  for (const text of ordinary) assert.equal(privateLine(text), false, text);
  const links = ['example.org', 'Go to example.com now', 'Example.com', 'EXAMPLE.COM', 'shop.example.co.uk', 'example . com', 'example .com/news', 'example.de.', '(example.fr)', 'example.photography', 'exämple.de', 'example.unknownend/page',
    'example.unknownend?x=1', 'example.unknownend:8080', 'www.example', 'www . example', 'https://example', 'https : //example', 'file:///x', 'file:\\\\server', 'someone@example', 'C:\\Users', 'c:/x', '192.168.0.1',
    'mailto:x', 'пример.рф', 'xn--bcher-kva.xn--p1ai', 'news.example.museum, today', 'Example.Com'];
  for (const text of links) assert.equal(privateLine(text), true, text);
});

test('a last line of only one Arabic or Hebrew word belongs to the sentence above it', () => {
  const frame = image();
  for (const [first, last] of [[['هذا', 'نص', 'طويل'], 'جدا'], [['זה', 'משפט', 'ארוך'], '«מאוד»']]) {
    const rows = linesOf([first.map((text, i) => word(text, 330 - 60 * i, 20, 50)), [word(last, 340, 39, 40)]], frame);
    assert.deepEqual(rows.map((r) => r.rtl), [true, true]);
    assert.deepEqual(sentences(rows).map((s) => s.length), [2]);
  }
  assert.equal(linesOf([[word('Hola')]], frame)[0].rtl, false);
  assert.equal(linesOf([[word('2024')], [word('Hola')]], frame)[0].rtl, false);
});

test('what a translation costs is shown as soon as it is paid, not only once it is drawn', async (t) => {
  const { data, ctx } = lab(), tr = new Translation(ctx), told = [];
  t.after(() => tr.stop());
  ctx.home.tell = (_, state) => told.push([state.usd, state.stage]);
  await tr.start('English');
  assert.equal(data.calls.length, 1);
  assert.ok(told.some(([usd, stage]) => usd === 0.0015 && /^Translating/.test(stage)), JSON.stringify(told));
});

test('new areas use sight and the input is a single batch of only distinct new text, per language', () => {
  const frame = image(), first = compare(null, frame);
  assert.equal(first.areas.length, 1);
  assert.deepEqual(compare(first.gray, frame).areas, []);
  frame.bits.fill(22, pixel(100, 44), pixel(132, 44));
  const { areas } = compare(first.gray, frame);
  assert.ok(areas[0].w < 0.25);
  assert.deepEqual(unchanged([word('Still'), word('New', 96, 41)], areas, frame), [word('Still')]);
  const cache = new Map([[cacheKey('English', 'Café'), 'Coffee']]);
  const groups = [[word('Cafe\u0301'), word('Hola'), word('amigos')], [word('Hola')], [word('example.org')], [word('Password: hidden')]];
  const packet = prepare(groups, 'English', cache);
  assert.deepEqual(packet.items, [[[1, 'Hola'], [2, 'amigos']]]);
  assert.equal(prepare(groups, 'Welsh', cache).keys.length, 3);
  assert.throws(() => prepare(groups, 'invalid', cache), /language/);
  assert.ok(parse('[[2,"friends"],[1,"Hello"]]', packet));
  for (const text of ['{}', '[]', '[[1,"Only one"]]', '[[2,"A"],[2,"B"]]', '[[1,"a"],[3,"b"]]', '[[1,"а\\u202e"],[2,"b"]]']) {
    assert.equal(parse(text, packet), null);
  }
});

test('private, unknown, protected and game windows fail closed without any capture', async () => {
  const { data, ctx } = lab(), signal = new AbortController().signal;
  ctx.parts.sidekick = { isGame: () => true };
  assert.throws(() => current(ctx), /game/);
  delete ctx.parts.sidekick;
  data.source.title = 'Incognito - Google Chrome';
  assert.throws(() => current(ctx), /private/);
  data.source.title = data.title;
  const target = current(ctx);
  const win = Object.assign(mockWindow(), { getNativeWindowHandle: () => Buffer.from([44, 0, 0, 0]) });
  const unprotect = protect(win);
  assert.throws(() => current(ctx), /private/);
  unprotect();
  await assert.rejects(snapshot(ctx, target, signal), /changed/);
  data.source.exe = 'chrome';
  for (const address of [null, {}, { address: 'example.org' }, { address: 'example.org', hidden: true }, { address: 'file:///local', hidden: false }]) {
    data.address = address;
    await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  }
  data.source.exe = 'notepad';
  for (const focus of [null, {}, { password: true }, { password: false, type: 50004, name: 'Password' }]) {
    data.focus = focus;
    await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  }
  data.focus = { password: false };
  for (const list of [null, false, [], [{}], Array(2000).fill({}), [{ type: 50004, password: true }]]) {
    data.list = list;
    await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  }
  assert.ok(!data.asks.some((msg) => msg.kind === 'picture'));
  assert.equal(data.calls.length, 0);
});

test('unrecognized browser hosts, private indicators and browser controls fail closed in every app', async () => {
  const { data, ctx } = lab(), signal = new AbortController().signal;
  const use = (exe, title) => { data.source.exe = exe; data.source.title = data.title = title; };
  const unnamed = { type: 50004, name: '', x: -200, y: 180, w: 45, h: 12 };
  data.list = [unnamed, { type: 50000, name: 'Private Browsing' }];
  use('librewolf', 'News - LibreWolf');
  assert.throws(() => current(ctx), /private/);
  use('unknown', 'News - LibreWolf');
  assert.throws(() => current(ctx), /private/);
  use('unknown', 'News - Mozilla Firefox');
  assert.throws(() => current(ctx), /private/);
  use('unknown', 'Reader');
  for (const name of ['Private Browsing', 'InPrivate window', 'Address and search bar', 'Search or type a URL', 'Location bar', 'New tab']) {
    data.list = [unnamed, { type: 50000, name }];
    await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  }
  data.list = [unnamed];
  data.focus = { password: false, name: 'Private Browsing' };
  await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  data.focus = { password: false };
  use('chrome', 'Reader');
  data.list = [{ type: 50000, name: 'Incognito' }];
  await assert.rejects(snapshot(ctx, current(ctx), signal), /private/);
  assert.equal(data.asks.filter((m) => m.kind === 'picture').length, 0);
  use('unknown', 'Reader');
  data.list = [unnamed];
  const { frame } = await snapshot(ctx, current(ctx), signal);
  assert.equal(frame.bits[pixel(200, 80)], 255, 'unnamed edit masked outside a browser');
});

test('one handle only, browser tabs and unnamed password fields are blank before OCR', async () => {
  const { ctx, data } = lab(), signal = new AbortController().signal;
  data.source.exe = 'chrome';
  data.list = [{ type: 50004, x: -133, y: 294, w: 60, h: 16, password: true }, { type: 50004, x: -327, y: 283, w: 87, h: 34 }];
  data.frame = image(5);
  const target = current(ctx), { frame, redactions } = await snapshot(ctx, target, signal);
  await read(ctx, frame, signal);
  assert.equal(data.wrapped[pixel(18, 14)], 255);
  assert.equal(data.wrapped[pixel(268, 194)], 255);
  assert.equal(data.wrapped[pixel(64, 182)], 255);
  assert.equal(data.wrapped[pixel(190, 167)], 5);
  // Even a spurious OCR word at a protected coordinate is never sent.
  assert.deepEqual(linesOf([[word('Untrusted', 244, 185, 75)]], frame, redactions), []);
  const requests = data.asks.filter((m) => m.kind === 'picture');
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].hwnds, [44]);
  assert.ok(requests[0].single);
  assert.ok(data.asks.filter((m) => m.kind === 'outline').every((m) => m.privacy && !m.urls));
  data.address.address = 'example.org/different';
  await assert.rejects(inspect(ctx, target, signal), /changed/);
});

test('pause during local OCR cancels the pending send and prevents overlapping reads', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  await tr.start('English');
  data.lines = [[word('Encore')]];
  data.frame = image(56);
  const began = Promise.withResolvers(), finish = Promise.withResolvers();
  ctx.agent.reader.read = () => { began.resolve(); return finish.promise; };
  tr.follow(true);
  const tick = tr.tick(tr.live);
  await began.promise;
  const pictures = () => data.asks.filter((m) => m.kind === 'picture').length;
  await tr.tick(tr.live);
  assert.equal(pictures(), 2);
  tr.follow(false);
  finish.resolve({ w: 400, h: 256, lines: data.lines });
  await tick;
  assert.equal(data.calls.length, 1);
  assert.equal(tr.state().status, 'Paused');
  assert.ok(!tr.live.timer);
});

test('pause during overlay startup survives readiness and prevents the very first capture', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  const first = tr.start('English');
  assert.equal(tr.live.opening, true);
  tr.follow(false);
  assert.match(await first, /paused/i);
  assert.equal(tr.state().status, 'Paused');
  assert.equal(data.asks.length, 0);
  assert.equal(data.calls.length, 0);
  assert.ok(!tr.live.timer);
  tr.follow(true);
  assert.ok(tr.live.timer);
});

test('pause during deferred initial OCR aborts even before anyone has said “keep going”', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  const began = Promise.withResolvers(), finish = Promise.withResolvers();
  ctx.agent.reader.read = ({ signal }) => { began.resolve(signal); return finish.promise; };
  const first = tr.start('English'), signal = await began.promise;
  assert.equal(tr.live.following, false);
  tr.follow(false);
  assert.ok(signal.aborted);
  finish.resolve({ w: 400, h: 256, lines: data.lines });
  assert.match(await first, /paused/i);
  assert.equal(data.calls.length, 0);
  assert.equal(tr.state().status, 'Paused');
  assert.ok(!tr.live.timer);
});

test('following hides stale labels after a scroll and ignores OCR noise outside the area that changed', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  data.lines.push([word('Andén', 20, 210)]);
  await tr.start('English');
  tr.follow(true);
  data.lines = [[word('Stationary OCR noise')], [word('Salida', 20, 210)]];
  data.frame.bits.fill(0, pixel(33, 214), pixel(74, 214));
  data.reply = () => {
    // The view moved again while the answer was pending.
    data.frame = image(11);
    return { output: [{ type: 'message', content: [{ text: '[[1,"Departure"]]' }] }] };
  };
  await tr.tick(tr.live);
  assert.deepEqual(data.calls[1].sent.groups, [[[1, 'Salida']]]);
  const rendered = () => data.sent.filter((m) => m.name === 'translation:frame').at(-1).value.rows;
  assert.deepEqual(rendered(), []);
  assert.equal(tr.live.catchingUp, true);
  data.reply = null;
  data.lines = [[word('Salida', 130, 180)]];
  await tr.tick(tr.live);
  assert.equal(rendered()[0].x, 130);
  assert.equal(rendered()[0].label, 'Departure');
  assert.equal(data.calls.length, 2);
  assert.equal(tr.live.catchingUp, false);
});

test('a moved mask or focus, tab or privacy change while reading prevents any send', async () => {
  for (const reason of ['password', 'title', 'tab', 'focus', 'moved mask', 'process']) {
    const { ctx, data } = lab(), tr = new Translation(ctx);
    data.source.exe = 'chrome';
    if (reason === 'moved mask') data.afterPicture = () => { data.list = [{ type: 50004, x: 0, y: 10, w: 40, h: 10 }]; };
    data.afterRead = () => {
      if (reason === 'password') data.focus = { password: true };
      if (reason === 'title') data.title = 'Other';
      if (reason === 'tab') data.address.address = 'example.org/other';
      if (reason === 'focus') data.front++;
      if (reason === 'process') data.pid++;
    };
    const message = await tr.start('English');
    assert.match(message, /private|changed/, reason);
    assert.equal(data.calls.length, 0);
    assert.equal(tr.live, null);
    if (reason === 'moved mask') assert.equal(data.ocr.length, 0);
    assert.ok(data.windows.translation.gone);
  }
});

test('one-shot stays still, following reuses lines after scroll and stops on demand', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  data.lines.push([word('Hola', 20, 203)], [word('Hola', 140, 194)], [word('Password: hidden')], [word('www.example.org')]);
  assert.match(await tr.start('English'), /3 lines/);
  assert.equal(data.calls.length, 1);
  assert.equal(tr.live.timer, undefined);
  const { body, sent } = data.calls[0];
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.deepEqual(sent, { language: 'English', groups: [[[1, 'Próxima estación']], [[2, 'Hola']]] });
  assert.doesNotMatch(JSON.stringify(body.input), /example|hidden|New paper|notepad|input_image|address/i);
  assert.ok(data.windows.translation.clickThrough && data.windows.translation.protected);
  const sheet = data.sent.find((m) => m.name === 'translation:frame').value;
  assert.equal(sheet.rows.length, 3);
  assert.ok(sheet.rows.every((r) => r.label && !r.text));
  assert.equal(sheet.rows[0].x, 20);
  await tr.tick(tr.live);
  assert.equal(data.ocr.length, 1, 'motionless frame needs no OCR');
  data.lines = [[word('Hola', 260, 160)], [word('Adiós', 20, 193)]];
  data.frame = image(100);
  await tr.tick(tr.live);
  assert.equal(data.calls.length, 2);
  assert.deepEqual(data.calls[1].sent.groups, [[[1, 'Adiós']]]);
  data.frame = image();
  await tr.tick(tr.live);
  assert.equal(data.calls.length, 2, 'no bill for translations already in memory');
  assert.deepEqual(data.paid, [[0.0015, true, null, 'think', 3], [0.0015, true, null, 'think', 3]]);
  assert.equal(tr.state().usd, 0.003);
  tr.live.charges[0].at -= 60001;
  assert.equal(tr.state().usd, 0.0015);
  data.heard['translation:follow'](true);
  assert.ok(tr.live.timer);
  data.heard['translation:follow'](false);
  assert.ok(!tr.live.timer);
  data.heard['translation:stop']();
  assert.ok(!tr.live);
  assert.ok(Object.values(data.windows).every((w) => w.gone));
  await tr.start('English');
  assert.equal(data.calls.length, 2);
  await tr.start('French');
  assert.equal(data.calls.length, 3);
  tr.clear();
  assert.equal(tr.cache.size, 0);
});

test('cancel during a model call prevents late drawing, billing is recorded only once and no silent retry', async () => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  const began = Promise.withResolvers(), done = Promise.withResolvers();
  data.reply = (options) => { began.resolve(options); return done.promise; };
  const starting = tr.start('English'), options = await began.promise;
  assert.equal(tr.live.controller.signal, options.signal);
  tr.stop();
  assert.ok(options.signal.aborted);
  options.onLate({});
  done.resolve({ output: [] });
  assert.match(await starting, /stopped/);
  assert.equal(data.paid.length, 1);
  assert.ok(!data.sent.some((m) => m.name === 'translation:frame'));
  assert.equal(data.calls.length, 1, 'nothing is sent again by itself');
  assert.match(await tr.start('English'), /try again/);
  assert.equal(data.calls.length, 2, 'asking for it again is a yes to one more');
  tr.clear();
});

test('a refusal, limit or malformed answer cannot trigger a second charge', async () => {
  const { ctx, data } = lab(), signal = new AbortController().signal, cache = new Map();
  const prepareOne = () => prepare([[word('Bonjour')]], 'English', cache);
  const run = () => translate(ctx, prepareOne(), cache, signal, () => {});
  ctx.agent.spent = 1;
  await assert.rejects(run(), /spending limit/);
  assert.equal(data.calls.length, 0);
  ctx.agent.spent = 0;
  data.reply = () => ({ output: [] });
  await assert.rejects(run(), /try again/);
  await run();
  assert.equal(data.calls.length, 1);
  assert.equal(prepareOne().keys.length, 0);
});

test('direct voice only, no selection hijack, bounded “keep going”, rest and lock forget the session', async () => {
  const { ctx, data } = lab(), api = install(ctx);
  const match = (text, about = {}) => data.skill.match(text, about);
  assert.equal(match('Translate this to French'), null);
  assert.equal(match('Keep going'), null);
  assert.match((await match('Translate this window').run()).answer, /directly/);
  assert.match((await match('Translate this window into X', { direct: 'typed' }).run()).answer, /don’t know that language/);
  assert.equal(data.calls.length, 0);
  const start = match('Bob, please translate this window into German.', { direct: 'spoken' });
  assert.ok(start);
  assert.match((await start.run()).answer, /German/);
  assert.ok(api.active());
  assert.equal(match('Keep going', { running: true }), null);
  assert.equal(match('Keep going', { wasAsked: true }), null);
  assert.match((await match('Keep going', { direct: 'typed' }).run()).answer, /new text/);
  ctx.talk.request++;
  assert.equal(match('Keep going'), null);
  ctx.talk.emit('state', { state: 'off' });
  assert.ok(!api.active());
  await match('Translate this window', { direct: 'typed' }).run();
  assert.equal(data.calls.length, 2, 'rest clears this PC’s translation cache');
  ctx.electron.powerMonitor.emit('lock-screen');
  assert.ok(!api.active());
});

test('the actual session routes a direct request, follow-up and stop without handing a picture to the agent', async (t) => {
  const { ctx, data } = lab(), { talk, requests, captions } = require('./rig').rig(t);
  const api = install({ ...ctx, talk });
  await talk.submit('Translate this window');
  assert.equal(data.calls.length, 0, 'an indirect command has no authority to take a picture');
  await talk.submit('Translate this window into Japanese', { direct: 'typed' });
  assert.ok(api.active(), captions.join(' '));
  assert.equal(data.calls[0].sent.language, 'Japanese');
  await talk.submit('Keep going', { direct: 'spoken', spoken: true });
  assert.equal(data.sent.filter((m) => m.name === 'translation:status').at(-1).value.following, true);
  await talk.submit('Pause translating', { direct: 'typed' });
  assert.equal(data.sent.filter((m) => m.name === 'translation:status').at(-1).value.following, false);
  assert.ok(talk.translation.match('Keep going', { direct: 'spoken' }));
  talk.request++;
  assert.equal(talk.translation.match('Keep going', { direct: 'spoken' }), null, 'another request now owns the follow-up');
  await talk.submit('Stop translating', { direct: 'typed' });
  assert.ok(!api.active());
  assert.equal(requests.length, 0);
});

test('typed “keep going” survives the bar taking focus, including a delayed return, with no other jobs or duplicate charges', async (t) => {
  const { ctx, data, island } = lab(), { talk, requests } = require('./rig').rig(t);
  const api = install({ ...ctx, talk });
  t.after(() => api.stop());
  await talk.submit('Translate this window', { direct: 'typed' });
  const original = data.windows.translation, reads = data.asks.length;
  api.composer(true, island);
  data.front = 97;
  assert.ok(original.gone && data.windows['translation-bar'].gone, 'both surfaces are removed immediately');
  await wait(220);
  assert.ok(api.active());
  assert.equal(data.asks.length, reads, 'no UIA or picture request while the composer is in front');
  api.composer(false, island);
  setTimeout(() => { data.front = 44; }, 30);
  await talk.submit('Keep going', { direct: 'typed' });
  const state = data.sent.filter((m) => m.name === 'translation:status').at(-1).value;
  assert.ok(api.active() && state.following);
  assert.ok(data.windows.translation !== original && data.windows.translation.isVisible());
  assert.equal(state.usd, 0.0015);
  assert.equal(data.calls.length, 1);
  assert.equal(requests.length, 0);
  assert.equal(island.listenerCount('blur'), 0);
});

test('typing aborts suspended OCR, and only a direct request can restart it', async (t) => {
  const { ctx, data, island } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  const began = Promise.withResolvers(), finish = Promise.withResolvers();
  ctx.agent.reader.read = ({ signal }) => { began.resolve(signal); return finish.promise; };
  const first = tr.start('English'), signal = await began.promise;
  tr.composer(true, island);
  data.front = 97;
  assert.ok(signal.aborted);
  finish.resolve({ w: 400, h: 256, lines: data.lines });
  await first;
  assert.equal(data.calls.length, 0);
  assert.equal(tr.live, null);
  assert.ok(tr.held);
  assert.match(await tr.resume(), /Finish typing/);
  data.front = 44;
  tr.composer(false, island);
  assert.ok(!tr.live);
  tr.held.until = Date.now() - 1;
  tr.held.check();
  assert.equal(tr.held, null);
  assert.match(await tr.resume(), /changed/);
  assert.equal(data.calls.length, 0);
});

test('losing the foreground while typing consumes this follow-up without restarting a parked job', async (t) => {
  const { ctx, data, island } = lab(), { talk, requests, captions } = require('./rig').rig(t);
  const api = install({ ...ctx, talk });
  t.after(() => api.stop());
  await talk.submit('Translate this window', { direct: 'typed' });
  api.composer(true, island);
  data.front = 88;
  island.emit('blur');
  await Promise.resolve();
  assert.ok(!api.active());
  data.front = 44;
  api.composer(false, island);
  talk.jobs.carriesOn = () => true;
  await talk.submit('Keep going', { direct: 'typed' });
  assert.match(captions.at(-1), /changed/i);
  assert.equal(data.calls.length, 1);
  assert.equal(requests.length, 0);
  assert.ok(!api.active());
});

test('the bar never hands the prior request to a different app, recreated window, tab or job', async (t) => {
  for (const changed of ['other app', 'pid', 'title', 'bounds', 'tab', 'password', 'fake bar', 'expired', 'closed']) {
    const { ctx, data, island } = lab(), tr = new Translation(ctx);
    t.after(() => tr.clear());
    data.source.exe = 'chrome';
    await tr.start('German');
    tr.composer(true, changed === 'fake bar' ? mockWindow() : island);
    data.front = 97;
    tr.held?.check();
    if (changed === 'other app') { data.front = 88; island.emit('blur'); await Promise.resolve(); }
    if (changed === 'closed') island.destroy();
    if (changed === 'expired') tr.held.until = Date.now() - 1;
    if (changed === 'pid') data.pid++;
    if (changed === 'title') data.title += ' changed';
    if (changed === 'bounds') data.area.x++;
    if (changed === 'tab') data.address.address = 'https://example.org/another';
    if (changed === 'password') data.focus.password = true;
    data.front = 44;
    tr.composer(false, island);
    assert.ok(tr.ownsFollowUp(), changed + ' must not send “keep going” to ordinary jobs');
    assert.match(await tr.resume(), /changed|private/i, changed);
    assert.ok(!tr.held && !tr.live, changed);
    assert.equal(data.calls.length, 1, changed);
    assert.equal(data.asks.filter((msg) => msg.kind === 'picture').length, 1, changed);
  }
});

test('a connection that becomes ready after focus moves cannot transmit the waiting text', async (t) => {
  const { ctx, data } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  const began = Promise.withResolvers(), ready = Promise.withResolvers();
  let sends = 0;
  ctx.agent.socket.once = async (body, options) => {
    began.resolve();
    await ready.promise;
    options.beforeSend();
    sends++;
    return { output: [] };
  };
  const first = tr.start('English');
  await began.promise;
  data.front = 333;
  ready.resolve();
  assert.match(await first, /changed/);
  assert.equal(sends, 0);
  assert.equal(tr.cache.size, 0, 'the unsent lines were not charged');
});

test('typing while connecting does not reserve text that never left the PC', async (t) => {
  const { ctx, data, island } = lab(), tr = new Translation(ctx);
  t.after(() => tr.clear());
  const began = Promise.withResolvers(), ready = Promise.withResolvers(), once = ctx.agent.socket.once;
  ctx.agent.socket.once = async (body, options) => {
    began.resolve();
    await ready.promise;
    return once(body, options);
  };
  const first = tr.start('English');
  await began.promise;
  tr.composer(true, island);
  data.front = 97;
  ready.resolve();
  await first;
  assert.equal(data.calls.length, 0);
  assert.equal(tr.cache.size, 0);
  data.front = 44;
  tr.composer(false, island);
  assert.match(await tr.resume(), /new text/);
  assert.equal(data.calls.length, 1);
  assert.equal(data.paid.length, 1);
});

test('a Home selection is foreground-only, one use and bound to the exact window', async () => {
  const { ctx, data, home } = lab(), api = install(ctx);
  const { session } = data.page.enter();
  assert.ok(home.protected);
  home.shown = false;
  assert.throws(() => data.page.choices({ session }), /front/);
  home.shown = true;
  assert.throws(() => data.page.source({ session, source: 'es-ES' }), /installed/);
  await data.page.packs({ session });
  assert.throws(() => data.page.source({ session, source: 'bad\ttag' }), /installed/);
  data.page.source({ session, source: 'es-ES' });
  const [choice] = data.page.choices({ session });
  const request = { session, id: choice.id, language: 'English' };
  assert.notEqual(choice.id, data.front);
  data.pid++;
  await assert.rejects(data.page.start(request), /changed/);
  await assert.rejects(data.page.start(request), /again/);
  assert.equal(data.calls.length, 0);
  request.id = data.page.choices({ session })[0].id;
  await data.page.start(request);
  assert.ok(api.active());
  assert.equal(data.calls.length, 1);
  assert.equal(data.ocr[0].lang, 'es-ES');
  assert.doesNotMatch(JSON.stringify(data.calls[0].body), /es-ES/);
  data.page.stop({ session });
  assert.ok(!api.active());
  data.page.leave({ session });
  assert.ok(!home.protected);
});

test('the page shows small pictures of the windows, made here, and never one of a private window', async () => {
  const { ctx, data } = lab();
  const made = [];
  ctx.electron.nativeImage = { createFromBitmap: (bits, size) => (made.push(size), { isEmpty: () => false, toJPEG: () => Buffer.from('small') }) };
  data.source.title = data.title = 'Carta del casero.docx - Word';
  data.source.exe = 'WINWORD';
  data.frame.bits.fill(20, 0, 4000);
  install(ctx);
  const { session } = data.page.enter(), [choice] = data.page.choices({ session });
  assert.deepEqual([choice.name, choice.app], ['Carta del casero.docx', 'Word'], 'people know it by these names');
  assert.match(await data.page.picture({ session, id: choice.id }), /^data:image\/jpeg;base64,/);
  assert.deepEqual(data.asks.map((a) => [a.kind, a.hwnds, a.single]), [['picture', [44], true]], 'this window alone, not the screen');
  assert.equal(await data.page.picture({ session, id: '44' }), '', 'only one that stands in the list');
  data.frame = image(0);
  assert.equal(await data.page.picture({ session, id: choice.id }), '', 'an empty picture says less than a sign');
  data.source.title = data.title = 'Bank - InPrivate - Microsoft Edge';
  assert.deepEqual(data.page.choices({ session }), []);
  assert.equal(await data.page.picture({ session, id: choice.id }), '');
  assert.equal(made.length, 1);
  assert.equal(data.calls.length + data.ocr.length, 0, 'nothing was read or sent for them');
});

test('nobody has to empty the memory of lines: the oldest make room, and what failed is tried again when one asks', async (t) => {
  const { ctx, data } = lab(), signal = new AbortController().signal;
  const cache = new Map(Array.from({ length: 5000 }, (_, i) => [cacheKey('English', 'alt ' + i), 'old ' + i]));
  const packet = prepare([[word('Bonjour')]], 'English', cache);
  await translate(ctx, packet, cache, signal, () => {});
  assert.equal(cache.size, 5000);
  assert.ok(!cache.has(cacheKey('English', 'alt 0')) && cache.has(cacheKey('English', 'alt 4999')));

  const tr = new Translation(ctx);
  t.after(() => tr.clear());
  data.calls.length = 0;
  data.reply = () => ({ output: [{ type: 'message', content: [{ text: 'nonsense' }] }] });
  assert.match(await tr.start('English'), /try again/);
  data.reply = null;
  assert.match(await tr.start('English'), /1 line in English/);
  assert.equal(data.calls.length, 2);
});
