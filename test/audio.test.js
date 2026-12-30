'use strict';
// Recordings: Bob's own sound engine (src/main/craft/audio), measured on sound that is made here, and the tool around it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const W = require('../src/main/craft/audio/wav');
const D = require('../src/main/craft/audio/dsp');
const orders = require('../src/main/craft/audio/orders');
const { beats } = require('../src/main/craft/audio/beats');
const { work } = require('../src/main/craft/audio/work');
const { read } = require('../src/main/craft/audio/plan');
const H = require('../src/main/craft/audio/hear');
const { meta } = require('../src/main/craft/audio/files');
const { pick } = require('../src/main/craft/film/media');
const { make } = require('../src/main/craft/maker');
const { Craft, TOOLS } = require('../src/main/craft');
const critic = require('../src/main/critic');

const HZ = 48000, folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-audio-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
let seed = 7;
const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** Something with the rhythm of speech: syllables of buzzing tones. @param parts [[from, to, level in dB]] */
function speech(seconds, parts, { noise = -120, hum = -120, hz = HZ } = {}) {
  const x = new Float32Array(Math.round(seconds * hz)), n = D.lin(noise), h = D.lin(hum);
  for (let i = 0; i < x.length; i++) x[i] = chance() * n * 1.7 + (h > 1e-5 ? h * (Math.sin((2 * Math.PI * 50 * i) / hz) + 0.5 * Math.sin((2 * Math.PI * 100 * i) / hz + 1) + 0.4 * Math.sin((2 * Math.PI * 150 * i) / hz + 2)) : 0);
  for (const [a, b, level] of parts) for (let i = Math.round(a * hz); i < b * hz && i < x.length; i++) {
    const t = i / hz, beat = Math.max(0, Math.sin(2 * Math.PI * 2 * (t - a) + 0.3)) ** 0.5; let v = 0;
    for (let k = 1; k < 14; k++) v += Math.sin(2 * Math.PI * 130 * k * t + k) / k;
    x[i] += v * beat * D.lin(level) * 0.8;
  }
  return { hz, ch: [x] };
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || ''} ${a} is not ${b} ± ${by}`);

test('WAV files of every usual kind are read as they were written', (t) => {
  const d = folder(t), s = speech(1, [[0, 1, -12]]);
  for (const bits of [16, 24]) { const f = W.write(path.join(d, `${bits}.wav`), { hz: 44100, ch: [s.ch[0], s.ch[0].map((v) => -v)] }, { bits }), r = W.read(f); assert.deepEqual([r.hz, r.ch.length, r.ch[0].length], [44100, 2, s.ch[0].length]); near(r.ch[1][5000], -s.ch[0][5000], 0.0002); }
  // 32-bit float with a longer head, and a length of 0 as in a recording that was cut off
  const b = Buffer.alloc(12 + 48 + 8 + 400); b.write('RIFF', 0); b.write('WAVEfmt ', 8); b.writeUInt32LE(40, 16); b.writeUInt16LE(0xfffe, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt16LE(32, 34); b.writeUInt16LE(3, 44); b.write('data', 60); for (let i = 0; i < 100; i++) b.writeFloatLE(i / 200, 68 + i * 4);
  fs.writeFileSync(path.join(d, 'f.wav'), b);
  const r = W.read(path.join(d, 'f.wav')); assert.equal(r.ch[0].length, 100); near(r.ch[0][50], 0.25, 1e-6);
  near(W.read(path.join(d, '16.wav'), { from: 0.5, to: 0.75 }).ch[0].length, 44100 / 4, 1);
  fs.writeFileSync(path.join(d, 'x.wav'), 'no sound'); assert.throws(() => W.read(path.join(d, 'x.wav')), /no WAV/);
});

test('loudness is what the standard says', () => {
  // EBU Tech 3341: a stereo tone of 1 kHz at -23 dBFS is -23 LUFS, at any rate
  for (const hz of [44100, 48000, 96000]) { const x = Float32Array.from({ length: hz * 5 }, (_, i) => D.lin(-23) * Math.sin((2 * Math.PI * 1000 * i) / hz)); near(D.loudness({ hz, ch: [x, x] }).lufs, -23, 0.1); }
  // A tone at a quarter of the rate whose samples all miss its top
  const x = Float32Array.from({ length: 48000 }, (_, i) => 0.5 * Math.sin((Math.PI / 2) * i + Math.PI / 4)), p = D.peaks({ hz: 48000, ch: [x] });
  near(p.peak, -9.03, 0.05); near(p.truePeak, -6.02, 0.3);
});

test('pauses, noise and hum are found by themselves', () => {
  const m = D.measure(speech(20, [[1.4, 6, -20], [9, 14, -20], [15.5, 19, -20]], { noise: -58, hum: -46 }));
  assert.equal(m.hum.hz, 50);
  assert.deepEqual(m.pauses.map((p) => p.map(Math.round)), [[0, 1], [6, 9], [14, 15], [19, 20]]);
  assert.ok(m.noiseAt[1] - m.noiseAt[0] > 0.3 && !m.pauses.every(([a, b]) => m.noiseAt[0] < a || m.noiseAt[1] > b), String(m.noiseAt));
  assert.equal(D.measure(speech(8, [[1, 6, -20]], { noise: -58 })).hum, null);
});

test('noise and hum go, and the voice stays', () => {
  const parts = [[1.5, 6, -20], [8, 12, -20]], clean = speech(14, parts), s = speech(14, parts, { noise: -50, hum: -44 }), level = (x, a, b) => { let p = 0; for (let i = a * HZ; i < b * HZ; i++) p += x.ch[0][i] ** 2; return 10 * Math.log10(p / ((b - a) * HZ)); };
  const quiet = level(s, 6.4, 7.8), voice = level(clean, 2, 5);
  D.dehum(s, { hz: 50 }); D.denoise(s, { from: 6.4, to: 7.8, amount: 14 });
  assert.ok(quiet - level(s, 6.4, 7.8) > 18, `only ${quiet - level(s, 6.4, 7.8)} dB`);
  near(level(s, 2, 5), voice, 1, 'voice');
});

test('the limiter holds, and every loudness is met', () => {
  for (const lufs of [-14, -16, -19, -23]) { const s = speech(12, [[0.5, 5, -30], [6, 11, -22]]); D.compress(D.level(s)); D.toLoudness(s, { lufs }); near(D.loudness(s).lufs, lufs, 0.3, 'loudness'); assert.ok(D.peaks(s).truePeak <= -0.95, String(D.peaks(s).truePeak)); }
});

test('a quiet speaker comes up to the other one, sharp sounds go down, another rate sounds the same', () => {
  const s = speech(16, [[0.5, 7, -18], [8.5, 15.5, -28]]); assert.ok(D.measure(s).jumps.length); D.level(s); assert.equal(D.measure(s).jumps.length, 0);
  const x = speech(6, [[0, 6, -20]]); for (let i = HZ; i < HZ * 1.2; i++) x.ch[0][i] += chance() * 0.25; const before = D.harsh(x); D.deess(x); assert.ok(before - D.harsh(x) > 2);
  const tone = { hz: 44100, ch: [Float32Array.from({ length: 44100 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 3000 * i) / 44100))] }, r = D.resample(tone, 48000); near(D.peaks(r).peak, -6, 0.1); near(r.ch[0].length, 48000, 2);
});

test('pieces are joined without a gap, and a moment is found again after cuts', () => {
  const s = speech(10, [[0, 10, -20]]), kept = D.keep(10, [[2, 4], [7, 8]]);
  assert.deepEqual(kept, [[0, 2], [4, 7], [8, 10]]); assert.deepEqual([1, 3, 5, 9].map((t) => D.moved(kept, t)), [1, 2, 3, 6]);
  near(D.seconds(D.join(kept.map(([from, to]) => ({ s, from, to })), 0.01)), 6.98, 0.01);
});

test('the beat of music is found', () => {
  for (const bpm of [84, 120, 140]) {
    const x = new Float32Array(HZ * 20), gap = (60 / bpm) * HZ;
    for (let b = 0; b * gap + 0.2 * HZ < x.length; b++) for (let i = 0; i < 6000; i++) { const k = Math.round(b * gap + 0.2 * HZ) + i; if (k < x.length) x[k] += b % 4 ? 0.3 * chance() * Math.exp(-i / 500) : 0.8 * Math.sin((2 * Math.PI * 60 * i) / HZ) * Math.exp(-i / 2500) + 0.2 * chance() * Math.exp(-i / 300); }
    const r = beats({ hz: HZ, ch: [x] }); near(r.bpm, bpm, 1, 'bpm'); for (const t of r.beats.slice(2, -2)) { const off = Math.abs(((t - 0.2) / (60 / bpm)) % 1); assert.ok(Math.min(off, 1 - off) * (60 / bpm) < 0.05, `${bpm}: ${t}`); }
  }
  assert.equal(beats({ hz: HZ, ch: [new Float32Array(HZ * 5)] }).beats.length, 0);
});

test('two recordings of the same scene are laid together by ear', (t) => {
  const d = folder(t), s = speech(30, [[1, 4, -20], [5.3, 9, -24], [11, 12.4, -18], [15, 21, -20], [23.7, 28, -22]], { noise: -60 }), a = W.write(path.join(d, 'a.wav'), { hz: HZ, ch: [s.ch[0].slice(3.217 * HZ)] }), b = W.write(path.join(d, 'b.wav'), { hz: HZ, ch: [s.ch[0].map((v) => -v * 0.3 + chance() * 0.001)] });
  const r = orders.sync({ a, b }); near(r.later, 3.217, 0.002); assert.ok(r.sure > 0.5);
  near(orders.sync({ a: b, b: a }).later, -3.217, 0.002);
});

test('a raw recording becomes a finished one in a thread of its own', async (t) => {
  const d = folder(t), file = W.write(path.join(d, 'in.wav'), speech(30, [[2, 9, -26], [14, 20, -36], [21, 28, -26]], { noise: -58, hum: -52 }));
  const base = { do: 'master', kind: 'voice', inputs: { a1: { file, words: [{ word: 'um,', start: 15, end: 15.4 }, { word: 'bees', start: 16, end: 16.5 }] } }, use: [{ file: 'a1', from: 0, to: null }], cut: [], fillers: false, clean: { hum: 'auto', noise: 'auto', gate: 'auto' }, voice: { high: 80, level: true, eq: [], deess: 'auto', compress: 'medium' }, pauses: { longer: 1.2, keep: 0.6 }, music: [], fadeIn: 0, fadeOut: 0, chapters: [{ file: 'a1', at: 0, title: 'One' }, { file: 'a1', at: 14, title: 'Two: more' }], split: false, ceiling: -1, bits: 16, out: path.join(d, 'out'), picture: path.join(d, 'p.png'), words: true };
  const r = await work(base); near(r.after.lufs, -19, 0.3); assert.ok(r.after.snr > r.before.snr + 6 && !r.after.hum); assert.ok(r.after.seconds < 24 && r.after.seconds > 20.5, String(r.after.seconds)); near(r.chapters[1].at, 8.2, 0.6); assert.equal(fs.readFileSync(path.join(d, 'p.png')).readUInt32BE(12), 0x49484452);
  const cut = await work({ ...base, pauses: null, fillers: true, split: true }); assert.equal(cut.counts.fillers, 1); near(cut.after.seconds, 29.5, 0.2); assert.deepEqual(cut.files.map((f) => path.basename(f.path)), ['out 01 One.wav', 'out 02 Two more.wav']); assert.deepEqual(cut.words.map((w) => w.word), ['bees']);
  const music = W.write(path.join(d, 'm.wav'), { hz: 44100, ch: [Float32Array.from({ length: 44100 * 40 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / 44100))] });
  const mixed = await work({ ...base, inputs: { ...base.inputs, m1: { file: music } }, music: [{ file: 'm1', at: 0, to: null, from: 0, gain: -8, duck: 14, fadeIn: 0.5, fadeOut: 2, loop: false }], lead: 4, tail: 3 }), s = W.read(mixed.files[0].path), power = (a, b) => { let p = 0; const n = (b - a) * HZ, w = (2 * Math.PI * 440) / HZ; let c = 0, q = 0; for (let i = 0; i < n; i++) { const v = s.ch[0][Math.round(a * HZ) + i]; c += v * Math.cos(w * i); q += v * Math.sin(w * i); } p = 20 * Math.log10((2 * Math.hypot(c, q)) / n); return p; };
  near(mixed.after.lufs, -16, 0.3); assert.ok(power(1.5, 2.5) - power(6, 7) > 10, `ducked by ${power(1.5, 2.5) - power(6, 7)}`);
  const ctl = new AbortController(), going = work(base, { signal: ctl.signal }); ctl.abort(); await assert.rejects(going, /stopped/);
});

test('what the model writes is checked field by field', () => {
  const seen = { media: { a1: { id: 'a1', seconds: 60 }, a2: { id: 'a2', seconds: 30 } }, words: {} }, bad = (o) => read(typeof o === 'string' ? o : JSON.stringify(o), seen).bad.join(' | ');
  assert.equal(bad('{"pauses": {"longer": "1.2 s",}, // short\n "music": [{"file": "a2"}],}'), '');
  assert.match(bad({ use: [{ file: 'C:\\Windows\\win.ini' }] }), /has to be a text of at most 8|there is no file/);
  assert.match(bad({ use: [{ file: 'a9' }] }), /no file “a9”, only a1, a2/);
  assert.match(bad({ clean: { noise: 60 } }), /clean\.noise has to be a number from 0 to 24 or "auto", false/);
  assert.match(bad({ run: 'calc.exe' }), /“run” is not known/); assert.match(bad({ cut: [{ from: 5, to: 3 }] }), /ends before it begins/); assert.match(bad({ cut: [{ from: 70, to: 80 }] }), /behind the end/);
  assert.match(bad({ fillers: true }), /not known here/); assert.match(bad({ out: { formats: ['exe'] } }), /none of wav, mp3/); assert.match(bad({ split: true }), /two chapters/);
  assert.throws(() => read('{"a": ', seen), (e) => e.mend && /no valid JSON/.test(e.message));
  assert.equal(read('{"__proto__": {"x": 1}}', seen).plan.x, undefined);
  const p = read('{"kind": "music", "voice": {"eq": [{"hz": 100, "gain": 2}]}}', seen).plan; assert.deepEqual([p.voice.high, p.voice.compress, p.voice.eq.length], [0, 'none', 1]);
  assert.equal(read('{"use":[{"file":"a1","from":"0:10","to":"0:20.5"}]}', seen).plan.use[0].to, 20.5);
});

test('what is said is asked for in pieces, and becomes captions that can be read', async (t) => {
  const d = folder(t), wav = W.write(path.join(d, 'a.wav'), speech(6, [[0, 5, -20]])), asked = [];
  const hear = H.hearing({ key: () => 'not-a-key', dir: d, onCost: (usd) => asked.push(usd), fetch: async (url, o) => { asked.push(url, o.body.get('response_format'), o.body.get('file').size); return { ok: true, json: async () => ({ words: [{ word: 'So', start: 0, end: 0.2 }, { word: 'hello', start: 0.3, end: 0.8 }], segments: [{ text: ' So, hello.', start: 0, end: 0.9 }] }) }; } });
  const r = await hear(wav); assert.deepEqual(r.words.map((w) => w.word), ['So,', 'hello.']); assert.equal(asked[1], 'verbose_json'); near(asked[3], 0.0006, 1e-5); assert.ok(asked[2] < 6 * 32100);
  await assert.rejects(H.hearing({ key: () => 'x', dir: d, fetch: async () => ({ ok: false, status: 401 }) })(wav), /doesn’t accept the key/);
  const words = 'So what is the first thing that people should know about bees? Um, they never sleep, and that is why the honey is always fresh in the morning'.split(' ').map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25 })), c = H.captions(words);
  assert.ok(c.every((x) => x.text.split('\n').length <= 2 && x.text.split('\n').every((l) => l.length <= 42)), JSON.stringify(c)); assert.ok(c.every((x, i) => !c[i + 1] || x.to <= c[i + 1].from + 0.001)); assert.ok(!/um/i.test(c.map((x) => x.text).join(' ')));
  const long = H.pieces(speech(100, [[0, 100, -20]], { hz: 8000 }), 45); assert.ok(long.length >= 3 && long.every((p) => p.to - p.from <= 45) && long.at(-1).to === 100);
  assert.match(meta({ title: 'a=b;c' }, [{ at: 0, title: 'x' }, { at: 2, title: 'y' }], 5), /title=a\\=b\\;c[^]*START=2000\nEND=5000/);
});

test('the file that is meant is found, and nothing else is touched', async (t) => {
  const d = folder(t), put = (n) => { const f = path.join(d, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); return f; }, memo = put('voice memo 3.m4a'), old = put('beach/IMG 1.mp4'), two = put('beach/IMG 2.mp4'); put('beach/cover.png'); put('beach/notes.txt');
  assert.deepEqual(await pick({ request: `clean up ${memo} please`, kind: 'audio' }), [memo]);
  assert.deepEqual(await pick({ request: `cut ${old} and ${two} together` }), [old, two]);
  await assert.rejects(pick({ request: 'clean up the recording', kind: 'audio' }), /can’t tell which recording/); await assert.rejects(pick({ request: `clean up ${d}/gone.wav`, kind: 'audio' }), /can’t find “gone.wav”/);
  const { Files } = require('../src/main/files'), found = { files: new Files(() => [d]), where: { known: () => ({ videos: d }) }, folderFor: async (n) => path.join(d, n), selected: async () => [], front: () => null, shown: () => '', last: () => null };
  assert.deepEqual(await pick({ request: 'make a film from the clips in my beach folder', found }), [old, two]); assert.deepEqual(await pick({ request: 'clean up voice memo 3.m4a', found, kind: 'audio' }), [memo]);
  assert.deepEqual(await pick({ request: 'clean up my latest recording', found, kind: 'audio' }), [memo]);
  assert.deepEqual(await pick({ request: 'cut these together', found: { ...found, selected: async () => [{ id: '1', files: [two, old] }] } }), [old, two]);
});

test('a whole job: found, listened to, mended after a mistake, measured, and gone on with', async (t) => {
  const d = folder(t), file = W.write(path.join(d, 'talk.wav'), speech(12, [[2, 6, -26], [8.5, 11, -26]], { noise: -56 })), was = fs.readFileSync(file), craft = new Craft({ tools: TOOLS }), asked = [];
  const go = (replies, project) => { const dir = fs.mkdtempSync(path.join(d, 'job')); return make({ tool: TOOLS.get('audio'), request: project ? 'make it shorter' : `clean up ${file}`, project, dir, critic, craft, ask: async () => false, think: async (input) => { asked.push(input); return replies.shift(); } }); };
  const made = await go(['title: My talk\n```json\n{"pauses": {"longer": 1, "keep": 90}, "out": {"formats": ["wav"]}}\n```', '```json\n{"pauses": {"longer": 1, "keep": 0.5}, "out": {"formats": ["wav"]}}\n```', 'score: 9\nwrong: nothing\ndone Clean.']);
  assert.match(JSON.stringify(asked[0][1]), /a1: “talk\.wav”[^]*input_image/); assert.match(JSON.stringify(asked[1].at(-1)), /pauses\.keep has to be a number from 0\.1 to 5/);
  assert.equal(path.basename(made.files[0].path), 'My talk.wav'); assert.deepEqual(made.local.findings, []); assert.ok(fs.readFileSync(file).equals(was), 'the original is as it was');
  const again = await go(['```change\n<<<<\n"keep": 0.5\n====\n"keep": 0.2\n>>>>\n```', 'done Shorter.'], { ...made, options: { ...made.options }, title: 'My talk' }); assert.ok(again.sound.after.seconds < made.sound.after.seconds - 0.3);
});

test('“in Audacity” gives it the cuts and the noise that were found here, and without Audacity the work is done all the same', async (t) => {
  const d = folder(t), A = require('../src/main/craft/audio/in-audacity'), file = W.write(path.join(d, 'talk.wav'), speech(14, [[1, 5, -26], [8, 12, -26]], { noise: -54, hum: -44 }));
  const order = { do: 'master', kind: 'voice', inputs: { a1: { file, words: [] } }, use: [{ file: 'a1', from: 0, to: null }], cut: [], clean: { hum: 'auto', noise: 'auto', gate: 'auto' }, voice: { high: 80, eq: [{ hz: 240, gain: -3, q: 1, kind: 'peak' }], compress: 'medium', deess: false, level: true }, pauses: { longer: 1.2, keep: 0.6 }, music: [], lead: 2, chapters: [{ at: 0, title: 'One' }, { at: 9, title: 'Two' }], lufs: null, ceiling: -1, bits: 16, out: path.join(d, 'out') };
  const made = await work(order), ready = await work({ do: 'prepare', inputs: order.inputs, kept: made.kept, kind: 'voice', lead: 2, tail: 0, music: [], seconds: made.after.seconds, out: d });
  assert.equal(made.set.hum, 50); assert.equal(ready.shift, 2); near(W.head(ready.file).seconds, 16, 0.01, 'the whole recording with the beginning for the music');
  near(ready.cuts.reduce((n, [a, b]) => n + b - a, 0), 14 - (made.after.seconds - 2), 0.1, 'as much is cut there as here');
  const list = A.steps({ order, set: made.set, cuts: ready.cuts, shift: 2, seconds: made.after.seconds, music: null, chapters: made.chapters }), kinds = list.map((s) => s.do);
  assert.deepEqual(kinds, ['hum', 'highpass', 'noise', 'cut', 'loudness', 'eq', 'compress', 'loudness', 'chapters']); assert.ok(list[2].from >= 2 && list[2].to > list[2].from); assert.equal(list.at(-2).lufs, undefined, 'Audacity takes -16 or -19 by itself');
  const c = A.curve(order.voice.eq); near(c.find((p) => p.hz === 240).db, -3, 0.05); assert.ok(c.length <= 20 && c.every((p, i) => !i || p.hz > c[i - 1].hz)); near(c.at(-1).db, 0, 0.1);
  await assert.rejects(A.inAudacity({ order, made, dir: d, name: 'x', ask: async () => false, connect: async () => { throw new Error('Audacity isn’t on this PC.'); } }), /isn’t on this PC/);
});

test('several recordings stay several files under their own names', async (t) => {
  const d = folder(t), put = (n, s) => W.write(path.join(d, n), s), a = put('one.wav', speech(5, [[0.5, 4, -26]], { noise: -60 })), b = put('two.wav', speech(6, [[0.5, 5, -40]], { noise: -75 })), craft = new Craft({ tools: TOOLS });
  const go = (source) => make({ tool: TOOLS.get('audio'), request: `clean up "${a}" and "${b}"`, dir: fs.mkdtempSync(path.join(d, 'job')), critic, craft, ask: async () => false, think: async (input) => (input.length < 3 ? `title: Both\n\`\`\`json\n${source}\n\`\`\`` : 'score: 9\nwrong: nothing\ndone Ok.') });
  const made = await go('{"use": ["a1", "a2"], "each": true, "out": "wav"}');
  assert.deepEqual(made.files.map((f) => path.basename(f.path)), ['one.wav', 'two.wav']); assert.equal(made.facts.recordings, 2);
  for (const f of made.files) near(D.loudness(W.read(f.path)).lufs, -19, 0.6, path.basename(f.path));
  assert.match(read('{"use": ["a1", "a2"], "each": true, "split": true, "chapters": [{"at": 0, "title": "x"}, {"at": 40, "title": "y"}]}', { media: { a1: { seconds: 60 }, a2: { seconds: 60 } } }).bad.join(), /each works on every file by itself/);
});

test('music between the words is not taken for noise', () => {
  const { measure } = require('../src/main/critic/measures/audio'), a = { lufs: -16, truePeak: -1.2, clipped: 0, snr: 12, noise: -40, hum: { hz: 50, level: -40 }, harsh: -12, jumps: [], pauses: [], seconds: 60 };
  const plan = (music) => ({ kind: 'voice', out: { ceiling: -1 }, clean: { noise: 'auto', hum: 'auto' }, voice: {}, cut: [], use: [{ file: 'a1', from: 0 }], music, lead: 0, tail: 0 });
  const found = (music) => measure({ made: { sound: { after: a, before: a, plan: plan(music), target: -16 } } }).map((f) => f.what).join();
  assert.match(found([]), /noise is heard.*hum/); assert.equal(found([{ file: 'a2' }]), '');
});

test('a long recording is held once, and that changes nothing in it', (t) => {
  const d = folder(t), one = speech(6, [[0.5, 2.5, -20], [3.5, 5.5, -20]], { noise: -50 }).ch[0], file = W.write(path.join(d, 'two.wav'), { hz: 48000, ch: [one, one] }, { bits: 24 }), odd = W.write(path.join(d, 'odd.wav'), { hz: 48000, ch: [one, one.map((v) => v * 0.5)] }, { bits: 24 });
  const twin = W.read(file, { one: 'same' }), both = W.read(file); assert.ok(twin.twin && twin.ch.length === 1 && Buffer.from(twin.ch[0].buffer).equals(Buffer.from(both.ch[0].buffer)));
  assert.deepEqual(D.measure(twin), D.measure(both), 'and is measured as both sides are'); assert.equal(W.read(odd, { one: 'same' }).ch.length, 2);
  assert.deepEqual(W.read(odd, { one: true }).ch[0], D.channels(W.read(odd), 1).ch[0]);
  const parts = (s) => [[0.4, 1.7], [2.2, 3.1], [3.1, 5.6]].map(([from, to]) => ({ s, from, to })), copy = D.join(parts(both)), same = D.join(parts(twin), undefined, { inPlace: true });
  assert.deepEqual(same.ch[0], copy.ch[0]); assert.equal(same.ch[0].buffer, twin.ch[0].buffer, 'the parts are moved together within it');
  const turned = [[3, 5], [0.5, 2]].map(([from, to]) => ({ s: both, from, to })), kept = both.ch[0].slice(); assert.equal(D.join(turned, undefined, { inPlace: true }).ch[0].length, D.join(turned).ch[0].length); assert.deepEqual(both.ch[0], kept, 'another order needs a copy');
});
