'use strict';
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Faces } = require('../src/main/photos/faces');
const safe = { decryptString: b => b.toString(), encryptString: text => Buffer.from(text) };
const sample = seed => Buffer.from(Array.from({ length: 128 }, (_, k) => (seed * 37 + k) % 255 - 127)).toString('base64');
const fresh = () => path.join(fs.mkdtempSync(path.join(home, 'faces-')), 'faces.bin');

// Original decoder and accumulation order. The precision of a group controls
// whether a newly seen face is allowed into it.
function expected(vectors) {
  const sum = new Float32Array(128);
  for (const [v, sign] of vectors) {
    const values = typeof v === 'string' ? Float32Array.from(new Int8Array(Buffer.from(v, 'base64')), x => x / 254) : v;
    for (let i = 0; i < 128; i++) sum[i] += sign * values[i];
  }
  return sum;
}

test('saved faces stay compact and give exactly the original sums when regrouped, separated or removed', () => {
  const file = fresh(), photos = Array.from({ length: 20 }, (_, i) => [i, [[[0, 0, 0.2, 0.3], sample(i), i < 10 ? 1 : 2, 0.95]]]);
  const data = { next: 3, apart: [], groups: [[1, ''], [2, '']], photos };
  fs.writeFileSync(file, JSON.stringify(data));
  const faces = new Faces({ file, safe }).load();
  const vectors = photos.map(([i]) => [sample(i), 1]);
  assert.equal(faces.photos.get(3)[0].v, sample(3));
  assert.deepEqual(faces.groups.get(1).sum, expected(vectors.slice(0, 10)));
  assert.deepEqual(faces.groups.get(2).sum, expected(vectors.slice(10)));
  faces.save();
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), data);
  faces.merge(1, 2);
  assert.deepEqual(faces.groups.get(1).sum, expected(vectors));
  faces.notThem(4, 1);
  vectors.push([sample(4), -1]);
  assert.deepEqual(faces.groups.get(1).sum, expected(vectors));
  assert.deepEqual(faces.groups.get(3).sum, expected([[sample(4), 1]]));
  faces.forget([5, 9]);
  assert.deepEqual(faces.groups.get(1).sum, expected([...vectors, [sample(5), -1], [sample(9), -1]]));
  faces.clear();
});

test('a newly measured face retains the full precision of its original even after a save', () => {
  const file = fresh(), faces = new Faces({ file, safe });
  const vector = Float32Array.from({ length: 128 }, (_, i) => Math.cos(i) / 8);
  faces.add(3, [{ vector, box: [0, 0, 0.1, 0.2], sure: 1 }]);
  faces.save();
  assert.deepEqual(faces.groups.get(1).sum, vector);
  assert.deepEqual(faces.photos.get(3)[0].v, vector);
  const saved = JSON.parse(fs.readFileSync(file)).photos[0][1][0][1];
  assert.equal(saved, Buffer.from(Int8Array.from(vector, x => Math.round(254 * x))).toString('base64'));
  const reopened = new Faces({ file, safe }).load();
  reopened.add(4, [{ vector, box: [0, 0, 0.1, 0.2], sure: 1 }]);
  assert.deepEqual(reopened.groups.get(1).sum, expected([[saved, 1], [vector, 1]]));
  reopened.clear();
});
