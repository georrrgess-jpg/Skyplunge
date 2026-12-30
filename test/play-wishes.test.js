'use strict';
// What he understands about coming out of his bar and about what he is to do out there, and what he leaves to others.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wish, clauses } = require('../src/main/play/wishes');
const { rig } = require('./play-rig');
const list = (text) => text.split(/\s*(?:\||\n)\s*/).filter(Boolean);

const COME = list(`
  come out of the taskbar | Bob, come out of the task bar | come out of your bar and jump around | get out of the taskbar and jump around on my screen
  jump around my screen | come out | get on my screen | hop onto my desktop | come here | come say hi | get out here | I want to see you | stop hiding
  play with me | entertain me | come out and play | Hey Bob, could you jump out of your bar? | come out of the tax bar | come out of the top bar
  come out the task bar | hey bob can you please come out of the taskbar and jump around on my screen for me | Bob get out of the taskbar right now
  I want you to come out of the taskbar | why don't you come out of your bar | come on out | come on out of there | come on bob, come out | jump around
  jump around on the screen | jump around the desktop | run around on my desktop | bounce around my screen | get out of your bar
  climb out of the taskbar | leap out of the bar | hop out of your little bar | pop out of the taskbar | um, come out of the taskbar please
  okay so can you like come out of the taskbar | show yourself | let me see you | let me see you jump around | I'd like to see you on my screen
  don't be shy, come out | I'm bored, come play with me | come play with me | wanna play | do you want to play with me | come out and say hello
  come out here | get over here | come over here | come hang out with me | keep me company | come sit on my desktop | walk around on my screen
  dance on my desktop | get on the screen Bob | get onto my screen and jump around | come onto my screen | get on the desktop | jump on my screen
  jump onto the screen | hop on my screen | come out come out wherever you are | come out anyway | come out on the other screen | do a backflip for me
  dance for me | play hide and seek with me | chase my mouse | sit on this window | sit on the taskbar | do a trick | show me your moves
  let's play hide and seek | wake up and come out of the bar | Could you get out of the taskbar, and jump around, please?
  i want you to jump around and get on my screen | jump around and get on my screen | leave the taskbar | come out of the past bar
  come out of the test bar and jump around my scream | chump around my screen | bring yourself out of the taskbar | get your butt out here
  can you come out of the taskbar? I want to see you | would you mind coming out of the taskbar | could you come out for a bit | come out for a minute
  you can come out now | it's okay, you can come out | come out buddy | jump out | hop out here | come out of hiding | roam around my desktop
  play on my desktop | be my desktop pet | fly around the screen | get up on my screen | come down here | come down from there
  come join me on my screen | come out of there | Bob come out of the taskbar and play with me on the screen | let's have some fun, come out
  come out to play | come outside | make an appearance | come out even if a game is running | go out and play | go outside and play | come and play
  come over | free yourself from the taskbar | get out of that bar and dance | come out of the taskbar and do a backflip
  come out and sit on the taskbar | stop sitting in the taskbar | why are you hiding in the taskbar
  hey, get out of the taskbar and hop around my desktop, would you | Bob get out of that taskbar and come play
  could you hop out of the taskbar for me please | I would like you to come out of the taskbar and bounce around
  come out of the task bar and get on my screen | jump out onto my screen | get yourself out of the taskbar | Bob, jump out and run around
  come on, jump on my desktop | hey buddy come out and play on my screen | can Bob come out to play | please leave the bar and hop around my screen
  let's see you jump around the screen | go jump around on my screen | get off the taskbar and jump around | get up and jump around the screen
  climb out of there and dance | Bob I want you out of the taskbar | i want you on my screen | I want you jumping around on my screen
  move from the taskbar to my screen | move out of the taskbar | put yourself on my screen | come out of the taskbar bob and start jumping around
  start jumping around on my screen | come out and jump around the screen for a while | would you come out and play please | come say hello
  come out and say hi | come to my desktop | come up on my screen | come out for me | get out of the bar for a second | Bob come out come out
  come out from the taskbar | come off the taskbar | jump off the taskbar | get your little face out here | stop hiding in your bar and come out
  bob it's time to come out | you should come out of the taskbar | are you going to come out | aren't you coming out | come out of the desk bar
  come out of the tack bar | come out of a taskbar | come out of the taskbar and start moving around | wander around my desktop
  bounce around on the desktop for a bit | go play on my screen | let's play, come out | come live on my desktop | show up on my screen
  come out where I can see you | let me see you on the desktop | come out and entertain me | hop around on my screen like a frog
  come out and do something funny | Bob, come out of the taskbar and dance | come here bob | come here, I want to see you | jump onto my second screen | get on the other monitor | come to the left monitor
`);
const OTHER = list(`
  come out ahead | jump to page 3 | get on with it | take the window out of the taskbar | "come out and play" | “come out and play”
  play Come Out and Play by The Offspring | play come out come out wherever you are | Tell Sue to come out and play | never come out and play
  don't come out | come out and play tomorrow | open come out and play | type come out of the taskbar | Reminder: come out and play
  what does come out of the taskbar mean | when does the movie come out | when does the new iPhone come out | how did my test come out
  come out with a plan for the week | jump to the end of the document | jump to the top | jump ahead 30 seconds | jump back 10 seconds
  hop on a call with Sam | get on a call with Sam | get on YouTube | get on Chrome | get on my email | get out | get out of full screen
  come out of full screen | get out of this window | hide the taskbar | show the taskbar | move the taskbar to the left | unpin Word from the taskbar
  show the desktop | go to the desktop | go to my desktop | clean up my desktop | what's on my screen | put a timer on my screen
  put a clock on my desktop | flip a coin | roll a dice | spin the wheel | play some music | play a game | play | play the video on my screen
  play it on my desktop | dance music please | play dance music | find a dance class | go home | go home page | go back | come back to this later
  come back | where are you | again | keep going | higher | sit | sleep | go to sleep | run | run the script | run it on my desktop | jump | bounce
  dance | backflip | wave | move over | stop | come out and open Edge | jump out of the bar and open a file | come here often is a pick up line
  come to the meeting at 3 | get here by 5 | write that I come out of the bar at 9 | search for bars to come out of | get the window out of the taskbar
  bring Word to the front | get on the train | play around with the settings | jump around the code | walk me through this | show me your settings
  show me what you can do | let me see the desktop | let me see your settings | let me see | I want to see you do my homework
  I want to see the taskbar | stop hiding the taskbar | stop hiding my icons | do something about this error | entertain me with a story
  tell me a joke | I'm bored | hop to it | what can you do | let's play some music | let's play chess | play hide and seek by Imogen Heap
  do a spell check | do a flip chart | do a search | jump over the lazy dog | the quick brown fox jumps over the lazy dog | get off the phone
  come out on top | get out of my email | leave the meeting | exit the app | Bob is hiding in the taskbar | he came out of the bar at midnight
  open the taskbar settings | drag the file out of the box | get out of the document | come out as gay | wake up | wake me up at 7 | get up at 7
  come out with me on Friday | what time does the store come out | send Anna a message saying come out and play | the book comes out in March
  I want you to jump to the next slide | I want to see you later | can you play the next song | get out of this folder | jump to line 40
  play around the world by daft punk | get on with the report | come up with a name for my cat | come up with ideas | hop to the next tab
  move the window to my other screen | put the browser on my screen | show my desktop | show me the desktop | run the script on my desktop
  run around errands list | walk me around the settings | dance playlist | start dancing queen | play dancing on my own | spin up a server
  roll back the last change | flip the image | flip this picture | bounce the email back | get out of here is a song by whom | stop playing
  stop the music | sit tight | wave file to mp3 | peek at my calendar | sneak peek of the new phone | come and get it by Selena Gomez
  let me see my desktop files | leave the bar chart as it is | move the bar chart out of the way | get rid of the taskbar | hide yourself | hide Bob
  show my screen to Sam | jump on the call | jump in the zoom call | jump on zoom | race results | chase bank login | turn off the screen
  bring up my bank statement
`);
// What he is to do when he is out, right after another move of his
const MOVES = Object.entries({
  flip: 'do a backflip | backflip | another backflip | flip again',
  jump: 'jump',
  high: 'jump higher | higher | even higher | as high as you can',
  spin: 'spin | spin around | do a spin',
  dance: 'dance | do a little dance for me | keep dancing',
  roll: 'roll over | roll across the screen | roll',
  seek: 'hide and seek | let’s play hide and seek | hide | go hide',
  chase: 'chase the pointer | chase my cursor | catch my mouse | follow my mouse',
  perch: 'sit on this window | sit on Chrome | sit on top of the browser',
  side: 'jump down | climb up | go to the left | go to the right side | go to the top | go to the top right corner | to the bottom left | go to the middle of the screen | top right corner',
  monitor: 'go to the other monitor | go to my second screen | jump to the other screen | go over to the left monitor',
  race: 'race across the screen | run across | run as fast as you can',
  wave: 'wave | wave at me | say hi',
  bow: 'bow | take a bow',
  sleep: 'sleep | take a nap',
  funny: 'do something funny | make me laugh | surprise me | do a trick',
  more: 'keep going | again | do it again | one more | more',
  calm: 'calm down | settle down | relax | stop jumping',
  sit: 'sit down | stay there | stay',
  aside: 'move | you’re in the way | get out of the way | move over | scoot over',
  here: 'come here | come over here | come to this screen',
  home: 'go home | go back to the taskbar | get back in your bar | go away | go back in | that’s enough, go home | back to your bar please | hop back into the taskbar | you can go home now',
  bounce: 'bounce around',
  wild: 'go crazy | go wild',
  peek: 'peekaboo | play peekaboo | look out from behind the window',
  park: 'sit on the taskbar',
  roam: 'roam around | walk around | explore',
}).flatMap(([what, said]) => list(said).map((s) => [s, what]));
// Said to somebody who is out on the screen, and all the same about something else
const ELSE = list(`
  play | stop | go back | slow down | again | more | next | open Chrome | jump to page 3 | turn it up | higher | bigger | what time is it | move
  sit down with Anna at 3 | go home page | scroll down | left | top | flip a coin | spin the wheel | roll a dice | dance music | follow Anna
  catch me up | hide this window | go to sleep | wake me up at 7 | go to the next tab | go to the top | go to the bottom of the page
  move this to the other monitor | run it | stay on this page | calm music | relaxing music | send it to the other one | how high is the Eiffel tower
`);

test(`${COME.length} ways to ask him out, and ${OTHER.length} sentences that are about something else`, () => {
  assert.ok(COME.length >= 160 && OTHER.length >= 160);
  // He comes out for a move as well: "do a backflip for me"
  assert.deepEqual(COME.filter((s) => !wish(s)), []);
  assert.deepEqual(OTHER.filter((s) => wish(s)), []);
});

test('politeness, small talk, capitals and signs around it change nothing', () => {
  for (const s of ['come out of the taskbar', 'jump around on my screen', 'come out and play', 'get on my screen']) {
    for (const said of [`Hey Bob, ${s}!`, `Um, could you please ${s}?`, `Okay so ${s} for me, please.`, `${s.toUpperCase()}!!!`, `I’d like you to ${s} right now`, `Bob… ${s}, would you?`, `I'm bored. ${s}. Thanks!`]) {
      assert.ok(wish(said), said);
    }
    for (const said of [`“${s}”`, `"${s}"`, `what does ${s} mean?`, `don't ${s}`, `never ${s}`, `${s} tomorrow at nine`, `tell Anna to ${s}`, `write ${s}`, `remind me to ${s}`, `if I say ${s} then open Word`, `play ${s} by The Offspring`, `search for ${s}`]) {
      assert.equal(wish(said), null, said);
    }
  }
  for (const nothing of ['', '   ', '...', null, undefined, 7, {}, 'x'.repeat(5000), 'come out '.repeat(400)]) assert.equal(wish(nothing), null);
});

test('what he is to do out there comes along with it, in its order', () => {
  const moves = (s, about) => wish(s, about)?.moves.map((m) => m.what);
  assert.deepEqual(moves('Come out of the taskbar and do a backflip, then dance'), ['flip', 'dance']);
  assert.deepEqual(moves('Do a backflip and then take a bow', { out: true }), ['flip', 'bow']);
  assert.deepEqual(wish('come out on the other screen'), { come: true, moves: [], anyway: false, where: 'other' });
  assert.equal(wish('come out anyway').anyway, true);
  assert.equal(wish('come out even if a game is running').anyway, true);
  assert.equal(wish('I don’t care', { refused: true }).anyway, true);
  assert.equal(wish('I don’t care'), null, 'only as an answer to his no');
  assert.deepEqual(wish('sit on Chrome', { out: true }).moves, [{ what: 'perch', name: 'chrome' }]);
  assert.deepEqual(wish('go to the top right corner', { out: true }).moves, [{ what: 'side', where: 'top right' }]);
  assert.deepEqual(wish('wake up', { out: true, napping: true }).moves, [{ what: 'wake' }]);
});

test('while he is out he understands his moves, short ones only right after another, and leaves the rest alone', () => {
  for (const [s, what] of MOVES) assert.equal(wish(s, { out: true, near: true, sent: true })?.moves[0]?.what, what, s);
  // Which way to go is about a page or a list, unless he has just been told where to be.
  for (const s of ['go to the top', 'left', 'up a bit', 'go to the next one', 'to the bottom left', 'move to the right', 'go to the first one']) {
    assert.equal(wish(s, { out: true, near: true }), null, s);
    assert.ok(wish(s, { out: true, near: true, sent: true }), s);
  }
  for (const s of ELSE) assert.equal(wish(s, { out: true }), null, s);
});

test('the thousands of sentences that Bob’s other parts are tested with stay theirs', () => {
  const dir = require('node:path').join(__dirname, 'corpus'), said = new Set();
  const walk = (v) => { if (typeof v === 'string') said.add(v.replace(/^(?:\[[^\]]*\] ?)+/, '')); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  for (const f of require('node:fs').readdirSync(dir).filter((n) => !/\.(?:jsonl|txt)$/.test(n))) walk(require(require('node:path').join(dir, f)));
  assert.ok(said.size > 7000);
  // These two are his: the lists have them as something that is nobody else’s.
  assert.deepEqual([...said].filter((s) => wish(s)), ['Hide and seek', 'show yourself']);
  assert.ok([...said].filter((s) => wish(s, { out: true })).length < 20);
});

test('it is understood in a moment, for it runs on every word that is being said', () => {
  const said = [...COME, ...OTHER, 'could you please maybe come on just go on and then please '.repeat(3), 'jump and '.repeat(20)];
  for (const s of said) wish(s, { out: true, near: true }); // warm
  const from = process.cpuUsage().user;
  for (let i = 0; i < 5; i++) for (const s of said) wish(s, { out: true, near: true });
  const each = (process.cpuUsage().user - from) / 1000 / (5 * said.length);
  assert.ok(each < 1, `${each} ms each`);
  assert.equal(clauses('a, b, c, d, e, f, g, h, i, j'), null, 'a list is no wish');
});

test('“again” and “higher” are his only for a while, and not when something else was asked in between', () => {
  const b = rig();
  b.settled();
  assert.equal(b.talk.play.match('higher'), null);
  b.request('Jump');
  b.clock.pass(3000);
  assert.ok(b.talk.play.match('higher'));
  b.talk.emit('asked', 'what time is it', { spoken: true });
  assert.equal(b.talk.play.match('higher'), null);
  b.request('Jump');
  b.clock.pass(40000);
  assert.equal(b.talk.play.match('again'), null);
  b.request('Jump');
  b.talk.emit('state', { state: 'acting' });
  assert.equal(b.talk.play.match('again'), null, 'while he works that is about the work');
  b.talk.emit('state', { state: 'ready' });
  b.clock.pass(500);
  b.request('Do a backflip');
  assert.equal(b.talk.play.match('left'), null);
  b.request('Go to the right side');
  assert.ok(b.talk.play.match('left'));
  b.quit();
});
