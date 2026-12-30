'use strict';
// A synthetic Windows desktop. No keyboard hook, open program, real screenshot,
// Office installation, account, or API key is needed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const part = require('../src/main/parts/here');
const { command, lesson } = require('../src/main/here/lesson');
const { controls, linesOf, sample, locate, unique } = require('../src/main/here/ground');
const { scene } = require('../src/main/here/overlay');
const { JOBS } = require('../src/main/office/excel');

const sentence = { say: 'The blue bar shows net sales.', why: 'Returns reduce the total.', simpler: 'This is what you kept.', mark: 'ring', subject: 1 };
const box = { x: 300, y: 250, w: 80, h: 24 };
const row = { type: 50020, name: 'Net sales', ...box, automationId: 'sales' };
function frame(w, h, lines = []) {
  const bits = Buffer.alloc(w * h * 4, 255);
  for (const [x, y] of lines) for (let j = 0; j < 9; j++) {
    for (let i = 0; i < 23; i++) bits.fill(((i + j) * 73) % 256, ((y + j) * w + x + i) * 4, ((y + j) * w + x + i) * 4 + 3);
  }
  return { w, h, bits };
}
const ocr = (x, y) => [[{ text: 'Chapter', x, y, w: 23, h: 9 }]];

test('narrow start and follow-ups, no mark for invented references or arbitrary coordinates', () => {
  for (const text of ['Explain this right here', 'Please explain this chart.', 'explain this Excel formula', 'explain this code',
    'Explain the settings page', 'explain this picture', 'explain what I’m pointing at', 'explain this form']) assert.equal(command(text), 'start', text);
  for (const text of ['next', 'clear', 'save this', 'explain this', 'explain this to me', 'explain how gravity works', 'Why?']) assert.equal(command(text), '');
  for (const text of ['next', 'back', 'why', 'simpler', 'clear']) assert.equal(command(text + '?', true), text);
  const choices = [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }];
  const steps = lesson({ steps: [
    { ...sentence, subject: 0, x: 42, y: 8 }, { ...sentence, mark: 'script' }, { ...sentence, subject: '1' },
    { ...sentence, mark: 'line', to: 2 }, { ...sentence, mark: 'line', to: 1, label: 'Trend' },
    { ...sentence, mark: 'line', to: 2, label: 'Trend', also: [1, 2, 3, 4, 42], x: 400 },
    { ...sentence, say: 'This is one. Another one.' }, { ...sentence, say: 's'.repeat(900) },
  ] }, choices);
  assert.equal(steps.length, 2);
  assert.equal(steps[1].say, 'This is one.');
  assert.equal(steps[0].x, undefined);
  assert.deepEqual(steps[0].also, ['c', 'd']);
  assert.equal(scene(steps[0], new Map([['a', box]]), (p) => p), null);
  assert.equal(lesson({ steps: Array(10).fill(sentence) }, choices).length, 8);
});

test('OCR patches follow a scroll, disappear on a changed glyph and reject an identical second line', () => {
  const area = { x: -1000, y: -20, w: 800, h: 400 }, first = frame(400, 200, [[88, 102]]);
  const [it] = linesOf(ocr(88, 102), first, area);
  assert.deepEqual([it.x, it.y, it.w, it.h], [-824, 184, 46, 18]);
  const pixels = sample(first, it.box), current = frame(400, 200, [[67, 20]]);
  assert.deepEqual(locate(current, pixels), { x: 67, y: 20, w: 23, h: 9 });
  current.bits[(20 * 400 + 67) * 4] ^= 2;
  assert.equal(locate(current, pixels), null);
  assert.equal(locate(frame(400, 200, [[67, 20], [88, 102]]), pixels), null);
  assert.equal(sample(frame(400, 200), it.box), null);
  assert.equal(unique(linesOf([...ocr(99, 48), ...ocr(12, 4)], first, area)).size, 0);
});

test('UIA skips private fields and ambiguous browser controls, binds images, ignores centers outside the app', () => {
  const area = { x: 0, y: 0, w: 600, h: 400 };
  assert.equal(controls([row, { ...row, password: true }], area).length, 0);
  assert.equal(controls([{ ...row, type: 50004 }], area).length, 0);
  assert.equal(controls([{ ...row, x: -20 }], area).length, 0);
  assert.equal(controls([{ ...row, type: 50006, name: '' }], area)[0].kind, 'picture');
  const fields = Array(2).fill({ role: 'button', name: row.name });
  assert.equal(controls([{ ...row, type: 50000 }], area, { elements: fields }).length, 0);
});

function rig(exe = 'winword') {
  const desk = { area: { x: 0, y: 0, w: 800, h: 520 }, id: 7, pid: 2, pointer: { x: 300, y: 250 }, stamp: 1, seen: [row, { ...row, name: 'Returns', y: 350 }],
    title: 'Synthetic example', calls: [], sent: [], captions: [], keys: new Map(), time: 0, answer: [sentence, { ...sentence, subject: 2, mark: 'underline', say: 'Here are the returns.' }] };
  const front = () => ({ exe, id: desk.id, title: desk.title, front: true });
  const raw = { frontWindow: front, pidOf: () => desk.pid, foreground: () => desk.id, windowAt: () => desk.cover || desk.id, cursor: () => desk.pointer, inputStamp: () => desk.stamp };
  const talk = Object.assign(new EventEmitter(), { active: true, use() {}, addCost() {} });
  talk.on('local-caption', (v) => desk.captions.push(v.text));
  let bounds = { x: 0, y: 0, width: 1280, height: 719 };
  const win = { getBounds: () => bounds, setBounds: (b) => { bounds = b; } };
  const display = (p) => p.x < 0 ? { id: 2, bounds: { x: -1280, y: -100, width: 1280, height: 800 } } :
    { id: 1, bounds: { x: 0, y: 0, width: 1280, height: 720 } };
  const nativeImage = { createFromBitmap: () => ({ toJPEG: () => Buffer.from('jpeg'), toDataURL: () => 'data:image/png;base64,AA==' }),
    createFromBuffer: () => ({ getSize: () => ({ width: desk.area.w, height: desk.area.h }) }) };
  const ctx = desk.ctx = {
    isWin: true, input: { raw, titleOf: () => desk.title, frame: () => ({ ...desk.area }), windowInfo: () => ({ scale: 1 }) },
    talk, agent: Object.assign(new EventEmitter(), { front, spent: 0, limit: 5, thrift: { pick: () => ({ model: 'test' }), cost: () => 0 },
      socket: { once: async (body) => {
        desk.calls.push(body);
        await desk.during?.();
        return { output: [{ type: 'message', content: [{ text: JSON.stringify({ steps: desk.answer }) }] }] };
      } } }),
    settings: { key: () => 'fake' }, parts: {}, app: { getPath: () => path.join(process.env.BOB_TEST_HOME, 'Pictures') },
    uia: { address: async () => ({ hidden: false, address: desk.address || 'https://example.org/learn' }), focused: async () => ({ password: !!desk.secret }),
      scout: { ask: async (q) => q.kind === 'picture' ? frame(desk.area.w, desk.area.h, desk.lines) : desk.seen },
      lister: { ask: async () => { await desk.delay?.(); return desk.seen; } } },
    windows: () => ({ overlay: win }), listen: (_, channel, fn) => { if (channel === 'overlay:here') desk.saved = fn; },
    send: (_, channel, data) => {
      assert.equal(channel, 'draw');
      desk.sent.push(data);
      if (data.id) desk.saved({ id: data.id, bytes: new Uint8Array([1, 2, 3]) });
    },
    screen: { getDisplayNearestPoint: display }, eyes: { physicalBounds: (d) => d.id === 1 ? d.bounds : { x: -1920, y: -150, width: 1920, height: 1200 } },
    toDip: (p) => p, electron: { nativeImage, globalShortcut: { register: (k, fn) => { desk.keys.set(k, fn); return true; }, unregister: (k) => desk.keys.delete(k) } },
  };
  desk.api = part(ctx, { now: () => desk.time, every: (fn, ms) => { desk.rest = async () => { desk.time += ms; return fn(); }; desk.tick = () => (desk.stamp++, desk.rest()); /* they have scrolled or typed */ assert.ok(ms < 50); } });
  desk.say = (text, direct = 'spoken') => talk.daily.here.match(text, { direct })?.run();
  desk.start = () => desk.say('Explain this right here');
  desk.last = () => desk.sent.at(-1);
  return desk;
}

test('Word, one paid call, pointer, local asides and keys, movement, reflow, missing subject, private PNG and clear', async () => {
  const r = rig();
  await r.start();
  assert.equal(r.api.up, true, r.captions.at(-1));
  assert.equal(r.calls[0].store, false);
  const offered = JSON.parse(r.calls[0].input[0].content[0].text);
  assert.equal(offered.subjects[0].pointed, true);
  assert.deepEqual(r.last().box, { x: 260, y: 238, w: 80, h: 24 });
  for (const act of ['why', 'simpler']) {
    await r.say(act);
    assert.equal(r.last().text, sentence[act]);
  }
  r.keys.get('Right')();
  await new Promise(setImmediate);
  assert.equal(r.last().n, 2);
  await r.say('back');
  assert.equal(r.last().n, 1);
  r.seen[0] = { ...row, y: 194 };
  await r.tick();
  assert.equal(r.last().box.y, 182);
  r.area = { x: -1920, y: -150, w: 1200, h: 850 };
  r.seen = [{ ...row, x: -1500, y: 120, w: 120, h: 36 }];
  await r.tick();
  assert.deepEqual(r.last().box, { x: 240, y: 168, w: 80, h: 24 });
  r.seen.push({ ...r.seen[0], x: -1400 });
  await r.tick();
  assert.equal(r.last().off, true);
  r.seen.pop();
  await r.tick();
  await r.say('Save this');
  assert.ok(r.last().png);
  assert.deepEqual(r.last().box, { x: 360, y: 252, w: 120, h: 36 });
  const dir = path.join(r.ctx.app.getPath(), 'Bob');
  assert.equal(fs.readdirSync(dir).filter((f) => /^Explanation-.*\.png$/.test(f)).length, 1);
  assert.equal(r.calls.length, 1);
  r.keys.get('Shift+Down')();
  assert.equal(r.keys.size, 0);
  assert.equal(r.api.up, false);
  assert.equal(r.last().off, true);
});

test('Chrome link validates an already authorized tab and UIA verifies the exact control after scroll', async () => {
  const r = rig('chrome');
  r.seen = [{ ...row, type: 50000 }];
  const tab = { browser: 'chrome', tabId: 3, origin: 'https://example.org', active: true, permission: 'always' };
  let reads = 0, closed = 0;
  r.ctx.parts.browserlink = { reach: () => ({ browsers: ['chrome'], ch: { tabs: async () => [tab], guard() {}, close: () => closed++,
    read: async () => { reads++; return { doc: 'abc', elements: [{ role: 'button', name: row.name }] }; } } }) };
  await r.start();
  assert.equal(r.api.up, true, r.captions.at(-1));
  assert.equal(reads, 2);
  assert.equal(closed, 1);
  r.seen[0].y += 20;
  await r.tick();
  assert.equal(r.last().box.y, 258);
  r.address = 'https://example.org/other';
  await r.tick();
  assert.equal(r.last().off, true);
  r.api.clear();
});

test('another pointed window must actually receive focus, without any keyboard or mouse injection', async () => {
  const r = rig();
  r.cover = 9;
  const raw = r.ctx.input.raw;
  raw.listWindows = () => [{ id: 9, title: r.title, exe: 'winword', front: false }];
  raw.focusWindow = () => false;
  await r.say('Explain what I’m pointing at');
  assert.equal(r.calls.length, 0);
  raw.focusWindow = (id, how) => {
    assert.deepEqual(how, { keys: false });
    r.id = id;
    return true;
  };
  await r.say('Explain what I’m pointing at');
  assert.equal(r.id, 9);
  assert.equal(r.api.up, true);
  assert.equal(r.calls.length, 1);
  r.api.clear();
});

for (const exe of ['code', 'acrord32']) test(exe + ' follows an OCR line with no UIA label through scroll, resize and loss', async () => {
  const r = rig(exe);
  r.seen = [{ ...row, type: 50030 }];
  r.ctx.agent.reader = { able: true, read: async () => ({ w: r.area.w, h: r.area.h, lines: ocr(...r.lines[0]) }) };
  r.ctx.translation = { wrap: async () => Buffer.from('synthetic') };
  r.lines = [[230, 245]];
  await r.start();
  assert.equal(r.api.up, true, r.captions.at(-1));
  assert.equal(r.last().box.x, 230);
  r.lines = [[230, 180]];
  await r.tick();
  assert.equal(r.last().box.y, 180);
  r.area.w = 700;
  r.lines = [[155, 153]];
  await r.tick();
  assert.equal(r.last().box.x, 155);
  r.lines = [];
  await r.tick();
  assert.equal(r.last().off, true);
  r.api.clear();
});

test('Excel rechecks sheet, formula, visible references and the cell under the proposed placement', async () => {
  const r = rig('excel');
  // 150% display scaling and 125% workbook zoom turn one point into 2.5 px.
  const info = r.ctx.input.windowInfo;
  r.ctx.input.windowInfo = (id) => ({ ...info?.(id), scale: 1.5 });
  let scroll = 0, covered = false, formula = '=B3+C3';
  const cell = (ref) => ({ get: (k) => ({ Address: ref, 'Worksheet.Name': 'Totals', Left: { A3: 80, B3: 120, C3: 160 }[ref], Top: 16,
    Width: 40, Height: 8, HasFormula: ref === 'A3', Formula: formula, Text: ref === 'A3' ? '20' : '10' })[k] });
  const win = { get(k, a) {
    if (k === 'Hwnd') return 7;
    if (k === 'Zoom') return 125;
    if (k === 'PointsToScreenPixelsX') return 50 + a;
    if (k === 'PointsToScreenPixelsY') return 200 + a - scroll;
    if (k === 'ActiveSheet') return { get: (what, at) => what === 'Range' ? cell(at) : 'Totals' };
    if (k === 'ActiveCell') return cell('A3');
    if (k === 'RangeFromPoint') return cell(covered ? 'D7' : a < 350 ? 'A3' : a < 450 ? 'B3' : 'C3');
    return a;
  } };
  r.ctx.parts.office = { inside: { office: { helper: { ask: async (job) => JOBS.here({ win }, job.args) } } } };
  await r.start();
  assert.equal(r.api.up, true, r.captions.at(-1));
  assert.match(r.calls[0].input[0].content[0].text, /=B3\+C3/);
  assert.equal(r.last().box.x, 250);
  scroll = 30;
  await r.tick();
  assert.equal(r.last().box.y, 210);
  covered = true;
  await r.tick();
  assert.equal(r.last().off, true);
  covered = false;
  await r.tick();
  formula = '=C3+B3';
  await r.tick();
  assert.equal(r.last().off, true);
  r.api.clear();
});

test('private or indirect requests never send a frame, and concurrent close, focus loss and stale reads cannot resurrect a lesson', async () => {
  const r = rig();
  await r.say('Explain this right here', null);
  r.secret = true;
  await r.start();
  assert.equal(r.calls.length, 0);
  r.secret = false;
  r.during = () => r.api.clear();
  await r.start();
  assert.equal(r.sent.length, 0);
  r.during = undefined;
  await r.start();
  let release;
  r.delay = () => new Promise((resolve) => { release = resolve; });
  const pending = r.tick();
  for (let i = 0; i < 6; i++) await r.tick();
  assert.equal(r.last().off, true, 'a scroll that no reading has followed yet');
  r.id = 8;
  await r.tick();
  release();
  await pending;
  assert.equal(r.keys.size, 0);
  assert.equal(r.last().off, true);
  assert.equal(r.api.up, false);
});

test('a slow initial read never draws its stale match and does not call the model twice', async () => {
  const r = rig();
  r.during = () => { r.delay = () => { r.time += 900; }; };
  await r.start();
  assert.equal(r.sent.length, 0);
  assert.equal(r.calls.length, 1);
  assert.equal(r.api.up, false);
  const second = rig();
  second.during = () => { second.delay = () => { second.time += 900; second.delay = null; }; };
  await second.start();
  assert.ok(second.last().box);
  assert.equal(second.calls.length, 1);
  second.api.clear();
});

test('same-size window drag updates before a slow re-read, stale results cannot cross a monitor change', async () => {
  const r = rig('systemsettings');
  await r.start();
  let release;
  r.delay = () => new Promise((resolve) => { release = resolve; });
  const pending = r.tick();
  r.area.x += 80;
  r.area.y += 30;
  await r.tick();
  assert.equal(r.time, 64);
  assert.deepEqual(r.last().box, { x: 340, y: 268, w: 80, h: 24 });
  r.area = { x: -1800, y: 0, w: 1120, h: 730 };
  await r.tick();
  release();
  await pending;
  assert.equal(r.last().off, true);
  r.delay = undefined;
  r.seen = [{ ...row, x: -1545, y: 120, w: 120, h: 36 }];
  await pass(r, 5); // once it has come to rest there
  assert.deepEqual(r.last().box, { x: 210, y: 168, w: 80, h: 24 });
  r.api.clear();
});

test('drop ungrounded steps, enforce three marks, refuse an export if a scroll races the capture', async () => {
  const r = rig();
  r.seen.push({ ...row, name: 'Monday', y: 380 }, { ...row, name: 'Tuesday', y: 410 });
  r.answer = [{ ...sentence, subject: 99 }, { ...sentence, also: [2, 3, 4] }];
  await r.start();
  assert.equal(r.last().total, 1);
  assert.equal(r.last().also.length, 2);
  const before = r.ctx.uia.scout.ask;
  r.ctx.uia.scout.ask = async (q) => {
    if (q.kind === 'picture') r.seen[0] = { ...row, y: 300 };
    return before(q);
  };
  await r.say('Save this as an annotated image');
  assert.ok(!r.sent.some((s) => s.png));
  assert.match(r.captions.at(-1), /couldn’t save/);
  r.api.clear();
});

/** What a reading takes, with ticks going on meanwhile as they do on a real PC. */
function slowly(r, ms) {
  r.reads = 0;
  r.delay = async () => {
    r.reads++;
    for (let n = 0, end = r.time + ms; r.time < end && n < 5000; n++) await new Promise(setImmediate);
  };
}
/** So many ticks go by. @param each what happens before each of them, true: it was something with the mouse or the keys */
async function pass(r, ticks, each = () => false) {
  for (let i = 1; i <= ticks; i++) {
    void (each(i) ? r.tick() : r.rest());
    for (let n = 0; n < 6; n++) await new Promise(setImmediate);
  }
}
async function begin(r) {
  void r.start();
  await pass(r, 60);
  assert.ok(r.last()?.box, r.captions.at(-1));
}

for (const ms of [20, 90, 200, 330]) test(`a reading that takes ${ms} ms: the marks stay, the keys stay, and he reads far less than all the time`, async () => {
  const r = rig();
  slowly(r, ms);
  await begin(r);
  const drawn = r.sent.length, keys = [...r.keys.keys()];
  r.reads = 0;
  await pass(r, 312);
  assert.equal(r.sent.length, drawn, 'nothing is hidden or drawn anew while nothing happens');
  assert.deepEqual([...r.keys.keys()], keys);
  assert.ok(r.reads >= 5 && r.reads <= 20, r.reads + ' readings in ten seconds');
  r.stamp++; // the key itself, and letting go of it
  r.keys.get('Right')();
  await pass(r, 40, (i) => i === 3);
  assert.equal(r.last().n, 2);
  assert.ok(!r.sent.some((s) => s.off));
  r.api.clear();
});

test('a scroll: with quick readings the marks follow, with slow ones they hide until he knows where they belong, and the keys stay', async () => {
  for (const [ms, hides] of [[20, false], [330, true]]) {
    const r = rig();
    slowly(r, ms);
    await begin(r);
    r.sent.length = 0;
    r.seen[0] = { ...row, y: 194 };
    await pass(r, 40, (i) => i <= 5);
    assert.equal(r.sent.some((s) => s.off), hides, ms + ' ms');
    assert.equal(r.last().box?.y, 182);
    assert.ok(r.keys.size);
    // A mouse that only moves about changes nothing.
    r.sent.length = r.reads = 0;
    await pass(r, 30, (i) => (r.pointer = { x: 300 + i, y: 250 }));
    assert.equal(r.sent.length, 0);
    assert.ok(r.reads <= 2, r.reads + ' readings');
    r.api.clear();
  }
});

test('marks go at once when the window is resized, closed, covered by a menu or turns private, however long he rests between readings', async () => {
  for (const [what, change] of [['resized', (r) => { r.area = { ...r.area, w: 700 }; r.delay = () => new Promise(() => {}); }], ['closed', (r) => { r.id = 8; }],
    ['menu', (r) => { r.ctx.input.raw.popupsOver = () => [3]; }], ['private', (r) => { r.title = 'Example - InPrivate'; }]]) {
    const r = rig();
    await r.start();
    assert.ok(r.last().box);
    change(r);
    void r.rest();
    assert.equal(r.last().off, true, what);
    r.api.clear();
  }
});

test('a window that is dragged takes its marks along, and is not read again and again on the way', async () => {
  const r = rig();
  slowly(r, 90);
  await begin(r);
  r.sent.length = r.reads = 0;
  r.ctx.input.raw.buttonDown = () => true;
  await pass(r, 20, (i) => {
    r.area.x += 10;
    r.seen[0] = { ...r.seen[0], x: r.seen[0].x + 10 };
    return (r.pointer = { x: 300 + 10 * i, y: 250 });
  });
  assert.ok(!r.sent.some((s) => s.off));
  assert.equal(r.last().box.x, 260 + 200);
  assert.ok(r.reads <= 3, r.reads + ' readings');
  r.api.clear();
});

test('a picture that shows something private when it is read again ends the lesson', async () => {
  const r = rig('code');
  r.seen = [{ ...row, type: 50030 }];
  let text = null;
  r.ctx.agent.reader = { able: true, read: async () => ({ w: r.area.w, h: r.area.h, lines: text || ocr(...r.lines[0]) }) };
  r.ctx.translation = { wrap: async () => Buffer.from('synthetic') };
  r.lines = [[230, 245]];
  await r.start();
  assert.equal(r.api.up, true, r.captions.at(-1));
  text = [[{ text: 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP', x: 9, y: 9, w: 90, h: 9 }]];
  r.lines = [];
  r.time += 600;
  await r.tick();
  await new Promise((done) => setTimeout(done, 30));
  await r.tick();
  assert.equal(r.api.up, false);
  assert.equal(r.keys.size, 0);
});
