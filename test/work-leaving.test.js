'use strict';
// What would be lost is said before the PC goes off, "should I restart now?" is answered from what is so here, and "print it"
// puts the thing on paper that he has just made.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const leaving = require('../src/main/pc/leaving');
const { printable, print } = require('../src/main/pc/printer');
const { aware } = require('../src/main/crew/aware');

const MIN = 60e3, clock = { clock: () => '3:30 PM' };
const pc = ({ windows = [], saved = {}, jobs = [], events = [], guess } = {}) => ({
  input: { listWindows: () => windows.map(([title, exe], id) => ({ id, title, exe })) },
  parts: {
    office: { inside: { office: { can: (key) => key in saved, ask: async (key) => ({ saved: saved[key], name: '' }) } } },
    calendar: { events: async () => events.map(([title, in_]) => ({ title, start: new Date(Date.now() + in_ * MIN) })) },
    times: { inside: { guess } },
  },
  talk: { jobs: { asides: jobs } },
});

test('What is not saved, still being made or about to begin is named before the PC goes off', async () => {
  const film = { title: 'Holiday film', since: Date.now() - 28 * MIN, tally: { n: 70, of: 100 } };
  const stake = await leaving.atStake(pc({ windows: [['*notes.txt - Notepad', 'notepad'], ['Report - Word', 'winword'], ['Costs - Excel', 'excel'], ['(3) Inbox - Chrome', 'chrome']], saved: { word: false, excel: true }, jobs: [film, { title: 'Stopped', paused: true }, { title: 'Over', ended: 'done' }], events: [['Video call', 30], ['Dinner', -20]] }));
  assert.deepEqual(stake.papers, [{ name: 'notes.txt', sure: true }, { name: 'Report', app: 'Word', sure: true }]);
  assert.deepEqual(stake.jobs, [{ title: 'Holiday film', minutes: 12 }]);
  assert.equal(stake.event.title, 'Video call');
  const text = leaving.told(stake, 'off', clock);
  assert.match(text, /“notes\.txt” and “Report” aren’t saved yet\. I’m still working on “Holiday film”, about 12 more minutes: it would be cut off\. “Video call” begins at 3:30 PM\./);
  assert.match(leaving.advice(stake, 'restart', clock), /^Not yet\. .*Better save, let me finish and have “Video call” behind you, and then restart\.$/);
  assert.doesNotMatch(leaving.told(stake, 'sleep', clock), /saved/); // sleep loses nothing of that
});

test('A program that does not say whether it is saved is named as that, and with nothing in the way he says go ahead', async () => {
  const open = await leaving.atStake(pc({ windows: [['Term paper - Word', 'winword']] }));
  assert.match(leaving.told(open, 'off'), /“Term paper” in Word is still open, and I can’t see whether it is saved/);
  assert.match(leaving.advice(open, 'off'), /^Once you’ve saved it\./);
  const free = await leaving.atStake(pc({ windows: [['News - Chrome', 'chrome'], ['Word', 'winword']] }));
  assert.equal(leaving.told(free, 'restart'), '');
  assert.match(leaving.advice(free, 'restart'), /^Yes, go ahead/);
});

test('A question about restarting is told from a wish for it, and from other things that are restarted', () => {
  for (const [s, kind] of [['Should I just restart now?', 'restart'], ['Can I turn the computer off now?', 'off'], ['Is it okay to restart the PC for the updates?', 'restart'], ['Windows wants to restart, should I let it?', 'restart'], ['Should I log off?', 'leave'], ['Is it safe to shut down?', 'off'],
    ['Can you restart the computer?', ''], ['Should I restart the game?', ''], ['Should I restart my router?', ''], ['Should I shut down Word?', ''], ['Restart the computer', '']]) assert.equal(leaving.wonders(s), kind, s);
  for (const s of ['shut down the computer, I’m off', 'shut down the computer, good night', 'shut down the computer and that’s it for today']) assert.equal(leaving.unsaid(s), 'shut down the computer', s);
});

const things = { letter: { n: 1, kind: 'craft:document', title: 'Letter to the landlord', text: 'write a letter to the landlord' }, sums: { n: 2, kind: 'craft:document', title: 'Worksheet with fractions', text: 'make a worksheet with fractions' } };
const meant = (s, told = things.sums) => aware(s, { made: Object.values(things), told });
test('“Print it” is the thing he has just told of; a name is that one; what is on the screen stays with the screen', () => {
  for (const s of ['Print it', 'Great, print it.', 'can you print that out for me', 'Send it to the printer.']) assert.deepEqual([meant(s)?.act, meant(s)?.items], ['print', [things.sums]], s);
  assert.deepEqual(meant('Print the letter')?.items, [things.letter]);
  for (const s of ['Print this page', 'Print the email', 'Print page 2', 'Print the boarding pass']) assert.notEqual(meant(s)?.act, 'print', s);
  assert.notEqual(meant('Print it', null)?.act, 'print');
});

test('Printed is said once the printer has taken it, and otherwise what stands in the way', async () => {
  assert.equal(printable(['C:\\a\\x.html', 'C:\\a\\x.docx', 'C:\\a\\x.pdf']), 'C:\\a\\x.pdf');
  assert.equal(printable(['C:\\a\\x.glb']), '');
  const say = async (reply) => { let script = ''; const got = await print("C:\\it's\\x.pdf", '“Sums”', { run: async (s) => ((script = s), reply) }); return { ...got, script }; };
  const fine = await say('taken|Office Laser\r\n');
  assert.equal(fine.ok, true); assert.match(fine.answer, /“Sums” has gone to “Office Laser”/); assert.match(fine.script, /it''s/);
  for (const [reply, says] of [['none', /no printer/], ['off|Laser', /offline/], ['file|Microsoft Print to PDF', /haven’t printed/], ['late|Laser', /hasn’t shown up/], ['', /couldn’t find out/]]) { const got = await say(reply); assert.equal(got.ok, false); assert.match(got.answer, says); }
});
