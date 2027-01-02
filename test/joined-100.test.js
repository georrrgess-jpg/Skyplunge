'use strict';
// Small wishes that are each done here are also done here when several come in one breath: in the order of another language, counted
// without a pause, with a slip put right in the middle, or leaning on the one before ("when it rings", "what's on it"). Before, one
// such turn sent all of it to the model at the screen, or into the text of a reminder.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { wishes } = require('../src/main/talk/wishes');
const { readings } = require('../src/main/plainer');
const { reasoned } = require('../src/main/talk/reason');
const { made } = require('../src/main/crew/made');
const { mended } = require('../src/main/mended');
const { whose } = require('../src/main/crew/whose');
const { mend } = require('../src/main/heard');
const planner = require('../src/main/crew/plan');
const { day } = require('./helpful-rig');

const HERE = /^(?:set a timer for \w+ minutes|wake me at \w+|remind me to (?:[\w ]+ )?(?:in|at) \w+(?: minutes)?|mute the sound|open \w+|(?:delete|take) [\w ]+ (?:from|off) my list|add '?[\w ]+'? to my list|what's on my list|add a meeting with \w+ tomorrow at \w+|(?:put|mute) the (?:computer to sleep|sound) in (?:an hour|ten minutes)|note that [\w ]+)$/i;
const known = (p) => [p, ...readings(p, { named: (n) => /^(?:calculator|spotify)$/i.test(n) })].find((t) => HERE.test(t)) || '', parts = (t) => wishes(t, { known })?.parts;

test('a wish that leans on the one before it is done with it', () => {
  assert.deepEqual(parts('set a timer for ten minutes and remind me to turn off the oven when it goes off'), ['set a timer for ten minutes', 'remind me to turn off the oven when it goes off']);
  assert.deepEqual(parts('wake me at six and remind me to take the folder when it rings'), ['wake me at six', 'remind me to take the folder when it rings']);
  assert.equal(parts('mute the sound and remind me to call Ada when it rings'), undefined, 'nothing that rings was spoken of');
  assert.deepEqual(parts("First delete 'buy stamps' from my list, second add 'post the parcel', third tell me what's on it."), ['delete buy stamps from my list', "add 'post the parcel' to my list", "what's on my list"]);
  assert.deepEqual(parts('take milk off my list and add two lemons'), ['take milk off my list', 'add two lemons to my list']);
});

test('the time in front, the order of another language and what shall not happen do not stop the rest', () => {
  assert.deepEqual(parts('mute the sound, and in an hour put the computer to sleep'), ['mute the sound', 'put the computer to sleep in an hour']);
  assert.deepEqual(parts("Please, you make for me the calculator open, and also you say me what means 'deadline'."), ['open calculator', "what does 'deadline' mean"]);
  assert.deepEqual(parts('mute the sound and tell me what osmosis means'), ['mute the sound', 'what does osmosis mean']);
  assert.deepEqual(parts('Note that the code is on the fridge, and add a meeting with Ada tomorrow at ten, but no reminder for it'), ['Note that the code is on the fridge', 'add a meeting with Ada tomorrow at ten']);
  assert.ok(readings("open Spotify, but don't play anything yet", {}).includes('open Spotify'));
  assert.ok(!readings("close Spotify, but don't touch anything else", {}).some((t) => /^close spotify$/i.test(t)), 'who closes may do harm, and is told what not to touch');
  assert.ok(readings('turn the volume down to twenty for the night', {}).includes('turn the volume down to twenty'));
});

test('a slip is put right within its own part', () => {
  assert.equal(mended('set a timer for eight minutes, no, nine, and add tea to my list, no, coffee'), 'set a timer for nine minutes, and add coffee to my list');
  assert.equal(mended('add butter and milk to my list, no, oat milk'), 'add butter and oat milk to my list');
  for (const t of ['add tea to my list, no, wait for me', 'add tea and milk to my list, no, coffee', 'add tea to my list, no, leave it', 'add tea to my list, no, open Word']) assert.equal(mended(t), t, t);
});

test('what comes then is no reason, and a reminder does not keep the thing waiting that it is about', () => {
  for (const t of ['add bread to my list, then take it off again', 'set a timer for five minutes, next put the kettle on my list']) assert.equal(reasoned(t), null, t);
  assert.equal(reasoned('pause the music, then I can hear her')?.order, 'pause the music');
  const was = planner.maker, tool = (s) => (/\bposter\b/i.test(s) ? 'picture' : '');
  planner.maker = { tools: () => [{ key: 'picture', makes: 'posters' }], wanted: tool, part: tool, name: () => 'Design desk', makes: () => 'posters' };
  try {
    const of = (t) => made(t, { known: (p) => (/^remind me to .* at six$/i.test(p) ? p : '') }).parts.map((p) => [p.kind, p.text, p.after]);
    assert.deepEqual(of('make a poster for the bake sale and remind me to hang it up at six'), [['craft:picture', 'Make a poster for the bake sale', []], ['now', 'Remind me to hang the poster for the bake sale up at six', []]]);
    assert.deepEqual(of("make a poster for the bake sale and remind me to hang it up when it's done"), [['craft:picture', 'Make a poster for the bake sale', []], ['hands', "Remind me to hang it up when it's done", [1]]]);
  } finally { planner.maker = was; }
});

test('music that only goes with a picture or a model begins at once', () => {
  const was = planner.maker;
  planner.maker = { tools: () => ['blender', 'music', 'film'].map((key) => ({ key, makes: '' })), wanted: () => '', part: () => '' };
  try {
    const after = (reply) => Object.fromEntries(planner.parse(reply).map((j) => [j.n, j.after]));
    assert.deepEqual(after('1 craft:blender | Metronome | Model a metronome and render it\n2 pc after 1 | Wallpaper | Make the render the wallpaper\n3 craft:music after 1 | Waltz | Write a slow waltz to go with it\n4 craft:film after 1,3 | Film | Put both together'), { 1: [], 2: [1], 3: [], 4: [1, 3] });
    assert.deepEqual(after('1 think | Poem | Write a poem about rain\n2 craft:music after 1 | Song | Make a song with that poem'), { 1: [], 2: [1] });
  } finally { planner.maker = was; }
});

test('who looks for a word is heard to the end, and what is said about people is no order', () => {
  const live = [{ id: 'a', kind: 'craft:document', text: 'Make an invitation to a birthday', title: 'Invitation to a birthday' }, { id: 'b', kind: 'craft:picture', text: 'Make a poster for the fair', title: 'Poster for the fair' }];
  const about = (t) => { const w = whose(t, { live }); return w && [w.act, w.items[0].id, w.text]; };
  assert.deepEqual(about("Bob ... that invitation ... it should say ... oh what's it called ... the place by the lake ... the Heron, no, the Swan."), ['change', 'a', 'that invitation should say the place by the lake the Heron, no, the Swan']);
  assert.equal(about('I was ... what do you call it ... at the shop today'), null);
  const hears = mend("we're five people, not four", { knows: (t) => /^lower/.test(t) });
  assert.ok(!hears || hears.text === "we're five people, not four");
});

test('with all of Bob: the reminder rings with the timer, and nothing goes to the model', async (t) => {
  const b = await day(t);
  await b.tell('set a timer for ten minutes and remind me to turn off the oven when it goes off');
  const items = b.ctx.parts.tasks.inside.list.open(), timer = items.find((x) => x.when?.type === 'timer'), oven = items.find((x) => /oven/i.test(x.title));
  assert.ok(timer && oven, JSON.stringify(items.map((x) => x.title)));
  assert.equal(oven.title, 'Turn off the oven');
  assert.ok(Math.abs(oven.when.at - timer.when.ends) < 3000, JSON.stringify([oven.when, timer.when]));
  await b.tell('remind me to call Ada on Monday, no wait, Tuesday, and add tea to my list, no, coffee');
  const titles = b.ctx.parts.tasks.inside.list.open().map((x) => x.title);
  assert.ok(titles.includes('Call Ada') && titles.includes('Coffee') && !titles.some((x) => /tea|wait/i.test(x)), titles.join(' | '));
  assert.equal(b.asked.length, 0);
});

test('"put this in British English" is said of a text, and not of the search that runs behind it', () => {
  const at = (live, t) => whose(t, { live: live.map((text, i) => ({ id: `${i}`, kind: 'hands', text, title: text })) })?.act ?? null;
  for (const t of ['Put this in British English', 'make it grade 6', 'write this in shorter sentences']) {
    assert.equal(at(['Find a quiet dishwasher'], t), null, t);
    assert.equal(at(['Find a quiet dishwasher', 'Sort the photos'], t), null, t);
    assert.equal(at(['Write a letter to the bank in Word'], t), 'change', t);
  }
  assert.equal(at(['Find a quiet dishwasher'], 'make it a cheaper one'), 'change');
});
