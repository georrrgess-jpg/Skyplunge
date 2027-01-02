'use strict';
// The neighbour of what they asked for is not pressed, and a piece of the wish that nothing he did speaks of gets a second look.
// Both must keep quiet where all is in order: each false alarm costs a turn.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { near } = require('../src/main/steps/beside');
const { traceless } = require('../src/main/traces');
const { unsaid } = require('../src/main/asked');
const { scene } = require('./steady-scene');

const did = (...lines) => ({ entries: lines.map((line) => ({ op: line.split(' ')[0], line })), text: () => lines.join('\n') });
const row = (n, does) => ['row', n, { does }], page = (text, items) => ({ title: 'Look', exe: 'look', id: 8, text, items });

test('what is only like what they said is told from it', () => {
  for (const [name, wish, said] of [
    ['Misty Lane', 'set the wallpaper to Misty Lake', 'misty lake'], ['Kestrel Books: a new novel', 'archive the three mails from Kestrel Bank', 'kestrel bank'], ['New Playlist 6', 'rename New Playlist 7 to Rainy Sundays', 'new playlist 7'],
    ['3 months', 'a permit from November 1 for six months', '6 months'], ['Jupiter', 'book the Juniper room for tomorrow at two', 'juniper'], ['Thursday', 'piano lesson on Tuesday at 5', 'tuesday'],
  ]) assert.equal(near(name, wish)?.said, said, name);
});

test('and what is not is let through', () => {
  for (const [name, wish] of [
    ['Misty Lake', 'set the wallpaper to Misty Lake'], ['Thursday', 'move it from Tuesday to Thursday'], ['Wednesday', 'the day after Tuesday'], ['4 PM', 'lunch at 3 PM'], ['Photos', 'open the photo of the lake'],
    ['Fri 3:20 PM', 'to Thursday afternoon, after three'], ['Next', 'fill in the form'], ['Save changes', 'change my name to Sam'], ['Settings', 'turn on dark mode'], ['Monday', 'show me the weather'],
    ['May 8', 'book a room for three nights from May 5'],
    ['Monday', 'a room from Friday for 3 nights'],
  ]) assert.equal(near(name, wish), null, name);
});

test('the wrong one of two is held back once, and only where the right one is there', async () => {
  const task = (names) => ({ ask: 'set the wallpaper to Misty Lake', start: 'p', state: {}, screens: { p: (d) => page(`Wallpaper\nShown: ${d.s.w || 'City'}`, names.map((n) => row(n, (x) => ((x.s.w = n), x.version++)))) } });
  const a = await scene(task(['City', 'Misty Lane', 'Misty Lake']), ['press Misty Lane', 'press Misty Lake', 'done It is Misty Lake now.']);
  assert.match(a.told[1], /“Misty Lane” was not pressed: they said “misty lake”, and “Misty Lake” is there too/);
  assert.equal(a.d.s.w, 'Misty Lake');
  const b = await scene(task(['City', 'Misty Lane', 'Misty Lake']), ['press Misty Lane', 'press Misty Lane', 'done.']);
  assert.equal(b.d.s.w, 'Misty Lane', 'who means it gets it');
  const c = await scene(task(['City', 'Misty Lane']), ['press Misty Lane', 'done.']);
  assert.equal(c.d.s.w, 'Misty Lane');
});

test('the same button for something they did not name is held back while one that they named is still to come', async () => {
  const names = ['Chatter', 'Family', 'Newsfeed', 'Newsletter'], task = (ask) => ({ ask, start: 'p', state: { m: [] }, screens: { p: (d) => page(`Muted: ${d.s.m.join(', ') || 'none'}`, names.map((n) => ['button', `${d.s.m.includes(n) ? 'Unmute' : 'Mute'} ${n}`, { does: (x) => (x.s.m.push(n), x.version++) }])) } });
  const r = await scene(task('mute Chatter and Newsfeed but not Family'), ['press Mute Chatter\npress Mute Newsletter', 'press Mute Newsfeed', 'done They are muted.']);
  assert.match(r.told[1], /“Mute Newsletter” was not pressed: they said “newsfeed”, and “Mute Newsfeed” is there too/);
  assert.deepEqual(r.d.s.m, ['Chatter', 'Newsfeed']);
  const all = await scene(task('mute all of them but Family'), ['press Mute Chatter\npress Mute Newsletter\npress Mute Newsfeed', 'done They are muted.']);
  assert.equal(all.d.s.m.length, 3);
});

test('words behind the box do not prove that the box has sent anything', async () => {
  const r = await scene({ ask: 'ask for Friday off', start: 'p', state: {}, screens: {
    p: (d) => page(`Time off\n10 days left${d.s.sent ? '\nFriday: waiting' : ''}`, [['button', 'New request', { does: (x) => x.show('b') }]]),
    b: () => ({ box: true, title: 'New request', text: 'New request', items: [['field', 'When', {}], ['button', 'Cancel', { does: (d) => d.close() }], ['button', 'Send request', { ms: 1900, does: (d) => ((d.s.sent = true), d.close()) }]] }),
  } }, ['press New request\nexpect Cancel\nset When: Friday\npress Send request\nexpect days left', 'done It is asked for.']);
  assert.doesNotMatch(r.told[1], /Nothing on the screen has changed|probably did nothing/);
  assert.equal(r.states?.at?.(-1) && r.d.s.sent, true);
});

test('a piece without a trace is found, and one that shows is not', () => {
  for (const [wish, lines, out] of [
    ['set it to 17 degrees at night and 21 in the day', ['press Schedule', 'set Night temperature: 17', 'press Done'], ['21 in the day']],
    ['stop the mails about events and offers but keep the monthly letter', ['set Events: off', 'press Save'], ['offers']],
    ['move 60 from Holidays to Bike and lock the Rent pot', ['set Amount: 60', 'set Into: Bike', 'press Lock Rent'], []],
    ['buy milk and eggs', ['set Search: milk', 'press Add', 'set Search: eggs', 'press Add'], []],
    ['write to Sam that I am late and will bring wine', ['write Hi Sam, I am late and will bring some wine'], []],
    ['turn it up', ['key volumeup'], []],
    ['find a pancake recipe and play it', ['open videos.example/search?q=pancake+recipe', 'press Fluffy pancakes'], []],
    ['fill in the form with the name Sam Reed, the town Ottawa and go to the next page', ['set Name: Sam Reed', 'set Town: Ottawa', 'press Next'], []],
    ['delete Omar Bell and Tess Crane from my contacts', ['press Omar Bell', 'confirm Delete Omar Bell and Tess Crane?', 'press Delete contact'], ['Tess Crane from my contacts']],
    ['pick seat 12A and a vegetarian meal for my train', ['press Seat 12A', 'press Next: meals'], ['a vegetarian meal for my train']],
    ['turn off the sounds and set the text size to large', ['set Sounds: off'], ['set the text size to large']],
    ['archive the three mails from the bank', ['press Bank: terms', 'press Archive'], ['archive the three']],
    ['archive the three mails from the bank', ['press Bank: terms', 'press Archive', 'press Bank: card', 'press Archive', 'press Bank: letter', 'press Archive'], []],
    ['archive the three mails from the bank', ['key ctrl+a', 'press Archive'], []],
  ]) assert.deepEqual(traceless(wish, did(...lines)), out, wish);
});

test('a second amount and a format that were forgotten are named', () => {
  assert.deepEqual(unsaid('set the thermostat to 17 degrees at night and 21 in the day', did('set Night: 17'), 'It is 17 and 21 now.'), ['21']);
  assert.deepEqual(unsaid('set the thermostat to 17 degrees at night and 21 in the day', did('set Night: 17', 'set Day: 21'), 'Done.'), []);
  assert.deepEqual(unsaid('save this drawing as Floor plan v3 as a PNG', did('set File name: Floor plan v3', 'press Export'), 'Saved.'), ['PNG']);
  assert.deepEqual(unsaid('save this drawing as Floor plan v3 as a PNG', did('set Format: PNG', 'press Export'), 'Saved.'), []);
  assert.deepEqual(unsaid('change the volume to 30 and the brightness to 60', did('set Volume: 30', 'set Brightness: 60'), 'Done.'), []);
});

test('a box that was filled in and closed is no failure, and he sees the page behind it anew', async () => {
  const task = { ask: 'set the day temperature to 21', start: 'p', state: { day: '20' }, screens: {
    p: (d) => page(`Warmly\nDay ${d.s.day}`, [['button', 'Schedule', { does: (x) => x.show('b') }]]),
    b: () => ({ box: true, title: 'Schedule', text: 'Schedule', items: [['field', 'Day temperature', {}], ['button', 'Done', { does: (d) => ((d.s.day = d.values['b/Day temperature']), d.close()) }]] }),
  } };
  const r = await scene(task, ['press Schedule\nexpect Schedule\nset Day temperature: 21\npress Done', 'done It is 21 now.']);
  assert.doesNotMatch(r.told[1], /probably did nothing/);
  assert.ok(r.pictures[1].length, 'with a picture');
});

test('a button or a key that is called otherwise than they said is a trace all the same, and of one piece only', () => {
  const trail = (...l) => ({ entries: l.map((line) => ({ op: line.split(' ')[0], line })), acts: l.length, mixed: false });
  for (const [wish, ...did] of [
    ['tick the box and press next', 'click 420 510 | I agree', 'click 860 610 | Next'], ['close the popup and open the second order', 'click 900 120 | No thanks', 'click 500 420 | Order 1042'],
    ['accept the cookies and scroll down', 'click 700 800 | Allow all', 'scroll down 5'], ['go to the next page and pick the blue one', 'click 900 700 | Next', 'click 300 400 | Blue, medium'],
    ['turn on dark mode and close the settings', 'press Dark', 'press Close'], ['delete the last line and add a new one', 'key shift+home', 'key delete', 'key enter'], ['save it and print it', 'key ctrl+s', 'key ctrl+p'],
  ]) assert.deepEqual(traceless(wish, trail(...did)), [], wish);
  for (const [wish, left, ...did] of [
    ['accept the cookies and close the popup', 'close the popup', 'click 700 800 | Allow all', 'scroll down 5'],
    ['tick the box and press next', 'tick the box', 'click 860 610 | Next'], ['turn on dark mode and close the settings', 'turn on dark mode', 'press Light', 'press Close'],
    ['save it and print it', 'print it', 'key ctrl+s'], ['add a new line and delete the last one', 'delete the last one', 'key enter'], ['pick the blue one and go to the next page', 'pick the blue one', 'click 300 400 | Red, medium', 'click 9 9 | Next'],
  ]) assert.deepEqual(traceless(wish, trail(...did)), [left], wish);
});

test('a small form in their own words gets no second look, one that goes out or says something else does', () => {
  const check = require('../src/main/check'), wish = 'put Sam Reed in the name box and Ottawa in the town box';
  const job = (lines, more) => ({ trail: { entries: lines.map((line) => ({ op: line.split(' ')[0], line })), acts: lines.length, mixed: false }, wish, made: [], objections: new Set(), done: 1, ...more });
  const right = ['press Name', 'type Sam Reed', 'key tab', 'type Ottawa'];
  assert.ok(!check.worth(job(right), 'long'));
  assert.ok(!check.worth(job(['press Name', 'set Name: Sam Reed', 'key tab', 'set Town: Ottawa']), 'long'));
  for (const no of [job(['press Name', 'type Sam Reed', 'key tab', 'type Ottowa']), job(['press Name', 'type Ottawa', 'key tab', 'type Sam Reed']), job([...right, 'press Submit']), job(right, { stuck: 1 }), job(right, { wish: `${wish} and submit it` })]) assert.ok(check.worth(no, 'long'));
});
