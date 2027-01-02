'use strict';
// Short forms that missed by one word: the thing and its state without a verb, "that" for "it", a tail that says nothing, one
// verb for a folder and a program. General rules in src/main/plainer.js, and "is it open" in src/main/handy/phrases.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');
const { wish: music } = require('../src/main/music/phrases');

test('they are read as what somebody here knows', async (t) => {
  const { b } = await someone(t);
  for (const [say, is] of [
    ['dark mode on', 'turn on dark mode'], ['the sound off', 'turn off the sound'], ['mute that', 'mute'], ['mute this', 'mute'], ['how much battery is left on this thing', 'how much battery is left'], ['lock this thing', 'lock this computer'],
    ['wake me at 7 but only on weekdays', 'wake me at 7 on weekdays'], ['play something funky', 'play some funky music'], ['play something jazzy', 'play some jazzy music'], ['play something chill', 'play something chill'], ['okay so I gotta call the dentist tomorrow morning don’t let me forget', 'remind me to call the dentist tomorrow morning'], ['reminder for Wednesday at 10 to email the landlord', 'remind me on Wednesday at 10 to email the landlord'], ['open my latest download', 'open my latest download'],
  ]) assert.equal(b.talk.reading(say).text, is, say);
  // How music is to feel is understood as it stands since Bob 10, and it is the same wish.
  assert.deepEqual(music('play something chill'), music('play some chill music'));
  assert.deepEqual(b.talk.reading('open my downloads folder and the calculator').parts, ['open my downloads folder', 'open calculator']);
});

test('and what only looks like one is left alone', async (t) => {
  const { b } = await someone(t);
  for (const say of ['lights off', 'hands off', 'carry on', 'the show is on', 'play something else', 'play something I like', 'is the library open', 'is Target open']) {
    const r = b.talk.reading(say);
    assert.ok(!r.parts && (r.text === say || !b.talk.knows(r.text)), `${say} -> ${r.text}`);
  }
});

test('whether a program is open is told from the windows, also while he works', async (t) => {
  const x = await someone(t, { windows: ['Letter - Word', 'Offer - Word', 'Inbox - Google Chrome'] });
  assert.match((await x.turn('is Chrome still open')).said, /^Yes, Google Chrome is open/);
  assert.match((await x.turn('is Word open')).said, /Yes, with 2 windows: “Letter” and “Offer”/);
  assert.match((await x.turn('is Spotify still open')).said, /No, I see no window of Spotify/);
  assert.equal((await x.turn('is the library open')).where === 'here', false);
});
