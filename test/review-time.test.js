'use strict';
// An answer with one sign written tens of thousands of times must not hold Bob up: everything he does waits meanwhile.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { fenced } = require('../src/main/critic/fenced');
const { toPlain } = require('../src/main/critic/plain');
const verdict = require('../src/main/critic/verdict');
const source = require('../src/main/craft/source');
const markup = require('../src/main/markup');
const { parseLine } = require('../src/main/parser');
const about = [{ key: 'color', weight: 1 }, { key: 'words', weight: 2 }];

const READERS = {
  'a source': (s) => source.read(s), 'the options of a source': (s) => source.options(s),
  'a program': (s) => require('../src/main/craft/program/files').split(s),
  'a notebook': (s) => require('../src/main/craft/notebook/cells').split(s),
  'the files of a paper': (s) => require('../src/main/craft/latex/project').files(s),
  'the sources of a paper': (s) => require('../src/main/craft/latex/project').bib(`@book{x, ${s}`),
  slides: (s) => require('../src/main/craft/slides/source').parse(s),
  'a circuit': (s) => require('../src/main/craft/circuit/parse').parse(s),
  music: (s) => require('../src/main/craft/music/score').parse(s),
  cards: (s) => require('../src/main/craft/cards/deck').read(s),
  'a verdict': (s) => verdict.read(s, { about }), 'the sentences of a text': toPlain,
  'a change in code': (s) => require('../src/main/code/patch').parse(s), 'a message for a commit': (s) => require('../src/main/code/talk').cleaned(s),
  'what is pasted': (s) => markup.toRich(s), 'what is put into a document': (s) => markup.toBlocks(s), 'what goes into cells': (s) => markup.toCells(s), 'a step': (s) => parseLine(s),
  'what is hidden before it goes anywhere': (s) => { const p = require('../src/main/aides/private'); p.bare(s); p.look(s); },
};
const SIGNS = { backticks: '`', stars: '*', hashes: '#', spaces: ' ', tabs: '\t', 'empty lines': '\n', '[': '[', ']': ']', '(': '(', ')': ')', '{': '{', '}': '}', '<': '<', '"': '"', "'": "'", '“': '“', '~': '~', '-': '-', '_': '_', '|': '|', '\\': '\\' };
const AROUND = [['x', '\nb'], ['a\n', '\nb'], ['# ', 'x'], ['points: ', '']];
const LONG = 60000, MOST_MS = 1500; // where it went wrong it took two to five seconds, or did not end; now about 0.3 at worst

for (const [name, read] of Object.entries(READERS)) test(`${name}: a sign written ${LONG} times does not hold him up`, () => {
  try { read('x'); } catch {} // what is only loaded once does not count
  for (const [sign, c] of Object.entries(SIGNS)) for (const [before, after] of AROUND) {
    const text = before + c.repeat(LONG) + after;
    let ms = Infinity;
    for (let n = 0; n < 2 && ms > MOST_MS; n++) { // a busy machine is no slow reader
      const from = performance.now();
      try { read(text); } catch {} // it may well say no to this
      ms = performance.now() - from;
    }
    assert.ok(ms < MOST_MS, `${sign} after ${JSON.stringify(before)}: ${Math.round(ms)} ms`);
  }
});

test('blocks are found as the pattern found them', () => {
  const PATTERN = /^[ \t]*(`{3,})[^]*?^[ \t]*\1[ \t]*$/gm;
  const pieces = ['```', '```js', '````', '  ```  ', 'a', '', '``', '`````', 'b ``` c', '```a```', '\t````', ' '];
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    const text = Array.from({ length: 1 + next(9) }, () => pieces[next(pieces.length)]).join('\n');
    assert.equal(fenced(text, (b) => b.replace(/[^\n]/g, '.')), text.replace(PATTERN, (b) => b.replace(/[^\n]/g, '.')), JSON.stringify(text));
  }
});

test('and what they read stays the same', () => {
  assert.equal(toPlain('One.\n```js\nlet a;\n```\nTwo [here](https://a.example/b).').replace(/\s+/g, ' ').trim(), 'One. Two here.');
  assert.equal(verdict.read('```\npoints: color 7 (calm)\nscore: 7\nwrong: nothing\n```', { about: [about[0]] }).score, 7);
  assert.equal(verdict.read('Here: {"points": {"color": 7}, "score": 7, "wrong": []} so.', { about: [about[0]] }).score, 7);
  for (const [line, html] of [['## Title ##', '<h2>Title</h2>'], ['# A # b', '<h1>A # b</h1>'], ['# C#', '<h1>C</h1>'], ['# [a](https://a.example) ', '<h1><a href="https://a.example">a</a></h1>'], ['# ', '<h1></h1>']]) assert.equal(markup.toRich(line).html, html, line);
});
