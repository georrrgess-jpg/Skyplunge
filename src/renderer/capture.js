// Hidden page: Bob's eyes (a continuous screen stream) and ears (microphone
// plus an on-device speech detector, so silence is never sent anywhere).
// While he rests the ears can wait for his name, which is all done in here.
import { NameListener } from './wake.js';
import { Spotter } from './wake-spotter.js';

const video = document.getElementById('video');

// ------------------------------------------------------------------ eyes ---
let stream = null;
const work = new OffscreenCanvas(1280, 720);
const wctx = work.getContext('2d', { alpha: false });
const tiny = new OffscreenCanvas(96, 54);
const tctx = tiny.getContext('2d', { willReadFrequently: true, alpha: false });

function closeScreen() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
}

async function openScreen({ sourceId, width, height }) {
  closeScreen();
  const s = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxWidth: Math.round(width), maxHeight: Math.round(height), maxFrameRate: 30 } },
  });
  stream = s;
  s.getVideoTracks()[0].onended = () => {
    if (stream === s) closeScreen();
  };
  video.srcObject = s;
  await video.play();
  for (let i = 0; i < 100 && !video.videoWidth; i++) await new Promise((r) => setTimeout(r, 20));
  if (!video.videoWidth) throw new Error('no picture from the screen');
}

function need() {
  if (!stream || !video.videoWidth) throw new Error('screen stream is closed');
}

async function encode(sx, sy, sw, sh, w, h, type = 'image/jpeg', quality = 0.82) {
  need();
  work.width = w;
  work.height = h;
  wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  return new Uint8Array(await (await work.convertToBlob({ type, quality })).arrayBuffer());
}

function thumb() {
  tctx.drawImage(video, 0, 0, 96, 54);
  return tctx.getImageData(0, 0, 96, 54).data;
}

// A small grey copy of each picture sent to the model, to tell whether anything changed since.
const grey = new OffscreenCanvas(384, 216);
const gctx = grey.getContext('2d', { willReadFrequently: true, alpha: false });
function look(source = work) {
  gctx.drawImage(source, 0, 0, 384, 216);
  const d = gctx.getImageData(0, 0, 384, 216).data;
  const out = new Uint8Array(384 * 216);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  return out;
}

// The last frame that was looked at, so that parts cut from it belong to what was compared.
const held = new OffscreenCanvas(1280, 720);
const hctx = held.getContext('2d', { alpha: false });
let frames = 0;
function hold(w, h) {
  held.width = w;
  held.height = h;
  hctx.drawImage(work, 0, 0);
  return ++frames;
}

/**
 * A part of the held frame at its own scale. The numbers along the top and the
 * left are positions in the full screenshot, so a place in it is read off, not worked out.
 */
async function part({ frame, x, y, w, h, left, top }) {
  if (frame !== frames) throw new Error('that frame is gone');
  const out = new OffscreenCanvas(w + left, h + top);
  const c = out.getContext('2d', { alpha: false });
  c.fillStyle = '#101418';
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(held, x, y, w, h, left, top, w, h);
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
  return new Uint8Array(await (await out.convertToBlob({ type: 'image/jpeg', quality: 0.86 })).arrayBuffer());
}

// Share of the picture that visibly differs.
function changed(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
  }
  return n / (a.length / 4);
}

/** @param idle how long to wait for a first change; without one, nothing is going to happen */
async function settle({ quiet = 110, max = 1100, expectChange = false, idle = Math.max(quiet, 140) }) {
  need();
  const start = performance.now();
  let prev = thumb(), still = start, moved = false;
  for (;;) {
    await new Promise((r) => setTimeout(r, 30));
    const now = performance.now();
    const next = thumb();
    if (changed(prev, next) > 0.0015) {
      moved = true;
      still = now;
    }
    prev = next;
    // Nothing visible yet: give a new window longer to appear than a click.
    const patience = moved ? quiet : expectChange ? max * 0.7 : idle;
    if (now - still >= patience || now - start >= max) return moved;
  }
}

const CLOSE_UP = 960 * 640; // the most pixels in a close-up, some 700 tokens

const calls = {
  open: openScreen,
  close: closeScreen,
  frame: async ({ w, h }) => {
    const drawn = encode(0, 0, video.videoWidth, video.videoHeight, w, h);
    const seen = look(), frame = hold(w, h); // before the canvas is reused
    return { bytes: await drawn, look: seen, frame };
  },
  part,
  look: async () => {
    need();
    return look(video);
  },
  png: () => encode(0, 0, video.videoWidth, video.videoHeight, video.videoWidth, video.videoHeight, 'image/png'),
  crop: ({ x, y, w, h }) => {
    need();
    const W = video.videoWidth, H = video.videoHeight;
    const sx = Math.max(0, x * W), sy = Math.max(0, y * H);
    const sw = Math.min(W - sx, Math.max(40, w * W)), sh = Math.min(H - sy, Math.max(40, h * H));
    const k = Math.min(3, Math.max(Math.sqrt(CLOSE_UP / (sw * sh)), 0.5));
    return encode(sx, sy, sw, sh, Math.round(sw * k), Math.round(sh * k), 'image/jpeg', 0.9);
  },
  settle,
};

bobApi.on('capture:call', async ({ id, method, args }) => {
  try {
    bobApi.send('capture:reply', { id, ok: true, value: await calls[method](args) });
  } catch (e) {
    bobApi.send('capture:reply', { id, ok: false, value: e.message || String(e) });
  }
});

// ------------------------------------------------------------------ ears ---
const PREROLL = 12; // blocks kept from before speech was detected (~380 ms)
const START_AT = 0.55, KEEP_AT = 0.35;
// Quiet that ends a turn. Short commands end sooner; long ones get room to breathe.
const endBlocks = () => (turn.called && turn.after < MIN_BLOCKS ? AFTER_NAME : turn.blocks < 50 ? 8 : 12); // ~260 ms, ~380 ms
const AFTER_NAME = 28; // “Hey Bob” and a breath, ~900 ms: what they want is still to come
// While Bob talks through the speakers, only a clear, sustained voice counts.
const BARGE_AT = 0.85, BARGE_HITS = 7;
const MIN_BLOCKS = 5;
const MAX_BLOCKS = 940; // 30 s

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
    this.input.copyWithin(0, 512);
    for (let i = 0; i < 512; i++) {
      const p = i * 1.5, j = p | 0, f = p - j;
      this.input[64 + i] = block24k[j] * (1 - f) + block24k[Math.min(767, j + 1)] * f;
    }
    const out = await this.session.run({ input: new ort.Tensor('float32', this.input.slice(), [1, 576]), state: this.state, sr: this.sr });
    this.state = out.stateN;
    return out.output.data[0];
  }
}

const turn = { on: false, hits: 0, quiet: 0, blocks: 0, voiced: 0, called: false, after: 0, pre: [] };

function toPcm(block) {
  const out = new Int16Array(block.length);
  for (let i = 0; i < block.length; i++) out[i] = Math.max(-1, Math.min(1, block[i])) * 32767;
  return new Uint8Array(out.buffer);
}

function endTurn() {
  if (!turn.on) return;
  turn.on = false;
  bobApi.send('mic:end', turn.voiced >= MIN_BLOCKS);
  Object.assign(turn, { hits: 0, quiet: 0, blocks: 0, voiced: 0, called: false, after: 0, pre: [] });
}

/** He rests, and only his name wakes him. What came with it is the beginning of the first request. */
let listener = null, talkedAt = 0;
async function onResting(block) {
  if (bobTalking) talkedAt = performance.now();
  if (performance.now() - talkedAt < 400) return listener.reset(); // that is himself, or the last of it in the room
  const call = await listener.hear(block);
  if (!call || mode !== 'name') return;
  mode = 'talk';
  want.talk = true; // the main process says so too, a moment later
  bobApi.send('mic:called', call.score);
  bobApi.send('mic:start');
  call.blocks.forEach((b) => bobApi.send('mic:audio', toPcm(b)));
  Object.assign(turn, { on: true, called: true, after: call.after, quiet: call.quiet, blocks: call.blocks.length, voiced: MIN_BLOCKS });
}

let levelTick = 0;
async function onBlock(block, detector) {
  let sum = 0;
  for (const v of block) sum += v * v;
  const level = Math.min(1, Math.sqrt(sum / block.length) * 7);
  if (++levelTick % 2 === 0) bobApi.send('mic:level', bobTalking && !turn.on ? 0 : level);
  if (bobTalking === 'hard') return endTurn(); // the Windows voice would be heard as speech

  const p = await detector.score(block);
  if (!turn.on) {
    turn.pre.push(block);
    if (turn.pre.length > PREROLL) turn.pre.shift();
    turn.hits = p > (bobTalking ? BARGE_AT : START_AT) ? turn.hits + 1 : 0;
    if (turn.hits >= (bobTalking ? BARGE_HITS : 3)) {
      turn.on = true;
      turn.voiced = turn.hits;
      bobApi.send('mic:start');
      turn.pre.forEach((b) => bobApi.send('mic:audio', toPcm(b)));
      turn.pre = [];
    }
    return;
  }
  bobApi.send('mic:audio', toPcm(block));
  turn.blocks++;
  if (p > KEEP_AT) {
    turn.quiet = 0;
    turn.voiced++;
    turn.after++;
  } else turn.quiet++;
  if (turn.quiet >= endBlocks() || turn.blocks >= MAX_BLOCKS) endTurn();
}

function stopMic() {
  endTurn();
  mic?.stream.getTracks().forEach((t) => t.stop());
  mic?.ctx.close();
  mic = null;
  bobApi.send('mic:level', 0);
}

// Two may want the microphone: Bob while he is awake, and his name while he rests.
const want = { talk: false, name: false, deviceId: '' };
let gen = 0, mode = '', spotter = null; // mode: '' | 'talk' | 'name'

async function startMic() {
  stopMic();
  const mine = ++gen, { deviceId } = want; // a newer start or stop makes this one give up
  vad ||= SpeechDetector.load();
  const detector = await vad.catch((e) => {
    vad = null;
    throw e;
  });
  if (mode === 'name') await loadSpotter(detector);
  if (mine !== gen) return;
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  let s;
  try {
    s = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base });
  } catch (e) {
    if (!deviceId || e.name === 'NotAllowedError') throw e;
    s = await navigator.mediaDevices.getUserMedia({ audio: base }); // that mic was unplugged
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
  detector.reset();
  listener?.reset();
  const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  let chain = Promise.resolve();
  const next = (block) => (mode === 'talk' ? onBlock(block, detector) : mode === 'name' && listener && onResting(block));
  node.port.onmessage = (e) => (chain = chain.then(() => mine === gen && next(e.data)).catch((err) => console.error(err)));
  ctx.createMediaStreamSource(s).connect(node);
  mic = { stream: s, ctx, deviceId };
  s.getAudioTracks()[0].onended = () => mic?.stream === s && restart();
}

/** Only for whoever wants to be able to call him: it takes some memory. */
async function loadSpotter(detector) {
  const read = async (name) => new Uint8Array(await (await fetch(`/assets/${name}`)).arrayBuffer());
  spotter ||= Spotter.load(ort, read);
  listener ||= new NameListener(detector, await spotter.catch((e) => {
    spotter = null;
    throw e;
  }));
}

const micError = (e) =>
  bobApi.send('mic:error', e.name === 'NotAllowedError' ? 'Windows is blocking the microphone. Turn it on in Settings › Privacy & security › Microphone.' : e.name === 'NotFoundError' ? 'No microphone found. You can still type to me.' : `The microphone didn’t start: ${e.message}`);

const restart = () => startMic().catch(micError);

/** The microphone goes on, stays on for the other of the two, or goes off for good. */
async function serve(patch) {
  Object.assign(want, patch);
  const was = mode;
  mode = want.talk ? 'talk' : want.name ? 'name' : '';
  if (!mode) {
    gen++;
    return stopMic();
  }
  // Plugged in after all. Listening for that keeps a process of Chromium's going, so not before the microphone is wanted.
  navigator.mediaDevices.ondevicechange ||= () => mode && !mic && restart();
  if (!mic || mic.deviceId !== want.deviceId) return restart();
  if (was === mode) return;
  endTurn();
  bobApi.send('mic:level', 0);
  try {
    if (mode === 'name') await loadSpotter(await vad);
    listener?.reset();
  } catch (e) {
    micError(e);
  }
}

bobApi.on('mic', ({ on, deviceId }) => serve({ talk: on, deviceId }));
bobApi.on('wake', ({ on, deviceId }) => serve({ name: on, deviceId }));
bobApi.on('duck', (kind) => (bobTalking = kind || ''));
bobApi.send('capture:ready');
