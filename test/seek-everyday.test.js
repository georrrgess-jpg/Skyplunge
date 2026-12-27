'use strict';
// Exercise Ctrl K with Home's actual page names, icons and ranking, without opening a window.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { seek } = require('../src/main/seek');

const home = fs.readFileSync(path.join(__dirname, '../src/renderer/home.js'), 'utf8');
const places = [...home.matchAll(/\{ name: '(\w+)', title: '([^']+)', icon: '(\w+)'[^\n]*?words: '([^']+)'/g)]
  .map(([, go, text, icon, words]) => ({ go, text, icon, words }));
const tools = ['coach', 'dinner', 'quick', 'paper', 'finish', 'paperwork', 'evidence', 'guard', 'translation', 'review'];
const items = async (words, pages = tools) => {
  const asked = [];
  const groups = await seek(words, { pages, ask: (...args) => { asked.push(args); } });
  assert.deepEqual(asked, [], 'finding a page never asks it for data or changes anything');
  return groups.flatMap((g) => g.items);
};

test('everyday phrases lead to one available page, with no commands or user data attached', async () => {
  const { sorted } = await import('../src/renderer/home/find.js');
  for (const [words, go] of [
    ['How much have I spent?', 'coach'], ['lower my API bill', 'coach'], ['spending breakdown', 'coach'],
    ['Pantry match', 'dinner'], ['What can I cook with what I have?', 'dinner'], ["What's for dinner tonight?", 'dinner'],
    ['Panel width', 'quick'], ['open desktop tools', 'quick'], ['Add desktop widget', 'quick'],
    ['headlines', 'paper'], ['Continue the pattern', 'finish'], ['Fill out a form', 'paperwork'],
    ['Compare two PDFs', 'evidence'], ['Is this link safe?', 'guard'], ['Translate my screen', 'translation'],
    ['Ask before making changes', 'review'],
  ]) {
    const page = places.find((p) => p.go === go);
    assert.ok(page, go);
    const hits = await items(words);
    assert.equal(hits.length, 1, words);
    const [hit] = hits;
    assert.deepEqual(Object.keys(hit).sort(), ['go', 'icon', 'note', 'text']);
    assert.equal(hit.go, go);
    assert.equal(hit.icon, page.icon);
    assert.ok(hit.note.startsWith(page.text));
    const found = sorted([['Pages', places], ['Tools', [{ ...hit, theirs: true }]]], words);
    assert.equal(found.best?.go, go, words);
    assert.ok(!found.groups.flatMap(([, rows]) => rows).some((row) => row.go === go), words);
    assert.deepEqual(await items(words, tools.filter((p) => p !== go)), []);
  }
});

test('normalizes simple navigation requests without fuzzy matches or duplicate page entries', async () => {
  assert.equal((await items('  Show   me the   PANTRY match! '))[0].go, 'dinner');
  assert.equal((await items('Where is Cost coach?'))[0].go, 'coach');
  assert.equal((await items('Pantry'))[0].text, 'Pantry match');
  for (const words of [
    'Cost coach', 'Desktop tools', 'Dinner planner', 'grocery list', 'shortcuts', 'API spending',
    'coach trip', 'paper', 'costume', 'the pantry door', 'pantry matches.txt', 'billing address',
    'email my grocery list', 'open desktop tools and delete everything', 'apply choices', 'buy ingredients',
    'what can I cook with my private notes?', 'translate my screen and send it', 'http://example.test/pantry',
  ]) assert.deepEqual(await items(words), [], words);
});

test('a busy index does not delay a known tool or replace matching personal results', async () => {
  const calls = [];
  const ask = (page, name, data) => {
    calls.push([page, name, data]);
    if (page === 'files') return new Promise(() => {});
    if (page === 'rewind') throw Error('off');
    return { items: [{ text: 'Pantry match notes' }] };
  };
  const start = Date.now();
  const hits = await seek('Pantry match', { pages: ['files', 'rewind', 'memory', 'dinner'], ask });
  assert.ok(Date.now() - start < 700);
  assert.deepEqual(hits.flatMap((g) => g.items.map((x) => x.go)), ['dinner', 'memory']);
  assert.deepEqual(calls, [['memory', 'list', undefined], ['files', 'search', 'Pantry match'], ['rewind', 'search', 'Pantry match']]);
});

test('Ctrl K opens the matching deck and budgets one slot per file or Rewind entry', async () => {
  const data = {
    study: { decks: [{ name: 'Blue deck', id: 'd1' }] },
    files: [7, 7, 8, 9, 10, 11].map((id) => ({ id, name: 'Blue.pdf' })),
    rewind: [{ id: 'a', file: 'Blue.pdf' }, { id: 'a', title: 'Blue' }, { title: 'No target' }, { id: 'b', app: 'Blue' }],
  };
  const groups = await seek('blue', { pages: Object.keys(data), ask: (p) => data[p] });
  const [deck, files, seen] = groups.map((g) => g.items);
  assert.deepEqual([deck[0].go, deck[0].open], ['study', 'd1']);
  assert.deepEqual(files.map((x) => x.call), [7, 8, 9, 10].map((id) => ['files', 'open', id]));
  assert.deepEqual(seen.map((x) => [x.text, x.call]), [['Blue.pdf', ['rewind', 'open', 'a']], ['Blue', ['rewind', 'open', 'b']]]);
});
