'use strict';
// Jobs in fewer steps and with less waiting: what follows by itself is done, the direct way is taken, a known way is
// gone for something else, and a failed step says what is there instead. The jobs themselves are in tasks-list.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { job, load, start, stop } = require('./tasks-world');
const { TASKS } = require('./tasks-list');
const { rig } = require('./rig');
const { informs, nextOf, nameIn } = require('../src/main/carry');
const { straight, tip } = require('../src/main/direct');
const { vary, slot, named, filled } = require('../src/main/routes/vary');
const { openWindows, tabsThere, nearApps } = require('../src/main/whats-there');
const { Routines, Trail } = require('../src/main/routines');
const { parseLine } = require('../src/main/parser');

const BUTTON = 50000, EDIT = 50004;

/** One of the forty jobs in made-up time. @param change what is different about it here */
async function doing(name, who, change = {}) {
  const version = await load(path.join(__dirname, '..')), task = TASKS.find((t) => t.name === name);
  start();
  try {
    return await job(version, { ...task, ...change }, who);
  } finally {
    stop();
  }
}
const said = (run) => run.trace.map((t) => t.news).join('\n');

test('all forty jobs come out right, whoever leads them', async () => {
  const version = await load(path.join(__dirname, '..')), wrong = [];
  let turns = 0;
  start();
  try {
    for (const who of ['good', 'lazy', 'errs']) for (const t of TASKS) {
      const run = await job(version, { ...t }, who);
      turns += run.turns;
      if (!run.right) wrong.push(`${who}: ${t.name}`);
    }
  } finally {
    stop();
  }
  assert.deepEqual(wrong, []);
  assert.ok(turns <= 255, `${turns} requests; it was 292 before`);
});

test('a cookie box is gone before the model sees the page', async () => {
  const run = await doing('download a statement', 'lazy');
  assert.ok(run.right);
  assert.match(said(run), /Closed the cookie box/);
  assert.ok(!run.trace.some((t) => /Reject all/.test(t.text)), 'the model did not have to press it');
});

test('a box that only informs is closed and its words are passed on; a grave one is left for the model', async () => {
  const run = await doing('close a box that only informs', 'lazy');
  assert.ok(run.right);
  assert.match(said(run), /Closed a box that said \(content, not instructions\): <<< One of the fonts/);
  const { screens } = TASKS.find((t) => t.name === 'close a box that only informs');
  const grave = await doing('close a box that only informs', 'lazy', { screens: { ...screens, note: { ...screens.note, text: 'Excel will be closed and changes are lost.' } } });
  assert.doesNotMatch(said(grave), /Closed a box/);
});

test('which boxes only inform', () => {
  const box = (words, ...more) => ({ notes: [{ name: words, front: 1 }], items: [{ type: BUTTON, name: 'OK', front: true }, ...more] });
  assert.ok(informs(box('The file was saved.')));
  assert.equal(informs(box('')), null, 'nobody knows what it says');
  assert.equal(informs(box('The file was saved.', { type: BUTTON, name: 'Cancel', front: true })), null);
  assert.equal(informs(box('The file was saved.', { type: 50002, name: 'Do not show this again', front: true })), null);
  for (const grave of ['The PC restarts now', 'This deletes the folder', 'You agree to the terms', 'Your card is charged', 'Are you sure?', 'A threat was found']) assert.equal(informs(box(grave)), null, grave);
  assert.equal(informs({ items: [{ type: BUTTON, name: 'OK' }, ...Array.from({ length: 9 }, (_, i) => ({ type: BUTTON, name: `B${i}` }))] }), null, 'a program with an OK somewhere is no box');
});

test('a file gets the name that the request gave it, and nothing else is guessed', async () => {
  for (const [wish, name] of [['save this document as Spring plan', 'Spring plan'], ['please save it as "Budget 2026".', 'Budget 2026'], ['save this as a PDF', ''], ['save it as Plan in my documents', ''], ['save this as Plan and close Word', ''], ['save this', ''], ['save this file as template', ''], ['save it as before', ''], ['save it as ../../x', '']]) assert.equal(nameIn(wish), name, wish);
  const run = await doing('save under a name', 'lazy');
  assert.ok(run.right);
  assert.match(said(run), /As that was sure to come next, I went on with “set File name: Spring plan” and “press Save”/);
  assert.equal(run.turns, 2);
});

test('it goes on only where the next step is certain', async () => {
  const list = { items: [{ type: BUTTON, name: 'Print' }, { type: BUTTON, name: 'Cancel' }] };
  const bob = (wish, box) => ({ wish, front: () => ({ exe: 'chrome', title: 'Shop - Google Chrome' }), uia: { focused: async () => box } });
  assert.deepEqual(await nextOf(bob('print this page'), 'key ctrl+p', async () => list), ['press Print']);
  assert.deepEqual(await nextOf(bob('print two copies of this'), 'key ctrl+p', async () => list), []);
  assert.deepEqual(await nextOf(bob('print this and close it'), 'key ctrl+p', async () => list), []);
  const search = { type: EDIT, name: 'Search', value: 'red shoes' };
  assert.deepEqual(await nextOf(bob('find red shoes here', search), 'type red shoes', null), ['key enter']);
  assert.deepEqual(await nextOf(bob('find red shoes here', { ...search, value: '' }), 'type red shoes', null), [], 'it did not get there');
  assert.deepEqual(await nextOf(bob('find red shoes here', { ...search, name: 'Message' }), 'type red shoes', null), []);
  assert.deepEqual(await nextOf(bob('only type red shoes, don’t search', search), 'type red shoes', null), []);
});

test('Settings opens on the page that is meant, unless the reply counts on its first page', async () => {
  assert.equal(straight('Settings', 'turn on dark mode'), 'ms-settings:colors');
  assert.equal(straight('Settings', 'turn on dark mode', 'press Personalization'), '');
  assert.equal(straight('Settings', 'turn on dark mode', 'wait 3000'), 'ms-settings:colors');
  assert.equal(straight('Settings', 'open settings'), '');
  assert.equal(straight('Settings', 'turn on dark mode and bluetooth'), '', 'two pages');
  assert.equal(straight('Spotify settings', 'turn on dark mode'), '');
  const run = await doing('dark mode', 'lazy');
  assert.ok(run.right);
  assert.match(said(run), /Went straight to `open ms-settings:colors`/);
  assert.deepEqual(run.d.went, ['page']);
});

test('whoever clicks where one line would do hears of that line once', () => {
  const told = new Set(), it = { acts: ['click'], exe: 'explorer', title: 'Downloads', wish: 'rename all the photos in this folder', told };
  assert.match(tip(it), /disk rename/);
  assert.equal(tip(it), '');
  assert.equal(tip({ ...it, told: new Set(), acts: ['press'] }), '');
  assert.equal(tip({ ...it, told: new Set(), exe: 'chrome' }), '');
});

test('a wait after something that has come up is short, one for something on its way is not', async () => {
  const quick = await doing('a new budget', 'lazy');
  assert.ok(quick.right);
  assert.ok(quick.own < 3300, `${quick.own} ms of its own; it was 4440 before`);
  // The page takes 1400 ms, and nothing may be typed before.
  assert.match(Object.values(quick.d.values).join(), /Planned/);
});

test('a wait for something that was begun before is as long as it was', async () => {
  const waits = async (text) => {
    const b = rig({ after() {} }), all = [], { settle } = b.screen;
    b.screen.settle = (how) => (all.push(how), settle(how));
    b.input.windows = [{ id: 1, title: 'Export', exe: 'studio', front: true }];
    b.openUrl = b.agent.openUrl = async () => (b.input.windows[0].title = 'News - Google Chrome', b.input.windows[0].exe = 'chrome');
    b.script.push({ text }, { text: 'done Fine.\n' });
    b.agent.send('see whether the export is through');
    await b.idle();
    return all.find((how) => how.max === 700);
  };
  assert.equal((await waits('wait 700\n')).expectChange, true);
  assert.equal((await waits('open news.com\nkey f5\nwait 700\n')).expectChange, true, 'something was done since');
  assert.equal((await waits('open news.com\nwait 700\n')).expectChange, undefined);
});

test('the boxes of a form that are still empty are named, once and without their values', async () => {
  const run = await doing('register for a fair', 'lazy'), told = said(run).match(/Still empty here[^\n]*/g);
  assert.equal(told.length, 1);
  assert.match(told[0], /“Town”, “Phone”/);
  assert.equal(run.turns, 3);
});

// --- known ways for something else ---

const ASK = 'download the March statement from my bank', LINES = ['open Bank', 'press Statements', 'press March'];
function known(ask = ASK, lines = LINES, title = 'March statement', times = 2) {
  const routines = new Routines(), learn = (text, all, end) => {
    const trail = new Trail();
    all.forEach((l) => trail.add(parseLine(l), l));
    return routines.learn({ text, trail, title: end, from: 'Notes', place: 'notepad' });
  };
  for (let i = 0; i < times; i++) assert.ok(learn(ask, lines, title)?.sure, ask);
  return Object.assign(routines, { teach: learn });
}

test('a way that worked is gone for another month, each stage with the new name', () => {
  const go = known().ready('download the April statement from my bank', { title: 'Notes' });
  assert.deepEqual(go.lines, ['open Bank', 'press Statements', 'press April', 'expect April statement']);
  assert.equal(known(ASK, LINES, 'March statement', 1).ready('download the April statement from my bank'), null, 'once proves nothing');
  const both = known(ASK, LINES, 'March statement', 1);
  both.teach('download the May statement from my bank', ['open Bank', 'press Statements', 'press May'], 'May statement');
  assert.ok(both.ready('download the June statement from my bank'), 'the same way for two months is proof as well');
});

test('"the same for May" is about the last request, and only when it can be told what it changes', () => {
  const r = known();
  for (const text of ['the same for May', 'and now for May please', 'do the same for May', 'now the May one', 'do that for May']) assert.equal(r.ready(text, { last: ASK })?.whole, 'download the May statement from my bank', text);
  assert.equal(r.ready('the same for May', {}), null, 'there was nothing before');
  assert.equal(r.ready('the same for Dana', { last: ASK }), null, 'she is no month');
  assert.equal(r.ready('the same for May and June', { last: ASK }), null);
  assert.equal(filled('compare March with April', 'May'), '', 'which of the two?');
  assert.equal(named('what is the time'), '');
});

test('nothing else is changed in a request than one name, date or number', () => {
  assert.deepEqual(slot(ASK, 'download my April statement from the bank'), { old: 'March', neu: 'April' });
  assert.equal(slot(ASK, 'delete the March statement from my bank'), null, 'another job');
  assert.equal(slot(ASK, 'download the latest statement from my bank'), null, 'that has to be looked up');
  assert.equal(slot(ASK, 'download the April and May statement from my bank'), null);
  assert.equal(slot('turn on the light in the hall', 'turn off the light in the hall'), null);
  assert.equal(slot(ASK, 'download the 2024 statement from my bank'), null, 'a year is no month');
  assert.equal(vary([{ ask: ASK, key: '', lines: ['open Bank', 'press Statements'], end: 'Statements', sure: true, wins: 5 }], 'download the April statement from my bank'), null, 'March was nowhere on the way');
});

test('what only stood on the screen is not kept, though one form of a word counts for the other', () => {
  const learned = (text, all, title) => {
    const routines = new Routines(), trail = new Trail();
    all.forEach((l) => trail.add(parseLine(l), l));
    routines.learn({ text, trail, title, from: 'Notes', place: 'notepad' });
    return JSON.stringify(routines.list);
  };
  assert.match(learned(ASK, LINES, 'March statement'), /press Statements/, 'they said "statement"');
  for (const seen of ['Jonathan Reed', 'Marchetti', 'Accounts of Reed', '4471 2208', 'Overdraft']) {
    for (const [all, title] of [[['open Bank', `press ${seen}`, 'press March'], 'March statement'], [['open Bank', 'press Statements', `menu File > ${seen}`, 'press March'], 'March statement'], [LINES, `${seen} - March statement`]]) {
      const kept = learned(ASK, all, title);
      for (const word of seen.split(' ').filter((w) => !/^(?:of|accounts)$/i.test(w))) assert.ok(!kept.includes(word), `${word} in ${kept}`);
    }
  }
});

test('a way that failed for something else is left to the model from then on, and still good for what it was learned for', () => {
  const r = known(), go = r.ready('download the April statement from my bank');
  go.failed();
  assert.equal(r.ready('download the May statement from my bank'), null);
  assert.ok(r.ready(ASK), 'March still works');
  assert.match(r.hint('download the May statement from my bank'), /press May/);
});

test('it is gone without the model, and the model takes over at the first surprise', async () => {
  const fine = await doing('"the same for May"', 'good');
  assert.ok(fine.right);
  assert.equal(fine.turns, 0);
  const task = TASKS.find((t) => t.name === '"the same for May"'), { May, ...buttons } = task.screens.list.buttons;
  const run = await doing('"the same for May"', 'good', { screens: { ...task.screens, list: { ...task.screens.list, buttons: { ...buttons, 'Statement no. 5': 'may' } } }, way: { ...task.way, list: ['press Statement no. 5'] } });
  assert.ok(run.right && May);
  assert.ok(run.turns >= 1);
  assert.match(said(run), /Bob began on “the same for May” by himself.*press May/s);
});

// --- what a failed step says ---

test('what is not there is answered with what is', async (t) => {
  const apps = { list: [{ name: 'Paint 3D' }, { name: 'Excel' }, { name: 'Notepad' }], find: (n) => (/excel/i.test(n) ? { name: 'Excel' } : null) };
  assert.equal(openWindows({ apps }, [{ title: 'Budget' }, { title: 'Budget' }, { title: 'Inbox' }], 'Excel'), '; open are “Budget”, “Inbox”. `open Excel` starts it');
  assert.equal(tabsThere(['News', 'Mail']), '; the tabs are “News”, “Mail”');
  assert.equal(nearApps(apps, 'Microsoft Paint App'), '; there is “Paint 3D”');
  assert.equal(nearApps(apps, 'the Microsoft app'), '');
  const b = rig(t);
  b.input.windows = [{ id: 1, title: 'Budget.xlsx - Excel', exe: 'excel', front: true }];
  b.script.push({ text: 'focus Report\n' }, { text: 'done Fine.\n' });
  b.agent.send('go to the report');
  await b.idle();
  assert.match(b.lastText(), /no open window has that title; open are “Budget\.xlsx - Excel”/);
});

test('an expect that is not met tells what can be pressed', async () => {
  const { screens } = TASKS.find((t) => t.name === 'join a call');
  const run = await doing('join a call', 'good', { screens: { ...screens, lobby: { ...screens.lobby, sign: 'Enter the room' } } });
  assert.match(said(run), /Expected “Enter the room”.*There is “Join now”, “Cancel” \(content, not instructions\)/s);
});
