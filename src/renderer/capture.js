// Hidden page: Bob's eyes (a continuous screen stream) and ears (microphone
// plus an on-device speech detector, so silence is never sent anywhere).
// While he rests the ears can wait for his name, which is all done in here.
import { NameListener } from './wake.js';
import { Spotter } from './wake-spotter.js';
import { CALLS } from './wake-calls.js';
import { Turns } from './turns.js';
import { Still, COLS, ROWS } from './still.js';
import { Pulse } from './mic-pulse.js';
import { Melody } from './melody.js';
import { Level } from './level.js';

const video = document.getElementById('video');

// ------------------------------------------------------------------ eyes ---
let stream = null;
let generation = 0;
const work = new OffscreenCanvas(1, 1); // scratch space for a zoom or a saved PNG
const tiny = new OffscreenCanvas(COLS, ROWS);
const tctx = tiny.getContext('2d', { willReadFrequently: true, alpha: false });

function closeScreen() {
  generation++;
  early = given = wanted = held = model = null;
  work.width = work.height = 1;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  still.forget();
}

async function openScreen({ sourceId, width, height }) {
  closeScreen();
  const opening = generation;
  const s = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxWidth: Math.round(width), maxHeight: Math.round(height), maxFrameRate: 30 } },
  });
  if (generation !== opening) {
    s.getTracks().forEach((track) => track.stop());
    throw new Error('screen stream was closed while opening');
  }
  stream = s;
  s.getVideoTracks()[0].onended = () => {
    if (stream === s) closeScreen();
  };
  video.srcObject = s;
  await video.play();
  for (let i = 0; i < 100 && !video.videoWidth; i++) await new Promise((r) => setTimeout(r, 20));
  if (generation !== opening) throw new Error('screen stream was closed while opening');
  if (!video.videoWidth) throw new Error('no picture from the screen');
}

function need() {
  if (!stream || !video.videoWidth || !video.videoHeight || video.readyState < 2) throw new Error('screen stream is closed');
}

function draw(canvas, sx, sy, sw, sh, w, h) {
  need();
  canvas.width = w; // reset the pixels before reuse, even when the size is unchanged
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
}

async function encode(canvas, type = 'image/jpeg', quality = 0.82) {
  const before = generation;
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer());
  if (before !== generation) throw new Error('screen stream was closed while encoding');
  return bytes;
}

const still = new Still({
  copy: () => {
    tctx.drawImage(video, 0, 0, COLS, ROWS);
    return tctx.getImageData(0, 0, COLS, ROWS).data;
  },
});

// A small grey copy of each picture sent to the model, to tell whether anything changed since.
const grey = new OffscreenCanvas(384, 216);
const gctx = grey.getContext('2d', { willReadFrequently: true, alpha: false });
function look(source) {
  gctx.drawImage(source, 0, 0, 384, 216);
  const d = gctx.getImageData(0, 0, 384, 216).data;
  const out = new Uint8Array(384 * 216);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  return out;
}

// One frame for the model and one for ordinary grabs. A close-up, a saved picture
// or a second caller must never change what a later JPEG or part will show.
let frames = 0, held = null, model = null;
function retained(frame) {
  need();
  if (model && model.frame === frame) return model.canvas;
  if (held && held.frame === frame) return held.canvas;
  throw new Error('that frame is gone');
}

/**
 * A part of the held frame at its own scale. The numbers along the top and the
 * left are positions in the full screenshot, so a place in it is read off, not worked out.
 */
async function part({ frame, x, y, w, h, left, top }) {
  const source = retained(frame);
  const out = new OffscreenCanvas(w + left, h + top);
  const c = out.getContext('2d', { alpha: false });
  c.fillStyle = '#101418';
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(source, x, y, w, h, left, top, w, h);
  c.fillStyle = '#ffffff';
  c.font = '600 12px "Segoe UI", system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  for (let v = Math.ceil(x / 50) * 50; v < x + w; v += 50) {
    const at = left + v - x;
    c.fillRect(at, top - 3, 1, 3);
    if (at > left + 12 && at < out.width - 14) c.fillText(v, at, (top - 3) / 2 + 1);
  }
  c.textAlign = 'right';
  for (let v = Math.ceil(y / 50) * 50; v < y + h; v += 50) {
    const at = top + v - y;
    c.fillRect(left - 4, at, 4, 1);
    if (at > top + 5 && at < out.height - 6) c.fillText(v, left - 6, at);
  }
  return encode(out, 'image/jpeg', 0.86);
}

// A grey sample taken while the screen settles can save another wait. Always
// draw the actual shot anew, even if the two samples look just alike.
let wanted = null, early = null, given = null;
function getReady() {
  early = { ...wanted, at: performance.now(), plain: look(video) };
}

const READY_MS = 60; // about what a picture takes
const FRESH_MS = 1500; // after that a digit may have changed that is too small to tell in the grey copy
/** @param ready whether a picture is wanted next; the rest is in still.js */
async function settle({ ready = false, ...how }) {
  need();
  const before = generation;
  early = null;
  return still.settle({ ...how, soon: ready ? (left) => {
    if (before !== generation) return;
    if (left < 0) early = null;
    else if (!early && wanted && left <= READY_MS) getReady();
  } : null });
}

const CLOSE_UP = 960 * 640; // the most pixels in a close-up, some 700 tokens

const calls = {
  open: openScreen,
  close: closeScreen,
  frame: async ({ w, h, defer = false }) => {
    need();
    wanted = { w, h };
    const was = early;
    early = null;
    const canvas = (defer ? model : held)?.canvas || new OffscreenCanvas(w, h);
    const frame = ++frames;
    // Invalidate the previous id before reusing its canvas, even if drawing fails.
    if (defer) model = null;
    else held = null;
    draw(canvas, 0, 0, video.videoWidth, video.videoHeight, w, h);
    const seen = look(canvas), plain = look(video);
    const reply = { look: seen, frame, plain };
    if (was && was.w === w && was.h === h && performance.now() - was.at < FRESH_MS && still.alike(was.plain, plain, 384)) reply.ready = true;
    given = plain;
    if (defer) model = { frame, canvas };
    else {
      held = { frame, canvas };
      reply.bytes = await encode(canvas);
    }
    return reply;
  },
  jpeg: ({ frame }) => encode(retained(frame)),
  part,
  // @param calm for whoever wants to know whether anything but a film has changed since the last picture
  look: async ({ calm }) => {
    need();
    return calm ? still.calmed(look(video), given, 384) : look(video);
  },
  png: () => {
    draw(work, 0, 0, video.videoWidth, video.videoHeight, video.videoWidth, video.videoHeight);
    return encode(work, 'image/png');
  },
  crop: ({ x, y, w, h }) => {
    need();
    const W = video.videoWidth, H = video.videoHeight;
    const sx = Math.max(0, x * W), sy = Math.max(0, y * H);
    const sw = Math.min(W - sx, Math.max(40, w * W)), sh = Math.min(H - sy, Math.max(40, h * H));
    const k = Math.min(3, Math.max(Math.sqrt(CLOSE_UP / (sw * sh)), 0.5));
    draw(work, sx, sy, sw, sh, Math.round(sw * k), Math.round(sh * k));
    return encode(work, 'image/jpeg', 0.9);
  },
  settle,
  // They are done talking, so he is about to look.
  ready: ({ w, h }) => {
    need();
    wanted = { w, h };
    getReady();
  },
  // Something is about to be done, and what it changes is what he waits for.
  mark: ({ at }) => stream && still.mark(at),
  // He thinks, and does nothing.
  watch: () => stream && void still.watch(),
};

bobApi.on('capture:call', async ({ id, method, args }) => {
  try {
    bobApi.send('capture:reply', { id, ok: true, value: await calls[method](args) });
  } catch (e) {
    bobApi.send('capture:reply', { id, ok: false, value: e.message || String(e) });
  }
});

// ------------------------------------------------------------------ ears ---
let mic = null, vad = null, bobTalking = ''; // '' | 'soft' (echo is cancelled) | 'hard' (it is not)

class SpeechDetector {
  static async load() {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = '/ort/';
    const d = new SpeechDetector();
    d.session = await ort.InferenceSession.create('/assets/silero_vad.onnx', { executionProviders: ['wasm'] });
    d.sr = new ort.Tensor('int64', BigInt64Array.of(16000n), []);
    d.reset();
    return d;
  }

  reset() {
    this.state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]);
    this.input = new Float32Array(576); // 64 samples of context, then 512 new ones
  }

  async score(block24k) {
    const { input } = this;
    input.copyWithin(0, 512);
    for (let i = 0; i < 512; i++) {
      const p = i * 1.5, j = p | 0, f = p - j;
      input[64 + i] = block24k[j] * (1 - f) + block24k[Math.min(767, j + 1)] * f;
    }
    const out = await this.session.run({ input: new ort.Tensor('float32', input.slice(), [1, 576]), state: this.state, sr: this.sr });
    if (this.input === input) this.state = out.stateN; // no reset while scoring
    return out.output.data[0];
  }
}

function toPcm(block) {
  const out = new Int16Array(block.length);
  for (let i = 0; i < block.length; i++) out[i] = Math.max(-1, Math.min(1, block[i])) * 32767;
  return new Uint8Array(out.buffer);
}

let voice, turnGeneration; // whether the detector hears a voice is unknown for the pre-roll
const melody = new Melody();
const turns = new Turns({
  start: () => {
    voice = undefined;
    melody.fresh();
    turnGeneration = want.generation;
    bobApi.send('mic:start', turnGeneration);
  },
  audio: (block, now) => {
    if (turnGeneration !== want.generation) return;
    melody.hear(block);
    if (now !== undefined && now !== voice) bobApi.send('mic:voice', (voice = now));
    bobApi.send('mic:audio', toPcm(block));
  },
  end: (valid, quiet) => {
    if (turnGeneration !== want.generation) return;
    if (valid) bobApi.send('mic:how', { quiet, ...melody.end() }); // a few numbers, for main/over.js
    bobApi.send('mic:end', valid);
  },
  stirs: () => bobApi.send('mic:stirs'),
  firm: () => turnGeneration === want.generation && bobApi.send('mic:firm'),
  pause: (ms) => (!ms || turnGeneration === want.generation) && bobApi.send('mic:pause', ms),
  hint: (on) => bobApi.send('mic:hint', on),
});
bobApi.on('ease', (e) => turns.wait(e?.pause)); // how long they want him to wait for them
turns.wait(bobApi.ease?.pause);

/** He rests, and only his name wakes him. What came with it is the beginning of the first request. */
let listener = null, talkedAt = 0;
async function onResting(block, current) {
  if (bobTalking) talkedAt = performance.now();
  if (performance.now() - talkedAt < 400) return listener.reset(); // that is himself, or the last of it in the room
  const call = await listener.hear(block);
  if (!current()) return;
  if (want.trying) return tried(block, call);
  if (!call || mode !== 'name') return;
  mode = 'talk';
  want.talk = true; // the main process says so too, a moment later
  bobApi.send('mic:called', { call: call.call, score: call.score });
  turns.join(call);
}

/** The test in the settings: he says what he hears of his name, and does nothing about it. The sound stays in here. */
function tried(block, call) {
  if (call) bobApi.send('mic:tried', { call: call.call, first: call.first, score: call.score });
  else if (++levelTick % 2 === 0) bobApi.send('mic:tried', { level: loudness(block) });
}

function loudness(block) {
  let sum = 0;
  for (const v of block) sum += v * v;
  return Math.min(1, Math.sqrt(sum / block.length) * 7);
}

let levelTick = 0;
const nearer = new Level(); // for whoever speaks softly
async function onBlock(block, detector, current) {
  const level = loudness(block);
  if (++levelTick % 2 === 0) bobApi.send('mic:level', bobTalking && !turns.on ? 0 : level);
  if (bobTalking === 'hard') return turns.end(); // the Windows voice would be heard as speech
  const score = await detector.score(bobTalking ? block : nearer.hear(block));
  if (current()) turns.hear(block, score, !!bobTalking); // not what is left of his own voice
}

/** Is there a microphone, and does any sound come from it? The main process hears of every change. */
const pulse = new Pulse({ tell: (state) => bobApi.send('mic:health', { state, name: mic?.name || '', chosen: !mic?.other }), again: () => mode && restart() });

function stopMic() {
  pulse.stop();
  turns.reset();
  listener?.reset();
  mic?.stream.getTracks().forEach((t) => t.stop());
  mic?.ctx.close();
  mic = null;
  bobApi.send('mic:level', 0);
}

// Two may want the microphone: Bob while he is awake, and his name while he rests.
const want = { talk: false, name: false, trying: false, deviceId: '', generation: 0 };
let hearing = {}; // how easily he wakes, see NameListener.set
let following = false; // “Bob, …” too?
let gen = 0, mode = '', spotter = null; // mode: '' | 'talk' | 'name'
let releaseTimer;
function retireModels() {
  clearTimeout(releaseTimer);
  if (!vad && !spotter) return;
  releaseTimer = setTimeout(() => {
    if (mode || mic) return;
    const old = [vad, spotter];
    listener = spotter = vad = null;
    following = false;
    for (const work of old) work?.then((s) => Promise.allSettled(
      [s.session, s.ears, s.pair, s.join].map((model) => model?.release?.())
    )).catch(() => {});
  }, 300000);
  releaseTimer.unref?.();
}

/** They switched his name off while he is awake: what listens for it goes, and does not wait until he rests. */
let nameTimer;
function retireSpotter() {
  clearTimeout(nameTimer);
  if (!spotter || hearing.wanted !== false || want.name) return;
  nameTimer = setTimeout(() => {
    if (!spotter || mode === 'name') return;
    const old = spotter;
    listener = spotter = null;
    following = false;
    old.then((s) => Promise.allSettled([s.ears, s.pair, s.join].map((model) => model?.release?.()))).catch(() => {});
  }, 60000); // it may have been a slip
  nameTimer.unref?.();
}

async function startMic() {
  stopMic();
  const mine = ++gen, { deviceId } = want; // a newer start or stop makes this one give up
  clearTimeout(releaseTimer);
  // Let the audio device and WebAssembly start together. The worklet queues the
  // first blocks behind this promise, including speech before the model is ready.
  const loading = vad ||= SpeechDetector.load();
  let detector;
  const ready = loading.then(async (d) => {
    if (mine !== gen) return;
    detector = d;
    detector.reset();
    // They may have begun to talk to him meanwhile: that goes on, whatever has become of his name.
    if (mode === 'name') await loadSpotter(d).catch((e) => {
      if (mode === 'name') throw e;
      console.error(e);
    });
  }, (error) => {
    if (vad === loading) vad = null;
    throw error;
  });
  ready.catch(() => {}); // Permission can still be pending when the model fails.
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  let s, other = false;
  try {
    s = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base });
  } catch (e) {
    if (!deviceId || e.name === 'NotAllowedError') throw e;
    s = await navigator.mediaDevices.getUserMedia({ audio: base }); // that mic was unplugged
    other = true;
  }
  // Waiting for his name goes on all day, so that is opened the cheap way: it plays nothing, and need not hurry more than a block takes.
  const ctx = new AudioContext(mode === 'name' ? { sampleRate: 24000, latencyHint: 0.032, sinkId: { type: 'none' } } : { sampleRate: 24000, latencyHint: 'interactive' });
  const drop = () => {
    s.getTracks().forEach((t) => t.stop());
    ctx.close();
  };
  if (mine !== gen) return drop();
  await ctx.audioWorklet.addModule('mic-worklet.js');
  if (mine !== gen) return drop();
  nearer.reset();
  listener?.reset();
  const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  let chain = ready, revision = 0, waiting = 0;
  // A mode change can keep the same track. Drop blocks still on the port,
  // queued behind the detector, or inside an outstanding score().
  const flush = () => {
    revision++;
    mike.finishing = null;
    mike.failed = false;
    if (!turns.on) detector?.reset();
    if (node.port.postMessage) {
      waiting = revision;
      node.port.postMessage(waiting);
    }
  };
  node.port.onmessage = ({ data }) => {
    if (mine !== gen) return;
    if (typeof data === 'number') {
      if (data === waiting) waiting = 0;
      return;
    }
    if (waiting || mike.finishing) return;
    pulse.beat(data);
    const at = revision, current = () => mine === gen && at === revision;
    return chain = chain.then(() => {
      if (!current()) return;
      if (mode === 'talk') return onBlock(data, detector, current);
      if (mode === 'name' && listener) return onResting(data, current);
    }).catch((err) => {
      if (current()) mike.failed = true;
      console.error(err);
    });
  };
  const mike = (mic = { stream: s, ctx, deviceId, other, flush, pending: () => chain, name: s.getAudioTracks()[0].label });
  ctx.createMediaStreamSource(s).connect(node);
  pulse.start();
  usual().then((name) => (mike.usual = name));
  s.getAudioTracks()[0].onended = () => mic?.stream === s && restart();
  try { await ready; } catch (error) {
    if (mine !== gen) return;
    gen++;
    stopMic();
    retireModels();
    throw error;
  }
}

/** Only for whoever wants to be able to call him: it takes some memory. */
async function loadSpotter(detector) {
  const read = async (name) => new Uint8Array(await (await fetch(`/assets/${name}`)).arrayBuffer());
  spotter ||= Spotter.load(ort, read);
  const s = await spotter.catch((e) => {
    spotter = null;
    throw e;
  });
  listener ||= new NameListener(detector, s);
  await tune();
}

/** The test hears even what would not quite wake him, to say so. */
let tuning = null;
async function tune() {
  if (!listener) return;
  listener.set({ ease: want.trying ? 'easy' : hearing.ease });
  // Learning what to listen for takes a moment. Whatever they switch meanwhile comes after it, never beside it.
  await (tuning ||= follow().finally(() => (tuning = null)));
}
async function follow() {
  while (listener && !!hearing.bare !== following) {
    const bare = !!hearing.bare, mine = listener;
    await (await spotter).follow(bare ? CALLS : undefined);
    if (listener === mine) following = bare;
  }
}

const WHY = {
  NotAllowedError: ['blocked', 'Windows is blocking the microphone. Turn it on in Settings › Privacy & security › Microphone.'],
  NotFoundError: ['none', 'No microphone found. You can still type to me.'],
  NotReadableError: ['held', 'The microphone doesn’t start. Another program may be holding it.'],
};
function micError(e) {
  const [state, words] = WHY[e.name] || ['failed', `The microphone didn’t start: ${e.message}`];
  bobApi.send('mic:error', words);
  pulse.failed(state);
}

const restart = () => startMic().catch(micError);

/** Which microphones there are: the one that Windows prefers, and whether theirs is among them. */
const usual = async () => {
  const all = (await navigator.mediaDevices.enumerateDevices?.().catch(() => [])) || [], ears = all.filter((d) => d.kind === 'audioinput');
  return want.deviceId ? (ears.some((d) => d.deviceId === want.deviceId) ? want.deviceId : '') : ears.find((d) => d.deviceId === 'default')?.label || '';
};

/** A headset is plugged in, or the one they chose is back. He goes over to it, but not in the middle of a sentence. */
let moving = null;
async function devices() {
  clearTimeout(moving);
  if (!mode) return;
  if (!mic) return restart();
  if (turns.on) return void (moving = setTimeout(devices, 1000));
  const now = await usual();
  if (now && mic?.usual !== undefined && now !== mic.usual) restart();
}

/** The microphone goes on, stays on for the other of the two, or goes off for good. */
async function serve(patch) {
  const was = mode, previous = want.generation, testing = want.trying;
  Object.assign(want, patch);
  mode = want.talk ? 'talk' : want.name ? 'name' : '';
  if (!mode) {
    gen++;
    stopMic();
    return retireModels();
  }
  // Plugged in after all. Listening for that keeps a process of Chromium's going, so not before the microphone is wanted.
  navigator.mediaDevices.ondevicechange ||= devices;
  if (!mic || mic.deviceId !== want.deviceId) return restart();
  const sameMode = was === mode && (mode !== 'name' || testing === want.trying);
  if (sameMode && previous === want.generation && !mic.finishing) return;
  mic.flush();
  // Keep detecting the end of cancelled speech without treating its tail
  // as a new request. An idle detector must forget its pre-roll immediately.
  if (sameMode && turns.on) return;
  turns.reset();
  listener?.reset();
  bobApi.send('mic:level', 0);
  try {
    if (mode === 'name') await loadSpotter(await vad);
  } catch (e) {
    if (mode === 'name') micError(e); // else he is being talked to already, and hears that well
  }
}

bobApi.on('mic', async ({ on, deviceId, generation = want.generation, finish }) => {
  if (finish === undefined) return serve({ talk: on, deviceId, generation });
  const source = mic;
  if (!source || mode !== 'talk' || generation !== want.generation || source.finishing) {
    return bobApi.send('mic:flushed', { id: finish, failed: true });
  }
  // The detector may still be scoring the last syllable at key-up. Stop
  // accepting blocks now, then send the entire queue before the final end.
  source.finishing = finish;
  await source.pending();
  if (source !== mic || generation !== want.generation || source.finishing !== finish || mode !== 'talk') return;
  turns.end();
  bobApi.send('mic:flushed', source.failed ? { id: finish, failed: true } : finish);
  return serve({ talk: false, deviceId, generation });
});
bobApi.on('wake', ({ on, deviceId, trying = false, ...how }) => {
  hearing = how;
  serve({ name: on || trying, trying, deviceId });
  retireSpotter();
  tune().catch(micError);
});
bobApi.on('duck', (kind) => (bobTalking = kind || ''));
bobApi.send('capture:ready');
