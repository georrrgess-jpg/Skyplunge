// Draws the video of a tutorial, picture by picture, and hands it over as a file: a title, every step with the pointer
// that goes there and clicks, and an end. Nobody sees this page. It only draws what main/tutorial/film.js has planned.
import { Bob } from './bob.js';
import { themeFor } from './themes.js';
import { mp4, webm } from './tutorial-box.js';

const W = 1920, H = 1080, FPS = 30, RATE = 48000, STILL_S = 0.5; // where nothing moves, two pictures a second do
const KEY_S = 2; // that often a whole picture, so that one can go to any place at once
const FRAME = { x: 192, y: 48, w: 1536, h: 864 }; // where the pictures of the screen are
const FONT = "'Onest', 'Segoe UI', sans-serif";
const PART = 4 << 20, BOB = 340; // his room, with his light in it
const send = (name, data) => window.bobApi.send(`teach:${name}`, data);

const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d', { alpha: false });
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => { const t = clamp(k); return t * t * t * (t * (6 * t - 15) + 10); };
const out = (k) => 1 - (1 - clamp(k)) ** 3;
const during = (t, from, long) => clamp((t - from) / long);
/** When what happens within a step, in seconds after it began. */
const AT = { move: 0.45, moved: 1.35, zoom: 0.4, zoomed: 1.6, click: 1.5, type: 1.75, fade: 0.35 };

// --- words ----------------------------------------------------------------------------------------------
function font(size, weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = size > 40 ? `${-size * 0.022}px` : '0px';
}
function lines(text, width, most) {
  const all = [];
  let line = '';
  for (let word of String(text).split(/\s+/)) {
    while (ctx.measureText(word).width > width) { // an address without a space in it
      let n = word.length;
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--;
      if (line) all.push(line);
      all.push(word.slice(0, n));
      [line, word] = ['', word.slice(n)];
    }
    if (line && ctx.measureText(`${line} ${word}`).width > width) all.push(line), (line = word);
    else line = line ? `${line} ${word}` : word;
  }
  if (line) all.push(line);
  if (all.length <= most) return all;
  let last = all[most - 1];
  while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  return [...all.slice(0, most - 1), `${last.trimEnd()}…`];
}
/** The largest of these sizes at which the text fits. */
function fitted(text, sizes, weight, width, most) {
  for (const size of sizes) {
    font(size, weight);
    const all = lines(text, width, 99);
    if (all.length <= most || size === sizes.at(-1)) return { size, all: lines(text, width, most) };
  }
}
function rounded(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// --- the scene ----------------------------------------------------------------------------------------------
let tones, bob, ground, pictures, plan;

function backdrop() {
  const g = new OffscreenCanvas(W, H), c = g.getContext('2d');
  c.fillStyle = '#0b0c11';
  c.fillRect(0, 0, W, H);
  for (const [x, y, r, tone, a] of [[260, -120, 980, tones.a, 0.2], [1720, 1180, 1050, tones.c, 0.17], [1500, -260, 760, tones.b, 0.12]]) {
    const light = c.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `${tone}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
    light.addColorStop(1, `${tone}00`);
    c.fillStyle = light;
    c.fillRect(0, 0, W, H);
  }
  return g;
}
const flow = (x, y, w, h) => {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, tones.a), g.addColorStop(0.55, tones.b), g.addColorStop(1, tones.c);
  return g;
};

function drawBob(x, y, t) {
  bob.step(1 / FPS, t);
  bob.draw(t);
  ctx.drawImage(bob.canvas, x - BOB / 2, y - BOB / 2, BOB, BOB);
}

function card(s, t) {
  const up = (from) => { const k = out(during(t, from, 0.6)); return { a: k, y: (1 - k) * 26 }; };
  const words = (all, size, weight, colour, y, from, step) => all.forEach((line, i) => {
    const { a, y: dy } = up(from + i * 0.08);
    font(size, weight);
    ctx.globalAlpha = a;
    ctx.fillStyle = colour;
    ctx.fillText(line, W / 2, y + i * step + dy);
  });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const end = s.kind === 'end', title = fitted(end ? 'That’s all there is to it' : s.title, [96, 84, 72, 60], 680, 1500, 3);
  const intro = end ? { size: 34, all: [] } : fitted(s.intro, [36, 32], 450, 1180, 3), step = title.size * 1.12;
  const foot = end ? s.title : `${s.count} ${s.count === 1 ? 'step' : 'steps'}`;
  const tall = 260 + title.all.length * step + (s.intro && !end ? 26 + intro.all.length * 50 : 0) + 84;
  let y = (H - tall) / 2 + 90;
  ctx.globalAlpha = up(0).a;
  drawBob(W / 2, y - 6, t);
  y += 168 + title.size * 0.8;
  words(title.all, title.size, 680, '#ffffff', y, 0.15, step);
  y += (title.all.length - 1) * step;
  if (intro.all.length && !end) words(intro.all, intro.size, 450, '#b9bcc8', (y += 76), 0.35, 50), (y += (intro.all.length - 1) * 50);
  const { a, y: dy } = up(0.5);
  ctx.globalAlpha = a;
  font(28, 600);
  const line = lines(foot, 1200, 1)[0], w = ctx.measureText(line).width + 56;
  rounded(W / 2 - w / 2, y + 52 + dy, w, 58, 29);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.fillStyle = '#e9e9ee';
  ctx.fillText(line, W / 2, y + 91 + dy);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** What part of the picture shows, as { x, y, w }, all in parts of it. The box and what is around it must stay readable. */
function lens(s, t) {
  const { spot, box } = s, k = ease(during(t, AT.zoom, AT.zoomed - AT.zoom));
  if (!spot || !k) return { x: 0, y: 0, w: 1 };
  const w = clamp(Math.max((box?.w || 0) * 1.6, (box?.h || 0) * 2, 0.52), 0.52, 1), at = (c) => clamp(c - w / 2, 0, 1 - w);
  const cx = box && box.w < 0.5 ? (box.x + box.w / 2 + spot.x) / 2 : spot.x, cy = box && box.h < 0.5 ? (box.y + box.h / 2 + spot.y) / 2 : spot.y;
  return { x: lerp(0, at(cx), k), y: lerp(0, at(cy), k), w: lerp(1, w, k) };
}

function pointer(x, y, press) {
  const z = 2.1 * (1 - press * 0.14);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#ffffff';
  ctx.fill(ARROW);
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17181d';
  ctx.fillStyle = '#ffffff';
  ctx.fill(ARROW);
  ctx.stroke(ARROW);
  ctx.restore();
}
const ARROW = new Path2D('M0 0l18 14.5-8.4 1.1 4.8 8.7-3.9 2-4.7-8.8L0 23z');

/** What is typed or pressed, on a plate over the lower edge of the picture. */
function plate(s, t, f) {
  const k = out(during(t, AT.type - 0.2, 0.3));
  if (!k || !(s.typed || s.keys)) return;
  const bottom = f.y + f.h - 34 + (1 - k) * 18;
  ctx.globalAlpha = k;
  ctx.textBaseline = 'middle';
  if (s.keys) {
    font(34, 600);
    const names = s.keys.map((n) => (n.length === 1 ? n.toUpperCase() : n[0].toUpperCase() + n.slice(1))), wide = names.map((n) => Math.max(76, ctx.measureText(n).width + 44));
    const down = 1 - Math.abs(during(t, AT.type + 0.25, 0.36) * 2 - 1), all = wide.reduce((a, b) => a + b + 16, -16);
    let x = f.x + f.w / 2 - all / 2;
    back(x - 28, bottom - 118, all + 56, 118);
    names.forEach((n, i) => {
      rounded(x, bottom - 98 + down * 5, wide[i], 74, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#17181d';
      ctx.textAlign = 'center';
      ctx.fillText(n, x + wide[i] / 2, bottom - 60 + down * 5);
      x += wide[i] + 16;
    });
    ctx.textAlign = 'left';
  } else {
    const { size, all } = fitted(s.typed, [36, 30], 550, f.w * 0.72, 2), letters = all.join('').length, long = Math.min(2, letters * 0.055);
    let left = Math.round(during(t, AT.type, long) * letters);
    const w = Math.max(...all.map((l) => ctx.measureText(l).width)) + 72, h = all.length * size * 1.4 + 44, x = f.x + f.w / 2 - w / 2;
    back(x, bottom - h, w, h);
    all.forEach((l, i) => {
      const now = l.slice(0, left), y = bottom - h + 24 + (i + 0.5) * size * 1.4;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(now, x + 34, y);
      if (left >= 0 && (left < l.length || i === all.length - 1) && (t < AT.type + long + 0.25)) {
        ctx.fillStyle = tones.a;
        ctx.fillRect(x + 37 + ctx.measureText(now).width, y - size * 0.6, 3, size * 1.15);
      }
      left = left > l.length ? left - l.length : -1;
    });
  }
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
}
function back(x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  rounded(x, y, w, h, 24);
  ctx.fillStyle = 'rgba(17,18,24,0.94)';
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();
}

function shot(s, t, before) {
  const image = pictures[s.picture];
  if (!image) {
    const { size, all } = fitted(s.title, [72, 60, 48], 640, 1300, 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    all.forEach((l, i) => ctx.fillText(l, W / 2, FRAME.y + FRAME.h / 2 + (i - (all.length - 1) / 2) * size * 1.2));
    ctx.textAlign = 'left';
    return plate(s, t, FRAME);
  }
  const fit = Math.min(FRAME.w / image.width, FRAME.h / image.height), w = image.width * fit, h = image.height * fit;
  const f = { x: (W - w) / 2, y: FRAME.y + (FRAME.h - h) / 2, w, h }, l = lens(s, t), on = (p) => ({ x: f.x + ((p.x - l.x) / l.w) * w, y: f.y + ((p.y - l.y) / l.w) * h });
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 26;
  rounded(f.x, f.y, w, h, 20);
  ctx.fillStyle = '#15161c';
  ctx.fill();
  ctx.restore();
  ctx.save();
  rounded(f.x, f.y, w, h, 20);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, l.x * image.width, l.y * image.height, l.w * image.width, l.w * image.height, f.x, f.y, w, h);
  if (s.spot) {
    const lit = ease(during(t, AT.moved - 0.1, 0.35)), at = on(s.spot);
    if (lit) {
      // All but the place itself steps back a little.
      const r = s.box ? { ...on(s.box), w: (s.box.w / l.w) * w, h: (s.box.h / l.w) * h } : { x: at.x - 46, y: at.y - 46, w: 92, h: 92 }, p = 10, round = s.box ? Math.min(16, r.h / 2 + p) : 60;
      ctx.beginPath();
      ctx.rect(f.x, f.y, w, h);
      ctx.roundRect(r.x - p, r.y - p, r.w + 2 * p, r.h + 2 * p, round);
      ctx.fillStyle = `rgba(8,9,13,${0.26 * lit})`;
      ctx.fill('evenodd');
      rounded(r.x - p, r.y - p, r.w + 2 * p, r.h + 2 * p, round);
      ctx.globalAlpha = lit;
      ctx.lineWidth = 5;
      ctx.strokeStyle = tones.a;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const rings = during(t, AT.click, 0.6);
    if (rings > 0 && rings < 1) {
      ctx.globalAlpha = (1 - rings) * 0.85;
      ctx.lineWidth = 6 * (1 - rings) + 1;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(at.x, at.y, 12 + out(rings) * 62, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // From where it was, in a slight curve.
    const k = ease(during(t, AT.move, AT.moved - AT.move)), from = before || { x: 0.6, y: 0.72 }, bend = Math.sin(k * Math.PI) * 0.03;
    const p = on({ x: lerp(from.x, s.spot.x, k) + bend, y: lerp(from.y, s.spot.y, k) - bend });
    pointer(p.x, p.y, 1 - Math.abs(during(t, AT.click - 0.1, 0.28) * 2 - 1));
  }
  plate(s, t, f);
  ctx.restore();
  rounded(f.x + 0.75, f.y + 0.75, w - 1.5, h - 1.5, 20);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.stroke();
}

const bare = (s) => s.replace(/[.!?…]+$/, '');
/** The number, what to do, and what is said, for those who read along. */
function caption(s, t) {
  const k = out(during(t, 0.08, 0.45)), more = s.say && bare(s.say) !== bare(s.title) ? s.say : '', x = FRAME.x + (s.n ? 92 : 0), wide = FRAME.w - (s.n ? 92 : 0);
  ctx.globalAlpha = k;
  ctx.textBaseline = 'middle';
  if (s.n) {
    const y = more ? 965 : 988;
    ctx.beginPath();
    ctx.arc(FRAME.x + 34, y, 34, 0, 7);
    ctx.fillStyle = flow(FRAME.x, y - 34, 68, 68);
    ctx.fill();
    ctx.fillStyle = '#17090f';
    ctx.textAlign = 'center';
    font(32, 720);
    ctx.fillText(String(s.n), FRAME.x + 34, y + 1);
    ctx.textAlign = 'left';
  }
  const title = fitted(s.title, more ? [42, 36, 32] : [46, 40, 34], 640, wide, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title.all[0], x + (1 - k) * 14, more ? 957 : 989);
  if (more) {
    const said = fitted(more, [28, 26, 24], 450, wide, 2);
    ctx.fillStyle = '#b9bcc8';
    said.all.forEach((l, i) => ctx.fillText(l, x + (1 - k) * 14, 1003 + i * said.size * 1.25));
  }
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
}

function scene(i, t) {
  const s = plan.steps[i];
  if (s.kind !== 'step') return card(s, t);
  shot(s, t, plan.steps.slice(0, i).findLast((x) => x.spot)?.spot);
  caption(s, t);
}

const over = new OffscreenCanvas(W, H), old = over.getContext('2d');
function paint(i, t) {
  ctx.drawImage(ground, 0, 0);
  scene(i, t);
  // Out of the one before: that is still there, and goes.
  const fade = 1 - ease(during(t, 0, AT.fade));
  if (i && fade > 0) (ctx.globalAlpha = fade), ctx.drawImage(over, 0, 0), (ctx.globalAlpha = 1);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, H - 6, W, 6);
  const done = (plan.steps[i].from + t) / plan.long;
  ctx.fillStyle = flow(0, 0, W, 0);
  ctx.fillRect(0, H - 6, W * done, 6);
  if (i === 0) (ctx.globalAlpha = 1 - during(t, 0, 0.3)), (ctx.fillStyle = '#0b0c11'), ctx.fillRect(0, 0, W, H), (ctx.globalAlpha = 1);
}
/** Whether anything moves at this time of a step. */
const moves = (s, t) => s.kind !== 'step' || t < 0.6 || (s.spot && t < AT.click + 0.7) || ((s.typed || s.keys) && t > AT.type - 0.25 && t < AT.type + 2.4);

// --- the file ------------------------------------------------------------------------------------------------
const VIDEO = [
  ...['avc1.640028', 'avc1.4d0028', 'avc1.42e028'].flatMap((codec) => ['no-preference', 'prefer-software'].map((hardwareAcceleration) => ({ kind: 'mp4', codec, hardwareAcceleration, avc: { format: 'avc' } }))),
  { kind: 'webm', codec: 'vp09.00.40.08' },
];
const AUDIO = { mp4: { codec: 'mp4a.40.2', bitrate: 128000 }, webm: { codec: 'opus', bitrate: 96000 } };
/** @param name of an encoder: some Windows without the Media Feature Pack, and any page that is not safe, has none at all */
const can = async (name, config) => (await window[name]?.isConfigSupported(config).catch(() => null))?.supported;

async function encodedSound(kind) {
  if (!plan.steps.some((s) => s.sound)) return null;
  const mix = new OfflineAudioContext(1, Math.ceil(plan.long * RATE), RATE);
  for (const s of plan.steps) {
    if (!s.sound) continue;
    const pcm = new Int16Array(s.sound.slice().buffer, 0, s.sound.length >> 1), piece = mix.createBuffer(1, pcm.length, 24000), to = piece.getChannelData(0), node = mix.createBufferSource();
    for (let i = 0; i < pcm.length; i++) to[i] = pcm[i] / 32768;
    node.buffer = piece;
    node.connect(mix.destination);
    node.start(s.soundAt);
  }
  const all = (await mix.startRendering()).getChannelData(0), track = { samples: [] };
  let broken = null;
  const encoder = new AudioEncoder({ error: (e) => (broken = e), output: (chunk, meta) => {
    if (meta?.decoderConfig?.description) track.description = bytes(meta.decoderConfig.description);
    keep(track, chunk);
  } });
  encoder.configure({ ...AUDIO[kind], sampleRate: RATE, numberOfChannels: 1 });
  for (let at = 0; at < all.length; at += RATE) {
    const data = all.slice(at, at + RATE), piece = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round((at / RATE) * 1e6), data });
    encoder.encode(piece);
    piece.close();
  }
  await encoder.flush();
  encoder.close();
  if (broken) throw broken;
  return track;
}
const bytes = (b) => (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) : new Uint8Array(b.slice(0)));
function keep(track, chunk) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  track.samples.push({ data, key: chunk.type === 'key', at: Math.max(0, chunk.timestamp), long: chunk.duration || 0 });
}

async function encodedPicture(config) {
  const track = { samples: [] };
  let broken = null;
  const encoder = new VideoEncoder({ error: (e) => (broken = e), output: (chunk, meta) => {
    if (meta?.decoderConfig?.description) track.description = bytes(meta.decoderConfig.description);
    keep(track, chunk);
  } });
  encoder.configure(config);
  let key = -Infinity, told = 0;
  try {
    for (let i = 0; i < plan.steps.length; i++) {
      const s = plan.steps[i], first = Math.ceil(s.from * FPS - 1e-6), end = Math.ceil((s.from + s.long) * FPS - 1e-6);
      if (s.kind !== 'step') bob.setState(s.kind === 'end' ? 'done' : 'speaking');
      for (let n = first; n < end;) {
        const t = n / FPS - s.from;
        paint(i, t);
        let more = 1;
        if (!moves(s, t)) while (more < STILL_S * FPS && n + more < end && !moves(s, t + more / FPS)) more++;
        const frame = new VideoFrame(canvas, { timestamp: Math.round((n / FPS) * 1e6), duration: Math.round((more / FPS) * 1e6) }), whole = n / FPS - key >= KEY_S;
        if (whole) key = n / FPS;
        encoder.encode(frame, { keyFrame: whole });
        frame.close();
        while (encoder.encodeQueueSize > 6 && !broken) await new Promise((r) => setTimeout(r, 2));
        if (broken) throw broken;
        n += more;
        const part = n / FPS / plan.long;
        if (part - told > 0.01) send('progress', (told = part)), await new Promise((r) => setTimeout(r));
      }
      old.drawImage(canvas, 0, 0);
    }
    await encoder.flush();
    if (broken) throw broken;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (!track.samples.length) throw new Error('nothing came out');
  return track;
}

async function make({ plan: p, pictures: jpegs, accent }) {
  plan = p;
  tones = themeFor(accent);
  ground = backdrop();
  bob = new Bob(document.createElement('canvas'), { accent, size: BOB / (window.devicePixelRatio || 1), still: true });
  bob.still = false; // he has his light, but this page says when he moves
  const words = plan.steps.map((s) => `${s.title}${s.say || ''}${s.typed || ''}`).join('');
  await Promise.all([450, 550, 600, 680].map((w) => document.fonts.load(`${w} 40px Onest`, `${words}That’s all there is to it…`)));
  pictures = await Promise.all(jpegs.map((b) => (b ? createImageBitmap(new Blob([b], { type: 'image/jpeg' })) : null)));
  const spoken = plan.steps.some((s) => s.sound);
  let trouble = null;
  for (const { kind, ...rest } of VIDEO) {
    const config = { ...rest, width: W, height: H, bitrate: 6e6, framerate: FPS, latencyMode: 'quality' };
    if (!(await can('VideoEncoder', config)) || (spoken && !(await can('AudioEncoder', { ...AUDIO[kind], sampleRate: RATE, numberOfChannels: 1 })))) continue;
    try {
      const audio = await encodedSound(kind), video = await encodedPicture(config);
      const parts = (kind === 'mp4' ? mp4 : webm)({ width: W, height: H, long: Math.round(plan.long * 1e6), video, audio, rate: RATE });
      return hand(parts, kind);
    } catch (e) {
      console.log(`${rest.codec}: ${e.message}`); // the next one may do
      trouble = e;
    }
  }
  throw new Error(trouble ? 'The video could not be made on this PC. Save it as a page instead.' : 'This PC has nothing that can make a video. Save it as a page instead.');
}

/** In pieces, so that no message is too big. */
async function hand(parts, ext) {
  let some = [], n = 0;
  const go = async () => {
    send('part', new Uint8Array(await new Blob(some).arrayBuffer()));
    [some, n] = [[], 0];
  };
  for (const p of parts) if (some.push(p), (n += p.length) >= PART) await go();
  if (n) await go();
  send('filmed', { ext });
}

window.bobApi.on('teach:film', (brief) => make(brief).catch((e) => send('filmed', { error: e.message })));
send('ready');
