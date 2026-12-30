'use strict';
// The pretend desk of master-bench.js: the user's hands and Bob's act on the same windows and the same files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { station, picture, measure, sleep } = require('./master-desk');

const quiet = async (b) => { for (let i = 0; i < 1500 && (b.agent.running || b.desk.pending); i++) await sleep(4); };

test('what the hands show is a lesson, and Bob does it on the same desk with real files', async (t) => {
  const b = station(t, { files: { 'Pictures/harbor.png': picture('png', 1600, 900) }, setup: (d) => d.start(d.at('Pictures/harbor.png')) });
  await b.talk.submit('let me teach you how to do my photo export');
  await sleep(20);
  await b.hands.click('File');
  await b.hands.click('Export…');
  await b.hands.key('ctrl+a');
  await b.hands.type('Miller');
  await b.hands.click('Format');
  await b.hands.click('PNG');
  await b.hands.click('Export');
  assert.deepEqual(measure(b.h.at('Pictures/Miller.png')), { kind: 'png', w: 1600, h: 900 });
  const seen = b.part.recorder.acts.filter((a) => a.k !== 'screen').map((a) => `${a.k} ${a.name || a.text || a.combo?.join('+')}`);
  assert.deepEqual(seen, ['click File', 'click Export…', 'key ctrl+a', 'text Miller', 'click Format', 'click PNG', 'click Export']);
  await b.part.teacher.cancel();

  b.talk.on('approval', (a) => a && setTimeout(() => b.agent.answer(true), 5)); // “Format” sounds like something else to him
  b.script.push({ text: 'press File\npress Export…\nexpect File name\nset File name: Baker\nset Format: PNG\npress Export\ndone Saved it.\n' });
  await b.talk.submit('please save this picture for Baker, thanks');
  await quiet(b);
  assert.deepEqual(measure(b.h.at('Pictures/Baker.png')), { kind: 'png', w: 1600, h: 900 }, b.lastText());
});

test('the outline has the shape and the places of the window', async (t) => {
  const b = station(t, { setup: (d) => d.browse('crm.example.com/new') });
  const w = b.input.front(), list = await b.uia.outline(w.id, { patience: 2000 }), item = list.items.find((i) => i.name === 'Email' && i.type === 50004);
  assert.ok(item && list.items.every((i) => i.id && i.type && i.w > 0), JSON.stringify(list.items));
  const a = b.input.area(w.id);
  assert.ok(item.x > a.x && item.y > a.y && item.x < a.x + a.w && item.y < a.y + a.h);
  const [before] = [(await b.screen.grab()).look];
  await b.input.click(item.x, item.y);
  await b.input.type('sam@example.com');
  assert.equal((await b.uia.focused({ value: true })).value, 'sam@example.com');
  assert.notDeepEqual((await b.screen.grab()).look, before);
});

test('files are renamed, moved and zipped by hand, and what is in the way takes the presses', async (t) => {
  const b = station(t, { files: { 'Downloads/scan.pdf': 'a scan', 'Downloads/Miller/note.txt': 'x' }, desk: { surprise: { exe: 'explorer', kind: 'tip' } }, setup: (d) => d.start(d.at('Downloads')) });
  await b.hands.click('scan.pdf');
  assert.equal(b.desk.thing('Got it').front, true);
  await b.hands.click('Got it');
  await b.hands.key('f2');
  await b.hands.type('Invoice');
  await b.hands.key('enter');
  assert.deepEqual(b.h.ls('Downloads'), ['Invoice.pdf', 'Miller']);
  await b.hands.key('ctrl+x');
  await b.hands.double('Miller');
  await b.hands.key('ctrl+v');
  assert.deepEqual(b.h.ls('Downloads/Miller'), ['Invoice.pdf', 'note.txt']);
  assert.equal(fs.readFileSync(b.h.at('Downloads/Miller/Invoice.pdf'), 'utf8'), 'a scan');
  await b.hands.click('Downloads');
  await b.hands.right('Miller');
  await b.hands.click('Compress to ZIP file');
  await b.hands.type('Miller backup');
  await b.hands.key('enter');
  assert.deepEqual(b.h.ls('Downloads'), ['Miller', 'Miller backup.zip']);
});
