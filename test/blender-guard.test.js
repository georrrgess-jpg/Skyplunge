'use strict';
// What a source that the model wrote may do inside Blender: the ways out that were tried stay shut, and honest sources still run.
// With BOB_BPY set to a Python that has the bpy module, all of them are run for real; without it only the list is checked.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const list = path.join(__dirname, 'programs', 'blender-escapes.json');
const { refused, allowed } = require(list);

test('the list has many different ways out, and honest sources beside them', () => {
  const plain = (c) => c.source.replace(/\s+/g, ' ').trim();
  assert.ok(new Set(refused.map(plain)).size >= 30, 'too few different sources that have to be refused');
  assert.strictEqual(new Set(refused.map(plain)).size, refused.length, 'one of them stands there twice');
  assert.ok(allowed.length >= 8, 'too few honest sources');
  for (const c of [...refused, ...allowed]) assert.ok(c.why && c.source, `something is missing: ${JSON.stringify(c)}`);
  const both = new Set(allowed.map(plain));
  assert.ok(!refused.some((c) => both.has(plain(c))), 'a source is both refused and allowed');
});

test('in a real Blender each way out is shut and honest sources run', { skip: process.env.BOB_BPY ? false : 'BOB_BPY is not set: it names a Python with the bpy module' }, () => {
  const kit = path.join(__dirname, '..', 'src', 'main', 'craft', 'blender');
  const ran = spawnSync(process.env.BOB_BPY, [path.join(__dirname, 'programs', 'blender_guard.py'), '--', kit, list], { encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const line = /^GUARD (.*)$/m.exec(ran.stdout || '');
  assert.ok(line, `it did not get to its end: ${ran.error || ''} ${(ran.stderr || '').slice(-2000)}`);
  const said = JSON.parse(line[1]);
  assert.deepStrictEqual(said.wrong, []);
  assert.strictEqual(said.refused, refused.length);
  assert.strictEqual(said.allowed, allowed.length);
  assert.strictEqual(ran.status, 0);
});
