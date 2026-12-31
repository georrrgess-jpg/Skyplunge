'use strict';
// Films: the edit list becomes a cut that a program can follow to the frame, and where there is ffmpeg, a film is really made here and
// looked at. The timelines for other programs have tests of their own (film-timelines.test.js), and so have the wishes (film-wishes.test.js).
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { read } = require('../src/main/craft/film/edit');
const { parse, time } = require('../src/main/craft/film/list');
const ff = require('../src/main/craft/film/ffmpeg');
const { ass } = require('../src/main/craft/film/render');
const W = require('../src/main/craft/audio/wav');
const { measure, asked } = require('../src/main/critic/measures/film');
const { make } = require('../src/main/craft/maker');
const { Craft, TOOLS } = require('../src/main/craft');
const critic = require('../src/main/critic');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-film-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const words = 'So what is the first thing um that people should know about bees'.split(' ').map((word, i) => ({ word, start: 1 + i * 0.4, end: 1.35 + i * 0.4 }));
const beats = Array.from({ length: 60 }, (_, i) => i * 0.5 + 0.1);
const seen = () => ({
  words: { c1: words }, sync: { 'c1 c4': 2.5 },
  media: {
    c1: { id: 'c1', path: '/x/a.mp4', name: 'a.mp4', kind: 'video', seconds: 20, width: 1920, height: 1080, rate: [25, 1], channels: 2, hz: 48000, sound: { lufs: -26, snr: 30, pauses: [[0, 1], [7, 9], [19, 20]] } },
    c2: { id: 'c2', path: '/x/b.mov', name: 'b.mov', kind: 'video', seconds: 8, width: 1080, height: 1920, rate: [30, 1], channels: 0, sound: null },
    c3: { id: 'c3', path: '/x/c.png', name: 'c.png', kind: 'image', seconds: 0, width: 3000, height: 2000, rate: null, channels: 0, sound: null },
    c4: { id: 'c4', path: '/x/d.wav', name: 'd.wav', kind: 'audio', seconds: 24, channels: 1, hz: 48000, sound: { lufs: -20, snr: 40, pauses: [[9.5, 11.5]] }, music: { bpm: 120, sure: 0.8, beats, bars: beats.filter((_, i) => i % 4 === 0) } },
  },
});
const cut = (o) => { const r = read(JSON.stringify(o), seen()); assert.deepEqual(r.bad, []); return r.cut; };
const bad = (o) => read(JSON.stringify(o), seen()).bad.join('\n');

test('times and lists are read as people and models write them', () => {
  assert.deepEqual([time('1:02.5'), time('0:01:02'), time(3), time('90')], [62.5, 62, 3, 90]);
  assert.deepEqual(parse('{"a": 1, // one\n "b": [1, 2,],}'), { a: 1, b: [1, 2] });
});

test('the cut has whole frames without gaps, and never more than a clip has', () => {
  const c = cut({ clips: [{ file: 'c1', from: 2, to: 5.01 }, { file: 'c2', from: 6, to: 8, cross: 0.4 }, { file: 'c3', to: 3 }, { file: 'c1', from: 10, to: 14, speed: 2 }] });
  assert.deepEqual([c.width, c.height, c.rate], [1920, 1080, [25, 1]]);
  c.video.forEach((v, i) => { assert.ok(Number.isInteger(v.at) && Number.isInteger(v.frames)); if (i) { const p = c.video[i - 1]; assert.equal(v.at, p.at + p.frames - (v.cross?.frames || 0)); } });
  assert.equal(c.video[0].frames, 75); assert.equal(c.video[1].cross.frames, 10); assert.equal(c.video[3].frames, 50); assert.equal(c.frames, c.video[3].at + 50);
  assert.equal(c.video[1].fit, 'blur', 'an upright clip in a wide film gets a background'); assert.equal(c.video[1].gain, null);
  assert.equal(c.video[0].gain, 6, 'a quiet clip is raised to where a voice belongs');
  assert.deepEqual([cut({ shape: '9:16', clips: [{ file: 'c1', to: 2 }] })].map((x) => [x.width, x.height]), [[1080, 1920]]);
});

test('what makes no sense is said in words that can be mended', () => {
  assert.match(bad({ clips: [] }), /at least one/); assert.match(bad({ clips: [{ file: 'c9' }] }), /no file “c9”, only c1, c2, c3, c4/);
  assert.match(bad({ clips: [{ file: 'c1', from: 25 }] }), /only 20\.0 s long/); assert.match(bad({ clips: [{ file: 'c1', from: 5, to: 4 }] }), /ends before it begins/); assert.match(bad({ clips: [{ file: 'c4' }] }), /only sound/);
  assert.match(bad({ clips: [{ file: 'c2', sound: 'c4' }] }), /not known how c4 and c2 belong/); assert.match(bad({ clips: [{ file: 'c1' }], look: { lut: '/etc/x.cube' } }), /no such file/);
  assert.match(bad({ clips: [{ file: 'c1', to: 4 }], over: [{ file: 'c2', at: 9 }] }), /over\[0\] is at 0:09/); assert.match(bad({ clips: [{ file: 'c1', to: 4 }], titles: [{ text: 'A', at: 0 }, { text: 'B', at: 1 }] }), /same place at the same time/);
  assert.match(bad({ clips: [{ file: 'c1', to: 4 }], for: ['avid'] }), /none of film, resolve/); assert.match(bad({ clips: [{ file: 'c1', to: 4 }], run: 'x' }), /“run” is not known/);
  const none = seen(); none.words = {}; assert.match(read('{"clips":[{"file":"c1"}],"captions":{"from":"speech"}}', none).bad.join(), /nothing that is said is known/);
});

test('what is plainly meant is taken as it is meant, instead of another paid turn', () => {
  const a = cut({ shape: 'vertical', clips: ['a.mp4', { file: 'c2', start: 1, end: 3, cross: 'dissolve', gain: 'mute' }], titles: 'Hello', music: 'd.wav', voice: true });
  assert.deepEqual([a.width, a.video.map((v) => v.media), a.video[1].cross.kind, a.titles[0].text, a.music[0].media], [1080, ['c1', 'c2'], 'dissolve', 'Hello', 'c4']);
  const p = require('../src/main/craft/audio/plan').read('{"use": "talk.wav", "cut": [[1, 2]], "out": "mp3"}', { media: { a1: { id: 'a1', name: 'talk.wav', seconds: 60 } }, words: {} });
  assert.deepEqual([p.bad, p.plan.use[0].file, p.plan.cut[0].to, p.plan.out.formats], [[], 'a1', 2, ['mp3']]);
});

test('a clip that lies on its side is set upright, and a shaky one is held still', () => {
  const c = cut({ clips: [{ file: 'c1', from: 1, to: 4, turn: 90, steady: true }] }), v = c.video[0];
  assert.deepEqual([c.width, c.height, v.turn, v.steady, v.fit, v.focus], [1080, 1920, 90, true, 'fill', [0.5, 0.5]]);
  assert.ok(!('turn' in cut({ clips: [{ file: 'c1', to: 2 }] }).video[0])); assert.match(bad({ clips: [{ file: 'c1', turn: 45 }] }), /turn is one of 0, 90, 180, 270/);
});

test('pauses and ums go, and the jumps are hidden', () => {
  const c = cut({ clips: [{ file: 'c1' }], tighten: { longer: 0.8, keep: 0.2, fillers: true } });
  assert.equal(c.video.length, 3); assert.ok(c.frames / 25 < 20 - 1 - 2 - 1 + 0.7 && c.frames / 25 > 15.5, String(c.frames / 25));
  assert.ok(c.video.every((v) => !(v.from < 3.5 && v.from + v.frames / 25 > 3.7)), 'the um is not in any piece'); assert.deepEqual(c.video.map((v) => v.zoom[0]), [1, 1.12, 1]);
});

test('cuts land on the beat of the music', () => {
  const c = cut({ clips: [{ file: 'c1', from: 1, to: 2.8 }, { file: 'c2', from: 0, to: 1.7 }, { file: 'c1', from: 10, to: 12.2 }, { file: 'c2', from: 4, to: 6 }], beat: { every: 1 }, music: [{ file: 'c4' }] });
  for (const v of c.video.slice(1)) assert.ok(Math.min(...beats.map((b) => Math.abs(b - v.at / 25))) <= 0.021, `${v.at / 25} is on no beat`);
});

test('a separate microphone is laid under the picture to the hundredth', () => {
  const c = cut({ clips: [{ file: 'c1', from: 4, to: 8, sound: 'c4' }] }); assert.deepEqual(c.video[0].sound, { media: 'c4', from: 6.5 });
  assert.match(bad({ clips: [{ file: 'c1', from: 4, to: 8, sound: 'c2' }] }), /not known how/);
  assert.equal(cut({ clips: [{ file: 'c1', from: 4, to: 8, sound: 'c1' }] }).video[0].sound, null, 'a clip that names itself keeps its own sound');
});

test('captions follow the cut, two short lines at most, and no letter of them is a command', () => {
  const c = cut({ clips: [{ file: 'c1', from: 1, to: 6.5 }], captions: { from: 'speech' }, titles: [{ text: 'Sea {\\b1} & 50%\\N', at: 0, for: 2 }] });
  assert.ok(c.captions.length && c.captions.every((x) => x.to <= 5.5 && x.text.split('\n').length <= 2)); assert.ok(Math.abs(c.captions[0].from) < 0.1); assert.doesNotMatch(c.captions.map((x) => x.text).join(' '), /\bum\b/i);
  const text = ass(c, { burn: true }), title = text.split('\n').find((l) => /Sea/.test(l)); assert.ok(title); assert.doesNotMatch(title.slice(title.indexOf('Sea')), /\{\\b1\}|[^\\\u2060]\\N$/);
});

test('titles have five looks, stay inside the picture, and come in frame by frame', () => {
  const { STYLES } = require('../src/main/craft/film/titles'), long = 'Everything we wanted to see before the winter came back to the valley';
  const made = (o, more = {}) => ass(cut({ clips: [{ file: 'c1', from: 1, to: 6.5 }], titles: [{ text: 'Three days away', at: 0.5, for: 3, place: 'centre', ...o }], ...more }));
  const faces = new Set();
  for (const style of Object.keys(STYLES)) for (const shape of ['16:9', '9:16']) for (const place of ['centre', 'lower', 'top']) for (const text of ['Three days away', long]) {
    const t = made({ style, place, text, sub: 'Spring in the mountains' }, { shape }), [W, H] = [...t.matchAll(/PlayRes[XY]: (\d+)/g)].map((m) => Number(m[1])), rows = t.split(/\r\n/).filter((l) => /^Dialogue: 3/.test(l));
    assert.ok(rows.length > 8, `${style} ${place}: it moves`);
    for (const l of rows) { const [x, y] = /\\pos\((-?[\d.]+),(-?[\d.]+)\)/.exec(l).slice(1).map(Number); assert.ok(x > 0 && x < W && y > 0 && y < H * 1.02, `${style} ${shape} ${place}: ${x},${y}`); }
    assert.doesNotMatch(t, /NaN|undefined|null/);
    faces.add(/\\fn([^\\]+)/.exec(rows[0])[1]);
  }
  assert.ok(faces.size >= 4, [...faces].join());
  // Letters that Bob's faces lack come from the PC, a whole line in one face.
  assert.match(made({ text: 'Летние каникулы', style: 'editorial' }), /\\fn(?:Segoe UI|DejaVu Sans)/); assert.match(made({ text: 'Größe und Süße', style: 'editorial' }), /\\fnBob Serif/);
  // One look for the film, another for a single title, and a word that is none is said.
  const c = cut({ clips: [{ file: 'c1', from: 1, to: 6.5 }], style: 'bold', titles: [{ text: 'A', at: 0, for: 1 }, { text: 'B', at: 2, for: 1, style: 'cinema' }] }); assert.deepEqual(c.titles.map((t) => t.style), ['bold', 'cinema']);
});

test('the new transitions are what ffmpeg calls them, and other words for them are understood', () => {
  const kinds = ['slide', 'push', 'zoom', 'flash', 'fade to white', 'dip'].map((kind) => cut({ clips: [{ file: 'c1', from: 1, to: 3 }, { file: 'c2', from: 1, to: 3, cross: { kind, seconds: 0.4 } }] }).video[1].cross.kind);
  assert.deepEqual(kinds, ['slide', 'slide', 'zoom', 'flash', 'flash', 'dip']);
});

test('upright, the word that is being said is lit, and only one at a time', () => {
  const words = (o) => ass(cut({ clips: [{ file: 'c1', from: 1, to: 6.5 }], captions: { from: 'speech', ...o } , shape: '9:16' })).split('\r\n').filter((l) => /,Caption,/.test(l) && /^Dialogue/.test(l));
  const lit = words({}), at = new Map(); for (const l of lit) { const k = l.split(',')[1]; at.set(k, (at.get(k) || 0) + (l.match(/&H4AD8FF&/g) || []).length); }
  assert.ok(at.size > 4); assert.ok([...at.values()].every((n) => n === 1), JSON.stringify([...at]));
  assert.doesNotMatch(words({ lit: false }).join(), /&H4AD8FF&/);
});

test('the editor who judges it finds what a viewer would stumble over', () => {
  const finds = (o, request = '') => measure({ made: { cut: cut(o) }, request }).map((f) => f.what).join('\n');
  assert.equal(finds({ clips: [{ file: 'c1', from: 1, to: 6 }, { file: 'c2', to: 4 }] }), '');
  assert.match(finds({ clips: [{ file: 'c1', from: 1, to: 1.2 }, { file: 'c2', to: 4 }] }), /under a third of a second/); assert.match(finds({ clips: [{ file: 'c1', from: 1, to: 6 }, { file: 'c2', to: 4 }, { file: 'c1', from: 2, to: 6 }] }), /same moment is shown twice/);
  assert.match(finds({ clips: [{ file: 'c1', from: 1, to: 6 }], titles: [{ text: 'A long title that nobody can read so fast', at: 0, for: 0.7 }] }), /too short to read/);
  assert.match(finds({ clips: [{ file: 'c1', from: 1, to: 6 }] }, 'with subtitles please'), /no captions/);
  assert.match(finds({ clips: [{ file: 'c1', from: 1, to: 6 }] }, 'make a 20 second trailer'), /5 seconds long, and they asked for 20/); assert.equal(finds({ clips: [{ file: 'c1', from: 1, to: 6 }] }, 'cut the first 2 seconds off'), '');
  assert.deepEqual(['a one minute video', 'shorten it to 90 seconds', 'a 15-second vertical short', 'cut the first 10 seconds', 'music after 5 seconds', 'cut it to the beat'].map(asked), [60, 90, 15, 0, 0, 0]);
});

test('one long shot is cut as if there were two cameras, and nothing of it is lost', () => {
  const c = cut({ clips: [{ file: 'c1', from: 1, to: 19 }], angles: { every: 4 }, titles: [{ text: 'End', clip: 1, at: 1 }] }), v = c.video;
  assert.ok(v.length >= 4, String(v.length)); assert.equal(c.frames, 18 * 25);
  v.forEach((x, i) => { if (i) assert.ok(Math.abs(x.from - (v[i - 1].from + v[i - 1].frames / 25)) < 0.002, 'it goes on where it was'); if (i) assert.ok(Math.abs(x.zoom[0] - v[i - 1].zoom[1]) > 0.1, 'the change can be seen'); });
  assert.deepEqual(v[0].zoom, [1, 1.05]); assert.equal(v.at(-1).zoom[1], 1, 'the end goes back'); assert.ok(v.some((x) => Math.abs(x.from - 8) < 0.05), 'a cut is in the pause from 7 to 9');
  const two = cut({ clips: [{ file: 'c1', from: 0, to: 12 }, { file: 'c2', from: 0, to: 3 }], angles: { every: 4 }, titles: [{ text: 'B', clip: 2, at: 0 }] }); assert.equal(two.titles[0].at, two.video.find((x) => x.media === 'c2').at, 'clip 2 is still clip 2'); assert.deepEqual(two.video.at(-1).zoom, [1, 1]);
  const beat = cut({ clips: [{ file: 'c1', from: 0, to: 14 }], angles: { every: 4 }, music: [{ file: 'c4' }], beat: { every: 2 } }).video; beat.forEach((x, i) => { if (i) assert.ok(Math.abs(x.from - (beat[i - 1].from + beat[i - 1].frames / 25)) < 0.002, 'also on the beat'); });
  const made = (list, request) => measure({ made: { cut: cut(list) }, request }).map((f) => f.what).join(), one = { clips: [{ file: 'c1' }] };
  assert.match(made(one, 'make a cinematic film of it'), /one single shot/); assert.doesNotMatch(made({ ...one, angles: { every: 4 } }, 'make a cinematic film of it'), /single shot/); assert.doesNotMatch(made(one, 'remove the background noise from my film'), /single shot/);
});

test('the judge sees the cut on its tracks above the pictures', () => {
  const { strip } = require('../src/main/craft/film/strip'), c = cut({ clips: [{ file: 'c1', from: 2, to: 6 }, { file: 'c2', from: 0, to: 4 }], titles: [{ text: 'Bees', at: 0, for: 2 }], music: [{ file: 'c4' }] }), said = [], boxes = [];
  const sheet = { width: 1230, text(x, y, s) { said.push(s); return this; }, box(...b) { boxes.push(b); return this; } }, quiet = strip(c), loud = strip(c, [0, 1, 0.5]);
  quiet.draw(sheet, 6); assert.deepEqual(['TITLES', 'CLIPS', 'MUSIC', 'BEES', 'c1', 'c2'].filter((w) => !said.some((s) => s.toUpperCase() === w.toUpperCase())), []); assert.ok(!said.includes('OVER') && !said.includes('WORDS') && !said.includes('SOUND'), 'only tracks that are there');
  assert.ok(boxes.every(([x, y, w, h]) => x >= 0 && x + w <= 1230 && y + h <= 6 + quiet.high)); assert.ok(loud.high > quiet.high);
  const [a, b] = boxes.filter(([, y, , h]) => h === 24 && y === boxes.find((k) => k[3] === 24 && k[1] > 6)[1]).slice(1); assert.ok(Math.abs(a[2] - b[2]) < 3, 'both shots are equally long');
});

test('ffmpeg’s words about a file are understood', () => {
  const said = 'Duration: 00:01:02.50, start: 0\n  Stream #0:0[0x1](und): Video: h264 (High), yuv420p(tv, bt709), 1920x1080 [SAR 1:1 DAR 16:9], 29.97 fps, 29.97 tbr\n    displaymatrix: rotation of -90.00 degrees\n  Stream #0:1(und): Audio: aac (LC), 48000 Hz, stereo, fltp';
  const m = ff.understand(said, '/x/a b.mp4'); assert.deepEqual([m.seconds, m.width, m.height, m.rate, m.channels, m.hz], [62.5, 1080, 1920, [30000, 1001], 2, 48000]);
});

test('a film is made, gone on with, and only captions make no film', async (t) => {
  const program = await ff.find();
  if (!program) return t.skip('there is no ffmpeg here');
  const d = folder(t), a = path.join(d, 'red one.mp4'), b = path.join(d, 'blue two.mp4'), song = path.join(d, 'song.wav'), hz = 48000, x = new Float32Array(hz * 8);
  const film = (file, colour) => execFileSync(program, ['-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=320x180:r=25:d=4`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', file]);
  try { film(a, 'red'); film(b, 'blue'); } catch { return t.skip('this ffmpeg can’t make the clips for the test'); }
  for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.05) * 0.4 * Math.exp(-((i / hz) % 0.5) * 9);
  W.write(song, { hz, ch: [x] });
  const craft = new Craft({ tools: TOOLS }), asks = [], go = (request, replies, project) => make({ tool: TOOLS.get('film'), request, project, dir: fs.mkdtempSync(path.join(d, 'job')), critic, craft, ask: async (k) => { asks.push(k); return true; }, hear: async () => ({ words: words.map((w) => ({ ...w, start: w.start / 3, end: w.end / 3 })) }), think: async () => replies.shift() });
  const list = '{"height": 720, "clips": [{"file": "c1", "from": 0, "to": 2}, {"file": "c2", "from": 0, "to": 2}], "titles": [{"text": "Two", "at": 0.2, "for": 1.6, "place": "centre"}], "music": [{"file": "c3", "gain": 0}]}';
  const made = await go(`make a film from "${a}" "${b}" with the music "${song}"`, [`title: Two colours\n\`\`\`json\n${list}\n\`\`\``, 'score: 9\nwrong: nothing\ndone There.']);
  const out = made.files[0].path, m = await ff.probe(program, out, (f, args, how) => craft.run(f, args, how)); assert.deepEqual([path.basename(out), m.width, m.height, m.channels], ['Two colours.mp4', 1280, 720, 2]); assert.ok(Math.abs(m.seconds - 4) < 0.1, String(m.seconds));
  const at = (s) => [...execFileSync(program, ['-v', 'error', '-ss', String(s), '-i', out, '-frames:v', '1', '-vf', 'crop=200:200:0:0,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])];
  const [r, , bl] = at(1.9), [r2, , b2] = at(2.1); assert.ok(r > 150 && bl < 80 && r2 < 80 && b2 > 150, 'the cut is at two seconds'); assert.ok(Math.abs(made.film.heard.lufs + 14) < 1.1, String(made.film.heard.lufs));
  const again = await go('make it with a timeline for Resolve too', ['```change\n<<<<\n"to": 2}]\n====\n"to": 3}], "for": ["film", "resolve"]\n>>>>\n```', 'done Longer.'], { ...made }); assert.deepEqual(again.files.map((f) => path.extname(f.path)), ['.mp4', '.fcpxml']); assert.equal(again.cut.frames, 125);
  const only = await go(`subtitles for "${a}"`, ['```json\n{"clips": [{"file": "c1"}], "captions": {"from": "list", "list": [{"from": 0.5, "to": 2, "text": "Hello there"}], "burn": false}, "for": ["captions"]}\n```', 'done Ok.']); assert.deepEqual(only.files.map((f) => path.extname(f.path)).sort(), ['.srt', '.vtt']);
});

test('DaVinci Resolve gets a script only where it still runs them, and only after a yes', async (t) => {
  const R = require('../src/main/craft/film/resolve'), had = { ...R }, d = folder(t), file = path.join(d, 'Sea.fcpxml'), c = cut({ clips: [{ file: 'c1', from: 1, to: 4 }] }), asks = [];
  t.after(() => Object.assign(R, had));
  let says = false;
  const go = (files = [{ path: file }]) => TOOLS.get('film').placed({ files, folder: d, title: 'Sea' }, { cut: c }, { ask: async (_question, { key }) => { asks.push(key); return says; } });
  let put = null;
  Object.assign(R, { where: async () => '', version: async () => ({ version: '20.2.1', studio: null }), install: (body, title) => { put = body; return { name: `${title}.lua` }; } });
  assert.equal(await go([{ path: 'x.mp4' }]), ''); assert.match(await go(), /File, Import, Timeline/); assert.deepEqual(asks, [], 'nobody is asked about a program that is not there');
  R.where = async () => 'C:\\Resolve.exe'; assert.match(await go(), /^Bring it/); assert.deepEqual(asks, ['resolve-script']); assert.equal(put, null);
  says = true; assert.match(await go(), /Workspace, Scripts, as “Sea”/); assert.ok(put.startsWith(R.MARK) && put.includes('Sea.fcpxml'));
});
