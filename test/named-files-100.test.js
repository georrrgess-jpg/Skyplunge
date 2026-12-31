'use strict';
// One file by its name: it is moved, copied, renamed and thrown away without a model, with a way back, and never on a guess.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { understand, called } = require('../src/main/library/named');
const { worked } = require('../src/main/library/find');
const { Index } = require('../src/main/library/index');
const bench = require('./menial-bench');

const HOME = process.env.BOB_TEST_HOME, there = (f) => fs.existsSync(path.join(HOME, ...f.split('/')));
const does = (s) => { const w = understand(s); return w && [w.do, w.how || '', w.what?.words?.join(' ') || (w.what?.it ? 'it' : w.what?.latest ? 'latest' : ''), w.to ? w.to.known || w.to.name || w.to.fresh || 'it' : w.name || ''].join('|'); };

test('which file and what is to be done with it', () => {
  for (const [s, want] of [
    ['Move the trip plan to my documents', 'shift|move|trip plan|documents'], ['put the lease into the taxes folder', 'shift|move|lease|taxes'], ['copy the budget spreadsheet to my desktop please', 'shift|copy|budget|desktop'],
    ['move it to the pictures folder', 'shift|move|it|pictures'], ['put the lease in a new folder called Flat', 'shift|move|lease|Flat'], ['rename the trip plan to Rome 2027', 'rename||trip plan|Rome 2027'],
    ['duplicate my resume', 'double||resume|'], ['get rid of the old logo on my desktop', 'bin||old logo|'], ['put the essay draft in the trash', 'bin||essay draft|'], ['move my latest download to the desktop', 'shift|move|latest|desktop'],
    ['what’s in the taxes folder', 'content|||taxes'], ['what do I have on my desktop', 'content|||desktop'], ['open the last thing I downloaded', 'last|||'],
  ]) assert.equal(does(s), want, s);
  for (const s of ['put milk on my shopping list', 'move this to the left', 'delete the last sentence', 'move the window to the other screen', 'copy that', 'what’s in the news', 'delete everything on my desktop', 'move all my pdfs to documents',
    'rename this column to total', 'delete my reminder', 'put the kettle on', 'move the lease to documents and email it to Ana', 'copy this paragraph to my notes'])
    assert.equal(does(s), null, s);
});

test('a name has all of the words, and one that is called just so comes first', () => {
  const file = (name, dir) => ({ file: `/x/${name}`, name, dir: !!dir, time: 1 }), all = [file('Budget 2026.xlsx'), file('Budget 2026 notes.docx'), file('TravelBudget.pdf'), file('Taxes', true), file('logo old.png')];
  const names = (words, more) => called(all, { words, ...more }).map((f) => f.name);
  assert.deepEqual(names(['budget', '2026']), ['Budget 2026.xlsx']);
  assert.deepEqual(names(['budget']), ['Budget 2026.xlsx', 'Budget 2026 notes.docx', 'TravelBudget.pdf']);
  assert.deepEqual(names(['budget'], { ext: /\.pdf$/ }), ['TravelBudget.pdf']);
  assert.deepEqual(names(['taxes'], { folder: true }), ['Taxes']);
  assert.deepEqual(names(['budget', '2024']), [], 'the wrong year is no match');
  assert.deepEqual(names(['old', 'logo']), ['logo old.png']);
});

const said = async (t, s) => bench.one(t, s);
test('said to Bob: moved, renamed, copied and looked into, all without a model', async (t) => {
  let r = await said(t, 'move the trip plan to my documents');
  assert.equal(r.calls, 0);
  assert.ok(there('Documents/Trip plan.docx') && !there('Desktop/Trip plan.docx'));
  r = await said(t, 'rename the trip plan to rome');
  assert.ok(there('Desktop/rome.docx') && !there('Desktop/Trip plan.docx'));
  r = await said(t, 'copy the lease to my desktop');
  assert.ok(there('Desktop/Lease.pdf') && there('Documents/Lease.pdf'));
  r = await said(t, 'delete the old logo on my desktop');
  assert.equal(r.calls, 0);
  assert.ok(there('Desktop/Old logo.png'), 'it stays until they have said yes');
  r = await said(t, 'what’s in my downloads');
  assert.match(r.said, /5 files.*Boarding pass/);
  r = await said(t, 'open the notes from monday');
  assert.match(r.said, /Notes from Monday/);
  r = await said(t, 'move the quarterly report to my documents');
  assert.notEqual(r.calls, 0, 'one that is not there is for the model');
});

test('where there was no time to look everywhere, it is said so', async () => {
  const { walk } = require('../src/main/library/named');
  bench.furnish();
  assert.equal((await walk([path.join(HOME, 'Documents')])).cut, undefined);
  assert.equal((await walk([path.join(HOME, 'Documents')], { until: 0 })).cut, true);
});

test('the last of three ways to open: by the name alone, when the search in documents has nothing', async () => {
  bench.furnish();
  const { namedSkills } = require('../src/main/library/named'), opened = [], shown = [], known = { home: HOME, desktop: path.join(HOME, 'Desktop'), documents: path.join(HOME, 'Documents'), downloads: path.join(HOME, 'Downloads') };
  const tools = () => ({ skill: { told: (g) => ({ files: g.files }) }, errands: { where: { known: () => known, cloud: [] }, at: (d) => `in ${path.basename(d)}`, found: { front: () => null } }, toolkit: { told: (said, voice, files) => ({ files }), row: () => ({}) } });
  const all = namedSkills({ library: { search: async () => [] }, source: () => null, tools, journal: () => null, talk: { request: 1 }, open: async (f) => opened.push(path.basename(f)), reveal: async (f) => shown.push(path.basename(f)) });
  const say = (s, info) => all.map((x) => x.match(s, info)).find(Boolean)?.run();
  assert.match((await say('open the trip plan')).answer, /Trip plan/);
  assert.deepEqual(opened, ['Trip plan.docx']);
  await say('open the setup zoom file');
  assert.deepEqual([opened.length, shown], [1, ['Setup Zoom.exe']], 'a program is shown and never started like this');
  assert.equal(say('open the settings'), undefined, 'no file is called that, so others are asked');
  assert.equal(say('open the trip plan', { running: true }), undefined, 'nothing comes up in the middle of a job');
  fs.writeFileSync(path.join(HOME, 'Documents', 'Trip plan.docx'), 'x');
  const two = await say('delete the trip plan');
  assert.match(two.answer, /^Two files fit: “Trip plan”|^Two files fit: “Trip plan.docx”/);
});

test('a day in a name comes before the day of saving, and what they worked on is told by the dates', async () => {
  const day = 864e5, now = +new Date('2027-01-07T12:00'), index = new Index(':memory:');
  const put = (name, mtime) => index.put({ file: path.join('/home/x/Documents', name), root: '/home/x/Documents', mtime, size: 10 }, { passages: [{ text: `about ${name}`, head: '', place: '' }] });
  put('Notes from Monday.txt', now - 40 * day), put('Trip plan.docx', +new Date('2027-01-04T10:00')), put('Essay draft.docx', now - day);
  const search = async (q, o) => index.search(q, { ...o, now });
  const [first] = await search('the notes from monday', { itself: true });
  assert.equal(first.name, 'Notes from Monday.txt');
  const got = await worked({ words: [], label: 'yesterday', from: +new Date('2027-01-06T00:00'), to: +new Date('2027-01-07T00:00') }, search, { now });
  assert.match(got.answer, /^Yesterday you changed “Essay draft”/);
  assert.match((await worked({ words: [], kind: 'file', label: 'this week', from: +new Date('2027-01-04T00:00'), to: now }, search, { now })).answer, /^This week you changed “Essay draft” and “Trip plan”/);
  const asked = require('../src/main/rewind/skill').understand('which documents did I change yesterday', now);
  assert.deepEqual([asked.act, asked.kind, asked.words], ['find', 'file', []]);
  assert.equal(await worked({ words: [], kind: 'page', label: 'yesterday' }, search, { now }), null, 'a page is in no file');
  index.close?.();
});
