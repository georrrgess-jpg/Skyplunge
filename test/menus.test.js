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

test('repeated entries can be named by direction and a partial name cannot widen a destructive command', () => {
  const names = ['Open', 'Details', 'Open', 'Delete all'], things = names.map((name, i) => ({ name, type: 50011, x: 200, y: 100 + i * 30, w: 160, h: 24 }));
  assert.strictEqual(match(things, ['Open below Details']).item.y, 160);
  assert.strictEqual(match(things, ['Open above Details']).item.y, 100);
  assert.strictEqual(match(things, ['Open']).many.length, 2);
  assert.strictEqual(match(things, ['Delete']), null);
  assert.strictEqual(match(things, ['Delete al']), null);
  assert.strictEqual(match(things, ['Delete all']).item.y, 190);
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

test('a tick that only shows the old way, as in the menus of Windows, is not turned round', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { ticks: 'state' });
  await r.run('menu Format > Word wrap = on');
  assert.deepStrictEqual(p.chosen, ['F&ormat > Word Wrap']);
  assert.match(await r.run('menu Format > Word wrap = on'), /\\"Word Wrap\\" was on already/);
  assert.match(await r.run('menu View > Status bar = on'), /\\"Status Bar\\" was on already/);
  assert.deepStrictEqual([p.chosen.length, p.levels.length], [1, 0]);
  await r.run('menu View > Status bar = off');
  assert.deepStrictEqual(p.chosen.slice(1), ['&View > Status Bar']);
});

test('where a program does not say whether a tick is there, nothing is pressed', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { ticks: 'none' });
  assert.match(await r.run('menu View > Status bar = on'), /does not tell whether \\"Status Bar\\" is on/);
  assert.match(await r.run('menu View > Status bar = off'), /does not tell whether \\"Status Bar\\" is on/);
  assert.deepStrictEqual([p.chosen, p.levels.length], [[], 0]);
  await r.run('menu View > Status bar');
  assert.strictEqual(p.chosen.length, 1, 'without that it is pressed as any other');
});

test('an entry that says that it is out of view while the menu is being drawn, or always, is pressed and never scrolled to', async (t) => {
  for (const hides of [200, Infinity]) for (const how of ['mouse', 'inside']) {
    const { r, p } = await open(t, { bar: EDITOR }, { hides, how, toggles: true });
    const sent = await r.run('menu File > Export > Web page > One file');
    assert.deepStrictEqual(p.chosen, ['&File > Export > Web page > One file'], `${hides} ${how}: ${sent}`);
    assert.match(await r.run('menu File > Export > Spreadsheet'), /Image, PDF document, Web page/);
    assert.deepStrictEqual([p.levels.length, r.log.includes('wheel')], [0, false]);
  }
});

test('an entry that is really out of view in a long menu is gone to with the arrow keys', async (t) => {
  const { r, p } = await open(t, { bar: [{ name: 'Fonts', sub: [{ name: 'Arial' }, { name: 'Verdana', away: true }] }] }, { how: 'mouse' }), { combo } = r.input;
  let downs = 0;
  r.input.combo = async (k, signal) => {
    await combo(k, signal);
    if (k[0] === 'down' && ++downs === 3) Object.assign(r.things.find((e) => e.name === 'Verdana'), { away: false });
  };
  Object.assign(r.agent.uia, { act: async () => '' });
  const sent = await r.run('menu Fonts > Verdana');
  assert.deepStrictEqual([p.chosen, r.log.includes('wheel')], [['Fonts > Verdana'], false], sent);
});

test('a menu that was left open, and that its key closes, is opened again', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { how: 'mouse', toggles: true });
  r.things.find((e) => e.name === '&File').onClick();
  const sent = await r.run('menu File > Export > PDF');
  assert.deepStrictEqual(p.chosen, ['&File > Export > PDF document'], sent);
});

test('a menu that stays open after something in it was chosen is closed', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { stays: true });
  await r.run('menu File > Export > PDF');
  assert.deepStrictEqual([p.chosen, p.levels.length], [['&File > Export > PDF document'], 0]);
});

test('a menu in a window that does not look like one is found, and closed again', async (t) => {
  for (const how of ['mouse', 'inside']) {
    const { r, p } = await open(t, { bar: EDITOR }, { strange: true, how, toggles: true });
    assert.match(await r.run('menu File > Export > Spreadsheet'), /Image, PDF document, Web page/);
    assert.strictEqual(p.levels.length, 0, how);
    await r.run('menu File > Export > PDF');
    assert.deepStrictEqual(p.chosen, ['&File > Export > PDF document']);
  }
});

test('a File button that says that it opened and did not is clicked, and an empty list is never told as a menu', async (t) => {
  const buttons = [{ name: 'File tab', sub: [{ name: 'New' }, { name: 'Save as' }] }];
  const one = await open(t, { buttons }, { how: 'liar', lag: 300 });
  assert.match(await one.r.run('menu File'), /File tab is open, with: New, Save as/);
  const two = await open(t, { buttons }, { mute: true }), sent = await two.r.run('menu File');
  assert.match(sent, /File tab opened, but this program does not tell what is in it/);
  assert.doesNotMatch(sent, /is open, with/);
  assert.strictEqual(two.p.levels.length, 0, 'and it is closed again');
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
  assert.match(await r.run('press Zoom in'), /it was in a menu here before: `menu View > Zoom > Zoom In`/);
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
  // Neither from a file that somebody has changed.
  const { Lessons } = require('../src/main/lessons'), file = require('node:path').join(require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'bob-ways-')), 'lessons.json');
  const way = (not, but) => ({ app: 'paint', not, but, n: 1, at: Date.now(), way: true });
  require('node:fs').writeFileSync(file, JSON.stringify({ version: 1, list: [way('press Zoom In', 'menu View > Zoom In'), way('press Transfer 500', 'menu View > Transfer 500')] }));
  const loaded = new Lessons(file);
  assert.deepStrictEqual(loaded.list.map((l) => l.but), ['menu View > Zoom In']);
  assert.deepStrictEqual(loaded.wayTo('paint', ['zoom in']), ['View', 'Zoom In']);
  assert.strictEqual(loaded.forget(), 1);
});

// --- what is on the screen ---------------------------------------------------------------------------------------------
const { page } = require('./pretend-scan');
const { el, KINDS } = require('./aim-rig');

test('an icon without a name is listed by its help text, and pressed by it', async (t) => {
  const r = await desk(t, []);
  let undone = 0;
  r.things = [el(KINDS.BUTTON, '', 100, 40, { help: 'Undo (Ctrl+Z)', onClick: () => undone++ }), el(KINDS.BUTTON, '', 200, 40, { own: 'btnToggleSidebar' }), el(KINDS.BUTTON, 'Save', 300, 40)];
  const sent = await r.run('list');
  assert.match(sent, /1 Undo 100,40/);
  assert.match(sent, /2 Toggle sidebar 200,40/);
  await r.run('press Undo');
  assert.strictEqual(undone, 1);
});

test('what is out of view is told, and a long list makes the one that is asked for', async (t) => {
  const r = await desk(t, []), chosen = [];
  r.things = [el(KINDS.BUTTON, 'Save', 300, 40), el(KINDS.BUTTON, 'Back', 400, 40), el(KINDS.BUTTON, 'Next', 500, 40), el(KINDS.ITEM, 'Zanzibar time', 100, 2000, { away: true, selected: false })];
  assert.match(await r.run('list zanzibar'), /Out of view, and `press` scrolls there: Zanzibar time/);
  const far = el(KINDS.ITEM, 'Tahiti', 100, 1800, { away: true, selected: false, virtual: true, onClick: () => chosen.push('Tahiti') });
  r.things = [el(50008, 'Zones', 100, 300, { h: 400, holds: (n) => (n === 'Tahiti' ? far : null) }), el(KINDS.ITEM, 'Berlin', 100, 200, { selected: false }), el(KINDS.ITEM, 'Cairo', 100, 230, { selected: false }), el(KINDS.ITEM, 'Delhi', 100, 260, { selected: false })];
  await r.run('menu Tahiti');
  assert.ok(r.did.includes('realise Tahiti'), r.did.join());
  assert.deepStrictEqual(chosen, ['Tahiti']);
});

test('a program that draws itself is read from the picture, and its menus are gone through by what is written', async (t) => {
  const r = await desk(t, []), clicked = [];
  let shows = 'bar';
  const pages = { bar: [['File', 20, 10], ['Edit', 90, 10], ['Score', 160, 10]], file: [['File', 20, 10], ['Edit', 90, 10], ['Score', 160, 10], ['Open score...', 20, 50], ['Export', 20, 80]] };
  Object.assign(r.agent, { reader: { read: async () => page(pages[shows], { joined: true, w: 1000, h: 500 }) } });
  r.agent.screen.full = async () => Buffer.from('png');
  r.input.click = async (x, y) => (clicked.push([x, y]), (shows = shows === 'bar' ? 'file' : 'bar'));
  assert.match(await r.run('list'), /read from the picture.*File 40,\\d+\\\\nEdit 1\\d\\d,|File \d+,\d+\\nEdit \d+,\d+\\nScore \d+,\d+/);
  const sent = await r.run('menu File > Open score');
  assert.strictEqual(clicked.length, 2, sent);
  assert.ok(Math.abs(clicked[1][1] - 60) < 12, String(clicked));
  assert.match(sent, /Went by what is written there: File > Open score/);
});

test('OCR waits for the submenu and ignores a matching word in the document behind it', async (t) => {
  const { walkWritten } = require('../src/main/menus/written');
  const r = await desk(t, []), clicked = [], bar = [['File', 20, 10], ['Export', 200, 310]];
  let looks = 0;
  r.agent.reader = { read: async () => page(clicked.length && ++looks >= 2 ? [...bar, ['Export', 20, 60]] : bar, { joined: true, w: 1000, h: 500 }) };
  r.agent.screen.full = async () => Buffer.from('png');
  r.input.click = async (x, y, options) => { await options.sure(); clicked.push([x, y]); };
  const batch = { notes: [], shot: { bounds: { x: 0, y: 0, width: 1000, height: 500 } } };
  await walkWritten(r.agent, [['File'], ['Export']], batch);
  assert.equal(clicked.length, 2);
  assert.ok(clicked[1][1] < 100, String(clicked));
});

test('a drawn menu that disappears under the pointer is never clicked through', async (t) => {
  const { walkWritten } = require('../src/main/menus/written');
  const r = await desk(t, []);
  let visible = true, clicks = 0;
  r.agent.reader = { read: async () => page([[visible ? 'Export' : 'Discard', 20, 40]], { joined: true, w: 1000, h: 500 }) };
  r.agent.screen.full = async () => Buffer.from('png');
  r.input.click = async (x, y, options) => { visible = false; await options.sure(); clicks++; };
  await assert.rejects(walkWritten(r.agent, [['Export']], { notes: [], shot: { bounds: { x: 0, y: 0, width: 1000, height: 500 } } }), /moved or disappeared/);
  assert.equal(clicks, 0);
});

/** Move or replace the menu item after the pointer starts travelling, just before the real button check. */
async function changingMenu(t, change, turn) {
  const { walk } = require('../src/main/menus/walk');
  const { r, p } = await open(t, { bar: [{ name: 'View', sub: [{ name: 'Details', own: 'view-details', on: false }] }] });
  const { click } = r.input;
  let moved = false;
  r.input.click = async (x, y, options) => {
    if (!moved) {
      moved = true;
      change(r.things.find((it) => it.front), r, p);
    }
    await options.sure();
    await click(x, y, options);
  };
  const go = () => walk(r.agent, { path: [['View'], ['Details']], turn }, { notes: [] });
  return { go, r, p };
}

test('a moving command can be reacquired once in the same menu', async (t) => {
  const { go, p, r } = await changingMenu(t, (item) => { item.x += 250; });
  await go();
  assert.deepStrictEqual([clicks(r), p.chosen], [['left Details'], ['View > Details']]);
});

test('a closing menu never passes a click to an identically named control underneath', async (t) => {
  const { go, p, r } = await changingMenu(t, (item, rig, program) => {
    program.shut(0);
    rig.things.push({ ...item, front: false });
  });
  await assert.rejects(go(), /changed or disappeared/);
  assert.deepStrictEqual([clicks(r), p.chosen], [[], []]);
});

test('a changed, disabled, duplicated or newly checked menu entry is not pressed', async (t) => {
  for (const change of [
    (it) => { it.own = 'unrelated'; }, (it) => { it.off = true; }, (it) => { it.toggle = 1; },
    (it, r) => { it.y += 80; r.things.push({ ...it, y: it.y + 60 }); },
  ]) {
    const { go, p, r } = await changingMenu(t, change, true);
    await assert.rejects(go(), /Check the menu again/);
    assert.deepStrictEqual([clicks(r), p.chosen], [[], []]);
  }
});

test('OCR can follow a moving submenu when another entry moves with it and the new point is verified', async (t) => {
  const { walkWritten } = require('../src/main/menus/written');
  const r = await desk(t, []), pressed = [], bar = [['File', 20, 10]];
  let left = 20, glides = 0;
  r.agent.reader = { read: async () => page(pressed.length ? [...bar, ['Export', left, 50], ['Print', left, 80]] : bar) };
  r.agent.screen.full = async () => Buffer.from('png');
  r.input.click = async (x, y, options) => {
    if (++glides === 2) left = 200;
    await options.sure();
    pressed.push([x, y]);
  };
  await walkWritten(r.agent, [['File'], ['Export']], { notes: [], shot: { bounds: { x: 0, y: 0, width: 1000, height: 500 } } });
  assert.deepStrictEqual(pressed, [[40, 20], [230, 60]]);
  assert.strictEqual(glides, 3);
});

test('a single shifted document word or a newly ambiguous OCR label cannot stand in for a menu entry', async (t) => {
  const { walkWritten } = require('../src/main/menus/written');
  for (const behind of [true, false]) {
    const r = await desk(t, []), pressed = [], bar = [['File', 20, 10]];
    let pointing = false;
    r.agent.reader = { read: async () => page(!pressed.length ? [...bar, ...(behind ? [['Export', 200, 300]] : [])] :
      [...bar, ['Export', 20, 70], ...(pointing ? [['Export', 20, 120]] : [])]) };
    r.agent.screen.full = async () => Buffer.from('png');
    r.input.click = async (x, y, options) => {
      pointing = !!pressed.length;
      await options.sure();
      pressed.push([x, y]);
    };
    await assert.rejects(walkWritten(r.agent, [['File'], ['Export']], { notes: [], shot: { bounds: { x: 0, y: 0, width: 1000, height: 500 } } }), /not written|moved or disappeared/);
    assert.deepStrictEqual(pressed, [[40, 20]]);
  }
});

test('two windows that tell of the same entry in the same place offer one thing to press', () => {
  const entry = (more) => ({ name: 'Properties', type: 50011, x: 200, y: 100, w: 160, h: 24, front: true, ...more });
  const outer = entry({ layer: 1, automationId: 'a' }), inner = entry({ layer: 2, automationId: 'b' });
  assert.strictEqual(match([outer, inner], ['Properties']).item, outer);
  assert.strictEqual(match([outer, { ...inner, y: 160 }], ['Properties']).many.length, 2, 'elsewhere it is another one');
  assert.strictEqual(match([{ ...inner, front: false }, outer], ['Properties']).item, outer, 'what lies on top comes before what is behind the menu');
});

test('a menu that does not say that it opens is only looked into, and nothing in it is pressed', async (t) => {
  const { r, p } = await open(t, { bar: EDITOR }, { how: 'mouse', lag: 40 }), batch = () => ({ signal: new AbortController().signal, notes: [] });
  const { walk } = require('../src/main/menus/walk');
  const got = await walk(r.agent, { path: [['File']], exact: true, look: true }, batch());
  assert.ok(got.things?.some((x) => /Print/.test(x.name)), JSON.stringify(got));
  assert.deepStrictEqual(p.chosen, []);
});

test('what puts up a window in an older .NET program is pressed with the mouse, or the program would fall silent', async (t) => {
  for (const [kind, inside] of [['WindowsForms10.Window.8.app.0.1', 0], ['Notepad', 1]]) {
    const { r, p } = await open(t, { bar: EDITOR }), { input } = r.agent;
    input.raw = Object.assign(Object.create(input.raw || {}), { classOf: () => kind });
    let asked = 0;
    r.agent.uia.canPress = () => (asked++, false);
    await r.run('menu File > Save As');
    assert.deepStrictEqual(p.chosen, ['&File > Save &As...\tCtrl+Shift+S'], kind);
    assert.strictEqual(asked, inside, kind);
  }
});

test('an entry of such a program that is told to lie under something is clicked all the same, but only in its own menu', async (t) => {
  for (const mine of [true, false]) {
    const { r, p } = await open(t, { bar: EDITOR }), { input, uia } = r.agent, inside = [], { act } = uia;
    input.raw = Object.assign(Object.create(input.raw || {}), { classOf: () => 'WindowsForms10.Window.8.app.0.1' });
    input.windowAt = () => (mine ? 99 : 7);
    uia.lookAt = async () => ({ mine: false, name: 'Pretend', type: 50032 });
    uia.around = async () => false;
    uia.act = async function (h, hit, how) { if (how === 'press') inside.push(hit.name); return act.call(this, h, hit, how); };
    await r.run('menu File > Save As');
    assert.strictEqual(clicks(r).length, mine ? 1 : 0, `${clicks(r)}`);
    if (mine) assert.deepStrictEqual([p.chosen, inside], [['&File > Save &As...\tCtrl+Shift+S'], []]);
  }
});
