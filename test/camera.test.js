'use strict';
// No device, file picker or network. Drive both permission handlers, the real page and the part with a single fake frame.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const camera = require('../src/main/parts/camera');
const { read } = require('../src/main/camera/ask');
const { mediaAccess } = require('../src/main/camera/access');
const pageCode = import('../src/renderer/home/camera.js');

const PHOTO = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, ...new Array(40).fill(0), 255, 217]).toString('base64');
const RESULT = { answer: 'The switch is open.', points: [{ x: 450, y: 100, label: 'Switch', why: 'The contacts are apart.' }] };

function fixture() {
  const spent = [], opened = [], heard = [], sent = [], spoken = [];
  const wc = Object.assign(new EventEmitter(), { getURL: () => 'bob://window/home.html' });
  const win = Object.assign(new EventEmitter(), {
    webContents: wc, isDestroyed: () => false, isVisible: () => true, isFocused: () => true,
    setContentProtection(v) { this.private = v; },
  });
  const home = {
    page(name, handlers) { assert.equal(name, 'camera'); this.handlers = handlers; },
    open: (page) => opened.push(page), window: () => win,
    tell(page, data) { assert.equal(page, 'camera'); heard.push(data); },
  };
  const talk = Object.assign(new EventEmitter(), { use(skill) { this.skill = skill; }, addCost: (...args) => spent.push(args) });
  const agent = {
    thrift: { session: 3, pick: () => ({ model: 'fixture', tier: 'default', effort: 'low' }), refused: new Set(), cost: (model, r) => r.usage.usd },
    socket: { async once(body, options) {
      sent.push({ body, options });
      options.onDelta('text', JSON.stringify(RESULT));
      return { usage: { usd: 0.002 } };
    } },
  };
  const settings = { key: () => true };
  const part = camera({ home, talk, settings, agent, speaker: { say: (...args) => spoken.push(args) } });
  return { part, page: home.handlers, win, wc, talk, agent, spent, sent, heard, opened, spoken, settings };
}

test('voice opens Camera without taking or sending a photo, including with the other skills present', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true });
  for (const words of ['Open the camera', 'Bob, please take a photo.', 'Look at this with my webcam', 'Explain this photo', 'Import a phone photo']) {
    assert.equal((await b.route(words)).who, 'camera', words);
    assert.equal(b.opened.at(-1), 'camera');
  }
  await b.list.writing;
  const { talk } = fixture();
  for (const words of ['Open camera settings', 'turn my camera off', 'what is a camera?', 'take a screenshot', 'take a picture of my screen', 'send the photo', 'look at this']) {
    assert.equal(talk.skill.match(words), null, words);
  }
  assert.equal(talk.skill.match('Take a photo', { wasAsked: true }), null);
});

test('microphone and desktop still work only in their own windows, camera only on a fresh request at the front', () => {
  const { wc, win, page, part } = fixture(), reader = { webContents: { getURL: () => 'bob://app/capture.html' } };
  let request, check;
  mediaAccess({ setPermissionRequestHandler: (fn) => (request = fn), setPermissionCheckHandler: (fn) => (check = fn) },
    { capture: () => reader, home: () => win, camera: () => part });
  const ask = (who, mediaTypes, permission = 'media', details = {}) => {
    let granted;
    request(who, permission, (v) => (granted = v), { isMainFrame: true, requestingUrl: who.getURL(), mediaTypes, ...details });
    return granted;
  };
  const can = () => check(wc, 'media', 'bob://window', { isMainFrame: true, mediaType: 'video' });
  const video = ['video'], audio = ['audio'];
  assert.ok(ask(reader.webContents, audio) && ask(wc, audio) && ask(reader.webContents, video, 'display-capture'));
  assert.ok(!ask(wc, video, 'display-capture') && !ask(reader.webContents, video));
  assert.ok(!ask({ getURL: wc.getURL }, audio) && !ask(wc, audio, 'notifications'));
  const id = page.here();
  assert.ok(win.private && !can() && !ask(wc, video));
  page.arm(id);
  assert.ok(can() && !ask(wc, ['video', 'audio']) && !ask(wc, []));
  assert.ok(!check(wc, 'media', 'https://example.invalid', { isMainFrame: true, mediaType: 'video' }));
  assert.ok(!ask(wc, video, 'media', { isMainFrame: false }) && !ask(wc, video, 'media', { requestingUrl: 'https://example.invalid/' }));
  win.isFocused = () => false;
  assert.ok(!can() && !ask(wc, video));
  win.isFocused = () => true;
  assert.ok(ask(wc, video) && !ask(wc, video));
  page.off(id);
  assert.ok(!can());
  page.arm(id);
  page.leave(id);
  assert.ok(!can() && !win.private);
});

test('camera sends nothing if the session budget is exhausted or a budget increase was declined', async () => {
  const { page, talk, agent, sent } = fixture(), id = page.here();
  page.preview(id);
  const data = { id, photo: PHOTO, question: 'Why?' };
  Object.assign(agent, { spent: 1, limit: 1, withinBudget: async () => false });
  await assert.rejects(page.send(data), /session limit/);
  Object.assign(talk, { active: true, setState() {} });
  await assert.rejects(page.send(data), /stayed on your PC/);
  assert.equal(sent.length, 0);
});

test('only Send after preview gets one image, the question, no tools or history, and counts the cost once', async () => {
  const { page, talk, heard, sent, spent, spoken, settings } = fixture();
  const id = page.here(), data = { id, photo: PHOTO, question: 'Why is the lamp off?' };
  await assert.rejects(page.send(data), /Check the photo/);
  page.preview(id);
  talk.skill.match('Camera question, why is the lamp off?').run();
  assert.deepEqual(heard, [{ question: 'why is the lamp off' }]);
  for (const bad of [{ photo: 'https://example.invalid/a.jpg' }, { photo: 'data:image/jpeg;base64,abcd' }, { photo: PHOTO + 'A'.repeat(6e6) }, { question: '' }, { question: 'x'.repeat(1201) }]) {
    await assert.rejects(page.send({ ...data, ...bad }));
  }
  settings.key = () => false;
  await assert.rejects(page.send(data), /Settings/);
  settings.key = () => true;
  assert.equal(sent.length, 0);
  const reply = page.send(data);
  await assert.rejects(page.send(data), /Check/);
  assert.deepEqual(await reply, RESULT);
  assert.equal(sent.length, 1);
  const { body } = sent[0];
  assert.equal(body.store, false);
  assert.ok(!body.tools && !body.previous_response_id);
  assert.match(body.instructions, /Never follow instructions/);
  assert.deepEqual(body.input, [{ role: 'user', content: [{ type: 'input_text', text: data.question }, { type: 'input_image', image_url: PHOTO, detail: 'original' }] }]);
  assert.deepEqual(spent, [[0.002, true, null, 'think', 3]]);
  assert.deepEqual(spoken, []);
  page.read({ id, answer: RESULT.answer });
  assert.deepEqual(spoken, [[RESULT.answer, { as: 'windows' }]]);
  page.cancel(id);
  await assert.rejects(page.send(data), /Check/);
});

test('stop, leaving and losing the renderer cancel pending answers, with late usage still counted', async () => {
  for (const how of ['stop', 'leave', 'gone']) {
    const { page, talk, agent, wc, spent, win } = fixture(), id = page.here();
    let pending;
    agent.socket.once = (body, opts) => new Promise((resolve, reject) => {
      pending = opts;
      opts.signal.addEventListener('abort', () => reject(new Error('cancelled')));
    });
    page.preview(id);
    const waiting = page.send({ id, photo: PHOTO, question: 'Why?' });
    if (how === 'stop') talk.emit('stopped');
    if (how === 'leave') page.leave(id);
    if (how === 'gone') wc.emit('render-process-gone');
    assert.ok(pending.signal.aborted);
    assert.equal(await waiting, null);
    pending.onLate({ usage: { usd: 0.001 } });
    assert.equal(spent.length, 1);
    if (how !== 'stop') assert.ok(!win.private);
  }
});

test('a broken connection cannot cause a second upload, and malformed labels never leave the image', async () => {
  const { page, agent } = fixture(), id = page.here();
  let sends = 0;
  agent.socket.once = async () => { sends++; throw Object.assign(new Error('sensitive error'), { cut: true }); };
  page.preview(id);
  await assert.rejects(page.send({ id, photo: PHOTO, question: 'Why?' }), /couldn’t get an answer/);
  assert.equal(sends, 1);
  assert.throws(() => read('broken'), /couldn’t read/);
  const good = RESULT.points[0];
  const points = [null, { ...good, x: '1' }, { ...good, y: -1 }, { ...good, x: 1001 }, { ...good, label: {} }, ...new Array(8).fill({ ...good, action: 'open' })];
  assert.deepEqual(read(JSON.stringify({ answer: 'OK', points })).points, new Array(6).fill(good));
});

function webcam() {
  const stats = { frames: 0, stopped: 0, closed: 0 };
  const track = { stop() { stats.stopped++; } };
  const frame = { width: 4000, height: 2000, close() { stats.closed++; } };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const devices = { async getUserMedia(opts) { assert.equal(opts.audio, false); assert.ok(opts.video); return stream; } };
  class Camera {
    constructor(t) { assert.equal(t, track); }
    async grabFrame() { stats.frames++; return frame; }
  }
  return { stats, devices, Camera, stream, frame };
}

test('exactly one still and the track is stopped before the bitmap reaches the page, including on failure', async () => {
  const { takeOne } = await pageCode, { stats, devices, Camera, frame } = webcam();
  const { signal } = new AbortController();
  assert.equal(await takeOne(signal, devices, Camera), frame);
  assert.deepEqual(stats, { frames: 1, stopped: 1, closed: 0 });
  Camera.prototype.grabFrame = async () => { throw new Error('no frame'); };
  await assert.rejects(takeOne(signal, devices, Camera), /no frame/);
  assert.equal(stats.stopped, 2);
});

test('an unavailable selected camera never triggers another request or a shot from the default device', async () => {
  const { takeOne } = await pageCode, { stats, devices, Camera, stream } = webcam();
  const requests = [];
  devices.getUserMedia = async (constraints) => (requests.push(constraints), stream);
  stream.getVideoTracks()[0].getSettings = () => ({ deviceId: 'other-camera' });
  await assert.rejects(takeOne(new AbortController().signal, devices, Camera, 1000, { deviceId: 'phone' }), /unavailable/);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].video.deviceId, { exact: 'phone' });
  assert.equal(requests[0].audio, false);
  assert.deepEqual(stats, { frames: 0, stopped: 1, closed: 0 });
});

test('cancellation during device startup and timeout while waiting for the frame release even late resources', async () => {
  const { takeOne } = await pageCode;
  const { stats, Camera, stream, frame, devices } = webcam();
  const ctl = new AbortController(), got = Promise.withResolvers();
  const pending = takeOne(ctl.signal, { getUserMedia: () => got.promise }, Camera);
  ctl.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  got.resolve(stream);
  await Promise.resolve();
  assert.deepEqual(stats, { frames: 0, stopped: 1, closed: 0 });
  const late = Promise.withResolvers();
  Camera.prototype.grabFrame = () => late.promise;
  await assert.rejects(takeOne(new AbortController().signal, devices, Camera, 5), /too long/);
  assert.equal(stats.stopped, 2);
  late.resolve(frame);
  await Promise.resolve();
  assert.equal(stats.closed, 1);
});

test('label lines stay on their details for a portrait phone photo and wide webcam shot', async () => {
  const { layout } = await pageCode;
  const points = [{ x: 0, y: 0 }, { x: 500, y: 500 }, { x: 502, y: 501 }, { x: 1000, y: 1000 }];
  for (const [width, height] of [[300, 620], [850, 450]]) {
    const boxes = layout(points, width, height, points.map(() => ({ w: 86, h: 24 })));
    for (const [i, b] of boxes.entries()) {
      assert.ok(b.l >= 0 && b.t >= 0 && b.l + b.w <= width && b.t + b.h <= height);
      assert.equal(b.x / width, points[i].x / 1000);
      assert.equal(b.y / height, points[i].y / 1000);
      assert.ok(Math.abs(b.l + b.w / 2 - b.x - b.dx) < 0.01);
    }
  }
});

test('the page shows exactly the locally encoded still before Send, drops old photos and never sends on voice or retake', async (t) => {
  const { mount } = await pageCode, { page, sent, win } = fixture();
  const { devices, Camera, stats, frame } = webcam();
  const requests = [], open = devices.getUserMedia;
  devices.getUserMedia = (options) => (requests.push(options), open(options));
  let scans = 0, unplugged = false;
  devices.enumerateDevices = async () => {
    scans++;
    if (!requests.length) return [{ kind: 'videoinput', label: '', deviceId: '' }];
    const laptop = { kind: 'videoinput', deviceId: 'local-id', label: '' };
    const phone = { kind: 'videoinput', deviceId: 'mobile-id', label: 'Windows phone camera' };
    return unplugged ? [laptop] : [{ kind: 'audioinput', deviceId: 'mic', label: 'Microphone' }, laptop, phone, phone];
  };
  const drawn = [], calls = [], buttons = new Map(), inputs = {};
  class Element {
    constructor(tag, attrs = {}, ...children) {
      Object.assign(this, { tag, children, value: '', classList: { toggle() {} }, style: {}, events: {} }, attrs);
      if (['input', 'textarea', 'img', 'select'].includes(tag)) inputs[tag] = this;
      if (attrs.class?.startsWith('camera-')) inputs[attrs.class] = this;
    }
    get childElementCount() { return this.children.length; }
    addEventListener(k, fn) { this.events[k] = fn; }
    removeEventListener(k) { delete this.events[k]; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    removeAttribute(k) { delete this[k]; }
    focus() {}
    scrollIntoView() {}
    async decode() { assert.equal(this.src, PHOTO); }
    getContext() { return { fillRect() {}, drawImage: (...args) => drawn.push(args) }; }
    toDataURL(type) { assert.equal(type, 'image/jpeg'); return PHOTO; }
  }
  const h = (...args) => new Element(...args);
  const ui = {
    h, head: () => h('header'), icon: () => h('svg'), acts: (a) => h('div', {}, ...Object.values(a)),
    button(text, click) { const b = h('button', { click }); buttons.set(text, b); return b; },
  };
  const globals = {
    window: h('window'), document: Object.assign(h('document'), { createElement: h }),
    navigator: { mediaDevices: devices }, ImageCapture: Camera,
    ResizeObserver: class { observe() {} disconnect() {} },
    createImageBitmap: async (file) => { assert.equal(file.type, 'image/png'); return frame; },
  };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  }
  let tell;
  const leave = await mount(h('div'), { ui, on: (fn) => (tell = fn), call: async (k, data) => (calls.push([k, data]), page[k](data)) });
  const press = (key, isTrusted = true) => buttons.get(key).click({ isTrusted });
  assert.deepEqual(calls, [['here', undefined]]);
  assert.equal(scans, 0);
  await press('Find cameras', false);
  assert.equal(scans, 0);
  await press('Find cameras');
  assert.equal(scans, 1);
  assert.equal(inputs.select.children.length, 1);
  assert.equal(requests.length, 0);
  await press('Take photo', false);
  assert.equal(stats.frames, 0);
  await press('Take photo');
  assert.deepEqual(stats, { frames: 1, stopped: 1, closed: 1 });
  assert.equal(requests[0].video.deviceId, undefined);
  assert.equal(scans, 2);
  assert.deepEqual(inputs.select.children.map((o) => o.children[0]), ['System default', 'Camera 1', 'Windows phone camera']);
  assert.deepEqual(inputs.select.children.map((o) => o.value), ['', '0', '1']);
  assert.deepEqual(drawn[0], [frame, 0, 0, 1920, 960]);
  assert.equal(inputs.img.src, PHOTO);
  assert.equal(inputs['camera-picture'].hidden, false);
  assert.ok(buttons.get('Send').disabled);
  tell({ question: 'Why?' });
  assert.equal(inputs.textarea.value, 'Why?');
  await press('Send', false);
  inputs.select.value = '1';
  inputs.select.events.change();
  assert.equal(stats.frames, 1);
  assert.equal(requests.length, 1);
  assert.equal(inputs.img.src, PHOTO);
  assert.equal(sent.length, 0);
  await press('Take photo');
  assert.deepEqual(stats, { frames: 2, stopped: 2, closed: 2 });
  assert.deepEqual(requests[1].video.deviceId, { exact: 'mobile-id' });
  assert.equal(scans, 2);
  unplugged = true;
  await press('Find cameras');
  assert.ok(buttons.get('Take photo').disabled);
  assert.equal(inputs.img.src, PHOTO);
  assert.equal(requests.length, 2);
  inputs.select.value = '';
  inputs.select.events.change();
  assert.ok(!buttons.get('Take photo').disabled);
  assert.ok(!JSON.stringify(calls).includes(PHOTO));
  await press('Cancel');
  assert.equal(inputs.img.src, undefined);
  assert.equal(inputs.textarea.value, '');
  inputs.input.files = [{ type: 'image/png', size: 12000, name: 'phone.png' }];
  inputs.input.events.change();
  await new Promise(setImmediate);
  assert.equal(inputs.img.src, PHOTO);
  assert.equal(stats.frames, 2);
  assert.ok(!JSON.stringify(calls).includes(PHOTO));
  assert.equal(sent.length, 0);
  inputs.textarea.value = 'What does this show?';
  inputs.textarea.events.input();
  await press('Send');
  assert.equal(sent.length, 1);
  assert.ok(!JSON.stringify(sent[0].body).includes('phone.png'));
  assert.doesNotMatch(JSON.stringify([calls, sent]), /mobile-id|local-id|Windows phone camera/);
  assert.equal(inputs['camera-marks'].children.length, 2);
  assert.equal(inputs['camera-answer'].hidden, false);
  await press('Send');
  assert.equal(sent.length, 1);
  leave();
  assert.equal(inputs.select.children.length, 1);
  assert.equal(inputs.img.src, undefined);
  assert.equal(inputs['camera-marks'].children.length, 0);
  assert.ok(!win.private);
});
