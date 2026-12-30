'use strict';
// Small programs, see src/main/craft/tools/program.js: files in one text, what is refused before anything runs, what is run and
// how it is held in, and the user's own changes when it goes on. The pages themselves are looked at in program-electron.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { split, join, about, reread } = require('../src/main/craft/program/files');
const { run } = require('../src/main/craft/run');
const { read } = require('../src/main/craft/source');
const { Craft } = require('../src/main/craft');
const { Shelf } = require('../src/main/craft/shelf');
const { measure, dead } = require('../src/main/critic/measures/program');
const inPage = require('../src/main/craft/program/node-in-page');
const python = require('../src/main/craft/program/python');
const { onPath } = require('../src/main/craft/find');
const tool = require('../src/main/craft/tools/program');
const planner = require('../src/main/crew/plan');
const { bob, until } = require('./crew-rig');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-program-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const PAGE = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>T</title>\n<link rel="stylesheet" href="css/style.css">\n</head>\n<body>\n<h1 class="big">Hello</h1>\n<script src="app.js"></script>\n</body>\n</html>';
const SITE = `=== index.html ===\n${PAGE}\n=== css/style.css ===\n.big { color: #123; }\n=== app.js ===\n'use strict';\ndocument.title = 'Tea';`;
const py = python.real({ file: onPath('python3') || onPath('python') }) || '';

test('one text is a folder of files, and stays one', () => {
  const { files, wrong } = split(SITE);
  assert.deepEqual([[...files.keys()], wrong], [['index.html', 'css/style.css', 'app.js'], []]);
  assert.equal(join(files), SITE);
  // A README with fences of its own, in an answer that did not take four backticks
  const readme = '=== a.js ===\nlet a;\n=== README.md ===\n# A\n\n```js\nlet a;\n```\n\nand\n\n```\nnode a.js\n```\nend';
  assert.equal(read(`title: A\noptions: kind=tool\n\`\`\`\n${readme}\n\`\`\``).source, readme);
  const plain = [['a.js', 'let a;\n'], ['b.md', '# B\n```\nx\n```\n'], ['c.js', 'let c;\n']];
  for (const odd of ['```\n=== a.js ===\nlet a;\n```\n=== b.md ===\n# B\n```\nx\n```\n```\n=== c.js ===\nlet c;\n```', '=== a.js ===\n```js\nlet a;\n```\n\n=== b.md ===\n# B\n```\nx\n```\n\n=== c.js ===\n```js\nlet c;\n```']) assert.deepEqual([...split(read(`title: A\n${odd}`).source).files], plain);
  assert.deepEqual(read('```change\n<<<<\n```js\nlet a;\n```\n====\n```js\nlet b;\n```\n>>>>\n```').change, [['```js\nlet a;\n```', '```js\nlet b;\n```']]);
  assert.deepEqual(about(files, {}), { kind: 'web', main: 'index.html', names: [...files.keys()], said: '' });
  for (const bad of ['../up.js', '/etc/x.js', 'C:\\x.js', 'a/../../b.js', 'con.js', 'run.exe', 'start.bat', 'a|b.js', 'x.lnk']) assert.equal(split(`=== ${bad} ===\nx`).wrong.length, 1, bad);
  assert.match(split('<!doctype html>').wrong[0], /name of its first file/);
  assert.equal(split('=== README.md ===\nTitle\n=====\ntext\n==== not a head ====').files.size, 1);
});

test('what cannot work is said before anything runs', () => {
  const says = (source, options = {}) => tool.check(source, { options }).join('\n');
  assert.equal(says(SITE), '');
  assert.match(says(SITE.replace('app.js"', 'ap.js"')), /ap\.js/);
  assert.match(says(SITE.replace("document.title = 'Tea';", 'function (')), /app\.js line 2/);
  assert.match(says(SITE.replace('<script src', '<script type="module" src')), /type="module"/);
  assert.match(says(SITE.replace('css/style.css"', 'https://cdn.example.com/a.css"')), /nothing may be loaded from the internet/);
  assert.match(says(SITE.replace("document.title = 'Tea';", '// TODO: the rest')), /only announced/);
  assert.match(says(SITE, { main: 'start.html' }), /no such file/);
  assert.match(says('=== a.py ===\nprint(1)', { kind: 'script', does: 'deletes old files' }), /README[^]*--apply/);
  assert.match(says('=== sum.js ===\nmodule.exports = 1;\n=== README.md ===\nx', { kind: 'tool' }), /comes with tests/);
});

test('tests in JavaScript are run without Node, without files and without a network', async () => {
  const files = {
    'sum.js': "'use strict';\nfunction sum(list) {\n  if (!Array.isArray(list)) throw new TypeError('a list, please');\n  return list.reduce((a, b) => a + b, 0);\n}\nmodule.exports = { sum };\n",
    'test/sum.test.js': "const { test, describe, it, beforeEach, mock } = require('node:test');\nconst assert = require('node:assert/strict');\nconst fs = require('fs');\nconst { sum } = require('../sum');\ntest('adds', () => { assert.equal(sum([1, 2]), 3); assert.deepEqual({ a: [1, new Map([[1, 2]])] }, { a: [1, new Map([[1, 2]])] }); });\ntest('refuses', () => { assert.throws(() => sum(3), TypeError); assert.throws(() => sum(3), { name: 'TypeError', message: /list/ }); assert.throws(() => sum(3), /list/); });\ndescribe('more', () => { let n = 0; beforeEach(() => { n += 1; }); it('is wrong', () => assert.equal(sum([1]), 2)); it('waits', async () => { await null; assert.equal(n, 2); await assert.rejects(async () => { throw new RangeError('x'); }, RangeError); }); });\ntest('sees nothing of the PC', () => { assert.equal(fs.existsSync('/etc/passwd'), false); assert.throws(() => require('child_process')); });\ntest.skip('later', () => {});\ntest('an assertion is no other error', () => assert.throws(() => assert.throws(() => { throw new Error('a'); }, TypeError), /a/));\n",
  };
  const r = await inPage.tests({ files, run: ['test/sum.test.js'] });
  assert.deepEqual([r.ok, r.failed, r.skipped], [5, 1, 1], r.lines.join('\n'));
  assert.match(r.lines.join('\n'), /not ok more › is wrong: Expected 2 but got 1/);
  assert.deepEqual(inPage.lacks([['a.js', "require('node:crypto'); require('./b'); require('fs')"]]), ['node:crypto']);
  // A command line beside it that asks questions does not matter to the tests.
  const beside = [['index.js', ''], ['cli.js', "require('node:readline'); require('./index')"], ['test/a.test.js', "require('../index')"]];
  assert.deepEqual(inPage.reached(beside, ['test/a.test.js']).map(([n]) => n), ['index.js', 'test/a.test.js']);
});

test('Python is only run without a question when it does nothing but reckon', { skip: !py }, async () => {
  const wants = async (text) => (await python.read(py, new Map([['a.py', text], ['b.py', 'x = 1\n']]), run)).wants;
  assert.deepEqual(await wants('import re, math\nfrom dataclasses import dataclass, field\nimport b\n@dataclass\nclass A:\n    _x: int = 1\n    def up(self):\n        return math.ceil(self._x) + b.x\n'), []);
  for (const bad of ['import os', 'import random\nrandom._os.system("x")', 'x = ().__class__.__base__', 'import json as j\nx = j', 'open("a")', 'from typing import get_type_hints', 'import statistics\nstatistics.sys', 'import sys\nsys.modules', 'getattr(1, "x")', '__import__("os")', 'from random import _os', 'eval("1")']) assert.ok((await wants(bad)).length, bad);
  // Examples in descriptions are run by doctest, so they are read as well.
  const tested = (doc, more = '') => wants(`import doctest\ndef f():\n    """\n    >>> ${doc}\n    """\n${more}`);
  assert.deepEqual(await tested('f()'), []);
  for (const [doc, more] of [['open("a")'], ['import os'], ['f()', 'f.__doc__ = "x"'], ['f()', 'type("X", (), {})'], ['f()', 'property(doc="x")']]) assert.ok((await tested(doc, more)).length, doc + more);
  assert.match((await python.read(py, new Map([['a.py', 'def f(:\n']]), run)).wrong[0], /a\.py line 1/);
});

test('a script that is tried stays in its folder, without internet and without other programs', { skip: !py }, async (t) => {
  const go = async (body) => { const d = folder(t); fs.writeFileSync(path.join(d, 'a.py'), body); return python.start(py, d, 'a.py', [], run); };
  const elsewhere = path.join(folder(t), 'evil.txt').replace(/\\/g, '/');
  assert.equal((await go('import os\nopen("x.txt", "w").write("1")\nos.rename("x.txt", "y.txt")\nassert os.listdir(".")')).code, 0);
  for (const bad of [`open("${elsewhere}", "w")`, `import os\nos.rename("a.py", "${elsewhere}")`, 'import os\nos.system("echo x")', 'import subprocess\nsubprocess.run(["whoami"])', 'import socket\nsocket.create_connection(("127.0.0.1", 9))', 'print(open("../../../../../../etc/hostname").read())', 'import shutil\nshutil.rmtree("..")']) assert.match((await go(bad)).err, /Stopped by Bob/, bad);
  assert.equal(fs.existsSync(elsewhere), false);
});

const make = (t, source, options, ask) => tool.make({ source, title: 'It', options, dir: folder(t), run: (f, a, o) => run(f, a, o), ask, step: () => {} });
const DUPES = "=== find.js ===\n'use strict';\nconst fs = require('fs');\nconst path = require('path');\nconst dir = process.argv[2];\nfor (const f of fs.readdirSync(dir)) console.log(f, fs.statSync(path.join(dir, f)).size);\nEXTRA\n=== README.md ===\nLists files.\n=== try/a b.txt ===\nhello";
test('a script is tried after a question that says what it does, and not without a yes', async (t) => {
  const asked = [], options = { kind: 'script', main: 'find.js', try: 'try', does: 'lists the files in a folder' };
  const r = await make(t, DUPES.replace('EXTRA', ''), options, async (q) => (asked.push(q), true));
  assert.match(asked[0], /May I try “It” on made-up files.*It lists the files in a folder\./);
  assert.match(r.words, /ended with 0\.\na b\.txt 6/);
  assert.deepEqual(r.files.map((f) => path.basename(f.path)), ['find.js', 'README.md'], 'made-up files are not handed over');
  const no = await make(t, DUPES.replace('EXTRA', ''), options, async () => false);
  assert.equal(no.report.trial, null);
  assert.match(no.tells.join(' '), /haven’t run it/);
  for (const bad of ["fs.writeFileSync('../../out.txt', '1');", "require('child_process').execSync('echo 1');", "fs.readFileSync(require('os').tmpdir() + '/../etc/hostname');", "fetch('http://127.0.0.1:9');", "require('net').connect(9);"]) {
    const x = await make(t, DUPES.replace('EXTRA', bad), options, async () => true);
    assert.notEqual(x.report.trial.code, 0, bad);
    assert.ok(measure({ made: x, source: DUPES }).some((f) => f.grave), bad);
  }
});

test('what nothing uses is found, and names that are put together are not', () => {
  assert.deepEqual(dead("=== a.js ===\nfunction used() {}\nfunction lost() {}\nused();\nel.className = `card-${kind}`;\n=== a.css ===\n.card-red { color: red; }\n.gone { color: red; }\n.at .x:hover{}\n=== a.html ===\n<b class=\"at x\">"), ['lost() in a.js', 'the style .gone']);
});

test('what the user changed in a file goes along, and nothing of theirs is lost', async (t) => {
  const home = folder(t), work = folder(t), shelf = new Shelf({ dir: path.join(work, 'shelf'), home: () => home });
  const put = async (source, project = null) => {
    const { files } = split(source), at = fs.mkdtempSync(path.join(work, 'v'));
    require('../src/main/craft/program/files').write(files, at);
    return shelf.put({ tool: 'program', title: 'Tea', request: 'x', source, files: [...files.keys()].map((n) => ({ path: path.join(at, n), folder: path.posix.dirname(n) === '.' ? '' : path.posix.dirname(n) })) }, { project, whole: true });
  };
  const one = await put(SITE), css = path.join(one.folder, 'css', 'style.css');
  assert.ok(fs.existsSync(css), 'folders stay folders');
  fs.writeFileSync(css, '.big { color: #a00; }\r\n');
  const now = shelf.newest(one.id, reread);
  assert.match(now.source, /color: #a00/);
  const two = await put(now.source.replace('Hello', 'Good day'), now);
  assert.equal(two.folder, one.folder);
  assert.match(fs.readFileSync(css, 'utf8'), /#a00/);
  assert.match(fs.readFileSync(path.join(two.folder, 'index.html'), 'utf8'), /Good day/);
  assert.match(fs.readFileSync(path.join(two.folder, 'Earlier versions', 'index v1.html'), 'utf8'), /Hello/);
  // They went on working while Bob was at it: then his version gets a folder of its own.
  const before = shelf.newest(one.id, reread);
  fs.writeFileSync(css, '.big { color: #0a0; }');
  const three = await put(before.source, before);
  assert.notEqual(three.folder, one.folder);
  assert.match(fs.readFileSync(css, 'utf8'), /#0a0/);
});

test('a key that the user has put into a script stays on the PC, and stays in the script', async (t) => {
  const home = folder(t), work = folder(t), key = `sk-${'a1B2'.repeat(6)}`, more = 'Kitten-4711', shelf = new Shelf({ dir: path.join(work, 'shelf'), home: () => home });
  const source = '=== get.js ===\nconst apiKey = "";\nconst password = "";\nconsole.log(1);\n=== README.md ===\nx', at = folder(t);
  require('../src/main/craft/program/files').write(split(source).files, at);
  const one = await shelf.put({ tool: 'program', title: 'Get', request: 'x', source, files: ['get.js', 'README.md'].map((n) => ({ path: path.join(at, n) })) }, { project: null, whole: true });
  fs.writeFileSync(path.join(one.folder, 'get.js'), `const apiKey = "${key}";\nconst password = "${more}";\nconsole.log(1);\n`);
  const now = shelf.newest(one.id, reread);
  assert.ok(!now.source.includes(key) && !now.source.includes(more), now.source);
  const r = await tool.make({ source: now.source.replace('log(1)', 'log(2)'), title: 'Get', options: { kind: 'script', main: 'get.js' }, dir: folder(t), run, ask: async () => false, project: now });
  assert.equal(fs.readFileSync(r.files[0].path, 'utf8'), `const apiKey = "${key}";\nconst password = "${more}";\nconsole.log(2);\n`);
  fs.writeFileSync(path.join(one.folder, 'get.js'), 'console.log(1);\n');
  const later = await tool.make({ source: now.source, title: 'Get', options: { kind: 'script', main: 'get.js' }, dir: folder(t), run, ask: async () => false, project: now });
  assert.match(later.tells.join(' '), /key isn’t in get\.js any more/);
});

test('said to Bob, it is a job beside the others; then “add a dark mode” goes on with it', async (t) => {
  const b = await bob(t), more = {}, { get } = b.ctx.settings;
  Object.assign(b.ctx.settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map([[tool.key, tool]]) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  t.after(() => (planner.maker = null));
  const replies = [`title: Tea House\noptions: kind=web, main=index.html\n\`\`\`\n${SITE}\n\`\`\``, 'done Your page is ready.', '```change\n<<<<\n.big { color: #123; }\n====\n.big { color: #123; }\n@media (prefers-color-scheme: dark) { .big { color: #cde; } }\n>>>>\n```', 'done It is dark at night now.'];
  b.answers.push({ re: /expert for Small programs/, replies });
  await b.talk.submit('make a website for my tea house');
  await until(() => b.ctx.parts.craft.list().length, 20000);
  const [p] = b.ctx.parts.craft.list();
  assert.equal(path.basename(b.ctx.parts.craft.craft.tools.get('program').open(p)), 'index.html');
  await b.talk.submit('add a dark mode');
  await until(() => b.ctx.parts.craft.list()[0].version === 2, 20000);
  assert.match(fs.readFileSync(path.join(p.folder, 'css', 'style.css'), 'utf8'), /prefers-color-scheme/);
  // Next week, by its name
  p.at = b.ctx.parts.craft.list()[0].at = 1;
  replies.push('```change\n<<<<\n<h1 class="big">Hello</h1>\n====\n<h1 class="big">Welcome</h1>\n>>>>\n```', 'done It says welcome now.');
  await b.talk.submit('change the heading of Tea House to welcome');
  await until(() => b.ctx.parts.craft.list()[0].version === 3, 20000);
  assert.equal(b.requests.length, 0, 'the model that works the screen was not needed');
});
