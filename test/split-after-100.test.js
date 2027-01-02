'use strict';
// "Make a poster and print two copies", "… and email it to Dana": what is done with a thing waits until it is there, and is done with
// that one. And "wait, no, stop the bike search", with a bike helmet being looked for as well: the one that is called so.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { bob, until } = require('./crew-rig');
const { deed, meant } = require('../src/main/crew/on-paper');
const { wishes } = require('../src/main/crew/wishes');
const { made } = require('../src/main/crew/made');
const { whose } = require('../src/main/crew/whose');
const planner = require('../src/main/crew/plan');
const { Craft, TOOLS } = require('../src/main/craft');

/** With all the tools there, in their own words. */
function tools(t) {
  const craft = new Craft({ tools: TOOLS }), was = planner.maker;
  for (const k of craft.tools.keys()) craft.there.set(k, true);
  planner.maker = { tools: () => craft.here(), wanted: (s) => craft.wanted(s)?.key || '', part: (s) => craft.part(s)?.key || '', name: (k) => craft.tools.get(k)?.name, makes: (k) => craft.tools.get(k)?.makes };
  t.after(() => (planner.maker = was));
}

test('what is to be done with a thing, and how many times', () => {
  for (const [t, what, copies] of [['Print it', 'it', 1], ['then print two copies', '', 2], ['print it twice', 'it', 2], ['print a dozen copies of the poster', 'the poster', 12], ['run off thirty copies', '', 30], ['send it to the printer', 'it', 1]])
    assert.deepEqual(deed(t), { act: 'print', what, copies }, t);
  for (const t of ['Email it to Dana', 'send the cover to Tom', 'send Tom the cover', 'share it with my class']) assert.equal(deed(t)?.act, 'send', t);
  // This is in front of them, or asks for more than the printer's own way can do.
  for (const t of ['print this page', 'print it on both sides', 'print it in black and white', 'send an email to Dana', 'open the calendar', 'send this to Tom', 'print the window']) assert.equal(deed(t), null, t);
});

test('it is the thing made just before, or the one that is named', () => {
  const parts = [{ n: 1, kind: 'craft:picture', text: 'Make a poster for the fair' }, { n: 2, kind: 'think', text: 'Write a letter to the school' }, { n: 3, kind: 'now', text: 'Set a timer for ten minutes' }];
  const which = (what) => meant({ what }, parts).map((p) => p.n);
  assert.deepEqual([which(''), which('it'), which('the poster'), which('the letter'), which('them'), which('the contract')], [[2], [2], [1], [2], [1, 2], []]);
  assert.deepEqual(meant({ what: 'it' }, [{ n: 1, kind: 'web', text: 'Find a hotel' }]), []);
});

test('printing, sending and opening wait for what is made', (t) => {
  tools(t);
  const tail = (said) => { const a = made(said), p = (a?.parts.length ? a : wishes(said)).parts.at(-1); return [p.kind, p.after]; };
  for (const [said, kind, after] of [['make a poster for the school fair, then print it', 'pc', [1]], ['write a poem about rain and print it', 'pc', [1]], ["make a poster and, when that's done, print two copies", 'pc', [1]],
    ['write a poem about rain, set a timer for ten minutes and print it', 'pc', [1]], ['make a poster and a flyer about the fair and print them', 'pc', [1, 2]], ['make a logo for my shop and email it to Dana', 'hands', [1]],
    ['make slides about volcanoes and open them', 'hands', [1]]]) assert.deepEqual(tail(said), [kind, after], said);
});

test('what was written goes to the printer as often as was said, and no window is touched', async (t) => {
  const b = await bob(t), paper = [];
  b.ctx.printing = async (script) => { const file = /FilePath '([^']*)'/.exec(script)[1]; paper.push([path.basename(file), fs.existsSync(file)]); return 'taken|Inkjet'; };
  b.answers.push({ re: /Write a poem/, replies: ['done Here is the poem.\n\nRain on the roof, rain on the road, and nobody out but the cat and the toad.'] });
  await b.talk.submit('write a poem about rain and print two copies');
  await until(() => paper.length === 2, 8000);
  assert.ok(paper.every(([name, there]) => /\.docx$/.test(name) && there), JSON.stringify(paper));
  assert.ok(!b.log.some((x) => /ctrl\+p/i.test(String(x))), 'nothing in front was printed');
});

test('a printer that is off is said so, and is not tried for the second copy', async (t) => {
  const b = await bob(t);
  let tries = 0;
  b.ctx.printing = async () => { tries++; return 'off|Inkjet'; };
  b.answers.push({ re: /Write a poem/, replies: ['done Here is the poem.\n\nRain on the roof, rain on the road, and nobody out but the cat and the toad.'] });
  await b.talk.submit('write a poem about rain and print two copies');
  await until(() => tries > 0 && !b.agent.jobs.asides.some((j) => j.state === 'background'), 8000);
  assert.equal(tries, 1);
});

test('“the bike” is the used bike, and not the bike helmet', () => {
  const live = [{ kind: 'web', text: 'Find a used bike under 300', title: 'Used bike' }, { kind: 'web', text: 'Find a bike helmet', title: 'Bike helmet' }, { kind: 'web', text: 'Find a table lamp', title: 'Table lamp' }];
  const drop = (t) => { const f = whose(t, { live }); return [f?.act, f?.items.map((x) => x.title).join()]; };
  for (const t of ['wait, no, stop the bike search', 'hang on, cancel the bike', 'wait, stop looking for the bike', "no, don't look for a bike"]) assert.deepEqual(drop(t), ['drop', 'Used bike'], t);
  assert.deepEqual(drop('no wait, forget the bike helmet'), ['drop', 'Bike helmet']);
  assert.deepEqual(drop('stop looking for the lamp'), ['drop', 'Table lamp']);
});
