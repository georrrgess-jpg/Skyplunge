'use strict';
// Whole ways through menus in one command.
const test = require('node:test');
const assert = require('node:assert');
const { desk } = require('./aim-rig');
const { program, EDITOR, RIBBON, TREE_OF, FILES, HAMBURGER } = require('./pretend-menus');
const { parseLine } = require('../src/main/parser');
const { bare, match } = require('../src/main/menus/names');

const clicks = (r) => r.log.filter((l) => /^(?:left|right|double)/.test(l));
async function open(t, what, more) {
  const r = await desk(t, []), p = program(r, { ...structuredClone(what), ...more });
  return { r, p };
}

test('a way is read in the forms that a model writes it in', () => {
  const way = (s) => parseLine(s);
  assert.deepStrictEqual(way('menu File > Export > PDF').path, [['File'], ['Export'], ['PDF']]);
  assert.deepStrictEqual(way('menu "File" → Save as|Speichern unter').path, [['File'], ['Save as', 'Speichern unter']]);
  assert.deepStrictEqual([way('menu on report.docx > Rename').on, way('menu on report.docx > Rename').path], [['report.docx'], [['Rename']]]);
  assert.deepStrictEqual([way('menu View > Status bar = off').turn, way('menu View > Status bar: on').turn, way('menu View').turn], [false, true, undefined]);
  assert.deepStrictEqual(way('menu For developers > Terminal').path, [['For developers'], ['Terminal']]);
  assert.throws(() => way('menu'), /needs the way/);
});

test('names are compared without what a menu adds to them', () => {
  for (const [raw, name] of [['&File', 'File'], ['Save &As...\tCtrl+Shift+S', 'Save As'], ['Datei(D)', 'Datei'], ['Print… Ctrl+P', 'Print'], ['Refresh F5', 'Refresh'], ['R&&D', 'R&D'], ['Open Recent ►', 'Open Recent'], ['Drag & drop', 'Drag & drop']]) assert.strictEqual(bare(raw), name);
  const things = ['&Datei', 'Speichern\tStrg+S', 'Speichern &unter...', 'Beenden'].map((name, i) => ({ name, type: 50011, x: 50, y: i * 30, w: 90, h: 20 }));
  const said = (n) => match(things, [n])?.item && bare(match(things, [n]).item.name);
  assert.deepStrictEqual(['File', 'Save', 'Save as', 'Exit', 'Print'].map(said), ['Datei', 'Speichern', 'Speichern unter', 'Beenden', undefined]);
});

test('a way through three levels is gone in one command, from inside', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  const sent = await r.run('menu File > Export > PDF document');
  assert.deepStrictEqual(p.chosen, ['&File > Export > PDF document']);
  assert.ok(!/failed/.test(sent), sent);
  assert.strictEqual(p.levels.length, 0);
  assert.strictEqual(clicks(r).filter((l) => /File|Export$/.test(l)).length, 0, 'the levels open without the mouse');
});

test('a program that opens nothing by itself gets the key or the mouse, and one that only says so too', async (t) => {
  for (const how of ['mouse', 'liar']) {
    const { r, p } = await open(t, { bar: EDITOR }, { how, lag: 60 });
    const sent = await r.run('menu View > Zoom > Zoom in');
    assert.deepStrictEqual(p.chosen, ['&View > Zoom > Zoom In\tCtrl+Plus'], `${how}: ${sent}`);
  }
});

test('what is slow to open is waited for, and no longer than it takes', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { lag: 350 });
  const sent = await r.run('menu File > Export > Web page > One file');
  assert.deepStrictEqual(p.chosen, ['&File > Export > Web page > One file'], sent);
});

test('a miss tells what there is and closes the menu again', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  const sent = await r.run('menu File > Export > Spreadsheet');
  assert.match(sent, /no \\"Spreadsheet\\" in File > Export/);
  assert.match(sent, /Image, PDF document, Web page >/);
  assert.deepStrictEqual([p.chosen, p.levels.length], [[], 0]);
});

test('a greyed entry is told as such, and not pressed', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  const sent = await r.run('menu File > Save');
  assert.match(sent, /\\"Save\\" in File is greyed out/);
  assert.deepStrictEqual([p.chosen, p.levels.length], [[], 0]);
});

test('a tick is only touched when it is not as it should be', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  assert.match(await r.run('menu View > Status bar = on'), /\\"Status Bar\\" was on already/);
  assert.deepStrictEqual([p.chosen, p.levels.length], [[], 0]);
  await r.run('menu Format > Word wrap = on');
  assert.deepStrictEqual(p.chosen, ['F&ormat > Word Wrap']);
});

test('the pages of a ribbon and what drops down from it', async (t) => {
  const { r, p } = await open(t, { tabs: RIBBON });
  await r.run('menu Layout > Orientation > Landscape', 'menu Home > Paste');
  assert.deepStrictEqual(p.chosen, ['Layout > Orientation > Landscape', 'Home > Paste']);
});

test('in a tree the branch that was opened counts, not another of the same name', async (t) => {
  const { r, p } = await open(t, { tree: TREE_OF });
  const sent = await r.run('menu Editor > Advanced > Tabs and indents');
  assert.deepStrictEqual(p.chosen, ['Editor > Advanced > Tabs and indents'], sent);
});

test('right-click menus, also what Windows 11 keeps under Show more options', async (t) => {
  const { r, p } = await open(t, { items: FILES });
  await r.run('menu on plan.xlsx > Rename');
  const sent = await r.run('menu on report.docx > Properties');
  assert.deepStrictEqual(p.chosen, ['plan.xlsx > Rename', 'report.docx > Show more options > Properties'], sent);
});

test('what stands in no bar is looked for in the hamburger menu, once', async (t) => {
  const { r, p } = await open(t, { buttons: HAMBURGER });
  const sent = await r.run('menu More tools > Developer tools');
  assert.deepStrictEqual(p.chosen, ['Settings and more > More tools > Developer tools'], sent);
  assert.match(await r.run('menu Bookmarks'), /no \\"Bookmarks\\"/);
  assert.strictEqual(p.levels.length, 0);
});

test('deleting still asks first, also at the end of a menu', async (t) => {
  const { r, p } = await open(t, { items: FILES });
  const asked = await r.runAndAgree('menu on plan.xlsx > Delete');
  assert.strictEqual(asked.length, 1);
  assert.match(asked[0], /Delete.*plan\.xlsx/);
  assert.deepStrictEqual(p.chosen, ['plan.xlsx > Delete']);
});

test('who wants to be asked about everything is asked once about the whole way', async (t) => {
  const r = await desk(t, [], { approval: 'always' }), p = program(r, { bar: structuredClone(EDITOR) });
  const asked = await r.runAndAgree('menu File > Export > PDF document');
  assert.deepStrictEqual(asked, ['Going to File > Export > PDF document?']);
  assert.strictEqual(p.chosen.length, 1);
});

test('a menu by itself is opened and told', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  const sent = await r.run('menu File');
  assert.match(sent, /File is open, with: New, Open, Open Recent >, Save \(greyed out\), Save As, Export >, Print, Exit/);
  assert.strictEqual(p.levels.length, 1);
});

test('a way that worked is known the next time, also from its last name alone, and dropped when it is gone', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR });
  await r.run('menu View > Zoom > Zoom in');
  const { lessons } = r.agent;
  assert.deepStrictEqual(lessons.list.map((l) => [l.not, l.but]), [['press Zoom In', 'menu View > Zoom > Zoom In']]);
  await r.run('menu Zoom in');
  const sent = await r.run('menu Tools > Zoom in');
  assert.strictEqual(p.chosen.length, 3, sent);
  assert.match(sent, /\\"Zoom In\\" is under View > Zoom here/);
  assert.match(lessons.about(lessons.list[0].app, 'please zoom in a bit').map((l) => l.text).join(), /menu View > Zoom > Zoom In/);
  assert.deepStrictEqual(lessons.about(lessons.list[0].app, 'what is new?'), []);
  // The program was changed: it is no more where it was.
  const now = program(r, { bar: [{ name: 'View', sub: [{ name: 'Status Bar' }] }] });
  assert.match(await r.run('menu Zoom in'), /failed/);
  assert.deepStrictEqual([lessons.list, now.chosen], [[], []]);
});

test('names of files and people on the way are not kept', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR, items: FILES });
  await r.run('menu File > Open recent > plan.md', 'menu on plan.xlsx > Rename');
  assert.strictEqual(p.chosen.length, 2);
  assert.deepStrictEqual(r.agent.lessons.list, []);
});
