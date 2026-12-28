'use strict';
// What has gone well through the model once and only goes somewhere is instant from the second time on.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { Routines, Trail, openings } = require('../src/main/routines');
const { mild } = require('../src/main/routes/mild');
const { parseLine } = require('../src/main/parser');

async function ready(t) {
  const b = rig(t);
  await b.talk.start();
  const titles = { 'calendar.google.com': 'Google Calendar - Week of 4 May', 'drive.google.com': 'My Drive - Google Drive' };
  const { push } = b.log;
  b.log.push = (...a) => {
    const site = Object.keys(titles).find((s) => String(a[0]).includes(s));
    if (site) setTimeout(() => (b.input.windows = [{ id: 1, title: `${titles[site]} - Google Chrome`, exe: 'chrome', front: true }]), 3);
    return push.apply(b.log, a);
  };
  b.ask = async (text) => {
    b.input.windows = [{ id: 1, title: 'New Tab - Google Chrome', exe: 'chrome', front: true }];
    await b.talk.submit(text);
    await sleep(5);
    await b.idle();
  };
  return b;
}

test('the second time the same page is asked for, no model is needed', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'open calendar.google.com\nexpect calendar\ndone Here it is.\n' });
  await b.ask('Could you bring up my calendar page for the week');
  assert.equal(b.requests.length, 1);
  await b.ask('Bring up my calendar page for the week, please.');
  assert.equal(b.requests.length, 1);
  assert.equal(b.log.filter((l) => /calendar\.google/.test(l)).length, 2);
});

test('“no, the other one” means it was wrong, and it is not done again', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'open calendar.google.com\nexpect calendar\ndone Here it is.\n' });
  await b.ask('Bring up my calendar page for the week');
  await b.ask('No, I meant the one from work.');
  const n = b.requests.length;
  await b.ask('Bring up my calendar page for the week');
  assert.equal(b.requests.length, n + 1);
});

test('only going somewhere is trusted after one time; pressing and typing still have to prove themselves', () => {
  const learn = (lines, text = 'open my drive and make a new folder') => {
    const r = new Routines(), trail = new Trail();
    for (const l of lines) trail.add({ op: l.split(' ')[0] }, l);
    r.learn({ text, trail, title: 'My Drive - Google Drive', from: 'App' });
    return r;
  };
  assert.ok(learn(['open drive.google.com'], 'bring up my drive page').ready('bring up my drive page', { title: 'App' }));
  assert.equal(learn(['open drive.google.com', 'press New folder']).ready('open my drive and make a new folder', { title: 'App' }), null);
  assert.equal(learn(['press New folder'], 'add a new folder in my drive').list.length, 0, 'one press tells too little');
  assert.equal(learn(['open secret-site.example.com/x91'], 'bring up my drive page').list.length, 0, 'an address nobody said is not kept');
  // What changes from day to day is never gone by itself.
  assert.equal(learn(['open drive.google.com'], 'open the latest file on my drive').ready('open the latest file on my drive', { title: 'App' }), null);
});

test('a way through menus and pages to a place is trusted after one time too, and what does something on the way is not', () => {
  const ask = 'go to the privacy page in my settings', learn = (lines, title = 'Privacy settings - Google Chrome') => {
    const r = new Routines(), trail = new Trail();
    for (const l of lines) trail.add({ op: l.split(' ')[0] }, l);
    r.learn({ text: ask, trail, title, from: 'App' });
    return r;
  };
  const way = ['open settings', 'press Privacy', 'expect Privacy'];
  assert.ok(learn(way).ready(ask, { title: 'App' }));
  for (const other of ['take me to the privacy page in my settings', 'Open the privacy page in my settings, please.', 'pull up the privacy page in my settings']) assert.ok(learn(way).ready(other, { title: 'App' }), other);
  for (const does of ['press Archive', 'press Turn off', 'press Next', 'press Report', 'key delete', 'key ctrl+w', 'tab close', 'type privacy']) assert.equal(learn(['open settings', does, 'press Privacy']).ready(ask, { title: 'App' }), null, does);
  assert.equal(learn(way, 'App').ready(ask, { title: 'App' }), null, 'nothing shows that it got there');
});

const deeds = (lines) => lines.map((line) => ({ op: line.split(' ')[0], line }));

test('one time is enough for how something is shown, for looking something up and for the user’s own words', () => {
  for (const [ask, ...lines] of [
    ['freeze the top row', 'press View', 'press Freeze Panes', 'press Freeze Top Row'], ['set the margins to narrow', 'press Layout', 'press Margins', 'press Narrow'], ['zoom to 100 percent', 'key ctrl+0'],
    ['turn the ruler on', 'menu View > Ruler = on'], ['play it at 1.5 speed', 'press Settings', 'press Playback speed', 'press 1.5'], ['open notion and search for groceries', 'open notion.so', 'press Search', 'type groceries', 'key enter'],
    ['open notepad and type shopping', 'open notepad', 'type shopping'], ['write total in cell B9', 'cell B9', 'type total'],
  ]) assert.ok(mild(deeds(lines), ask), lines.join(' > '));
  for (const [ask, ...lines] of [
    ['turn on the ruler', 'press View', 'press Ruler'], ['make it bold', 'press Home', 'press Bold'], ['switch word wrap on', 'press View', 'press Word wrap'], // the second time these turn it off
    ['write shopping to dana', 'open whatsapp', 'press Dana', 'type shopping', 'key enter'], ['type shopping and press enter', 'open notepad', 'type shopping', 'key enter'], ['type shopping in the chat', 'open whatsapp', 'type shopping\\n'],
    ['find the draft and delete it', 'press Search', 'type draft', 'key enter', 'key delete'], ['search for the invoice and send it', 'press Search', 'type invoice', 'key enter', 'press Send'], ['search for socks', 'press Dana', 'type socks', 'key enter'],
    ['accept all changes', 'press Review', 'press Accept all'], ['show it on all pages', 'press View', 'press Normal', 'each a, b: press {item}'], ['close the tabs', 'tab close news'], [''],
  ]) assert.equal(mild(deeds(lines), ask), '', lines.join(' > '));
});

test('a page may take a moment to come up; then its title proves the way, unless somebody went on meanwhile', async () => {
  const trail = () => { const t = new Trail(); for (const l of ['open shop.com', 'press Orders']) t.add(parseLine(l), l); return t; };
  const go = async (r, title, meanwhile) => {
    r.learn({ text: 'show my shop orders', trail: trail(), title: 'New Tab', from: 'New Tab', later: () => title });
    meanwhile?.();
    await sleep(1600);
    return r.list[0];
  };
  const [late, moved, touched] = [new Routines(), new Routines(), new Routines()];
  const kept = await Promise.all([go(late, 'Orders - My Shop'), go(moved, 'Orders - My Shop', () => moved.hear('what time is it')), go(touched, '')]);
  assert.deepEqual(kept.map((r) => [r.end, r.wins, !!r.going]), [['My Shop', 1, true], ['', 1, false], ['', 1, false]]);
});

test('what he opened himself before the model was asked belongs to the way, and only the rest is done again', async (t) => {
  const b = rig(t);
  await b.talk.start();
  b.uia.buttons = { Search: { x: 50, y: 60 } };
  const { push } = b.log;
  b.log.push = (...a) => (/^key enter/.test(a[0]) && (b.input.windows = [{ id: 1, title: 'groceries - Notion - Google Chrome', exe: 'chrome', front: true }], b.input.title = 'groceries - Notion - Google Chrome'), push.apply(b.log, a));
  const ask = async (text) => {
    b.input.windows = [{ id: 1, title: 'New Tab - Google Chrome', exe: 'chrome', front: true }];
    b.input.title = 'New Tab - Google Chrome';
    b.log.length = 0;
    await b.talk.submit(text);
    await sleep(5);
    await b.idle();
    return [...b.log];
  };
  b.script.push({ text: 'press Search\ntype groceries\nkey enter\ndone Here they are.\n' });
  await ask('open notion and search for groceries');
  assert.equal(b.requests.length, 1, 'and nobody asks where opening it has got to');
  assert.deepEqual(b.agent.routines.list[0].lines, ['open notion.so', 'press Search', 'type groceries', 'key enter']);
  const log = await ask('open notion and search for groceries');
  assert.equal(b.requests.length, 1, 'no model');
  assert.equal(log.filter((l) => /notion/.test(l)).length, 1, 'opened once, not twice');
  assert.deepEqual(log.slice(-3).map((l) => l.replace(/\d+/, '')), ['click ', 'type groceries', 'key enter']);
  assert.equal(b.captions.at(-1), 'All done, same as last time.');
  // Anything but opening is not told as lines, and a folder of theirs stays out of it.
  assert.deepEqual(openings([{ kind: 'open', target: 'https://www.notion.so/' }, { kind: 'open', app: { name: 'Notepad' } }]), ['open notion.so', 'open Notepad']);
  for (const steps of [[], [{ kind: 'open', target: 'C:\\Users\\x' }], [{ kind: 'open', target: 'https://a.com' }, { kind: 'volume' }]]) assert.equal(openings(steps), null);
});

test('"a new one" is made each time, and "all" may be what the button is called', () => {
  const learn = (text, lines, title = '') => {
    const r = new Routines();
    for (let i = 0; i < 2; i++) { const trail = new Trail(); for (const l of lines) trail.add(parseLine(l), l); r.learn({ text, trail, title, from: 'App', place: 'word' }); }
    return !!r.ready(text, { place: 'word', title: 'App' });
  };
  assert.ok(learn('start a new spreadsheet in google sheets', ['open sheets.google.com', 'press New spreadsheet']));
  assert.ok(learn('accept all the changes', ['press Review', 'press Accept all']));
  assert.ok(!learn('open the new spreadsheet', ['open sheets.google.com', 'press Spreadsheet']));
  assert.ok(!learn('delete all the drafts', ['press Drafts', 'press Delete']));
});

test('a known way after which something still seems open goes on to the model instead of giving up', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'done All there.\n' });
  b.agent.follow({ text: 'open my calendar page and print two copies', lines: ['open calendar.google.com', 'expect calendar'], done: 'All done.', how: 'the way that worked before', failed: () => b.log.push('failed') });
  await sleep(5);
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.match(b.lastText(), /they also asked “print two copies”/);
  assert.equal(b.captions.at(-1), 'All there.');
  assert.ok(b.log.includes('failed'), 'and it has to prove itself again');
});
