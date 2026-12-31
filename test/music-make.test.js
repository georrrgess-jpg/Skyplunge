'use strict';
// Beats from a score: what is written badly is said in words that help, what is written well becomes sound, notes and projects.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compile } = require('../src/main/craft/music/score');
const { keyOf, chordOf, voice, inKey } = require('../src/main/craft/music/theory');
const { SOUNDS, soundOf, drumOf } = require('../src/main/craft/music/sounds');
const { GENRES, genreOf } = require('../src/main/craft/music/genres');
const { VOICES } = require('../src/main/craft/music/voices');
const { hit, KITS } = require('../src/main/craft/music/drums');
const { random } = require('../src/main/craft/music/theory');
const midi = require('../src/main/craft/music/midi');
const wav = require('../src/main/craft/music/wav');
const tool = require('../src/main/craft/tools/music');
const { fileIn } = require('../src/main/craft/music/study');
const { bob, until } = require('./crew-rig');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-music-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const SCORES = path.join(__dirname, 'music-scores');
const small = (more = {}) => ({ genre: 'trap', tempo: 150, key: 'F minor', chords: { main: 'Fm9 | Db' }, tracks: { drums: { kit: 'trap', patterns: { a: { kick: 'x.....x...x.....', clap: '........X.......', hat: 'x.x.x.x.x.x.x3x.' } } }, 808: { sound: '808', patterns: { a: '1:6 .:2 1:4 8:4~' } }, bell: { patterns: { a: 'c5:3 ab4:3 f4:2 g4:8' } } }, sections: [{ name: 'Loop', bars: 2 }], ...more });

test('chords and keys are read as musicians write them', () => {
  assert.deepEqual(['Am', 'F# minor', 'Bb', 'D dorian', 'nonsense'].map((k) => keyOf(k)?.name), ['A minor', 'F# minor', 'Bb major', 'D dorian', undefined]);
  const key = keyOf('C minor'), of = (s) => chordOf(s, key).pitches.join();
  assert.deepEqual(['Cm9', 'Dbmaj7', 'F#m7b5', 'G7b9', 'Esus4', 'C5', 'Bb6/9', 'Am(maj7)', 'Cadd9'].map(of), ['0,3,7,10,14', '0,4,7,11', '0,3,6,10', '0,4,7,10,13', '0,5,7', '0,7', '0,4,7,9,14', '0,3,7,11', '0,4,7,14']);
  assert.deepEqual(['i', 'bVI', 'iv7', 'V7'].map((s) => chordOf(s, key).symbol), ['Cm', 'Ab', 'Fm7', 'G7']);
  assert.throws(() => chordOf('Hm', key), /no chord symbol/);
  let was = null, moved = 0; // the voices go a step or two, not up and down with the root
  for (const s of ['Cm9', 'Ab', 'Fm9', 'G7', 'Cm9']) { const v = voice(chordOf(s, key), was); if (was) moved = Math.max(moved, Math.abs(v.reduce((a, b) => a + b) / v.length - was.reduce((a, b) => a + b) / was.length)); was = v; }
  assert.ok(moved < 4, `${moved}`);
});

test('a score that is wrong says where, all of it at once', () => {
  const { piece, wrong } = compile(small({ key: 'H minor', tracks: { drums: { kit: 'trap', patterns: { a: { kick: 'x...x..', spoon: 'x...............' } } }, keys: { sound: 'piano', patterns: { a: 'c4:8 e4:4 | c4:16' } }, what: { sound: 'glorp' } }, sections: [{ name: 'A', bars: 2, play: { bass: 'a' } }] }));
  assert.equal(piece, null);
  for (const re of [/no key/, /kick, bar 1 has 7 steps/, /no drum “spoon”/, /track “keys”, pattern “a”, bar 1 has 12 sixteenths instead of 16/, /no sound “glorp”; there are .*piano/, /no such track; there are drums, keys/]) assert.ok(wrong.some((w) => re.test(w)), `${re} in ${wrong.join('\n')}`);
  assert.match(compile('{ "tempo": 90, "tracks": { ').wrong[0], /not valid JSON/);
  assert.match(compile(small({ sections: [{ name: 'A', bars: 400 }, { name: 'A', bars: 400 }, { bars: 64 }, { bars: 64 }, { bars: 64 }, { bars: 64 }, { bars: 64 }] })).wrong[0], /minutes long/);
  // Comments and a comma too many are how models write.
  assert.deepEqual(compile('{ "genre": "house", // four on the floor\n "tracks": { "drums": { "kit": "909", }, }, "sections": [ { "bars": 2, } ] }').wrong, []);
  // Whatever stands in there, it never takes the engine down.
  for (const odd of ['[]', 'null', '{}', '{"tracks":[]}', '{"tracks":{"a":null}}', '{"tracks":{"a":{"patterns":{"a":5}}}}', '{"tracks":{"drums":{"patterns":{"a":{"kick":7}}}},"sections":[null,3]}', '{"tracks":{"a":{"sound":"piano"}},"sections":[{"bars":-3,"play":7}]}']) assert.doesNotThrow(() => compile(odd), odd);
});

test('what is played is what was written', () => {
  const { piece } = compile(small());
  const t = (id) => piece.tracks.find((x) => x.id === id);
  assert.deepEqual([piece.bars, t('kick').notes.length, t('hat').notes.length], [2, 6, 22]);
  assert.deepEqual(t('808').notes.map((x) => [x.at, x.pitch % 12, !!x.slide]), [[0, 5, false], [2, 5, false], [3, 5, true], [4, 1, false], [6, 1, false], [7, 1, true]], 'the bass follows the chords');
  assert.deepEqual(t('bell').notes.slice(0, 4).map((x) => x.pitch), [72, 68, 65, 67]);
  const swung = compile({ genre: 'lofi', key: 'C major', swing: 1, loose: 0, tracks: { drums: { patterns: { a: { hat: 'xxxxxxxxxxxxxxxx' } } } }, sections: [{ bars: 1 }] }).piece.tracks[0].notes;
  assert.ok(Math.abs((swung[1].beat - swung[0].beat) - 1 / 3) < 0.01, 'full swing is a triplet');
  // Sections: again, without, a lift, a fill, a stop
  const s = compile(small({ sections: [{ name: 'A', bars: 2, fill: true }, { again: 'A', name: 'B', transpose: 2, play: { drums: 'a -hat', 808: 'a' } }, { again: 'A', name: 'C', fx: 'stop' }] }));
  assert.deepEqual(s.wrong, []);
  const hats = s.piece.tracks.find((x) => x.id === 'hat').notes.map((x) => x.at), low = s.piece.tracks.find((x) => x.id === '808').notes;
  assert.ok(!hats.some((x) => x >= 8 && x < 16) && !hats.some((x) => x >= 23), `${hats}`);
  assert.equal(low.find((x) => x.at === 8).pitch - low[0].pitch, 2);
  assert.equal(s.piece.chords.find((c) => c.beat === 8).symbol, 'Gm9');
  assert.equal(compile(small({ transpose: 4 })).piece.key.name, 'A minor');
  assert.deepEqual(compile(small()).piece, compile(small()).piece, 'the same score is always the same song');
});

test('lines that write themselves stay in the key and follow the chords', () => {
  for (const g of Object.values(GENRES)) {
    const { piece, wrong } = compile({ genre: g.key, tracks: { drums: { patterns: { a: 'auto' } }, bass: { sound: 'synth bass' }, chords: { sound: 'piano' }, tune: { sound: 'flute', patterns: { a: 'auto melody' } }, arp: { sound: 'pluck', patterns: { a: 'auto arp' } } }, sections: [{ bars: 8, fill: true, fx: 'riser' }, { bars: 4, fx: 'crash impact' }] });
    if (g.key !== 'ambient' && g.key !== 'orchestral') assert.deepEqual(wrong, [], g.key);
    if (!piece) continue;
    const tune = piece.tracks.find((t) => t.id === 'tune').notes, chordAt = (b) => piece.chords.filter((c) => c.beat <= b + 0.01).pop();
    const fit = tune.filter((x) => inKey(piece.key, x.pitch) || chordAt(x.at).pitches.some((p) => (p + chordAt(x.at).root - x.pitch) % 12 === 0)).length / tune.length;
    assert.ok(fit > 0.95, `${g.key} ${fit}`);
    assert.ok(tune.every((x) => x.pitch > 55 && x.pitch < 90), g.key);
    assert.ok(piece.tracks.find((t) => t.id === 'bass').notes.every((x) => x.pitch < 52));
  }
});

test('every instrument and drum sounds, in tune and without a bang', () => {
  for (const [name, s] of Object.entries(SOUNDS)) for (const [pitch, vel, gate] of [[s.centre, 0.8, 0.5], [s.centre + 17, 0.3, 0.05], [s.centre - 12, 1, 1]]) {
    const [l, r] = VOICES[s.voice[0]](s.voice[1], { freq: 440 * 2 ** ((pitch - 69) / 12), vel, gate, rate: 44100, rnd: random(name), bend: null });
    let top = 0, dc = 0; for (const x of [l, r]) for (const v of x) { if (!Number.isFinite(v)) assert.fail(`${name} at ${pitch}`); top = Math.max(top, Math.abs(v)); dc += v / l.length / 2; }
    assert.ok(top > 0.001 && top < 3 && Math.abs(dc) < 0.09, `${name} at ${pitch}: ${top} ${dc}`);
    assert.ok(Math.abs(l[l.length - 1]) < 0.01, `${name} ends with a click`);
  }
  for (const kit of Object.keys(KITS)) for (const v of Object.keys(KITS[kit])) { const [l] = hit(kit, v, { vel: 0.9, rate: 44100, rnd: random(v) }); let top = 0; for (const x of l) top = Math.max(top, Math.abs(x)); assert.ok(top > 0.1 && top < 2.5, `${kit} ${v} ${top}`); }
  for (const [said, is] of [['808', '808 bass'], ['Rhodes', 'electric piano'], ['lo-fi piano', 'felt piano'], ['guitar', 'nylon guitar'], ['heavy distorted guitar', 'distorted guitar'], ['trumpet', 'brass'], ['glorp', undefined]]) assert.equal(soundOf(said)?.name, is, said);
  assert.deepEqual(['Hi-Hat', 'open_hat', 'perc 2', 'snares', 'spoon'].map(drumOf), ['hat', 'openhat', 'perc', 'snare', '']);
  assert.equal(genreOf('dark lo-fi hip hop').key, 'lofi');
});

test('the scores of many genres are read without a word', () => {
  const files = fs.readdirSync(SCORES);
  assert.ok(files.length >= 12);
  for (const f of files) { const { wrong, piece } = compile(fs.readFileSync(path.join(SCORES, f), 'utf8')); assert.deepEqual(wrong, [], f); assert.ok(piece.seconds > 20 && piece.tracks.length > 3, f); }
});

test('a score becomes a mix, stems, MIDI and projects, all of the same length and loud enough', async (t) => {
  const dir = folder(t), made = await tool.make({ source: JSON.stringify(small()), title: 'Night: Drive?', dir });
  const names = made.files.map((f) => path.relative(dir, f.path).split(path.sep).join('/'));
  assert.equal(names[0], 'Night Drive.wav');
  for (const n of ['Night Drive.mid', 'Night Drive.rpp', 'Night Drive.flac', 'Stems/Kick.flac', 'Stems/808.flac', 'MIDI/Bell.mid']) assert.ok(names.includes(n), `${n} in ${names}`);
  for (const f of made.files) assert.ok(fs.statSync(f.path).size > 60 && (f.folder || '.') === path.dirname(path.relative(dir, f.path)), f.path);
  const as = await tool.make({ source: JSON.stringify(small()), title: 'x', dir: folder(t), options: { give: 'stems', stems: 'wav' } });
  const mix = wav.read(made.files[0].path), kick = wav.read(as.files.find((f) => /Kick\.wav$/.test(f.path)).path);
  assert.match(fs.readFileSync(path.join(dir, 'Night Drive.rpp'), 'utf8'), /<SOURCE FLAC\s+FILE "?Stems\\Kick\.flac/);
  assert.deepEqual([mix.rate, mix.bits, mix.channels.length, kick.channels[0].length], [44100, 24, 2, mix.channels[0].length]);
  assert.ok(Math.abs(made.heard.lufs - -8.5) < 1.6 && made.heard.truePeak <= -0.9 && made.heard.clipped === 0, JSON.stringify(made.heard.lufs));
  assert.deepEqual(midi.read(fs.readFileSync(path.join(dir, 'MIDI', 'Bell.mid'))).tracks.flatMap((x) => x.notes).slice(0, 3).map((x) => x.pitch), [72, 68, 65]);
  assert.ok(made.pictures.length === 1);
  await assert.rejects(tool.make({ source: '{"tracks":{}}', title: 'x', dir }), (e) => e.mend);
  const stop = new AbortController(); setTimeout(() => stop.abort(), 30);
  await assert.rejects(tool.make({ source: JSON.stringify(small()), title: 'x', dir, signal: stop.signal }), /stopped/);
  const only = await tool.make({ source: JSON.stringify(small()), title: 'x', dir: folder(t), options: { give: 'stems' } });
  assert.ok(only.files.every((f) => f.folder === 'Stems') && only.files.length === 5, only.files.map((f) => f.path).join());
});

test('“make a trap beat”, then “without the bells”, then “put it into FL Studio”', async (t) => {
  const b = await bob(t), { settings } = b.ctx, more = {}, { get } = settings;
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.shell = { openPath: async () => '' };
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  require('../src/main/parts/producer')(b.ctx);
  t.after(() => (require('../src/main/crew/plan').maker = null));
  const lines = JSON.stringify(small(), null, 1);
  b.answers.push({ re: /expert for Bob’s studio/, replies: [`title: Night Drive\n\`\`\`json\n${lines}\n\`\`\``, 'score: 9\nwrong: nothing\ndone Your beat is dark and slow.'] });
  await b.talk.submit('make me a dark trap beat');
  await until(() => b.ctx.parts.craft.list().length, 20000);
  const [one] = b.ctx.parts.craft.list();
  assert.ok(one.files.some((f) => /Stems.Bell\.flac$/.test(f.path)), one.files.map((f) => f.path).join());
  b.answers.push({ re: /Go on with/, replies: [`\`\`\`json\n${JSON.stringify({ ...small(), tracks: { drums: small().tracks.drums, 808: small().tracks[808] } })}\n\`\`\``, 'done Without the bells now.'] });
  await b.talk.submit('without the bells');
  await until(() => b.ctx.parts.craft.list()[0].version === 2, 20000);
  const two = b.ctx.parts.craft.list()[0];
  assert.ok(!two.files.some((f) => /Bell/.test(f.path)) && two.files.some((f) => /Stems v2.Kick\.flac$/.test(f.path)) && fs.existsSync(path.join(two.folder, 'Stems', 'Bell.flac')));
  const old = fs.readdirSync(path.join(two.folder, 'Earlier versions'));
  assert.ok(one.files.filter((f) => f.stay).every((f) => fs.existsSync(f.path)) && old.some((n) => n.endsWith('.mid')), `sound and project of version 1 stay in their places: ${old}`);
  assert.match(fs.readFileSync(two.files.find((f) => f.path.endsWith('.rpp')).path, 'utf8'), /Stems v2\\Kick\.flac/);
  await b.talk.submit('put it into BandLab');
  const plain = path.join(two.folder, 'Stems for BandLab v2');
  assert.ok(fs.readdirSync(plain).includes('Kick.wav') && wav.read(path.join(plain, 'Kick.wav')).bits === 16, 'BandLab gets WAV');
  await b.talk.submit('open it in Bitwig');
  assert.ok(fs.readdirSync(two.folder).some((n) => n.endsWith('.dawproject')), 'made when it is asked for');
  const { craft } = b.ctx.parts;
  assert.ok(craft.get(two.id).used, 'what was put into a program counts as used');
  for (const f of one.files.filter((x) => x.again)) fs.rmSync(f.path); // as if they had gone long ago
  craft.bring(two.id, 1);
  await until(() => craft.get(two.id).version === 3, 20000);
  const three = craft.get(two.id);
  assert.ok(!three.used && ['Bell.flac', 'Kick.flac'].every((n) => three.files.some((f) => f.path.endsWith(path.join('Stems v3', n)) && fs.existsSync(f.path))), three.files.map((f) => f.path).join());
  await b.ctx.shell.openPath(three.folder);
  assert.ok(craft.get(two.id).used, 'however it is opened');
  assert.match(String((await b.talk.submit('clean up the old versions of my beat')) || b.captions.at(-1)), /./);
  assert.ok(!b.agent.approval && two.files.every((f) => !f.again || fs.existsSync(f.path)), 'what was opened is not even asked about');
  const data = path.join(b.dir, 'Image-Line', 'FL Studio');
  fs.mkdirSync(data, { recursive: true });
  const said = b.talk.submit('put it into FL Studio');
  await until(() => b.agent.approval).catch(() => assert.fail(JSON.stringify([b.captions, b.requests.length])));
  assert.ok(!fs.existsSync(path.join(data, 'Settings')), 'nothing goes into FL Studio before a yes');
  b.agent.answer(true);
  await said;
  await until(() => fs.existsSync(path.join(data, 'Settings', 'Piano roll scripts', 'Night Drive.pyscript')));
});

test('a recording that a beat should fit is listened to first', async (t) => {
  assert.deepEqual(['make a beat that fits vocals.wav', 'turn my humming in hum 2.wav into a beat', 'explain C:\\Music\\my song.mid please', 'make a beat'].map(fileIn), ['vocals.wav', 'hum 2.wav', 'C:\\Music\\my song.mid', '']);
  const dir = folder(t), file = path.join(dir, 'hum.wav'), rate = 22050, x = new Float32Array(rate * 8), { find } = tool.own;
  [57, 60, 64, 62, 60, 59, 57, 57, 57, 60, 64, 62, 60, 59, 57, 57].forEach((p, i) => { for (let k = 0; k < rate * 0.42; k++) x[Math.round(i * rate / 2) + k] = 0.4 * Math.sin(2 * Math.PI * 440 * 2 ** ((p - 69) / 12) * k / rate) * Math.min(1, k / 400, (rate * 0.42 - k) / 900); });
  wav.write(file, [x], { rate });
  tool.own.find = async (n) => (n === 'hum.wav' ? file : '');
  t.after(() => (tool.own.find = find));
  const { given: text } = await tool.prepare({ request: 'turn hum.wav into a beat' });
  assert.match(text, /120/);
  assert.match(text, /A minor|C major/);
  assert.match(text, /A3@/);
  assert.match((await tool.prepare({ request: 'make a beat' })).given, /^Drawn by lot, .*the key is on [A-G][#b]?, the genre \w+\.$/, 'nothing to listen to: only what they left open');
  assert.deepEqual(await tool.prepare({ request: 'make a beat', project: {} }), {}, 'a change keeps its key');
  await assert.rejects(tool.prepare({ request: 'make a beat for nowhere.wav' }), /can’t find/);
});

test('a voice of theirs plays along from the bar where it belongs, and is in the project too', async (t) => {
  const dir = folder(t), file = path.join(dir, 'voice.wav'), rate = 22050, x = new Float32Array(rate * 5), { find } = tool.own;
  for (let k = 0; k < rate; k++) x[Math.round(rate * 0.25) + k] = 0.3 * Math.sin(2 * Math.PI * 440 * k / rate) * Math.min(1, k / 50, (rate - k) / 900); // its first beat is at a quarter of a second
  wav.write(file, [x], { rate });
  tool.own.find = async (n) => (n === 'voice.wav' ? file : '');
  t.after(() => (tool.own.find = find));
  const score = { genre: 'house', tempo: 120, key: 'A minor', own: { file: 'voice.wav', bar: 2, from: 0.25, reverb: 0 }, tracks: { drums: { kit: '909', patterns: { a: 'auto' } } }, sections: [{ name: 'A', bars: 4 }] };
  const made = await tool.make({ source: JSON.stringify(score), title: 'Voice', dir, options: { stems: 'wav' } }), stem = made.stems.find((s) => s.sound === 'their recording');
  assert.ok(stem, 'it has a stem of its own');
  const heard = wav.read(stem.path), first = heard.channels[0].findIndex((v) => Math.abs(v) > 0.02) / heard.rate;
  assert.ok(Math.abs(first - 2) < 0.02, `bar 2 at 120 is second 2, and it began at ${first}`);
  assert.match(fs.readFileSync(made.files.find((f) => f.path.endsWith('.rpp')).path, 'utf8'), /voice\.wav/);
  await assert.rejects(tool.make({ source: JSON.stringify({ ...score, own: { file: 'gone.wav' } }), title: 'Gone', dir, options: { stems: 'wav' } }), /can’t find “gone\.wav”/);
  assert.match(tool.check(JSON.stringify({ ...score, own: { file: 'x.txt' } }))[0], /only a recording/);
});

test('small slips are put right instead of asked for again', () => {
  const song = (tracks, more = {}) => compile(JSON.stringify({ genre: 'rock', chords: 'E5 | G5 | D5 | A5', tracks, sections: [{ bars: 4 }], ...more }));
  // Power chords have two notes; the melody that writes itself once looked for a third and never came back.
  assert.ok(song({ solo: { sound: 'lead guitar', patterns: { a: 'auto melody' } } }).piece.tracks[0].notes.length > 8);
  const short = song({ solo: { sound: 'lead guitar', patterns: { a: 'e4:4 g4:4 a4:6 | b4:4 a4:4 g4:4 e4:6' } } }).piece.tracks[0].notes;
  assert.deepEqual(short.slice(0, 7).map((x) => x.at), [0, 1, 2, 4, 5, 6, 7], 'a bar that is short or long does not shift the next one');
  assert.match(song({ solo: { sound: 'lead guitar', patterns: { a: 'e4:4 g4:4' } } }).wrong[0], /8 sixteenths instead of 16/);
  assert.ok(song({ drums: { kit: 'rock', patterns: {} } }).piece.tracks.length > 1);
});

test('a recording of a phone is made a WAV for as long as it is needed', async (t) => {
  const listening = require('../src/main/craft/music/study'), dir = folder(t), file = path.join(dir, 'idea.m4a'), rate = 22050, made = [], { decode } = listening, { find } = tool.own;
  fs.writeFileSync(file, 'not read here');
  // The decoder itself needs Electron; test/electron-sound.js has it.
  await assert.rejects(listening.study(file), /can’t listen to “idea\.m4a”/);
  listening.decode = async () => { const into = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-sound-')), as = path.join(into, 'idea.wav'); made.push(as); return wav.write(as, [Float32Array.from({ length: rate * 4 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 440 * i / rate) * (i % 11025 < 9000 ? 1 : 0))], { rate }); };
  tool.own.find = async () => file;
  t.after(() => { listening.decode = decode; tool.own.find = find; });
  assert.match((await tool.prepare({ request: 'make a beat that fits idea.m4a' })).given, /“idea\.m4a”[^]*"own": \{"file": "idea\.m4a"/);
  const song = await tool.make({ source: JSON.stringify(small({ own: { file: 'idea.m4a' } })), title: 'Idea', dir });
  assert.equal(path.basename(song.stems.at(-1).path), 'idea.flac');
  assert.ok(made.length === 2 && made.every((f) => !fs.existsSync(f)), 'and gone afterwards');
});
