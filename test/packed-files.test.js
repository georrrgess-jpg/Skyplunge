'use strict';
// What is left out of the installer to keep it small must never be something that Bob loads. Such a mistake is
// not seen in any other test here, since they all run from the source: the installed Bob would just not start.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { minimatch } = require('minimatch');

const root = path.join(__dirname, '..'), { build } = require('../package.json');
/** Whether the last rule that fits a file takes it along, as electron-builder reads them. */
const packed = (file) => build.files.reduce((on, rule) => (minimatch(file, rule.replace(/^!/, ''), { dot: true }) ? !rule.startsWith('!') : on), file.startsWith('node_modules/'));

test('the part that talks to Windows is packed with every script it loads, and without its C++', () => {
  const seen = new Set(), base = path.join(root, 'node_modules/koffi');
  const follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, to] of fs.readFileSync(file, 'utf8').matchAll(/require\(["'](\.[^"']+)["']\)/g)) {
      const at = path.join(path.dirname(file), to), found = [at, `${at}.js`, `${at}.cjs`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      if (found && /\.c?js$/.test(found)) follow(found);
    }
  };
  follow(path.join(base, 'index.cjs'));
  assert.ok(seen.size > 1, 'it loads more than its first file');
  for (const file of seen) assert.ok(packed(path.relative(root, file).split(path.sep).join('/')), `${path.relative(root, file)} is missing from the installer`);
  assert.equal(packed('node_modules/koffi/src/koffi/src/call.cc'), false);
});
