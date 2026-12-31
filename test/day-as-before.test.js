'use strict';
// The everyday sentences still go where they went before the tools of 9.0 came: music, windows, timers, mail, weather, volume.
// A tool that makes things listens to every sentence as well, and must not take one of these, nor make the one before it let go.
require('./own-home');
process.env.BOB_TEST ||= 'sense'; // the parts start sooner
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');

// Who took them in 8.3, all in the same pretended world: "here" is done on the PC at once, "agent" goes to the model.
const DAY = {
  music: ['play my gym playlist', 'play some jazz', 'play Hey Jude by the Beatles'],
  here: ['pause the music', 'play the music', 'next song', 'turn shuffle on', 'turn the music down', 'open Chrome', 'open the downloads folder', 'open YouTube', 'turn it up', 'set the volume to 30', 'mute', 'brightness to 50 percent', 'close this window', 'minimize everything', 'put Word on the left', 'switch to Slack', 'maximize this', 'take a screenshot'],
  sense: ['set a timer for 10 minutes', 'start a stopwatch'],
  tasks: ['cancel the timer', 'set an alarm for 7 tomorrow', 'remind me to call Mia at five'],
  times: ['how long is left'],
  connections: ['any new mail', 'read my last mail', 'what is on my calendar tomorrow'],
  quick: ['what’s the weather tomorrow', 'will it rain today', 'how warm is it in Oslo', 'what time is it in Tokyo'],
  question: ['what’s playing'],
  widgets: ['add milk to my shopping list'],
  desk: ['close all windows except Chrome'],
  pc: ['turn on dark mode'],
  last: ['undo that'], // since 10.0: what he has just done himself, and no longer ctrl+z in what they are writing
  rewind: ['open the last file I worked on'],
  agent: ['skip this one', 'open my budget spreadsheet', 'open settings', 'mail Mia that I am late', 'reply that I will be there'],
};

test('what people say on any day goes where it went before', { timeout: 90000 }, async (t) => {
  const b = await everyone(t), astray = [];
  await sleep(400);
  for (const [who, all] of Object.entries(DAY)) for (const said of all) {
    b.list.items.slice().forEach((x) => x.title !== 'Milk' && b.list.remove(x.id));
    b.ctx.parts.widgets.inside.store.items = [];
    Object.assign(b.talk, { asked: false, chatted: false, last: null });
    b.ctx.parts.sense.reset();
    const r = await b.route(said);
    if (r.who !== who) astray.push(`${said}: ${r.who} instead of ${who}`);
    await sleep(2);
  }
  assert.deepEqual(astray, []);
});

test('what is said after “stop” is a new wish, also while the stopped job has not let go yet', async (t) => {
  const { talk, agent } = require('./rig').rig(t), said = [], wishes = [];
  let looks = null;
  talk.clearTheWay = () => {};
  await talk.start();
  // It looks at a window that doesn't answer, and hears no stop meanwhile.
  agent.turn = () => (wishes.push(agent.inbox.splice(0).join(' ')), looks ? Promise.resolve(true) : new Promise((done) => { looks = done; }));
  agent.send('sort my desk');
  await sleep(20);
  talk.stopEverything();
  assert.ok(agent.running, 'it is still at it');
  talk.during.hear = async (text) => said.push(text);
  setTimeout(() => looks(true), 300);
  const begun = Date.now();
  await talk.submit('sort the pictures on my desk by color');
  await sleep(20);
  assert.deepEqual([said, wishes], [[], ['sort my desk', 'sort the pictures on my desk by color']], 'not taken for a word on the job that is over');
  assert.ok(Date.now() - begun < 2000);
  talk.stopEverything();
});
