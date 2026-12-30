'use strict';
// Open on what Bob has made: nothing starts at a click that Windows would run, however its name is written.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { runs, openMade } = require('../src/main/craft/opened');

test('what Windows would run is shown in its folder, with a word about it', async () => {
  for (const f of ['a.js', 'a.JS', 'a.hta', 'a.py', 'a.pyw', 'a.cmd', 'a.bat', 'a.ps1', 'a.lnk', 'a.vbs', 'a.url', 'a.js.', 'a.js ', 'a.js. .', 'a.js::$DATA', 'note.txt:x.js', 'C:\\Users\\me\\Bob\\a.WSF', 'photo.png.exe']) {
    const did = [], ctx = { files: { open: async () => did.push('open') }, shell: { showItemInFolder: () => did.push('show') } };
    assert.ok(runs(f), f);
    assert.match(await openMade(ctx, f), /something that runs/, f);
    assert.deepEqual(did, ['show'], f);
  }
});

test('what is only read or looked at opens as before', async () => {
  for (const f of ['a.html', 'a.pdf', 'a.pptx', 'a.docx', 'a.xlsx', 'a.png', 'a.wav', 'a.mp4', 'a.blend', 'a.ipynb', 'a.stl', 'a.tex', 'a.csv', 'a.mid', 'a.svg', 'js', 'Notes on a.js files.txt']) {
    const did = [];
    assert.equal(await openMade({ shell: { openPath: async () => (did.push('open'), ''), showItemInFolder: () => did.push('show') } }, f), '', f);
    assert.deepEqual(did, ['open'], f);
  }
});
