'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { seek, instant } = require('../src/main/seek');

function source() {
  const asked = [], pages = 'files rewind memory history tasks spaces skills rules study learned sheets settings dinner'.split(' ');
  const data = {
    history: { jobs: [{ at: Date.now(), text: 'Plan the trip' }] },
    files: [{ id: 'A', name: 'trip.md', folder: 'Travel' }],
    rewind: [{ id: 'B', title: 'Trip to Italy' }], memory: { items: [{ text: 'Trip plans' }] },
  };
  const options = {
    pages, tasks: () => { asked.push('tasks'); return [{ title: 'Plan a trip' }]; },
    ask: (page) => { asked.push(page); return data[page]; },
  };
  return { asked, options };
}

test('each personal filter consults only the selected source, including the task list', async () => {
  const all = source();
  const broad = await seek('trip', all.options);
  assert.equal(all.asked.length, 11);
  assert.equal(broad.length, 5);
  for (const scope of ['tasks', 'files', 'history', 'rewind', 'memory']) {
    const { asked, options } = source();
    const results = await seek({ scope, words: 'trip' }, options);
    assert.deepEqual(asked, [scope]);
    assert.equal(results.length, 1);
    assert.deepEqual(results, broad.filter((g) => g.name === results[0].name));
  }
});

test('same-name files keep both their distinguishing folder and the matching sheet or slide', async () => {
  for (const [name, place] of [['Budget.xlsx', 'sheet January'], ['Goals.pptx', 'slide 1']]) {
    const ask = () => ['Draft', 'Final'].map((folder, id) => ({ id: String(id + 1), folder, name, place }));
    const [group] = await seek({ scope: 'files', words: name }, { pages: ['files'], ask });
    assert.deepEqual(group.items.map((i) => i.note), ['Draft · ' + place, 'Final · ' + place]);
    assert.deepEqual(group.items.map((i) => i.call.at(-1)), ['1', '2']);
  }
});

test('filters are explicit, bounded and never broaden a malformed or empty query', async () => {
  const { asked, options } = source();
  for (const input of [null, {}, { words: 'Trip' }, { scope: 'elsewhere', words: 'Trip' }, { scope: 'files', words: 'TR' },
    { scope: 'tasks', words: ' ' }, { scope: 'history', words: 'A'.repeat(101) }, { scope: 'math', words: {} }, { scope: 'settings', words: 'Look' }]) {
    assert.deepEqual(await seek(input, options), []);
  }
  const [tools] = await seek({ scope: 'tools', words: 'Pantry match' }, options);
  assert.equal(tools.items[0].go, 'dinner');
  assert.deepEqual(asked, []);
});

test('a scoped timeout or failure is retryable and never reported as an empty search', async () => {
  const { options } = source();
  const query = { scope: 'files', words: 'trip' };
  await assert.rejects(seek(query, { ...options, ask: () => { throw Error('offline'); } }), /offline/);
  await assert.rejects(seek(query, { ...options, slow: 5, ask: () => new Promise(() => {}) }), /too long/);
  assert.equal((await seek(query, options))[0].items[0].text, 'trip.md');
});

test('Quick answer uses arithmetic and unit conversion only, with no other queries', async () => {
  const { asked, options } = source();
  for (const [words, expected] of [
    ['(18 + 7) × 2', /^50$/], ['0.1 + 0.2', /^0\.3$/], ['1 ÷ 3', /^0\.333333/],
    ['−2^2', /^-4$/], ['√81 + 5', /^14$/], ['20% of 4.5', /^0\.9$/], ['15% off 80', /^68$/],
    ['72 F to C', /22\.22 degrees Celsius/], ['180 cm to ft', /5 feet 11 inches/],
    ['2 miles in km', /3\.22 kilometres/],
  ]) {
    const [group] = await seek({ scope: 'math', words }, options);
    assert.equal(group?.name, 'Quick answer', words);
    const [item] = group.items;
    assert.match(item.text, expected, words);
    assert.equal(item.copy, item.text);
    assert.equal(item.call, undefined);
  }
  assert.deepEqual(asked, []);
  assert.match(instant('1/3').note, /rounded/);
});

test('invalid calculator input, indeterminate results and huge numbers never fall through', () => {
  for (const raw of ['1 / 0', '1 / (1/0)', '9^1000', '1/(2^100)', '√-4', '2(3)', '10% + 20', '10 USD to EUR',
    'x => alert(1)', 'process.exit()', '2+3 then turn off computer', '09-05-2025 08:00', '1 + ', '0'.repeat(104), '9'.repeat(19), null]) {
    assert.equal(instant(raw), null, raw);
  }
});

test('search prefixes do not damage paths or URLs and preserve the selected source', async () => {
  const { readQuery, scopes } = await import('../src/renderer/home/find-scopes.js');
  for (const words of ['C:\\Reports', 'https://example.invalid', 'sunday: 3pm', 'unknown: trip', 'all: report']) {
    assert.equal(readQuery(words).id, 'all');
    assert.equal(readQuery(words).words, words);
  }
  assert.equal(readQuery('Files:   Notes.txt').words, 'Notes.txt');
  assert.equal(readQuery('= 2 + 2').id, 'math');
  assert.deepEqual(scopes(new Set(['files'])).map((x) => x.id), ['all', 'tools', 'files', 'math']);
});
