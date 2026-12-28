'use strict';
// Text goes into the field that was meant, or nowhere: the browser's address bar, the box of "find on this page", the
// search box of the site and the box of a form are told apart before the first letter and all the while he types.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { browser, EDIT, PAGE } = require('./browser-rig');
const { sleep } = require('./rig');
const { desk, el } = require('./aim-rig');
const { pretend } = require('./pretend-uia');
const { typeInto } = require('../src/main/typing');
const { zoneOf, wished, keyed } = require('../src/main/meant-field');
const { placeIn } = require('../src/main/own-search');

const typedInto = (b) => ({ bar: b.bar.value, find: b.find.value, search: b.box('Search')?.value });
const YOUTUBE = { title: 'YouTube', url: 'https://www.youtube.com/' };
const CHROME = { exe: 'chrome', title: 'YouTube - Google Chrome' };

test('the worker tells a box of the page from the browser’s own bar, whatever they are called', async (t) => {
  const b = await browser(t, [{ title: 'Shop', boxes: [{ name: 'Address and search bar', x: 500, y: 200 }, { name: 'Search', writes: true, type: 50003, x: 500, y: 300 }] }]);
  b.focusOn(b.bar);
  assert.equal(pretend.ask({ kind: 'focus', where: true }).inPage, false);
  assert.equal(zoneOf(await b.uia.focused({ where: true }), CHROME), 'address');
  b.focusOn(b.box('Address and search bar'));
  const fake = await b.uia.focused({ where: true });
  assert.deepEqual([fake.inPage, zoneOf(fake, CHROME)], [true, 'box'], 'a page can draw one of the same name');
  b.focusOn(b.box('Search'));
  const combo = await b.uia.focused({ where: true });
  assert.deepEqual([combo.type, combo.combo, zoneOf(combo, CHROME)], [EDIT, true, 'box'], 'a search box with suggestions is one to write in');
  b.focusOn(b.tab().page);
  assert.equal(zoneOf(await b.uia.focused({ where: true }), CHROME), 'page');
  assert.ok(!('inPage' in (await b.uia.focused())), 'nobody pays for it who does not ask');
});

test('a shortcut to the address bar that is swallowed or late does not put the address into the page', async (t) => {
  const late = await browser(t);
  late.focusOn(late.box('Search'));
  late.late = 60;
  await late.wish('go to the news', 'key ctrl+l', 'type example.com');
  assert.deepEqual([typedInto(late).search, late.bar.value], ['', 'example.com']);

  const deaf = await browser(t);
  deaf.focusOn(deaf.box('Search'));
  deaf.deaf.add('ctrl+l');
  await deaf.wish('go to the news', 'key ctrl+l', 'type example.com');
  assert.deepEqual([typedInto(deaf).search, deaf.bar.value], ['', 'example.com'], 'he goes there another way');

  const never = await browser(t);
  never.focusOn(never.box('Search'));
  ['ctrl+l', 'alt+d'].forEach((k) => never.deaf.add(k));
  assert.match(await never.wish('go to the news', 'key ctrl+l', 'type example.com\\n'), /the address bar has not taken the cursor, so nothing was typed/);
  assert.ok(!never.log.some((l) => /^type|enter/.test(l)), never.log.join());
});

test('a new tab counts once it is there: its bar is empty, that of the old page is not', async (t) => {
  const b = await browser(t);
  b.late = 80;
  b.focusOn(b.bar);
  await b.wish('open the news in a new tab', 'key ctrl+t', 'type example.com');
  assert.equal(b.strip.length, 2);
  assert.deepEqual([b.tab().title, b.bar.value], ['New Tab', 'example.com']);
  const deaf = await browser(t);
  deaf.focusOn(deaf.bar);
  deaf.deaf.add('ctrl+t');
  assert.match(await deaf.wish('open the news in a new tab', 'key ctrl+t', 'type example.com\\n'), /nothing was typed/);
  assert.ok(!deaf.log.some((l) => /^type|enter/.test(l)), 'the page that is open must not go');
});

test('“/” that the site did not take puts nothing into the address bar or the page', async (t) => {
  const b = await browser(t, ['Plain Site']);
  assert.match(await b.wish('get me the lamps', 'key /', 'type lamps\\n'), /search box.* has not taken the cursor|nothing was typed/);
  assert.ok(!b.log.some((l) => /^type/.test(l)), b.log.join());
});

test('“search” in front of a site with a box of its own means that box, and not the address bar', async (t) => {
  const b = await browser(t, [YOUTUBE]);
  const report = await b.wish('search for lofi beats and tell me which is the calmest', 'key ctrl+l', 'type lofi beats\\n');
  assert.deepEqual(b.went, [{ into: 'Search', text: 'lofi beats' }]);
  assert.equal(b.bar.value, b.tab().url);
  assert.match(report, /means the search box of YouTube here/);

  for (const [words, line, into] of [
    ['google lofi beats and tell me which is the calmest', 'type lofi beats\\n', 'Address and search bar'],
    ['go to example.com and tell me what it is about', 'type example.com\\n', 'Address and search bar'],
    ['search the web for lofi beats and tell me which is the calmest', 'type lofi beats\\n', 'Address and search bar'],
  ]) {
    const c = await browser(t, [YOUTUBE]);
    await c.wish(words, 'key ctrl+l', line);
    assert.equal(c.went[0]?.into, into, words);
  }
  const other = await browser(t, [{ title: 'YouTube', url: 'https://example.com/' }]);
  await other.wish('search for lofi beats and tell me which is the calmest', 'key ctrl+l', 'type lofi beats\\n');
  assert.equal(other.went[0]?.into, 'Address and search bar', 'a page that only calls itself so has no such box');
  const wrong = await browser(t, [YOUTUBE]);
  await wrong.wish('go to example.com and tell me what it is about', 'click 500 160 Search', 'type example.com\\n');
  assert.deepEqual(wrong.went, [{ into: 'Address and search bar', text: 'example.com' }], 'an address is not a search on the site');
});

test('what the wish says of a text is read from its own part of the sentence', () => {
  const said = (request, line) => wished({ request }, line);
  for (const [request, line, kind] of [
    ['search for lofi beats', 'lofi beats', 'site'], ['look for “red lamps” here', 'red lamps', 'site'], ['go to amazon and search for a kettle', 'kettle', 'site'],
    ['type hello in the search bar', 'hello', 'site'], ['type hello into the address bar', 'hello', 'address'], ['write hello in the url box', 'hello', 'address'],
    ['go to example.com and search for lamps', 'example.com', 'address'], ['find the word rent on this page', 'rent', 'find'], ['search this page for rent', 'rent', 'find'],
    ['google lofi beats', 'lofi beats', null], ['search the web for rain', 'rain', null], ['write a letter to Tom', 'Dear Tom', null], ['open a new tab and search for cats', 'cats', null],
    ['tell Ana that I found the lamp', 'I found the lamp', null],
  ]) assert.equal(said(request, line), kind, request);
});

test('the sites and programs with a box of their own are known by their window', () => {
  const at = (title, exe = 'chrome') => placeIn({ title: exe === 'chrome' ? `${title} - Google Chrome` : title, exe })?.key || null;
  for (const [title, key] of [
    ['YouTube', 'youtube'], ['(3) Lofi beats - YouTube', 'youtube'], ['YouTube - Google Search', 'google'], ['Amazon.ca: kettles', 'amazon'], ['Amazon rainforest - Wikipedia', 'wikipedia'],
    ['Inbox (4) - me@example.com - Gmail', 'gmail'], ['Plan - Google Docs', 'google docs'], ['Costs - Google Sheets', 'google docs'], ['My Drive - Google Drive', 'google drive'], ['Rome - Google Maps', 'google maps'],
    ['r/lamps - Reddit', 'reddit'], ['someone/thing: A thing · GitHub', 'github'], ['Home - Netflix', 'netflix'], ['Home / X', 'twitter'], ['A page about nothing', null], ['How YouTube began', null],
  ]) assert.equal(at(title), key, title);
  assert.equal(at('Spotify Premium', 'spotify'), 'spotify');
  assert.equal(at('Documents', 'explorer'), 'files');
  assert.equal(at('Program Manager', 'explorer'), null);
  assert.equal(at('Run', 'explorer'), null);
  assert.equal(placeIn({ title: 'YouTube - Google Chrome (Incognito)', exe: 'chrome' }), null);
});

test('a click that missed leaves the cursor in another box: it is clicked again, and else nothing is typed', async (t) => {
  const boxes = [{ name: 'Email', x: 300, y: 200 }, { name: 'City', x: 300, y: 300 }];
  const b = await browser(t, [{ title: 'Form', boxes }]);
  b.focusOn(b.box('Email'));
  await b.number();
  b.missed = 1;
  await b.wish('put Rome into the form', 'click 300 300 City', 'type Rome');
  assert.deepEqual([b.box('Email').value, b.box('City').value], ['', 'Rome']);

  const bar = await browser(t, [{ title: 'Form', boxes }]);
  bar.focusOn(bar.bar);
  bar.missed = 9;
  assert.match(await bar.wish('put Rome into the form', 'click 300 300 City', 'type Rome\\n'), /“City” has not taken the cursor \(the address bar has it\), so nothing was typed/);
  assert.deepEqual([bar.bar.value, bar.went], [bar.tab().url, []]);
});

test('a box that comes up with the click takes the text', async (t) => {
  const b = await browser(t, [{ title: 'Trips', boxes: [{ name: 'Where to?', x: 300, y: 200 }] }]);
  const big = { type: EDIT, name: 'Search places', value: '', x: 600, y: 400, w: 500, h: 40, in: b.tab().page };
  b.box('Where to?').onClick = () => (b.tab().boxes.push(big), b.draw(big));
  await b.wish('plan a trip to Rome', 'click 300 200 Where to?', 'type Rome');
  assert.equal(big.value, 'Rome');
});

test('when the cursor is taken away half way the typing stops, his letters come out again and the rest goes where it belongs', async (t) => {
  const text = 'a letter about the weather in the mountains and what to wear there';
  const b = await browser(t, [{ title: 'Notes', boxes: [{ name: 'Message', x: 300, y: 300, w: 400 }, { name: 'Title', x: 300, y: 200, value: 'Trip' }] }]);
  b.took = { focus: 2 };
  b.steals = { after: 24, run: () => b.focusOn(b.box('Title')) };
  await b.wish('write it down', 'click 300 300 Message', `type ${text}`);
  assert.deepEqual([b.box('Title').value, b.box('Message').value], ['Trip', text]);

  // Into the browser's own bar, where Enter would have sent it to a search machine.
  const s = await browser(t, [{ title: 'Notes', boxes: [{ name: 'Message', x: 300, y: 300, w: 400 }] }]);
  s.steals = { after: 24, run: () => s.focusOn(s.bar) };
  await s.wish('write it down', 'click 300 300 Message', `type ${text}\\n`);
  assert.deepEqual(s.went, [{ into: 'Message', text }]);
  assert.equal(s.bar.value, s.tab().url, 'the address of the page is back');
});

test('in a busy browser as well: whatever moment the cursor goes to the address bar in, all of the text is in the page and the address is back', async (t) => {
  const text = ' and a second line that is a good deal longer than the first one was', URL = 'https://garden.example.com/';
  let n = 0;
  const rnd = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff), n / 0x7fffffff);
  for (let round = 0; round < 15; round++) {
    n = 7919 * (round + 1);
    // A quick one, one that takes its time for each letter, and one that hardly answers at all once the list opens.
    const lag = [() => 0, () => rnd() * 30, () => (rnd() < 0.2 ? 140 : 2)][round % 3], answer = [() => 1, () => rnd() * 20, () => (rnd() < 0.2 ? 400 : 5)][round % 3];
    const b = await browser(t, [{ title: 'Garden', url: URL, boxes: [{ name: 'Search products', x: 300, y: 190, w: 320 }, { name: 'Notes', x: 300, y: 260, w: 320, value: 'a line' }] }]);
    b.focusOn(b.box('Notes'));
    b.agent.touchdown(b.box('Notes'));
    b.agent.pressed = { how: 'click', at: Date.now(), hit: b.box('Notes') };
    b.real({ lag, answer });
    const jump = () => { b.at0 = b.box('Notes').value.length; b.focusOn(b.bar); };
    if (round % 2) b.steals = { after: 1 + Math.floor(rnd() * 60), run: jump };
    else setTimeout(jump, 3 + rnd() * 120);
    const notes = [];
    const most = [];
    const spy = setInterval(() => b.bar.typed && most.push(b.bar.value.length), 1);
    await typeInto(b.agent, text, { signal: new AbortController().signal, notes }).catch((e) => assert.fail(`${e.message}; round ${round}, after ${b.at0}: ${b.log.join(' | ')}; ${b.box('Notes').value}; ${b.bar.value}`));
    await b.quiet();
    clearInterval(spy);
    const how = `round ${round}, the cursor went after ${b.at0}: ${b.log.join(' | ')}; the bar has ${b.bar.value}; ${notes.join(' ')}`;
    assert.equal(b.box('Notes').value, `a line${text}`, how);
    assert.equal(b.bar.value, URL, how);
    assert.equal(b.lost, undefined, how);
    assert.equal(b.stray, undefined, `Escape is not for the page; ${how}`);
    assert.ok(Math.max(0, ...most) <= 8, `${Math.max(0, ...most)} letters were seen in the wrong bar; ${how}`);
  }
});

/** A page with a box that has the cursor, in a browser that answers every look before it takes the letters that wait for it. */
async function first(t, { value = 'a line', lag = () => 0, answer = () => 2, ...box } = {}) {
  const b = await browser(t, [{ title: 'Garden', url: 'https://garden.example.com/', boxes: [{ name: 'Search products', x: 300, y: 190, w: 320 }, { name: 'Notes', x: 300, y: 260, w: 320, value, ...box }] }]);
  const notes = b.box('Notes');
  b.focusOn(notes);
  b.agent.touchdown(notes);
  b.agent.pressed = { how: 'click', at: Date.now(), hit: notes };
  b.real({ first: true, lag, answer });
  let most = 0;
  const spy = setInterval(() => b.bar.typed && (most = Math.max(most, b.bar.value.length)), 1);
  t.after(() => clearInterval(spy));
  b.jumps = (ms) => setTimeout(() => b.after(() => { b.at0 = (notes.got ?? notes.value).length; b.focusOn(b.bar); }), ms);
  b.types = async (text) => {
    b.notes = [];
    b.error = '';
    await typeInto(b.agent, text, { signal: new AbortController().signal, notes: b.notes }).catch((e) => (b.error = e.message));
    await b.quiet();
    await sleep(20);
    return { has: notes.got ?? notes.value, bar: b.bar.value, most, said: `${b.error} ${b.notes.join(' ')}`, how: `the cursor went after ${b.at0}: ${b.log.join(' | ')}; ${b.error} ${b.notes.join(' ')}` };
  };
  return b;
}
const LINE = ' and a second line that is a good deal longer than the first one was', HOME = 'https://garden.example.com/';

test('a browser that says the cursor is in the box while ctrl+l waits behind the letters gets few of them at once, so few go astray, and they come out again', async (t) => {
  let n = 0;
  const rnd = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff), n / 0x7fffffff);
  for (const [round, ms] of [110, 5, 30, 60, 160, 90, 45, 130, 20, 75].entries()) {
    n = 104729 * (round + 1);
    const b = await first(t, { lag: round % 2 ? () => rnd() * 60 : () => 30 });
    b.jumps(ms);
    const { has, bar, most, said, how } = await b.types(LINE);
    assert.deepEqual([has, bar], [`a line${LINE}`, HOME], `${ms} ms; ${how}`);
    assert.ok(most <= 16, `${most} letters were seen in the bar after ${ms} ms; ${how}`);
    if (most) assert.match(said, /The cursor left “Notes” half way/, how);
    assert.equal(b.stray, undefined, how);
  }
});

test('the cursor goes to the address bar just as a text is complete, or right after it: the next one goes on in the box all the same', async (t) => {
  const one = ' the first half of it', two = ' and here is the other half', rest = { lag: () => 4 };
  for (const [name, jump] of [
    ['with the last letters', (b) => (b.steals = { after: one.length - 1, run: () => b.focusOn(b.bar) })],
    ['behind the last letter', (b) => (b.steals = { after: one.length, run: () => b.focusOn(b.bar) })],
    ['after it had been looked at', null],
  ]) {
    const b = await first(t, rest);
    jump?.(b);
    const a = await b.types(one);
    if (!jump) b.focusOn(b.bar);
    assert.equal(b.error, '', `${name}; ${a.how}`);
    const { has, bar, how } = await b.types(two);
    assert.deepEqual([has, bar], [`a line${one}${two}`, HOME], `${name}; ${how}`);
    assert.equal(b.bar.typed || '', '', name);
  }
  // Where he has gone himself is another matter.
  const b = await first(t, rest);
  await b.types(one);
  b.focusOn(b.bar);
  keyed(b.agent, ['ctrl', 'l']);
  await b.types('garden.example.com/roses');
  assert.equal(b.box('Notes').got ?? b.box('Notes').value, `a line${one}`);
});

test('a browser that takes nothing for half a second while the cursor is on its way to the address bar does not get all the rest there, unseen', async (t) => {
  // What stood there was marked, as before “write this instead”. That it still stands there says that nothing has come, and not that the box is mute.
  for (const held of [450, 700]) {
    const b = await first(t, { value: 'what stood there before', lag: () => 3 });
    await b.agent.input.combo(['ctrl', 'a']);
    require('../src/main/meant-field').keyed(b.agent, ['ctrl', 'a']);
    b.after(() => sleep(held));
    b.jumps(110);
    const { has, bar, most, said, how } = await b.types(LINE.trim());
    assert.deepEqual([has, bar], [LINE.trim(), HOME], how);
    assert.ok(most <= 16, `${most} letters were seen in the bar; ${how}`);
    assert.match(said, /The cursor left “Notes” half way/, how);
  }
});

test('in a box that shows nothing of what it gets he looks once more at the end, and says when it went wrong and when nobody can tell', async (t) => {
  const b = await first(t, { value: '', mute: true, lag: () => 15 });
  let r = await b.types('one two three four five');
  assert.equal(r.has, 'one two three four five', r.how);
  assert.match(r.said, /“Notes” does not show what was typed\. Check/);
  const from = Date.now();
  r = await b.types('six seven eight nine ten');
  assert.equal(r.has, 'one two three four fivesix seven eight nine ten', r.how);
  assert.equal(r.said.trim(), '', 'once is enough');
  const took = Date.now() - from;
  b.jumps(1);
  r = await b.types(' eleven twelve thirteen fourteen fifteen');
  assert.equal(r.bar, HOME, r.how);
  const [, rest] = /address bar|elsewhere/.test(r.said) && /“(.+)” was not typed/.exec(r.said) || [];
  assert.ok(rest, r.how);
  assert.equal(r.has + rest, `one two three four fivesix seven eight nine ten eleven twelve thirteen fourteen fifteen`, r.how);
  assert.ok(took < 3000, `${took} ms`);
});

test('a box that stops telling what is in it is no sign that all went well', async (t) => {
  const b = await first(t, { value: '' }), { ask } = b.uia, notes = b.box('Notes');
  b.uia.ask = async (m, patience) => ((r) => (r && notes.value.length > 8 && 'value' in r ? { ...r, value: null } : r))(await ask(m, patience));
  const { said, how } = await b.types('one two three');
  assert.match(said, /“Notes” does not tell what is in it now\. Check/, how);
});

test('they go to the address bar themselves: his letters do not stay there, and what they have typed does', async (t) => {
  for (const theirs of ['', 'news']) {
    const b = await first(t, { lag: () => 10 });
    setTimeout(() => b.after(() => {
      b.focusOn(b.bar);
      b.input.lastUserAt = Date.now() + 1;
    }), 60);
    // By the time that he notices there are letters of theirs behind his.
    if (theirs) b.after(() => 0), setTimeout(() => b.after(() => (b.bar.value += theirs)), 200);
    const { bar, most, said, how } = await b.types(LINE);
    assert.ok(most <= 16 + theirs.length, `${most}; ${how}`);
    assert.match(said, /look before going on/, how);
    if (theirs) assert.match(bar, /news$/, how);
    else assert.equal(bar, HOME, how);
  }
});

test('the same words once more: in a box that has them already he waits until the new ones are there', async (t) => {
  const b = await first(t, { value: 'bread and eggs', lag: () => 30 });
  let r = await b.types(' and eggs');
  assert.deepEqual([r.has, r.said.trim()], ['bread and eggs and eggs', ''], r.how);
  b.jumps(1);
  r = await b.types(' and eggs');
  assert.deepEqual([r.has, r.bar], ['bread and eggs and eggs and eggs', HOME], r.how);
  // Written over itself it looks as before, and that is right.
  await b.agent.input.combo(['ctrl', 'a']);
  require('../src/main/meant-field').keyed(b.agent, ['ctrl', 'a']);
  r = await b.types('bread and eggs and eggs and eggs');
  assert.deepEqual([r.has, r.said.trim()], ['bread and eggs and eggs and eggs', ''], r.how);
});

test('in a page he goes by the words before the cursor: a slow one is waited for, and what goes astray is little and said', async (t) => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen\nseventeen eighteen';
  for (const ms of [0, 60, 140]) {
    const b = await first(t, { value: '', type: PAGE, writes: true, inPage: true, lag: () => 40 }), notes = b.box('Notes');
    let bar = 0;
    b.uia.behind = async (letters) => ({ text: ((b.focused() === notes ? notes : b.bar).value || '').slice(-letters) });
    const spy = setInterval(() => b.bar.typed && (bar = Math.max(bar, b.bar.value.length)), 1);
    if (ms) b.jumps(ms);
    const { has, bar: address, said, how } = await b.types(text);
    clearInterval(spy);
    assert.equal(address, HOME, how);
    if (!ms) assert.deepEqual([has, said.trim()], [text, ''], how);
    else {
      assert.match(said, /the cursor went elsewhere while typing, so “[^]+” was not typed; look before going on/, how);
      assert.ok(bar <= 34, `${bar} letters in the bar; ${how}`);
    }
  }
});

test('when no window is in front for a moment as he begins, he goes by the one that comes then, and never stands still over it', async (t) => {
  // The user has just clicked into a window of their own on another monitor. Whichever of his looks falls into that moment.
  for (let nth = 1; nth <= 14; nth++) {
    const b = await first(t), { input } = b, front = input.foreground();
    let asked = 0, until = 0, turns = 0;
    const none = () => Date.now() < until, tick = setInterval(() => (turns = 0), 1);
    // A loop that lets no timer run would hold up this test for good as well, so it is told apart by how often it asks.
    const spins = () => { if (++turns > 3000) throw new Error('nothing else gets its turn'); };
    input.foreground = () => ((spins(), ++asked === nth && (until = Date.now() + 40)), none() ? 0 : front);
    input.share = { away: () => (spins(), false), work: () => 0 };
    input.raw = { ...input.raw, foreground: () => (spins(), none() ? 0 : front) };
    const { has, said, how } = await b.types(LINE);
    clearInterval(tick);
    assert.deepEqual([has, said.trim()], [`a line${LINE}`, ''], `at look ${nth}; ${how}`);
  }
});

test('a short text that landed in the address bar altogether is not sent off from there', async (t) => {
  const b = await browser(t, [{ title: 'Notes', boxes: [{ name: 'Message', x: 300, y: 300, w: 400 }] }]);
  // The cursor goes just after he has looked and before the first letter.
  const { type } = b.input;
  b.input.type = (...args) => ((b.input.type = type), b.focusOn(b.bar), type(...args));
  await b.wish('write it down', 'click 300 300 Message', 'type rain\\n');
  assert.deepEqual(b.went, [{ into: 'Message', text: 'rain' }]);
  assert.equal(b.bar.value, b.tab().url);
});

test('in a page that does not tell what is written, the typing stops all the same when the browser’s bar gets the cursor', async (t) => {
  const b = await browser(t, [{ title: 'Drawing board', boxes: [] }]);
  b.steals = { after: 24, run: () => b.focusOn(b.bar) };
  const report = await b.wish('write it down', 'type one two three four five six seven eight nine ten eleven twelve\\n');
  assert.match(report, /the cursor went elsewhere while typing/);
  assert.deepEqual([b.went, b.bar.value], [[], b.tab().url]);
});

test('another window in front stops the typing within a few letters', async (t) => {
  const b = await browser(t, [{ title: 'Notes', boxes: [{ name: 'Message', x: 300, y: 300, w: 400 }] }]);
  b.steals = { after: 24, run: () => (b.input.windows = [{ id: 9, title: 'Chat', exe: 'chat', front: true }, ...b.input.windows.map((w) => ({ ...w, front: false }))]) };
  await b.wish('write it down', 'click 300 300 Message', 'type one two three four five six seven eight nine ten eleven twelve\\n');
  const out = b.log.filter((l) => l.startsWith('type ')).join('').length;
  assert.ok(out < 40, b.log.join('|'));
  assert.deepEqual(b.went, []);
});

test('what is pasted is looked after like what is typed', async (t) => {
  const b = await browser(t, [{ title: 'Notes', boxes: [{ name: 'Message', x: 300, y: 300, w: 400 }] }]);
  b.focusOn(b.box('Message'));
  ['ctrl+l', 'alt+d'].forEach((k) => b.deaf.add(k));
  assert.match(await b.wish('go to the news', 'key ctrl+l', 'paste https://example.com/news'), /the address bar has not taken the cursor/);
  assert.ok(!b.log.includes('key ctrl+v'), b.log.join());
});

test('“find on this page” types into that box only, also when it was open already or has a name in another language', async (t) => {
  const b = await browser(t, ['Rules']);
  assert.match((await b.says('find deposit on this page')) || '', /Searched here/);
  assert.deepEqual(b.went, [{ into: 'Find', text: 'deposit' }]);
  assert.equal(b.box('Search').value, '');

  // The site has a box with the cursor in it, and the shortcut is swallowed: a program that only asks for any box would type there.
  const deaf = await browser(t, ['Rules']);
  deaf.focusOn(deaf.box('Search'));
  deaf.deaf.add('ctrl+f');
  await deaf.says('find deposit on this page');
  assert.deepEqual([deaf.box('Search').value, deaf.went], ['', []]);

  const other = await browser(t, ['Rules']);
  other.find.name = 'Znajdź';
  other.bar.name = 'Pasek adresu i wyszukiwania';
  await other.says('find deposit on this page');
  assert.deepEqual(other.went.map((x) => x.text), ['deposit']);
  other.focusOn(other.bar);
  assert.equal(zoneOf(await other.uia.focused({ where: true, value: true }), CHROME), 'address');
});

test('a page of the browser’s own is only typed into a new and empty tab', async (t) => {
  const b = await browser(t, ['Mail']);
  b.focusOn(b.bar);
  await b.agent.open('chrome://history');
  assert.deepEqual([b.strip.length, b.went], [2, [{ into: 'Address and search bar', text: 'chrome://history' }]]);
  const deaf = await browser(t, ['Mail']);
  deaf.focusOn(deaf.bar);
  deaf.deaf.add('ctrl+t');
  deaf.deaf.add('ctrl+l');
  await assert.rejects(deaf.agent.open('chrome://history'), /nothing was typed/);
  assert.deepEqual([deaf.went, deaf.bar.value], [[], deaf.tab().url]);
});

test('the look before the first letter takes one answer of Windows, and no time that anybody notices', async (t) => {
  for (const exe of ['notepad', 'chrome']) {
    const box = el(EDIT, 'Message', 500, 300, { w: 300, value: '', focused: true }), r = await desk(t, [box]), { type } = r.input, before = [], asked = [];
    r.input.windows = [{ id: 1, title: 'App', exe, front: true }];
    r.input.foregroundExe = () => exe;
    r.took = { focus: 20 };
    for (let i = 0; i < 5; i++) {
      const at = performance.now(), n = r.asked.focus || 0;
      let first = 0;
      r.input.type = async (...args) => {
        if (!first) (first = performance.now()), before.push(first - at), asked.push((r.asked.focus || 0) - n);
        return type(...args);
      };
      await typeInto(r.agent, 'hello', { signal: new AbortController().signal, notes: [] });
      assert.equal(box.value, 'hello');
      box.value = '';
    }
    assert.ok(Math.max(...asked) <= 2, `${exe}: ${asked}`); // the second is for the watch while he types, and nobody waits for it
    assert.ok(before.sort((a, b) => a - b)[2] < 80, `${exe}: ${before.map(Math.round)}`); // 20 of it is the answer itself
  }
});

test('a page that has gone on to its password since the step was looked at gets no letter', async (t) => {
  const b = await browser(t, [{ title: 'Shop', boxes: [{ name: 'Name', x: 500, y: 200 }, { name: 'Password', x: 500, y: 300, password: true }] }]);
  b.focusOn(b.box('Password'));
  b.uia.focusedIsPassword = async () => false; // as it was a moment ago
  await assert.rejects(typeInto(b.agent, 'Dana Miller', { signal: new AbortController().signal, notes: [] }), /password field, so nothing was typed/);
  assert.ok(!b.log.some((l) => /^type/.test(l)), b.log.join());
});
