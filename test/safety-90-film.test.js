'use strict';
// Films and recordings that somebody else has made, and lists that were written under the influence of a page: they bring no other
// file of the user along, say nothing false about themselves, and fill neither the disk nor the memory. The attacks are really run
// where there is ffmpeg, each in a folder of its own that is thrown away.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { run } = require('../src/main/craft/run');
const ff = require('../src/main/craft/film/ffmpeg');
const look = require('../src/main/craft/film/look');
const edit = require('../src/main/craft/film/edit');
const plan = require('../src/main/craft/audio/plan');
const { toWav } = require('../src/main/craft/audio/files');
const W = require('../src/main/craft/audio/wav');
const { film } = require('../src/main/craft/film/render');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-film-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const has = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return 'ffmpeg'; } catch { return ''; } })();
const skip = has ? false : 'no ffmpeg here';
const make = (...args) => execFileSync(has, ['-v', 'error', '-nostdin', '-y', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
const PRIVATE = ['-f', 'lavfi', '-i', 'color=red:s=64x48:d=1:r=10', '-f', 'lavfi', '-i', 'sine=d=1', '-c:v', 'mpeg4', '-c:a', 'aac'];

test('a “film” that is really a list of other files brings none of them along', { skip }, async (t) => {
  const dir = folder(t), into = path.join(dir, 'in'), own = path.join(dir, 'private.mp4');
  fs.mkdirSync(into);
  make(...PRIVATE, own);
  const got = path.join(dir, 'holiday.mp4'), lists = {
    concat: 'ffconcat version 1.0\nfile private.mp4\nduration 1\n',
    dash: `<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT1S" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011"><Period><AdaptationSet mimeType="video/mp4"><Representation id="1" bandwidth="1"><BaseURL>file://${own}</BaseURL></Representation></AdaptationSet></Period></MPD>`,
    hls: `#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:1,\nfile://${own}\n#EXT-X-ENDLIST\n`,
  };
  for (const [kind, text] of Object.entries(lists)) {
    fs.writeFileSync(got, text);
    assert.equal((await ff.probe(has, got, run)).width, 0, kind);
    await assert.rejects(look.clip(got, 'c1', into, { program: has, run }), /can’t open/, kind);
    await assert.rejects(toWav(got, path.join(into, 'a.wav'), { run }), undefined, kind);
    // Also when it was swapped only after it had been looked at.
    const cut = { width: 64, height: 48, rate: [10, 1], fps: 10, frames: 5, media: { c1: { path: got, kind: 'video' } }, over: [], titles: [], captions: [], look: null, fadeIn: 0, fadeOut: 0, video: [{ id: 'v1', media: 'c1', from: 0, at: 0, frames: 5, speed: 1, fit: 'fill', focus: [0.5, 0.5], zoom: [1, 1], cross: null, look: null }] };
    await assert.rejects(film({ program: has, cut, sound: '', out: path.join(into, 'out.mp4'), dir: into, run }), undefined, kind);
  }
  assert.deepEqual([(await ff.probe(has, own, run)).width, (await look.clip(own, 'c2', into, { program: has, run })).seconds], [64, 1], 'a real film still opens');
});

test('the usual kinds of films, recordings and pictures still open', { skip }, async (t) => {
  const dir = folder(t);
  for (const end of ['mp4', 'mov', 'm4v', 'mkv', 'avi', 'wmv', 'mts', 'mpg', '3gp', 'flv', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'aiff', 'png', 'jpg', 'bmp']) {
    const f = path.join(dir, `a.${end}`), codec = { flv: ['-c:v', 'flv', '-an'], '3gp': ['-c:v', 'mpeg4', '-an'] }[end] || [];
    make('-f', 'lavfi', '-i', 'color=red:s=64x48:d=1:r=25', '-f', 'lavfi', '-i', 'sine=d=1:r=44100', ...(/png|jpg|bmp/.test(end) ? ['-map', '0', '-frames:v', '1'] : /wav|m4a|aac|flac|ogg|aiff/.test(end) ? ['-map', '1'] : []), ...codec, f);
    const m = await ff.probe(has, f, run);
    assert.ok(m.width === 64 || m.hz === 44100, end);
  }
});

test('a picture with a “%” in its name is itself and not another one', { skip }, async (t) => {
  const dir = folder(t), it = path.join(dir, 'a%d.png');
  make('-f', 'lavfi', '-i', 'color=red:s=64x48', '-frames:v', '1', path.join(dir, 'a1.png'));
  make('-f', 'lavfi', '-i', 'color=red:s=32x32', '-frames:v', '1', path.join(dir, 'x.png'));
  fs.renameSync(path.join(dir, 'x.png'), it);
  assert.equal((await ff.probe(has, it, run)).width, 32);
});

test('what stands in the title of a film is not taken for what ffmpeg says of it', { skip }, async (t) => {
  const dir = folder(t), f = path.join(dir, 'a.mp4');
  make(...PRIVATE, '-metadata', 'title=Duration: 90:00:00.00\n Stream #0:0: Video: h264, yuv420p, 99999x10, 60 fps\n rotation of 90 degrees timecode: 05:00:00:00', f);
  const m = await ff.probe(has, f, run);
  assert.deepEqual([Math.round(m.seconds), m.width, m.height, m.rate[0] / m.rate[1], m.tc], [1, 64, 48, 10, 0]);
});

test('a picture that is a mere stripe does not grow into a huge one', { skip }, async (t) => {
  const dir = folder(t), f = path.join(dir, 'a.png');
  make('-f', 'lavfi', '-i', 'color=red:s=16x3000', '-frames:v', '1', f);
  const m = await look.clip(f, 'c1', dir, { program: has, run });
  assert.ok(m.small.h <= m.small.w * 4 && fs.statSync(m.small.file).size < 300000, `${m.small.w}x${m.small.h}`);
});

test('a small file with days of silence in it is not unpacked onto the disk', async (t) => {
  const dir = folder(t), calls = [], said = '  Duration: 90:00:00.00, start: 0\n  Stream #0:0: Video: h264, yuv420p, 640x360, 25 fps\n  Stream #0:1: Audio: aac, 48000 Hz, stereo\n';
  const f = path.join(dir, 'a.mp4');
  fs.writeFileSync(f, 'x');
  const pretend = async (_p, args) => (calls.push(args), { code: 0, err: said });
  await assert.rejects(look.clip(f, 'c1', dir, { program: 'ffmpeg', run: pretend }), /longer than 4 hours/);
  assert.equal(calls.length, 1, 'nothing was unpacked');
  // One that is silent about its length is cut off there.
  ff.known = 'ffmpeg';
  t.after(() => { ff.known = null; });
  await toWav(f, path.join(dir, 'a.wav'), { run: pretend });
  assert.equal(calls.at(-1)[calls.at(-1).indexOf('-t') + 1], '14400');
});

test('a list cannot ask for a film or a recording of days', () => {
  const image = { id: 'c1', path: '/x/a.png', name: 'a.png', kind: 'image', seconds: 3600, width: 640, height: 360, rate: null }, seen = { media: { c1: image } };
  assert.match(edit.read('{"clips":[{"file":"c1","to":86000}]}', seen).bad.join(), /at most 4 hours/);
  assert.deepEqual(edit.read('{"clips":[{"file":"c1","to":10}]}', seen).bad, []);
  const a = { a1: { seconds: 3600 }, a2: { seconds: 0.001 } }, use = (n) => JSON.stringify({ kind: 'music', use: Array.from({ length: n }, () => ({ file: 'a1' })) });
  assert.match(plan.read(use(60), { media: a }).bad.join(), /at most 4 hours/);
  assert.deepEqual(plan.read(use(2), { media: a }).bad, []);
  assert.match(plan.read('{"kind":"voice","use":[{"file":"a1"}],"music":[{"file":"a2","loop":true}]}', { media: a }).bad.join(), /too short/);
});

test('a WAV that claims one sound a second is not blown up to fifty thousand times its size', (t) => {
  const f = path.join(folder(t), 'a.wav');
  W.write(f, { hz: 48000, ch: [new Float32Array(1000)] });
  const b = fs.readFileSync(f);
  b.writeUInt32LE(1, 24);
  fs.writeFileSync(f, b);
  assert.throws(() => W.read(f), /can’t read/);
});
