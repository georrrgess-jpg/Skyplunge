'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bench } = require('./heard-bench');

test('spoken Windows destinations use the same route as the matching, precisely named destination', async t => {
  const { talk, right } = await bench(t);
  for (const [said, target] of [
    ['Open the recycle been.', 'Open the Recycle Bin.'],
    ['Open recycled bin.', 'Open Recycle Bin.'],
    ['Open blue tooth sittings.', 'Open Bluetooth settings.'],
    ['Open the task manger.', 'Open the Task Manager.'],
    ['Open my picture’s folder.', 'Open my Pictures folder.'],
    ["Open the download's folder.", 'Open the Downloads folder.'],
  ]) {
    // The direct local opener and the PC navigator share some destinations.
    // Both transcriptions must land in the same place, whichever owns it.
    const result = await right([said, target], text => talk.heardAs(text));
    assert.ok(result.ok, said);
    assert.equal(result.asked, false);
  }
});

test('an exact name, quoted text, dictation or a different action wins over a similar Windows destination', async t => {
  const { talk, apps } = await bench(t);
  for (const text of ['Open the Recycle Bin.', 'Open Bluetooth settings.', 'Open the recycling bin.', 'Open my Pictures folder.',
    'Write “Open recycled bin.”', 'I downloaded a picture’s folder.', 'Empty the recycled bin.', 'Close the recycle been.']) {
    assert.equal(talk.heardAs(text).text, text);
  }
  apps.list = [...apps.list, { name: 'Recycled Bin', cmd: ['fake'] }];
  assert.equal(talk.heardAs('Open Recycled Bin.').text, 'Open Recycled Bin.');
  talk.scribe = { on: true };
  assert.equal(talk.heardAs('Open the task manger.').text, 'Open the task manger.');
});
