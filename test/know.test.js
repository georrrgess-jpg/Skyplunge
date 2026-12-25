'use strict';
// What the model is told about the program at hand: the right one, the quick way, and no more than that.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PROGRAMS, GUIDES, MECHANICS, advice, appOf, mentioned, recipes, extras } = require('../src/main/guides');
const { SETTINGS, FOLDERS, WEB, settings } = require('../src/main/know/ways');
const { measure, cases, unseen, reworded, tokens } = require('./know-bench');
const { SAME, OWN, known } = require('../src/main/know/said');
const { isPlace } = require('../src/main/places');
const { toUrl } = require('../src/main/apps');
const pages = require('./know/settings-pages');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const chrome = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });
const told = (front, texts, more = {}) => advice({ front, texts, wish: texts, ...more }).map((l) => l.text).join('\n');

test('each window gets its own guide, with the quick way for what was asked', () => {
  for (const list of [cases, unseen]) for (const r of measure(ROOT, list).rows) {
    assert.equal(r.found, r.app, r.title);
    assert.ok(r.way, `${r.title} | ${r.text} got ${r.keys}`);
  }
  // From the desktop a request may be about the computer itself, whatever the window says.
  for (const r of measure(ROOT, reworded).rows) assert.ok(r.way && r.keys.some((k) => k.split(' ')[0] === r.app), `${r.title} | ${r.text} got ${r.keys}`);
});

test('better advice does not make a request dearer', () => {
  const { tokens: mean, rows } = measure(ROOT);
  assert.ok(mean < 130, `${mean} tokens on average`); // it was 136 when all of a guide went along
  assert.ok(Math.max(...rows.map((r) => r.tokens)) < 340);
  for (const p of PROGRAMS) assert.ok(p.guide.length <= 470, `${p.key} says ${p.guide.length} characters every time`);
});

test('every address in the guides is one that Bob can open', () => {
  const lines = [...PROGRAMS.flatMap((p) => [p.guide, ...(p.more || []), ...(p.jobs || [])].flatMap((l) => (Array.isArray(l) ? l[1] : l))), ...MECHANICS.map((m) => m.text)];
  let seen = 0;
  for (const line of lines) for (const [, page] of line.matchAll(/ms-settings:([a-z0-9-]+)/g)) {
    assert.ok(pages.has(page), `ms-settings:${page} is not a page of Windows`);
    assert.ok(isPlace(`ms-settings:${page}`));
    seen++;
  }
  assert.ok(seen > 20, `only ${seen} found`);
  for (const [name, url] of Object.entries(WEB)) {
    assert.match(url, /^https:\/\//, name);
    assert.ok(toUrl(url.replace(/ /g, '%20')), name);
  }
  for (const f of Object.values(FOLDERS)) assert.match(f, /^shell:\w+$/);
  for (const line of settings().map((l) => l[1])) assert.doesNotMatch(line, /PAGE/);
});

test('what people call a page of the settings leads to one that is there', () => {
  const old = new Set(['network']); // still opens the overview, though the list has it as network-status
  for (const s of require('../src/main/phrases').SETTINGS) assert.ok(pages.has(s.page) || old.has(s.page), s.page);
  for (const [, wish] of Object.values(SETTINGS)) assert.ok(wish instanceof RegExp);
});

test('the rest of a guide comes when something went wrong, and nothing comes twice', () => {
  const front = { title: 'Letter.docx - Word', exe: 'winword' }, has = new Set();
  const take = (o) => advice({ front, has, ...o }).map((l) => (has.add(l.key), l));
  assert.deepEqual(take({ texts: 'put the prices into a table' }).map((l) => l.key.replace(/ \d+$/, '')), ['word', 'word']);
  const more = take({ wish: 'put the prices into a table', trouble: '"key ctrl+9" failed: it did nothing' }).map((l) => l.text).join('\n');
  assert.match(more, /ctrl\+alt\+1\.\.3 heading/);
  assert.match(more, /AutoSave/);
  assert.doesNotMatch(more, /Protected View/); // it is not locked
  assert.deepEqual(take({ wish: 'put the prices into a table', trouble: 'again' }), []);
  // Words that nobody thought of: then he does not guess, and all of the guide goes along.
  assert.match(told(front, 'write to my landlord about the heating'), /ctrl\+alt\+1\.\.3 heading/);
});

test('a locked file is said to be locked, before anything is typed into it', () => {
  assert.match(told({ title: 'Letter.docx - Protected View - Word', exe: 'winword' }, 'make the title bigger'), /press Enable Editing, and that only if the user trusts/);
  assert.doesNotMatch(told({ title: 'Letter.docx - Word', exe: 'winword' }, 'make the title bigger'), /Protected View/);
});

test('Chrome, Edge and Firefox keep their settings in different places', () => {
  const ask = 'clear my browsing history';
  assert.match(told(chrome('Settings'), ask), /chrome:\/\/settings\/clearBrowserData/);
  assert.match(told({ title: 'News - Microsoft\u200b Edge', exe: 'msedge' }, ask), /edge:\/\/settings\/clearBrowserData/);
  const fox = told({ title: 'News — Mozilla Firefox', exe: 'firefox' }, ask);
  assert.match(fox, /about:preferences#privacy/);
  assert.doesNotMatch(fox, /chrome:\/\/|edge:\/\//);
});

test('what happens to be in front stays out of it when something else is asked for', () => {
  const desktop = { title: 'Program Manager', exe: 'explorer' }, keys = (front, texts) => advice({ front, texts, wish: texts }).map((l) => l.key.split(' ')[0]);
  assert.deepEqual([...new Set(keys(desktop, 'my laptop is slow, find out what is using it up'))], ['windows']);
  assert.ok(keys(desktop, 'put the files on my desktop into folders').includes('explorer'));
  assert.deepEqual([...new Set(keys(chrome('BBC News'), 'tell Anna on WhatsApp that I am running late'))], ['whatsapp']);
  assert.ok(keys(chrome('BBC News'), 'send this article to Anna on WhatsApp').includes('web'));
  assert.ok(keys(chrome('Inbox (3) - me@x.com - Gmail'), 'put it into Google Calendar').includes('gmail'), 'an email may be what it is about');
});

test('said another way, it is still the same request', () => {
  const says = (title, exe, text, way) => assert.match(told({ title, exe }, text), way, text);
  says('Team.xlsx - Excel', 'excel', 'get rid of the ones that are in there twice', /remove|alt a m/);
  says('Essay.docx - Word', 'winword', 'turn the page sideways', /Orientation/);
  says('Essay - Google Docs - Google Chrome', 'chrome', 'what did this look like yesterday', /ctrl\+alt\+shift\+h/);
  says('Inbox - me@x.com - Gmail - Google Chrome', 'chrome', 'get me off the mailing lists I never read', /Manage subscriptions/);
  for (const [text, page] of [['my screen hurts my eyes at night', 'nightlight'], ['connect my headphones', 'bluetooth'], ['I hear nothing', 'sound'], ['the letters are too small', 'display'], ['open links in Firefox from now on', 'defaultapps'], ['keep the laptop awake while it downloads', 'powersleep'], ['my mouse is too fast', 'mousetouchpad'], ['it takes ages to boot up', 'startupapps']]) says('Program Manager', 'explorer', text, new RegExp(`ms-settings:${page}`));
  says('general - Slack', 'slack', 'let the team know on Monday morning', /Sending later/);
  assert.doesNotMatch(known('tell Anna that the meeting is at five'), /later/);
  for (const [re, words] of [...SAME, ...OWN]) assert.ok(re instanceof RegExp && words.length > 3);
  // In a program these words are about what is in it.
  assert.doesNotMatch(told({ title: 'Essay.docx - Word', exe: 'winword' }, 'the letters are too small'), /ms-settings/);
});

test('a kind of file is not a program', () => {
  assert.deepEqual(mentioned('download it as an excel file'), []);
  assert.deepEqual(mentioned('save this in word format'), []);
  assert.deepEqual(mentioned('open the excel file with the prices'), ['excel']);
  assert.deepEqual(mentioned('write it in a word document'), ['word']);
});

test('a page about a program is not that program', () => {
  for (const t of ['zoom download - Google Search', 'notion templates at DuckDuckGo', 'Slack (software) - Wikipedia', 'The notion of time', 'Spotify raises its prices - Reuters', 'Economic Outlook | IMF', 'Learn to Excel - Harvard Business Review']) assert.equal(appOf(chrome(t)), 'web', t);
  for (const [t, key] of [['Outlook', 'outlookweb'], ['Mail - Anna - Outlook', 'outlookweb'], ['Zoom', 'zoom'], ['Launch Meeting - Zoom', 'zoom'], ['Spotify – Web Player', 'spotify'], ['WhatsApp Web', 'whatsapp'], ['Inbox (4) - anna@firm.com - Firm Mail', 'gmail'], ['Pitch.pptx - PowerPoint', 'powerpoint'], ['Report.docx - Word', 'word'], ['Counter-Strike 2 on Steam', 'steam']]) assert.equal(appOf(chrome(t)), key, t);
});

test('all of a guide says everything it knows, a request only what it needs', () => {
  for (const p of PROGRAMS.filter((x) => x.more)) {
    assert.ok(GUIDES[p.key].length > p.guide.length, p.key);
    for (const [when, text, where] of p.more) {
      assert.ok(when === null || when instanceof RegExp, p.key);
      assert.ok(text.length < 300 && (!where || typeof where === 'function'), text);
    }
  }
  assert.deepEqual(extras('gmaps', 'find a flight to Rome').map((m) => m.text.split(':')[0]), ['Place', 'Flights']);
  assert.ok(extras('gmaps', '').length >= 4, 'nobody knows what it is about');
  assert.match(recipes('explorer', 'zip these pictures')[0].text, /Compress to ZIP file/);
  assert.ok(tokens('[Guide. Excel.]') > 3);
});
