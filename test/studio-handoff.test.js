'use strict';
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { active, directions } = require('../src/main/know/studio');
const { inView, checkProject } = require('../src/main/craft/music/programs/check');

function example() {
  const folder = fs.mkdtempSync(path.join(home, 'tracks-')), files = [], opened = [];
  const p = { tool: 'music', id: 'one', title: 'Piece One', files, folder, at: Date.now(), version: 2 };
  const add = (name, data = 'test') => {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    files.push({ path: file });
    return file;
  };
  const ctx = { talk: { use() {} }, files: { open: async f => { opened.push(f); return ''; } },
    parts: { craft: { list: () => [p] } }, agent: {}, app: { getPath: () => folder } };
  const producer = require('../src/main/parts/producer')(ctx);
  const bring = name => producer.bring(p, producer.INTO.find(x => x.name === name));
  return { p, ctx, add, opened, bring, producer };
}

test('the project name and the actual application must both match', () => {
  const win = { exe: 'reaper.exe', title: 'Piece One.rpp - REAPER v7' };
  assert.ok(inView(win, 'REAPER', 'Piece One.rpp'));
  assert.ok(!inView(win, 'REAPER', 'Piece.rpp'));
  assert.ok(!inView({ ...win, exe: 'notepad.exe' }, 'REAPER', 'Piece One.rpp'));
  assert.ok(!inView({ ...win, title: 'Piece One v2.rpp - REAPER' }, 'REAPER', 'Piece One.rpp'));
});

test('a changed application association cannot be reported as an open project', async () => {
  const { ctx, add, opened, bring } = example();
  const f = add('Piece One.rpp', '<REAPER_PROJECT 0.1\n  <TRACK\n   <SOURCE MIDI\n   >\n  >\n>\n');
  assert.match(await bring('REAPER'), /can’t confirm/);
  ctx.agent.input = { front: () => ({ exe: 'reaper', title: 'Piece One.rpp - REAPER' }) };
  assert.match(await bring('REAPER'), /already in view/);
  assert.deepEqual(opened, [f]);
});

test('missing or stale external media and partial packages are caught before launch', async () => {
  const { add, opened, bring, p } = example();
  const f = add('Piece One.rpp', '<REAPER_PROJECT 0.1\n  <TRACK\n   <SOURCE FLAC\n    FILE "Stems v2\\Drums.flac"\n   >\n  >\n>\n');
  assert.match(await bring('REAPER'), /missing/);
  add('Stems v2/Drums.flac');
  assert.equal(await checkProject(p,f), '');
  add('Stems v2/Lead.flac');
  assert.match(await bring('REAPER'), /all the stems/);
  add('Piece One.mmp','<lmms-project>');
  assert.match(await bring('LMMS'), /incomplete/);
  add('Piece One.dawproject', 'damaged');
  assert.match(await bring('Bitwig'), /couldn’t read|incomplete/);
  assert.deepEqual(opened, []);
});

test('Live gets the versioned stems, MIDI-only instructions stay accurate and folder errors are reported', async () => {
  const { add, ctx, opened, bring, p } = example();
  assert.match(await bring('Ableton Live'), /no usable/);
  add('Piece One.mid');
  assert.match(await bring('Ableton Live'), /as MIDI/);
  add('Stems v2/Kick.wav');
  add('Stems v2/Lead.wav');
  assert.match(await bring('Ableton Live'), /2 stems/);
  assert.equal(opened.at(-1), path.join(p.folder, 'Stems v2'));
  ctx.files.open = async () => 'access denied';
  assert.match(await bring('BandLab'), /couldn’t open.*access denied/);
  assert.match(await bring('FL Studio'), /couldn’t open.*access denied/);
});

test('recordings never fall back to another file with the same extension', async () => {
  const { ctx, producer } = example();
  ctx.files.find = async () => [{ file: 'other.wav' }];
  assert.match(await producer.tellOf('loop.wav'), /can’t find/);
  ctx.files.find = async () => [{ file: path.join('a','loop.wav') },{ file: path.join('b','loop.wav') }];
  assert.match(await producer.tellOf('loop.wav'), /more than one/);
});

test('offline menu answers use the correct editor and leave action requests alone', () => {
  const win = { exe: 'FL64.exe', title: 'Mix - FL Studio' };
  assert.equal(active(win), 'flstudio');
  assert.match(directions('Where is the mixer?', win), /F9/);
  assert.match(directions('Where is the mixer in LMMS?', win), /Ctrl\+5/);
  assert.match(directions('Where is the mixer in Cubase?', win), /F3/);
  assert.match(directions('How do I open the modifier stack in Blender?', win), /wrench/);
  assert.match(directions('Where is export in Ableton Live?', win), /Ctrl\+Shift\+R/);
  assert.match(directions('Where is the action list in REAPER?', win), /section/);
  assert.equal(directions('Open the mixer', win), '');
  assert.equal(directions('Where is the mixer?', { exe: 'winword', title: '' }), '');
  assert.equal(directions('Where is the mixer in my kitchen?', win), '');
});

test('an active workstation keeps implicit edits, an explicit music project stays addressable', async (t) => {
  const b = await require('./all-parts').everyone(t);
  const { craft } = b.ctx.parts, now = Date.now();
  const p = { id: 'song', title: 'Night Drive', request: 'make a beat', tool: 'music', at: now, files: [] };
  craft.shelf.list = () => [p];
  craft.shelf.get = () => p;
  b.input.front = () => ({ id: 77, exe: 'FL64', title: 'Mix - FL Studio' });
  assert.doesNotMatch((await b.route('make the drums harder')).said || '', /Night Drive/);
  assert.match((await b.route('make the drums harder in Night Drive')).said || '', /Night Drive/);
  assert.match((await b.route('Where is the piano roll?')).said || '', /F7/);
  b.input.front = () => ({ id: 8, exe: 'word', title: 'Letter' });
  assert.match((await b.route('make the drums harder')).said || '', /Night Drive/);
});

test('Bob’s actual REAPER, LMMS and DAWproject exports pass the handoff checks together', async () => {
  const { add, p } = example();
  const { samplePiece, tone } = require('./music-piece');
  const { exportAll } = require('../src/main/craft/music/programs');
  const piece = samplePiece(), stems = piece.tracks.map((t,i) => ({
    id: t.id, name: t.name, path: add('Stems v2/Track ' + i + '.wav', tone({ seconds: .5 })),
    seconds: .5, channels: 2, rate: 44100, bits: 16,
  }));
  const exports = await exportAll({ piece, stems, dir: p.folder });
  const projects = exports.filter(f => /\.(?:mmp|rpp|dawproject)$/.test(f.path));
  assert.equal(projects.length, 3);
  for (const file of projects) assert.equal(await checkProject(p, file.path), '', file.path);
});

test('a named handoff does not pick the latest project and two destinations stay unresolved', async () => {
  const { ctx, add, p, opened } = example();
  const file = add('Piece One.mmp','<lmms-project><instrumenttrack/></lmms-project>');
  ctx.parts.craft.list = () => [{ ...p, id: 'two', title: 'Piece Two', files: [] }, p];
  const match = ctx.talk.daily.producer.match;
  assert.equal(match('open it in LMMS and REAPER'), null);
  await match('open Piece One in LMMS').run();
  assert.deepEqual(opened,[file]);
});
