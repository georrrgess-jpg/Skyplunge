'use strict';
// The FLAC that Bob writes himself holds the same samples as the WAV, to the bit; ffmpeg is the judge, where there is one.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { fromWav } = require('../src/main/craft/music/flac');
const wav = require('../src/main/craft/music/wav');

const N = 50021, of = (f) => Float32Array.from({ length: N }, (_, i) => f(i)), noise = () => { let s = 7; return () => { s = (s * 48271) % 2147483647; return s / 1073741824 - 1; }; };
const SOUNDS = {
  silence: [of(() => 0)], tone: [of((i) => 0.7 * Math.sin(i / 20))], noise: [of(noise()), of(noise())], 'sides against each other': [of((i) => (i % 7 < 3 ? 1 : -1)), of((i) => (i % 7 < 3 ? -1 : 1))],
  'alike on both sides': [of((i) => 0.6 * Math.sin(i / 30)), of((i) => 0.59 * Math.sin(i / 30))], 'a beat now and then': [of((i) => (i % 20000 < 3000 ? Math.sin(i / 9) * (1 - (i % 20000) / 3000) : 0))],
};
test('a FLAC is the WAV to the bit, and silence costs nothing', { skip: spawnSync('ffmpeg', ['-version']).error ? 'no ffmpeg here' : false }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-flac-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, x] of Object.entries(SOUNDS)) {
    const a = wav.write(path.join(dir, 'a.wav'), x, { bits: 16 }), b = fromWav(a, path.join(dir, 'b.flac')), raw = (f) => spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 's16le', '-'], { maxBuffer: 1 << 28 }), [p, q] = [raw(a), raw(b)];
    assert.equal(String(q.stderr), '', name);
    assert.ok(p.stdout.length === N * 2 * x.length && p.stdout.equals(q.stdout), name);
    if (name === 'silence') assert.ok(fs.statSync(b).size < 500);
  }
});
