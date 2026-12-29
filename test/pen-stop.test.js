'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Watch } = require('../src/main/pen/watch');
const { Pen } = require('../src/main/pen/pen');
const { paper, penOn } = require('./pen-paper');

test('a click or stop during a pending cursor check prevents a late backspace', async () => {
  for (const stop of [false, true]) {
    const doc = paper({ text: 'Their paragraph. bakd' }), pen = penOn(Pen, doc);
    const control = new AbortController();
    const now = pen.now = { at: 0, list: [{ text: 'bakers' }], done: 3, stray: ['d'], real: 'bakd' };
    now.eye = new Watch(pen, now);
    // The editor has already sampled the last wrong letter. Before its answer
    // reaches Bob, the user moves the cursor (or stops the job).
    pen.behind = async () => {
      const text = doc.text;
      if (stop) control.abort();
      else {
        doc.at = 5;
        now.touched = 'user';
      }
      return { text, after: '' };
    };
    if (stop) await assert.rejects(pen.back(control.signal), { name: 'Aborted' });
    else assert.equal(await pen.back(control.signal), false);
    assert.equal(doc.keys, 0);
    assert.equal(doc.text, 'Their paragraph. bakd');
    assert.deepEqual(now.stray, ['d']);
    doc.end();
  }
});
