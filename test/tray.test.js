'use strict';
// The sign beside the clock: its words and its menu follow what Bob does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { trayTip, trayMenu, barMenu } = require('../src/main/tray');
const does = Object.fromEntries(['toggle', 'type', 'stop', 'mic', 'tasks', 'home', 'settings', 'quit'].map((k) => [k, () => k]));
const names = (now) => trayMenu(now, does).filter((i) => i.click).map((i) => i.label);
const keys = 'Control+Shift+Space';

test('the words say what he is doing, in the room that Windows gives them', () => {
  for (const [now, words] of [
    [{ state: 'off', shortcut: keys }, 'Bob is resting\nCtrl+Shift+Space wakes him'],
    [{ state: 'ready' }, 'Bob is listening'],
    [{ state: 'ready', muted: true }, 'Bob is awake, the microphone is off'],
    [{ state: 'ready', dozing: true }, 'Bob is dozing\nSay “Hey Bob” or click'],
    [{ state: 'thinking', detail: '' }, 'Bob: Thinking'],
    [{ state: 'acting', detail: 'Opening Word' }, 'Bob: Opening Word'],
    [{ state: 'acting', detail: 'Clicking Save', plan: { steps: ['Open it', 'Fill it in'], at: 2 } }, 'Bob: Step 2 of 2: Fill it in'],
    [{ state: 'asking', question: 'Delete old.docx?' }, 'Bob asks: Delete old.docx?'],
    [{ state: 'ready', jobs: { items: [{ state: 'background' }, { state: 'done' }] } }, 'Bob: 1 job under way'],
  ]) assert.equal(trayTip(now), words);
  const long = 'Work out the answers and explain each one '.repeat(9), jobs = { items: [{ state: 'running' }, { state: 'waiting' }] };
  for (const now of [{ state: 'asking', question: long }, { state: 'acting', detail: long, jobs }]) assert.ok(trayTip(now).length <= 127, trayTip(now));
  assert.match(trayTip({ state: 'acting', detail: long, jobs }), /…\n2 jobs$/);
});

test('the menu offers what can be done now, and nothing else', () => {
  const always = ['Your tasks', 'Open Bob’s window', 'Settings', 'Quit Bob'];
  assert.deepEqual(names({ state: 'off' }), ['Wake Bob', 'Type to Bob', ...always]);
  assert.deepEqual(names({ state: 'ready' }), ['Let Bob rest', 'Type to Bob', 'Microphone', ...always]);
  assert.deepEqual(names({ state: 'ready', dozing: true }), ['Listen again', 'Type to Bob', ...always]);
  assert.deepEqual(names({ state: 'acting', detail: 'x' }), ['Let Bob rest', 'Stop everything', 'Type to Bob', 'Microphone', ...always]);
  assert.deepEqual(names({ state: 'asking', question: 'Send it?' }), ['Answer him', 'Stop everything', 'Microphone', ...always]);
  const menu = trayMenu({ state: 'ready', muted: true, shortcut: keys }, does), rest = menu.find((i) => i.label === 'Let Bob rest');
  assert.equal(menu.find((i) => i.label === 'Microphone').checked, false);
  assert.deepEqual([rest.accelerator, rest.registerAccelerator, rest.click()], [keys, false, 'toggle']);
  assert.equal(trayMenu({ state: 'acting', detail: 'Reading Q&A' }, does)[0].label, 'Bob: Reading Q&&A', 'or Windows takes the sign for a shortcut');
});

test('the menu is made when it is opened, and the words change with him', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.match(main, /tray\.on\('right-click', \(\) => tray\.popUpContextMenu\(menu\(\)\)\)/);
  assert.match(main, /for \(const ch of \['plan', 'jobs', 'approval'\]\) talk\.on\(ch, .*tellTray\(\)/);
});

test('a right-click on the bar offers what the sign beside the clock does, and where the bar stands', () => {
  const placed = [], menu = barMenu({ state: 'ready', muted: false }, { ...does, place: (at) => placed.push(at) }, { at: 1 });
  assert.ok(menu.some((i) => i.label === 'Let Bob rest') && !menu.some((i) => i.label === 'Quit Bob'), 'nobody ends him by a slip on the bar');
  assert.notEqual(menu.at(-1).type, 'separator');
  const where = menu.at(-1).submenu;
  assert.deepEqual(where.filter((i) => i.checked).map((i) => i.label), ['Right']);
  where[0].click();
  assert.deepEqual(placed, [0]);
  assert.deepEqual(barMenu({}, does, { writing: true }).map((i) => i.role).filter(Boolean), ['cut', 'copy', 'paste', 'selectAll']);
});
