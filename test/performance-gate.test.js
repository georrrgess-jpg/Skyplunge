'use strict';
// A note applies only to the named measurement and the exact comparison.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assess, median } = require('./rest/gate');
test('a slow run cannot alone decide the five-run median, nor can missing readings pass', () => {
  assert.equal(median([120,100,99,500,101]),101);
  assert.throws(()=>median([120,100,99,500]));
  assert.throws(()=>median([120,100,99,500,null]));
});
test('over five percent requires a reason for the right measurement and revision', () => {
  const before = {residentBytes:100, startMs:100, installerBytes:100};
  const after = {residentBytes:105, startMs:106, installerBytes:106};
  const note = {base:'v1',reasons:{startMs:'We now verify user data at startup.',installerBytes:' ' }};
  assert.deepEqual(assess(before,after,note,'v1'),['installerBytes']);
  assert.deepEqual(assess(before,after,note,'v2'),['startMs','installerBytes']);
  assert.deepEqual(assess(before,{...before,residentBytes:106},null,'v2'),['residentBytes']);
  assert.throws(()=>assess(before,{},null,'v2'));
});
