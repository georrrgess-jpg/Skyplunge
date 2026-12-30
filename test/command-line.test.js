'use strict';
// What a program is started with, put into one line and taken apart again by the rules of Windows.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { commandLine } = require('../src/main/command-line');

/** As CommandLineToArgvW and the C runtime take the arguments behind the program's name apart. */
function apart(line) {
  const out = [];
  let arg = null, open = false;
  for (let i = 0; i < line.length; ) {
    let slashes = 0;
    while (line[i] === '\\') slashes++, i++;
    if (slashes) {
      arg = (arg ?? '') + '\\'.repeat(line[i] === '"' ? slashes >> 1 : slashes);
      if (line[i] === '"' && slashes % 2) arg += '"', i++;
      continue;
    }
    const c = line[i++];
    if (c === '"') {
      if (open && line[i] === '"') arg += '"', i++;
      else open = !open;
      arg ??= '';
    } else if (!open && (c === ' ' || c === '\t')) {
      if (arg !== null) out.push(arg);
      arg = null;
    } else arg = (arg ?? '') + c;
  }
  if (arg !== null) out.push(arg);
  return out;
}

test('every argument arrives as it was, whatever is in it', () => {
  const some = ['C:\\My files\\', 'C:\\plain\\', '', 'a b', 'say "hi"', '\\\\server\\share\\x y\\', 'ends with \\"', '\\\\"', '"', '\\', ' ', 'tab\there', 'https://a.example/?q=a b&c="d"', '--profile-directory=Profile 1', 'line\nbreak', '%PATH%', 'ünï çödé'];
  for (const a of some) assert.deepEqual(apart(commandLine([a])), [a], JSON.stringify(a));
  assert.deepEqual(apart(commandLine(some)), some);
  // All short ones of the letters that matter.
  const letters = ['\\', '"', ' ', 'a'];
  let list = [''];
  for (let n = 0; n < 5; n++) {
    list = list.flatMap((s) => letters.map((c) => s + c));
    assert.deepEqual(apart(commandLine(list)), list);
  }
});

test('what needs no quotation marks gets none', () => {
  assert.equal(commandLine(['--new-window', 'https://a.example/x?y=1', 'C:\\a\\b.txt']), '--new-window https://a.example/x?y=1 C:\\a\\b.txt');
});
