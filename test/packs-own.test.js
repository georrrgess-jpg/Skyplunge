'use strict';
// A command belongs to one pack. When two have the same, the one that is loaded later silently takes it from the other.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('no two packs have a command of the same name', () => {
  const dir = path.join(__dirname, '../src/main/packs'), of = new Map(), twice = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) for (const k of Object.keys(require(path.join(dir, f)).ops || {})) of.has(k) ? twice.push(`${k}: ${of.get(k)} and ${f}`) : of.set(k, f);
  assert.ok(of.size > 20);
  assert.deepEqual(twice, []);
});
