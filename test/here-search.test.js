'use strict';
// "Search for lamps" with a site or a program in front that has a search box of its own means that box.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { browser, EDIT, LIST } = require('./browser-rig');
const { everyone, sleep } = require('./all-parts');
const { understand } = require('../src/main/talk/here-search');

const YOUTUBE = { title: 'YouTube', url: 'https://www.youtube.com/', boxes: [{ name: 'Search', type: LIST, writes: true, x: 500, y: 150, w: 400 }] };
const AMAZON = { title: 'Amazon.ca: kettles', url: 'https://www.amazon.ca/s?k=kettles', boxes: [{ name: 'Search Amazon.ca', x: 500, y: 150, w: 400, value: 'kettles' }, { name: 'Search orders', x: 500, y: 400 }] };
/** The site answers with a page of its own. */
const answers = (b) => (b.onEnter = (has) => has?.in && (Object.assign(b.tab(), { title: `${has.value} - results`, url: `${b.tab().url}?q=${has.value}` }), b.draw()));

test('what is a search in the thing in front, and what is not', () => {
  for (const [said, q, more] of [
    ['search for lofi beats', 'lofi beats', { here: false }], ['Bob, look for red lamps here', 'red lamps', { here: true }], ['search lofi beats', 'lofi beats', {}], ['search this site for red shoes', 'red shoes', { here: true }],
    ['type hello world in the search bar', 'hello world', { bar: 'search', enter: false }], ['put lamps in the search box and press enter', 'lamps', { bar: 'search', enter: true }], ['type cats in the YouTube search box', 'cats', { bar: 'search', named: 'youtube' }],
    ['type example.com into the address bar', 'example.com', { bar: 'address', enter: false }], ['search Spotify for jazz', 'jazz', { named: 'spotify' }], ['open a new tab and search for red lamps', 'red lamps', { tab: true }], ['search for "and then there were none"', 'and then there were none', {}],
  ]) {
    const got = understand(said);
    assert.equal(got?.q, q, said);
    for (const [k, v] of Object.entries(more)) assert.equal(got[k], v, `${said}: ${k}`);
  }
  for (const said of ['google lamps', 'search the web for lamps', 'search my files for taxes', 'search for my invoice', 'search for lamps on amazon', 'search for flights to Rome and tell me the cheapest', 'search for a file', 'search for something', 'look for the word rent on this page', 'type a letter to Tom', 'search settings', 'type it in the search bar', 'open a new tab and type hello in the search bar']) assert.equal(understand(said), null, said);
});

test('a search goes into the box of the site, replaces the last one and never touches the address bar', async (t) => {
  for (const [tab, said, box, q] of [[YOUTUBE, 'search for lofi beats', 'Search', 'lofi beats'], [AMAZON, 'look for red lamps here', 'Search Amazon.ca', 'red lamps'], [YOUTUBE, 'search lofi beats', 'Search', 'lofi beats']]) {
    const b = await browser(t, [tab]);
    answers(b);
    const said_ = await b.says(said);
    assert.deepEqual(b.went, [{ into: box, text: q }], said);
    assert.match(said_, new RegExp(`has for “${q}”`));
    assert.equal(b.requests.length, 0, 'the model is not needed for it');
  }
});

test('a site whose box does not take the Enter is searched by its address, and stays the shop of that country', async (t) => {
  const b = await browser(t, [AMAZON]), opened = [];
  b.agent.open = async (url) => void opened.push(url);
  assert.match(await b.says('search for red lamps'), /Amazon has for “red lamps”/);
  assert.deepEqual([b.box('Search Amazon.ca').value, opened], ['red lamps', ['https://www.amazon.ca/s?k=red%20lamps']]);
});

test('“type it in the search bar” only types, and the address bar is another one', async (t) => {
  const b = await browser(t, [YOUTUBE]);
  await b.says('type lofi beats in the search bar');
  assert.deepEqual([b.box('Search').value, b.went, b.bar.value], ['lofi beats', [], YOUTUBE.url]);
  const c = await browser(t, [YOUTUBE]);
  c.focusOn(c.box('Search'));
  await c.says('type example.com in the address bar');
  assert.deepEqual([c.box('Search').value, c.bar.value, c.went], ['', 'example.com', []]);
});

test('a page that is no such site, or a box that cannot be reached, gets nothing typed', async (t) => {
  const b = await browser(t, [{ ...YOUTUBE, url: 'https://example.com/fake' }]);
  b.script.push({ text: 'done ok\n' });
  await b.says('search for lofi beats');
  assert.ok(!b.log.some((l) => /^type/.test(l)), b.log.join());
  assert.equal(b.requests.length, 1, 'the model looks at it');
  const c = await browser(t, [{ ...YOUTUBE, boxes: [] }]);
  c.script.push({ text: 'done ok\n' });
  await c.says('search for lofi beats');
  assert.ok(!c.log.some((l) => /^type/.test(l)), c.log.join());
  assert.match(JSON.stringify(c.requests[0].input), /find the search box of YouTube, so nothing was typed/);
});

test('“a new tab and search for…” is for the web, also with a site in front that has a box of its own', async (t) => {
  const b = await browser(t, [YOUTUBE]), opened = [];
  b.agent.open = async (url) => void opened.push(url);
  assert.match(await b.says('open a new tab and search for red lamps'), /Searched the web for “red lamps” in a new tab/);
  assert.deepEqual([opened, b.box('Search').value, b.requests.length], [['https://www.google.com/search?q=red%20lamps'], '', 0]);
});

test('in File Explorer “search for…” is for its own box, and in a document only when it is said', async (t) => {
  const b = await browser(t, [{ title: 'Documents', boxes: [{ name: 'Search Documents', x: 800, y: 60, w: 200 }] }], { exe: 'explorer' });
  b.input.windows[0].title = 'Documents - File Explorer';
  b.keys = { 'ctrl+e': () => b.focusOn(b.box('Search Documents')), 'ctrl+f': () => b.focusOn(b.box('Search Documents')) };
  await b.says('search this folder for the lease');
  assert.equal(b.box('Search Documents').value || b.went[0]?.text, 'the lease');
  assert.equal(b.requests.length, 0);
  const doc = await browser(t, [{ title: 'Lease - Google Docs', url: 'https://docs.google.com/document/d/1/edit', boxes: [] }]);
  doc.script.push({ text: 'done ok\n' });
  await doc.says('search for lamps');
  assert.equal(doc.requests.length, 1, 'it may as well be for the web');
});

test('two search boxes on a page nobody knows: he asks which one', async (t) => {
  const page = { title: 'Garden shop', boxes: [{ name: 'Search products', x: 500, y: 150, w: 300 }, { name: 'Search orders', x: 500, y: 400, w: 300 }] };
  const b = await browser(t, [page]);
  assert.match(await b.says('type roses in the search box'), /two search boxes here: “Search products” and “Search orders”\. Which one\?/);
  await b.says('the orders one');
  assert.deepEqual([b.box('Search products').value, b.box('Search orders').value], ['', 'roses']);
  const one = await browser(t, [{ ...page, boxes: page.boxes.slice(0, 1) }]);
  await one.says('type roses in the search box');
  assert.equal(one.box('Search products').value, 'roses');
});

test('in the window of a program it is the box of the program', async (t) => {
  const b = await browser(t, [{ title: 'Spotify Premium', boxes: [{ name: 'What do you want to play?', x: 500, y: 60, w: 300 }] }], { exe: 'spotify' });
  b.keys = { 'ctrl+l': () => b.focusOn(b.box('What do you want to play?')) };
  b.input.windows[0].title = 'Spotify Premium';
  await b.says('search Spotify for jazz');
  assert.deepEqual(b.went, [{ into: 'What do you want to play?', text: 'jazz' }]);
  assert.ok(!b.log.some((l) => /^url/.test(l)), 'not its page in the browser');
});

test('among all that listen, a search goes where it belongs', async (t) => {
  const front = { yt: { id: 1, title: 'YouTube - Google Chrome', exe: 'chrome', front: true }, note: { id: 1, title: 'Notes - Notepad', exe: 'notepad', front: true } };
  for (const [w, said, who] of [['yt', 'search for lofi beats', 'in-front'], ['yt', 'search lofi beats', 'in-front'], ['yt', 'type lofi in the search bar', 'in-front'], ['yt', 'close all youtube tabs', 'in-front'], ['yt', 'close the tab with the invoice', 'in-front'],
    ['yt', 'google lofi beats', 'here'], ['yt', 'search for lofi beats on amazon', 'here'], ['yt', 'search my notes for lofi', '!in-front'], ['yt', 'search my files for the lease', '!in-front'], ['note', 'search for lofi beats', '!in-front']]) {
    const b = await everyone(t, {});
    b.input.windows = [{ ...front[w] }];
    b.uia.strip = [{ name: 'YouTube', x: 100, y: 10, runtime: 'a', selected: true }, { name: 'Invoice 12', x: 200, y: 10, runtime: 'b', selected: false }];
    b.uia.closeTab = async (id, info, o) => ((b.uia.strip = b.uia.strip.filter((x) => x.runtime !== o.runtime)), true);
    const r = await b.route(said, { wait: 5 });
    if (who[0] === '!') assert.ok(!r.all.includes(who.slice(1)), `${said}: ${r.all}`);
    else assert.ok(r.all.includes(who) || r.tried.includes(who), `${said}: ${r.who} ${r.all}`);
    b.talk.stopEverything();
    b.talk.end();
    b.quit();
    await sleep(1);
  }
});
