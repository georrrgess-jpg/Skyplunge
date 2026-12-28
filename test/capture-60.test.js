'use strict';
// Real agent and Screen, with numbered pixels and a synthetic Electron IPC peer.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const { rig } = require('./rig');
const { diagram } = require('../src/main/packs/drawing').ops;
const monitors = [7, 8].map((id, n) => ({ id, scaleFactor: 1, bounds: { x: n * 1280, y: 0, width: 1280, height: 720 } }));
const screen = { getAllDisplays: () => [...monitors], getPrimaryDisplay: () => monitors[0], dipToScreenRect: (_, r) => ({ ...r }) };
const ipcMain = new EventEmitter(), powerMonitor = new EventEmitter(), desktopCapturer = {};
const load = Module._load;
let Screen;
try {
  Module._load = function (id, ...rest) {
    return id === 'electron' ? { screen, ipcMain, desktopCapturer, powerMonitor } : load.call(this, id, ...rest);
  };
  ({ Screen } = require('../src/main/screen'));
} finally {
  Module._load = load;
}

const paused = { code: 'SCREEN_PAUSED' };
const deferred = { defer: true };
const area = { x: 140, y: 90, w: 158, h: 78 };
const pixels = 384 * 216;
const valueOf = (url) => Buffer.from(url.split(',')[1], 'base64')[0];
const images = (request) => request.input.flatMap((i) => i.output || i.content || []).filter((item) => item.type === 'input_image').map((item) => valueOf(item.image_url));

function desktop(t) {
  const r = rig(t), eyes = new Screen();
  r.agent.screen = eyes;
  const dots = new Uint8Array(pixels).fill(25);
  const d = { ...r, eyes, dots, calls: [], full: [], parts: [], greyBytes: 0, jpegBytes: 0, thumbnails: 0, stills: 0, next: 0 };
  const jpeg = (frame, part = false) => {
    (part ? d.parts : d.full).push(frame);
    const bytes = Buffer.alloc((part ? 512 : 16384) + 8, 255).subarray(4, -4).fill(frame);
    d.jpegBytes += bytes.length;
    return bytes;
  };
  const sender = {
    send(channel, { id, method, args }) {
      assert.equal(channel, 'capture:call');
      d.calls.push(method);
      if (!id) return;
      const ok = !d.fail?.includes(method);
      let value;
      if (!ok) value = method + ' failed';
      else if (method === 'frame') {
        value = { frame: ++d.next, look: dots.slice(), plain: dots.slice(), ready: true };
        d.greyBytes += value.look.byteLength + value.plain.byteLength;
        if (!args.defer) value.bytes = jpeg(d.next);
      } else if (method === 'part' || method === 'jpeg') value = jpeg(args.frame, method === 'part');
      else if (method === 'look') value = dots.slice();
      else if (method === 'settle') value = true;
      const reply = () => ipcMain.emit('capture:reply', { sender }, { id, ok, value });
      if (d.delay === method) d.reply = reply;
      else queueMicrotask(reply);
      d.sent?.(method);
    },
  };
  desktopCapturer.getSources = async ({ thumbnailSize }) => {
    if (thumbnailSize.width) d.thumbnails++;
    const thumbnail = { isEmpty: () => false, toJPEG: () => (d.stills++, Buffer.from([250])) };
    return monitors.map(({ id }) => ({ id: 'screen:' + id, display_id: String(id), thumbnail }));
  };
  eyes.attach({ webContents: sender, isDestroyed: () => false });
  t.after(async () => {
    await eyes.release();
    ipcMain.removeAllListeners();
    powerMonitor.removeAllListeners();
  });
  return d;
}

test('three unchanged model turns compare three fresh greys and carry only one JPEG', async (t) => {
  const d = desktop(t);
  d.script.push({ text: 'note first\n' }, { text: 'note second\n' }, { text: 'done ok\n' });
  d.agent.send('book a table for two and tell me');
  await d.idle();
  assert.deepEqual(d.requests.map(images), [[1], [], []]);
  assert.match(d.lastText(), /exactly as in the last screenshot/);
  assert.deepEqual(d.full, [1]);
  assert.deepEqual(d.parts, []);
  assert.equal(d.greyBytes, 3 * pixels * 2);
  assert.equal(d.jpegBytes, 16384);
  assert.equal(d.agent.batch.shot.frame, 3);
});

test('large and small changes keep the same full and ruled views, without discarded JPEGs', async (t) => {
  const d = desktop(t);
  const { click } = d.input;
  let step = 0;
  d.input.click = async (x) => {
    if (++step === 2) d.dots.fill(90);
    else d.dots.fill(185, 90 * 384 + 80, 90 * 384 + 116);
    return click(x);
  };
  d.script.push(...['click 5 5 | A', 'click 5 6 | B', 'click 5 7 | C', 'done ok'].map((line) => ({ text: line + '\n' })));
  d.agent.send('book a table for two and tell me');
  await d.idle();
  assert.deepEqual(d.requests.map(images), [[1], [2], [3], [4]]);
  assert.deepEqual(d.full, [1, 3]);
  assert.deepEqual(d.parts, [2, 4]);
  assert.equal(d.greyBytes, 4 * pixels * 2);
  assert.equal(d.jpegBytes, 2 * 16384 + 2 * 512);
  assert.match(d.lastText(), /Only what changed/);
});

test('ordinary grabs are eager and do not displace the model frame, even for an annotated diagram', async (t) => {
  const d = desktop(t), { eyes, agent } = d;
  const shot = await eyes.grab(deferred);
  assert.equal(shot.dataUrl, undefined);
  d.dots.fill(150);
  assert.equal(valueOf((await eyes.grab()).dataUrl), 2);
  assert.equal(valueOf(await eyes.part(shot, area)), 1);
  agent.sketch = { begin() {} };
  await diagram.run(agent, { head: 'shot Save' }, { batch: { shot }, signal: new AbortController().signal });
  assert.equal(valueOf(agent.sketch.screenshot.href), 1);
  assert.equal(agent.sketch.screenshot.href, shot.dataUrl);
  assert.equal((await agent.view(shot)).items[0].image_url, shot.dataUrl);
  assert.deepEqual(d.full, [2, 1]);
});

test('same-shot consumers share one encoding and a copied or superseded shot cannot claim a frame', async (t) => {
  const d = desktop(t), { eyes } = d;
  const shot = await eyes.grab(deferred);
  assert.deepEqual((await Promise.all([eyes.image(shot), eyes.image(shot)])).map(valueOf), [1, 1]);
  assert.deepEqual(d.full, [1]);
  await assert.rejects(eyes.image({ ...shot }), paused);
  const newer = await eyes.grab(deferred);
  await assert.rejects(eyes.image(shot), /frame is gone/);
  await assert.rejects(eyes.part(shot, area), /frame is gone/);
  d.delay = 'jpeg';
  const reading = eyes.image(newer);
  await eyes.grab(deferred);
  d.reply();
  await assert.rejects(reading, /frame is gone/);
  assert.equal(newer.dataUrl, undefined);
  assert.equal(d.thumbnails, 0);
});

test('a crop failure asks for the exact full frame, and a missing full frame never borrows another one', async (t) => {
  const d = desktop(t), { eyes, agent } = d;
  agent.shown = await eyes.grab(deferred);
  agent.previousId = 'prior';
  d.dots.fill(190, 50, 69);
  const shot = await eyes.grab(deferred);
  d.fail = ['part'];
  const full = await agent.view(shot);
  assert.equal(full.kind, 'full');
  assert.equal(valueOf(full.items[0].image_url), shot.frame);
  const missing = await eyes.grab(deferred);
  d.fail.push('jpeg');
  await assert.rejects(agent.view(missing), /jpeg failed/);
  assert.equal(missing.dataUrl, undefined);
  assert.deepEqual(d.calls, ['open', 'frame', 'frame', 'part', 'jpeg', 'frame', 'part', 'jpeg']);
  assert.equal(d.thumbnails, 0);
});

test('no screenshot or an answer by words costs no JPEG, and asking for the picture still works', async (t) => {
  const d = desktop(t), { agent, eyes } = d;
  agent.unseen = () => true;
  const first = await eyes.grab(deferred);
  assert.equal((await agent.sees(first, ['open a new app'])).kind, 'none');
  agent.shown = first;
  agent.previousId = 'prior';
  agent.byWords = true;
  d.dots.fill(95);
  const next = await eyes.grab(deferred);
  assert.equal((await agent.sees(next, [])).kind, 'none');
  agent.byWords = false;
  agent.named = true;
  d.input.windows = [{ id: 3, title: 'Entries', front: true }];
  d.uia.words = 'The entries in this window are available to read. '.repeat(6);
  d.uia.outline = async () => ({ items: Array.from({ length: 8 }, (_, i) => ({ name: 'Entry ' + i })), text: () => 'Entries\n1 First\n2 Second' });
  assert.equal((await agent.sees(next, [])).words, true);
  assert.deepEqual(d.full, []);
  agent.wantsAll = true;
  assert.equal((await agent.sees(next, [])).kind, 'full');
  assert.deepEqual(d.full, [2]);
});

test('a failed first capture still gets the ordinary guarded thumbnail, with no mismatched grey copy', async (t) => {
  const d = desktop(t);
  d.fail = ['frame'];
  const shot = await d.eyes.grab(deferred);
  assert.equal(d.thumbnails, 1);
  assert.equal(d.stills, 0);
  assert.equal(shot.look, undefined);
  assert.equal(shot.frame, undefined);
  assert.equal(valueOf((await d.agent.view(shot)).items[0].image_url), 250);
  assert.equal(d.stills, 1);
  assert.deepEqual(d.full, []);
  d.eyes.blocked = () => true;
  await assert.rejects(d.eyes.image(shot), paused);
  d.eyes.blocked = () => false;
  await assert.rejects(d.eyes.image(shot), paused);
  assert.equal(valueOf((await d.eyes.grab()).dataUrl), 250);
  assert.equal(d.stills, 2);
});

test('a fresh game check before and after deferred encoding also protects cached images', async (t) => {
  const d = desktop(t), { eyes } = d;
  let covered = false;
  eyes.covered = (_, fresh) => fresh && covered;
  const first = await eyes.grab(deferred);
  await eyes.image(first);
  covered = true;
  await assert.rejects(eyes.image(first), paused);
  covered = false;
  const second = await eyes.grab(deferred);
  covered = true;
  await assert.rejects(eyes.image(second), paused);
  assert.deepEqual(d.full, [1]);
  covered = false;
  const last = await eyes.grab(deferred);
  d.delay = 'jpeg';
  const reading = eyes.image(last);
  covered = true;
  d.reply();
  await assert.rejects(reading, paused);
  assert.equal(last.dataUrl, undefined);
  assert.equal(d.thumbnails, 0);
});

test('privacy changing during a crop never triggers a full image fallback', async (t) => {
  const d = desktop(t), { agent, eyes } = d;
  agent.shown = await eyes.grab(deferred);
  agent.previousId = 'prior';
  d.dots.fill(190, 50, 69);
  const shot = await eyes.grab(deferred);
  d.delay = 'part';
  const reading = agent.view(shot);
  eyes.blocked = () => true;
  d.reply();
  await assert.rejects(reading, paused);
  assert.deepEqual(d.full, []);
  assert.equal(d.thumbnails, 0);
});

for (const [stop, start] of [['lock-screen', 'unlock-screen'], ['suspend', 'resume']]) {
  test(stop + ' invalidates delayed replies even after ' + start, async (t) => {
    const d = desktop(t), { eyes } = d;
    const shot = await eyes.grab(deferred);
    d.delay = 'jpeg';
    const reading = assert.rejects(eyes.image(shot), paused);
    powerMonitor.emit(stop);
    await assert.rejects(eyes.grab(), paused);
    powerMonitor.emit(start);
    d.reply();
    await reading;
    await assert.rejects(eyes.image(shot), paused);
    assert.equal(shot.dataUrl, undefined);
    assert.equal(d.thumbnails, 0);
  });
}

test('monitor or renderer changes cannot revive even an identical frame number', async (t) => {
  const d = desktop(t), { eyes } = d;
  const first = await eyes.grab(deferred);
  d.delay = 'jpeg';
  const reading = eyes.image(first);
  eyes.use(2);
  d.reply();
  await assert.rejects(reading, paused);
  await eyes.ensure();
  eyes.use(1);
  await eyes.ensure();
  await assert.rejects(eyes.image(first), paused);
  const next = await eyes.grab(deferred);
  const pending = eyes.image(next);
  eyes.lost();
  d.reply();
  await assert.rejects(pending, paused);
  d.next = next.frame - 1;
  const fresh = await eyes.grab(deferred);
  assert.equal(fresh.frame, next.frame);
  await assert.rejects(eyes.image(next), paused);
  assert.equal(d.thumbnails, 0);
});

test('a missing monitor never falls back to a source labeled as a different one', async (t) => {
  const d = desktop(t);
  desktopCapturer.getSources = async () => [{ id: 'screen:8', display_id: '8', thumbnail: { isEmpty: () => false } }];
  await assert.rejects(d.eyes.grab(deferred), paused);
  await assert.rejects(d.eyes.still(), paused);
  assert.equal(await d.eyes.look(), undefined);
  assert.deepEqual(d.calls, []);
});

test('a replacement capture page retires the previous page and its pending reply', async (t) => {
  const d = desktop(t), { eyes } = d;
  const shot = await eyes.grab(deferred);
  d.delay = 'jpeg';
  const pending = eyes.image(shot);
  const sender = {
    send(_channel, { id }) {
      ipcMain.emit('capture:reply', { sender }, { id, ok: true, value: undefined });
    },
  };
  eyes.attach({ webContents: sender, isDestroyed: () => false });
  d.reply();
  await assert.rejects(pending, paused);
  assert.equal(d.calls.at(-1), 'close');
  assert.equal(shot.dataUrl, undefined);
  assert.equal(eyes.pending.size, 0);
});

test('initial connection waits and model retries give the batch exactly the shot that supplied its image', async (t) => {
  const d = desktop(t), { agent, eyes } = d;
  const shots = [], sent = [];
  const grab = eyes.grab.bind(eyes), create = agent.socket.create;
  eyes.grab = async (how) => {
    const shot = await grab(how);
    shots.push(shot);
    return shot;
  };
  let connections = 0;
  agent.connected = async (_signal, allowance) => {
    allowance.left = 500;
    return ++connections === 1;
  };
  agent.socket.create = (body, how) => {
    if (!how.aside) {
      sent.push({ shot: agent.batch.shot, images: images(body) });
      if (sent.length === 1) {
        d.dots.fill(110);
        return Promise.reject(Object.assign(new Error('synthetic disconnect'), { code: 'network', after: 1 }));
      }
    }
    return create(body, how);
  };
  agent.send('click the blue button');
  await d.idle();
  assert.equal(shots.length, 3);
  assert.equal(shots[0].dataUrl, undefined);
  assert.deepEqual(d.full, [2, 3]);
  assert.deepEqual(sent.map((item) => item.images), [[2], [3]]);
  assert.equal(sent[0].shot, shots[1]);
  assert.equal(sent[1].shot, shots[2]);
  assert.equal(shots[1].look[0], 25);
  assert.equal(shots[2].look[0], 110);
});

test('the agent cancels the initial grey comparison without waiting for IPC or falling back to a thumbnail', async (t) => {
  const d = desktop(t);
  d.delay = 'frame';
  d.sent = (method) => { if (method === 'frame') d.agent.halt(); };
  d.agent.send('click the blue button');
  await d.idle();
  assert.equal(d.eyes.pending.size, 0);
  d.reply();
  assert.deepEqual(d.full, []);
  assert.equal(d.requests.length, 0);
  assert.equal(d.thumbnails, 0);
});

test('before comparison a window switch replaces the whole shot, including the frame for the batch', async (t) => {
  const d = desktop(t);
  d.input.windows = [{ id: 5, title: 'Other', front: true }];
  d.sent = (method) => {
    if (method === 'frame' && d.next === 1) {
      d.input.windows = [{ id: 6, title: 'App', front: true }];
      d.dots.fill(88);
    }
  };
  d.agent.send('click the blue button');
  await d.idle();
  assert.deepEqual(d.requests.map(images), [[2]]);
  assert.equal(d.agent.batch.shot.frame, 2);
  assert.equal(d.agent.batch.shot.front, '6');
  assert.equal(d.agent.batch.shot.look[0], 88);
  assert.deepEqual(d.full, [2]);
});

test('somebody who goes to another window while the picture is made gets a new look, not an error', async (t) => {
  const d = desktop(t);
  d.input.windows = [{ id: 5, title: 'Other', front: true }];
  let switches = 0;
  d.sent = (method) => {
    if (method === 'jpeg' && switches < 3) d.input.windows = [{ id: 6 + switches++, title: 'App', front: true }];
  };
  d.agent.send('click the blue button');
  await d.idle();
  assert.equal(switches, 3);
  assert.equal(d.requests.length, 1, 'only a picture of what is in front is sent');
  assert.equal(d.agent.batch.shot.front, '8');
  assert.deepEqual(images(d.requests[0]), [d.agent.batch.shot.frame]);
});

test('windows that never stop changing end the request, and nothing is sent', async (t) => {
  const d = desktop(t);
  let id = 5;
  d.input.windows = [{ id, title: 'App', front: true }];
  d.sent = (method) => { if (method === 'jpeg') d.input.windows = [{ id: ++id, title: 'App', front: true }]; };
  d.agent.send('click the blue button');
  // He waits a little longer before each new look, four and a half seconds in all: more than idle() gives a job.
  for (let i = 0; i < 300 && d.agent.running; i++) await new Promise((r) => setTimeout(r, 50));
  await d.idle();
  assert.equal(d.requests.length, 0);
  assert.equal(d.full.length, 13);
});

test('aborting a slow JPEG removes its pending IPC immediately and ignores the late bytes', async (t) => {
  const d = desktop(t), { eyes } = d;
  const shot = await eyes.grab(deferred);
  d.delay = 'jpeg';
  const ctl = new AbortController(), reading = eyes.image(shot, ctl.signal);
  ctl.abort();
  await assert.rejects(reading, { name: 'AbortError' });
  assert.equal(eyes.pending.size, 0);
  d.reply();
  await assert.rejects(eyes.image(shot, ctl.signal), { name: 'AbortError' });
  assert.equal(shot.dataUrl, undefined);
  assert.deepEqual(d.full, [1]);
});

for (const stop of ['halt', 'window change']) {
  test('a ' + stop + ' during encoding keeps that picture from the model', async (t) => {
    const d = desktop(t);
    d.input.windows = [{ id: 2, title: 'App', front: true }];
    d.sent = (method) => {
      if (method !== 'jpeg') return;
      if (stop === 'halt') d.agent.halt();
      else d.input.windows = [{ id: 4, title: 'Another app', front: true }];
    };
    d.agent.send('click the blue button');
    await d.idle();
    // After a change of window he looks again. The first picture is never sent.
    const again = stop === 'window change';
    assert.deepEqual(d.full, again ? [1, 2] : [1]);
    assert.deepEqual(d.requests.map(images), again ? [[2]] : []);
    if (again) assert.equal(d.agent.batch.shot.front, '4');
    assert.equal(d.thumbnails, 0);
  });
}

for (const stop of ['Stop', 'lock-screen', 'suspend', 'lock and unlock', 'blocked', 'window change']) {
  test('no pixels of that picture leave when ' + stop + ' interrupts the socket handshake', async (t) => {
    const d = desktop(t);
    d.input.windows = [{ id: 2, title: 'App', front: true }];
    // Keep the real send path, including the extra grace period for billing
    // responses. Intervene only once the entire illustrated request is ready.
    const { ResponsesSocket } = require('../src/main/openai');
    const delayed = new ResponsesSocket(() => 'unused');
    delayed.handlers = new Map();
    const composed = [], sent = [];
    let inGrace;
    delayed.ready = async () => {
      if (stop === 'Stop') d.agent.halt();
      else if (stop === 'blocked') d.eyes.blocked = () => true;
      else if (stop === 'window change') d.input.windows = [{ id: 4, title: 'Another app', front: true }];
      else if (stop === 'lock and unlock') {
        powerMonitor.emit('lock-screen');
        powerMonitor.emit('unlock-screen');
      } else powerMonitor.emit(stop);
      return { send(packet) { sent.push(packet); throw new Error('unexpected delivery'); } };
    };
    d.agent.socket.create = (body, options) => {
      composed.push(images(body));
      const response = delayed.once(body, options);
      inGrace = !options.signal.aborted;
      return response;
    };
    d.agent.send('click the blue button');
    await d.idle();
    const again = stop === 'window change'; // what is in front now is looked at anew, and only that may go
    assert.deepEqual(composed, again ? [[1], [2]] : [[1]]);
    assert.equal(inGrace, true);
    assert.deepEqual(sent.map((packet) => images(typeof packet === 'string' ? JSON.parse(packet) : packet)), again ? [[2]] : []);
    assert.equal(delayed.handlers.size, 0);
    assert.equal(d.thumbnails, 0);
  });
}
