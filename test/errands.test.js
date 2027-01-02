'use strict';
// The small jobs with files: what is understood and what is left to the others, and what comes of them in a real folder,
// with undo. File Explorer itself is a pretend one here.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { understand, thing, season } = require('../src/main/toolkit/errands');
const { arrange, script } = require('../src/main/toolkit/explorer');
const { bob } = require('./undo-rig');

const DAY = 864e5, ago = (days, text = 'x') => [text, Date.now() - days * DAY];
/** Bob with the file tools; `select` is what File Explorer has selected in Downloads. */
async function tools(t, tree, { sticks = [], ...options } = {}) {
  const b = await bob(t, tree, { listening: false, ...options }), quit = [], opened = [], arranged = [];
  let selected = [], at = 'Downloads';
  b.files.roots = () => ['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => b.at(n));
  b.input.windows = [{ id: 7, title: 'Downloads', exe: 'explorer', front: true }];
  const { Files } = require('../src/main/files');
  require('../src/main/parts/toolkit')({
    talk: b.talk, agent: b.agent, files: new Files(b.files.roots), shell: { showItemInFolder: () => {}, openPath: async (d) => void opened.push(path.basename(d)) }, home: { tell() {} }, listen() {}, makeWindow() {}, send() {}, onQuit: (fn) => quit.push(fn),
    hardware: { sticks: async () => sticks }, parts: { undo: { inside: b.undo }, spaces: { look: { windows: () => b.input.windows, shown: async () => '' } } },
    toolkit: { darkroom: { end() {} }, arrange: async (c) => (arranged.push(c), true), explorer: async () => [{ id: '7', name: at, folder: b.at(at), files: selected }] },
  });
  t.after(() => quit.forEach((fn) => fn()));
  const { tell } = b;
  return Object.assign(b, { opened, arranged, tell: async (s) => (await tell(s)) || '', select: (...names) => (selected = names.map((n) => b.at(n))), show: (f) => (at = f) });
}

test('everyday words for files are understood', () => {
  const does = (s, folder = true) => understand(s, { folder });
  for (const [s, want] of Object.entries({
    'make a new folder on my desktop called bills': { do: 'folder', name: 'Bills', in: 'desktop' }, 'make a folder called taxes in my documents': { do: 'folder', name: 'Taxes', in: 'documents' }, 'create a new folder': { do: 'folder', name: '', in: 'here' },
    'move the pdfs from downloads to documents': { do: 'shift', how: 'move', in: 'downloads', to: 'documents' }, 'copy these to a usb stick': { do: 'shift', how: 'copy', stick: true }, 'copy this file to drive e': { do: 'shift', stick: 'E' },
    'move everything on my desktop into a folder called old': { do: 'shift', dir: 'old', in: 'desktop' }, 'make a folder called trip and move these into it': { do: 'shift', how: 'move', dir: 'Trip' }, 'move all my screenshots into a folder': { do: 'shift', shot: true },
    'delete this file': { do: 'bin' }, 'delete all the installers in my downloads': { do: 'bin', in: 'downloads' }, 'throw away the zips in my downloads': { do: 'bin' }, 'restore the file I just deleted': { do: 'restore' }, 'I deleted the wrong file, get it back': { do: 'restore' },
    'sort by size': { do: 'arrange', sort: 'size', down: true }, 'sort these by name': { do: 'arrange', sort: 'name', down: false }, 'sort by date oldest first': { do: 'arrange', sort: 'date', down: false }, 'show these as big icons': { do: 'arrange', view: 96 }, 'make the icons smaller': { do: 'arrange', view: 'down' }, 'details view': { do: 'arrange', view: 'details' },
    'duplicate this file': { do: 'double' }, 'add the date to the file names': { do: 'rename', to: '{date} {name}' }, 'replace the spaces with underscores in all these names': { do: 'rename', to: '{name/ /_}' }, 'put these in folders by month': { do: 'months', by: 'month' },
    'where did my screenshot go': { do: 'where', what: 'shots' }, 'where do my downloads go': { do: 'where', what: 'downloads' }, 'how many files are on my desktop': { do: 'count', in: 'desktop' }, 'which file is the newest in my downloads': { do: 'newest', in: 'downloads' },
    'open the folder with my tax stuff': { do: 'open', about: 'tax' }, 'find that video i downloaded last week': { do: 'find', in: 'downloads', one: true }, 'find all my screenshots': { do: 'find', one: false }, 'find photos from last summer': { do: 'find' }, 'find photos from last summer on my desktop': { do: 'find', in: 'desktop' }, 'show me all the pdfs in my documents': { do: 'find', in: 'documents' },
    'resize all the pictures in this folder': { do: 'nosize' }, "find old files I don't use": { do: 'stale' }, 'show me the old files in my downloads': { do: 'stale', in: 'downloads' }, 'which files have I not used': { do: 'stale' },
  })) {
    const got = does(s);
    assert.ok(got, `${s}: nothing`);
    for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${s}: ${k}`);
  }
  assert.deepEqual([thing('excel files').many, thing('installers').many, thing('videos').ext.test('a.mkv')], ['Excel files', 'installers', true]);
  const summer = season('photos from last summer', +new Date(2026, 11, 1));
  assert.deepEqual([new Date(summer.from).getMonth(), new Date(summer.to).getFullYear()], [5, 2026]);
  assert.equal(new Date(season('last summer', +new Date(2026, 3, 1)).from).getFullYear(), 2025);
});

test('what only sounds like it stays with the others', () => {
  for (const s of [
    'make a folder called old and move everything older than a year into it', 'find my resume', 'find the file', 'find the lease', 'find a good video about bread', 'find photos of my dog', 'find the pdf about the lease', 'find pictures of cats', 'open the folder', 'open the folder with the new one and read it',
    'delete it', 'delete that', 'delete this paragraph', 'delete the last sentence', 'delete all my emails', 'delete everything', 'delete all the files', 'delete the account', 'move this to the left', 'move this to tuesday', 'move this to the other screen', 'put this in an email', 'move the meeting to friday', 'copy this to my notes', 'copy column B into the other sheet',
    'find the old file', 'find the old version of this file', "files I don't have", 'show me the old photos of us',
    'use my details to fill out this form', 'show me the details', 'show details', 'show me the details of the order', 'sort out my life', 'sort this table by the second column and make it bold', 'restore the window', 'restore my tabs', 'bring back the tab i closed',
    'how many files can a folder have', 'how many photos does my phone hold', 'which file is the newest', 'make a folder and email it to ana', 'if there are pdfs in my downloads move them to documents', 'do not delete this file', 'every day move the pdfs from downloads to documents',
    'move the photos of the trip from downloads to documents', 'rename these files', 'where is my phone', 'where are my keys', 'replace the word cat with dog', 'add the date to the letter', 'move this file into a folder',
  ]) assert.equal(understand(s, { folder: true }), null, `${s}: ${JSON.stringify(understand(s, { folder: true }))}`);
  // Only the window of files in front makes these about files.
  for (const s of ['sort by date', 'sort these by size', 'make the icons bigger', 'delete this', 'copy this to documents', 'create a new folder', 'move these into a folder called trip', 'resize the pictures']) assert.equal(understand(s, { folder: false }), null, s);
});

test('a folder, moving, copying and a second name, and all of it back', async (t) => {
  const b = await tools(t, { 'Downloads/a.pdf': 'a', 'Downloads/b.pdf': 'b', 'Downloads/c.txt': 'c', 'Documents/a.pdf': 'another' });
  assert.match(await b.tell('make a new folder on my desktop called bills'), /“Bills” is on your desktop/);
  assert.ok(fs.existsSync(b.at('Desktop/Bills')));
  assert.match(await b.tell('make a new folder on my desktop called bills'), /already/);
  // Nothing is written over: the one with a taken name gets another.
  assert.match(await b.tell('move the pdfs from downloads to documents'), /2 files are in Documents now/);
  assert.deepEqual([b.ls('Downloads'), b.ls('Documents'), b.read('Documents/a.pdf')], [['c.txt'], ['a (2).pdf', 'a.pdf', 'b.pdf'], 'another']);
  await b.tell('undo that');
  assert.deepEqual([b.ls('Downloads'), b.ls('Documents')], [['a.pdf', 'b.pdf', 'c.txt'], ['a.pdf']]);
  b.select('Downloads/a.pdf', 'Downloads/b.pdf');
  assert.match(await b.tell('make a folder called trip and move these into it'), /2 files are in Trip now/);
  assert.deepEqual(b.ls('Downloads/Trip'), ['a.pdf', 'b.pdf']);
  b.select('Downloads/c.txt');
  assert.match(await b.tell('copy this file to my desktop'), /on your desktop now, and the original stays/);
  assert.match(await b.tell('duplicate this file'), /“c - Copy.txt”/);
  assert.deepEqual([b.ls('Desktop'), b.ls('Downloads')], [['Bills', 'c.txt'], ['Trip', 'c - Copy.txt', 'c.txt']]);
  await b.tell('undo that');
  assert.deepEqual(b.ls('Downloads'), ['Trip', 'c.txt']);
});

test('deleting always asks, also for those who want no questions, and what they deleted comes back', async (t) => {
  const b = await tools(t, { 'Downloads/Setup.exe': 'x', 'Downloads/keep.pdf': 'k' }, { approval: 'never' }), asked = [];
  let yes = false;
  b.agent.askApproval = async (q) => (asked.push(String(q)), { yes });
  await b.tell('delete all the installers in my downloads');
  assert.deepEqual(b.ls('Downloads'), ['Setup.exe', 'keep.pdf'], 'no is no');
  assert.match(asked.at(-1), /“Setup.exe” in the Recycle Bin\?/);
  yes = true;
  assert.match(await b.tell('delete all the installers in my downloads'), /“Setup.exe” is in the Recycle Bin/);
  assert.deepEqual(b.ls('Downloads'), ['keep.pdf']);
  await b.tell('undo that');
  assert.deepEqual(b.ls('Downloads'), ['Setup.exe', 'keep.pdf']);
  await b.throwAway(b.at('Downloads/keep.pdf'));
  assert.match(await b.tell('restore the file I just deleted'), /“keep.pdf” is back in Downloads/);
  assert.deepEqual(b.ls('Downloads'), ['Setup.exe', 'keep.pdf']);
  assert.match(await b.tell('restore the file I just deleted'), /nothing from the last hour/);
});

test('looking: how many, the newest, and by kind and time', async (t) => {
  const b = await tools(t, { 'Downloads/old.mp4': ago(40), 'Downloads/new.mp4': ago(0), 'Downloads/a.pdf': ago(1), 'Documents/Taxes/w2.pdf': ago(300), 'Pictures/Screenshots/Screenshot 1.png': ago(2), 'Documents/Budget.xlsx': ago(3) });
  assert.match(await b.tell('how many files are in my downloads'), /3 files in Downloads/);
  assert.match(await b.tell('which file is the newest in my downloads'), /“new.mp4”, from today/);
  assert.match(await b.tell('find the video I downloaded today'), /“new.mp4”/);
  assert.match(await b.tell('find all excel files'), /“Budget.xlsx”, in Documents/);
  assert.match(await b.tell('find videos from last year in my documents'), /no video/i);
  assert.match(await b.tell('open the folder with my tax stuff'), /“Taxes” is open/);
  assert.match(await b.tell('where did my screenshot go'), /“Screenshot 1.png”, in Pictures, Screenshots/);
  assert.deepEqual(b.opened, ['Taxes', 'Screenshots']);
});

test('a memory stick: none, one, and two of them', async (t) => {
  const b = await tools(t, { 'Downloads/a.pdf': 'a' });
  b.select('Downloads/a.pdf');
  assert.match(await b.tell('copy these to a usb stick'), /I see no USB stick/);
  const two = await tools(t, { 'Downloads/a.pdf': 'a' }, { sticks: [{ drive: 'E', name: 'WORK' }, { drive: 'F', name: '' }] });
  two.select('Downloads/a.pdf');
  assert.match(await two.tell('copy these to a usb stick'), /There are 2: WORK \(E\) and drive F/);
});

test('the window of files is sorted by Explorer itself, and he says so only when it has', async (t) => {
  const b = await tools(t, { 'Downloads/a.pdf': 'a' });
  assert.match(await b.tell('sort these files by date'), /the newest first/);
  assert.match(await b.tell('make the icons bigger'), /bigger now/);
  assert.deepEqual(b.arranged.map((c) => [c.sort || c.view, c.id]), [['date', 7], ['up', 7]]);
  assert.match(script({ id: 7, sort: 'date', down: true }), /'7'.*prop:-System\.DateModified/);
  assert.match(script({ id: "7'; rm", view: 'up' }), /-eq '0'/);
  const ran = async (out) => arrange({ id: 7, sort: 'size' }, { run: (_, args, o, done) => done(null, out) });
  assert.deepEqual([await ran('True\r\n'), await ran('False\r\n'), await ran('')], [true, false, false]);
});

test('files that nobody has touched for a year are listed, the biggest first, and stay where they are', async (t) => {
  const b = await tools(t, { 'Downloads/setup.exe': 'x'.repeat(900), 'Downloads/tiny.txt': 'x', 'Downloads/new.txt': 'y', 'Documents/thesis.docx': 'x'.repeat(300) });
  const long = new Date(Date.now() - 500 * 864e5);
  for (const f of ['Downloads/setup.exe', 'Downloads/tiny.txt', 'Documents/thesis.docx']) fs.utimesSync(b.at(f), long, long);
  assert.match(await b.tell("find old files I don't use"), /^3 files have not been changed for a year in Downloads, Documents and on the desktop/);
  assert.match(await b.tell('show me the old files in my downloads'), /^2 files have not been changed/);
  assert.ok(fs.existsSync(b.at('Downloads/setup.exe')));
});
