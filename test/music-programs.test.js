'use strict';
// MIDI files and the projects for other programs: what is written can be read again, points at files that are there, and stays whole
// with names that were meant to break it. FL's script runs in Python with a stand-in for the piano roll; LMMS plays its project, both
// where they are installed.
require('./own-home');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const zlib = require('node:zlib');
const midi = require('../src/main/craft/music/midi');
const ableton = require('../src/main/craft/music/programs/ableton');
const { xml: dawproject } = require('../src/main/craft/music/programs/dawproject');
const fl = require('../src/main/craft/music/programs/flstudio');
const { exportAll } = require('../src/main/craft/music/programs');
const { mmp } = require('../src/main/craft/music/programs/lmms');
const { rpp } = require('../src/main/craft/music/programs/reaper');
const { html, progression } = require('../src/main/craft/music/programs/sheet');
const { fileName, parts, plain } = require('../src/main/craft/music/programs/words');
const { samplePiece, tone } = require('./music-piece');

const EVIL = '"\'`<script>&amp;]]>\\ \n>\r\n{0} \u0000é😀\ud800, \'); import os #';
const evil = () => {
  const p = samplePiece({ title: EVIL });
  p.tracks.forEach((t) => { t.name = `${EVIL}${t.id}`; t.sound = EVIL; });
  p.sections.forEach((s) => { s.name = EVIL; });
  p.chords.forEach((c) => { c.symbol = '<b>F</b>'; });
  return p;
};
const has = (program) => !spawnSync(program, ['--version'], { stdio: 'ignore' }).error;
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-music-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const stemsIn = (dir, piece, seconds = 0.5) => piece.tracks.map((t, i) => {
  const file = path.join(dir, 'Stems', `${fileName(t.name)} ${i}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, tone({ seconds }));
  return { id: t.id, name: t.name, path: file, seconds, channels: 2, rate: 44100, bits: 16 };
});
/** Is it XML whose elements close in the right order, with quoted attributes? */
function wellFormed(xml) {
  const open = [], rest = xml.replace(/<\?.*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<(\/?)([\w.-]+)((?:\s+[\w:.-]+="[^"<&]*(?:&(?:#\d+|amp|lt|gt|quot);[^"<&]*)*")*)\s*(\/?)>/g, (_, close, name, _a, short) => {
    if (close) assert.strictEqual(open.pop(), name);
    else if (!short) open.push(name);
    return '';
  });
  assert.deepStrictEqual(open, []);
  assert.doesNotMatch(rest.replace(/&(#\d+|amp|lt|gt|quot);/g, ''), /[<&]/);
}
const smf = (type, division, ...tracks) => Buffer.concat([Buffer.from('MThd'), Buffer.from([0, 0, 0, 6, 0, type, 0, tracks.length, division >> 8, division & 255]),
  ...tracks.flatMap((t) => [Buffer.from('MTrk'), Buffer.from([0, 0, 0, t.length]), Buffer.from(t)])]);

test('a MIDI file says all that the piece says, and is read again as it was', () => {
  const piece = samplePiece(), read = midi.read(midi.write(piece));
  assert.strictEqual(read.ppq, 960);
  assert.strictEqual(Math.round(read.tempo * 10) / 10, 142);
  assert.deepStrictEqual([read.meter, read.key.name, read.key.root], [[4, 4], 'F minor', 5]);
  assert.deepStrictEqual(read.markers.map((m) => [m.beat, m.name]), [[0, 'Intro'], [32, 'Verse'], [64, 'Hook']]);
  assert.deepStrictEqual(read.tracks.map((t) => [t.name, t.channel, t.program]), piece.tracks.map((t) => [t.name, t.drum ? 9 : t.channel, t.program]));
  for (const t of piece.tracks) {
    const back = read.tracks.find((x) => x.name === t.name);
    for (const n of t.notes) assert.ok(back.notes.some((m) => m.pitch === n.pitch && Math.abs(m.beat - n.beat) < 0.002), `${t.name} at ${n.beat}`);
  }
  assert.deepStrictEqual(midi.read(midi.write(piece, { only: 'bass' })).tracks.map((t) => t.name), ['808']);
});

test('no key is pressed twice, and what ends comes before what begins', () => {
  const notes = [{ beat: 0, length: 4, pitch: 36, vel: 0.5 }, { beat: 1, length: 1, pitch: 36, vel: 0.9 }, { beat: 1, length: 0.5, pitch: 36, vel: 1 }, { beat: -0.01, length: 0, pitch: 200, vel: 9 }, { beat: NaN, length: 1, pitch: 1 }];
  assert.deepStrictEqual(midi.ticks({ notes }, 960), [
    { at: 0, end: 960, pitch: 36, vel: 64, slide: false }, { at: 0, end: 1, pitch: 127, vel: 127, slide: false }, { at: 960, end: 1920, pitch: 36, vel: 127, slide: false }]);
  const [first] = midi.read(midi.write(samplePiece({ tracks: [{ ...samplePiece().tracks[0], notes: notes.slice(0, 3) }] }))).tracks;
  assert.deepStrictEqual(first.notes.map((n) => [n.beat, n.length]), [[0, 1], [1, 1]]);
  // a slide begins while the note before still sounds, so that a synth with glide glides
  const bass = midi.ticks(samplePiece().tracks.find((t) => t.id === 'bass'), 960, { legato: 60 }), i = bass.findIndex((n) => n.slide);
  assert.ok(bass[i - 1].end > bass[i].at && bass[i - 1].end <= bass[i].at + 60);
});

test('key signatures', () => {
  const sf = (root, scale, flats) => { const s = midi.signature({ root, scale, flats, mode: '' }); return [s.sf, s.minor]; };
  assert.deepStrictEqual(sf(0, [0, 2, 4, 5, 7, 9, 11]), [0, false]);
  assert.deepStrictEqual(sf(5, [0, 2, 3, 5, 7, 8, 10], true), [-4, true]);
  assert.deepStrictEqual(sf(9, [0, 2, 3, 5, 7, 8, 11]), [0, true]); // harmonic minor
  assert.deepStrictEqual(sf(2, [0, 2, 3, 5, 7, 9, 10]), [0, true]); // D dorian has no signs
  assert.deepStrictEqual(sf(6, [0, 2, 4, 5, 7, 9, 11], true), [-6, false]);
  assert.deepStrictEqual(sf(4, [0, 3, 5, 7, 10]), [1, true]); // pentatonic
  assert.strictEqual(midi.signature(null), null);
});

test('reads what other programs write: running status, sysex, one track for all channels, a wrapper', () => {
  const list = [0, 0xff, 3, 4, ...Buffer.from('Song'), 0, 0xf0, 3, 1, 2, 0xf7, 0, 0xff, 0x7f, 1, 9, 0, 0xc1, 33,
    0, 0x91, 40, 100, 0, 44, 90, 96, 40, 0, 0, 44, 0, // running status, and a note that ends by being struck with 0
    0, 0x99, 36, 127, 48, 0x89, 36, 0, 0, 0x91, 50, 64, 0, 0xff, 0x2f, 0]; // the last one is never let go
  const file = smf(0, 96, list), read = midi.read(file);
  assert.deepStrictEqual(read.tracks.map((t) => [t.name, t.channel, t.program, t.notes.length]), [['Finger Bass', 1, 33, 3], ['Drums', 9, 0, 1]]);
  assert.deepStrictEqual(read.tracks[0].notes[0], { beat: 0, length: 1, pitch: 40, vel: 0.787 });
  assert.deepStrictEqual([read.tempo, read.meter, read.key], [120, [4, 4], null]);
  assert.strictEqual(midi.read(Buffer.concat([Buffer.from('RIFF1234RMIDdata1234'), file])).tracks.length, 2);
  assert.strictEqual(midi.read(new Uint8Array(file)).tracks.length, 2);
  // counted in film frames: 25 a second with 40 parts each is 500 for a quarter at 120
  assert.strictEqual(midi.read(smf(1, 0xe728, [0, 0x90, 60, 64, 0x83, 0x74, 0x80, 60, 0, 0, 0xff, 0x2f, 0])).tracks[0].notes[0].length, 1);
});

test('a broken file is refused in plain words', () => {
  const good = midi.write(samplePiece());
  const says = (b, what) => assert.throws(() => midi.read(b), (e) => what.test(e.message) && !(e instanceof RangeError) && !(e instanceof TypeError));
  says(Buffer.alloc(0), /empty/);
  says(Buffer.from('hello, this is a text'), /isn’t a MIDI file/);
  says(good.subarray(0, 10), /cut off/);
  says(good.subarray(0, good.length - 40), /cut off/);
  says(smf(1, 96, [0, 0xff, 0x2f, 0]), /no notes/);
  says(smf(1, 0, [0, 0x90, 60, 64]), /damaged/);
  says(smf(1, 96, [0, 60, 64]), /damaged/);
  says(smf(1, 96, [0x80, 0x80, 0x80, 0x80, 0x80, 1]), /damaged/);
  let seed = 7; // and whatever else: it either reads or says so
  for (let i = 0; i < 300; i++) {
    const b = Buffer.from(good);
    for (let k = 0; k < 4; k++) b[(seed = (seed * 1103515245 + 12345) % 2147483648) % b.length] = seed & 255;
    try { midi.read(b); } catch (e) { assert.match(e.message, /MIDI file/); }
  }
});

test('explains a file in five to ten lines', () => {
  const lines = midi.explain(midi.read(midi.write(samplePiece())));
  assert.ok(lines.length >= 5 && lines.length <= 10, String(lines.length));
  assert.match(lines.join('\n'), /6 tracks.*24 bars[\s\S]*142 BPM[\s\S]*F minor[\s\S]*Drums: \d+ hits \(48 kick[\s\S]*mostly chords[\s\S]*Hook \(bar 17\)/);
  const small = midi.explain(midi.read(smf(1, 96, [0, 0x90, 60, 64, 96, 0x80, 60, 0, 0, 0xff, 0x2f, 0])));
  assert.ok(small.length >= 5, small.join('\n'));
  const noKey = midi.read(midi.write(samplePiece({ key: null })));
  assert.match(midi.explain(noKey).join('\n'), /by its notes it sounds like (F minor|Ab major)/);
});

test('names for files, and sections without gaps', () => {
  assert.strictEqual(fileName('../../a<b>:"c"?.'), 'a b c');
  assert.strictEqual(fileName('CON'), 'CON_');
  assert.strictEqual(fileName('...'), 'Song');
  assert.strictEqual(plain('a\ud800\u0000b'), 'a\ufffd b');
  assert.deepStrictEqual(parts({ beats: 16, sections: [{ name: 'B', beat: 8, beats: 4 }] }).map((s) => [s.name, s.beat, s.beats]), [['Start', 0, 8], ['B', 8, 4], ['Break', 12, 4]]);
});

/** A REAPER project as a tree, read as strictly as REAPER reads it: words in one of three kinds of quotes, blocks from < to >. */
function tree(text) {
  const root = { kids: [] }, open = [root];
  for (const raw of text.trim().split('\r\n')) {
    const line = raw.trim();
    if (line === '>') { open.pop(); continue; }
    const words = [...line.replace(/^</, '').matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]), node = { words, kids: [] };
    open.at(-1).kids.push(node);
    if (line.startsWith('<')) open.push(node);
  }
  assert.strictEqual(open.length, 1);
  return root.kids[0];
}
const kids = (node, name) => node.kids.filter((k) => k.words[0] === name);

test('REAPER: stems in their place, regions, and the notes in a folder below', (t) => {
  const dir = folder(t), piece = samplePiece(), stems = stemsIn(dir, piece), root = tree(rpp({ piece, stems, dir }));
  assert.deepStrictEqual(kids(root, 'TEMPO')[0].words.slice(1), ['142', '4', '4']);
  assert.deepStrictEqual(kids(root, 'MARKER').map((m) => m.words[3]).filter(Boolean), ['Intro', 'Verse', 'Hook']);
  const tracks = kids(root, 'TRACK');
  assert.strictEqual(tracks.length, 6 + 1 + 6);
  assert.strictEqual(tracks.reduce((s, x) => s + Number(kids(x, 'ISBUS')[0].words[2]), 0), 0); // the folder is closed again
  tracks.slice(0, 6).forEach((x, i) => {
    const source = kids(kids(x, 'ITEM')[0], 'SOURCE')[0], file = kids(source, 'FILE')[0].words[1];
    assert.ok(!path.isAbsolute(file) && fs.existsSync(path.join(dir, ...file.split('\\'))), file);
    assert.deepStrictEqual([kids(x, 'NAME')[0].words[1], kids(x, 'MUTESOLO')[0].words[1], kids(x, 'VOLPAN')[0].words[1]], [piece.tracks[i].name, '0', '1']);
  });
  tracks.slice(7).forEach((x, i) => {
    assert.strictEqual(kids(x, 'MUTESOLO')[0].words[1], '1');
    const source = kids(kids(x, 'ITEM')[0], 'SOURCE')[0], down = new Set();
    let now = 0, count = 0;
    for (const { words: [, delta, status, a] } of kids(source, 'E')) {
      now += Number(delta);
      if (status[0] === '9') { assert.ok(!down.has(a)); down.add(a); count++; } else if (status[0] === '8') assert.ok(down.delete(a));
    }
    assert.deepStrictEqual([down.size, count], [0, midi.ticks(piece.tracks[i]).length]);
    assert.ok(now >= 96 * 960);
  });
  const names = kids(tree(rpp({ piece: evil(), stems: stemsIn(dir, evil()), dir })), 'TRACK');
  assert.strictEqual(names.length, 13);
  assert.ok(names[0].kids[0].words.length === 2 && names[0].kids[0].words[1].includes('import os'));
});

test('DAWproject and LMMS: whole XML, whatever the names are, and everything that is pointed at is there', () => {
  for (const piece of [samplePiece(), evil()]) {
    const stems = piece.tracks.map((t) => ({ id: t.id, name: t.name, path: `/x/${t.id}.wav`, seconds: 42, channels: 2, rate: 48000, bits: 24 }));
    const { project, metadata, audio } = dawproject({ piece, stems }), ids = [...project.matchAll(/ id="(\w+)"/g)].map((m) => m[1]);
    [project, metadata, mmp({ piece })].forEach(wellFormed);
    assert.strictEqual(new Set(ids).size, ids.length);
    for (const [, to] of project.matchAll(/ (?:track|destination)="(\w+)"/g)) assert.ok(ids.includes(to));
    assert.deepStrictEqual([...project.matchAll(/<File path="([^"]*)"/g)].length, audio.length);
    assert.strictEqual(new Set(audio.map((a) => a.name.toLowerCase())).size, 6);
  }
  const project = mmp({ piece: samplePiece() });
  assert.match(project, /bpm="142"/);
  assert.deepStrictEqual([...project.matchAll(/<pattern type="1" name="808: (\w+)" pos="(\d+)" len="(\d+)"/g)].map((m) => m.slice(1)), [['Verse', '1536', '1536'], ['Hook', '3072', '1536']]);
  for (const [, value] of project.matchAll(/<note [^>]*vol="([^"]*)"/g)) assert.match(value, /^\d+$/); // LMMS reads 95.3 as 0, and is silent
});

test('Ableton: the set is sound inside, and a wrong one is noticed', (t) => {
  const dir = folder(t);
  for (const piece of [samplePiece(), evil()]) {
    const stems = stemsIn(dir, piece), info = Object.fromEntries(stems.map((s) => [s.id, { frames: 22050, rate: 44100, size: 88244, crc: 1, relative: `Stems/${path.basename(s.path)}` }]));
    const xml = ableton.build({ piece, stems, info, home: dir });
    wellFormed(xml);
    assert.deepStrictEqual(ableton.check(xml), []);
    assert.deepStrictEqual([xml.match(/<AudioClip /g).length, xml.match(/<MidiClip /g).length, xml.match(/<Locator /g).length], [6, 6, 3]);
    assert.strictEqual(xml.match(/<MidiNoteEvent /g).length, piece.tracks.reduce((s, x) => s + midi.ticks(x).length, 0));
    assert.match(ableton.check(xml.replace(/<NextPointeeId Value="\d+"/, '<NextPointeeId Value="5"'))[0], /NextPointeeId/);
    assert.match(ableton.check(xml.replace(/<Pointee Id="\d+"/, '<Pointee Id="1500"')).join(), /twice/);
    assert.match(ableton.check(xml.replace(/<PointeeId Value="\d+"/, '<PointeeId Value="7"')).join(), /nothing has the Id 7/);
    assert.match(ableton.check(xml.replace('</LiveSet>', '')).join(), /closed/);
  }
});

const STUB = `
import sys, json, types, re
class Note:
    def __init__(self): self.time = self.length = self.number = 0; self.velocity = 0.8; self.slide = False
class Score:
    PPQ = 96
    def __init__(self): self.notes = []
    def clearNotes(self, all=False): self.notes = []
    def addNote(self, n): assert isinstance(n.time, int) and isinstance(n.length, int); self.notes.append(n)
class Old:
    def __init__(self, title, text): self.title = title; self.values = {}; self.lists = {}
    def AddInputCombo(self, name, options, value, hint=''): self.values[name] = value; self.lists[name] = ','.join(options).split(',')
    def AddInputCheckbox(self, name, value, hint=''): self.values[name] = value
    def GetInputValue(self, name): return self.values[name]
class New:
    def __init__(self, title, text): self.title = title; self.values = {}; self.lists = {}
    addInputCombo = Old.AddInputCombo; addInputCheckbox = Old.AddInputCheckbox; getInputValue = Old.GetInputValue
m = types.ModuleType('flpianoroll'); m.Note = Note; m.score = Score(); m.ScriptDialog = Old if sys.argv[2] == 'old' else New
sys.modules['flpianoroll'] = m
g = {}
exec(compile(open(sys.argv[1], encoding='utf-8').read(), 'script', 'exec'), g)
out = []
for track, part, slides in json.loads(sys.argv[3]):
    form = g['createDialog'](); form.values.update({'Track': track, 'Part': part, 'Slide notes': slides}); g['apply'](form)
    out.append({'title': form.title, 'lists': form.lists, 'notes': [[n.time, n.length, n.number, round(n.velocity, 3), n.slide] for n in m.score.notes]})
print(json.dumps(out))
`;
const python = ['python3', 'python'].find(has);

test('FL Studio: the script writes the chosen track and part, and slides as FL knows them', { skip: !python && 'no Python here' }, (t) => {
  const dir = folder(t), run = (piece, kind, asks) => {
    fs.writeFileSync(path.join(dir, 'stub.py'), STUB);
    fs.writeFileSync(path.join(dir, 'song.pyscript'), fl.pyscript({ piece }));
    return JSON.parse(execFileSync(python, ['-I', path.join(dir, 'stub.py'), path.join(dir, 'song.pyscript'), kind, JSON.stringify(asks)], { encoding: 'utf8' }));
  };
  const piece = samplePiece();
  const [all, verse, plainly, chords] = run(piece, 'old', [[0, 0, true], [3, 2, true], [3, 2, false], [4, 3, true]]);
  assert.deepStrictEqual(all.lists, { Track: ['Kick', 'Snare', 'Hat', '808', 'Chords', 'Lead'], Part: ['Whole song', 'Intro (bar 1)', 'Verse (bar 9)', 'Hook (bar 17)'] });
  assert.strictEqual(all.notes.length, 48);
  assert.strictEqual(verse.notes.length, 24);
  assert.ok(verse.notes[0][0] === 0 && Math.abs(verse.notes[0][1] - 144) < 2 && verse.notes[0][2] === 29); // the part begins at bar 1
  // under each slide lies the note it moves, held until the slide is over
  const slide = verse.notes.findIndex((n) => n[4]), under = verse.notes[slide - 1];
  assert.deepStrictEqual([verse.notes[slide][2] - under[2], under[4]], [12, false]);
  assert.ok(under[0] + under[1] >= verse.notes[slide][0] + verse.notes[slide][1]);
  assert.ok(plainly.notes.every((n) => !n[4]));
  assert.strictEqual(chords.notes.length, 24);
  const [odd] = run(evil(), 'new', [[1, 1, true]]);
  assert.strictEqual(odd.title, plain(EVIL));
  assert.strictEqual(odd.lists.Track.length, 6); // a comma in a name does not make two of it
  assert.match(fl.pyscript({ piece: evil() }).replace(/\n/g, ''), /^[\x20-\x7e]*$/);
});

test('FL Studio: where its folders are', () => {
  assert.strictEqual(fl.foldersOf('C:\\Users\\Me\\Documents').scripts, 'C:\\Users\\Me\\Documents\\Image-Line\\FL Studio\\Settings\\Piano roll scripts');
});

test('the page for the producer: all that matters, nothing that runs', () => {
  const page = html({ piece: samplePiece(), files: { midi: 'Night Drive.mid', reaper: 'Night Drive.rpp' } });
  for (const what of ['142 BPM', 'F minor', '4/4', '24 bars', 'Db1 to Ab2', '-12 dB', '20% right', 'Night Drive.rpp']) assert.ok(page.includes(what), what);
  assert.deepStrictEqual(progression(samplePiece(), 0, 32), { bars: ['Fm', 'Db', 'Ab', 'Eb'], times: 2 });
  const bad = html({ piece: evil(), files: { midi: EVIL } });
  assert.doesNotMatch(bad, /<script|<b>F<\/b>|\son\w+=/);
  assert.doesNotMatch(html({ piece: samplePiece({ chords: [], tracks: [] }) }), /NaN|undefined|Infinity/);
});

test('everything together: files in their folders, and what they point at is there', async (t) => {
  const dir = folder(t), piece = samplePiece(), stems = stemsIn(dir, piece), mix = { path: path.join(dir, 'Night Drive.wav') };
  const made = await exportAll({ piece, stems, mix, dir }), names = made.map((f) => path.relative(dir, f.path).split(path.sep).join('/'));
  assert.deepStrictEqual(made.skipped, []);
  for (const n of ['Night Drive.mid', 'MIDI/Kick.mid', 'MIDI/808.mid', 'Night Drive.rpp', 'Night Drive.dawproject', 'Night Drive.mmp', 'FL Studio/Night Drive.pyscript', 'Night Drive - sheet.html']) assert.ok(names.includes(n), n);
  assert.ok(!names.some((n) => n.endsWith('.als')), 'a set that nobody has opened is not handed out by itself');
  for (const f of made) assert.ok(fs.statSync(f.path).size > 50 && f.what && path.dirname(path.relative(dir, f.path)) === (f.in || '.'));
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => /\.(project|metadata)$/.test(f)), []);
  const zip = fs.readFileSync(path.join(dir, 'Night Drive.dawproject')).toString('latin1');
  for (const n of ['project.xml', 'metadata.xml', 'audio/Kick.wav']) assert.ok(zip.includes(n), n);

  const set = (await exportAll({ piece, stems, mix, dir, home: path.join(dir, 'later'), experimental: true })).find((f) => f.path.endsWith('.als'));
  const xml = zlib.gunzipSync(fs.readFileSync(set.path)).toString();
  const files = [...xml.matchAll(/<RelativePath Value="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(files.length === 6 && files.every((f) => fs.existsSync(path.join(dir, f))));
  assert.match(xml, /<DefaultDuration Value="22050"/);

  const second = folder(t), odd = await exportAll({ piece: evil(), stems: stemsIn(second, evil()), dir: second, experimental: true });
  assert.deepStrictEqual(odd.skipped, []);
  assert.ok(odd.every((f) => !path.relative(second, f.path).startsWith('..') && !/[<>:"|?*]/.test(path.basename(f.path))));
});

test('LMMS opens the project and plays it at the right pitch', { skip: !has('lmms') && 'LMMS isn’t here', timeout: 60000 }, (t) => {
  const dir = folder(t), base = samplePiece(), lead = base.tracks.find((x) => x.id === 'lead');
  const piece = samplePiece({ tempo: 120, bars: 1, beats: 4, sections: [], tracks: [{ ...lead, vol: 0, notes: [{ beat: 0, length: 3, pitch: 69, vel: 0.9 }] }] });
  fs.writeFileSync(path.join(dir, 'a.mmp'), mmp({ piece }));
  spawnSync('lmms', [...(process.getuid?.() === 0 ? ['--allowroot'] : []), 'render', path.join(dir, 'a.mmp'), '-o', path.join(dir, 'a.wav'), '-f', 'wav'], { env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' }, stdio: 'ignore', timeout: 50000 });
  const b = fs.readFileSync(path.join(dir, 'a.wav')), rate = b.readUInt32LE(24), channels = b.readUInt16LE(22), from = b.indexOf('data') + 8, part = rate / 2;
  const at = (i) => b.readInt16LE(from + (Math.round(rate * 0.4) + i) * channels * 2), power = (hertz) => {
    let re = 0, im = 0;
    for (let i = 0; i < part; i++) { re += at(i) * Math.cos(2 * Math.PI * hertz * i / rate); im += at(i) * Math.sin(2 * Math.PI * hertz * i / rate); }
    return Math.hypot(re, im) / part;
  };
  assert.ok(power(440) > 200, `only ${power(440)}`);
  assert.ok(power(440) > 5 * Math.max(power(415.3), power(466.2), power(220)));
});
