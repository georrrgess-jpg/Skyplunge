'use strict';
// Spoken and typed menu paths through Session, the real worker on simulated
// controls, and the final point check. No desktop, microphone or provider.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk } = require('./aim-rig');
const { program, EDITOR, HAMBURGER, TREE_OF } = require('./pretend-menus');
const { menuRoute } = require('../src/main/menus/spoken');
const { walk } = require('../src/main/menus/walk');
const { match, bare } = require('../src/main/menus/names');
const { parseLine } = require('../src/main/parser');
const { assess, labelRisk } = require('../src/main/risk');

const entry = (name, y, more) => ({ type: 50011, name, x: 160, y, w: 140, h: 22, ...more });
const go = (r, line) => walk(r.agent, parseLine('menu ' + line), { notes: [] });

test('an explicit path is one command, without swallowing ordinary requests and extra instructions', () => {
  for (const [text, path] of [
    ['Open the File menu', 'File'],
    ['Could you choose Save As from the File menu?', 'File > Save As'],
    ['Click View, then Zoom, then Zoom In.', 'View > Zoom > Zoom In'],
    ['Click Edit, then Select All', 'Edit > Select All'],
    ['Open File > Open Recent', 'File > Open Recent'],
    ['Please open File → Export → PDF', 'File > Export > PDF'],
    ['Open the three dots menu and select Downloads', 'three dots > Downloads'],
  ]) {
    const route = menuRoute(text);
    assert.deepEqual(route?.lines, ['menu path ' + path], text);
    assert.equal(parseLine(route.lines[0]).explicit, true);
  }
  for (const text of ['Open file', 'Open the file then print', 'Open the Start menu', 'Open the dinner menu', 'Show your main menu',
    'Click Send', 'Open the File menu and email it', 'Open the file menu then delete all', 'Click File then Save if asked',
    'Click File then Print|Delete', 'Click File then Save\npress Delete', 'Choose Save As from the File menu and then sign in',
    'Where is the File menu?', 'Do not open the File menu', 'Show me the Help menu for Bob']) assert.equal(menuRoute(text), null, text);
});

test('direct typed and spoken paths use the menu walker through Session without a model turn', async (t) => {
  for (const [text, expected, spoken] of [
    ['Choose Save As from the File menu', '&File > Save &As...\tCtrl+Shift+S', false],
    ['Click File then Save As', '&File > Save &As...\tCtrl+Shift+S', true],
    ['Please open the View menu, then Zoom, then Zoom In.', '&View > Zoom > Zoom In\tCtrl+Plus', true],
    ['Open the File menu, then Export, then P D F', '&File > Export > PDF document', true],
    ['Click the three dots menu, then More tools, then dev tools', 'Settings and more > More tools > Developer tools', false],
  ]) {
    const r = await desk(t, []), p = program(r, structuredClone({ bar: EDITOR, buttons: HAMBURGER }));
    if (spoken) {
      r.talk.speechStart();
      r.talk.speechEnd(true);
      await r.talk.onFinal(text);
    } else await r.talk.submit(text, { direct: 'typed' });
    await r.idle();
    assert.deepEqual(p.chosen, [expected], text);
    assert.deepEqual([r.requests.length, r.asides.length, r.questions.length], [0, 0, 0]);
  }
});

test('indirect and rewritten requests do not get the direct menu route', async (t) => {
  for (const options of [{}, { direct: 'typed', reviewed: true }, { direct: 'spoken', by: { name: 'scheduled' } }]) {
    const r = await desk(t, []), p = program(r, { bar: structuredClone(EDITOR) });
    await r.talk.submit('Choose Save As from the File menu', options);
    await r.idle();
    assert.deepEqual([p.chosen, p.opened], [[], 0]);
  }
});

test('mnemonics and printed key hints leave the label intact, with no permission hidden inside a word', () => {
  for (const [raw, name] of [['Save &As… (Ctrl + Shift + S)', 'Save As'], ['✓ &Status Bar [F8]', 'Status Bar'],
    ['Open Recent… ▸', 'Open Recent'], ['R&&D', 'R&D'], ['Document (draft)', 'Document (draft)'], ['Zoom In Ctrl++', 'Zoom In']]) {
    assert.equal(bare(raw), name, raw);
  }
  for (const raw of ['D&elete\tDel', 'S&end', '&Löschen', 'P&ublish', 'B&uy']) assert.ok(labelRisk(raw), raw);
  assert.equal(labelRisk('R&&D'), null);
  assert.match(assess({ op: 'click', label: 'Do&n’t save' }), /without saving/);
  assert.match(assess({ op: 'click', label: 'Rep&lace' }, { windowTitle: 'Confirm Save As' }), /Replace the file/);
});

test('aliases are exact in menu mode, and different matching labels stay separate choices', () => {
  const find = (names, wanted) => match(names.map((s, i) => entry(s, 40 + 30 * i)), [wanted], { loose: false });
  assert.equal(find(['&Datei'], 'the File menu').item.name, '&Datei');
  assert.equal(find(['Open Recent ►'], 'Recent files').item.y, 40);
  assert.equal(find(['File name extensions'], 'File extensions').item.y, 40);
  assert.equal(find(['Application Menu'], 'the hamburger menu').item.y, 40);
  assert.equal(find(['⋮'], 'the three dots menu').item.y, 40);
  assert.equal(find(['More options', 'Settings and more'], 'three dots').many.length, 2);
  assert.equal(find(['Preferences', 'Options'], 'settings').many.length, 2);
  assert.equal(find(['Save all'], 'save'), null);
});

test('shortcuts distinguish current native entries and never send keys or silently override a conflicting label', async (t) => {
  const r = await desk(t, []), p = program(r, { bar: [{ name: 'Edit', sub: [
    { name: 'Find', keys: 'Ctrl+F' }, { name: 'Find', keys: 'Ctrl+Shift+F' }, { name: 'Replace…\tCtrl+H' },
  ] }] });
  const first = await go(r, 'Edit > Find (Control + Shift + F)');
  assert.equal(first.keys, 'Ctrl+Shift+F');
  assert.equal((await go(r, 'Edit > Ctrl+H')).keys, 'Ctrl+H');
  assert.deepEqual(p.chosen, ['Edit > Find', 'Edit > Replace…\tCtrl+H']);
  assert.deepEqual(r.log.filter((s) => s.startsWith('key ')), []);
  const a = entry('Find', 40, { keys: 'Ctrl+F' });
  assert.equal(match([entry('&File', 40, { key: 'Alt+F' })], ['File (Alt+F)']).item.name, '&File');
  assert.equal(match([a], ['Find (Ctrl+H)']), null);
  assert.equal(match([a, { ...a, y: 70 }], ['Ctrl+F']).many.length, 2);
  assert.equal(match([entry('D&elete', 40, { keys: 'Ctrl+D' })], ['Ctrl+D']), null);
});

test('an icon-only menu uses its tooltip and retains the real identity for expansion', async (t) => {
  const r = await desk(t, []), p = program(r, { buttons: [{ name: '', own: 'btnMore', help: 'Settings and more (Alt+F)', sub: [{ name: 'Downloads' }] }] });
  const result = await go(r, 'path three dots > Downloads');
  assert.deepEqual(result.names, ['Settings and more', 'Downloads']);
  assert.deepEqual(p.chosen, [' > Downloads']);
});

test('an already open menu cannot supply a missing command from the window behind it', async (t) => {
  const r = await desk(t, []), p = program(r, { bar: [{ name: 'File', sub: [{ name: 'New' }] }], buttons: [{ name: 'Export' }] });
  p.fixed[0].onClick();
  assert.deepEqual((await go(r, 'File')).things.map((it) => it.name), ['New']);
  await assert.rejects(go(r, 'File > Export'), /no "Export" in File/);
  assert.deepEqual(p.chosen, []);
});

test('an already open tree branch cannot pick an item under another branch even when the name is unique', async (t) => {
  const r = await desk(t, []), p = program(r, { tree: structuredClone(TREE_OF) });
  await go(r, 'Editor');
  await go(r, 'General');
  await assert.rejects(go(r, 'General > Fonts'), /no "Fonts" in General/);
  assert.deepEqual(p.chosen, []);
});

test('same-window entries reported off screen until the parent opens count as newly visible', async (t) => {
  const hits = [], hidden = entry('Recent files', 80, { away: true, onClick: () => hits.push('recent') });
  const file = entry('File', 24, { open: 0, onExpand: () => { hidden.away = false; file.open = 1; } });
  const r = await desk(t, [file, hidden]);
  await go(r, 'File > Open Recent');
  assert.deepEqual(hits, ['recent']);
});

test('a changed shortcut at the final pointer check cannot inherit a click', async (t) => {
  const r = await desk(t, []), p = program(r, { bar: [{ name: 'Edit', sub: [{ name: 'Find', keys: 'Ctrl+F' }] }] });
  r.input.click = async (x, y, options) => {
    r.things.find((it) => it.front).keys = 'Ctrl+H';
    await options.sure();
    assert.fail('the control changed');
  };
  await assert.rejects(go(r, 'Edit > Find (Ctrl+F)'), /changed or disappeared/);
  assert.deepEqual(p.chosen, []);
});

test('a direct menu request still asks before a mnemonic Delete command and observes refusal', async (t) => {
  const r = await desk(t, []), p = program(r, { bar: [{ name: 'Edit', sub: [{ name: 'D&elete\tDel' }] }] });
  r.talk.on('approval', (a) => { if (a) setTimeout(() => r.agent.answer(false), 5); });
  await r.talk.submit('Select Delete from the Edit menu', { direct: 'typed' });
  await r.idle();
  assert.equal(r.questions.length, 1);
  assert.match(r.questions[0].question, /Delete/);
  assert.deepEqual(p.chosen, []);
  assert.equal(r.requests.length, 0);
  assert.equal(r.agent.trail.noReplay, true);
});

test('a duplicate, a changed window or a leaf in the middle stops the direct path without a model retry', async (t) => {
  for (const cause of ['duplicate', 'window', 'leaf', 'root']) {
    const r = await desk(t, []);
    const sub = cause === 'root' ? undefined : cause === 'duplicate' ? [{ name: 'Export' }, { name: 'Export' }] : [{ name: 'Export' }];
    const p = program(r, { bar: [{ name: 'File', sub }] });
    if (cause === 'window') {
      const { grab } = r.agent.screen;
      r.agent.screen.grab = async () => { r.input.title = 'Another document'; return grab(); };
    }
    await r.talk.submit(cause === 'leaf' ? 'Click File then Export then PDF' : 'Choose Export from the File menu', { direct: 'typed' });
    await r.idle();
    assert.deepEqual([p.chosen, r.requests.length, r.agent.trail.noReplay], [[], 0, true], cause);
    assert.equal(p.opened, ['window', 'root'].includes(cause) ? 0 : 1, cause);
    assert.match(r.captions.at(-1), /couldn’t verify/);
  }
});
