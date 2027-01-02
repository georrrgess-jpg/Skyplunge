'use strict';
// The installer leaves out most of what some packages bring along (build.files in package.json). Whoever asks for such a package by
// its bare name gets a file that is not there once Bob is installed, and here everything still works. So each has to name its file.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), { build } = require('../package.json');

const all = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(dir, e.name)) : /\.m?js$/.test(e.name) ? [path.join(dir, e.name)] : []));
// "!node_modules/pdf-lib/**", followed by the few files of it that come along
const cut = build.files.map((f) => /^!node_modules\/([\w@/-]+)\/\*\*$/.exec(f)?.[1]).filter(Boolean).filter((name) => build.files.some((f) => f.startsWith(`node_modules/${name}/`)));

test('no part of Bob asks for a file that the installer leaves out', () => {
  assert.ok(cut.includes('pdf-lib') && cut.includes('three'), cut.join());
  const wrong = [];
  for (const file of all(path.join(root, 'src'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, name] of text.matchAll(/(?:require|import)\(\s*'([^']+)'\s*\)/g)) if (cut.includes(name)) wrong.push(`${path.relative(root, file)} asks for ${name}`);
  }
  assert.deepStrictEqual(wrong, []);
});
