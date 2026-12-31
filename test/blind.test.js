'use strict';
// What a small model really answered to Bob's letters, played again: each of these once cost a turn or was refused, or stands for
// the usual. They have to be read, fitted in and accepted at once. How they were won: see blind/run.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { read, amend } = require('../src/main/craft/source');
const { Course } = require('../src/main/critic/course');

const HERE = path.join(__dirname, 'blind');
const clip = (id, kind) => ({ id, path: `C:/${id}`, wav: `C:/${id}.wav`, name: `${id}.mp4`, kind, seconds: 60, width: 1920, height: 1080, rate: [25, 1], channels: 2, hz: 48000, sound: { lufs: -20, peak: -3, snr: 30, pauses: [] }, lufs: -20, snr: 30 });
const READY = {
  film: { media: Object.fromEntries(['c1', 'c2', 'c3', 'c4'].map((id) => [id, clip(id, 'video')])), words: {}, sync: {} },
  audio: { media: Object.fromEntries(['a1', 'a2', 'a3', 'a4'].map((id) => [id, clip(id, 'audio')])), words: {} },
};

for (const tool of fs.readdirSync(HERE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  for (const file of fs.readdirSync(path.join(HERE, tool)).filter((f) => f.endsWith('.json') && fs.existsSync(path.join(__dirname, '..', 'src', 'main', 'craft', 'tools', `${tool}.js`)))) { // other tests keep their own things beside these
    const it = JSON.parse(fs.readFileSync(path.join(HERE, tool, file), 'utf8'));
    test(`${tool}: “${it.wish}” ${it.learned}`, async () => {
      const reply = read(it.answer), source = reply.change.length ? amend(it.before, reply.change) : reply.source;
      assert.ok(source.trim(), 'there is a source in it');
      assert.ok(!/```|^<{4}|^>{4}/m.test(source), 'and nothing of the letter around it');
      const kit = require(`../src/main/craft/tools/${tool}`);
      assert.deepEqual(await kit.check(source, { options: reply.options || {}, ready: READY[tool] || {} }), []);
    });
  }
}

test('a list of changes is understood without its fence, and without the end of it', () => {
  const body = '<<<<\none\n====\ntwo\n>>>>';
  for (const t of [body, `\`\`\`change\n${body}`, `score: 6\n\n${body}\n\ndone`, `\`\`\`json\n${body}\n\`\`\``]) assert.deepEqual(read(t).change, [['one', 'two']], t);
});

test('an old line with one letter wrong is found, but only where there is no doubt', () => {
  const source = '"a": { "kick": "x...x...x...x..." },\n"b": { "kick": "x...x...x...x.x." },\nplay a then b, eight bars each';
  assert.match(amend(source, [['"a": { "kick": "x...x...x..x..." },', 'A']]), /^A\n"b"/);
  assert.throws(() => amend('level one = 10, wide\nlevel one = 12, wide', [['level one = 11, wide!', 'x']]), /not in the source/);
  assert.throws(() => amend(source, [['play c then d, nine rounds in all', 'x']]), /not in the source/);
});

test('holes in a measure or a formula are words, not numbers for TeX', () => {
  const { files } = require('../src/main/craft/latex/project'), tex = (t) => files(t)['main.tex'].trim();
  assert.equal(tex('\\qty{[[size]]}{[[unit]]}'), '\\mbox{[[size]]\\,[[unit]]}');
  assert.equal(tex('\\qty{[[size]]}{\\metre}'), '\\mbox{[[size]]\\,\\unit{\\metre}}');
  assert.equal(tex('$y = [[the value]]$ and [[a name]]'), '$y = \\mbox{[[the value]]}$ and [[a name]]');
  assert.equal(tex('\\qty{3.2}{\\metre} and \\num{4}'), '\\qty{3.2}{\\metre} and \\num{4}');
});

test('quotes that were forgotten in a step for a photo', () => {
  const { read: steps } = require('../src/main/craft/picture/ops');
  const { steps: s, wrong } = steps('open "C:/a.jpg"\ntext GOOD MORNING font=Segoe UI Semibold size=40');
  assert.deepEqual(wrong, []);
  assert.deepEqual(s[1].args, { text: 'GOOD MORNING', font: 'Segoe UI Semibold', size: 40 });
});

test('a drum bar that is miscounted by two is played, one that is far off is told', () => {
  const { check } = require('../src/main/craft/tools/music'), song = (hat) => JSON.stringify({ tempo: 90, key: 'a minor', chords: { a: 'Am F C G' }, tracks: { drums: { patterns: { a: { hat } } } }, form: [{ name: 'A', bars: 4, chords: 'a', play: { drums: 'a' } }] });
  const about = (hat) => check(song(hat)).filter((w) => /steps/.test(w));
  assert.deepEqual(about('x.x.x.x.x.x.x.x.x.'), []);
  assert.equal(about('x.x.x.x.x.x.x.x.x.x.x').length, 1);
});

test('a conclusion that is still missing outweighs a judge in a stricter mood', () => {
  const v = (n, score, findings) => ({ n, score, local: { score: 10 - findings.length * 1.5, findings } }), gap = { what: 'to be written', grave: true };
  const pick = (a, b) => { const c = new Course({ rounds: 1 }); c.add(a); c.add({ ...b, than: 1, better: 'before' }); return c.best.score; };
  assert.equal(pick(v(1, 7, [gap]), v(2, 6.3, [])), 6.3);
  assert.equal(pick(v(1, 7, [gap]), v(2, 4, [])), 7, 'but not one that is much worse');
  assert.equal(pick(v(1, 7, []), v(2, 6.3, [])), 7);
});

const python = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'print(1)'], { encoding: 'utf8' }).stdout?.trim() === '1');
test('the 3D kit takes other names for the same thing', { skip: python ? false : 'there is no Python here' }, () => {
  const code = `
import sys
from unittest.mock import MagicMock
for m in ('bpy', 'bmesh', 'mathutils', 'mathutils.noise', 'mathutils.bvhtree', 'mathutils.kdtree', 'mathutils.geometry', 'numpy', 'bpy_extras', 'bpy_extras.object_utils'): sys.modules[m] = MagicMock()
sys.path.insert(0, sys.argv[1])
import bob
def palm(height=5, at=(0, 0, 0), seed=1): return height, at, seed
f = bob.forgiving(palm)
assert f(3, lowpoly=True) == (3, (0, 0, 0), 1)
assert f(h=4, location=(1, 2, 3)) == (4, (1, 2, 3), 1)
try: f(wobble=3)
except TypeError: print('told')
`;
  const ran = spawnSync(python, ['-c', code, path.join(__dirname, '../src/main/craft/blender')], { encoding: 'utf8', cwd: os.tmpdir(), env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(ran.stdout.trim(), 'told', ran.stderr);
});
