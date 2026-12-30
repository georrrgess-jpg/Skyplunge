'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');

let commandIndex, commands, index;
test.before(async () => {
  ({ commandIndex } = await import('../src/renderer/home/start-commands.js'));
  ({ COMMANDS: commands } = await import('../src/renderer/palette.js'));
  index = commandIndex([...new Set(commands.map((c) => c.page).filter(Boolean))]);
});

test('Start preserves each available palette command with exactly one safe choice', () => {
  assert.deepEqual(index.find('/'), index.all);
  assert.equal(index.all.length, commands.length);
  assert.equal(new Set(index.all.map((c) => c.text)).size, commands.length);
  for (const c of index.all) {
    assert.equal(!!c.draft + !!c.target, 1, c.text);
    assert.equal(index.find(c.text)[0], c, c.text);
    if (c.target) assert.ok(c.target === c.page || ['settings', 'tasks'].includes(c.target));
    else assert.equal(c.draft, c.fill || c.say);
  }
  const ring = index.all.find((c) => c.text === 'Ring at your mouse');
  assert.deepEqual([ring.target, ring.part], ['settings', 's-ring'], 'a part of a page is opened as that part');
  assert.equal(index.find('settings')[0].part, undefined, 'and “settings” means all of them');
  const limited = commandIndex(['start']);
  for (const q of ['Dinner planner', 'widgets', 'paperwork', 'come out and play', 'Camera', 'Cost coach']) {
    assert.deepEqual(limited.find(q), [], q);
  }
  assert.equal(limited.find('Reminder')[0].draft, 'Remind me to ');
});

test('common spellings and plain requests rank the corresponding tool or editable draft first', () => {
  const cases = [
    ['open', 'Open '], ['/tim', 'Set a timer for '], ['Remind me', 'Remind me to '],
    ['Show me first', 'Show me first, '], ['show me my dinner plan', 'dinner'], ['plan dinner', 'dinner'],
    ['open my dinner plan thing', 'dinner'], ['could you pull up that dinner plan thing you have?', 'dinner'],
    ['Dniner planner', 'dinner'], ['diner', 'dinner'], ['dinner plánner', 'dinner'], ['meal prep', 'dinner'],
    ['How do I open the cost coach?', 'coach'], ['save money', 'coach'], ['take a photo', 'camera'],
    ['Daily saver', 'coach'], ['Spending breakdown', 'coach'], ['Spending history', 'coach'],
    ['What can I cook with what I have?', 'dinner'],
    ['take a screen shot', 'Take a screenshot'], ['What is on my screen?', 'What’s on my screen?'],
    ['help with forms', 'paperwork'], ['my to-do list', 'tasks'],
    ['widgtes', 'widgets'], ['show me settings', 'settings'], ['plan my meals', 'dinner'],
  ];
  for (const [q, want] of cases) {
    const first = index.find(q)[0];
    assert.equal(first?.target || first?.draft, want, q);
  }
});

test('every tool that has a page can be found by its name on Start, and put among the pins', async () => {
  const { TOOLS } = await import('../src/renderer/appearance.js');
  const there = new Set(index.all.filter((c) => c.target).map((c) => c.target));
  assert.deepEqual(Object.keys(TOOLS).filter((name) => !there.has(name)), []);
  for (const [q, want] of [['your files', 'files'], ['search my documents', 'files'], ['skills', 'skills'], ['record a routine', 'skills']]) assert.ok(index.find(q).slice(0, 3).some((c) => c.target === want), q);
  assert.equal(index.find('ask my own files')[0].draft, 'What do my files say about ', 'and the sentence to begin with is still there');
});

test('a partial query cannot leak into a template or make every page a match', () => {
  for (const q of ['///', '???', '/no-such-command', 'john@private.invalid', 'dinner ' + 'plan '.repeat(100), 'tell my supplier to buy twelve boxes']) {
    assert.deepEqual(index.find(q), [], q);
  }
  assert.ok(index.find('open').every((c) => /\bopen\b/i.test(c.text)));
  assert.ok(index.find('please show me').length < 12);
  for (const result of index.find('/remind me')) assert.ok(index.all.includes(result));
});

test('Windows drafts map to a single local step on a pretend PC', () => {
  const { brain } = require('./corpus/world');
  const { decide } = brain({
    local: require('../src/main/local'), apps: require('../src/main/apps'),
    quick: require('../src/main/quick'), facts: require('../src/main/facts'),
  });
  for (const [q, action] of [
    ['open run', 'win+r'], ['run menu', 'win+r'], ['search windows', 'win+s'], ['search bar', 'win+s'],
    ['open file explorer', 'open File Explorer'], ['open downloads', 'folder downloads'],
    ['take a partial screenshot', 'win+shift+s'], ['open paint', 'open Paint'],
  ]) {
    const [c] = index.find(q);
    assert.equal(c.review, true, q);
    assert.equal(decide(c.draft), action, q);
  }
});

test('guide drafts have local answers and Paint needs a subject from the user', () => {
  const { helpFor } = require('../src/main/features');
  const { command } = require('../src/main/daily/desktop');
  const { forPaint } = require('../src/main/art/paint-said');
  for (const [q, expected] of [
    ['show nearby controls', /Show nearby controls/], ['near my cursor', /Press 1/],
    ['button alerts', /Cancel button alert/], ['make Bob full screen', /F11/], ['fullscreen', /F11/],
  ]) {
    const [c] = index.find(q);
    assert.equal(c.review, true, q);
    assert.equal(command(c.draft, 'home'), undefined, q);
    assert.match(helpFor(c.draft), expected, q);
  }
  const [paint] = index.find('draw in MS Paint');
  assert.equal(paint.fill, 'In Paint, draw ');
  for (const subject of ['an apple', 'a tree', 'a bicycle']) assert.equal(forPaint(paint.draft + subject).wish, 'draw ' + subject);
});
