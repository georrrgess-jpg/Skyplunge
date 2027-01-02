'use strict';
// "… and tell me tonight at eight how much space it freed" (src/main/crew/tell-at.js): the work is done now, and what came of it
// is kept and told at that time, by a reminder that holds it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { tellAt, promise } = require('../src/main/crew/tell-at');
const { TaskList, kindOf } = require('../src/main/tasks/list');
const { timeFor } = require('../src/main/tasks/words');

const NOON = new Date(2027, 2, 10, 12).getTime();
const at = (said) => { const r = tellAt(said, NOON); return r && `${r.when.type === 'back' ? 'back' : `${r.when.day?.slice(5) || ''} ${(r.when.times || [Math.round((r.when.at - NOON) / 60e3)]).join()}`.trim()} | ${r.text}`; };

test('a time behind “tell me” is for the telling, and one in what is asked is not', () => {
  assert.equal(at('Tell me tonight at eight how much space it freed'), '03-10 1200 | Tell me how much space it freed');
  assert.equal(at('Find out who won the match and tell me at six'), '03-10 1080 | Find out who won the match and tell me what came of it');
  assert.equal(at('Compare three e-bikes, and let me know tomorrow morning which is the best'), '03-11 540 | Compare three e-bikes, and let me know which is the best');
  assert.equal(at('At eight tonight, tell me how many files you moved'), '03-10 1200 | Tell me how many files you moved');
  assert.equal(at('Research heat pumps and tell me in an hour what you found'), '60 | Research heat pumps and tell me what you found');
  assert.equal(at('Sort my downloads and tell me the result at nine tonight'), '03-10 1260 | Sort my downloads and tell me the result');
  assert.match(at('Research heat pumps and tell me when I’m back what you found'), /^back \|/);
  for (const said of ['Tell me how the weather is tonight at eight', 'Tell me at eight to call Mum', 'Tell me at six that dinner is ready', 'Find a film that starts at eight and tell me which', 'Tell me every morning how the shares stand', 'Look up what time the shop closes', 'tell me what flights leave at six', 'Write to Anna and tell her at eight how it went']) assert.equal(at(said), null, said);
  assert.match(promise({ type: 'once', day: '2027-03-10', times: [1200] }, NOON), /^I’ll tell you (?:today|tonight) at 8 PM\.$/);
});

test('what is ready before the time is kept in a reminder that says it, and what has passed is told now', async (t) => {
  const b = await bob(t, { ends: 'all' }), list = new TaskList(path.join(b.dir, 'tasks.json'));
  b.ctx.parts.tasks = { inside: { list } };
  b.answers.push({ re: /how much space/, replies: ['It freed 3.2 GB.'] });
  const job = b.crew.start({ kind: 'think', text: 'Tell me in two hours how much space it freed' }, {});
  assert.equal(job.text, 'Tell me how much space it freed');
  await until(() => list.items.length);
  const [kept] = list.items;
  assert.equal(kindOf(kept), 'reminder');
  assert.ok(Math.abs(kept.when.at - Date.now() - 2 * 3600e3) < 60e3);
  assert.match(timeFor(kept), /3\.2 GB/);
  assert.ok(!b.captions.some((c) => /3\.2 GB/.test(c)), 'not said before the time');
  // It is in the file, so a restart loses nothing of it.
  await list.flush();
  assert.match(new TaskList(path.join(b.dir, 'tasks.json')).items[0].says, /3\.2 GB/);
  assert.equal(b.talk.jobs.tellLater({ title: 'Space', tellAt: { type: 'at', at: Date.now() - 1000 } }, 'It freed 3.2 GB.'), false);
});
