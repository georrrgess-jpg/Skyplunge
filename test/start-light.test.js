'use strict';
// What only some requests need is not read at the start: every module costs time then, and memory for as long as Bob runs.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('the ready holograms are read when one is asked for, not when Bob starts', () => {
  const script = `
    const Module = require('node:module'), load = Module._load;
    Module._load = function (name, ...rest) { return name === 'electron' ? {} : load.call(this, name, ...rest); };
    require('./src/main/parts/holo');
    const there = () => Object.keys(require.cache).filter((f) => /holo.(?:models|ready|molecules)/.test(f)).length;
    const before = there(), found = !!require('./src/main/holo/models').known('solar system');
    console.log(JSON.stringify([before, there() > 5, found]));`;
  const out = execFileSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 30000 });
  assert.deepEqual(JSON.parse(out.trim().split('\n').at(-1)), [0, true, true]);
});
