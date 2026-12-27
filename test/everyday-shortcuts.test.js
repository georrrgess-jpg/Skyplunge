'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const local = require('../src/main/local');
const apps = require('../src/main/apps');
const quick = require('../src/main/quick');
const { world, brain } = require('./corpus/world');

const { env } = brain({ local, apps, quick });
const plan = (text, scene) => local.plan(text, env(world(scene), null));
function sameShortcut(phrase, original, scene) {
  const expected = plan(original, scene);
  assert.equal(expected.complete, true, original);
  assert.equal(expected.steps.length, 1, original);
  // Compare the entire step, including scope, approval and early execution flags.
  assert.deepEqual(plan(phrase, scene), expected, phrase);
}

test('adjacent tabs use the existing navigation shortcuts without moving the tab', () => {
  sameShortcut('Could you switch to the tab on the left?', 'previous tab');
  sameShortcut('Jump to the tab to my right', 'next tab');
  sameShortcut('Go to the tab to my left', 'previous tab', 'explorer');
  assert.equal(plan('Move the tab to the left').steps[0].combo, 'ctrl+shift+pageup');
  assert.deepEqual(plan('Switch to the tab on the left with the map').steps, []);
});

test('page zoom retains page scope, repeat count and the normal size reset', () => {
  sameShortcut('Zoom in on this page', 'zoom in');
  sameShortcut('Zoom this web page out a little', 'zoom out a little');
  sameShortcut('Zoom out a little on the page', 'zoom out a little');
  sameShortcut('Zoom in on this website a lot', 'zoom in a lot');
  sameShortcut('Reset the page zoom', 'reset zoom');
  sameShortcut('Reset browser zoom level', 'reset zoom');
  for (const phrase of ['Zoom in on this photo', 'Zoom in on this page header', 'Reset the page zoom for all websites']) {
    assert.deepEqual(plan(phrase).steps, [], phrase);
  }
});

test('system sound adjustments preserve level, relative size and call safeguards', () => {
  sameShortcut('Make the volume a little quieter', 'a little quieter');
  sameShortcut('Make the sound louder', 'volume up');
  sameShortcut('Turn my laptop volume down', 'volume down');
  sameShortcut('Turn my laptop volume down to 15 percent', 'set the volume to 15 percent');
  for (const phrase of ['Make the audio in this video quieter', 'Turn my laptop volume down by 15 percent',
    'Make the sound louder in Spotify', 'Turn my laptop microphone down']) {
    assert.deepEqual(plan(phrase).steps, [], phrase);
  }
  assert.deepEqual(plan('Mute my laptop sound', 'teams').steps, []);
});
