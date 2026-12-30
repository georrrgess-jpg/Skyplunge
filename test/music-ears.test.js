'use strict';
// Bob's ears for music: WAV files, loudness, what he makes of a hum, a beat or a song, and the picture of a piece. All sound is
// made here, so what is right is known exactly.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const dsp = require('../src/main/craft/music/dsp');
const wav = require('../src/main/craft/music/wav');
const { hear } = require('../src/main/craft/music/ears');
const { listen } = require('../src/main/craft/music/listen');
const { draw } = require('../src/main/craft/music/picture');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-ears-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} should be within ${by} of ${b}`);
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const sine = (hz, level, seconds, rate = 48000) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => dsp.gain(level) * Math.sin(2 * Math.PI * hz * i / rate));

// A small band.
const RATE = 22050, NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SOUNDS = { sine: [1], hum: [1, 0.4, 0.2, 0.08, 0.04], saw: [1, 0.5, 0.33, 0.25, 0.2, 0.16], pluck: [1, 0.6, 0.3, 0.2] };
// One swing of each sound, looked up instead of reckoned for every moment.
const SWINGS = Object.fromEntries(Object.entries(SOUNDS).map(([kind, parts]) => [kind, Float32Array.from({ length: 4096 }, (_, i) => parts.reduce((v, p, k) => v + p * Math.sin(2 * Math.PI * (k + 1) * i / 4096), 0))]));
function tone(out, at, long, midi, vol, { kind = 'saw', cents = 0, vibrato = 0, scoop = 0 } = {}) {
  const from = Math.round(at * RATE), n = Math.round(long * RATE), swing = SWINGS[kind], soft = kind === 'hum' ? 0.04 : 0.006;
  for (let i = 0, turn = 0; i < n && from + i < out.length; i++) {
    const t = i / RATE, bend = (vibrato && vibrato * Math.min(1, t * 4) * Math.sin(2 * Math.PI * 5.5 * t)) - (scoop && t < 0.3 ? scoop * Math.exp(-t / 0.03) : 0);
    turn += 440 * 2 ** ((midi + cents / 100 + bend - 69) / 12) / RATE;
    out[from + i] += swing[(turn * 4096) & 4095] * vol * Math.min(1, t / soft, (long - t) / 0.03) * (kind === 'pluck' ? Math.exp(-t * 3) : 1);
  }
}
function drum(out, at, what, vol, rnd) {
  const from = Math.round(at * RATE), n = { kick: 0.3, snare: 0.18, hat: 0.05 }[what] * RATE;
  for (let i = 0, old = 0; i < n && from + i < out.length; i++) {
    const t = i / RATE, w = rnd() * 2 - 1, high = w - old;
    old = w;
    out[from + i] += vol * (what === 'kick' ? Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 35)))) * Math.exp(-t * 11) : what === 'snare' ? (high * 0.6 + 0.4 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t * 22) : high * Math.exp(-t * 80));
  }
}
const hiss = (out, level, rnd) => { for (let i = 0; i < out.length; i++) out[i] += (rnd() * 2 - 1) * level; return out; };
const HITS = { house: { kick: [0, 1, 2, 3], snare: [1, 3], hat: [0.5, 1.5, 2.5, 3.5] }, rock: { kick: [0, 2, 2.5], snare: [1, 3], hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] }, trap: { kick: [0, 0.75, 2.5], snare: [2], hat: Array.from({ length: 16 }, (_, i) => i / 4) }, boombap: { kick: [0, 1.5, 2.5], snare: [1, 3], hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] } };
function drums(out, start, bpm, count, style, rnd, vol = 1) { for (let b = 0; b < count; b++) for (const [what, list] of Object.entries(HITS[style])) for (const at of list) drum(out, start + (b * 4 + at) * 60 / bpm, what, vol * { kick: 0.8, snare: 0.5, hat: 0.25 }[what], rnd); }
const LOOPS = { major: [[0, '', 7, '', 9, 'm', 5, ''], [0, '', 9, 'm', 5, '', 7, ''], [0, '', 4, 'm', 5, '', 7, '']], minor: [[0, 'm', 8, '', 3, '', 10, ''], [0, 'm', 5, 'm', 8, '', 7, 'm'], [0, 'm', 10, '', 8, '', 10, '']] };
function chords(out, start, bpm, loop, root, count, vol, { cents = 0, sevenths = false } = {}) {
  const right = [], bar = 240 / bpm;
  for (let b = 0; b < count; b++) {
    const step = loop[(b % 4) * 2], minor = !!loop[(b % 4) * 2 + 1], at = (root + step) % 12, top = minor || step === 10 || step === 7 ? 10 : 11;
    for (const s of [0, minor ? 3 : 4, 7, ...(sevenths ? [top] : [])]) tone(out, start + b * bar, bar * 0.97, (at + s) % 12 + 60, vol, { cents });
    tone(out, start + b * bar, bar * 0.97, at + 36, vol * 1.3, { cents });
    right.push({ root: at, minor });
  }
  return right;
}

test('the transform is right, and a change of the sample rate keeps the tone', () => {
  const n = 256, rnd = dice(3), x = Float64Array.from({ length: n }, rnd), re = new Float64Array(n / 2 + 1), im = new Float64Array(n / 2 + 1);
  dsp.rfft(n)(x, re, im);
  for (const k of [0, 1, 17, n / 2]) near(Math.hypot(re[k], im[k]), Math.hypot(x.reduce((s, v, i) => s + v * Math.cos(2 * Math.PI * k * i / n), 0), x.reduce((s, v, i) => s + v * Math.sin(2 * Math.PI * k * i / n), 0)), 1e-9);
  const y = dsp.resample(sine(997, -6, 1), 48000, 44100);
  assert.equal(y.length, 44100);
  for (let i = 1000; i < 40000; i += 97) near(y[i], dsp.gain(-6) * Math.sin(2 * Math.PI * 997 * i / 44100), 3e-4);
  const gone = dsp.resample(sine(15000, 0, 0.5, 44100), 44100, 22050).subarray(500, 10000); // above what the new rate can hold
  assert.ok(Math.max(...gone.map(Math.abs)) < 0.001);
});

test('WAV files come back as they were written, in every depth', () => {
  const rnd = dice(1), a = Float32Array.from({ length: 70001 }, () => rnd() * 1.8 - 0.9), b = a.map((v) => -v / 2);
  for (const [bits, off] of [[16, 7e-5], [24, 2e-7], [32, 0]]) for (const list of [[a], [a, b]]) {
    const back = wav.read(wav.write(path.join(dir, 'x.wav'), list, { rate: 44100, bits }));
    assert.deepEqual([back.rate, back.bits, back.channels.length, back.channels[0].length], [44100, bits, list.length, 70001]);
    for (let i = 0; i < 70001; i += 13) near(back.channels.at(-1)[i], list.at(-1)[i], off);
  }
  const loud = wav.read(wav.write(path.join(dir, 'x.wav'), [new Float32Array([2, -2, NaN, 0])], { rate: 8000 })).channels[0];
  assert.deepEqual([...loud].map((v) => Math.round(v * 100) / 100), [1, -1, 0, 0]);
});

/** A WAV by hand, with whatever chunks one likes. */
const byHand = (...chunks) => { const body = Buffer.concat(chunks.map(([id, data, size = data.length]) => { const head = Buffer.alloc(8); head.write(id, 'latin1'); head.writeUInt32LE(size, 4); return Buffer.concat([head, data, Buffer.alloc(data.length & 1)]); })), head = Buffer.from('RIFF\0\0\0\0WAVE', 'latin1'); head.writeUInt32LE(body.length + 4, 4); return Buffer.concat([head, body]); };
const format = (kind, count, rate, bits, more = Buffer.alloc(0)) => { const b = Buffer.alloc(16); b.writeUInt16LE(kind, 0); b.writeUInt16LE(count, 2); b.writeUInt32LE(rate, 4); b.writeUInt32LE(rate * count * bits / 8, 8); b.writeUInt16LE(count * bits / 8, 12); b.writeUInt16LE(bits, 14); return Buffer.concat([b, more]); };

test('odd WAV files are read too, and others are named for what they are', () => {
  const eight = wav.read(byHand(['LIST', Buffer.from('odd')], ['fmt ', format(1, 1, 8000, 8)], ['data', Buffer.from([0, 128, 192])]));
  assert.deepEqual([...eight.channels[0]], [-1, 0, 0.5]);
  const more = Buffer.alloc(24); more.writeUInt16LE(22, 0); more.writeUInt16LE(24, 2); more.writeUInt16LE(1, 8);
  assert.deepEqual([...wav.read(byHand(['fmt ', format(0xfffe, 2, 48000, 24, more)], ['data', Buffer.from([0, 0, 64, 0, 0, 192])])).channels.map((c) => c[0])], [0.5, -0.5]);
  const f64 = Buffer.alloc(8); f64.writeDoubleLE(0.25);
  assert.equal(wav.read(byHand(['fmt ', format(3, 1, 48000, 64)], ['data', f64])).channels[0][0], 0.25);
  const i32 = Buffer.alloc(4); i32.writeInt32LE(-(2 ** 30));
  assert.equal(wav.read(byHand(['fmt ', format(1, 1, 48000, 32)], ['data', i32])).channels[0][0], -0.5);
  assert.equal(wav.read(byHand(['fmt ', format(1, 1, 8000, 16)], ['data', Buffer.alloc(200), 0xffffffff])).channels[0].length, 100, 'a recording that was broken off');
  assert.throws(() => wav.read(Buffer.from('ID3\x04 and so on, much more of it')), /MP3 file\. I need it as a WAV/);
  assert.throws(() => wav.read(Buffer.from('fLaC and so on, much more of it')), /FLAC/);
  assert.throws(() => wav.read(Buffer.from('hello, this is only a text')), /not a WAV/);
  assert.throws(() => wav.read(Buffer.alloc(0)), /empty/);
  assert.throws(() => wav.read(byHand(['fmt ', format(1, 1, 8000, 16)])), /no sound/);
  assert.throws(() => wav.read(byHand(['fmt ', format(17, 1, 8000, 4)], ['data', Buffer.alloc(8)])), /16 or 24 bit/);
});

test('loudness is what the standard says', () => {
  for (const [level, rate] of [[-23, 48000], [-33, 48000], [-23, 44100], [-20, 96000]]) { const s = sine(997, level, 5, rate), h = hear([s, s], rate); near(h.lufs, level, 0.05); near(h.truePeak, level, 0.05); }
  const s = sine(997, -23, 5);
  near(hear([s], 48000).lufs, -26, 0.05, 'one side alone');
  const join = (...list) => { const out = new Float32Array(list.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of list) { out.set(x, at); at += x.length; } return out; };
  // EBU Tech 3341, case 3, and 3342, case 1: quiet parts at both ends do not count, and the range is 10.
  const parts = join(sine(997, -36, 10), sine(997, -23, 60), sine(997, -36, 10));
  near(hear([parts, parts], 48000).lufs, -23, 0.1);
  const range = join(sine(1000, -20, 20), sine(1000, -30, 20));
  near(hear([range, range], 48000).lra, 10, 0.3);
  // The top of this one lies between the samples: 0.7 looks like 0.5.
  const between = Float32Array.from({ length: 48000 }, (_, i) => 0.7 * Math.sin(Math.PI / 2 * i + Math.PI / 4)), h = hear([between], 48000);
  near(h.peak, -6.1, 0.05); near(h.truePeak, -3.1, 0.3);
});

test('the other figures of a mix', () => {
  const l = sine(100, -12, 4), r = l.map((v) => -v), h = hear([l, l], 48000);
  assert.equal(h.correlation, 1); assert.equal(h.width.all, -60); near(h.bands.bass, 0, 0.1); assert.ok(h.bands.mid < -40); near(h.crest, 3, 0.05); assert.equal(h.clipped, 0);
  const wide = hear([l, r], 48000);
  assert.equal(wide.correlation, -1); assert.ok(wide.width.low > 20);
  const loud = hear([sine(100, 6, 1).map((v) => Math.max(-1, Math.min(1, v)))], 48000);
  assert.ok(loud.clipped > 1000);
  const rnd = dice(5), white = Float32Array.from({ length: 96000 }, () => rnd() - 0.5), w = hear([white], 48000);
  near(w.tilt, 0, 0.3); near(w.bands.high, 10 * Math.log10(5000 / 24000), 0.4);
  const hole = Float32Array.from(white, (v, i) => (i > 48000 && i < 86400 ? 0 : v)), gap = hear([hole], 48000).silence;
  assert.equal(gap.length, 1); assert.equal(gap[0].where, 'middle'); near(gap[0].length, 0.8, 0.05);
  const none = hear([new Float32Array(48000), new Float32Array(48000)], 48000);
  assert.ok(none.lufs <= -70 && none.silence.length === 1 && Object.values(none.bands).every(Number.isFinite));
  hear([new Float32Array(100)], 44100); // much too short, but no reason to stop
});

const score = {}, count = (what, right, of = 1) => { (score[what] ??= [0, 0])[0] += Number(right); score[what][1] += of; };
const reach = (what, share) => assert.ok(score[what][0] / score[what][1] >= share, `${what}: ${score[what].join(' of ')}`);
const flat = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
function judge(kind, h, { bpm, root, mode, start, right, cents = 0 }) {
  count(`${kind}: kind`, h.kind === kind);
  if (bpm) { const f = (h.tempo?.bpm || 0) / bpm; count(`${kind}: tempo`, Math.abs(f - 1) < 0.02); count(`${kind}: tempo, or half or double`, [0.5, 1, 2].some((k) => Math.abs(f / k - 1) < 0.02)); }
  if (mode) { count(`${kind}: key`, h.key?.root === root && h.key?.mode === mode); near(h.key?.cents ?? 99, cents, 12, 'cents'); }
  if (start !== undefined) { const bar = 240 / bpm; count(`${kind}: first bar`, Math.abs(((h.firstBeat - start) / bar + 1000.5) % 1 - 0.5) * bar < 0.05); }
  if (right) right.chords.forEach((c, b) => { const at = right.start + (b + 0.5) * 240 / right.bpm, got = h.chords.findLast((x) => h.firstBeat + x.beat * 60 / h.tempo.bpm <= at); count(`${kind}: chords`, !!got && got.root === c.root && /^.[#b]?m(?!aj)/.test(got.symbol) === c.minor); });
}

test('a hum or a line of one instrument: notes, tempo and key', () => {
  const RHYTHMS = [[1, 1, 1, 1], [1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 2], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 1, 2], [0.75, 0.75, 0.5, 1, 1]];
  for (let c = 0; c < 20; c++) {
    const rnd = dice(c * 77 + 5), bpm = [72, 80, 88, 95, 100, 108, 115, 120, 128, 140][c % 10], mode = c % 2 ? 'minor' : 'major', scale = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10], root = (c * 5) % 12, kind = ['hum', 'sine', 'saw', 'pluck'][c % 4], cents = [0, 20, -30, 35, 0][c % 5];
    const out = new Float32Array(Math.round((25 * 60 / bpm + 1) * RATE)), notes = [], base = 48 + root + (c % 3 === 2 ? 12 : 0), start = 0.3 + rnd() * 0.4;
    let step = 0, beat = 0;
    while (beat < 24) for (const length of RHYTHMS[Math.floor(rnd() * RHYTHMS.length)]) {
      if (beat >= 24) break;
      if (!beat || beat + length >= 24) step = 0; else { step += [-2, -1, -1, 1, 1, 2, 0, 3, -3][Math.floor(rnd() * 9)]; if (step > 8) step = 6; if (step < -4) step = -2; }
      const pitch = base + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7];
      notes.push({ beat, pitch });
      tone(out, start + beat * 60 / bpm + (kind === 'hum' ? (rnd() - 0.5) * 0.04 : 0), length * 60 / bpm * 0.92, pitch, 0.3, { kind, cents, vibrato: kind === 'hum' ? 0.35 : 0.1, scoop: kind === 'hum' ? 1 : 0 });
      beat += length;
    }
    const h = listen({ channels: [hiss(out, kind === 'hum' ? 0.012 : 0.003, rnd)], rate: RATE });
    judge('hum', h, { bpm, root, mode, cents });
    const k = (h.tempo?.bpm || 100) / bpm, zero = (h.melody[0]?.beat || 0) / k, used = new Set();
    for (const n of notes) { const i = h.melody.findIndex((m, j) => !used.has(j) && m.pitch === n.pitch && Math.abs(m.beat / k - zero - n.beat) < 0.3); if (i >= 0) used.add(i); count('hum: notes', i >= 0); }
    count('hum: no notes that are not there', used.size, h.melody.length);
  }
  reach('hum: kind', 1); reach('hum: tempo, or half or double', 0.95); reach('hum: tempo', 0.7); reach('hum: key', 0.8); reach('hum: notes', 0.97); reach('hum: no notes that are not there', 0.97);
});

test('chords without drums', () => {
  for (let c = 0; c < 10; c++) {
    const rnd = dice(c + 99), bpm = [70, 84, 92, 100, 110][c % 5], mode = c % 2 ? 'minor' : 'major', root = (c * 7 + 2) % 12, cents = [0, -25, 18][c % 3], out = new Float32Array(Math.round((8 * 240 / bpm + 0.5) * RATE));
    const right = chords(out, 0.2, bpm, LOOPS[mode][c % 3], root, 8, 0.08, { cents, sevenths: c % 4 === 3 });
    judge('chords', listen({ channels: [hiss(out, 0.003, rnd)], rate: RATE }), { root, mode, cents, right: { chords: right, bpm, start: 0.2 } });
  }
  reach('chords: kind', 1); reach('chords: key', 0.8); reach('chords: chords', 0.9);
});

test('drums alone', () => {
  for (let c = 0; c < 12; c++) {
    const rnd = dice(c + 7), style = Object.keys(HITS)[c % 4], bpm = { house: [122, 126, 130], rock: [96, 110, 150], trap: [140, 132, 146], boombap: [88, 92, 86] }[style][c >> 2] + (c % 3) * 0.3, start = 0.15 + (0.1 * c) % 0.5, out = new Float32Array(Math.round((8 * 240 / bpm + 0.5) * RATE));
    drums(out, start, bpm, 8, style, rnd);
    judge('beat', listen({ channels: [hiss(out, 0.004, rnd)], rate: RATE }), { bpm, start });
  }
  reach('beat: kind', 1); reach('beat: tempo, or half or double', 1); reach('beat: tempo', 0.75); reach('beat: first bar', 0.8);
});

test('whole songs', () => {
  for (let c = 0; c < 10; c++) {
    const rnd = dice(c + 17), style = Object.keys(HITS)[c % 4], bpm = { house: [122, 126, 128], rock: [96, 110, 150], trap: [140, 132, 146], boombap: [88, 92, 86] }[style][c >> 2], mode = c % 3 ? 'minor' : 'major', root = (c * 5 + 1) % 12, out = new Float32Array(Math.round((8 * 240 / bpm + 0.5) * RATE));
    drums(out, 0.25, bpm, 8, style, rnd, 0.8);
    const right = chords(out, 0.25, bpm, LOOPS[mode][c % 3], root, 8, 0.07, { sevenths: c % 2 === 1 });
    judge('song', listen({ channels: [out, out], rate: RATE }), { bpm, root, mode, start: 0.25, right: { chords: right, bpm, start: 0.25 } });
  }
  reach('song: kind', 0.9); reach('song: tempo, or half or double', 1); reach('song: key', 0.8); reach('song: first bar', 0.8); reach('song: chords', 0.9);
  if (process.env.SHOW) console.log(score);
});

test('what is unsure is said to be, and nothing is made up out of silence', () => {
  assert.equal(listen({ channels: [new Float32Array(RATE * 2)], rate: RATE }).kind, 'silence');
  const out = new Float32Array(RATE * 5);
  [60, 64, 67].forEach((p, i) => tone(out, 0.3 + i * 1.4, 1.2, p, 0.3, { kind: 'hum' }));
  const h = listen({ channels: [out], rate: RATE });
  assert.deepEqual(h.melody.map((n) => n.pitch), [60, 64, 67]);
  assert.ok(!h.tempo || h.tempo.sure < 0.4);
  assert.match(h.words.join(' '), /melody without drums/);
  assert.ok(NAMES.includes(flat[h.key.name.split(' ')[0]] || h.key.name.split(' ')[0]));
});

test('the picture of a piece is a whole PNG, with or without a score', () => {
  const sound = [sine(220, -12, 9, 44100)], notes = [{ beat: 0, length: 4, pitch: 57, vel: 0.8 }, { beat: 4, length: 4, pitch: 60, vel: 0.5 }], file = path.join(dir, 'p.png');
  const piece = { title: 'Déjà vu', genre: 'pop', tempo: 120, perBar: 4, bars: 4, beats: 16, key: { root: 9, mode: 'minor', name: 'A minor', scale: [0, 2, 3, 5, 7, 8, 10] }, sections: [{ name: 'Intro', bar: 0, bars: 4, beat: 0, beats: 16 }], chords: [{ beat: 0, length: 16, symbol: 'Am', root: 9, pitches: [0, 3, 7] }],
    tracks: [{ id: 'keys', name: 'Keys', group: 'chords', notes }, { id: 'kick', name: 'Kick', group: 'drums', drum: true, notes: [{ beat: 0, length: 0.2, pitch: 36, vel: 1 }] }, { id: 'none', name: 'Empty', group: 'lead', notes: [] }] };
  const shown = [];
  for (const p of [piece, null, { ...piece, tracks: [], sections: undefined, chords: undefined }]) {
    assert.equal(draw({ piece: p, channels: sound, rate: 44100, path: file }), file);
    const b = fs.readFileSync(file);
    assert.equal(b.toString('latin1', 1, 4), 'PNG');
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 900]);
    const long = b.readUInt32BE(33), raw = zlib.inflateSync(b.subarray(41, 41 + long));
    assert.equal(b.toString('latin1', 37, 41), 'IDAT'); assert.equal(raw.length, (1200 * 3 + 1) * 900);
    shown.push(raw);
  }
  assert.ok(!shown[0].equals(shown[1]));
  assert.ok(shown[0].includes(Buffer.from([0xc3, 0x9b, 0xff])), 'the chords have their colour');
  assert.ok(!Object.keys(piece.tracks[0]).includes('at'), 'the piece is left as it was');
});
