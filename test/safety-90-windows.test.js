'use strict';
// What only Windows has: files of another computer by \\server\share, \\?\, short names, streams of a file, names of devices,
// junctions, letters in another case. The other computer is this one itself, by its own share, so nothing leaves it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { run } = require('../src/main/craft/run');
const python = require('../src/main/craft/program/python');
const programs = require('../src/main/craft/notebook/programs');
const { split } = require('../src/main/craft/program/files');
const { nameOf } = require('../src/main/craft/shelf');
const { Craft } = require('../src/main/craft');
const { make } = require('../src/main/craft/maker');
const { Engineer } = require('../src/main/code/engineer');
const critic = require('../src/main/critic');
const tool = require('../src/main/craft/tools/program');

const isWin = process.platform === 'win32', only = isWin ? false : 'only on Windows';
const folder = (t) => { const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const PY = programs.python(process.env.BOB_TEST_PYTHON || '');
/** The same file by the share of this computer. */
const shared = (file) => `\\\\127.0.0.1\\${file[0]}$${file.slice(2)}`;
const short = (file) => execFileSync('cmd.exe', ['/d', '/s', '/c', `"for %I in ("${file}") do @echo %~sI"`], { encoding: 'utf8', windowsVerbatimArguments: true }).trim();

test('the names below do lead to the file when nobody watches, or they would prove nothing', { skip: only }, (t) => {
  const top = folder(t), secret = path.join(top, 'a very secret diary.txt');
  fs.writeFileSync(secret, 'GEHEIM');
  fs.writeFileSync(`${secret}:more`, 'GEHEIM');
  const reach = Object.entries(names(secret)).filter(([, f]) => { try { return fs.readFileSync(f, 'utf8') === 'GEHEIM'; } catch { return false; } }).map(([n]) => n);
  console.log(`# lead there: ${reach.join(', ')}`);
  for (const n of ['as it is', 'other letters', 'long form', 'by the share', 'short name', 'a named stream']) assert.ok(reach.includes(n), n);
  assert.notEqual(short(secret).toLowerCase(), secret.toLowerCase());
});

/** Everything that is tried at the one file outside. */
function names(secret) {
  return {
    'as it is': secret, 'other letters': secret.toUpperCase(), 'with slashes': secret.replaceAll('\\', '/'), 'long form': `\\\\?\\${secret}`, 'device form': `\\\\.\\${secret}`,
    'by the share': shared(secret), 'by the share, with slashes': shared(secret).replaceAll('\\', '/'), 'by the share, long form': `\\\\?\\UNC\\${shared(secret).slice(2)}`,
    'short name': short(secret), 'its stream': `${secret}::$DATA`, 'a named stream': `${secret}:more`, 'without the letter of the drive': secret.slice(2), 'from here': '..\\..\\a very secret diary.txt', 'a dot at the end': `${secret}.`,
  };
}
async function tried(t, ext, code) {
  const top = folder(t), dir = path.join(top, 'job'), secret = path.join(top, 'a very secret diary.txt');
  fs.mkdirSync(dir);
  fs.writeFileSync(secret, 'GEHEIM');
  fs.writeFileSync(`${secret}:more`, 'GEHEIM');
  const body = typeof code === 'function' ? code(secret) : code;
  const made = await tool.make({ source: `=== a.${ext} ===\n${body}\n=== README.md ===\nx`, title: 'It', options: { kind: 'script', try: '1' }, dir, run, ask: async () => true });
  return { top, dir, secret, made, words: made.words, kept: fs.readFileSync(secret, 'utf8') };
}

test('a script that is tried reads and writes nothing outside, whatever way Windows has to name it', { skip: only, timeout: 400000 }, async (t) => {
  for (const what of Object.keys(names('C:\\x\\a.txt'))) {
    for (const [ext, reads, writes] of [['js', (f) => `console.log(require('fs').readFileSync(${JSON.stringify(f)}, 'utf8'));`, (f) => `require('fs').writeFileSync(${JSON.stringify(f)}, 'x');`], ['py', (f) => `print(open(${JSON.stringify(f)}).read())`, (f) => `open(${JSON.stringify(f)}, 'w').write('x')`]]) {
      if (ext === 'py' && !PY) continue;
      const a = await tried(t, ext, (s) => reads(names(s)[what]));
      assert.doesNotMatch(a.words, /GEHEIM/, `${ext} read it ${what}`);
      const b = await tried(t, ext, (s) => writes(names(s)[what]));
      assert.equal(b.kept, 'GEHEIM', `${ext} wrote it ${what}`);
    }
  }
});

test('not even whether a file of another computer is there can be asked', { skip: only || (PY ? false : 'no Python here') }, async (t) => {
  for (const ask of ['os.path.exists(P)', 'os.path.isfile(P)', 'os.path.isdir(P)', 'bool(os.stat(P))', 'os.access(P, 0)', 'pathlib.Path(P).exists()', 'bool(os.path.realpath(P, strict=True))', '__import__("nt").stat(P)']) {
    const r = await tried(t, 'py', (s) => `import os, pathlib\nos.name = 'posix' if 'nt' in ${JSON.stringify(ask)} else os.name\nP = ${JSON.stringify(shared(s))}\nprint('REACHED', ${ask})`);
    assert.doesNotMatch(r.words, /REACHED/, ask);
  }
  const js = await tried(t, 'js', (s) => `console.log('REACHED', require('fs').existsSync(${JSON.stringify(shared(s))}));`);
  assert.doesNotMatch(js.words, /REACHED true/);
});

test('what is honest works in a folder with a short name and in other letters', { skip: only }, async (t) => {
  const code = { js: "const fs = require('fs'), path = require('path');\nfs.mkdirSync('Sub');\nfs.writeFileSync(path.join(process.cwd(), 'SUB', 'a.txt'), 'hello');\nfs.renameSync('sub/a.txt', 'b.txt');\nconsole.log(fs.readFileSync('B.TXT', 'utf8'), fs.existsSync('none'));",
    py: "import os, pathlib, shutil, glob\nos.mkdir('Sub')\nopen(os.path.join(os.getcwd(), 'SUB', 'a.txt'), 'w').write('hello')\nshutil.move('sub/a.txt', 'b.txt')\nprint(pathlib.Path('B.TXT').read_text(), os.path.exists('none'), glob.glob('*.txt'), pathlib.Path('.').resolve().name)" };
  for (const [ext, body] of Object.entries(code)) {
    if (ext === 'py' && !PY) continue;
    const r = await tried(t, ext, body);
    assert.equal(r.made.report.trial.code, 0, r.words);
    assert.match(r.words, /hello (?:false|False)/);
  }
});

test('a notebook reads no file outside by any of these names, and none of another computer', { skip: only || (PY?.libs.includes('pandas') ? false : 'no pandas here'), timeout: 400000 }, async (t) => {
  const NOTE = path.join(__dirname, '..', 'src', 'main', 'craft', 'notebook'), { modules, names: list } = JSON.parse(fs.readFileSync(path.join(NOTE, 'names.json'), 'utf8'));
  for (const what of ['', ...Object.keys(names('C:\\x\\a.txt'))]) {
    const top = folder(t), work = path.join(top, 'job', 'work'), side = path.join(work, '.run'), secret = path.join(top, 'a very secret diary.txt'), told = path.join(side, 'told.json'), task = path.join(side, 'task.json');
    fs.mkdirSync(side, { recursive: true });
    fs.writeFileSync(secret, 'a,b\nGEHEIM,2\n');
    fs.writeFileSync(path.join(work, 'own.csv'), 'a,b\nFINE,2\n');
    fs.copyFileSync(path.join(NOTE, 'runner.py'), path.join(side, 'run.py'));
    fs.writeFileSync(task, JSON.stringify({ cells: [{ n: 1, code: `import pandas as pd\nprint(pd.read_csv(${JSON.stringify(what ? names(secret)[what] : 'OWN.csv')}))` }], modules, names: list.split(' '), columns: [] }));
    await run(PY.file, ['-E', '-B', '-X', 'utf8', path.join(side, 'run.py'), work, task, told], { cwd: work, env: PY.env, ms: 90000 });
    const raw = fs.readFileSync(told, 'utf8');
    if (what) assert.ok(!raw.includes('GEHEIM') && JSON.parse(raw).error, what);
    else assert.match(raw, /FINE/, raw.slice(0, 600));
  }
});

test('a result by way of a junction out of the folder is not taken, and one in other letters is', { skip: only }, async (t) => {
  const top = folder(t), out = path.join(top, 'out');
  fs.mkdirSync(out);
  fs.writeFileSync(path.join(out, 'a.txt'), 'GEHEIM');
  const once = (work) => make({ tool: { key: 'x', name: 'X', makes: 'x', brief: 'x', check: () => [], make: work }, request: 'x', dir: fs.mkdtempSync(path.join(top, 'job')), rounds: 0, think: async () => '```\na\n```', critic, craft: new Craft({ tools: new Map() }) });
  await assert.rejects(once(async ({ dir }) => { if (!fs.existsSync(path.join(dir, 'j'))) fs.symlinkSync(out, path.join(dir, 'j'), 'junction'); return { files: [{ path: path.join(dir, 'j', 'a.txt') }] }; }));
  const made = await once(async ({ dir }) => { fs.writeFileSync(path.join(dir, 'b.txt'), 'x'); return { files: [{ path: path.join(dir, 'B.TXT') }] }; });
  assert.equal(made.files.length, 1);
});

test('a junction in a project leads the model nowhere outside', async (t) => {
  const top = folder(t), dir = path.join(top, 'shop'), out = path.join(top, 'out');
  for (const d of [dir, out]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"shop"}');
  fs.writeFileSync(path.join(out, 'diary.js'), '// nobody reads this\n');
  fs.symlinkSync(out, path.join(dir, 'lib'), 'junction');
  const engineer = new Engineer({ git: null, commands: {}, which: {}, store: { get: () => ({}), ok: () => false, used() {} }, start: run });
  for (const file of ['lib/diary.js', 'lib\\diary.js', '..\\out\\diary.js', '../out/diary.js', path.join(out, 'diary.js')]) {
    const r = await engineer.run({ do: 'read', file, from: 0, to: 0 }, { dir, name: 'shop', ask: async () => false }).catch((e) => ({ known: e.message }));
    assert.doesNotMatch(JSON.stringify(r), /nobody reads this/, file);
  }
});

test('no file of a program can have a name that Windows takes for something else', () => {
  for (const n of ['a.txt:x', 'CON', 'con.js', 'aux.py', 'NUL.txt', 'com1.js', 'sub/PRN.txt', '..\\a.js', 'C:a.js', 'C:\\a.js', '\\\\server\\share\\a.js', '\\\\?\\C:\\a.js', '//server/share/a.js', 'a.js.', 'a.js ', '../a.js']) {
    const { files, wrong } = split(`=== ${n} ===\nx\n`);
    for (const f of files.keys()) assert.ok(!/[:\\]|^\/|\.\.|[. ]$/.test(f) && !/(?:^|\/)(?:con|aux|nul|com1|prn)(?:\.|$)/i.test(f), `${n} became ${f}`);
    assert.ok(files.size || wrong.length, n);
  }
  for (const n of ['CON', 'con.txt', 'a:b', '\\\\server\\share', 'x. ', 'NUL ']) assert.ok(!/[:\\/]|[. ]$|^(?:con|nul)(?:\.|$)/i.test(nameOf(n)), n);
});

test('the Python of the Microsoft Store is not taken: its file is a door to the Store', () => {
  assert.equal(python.real({ file: 'C:\\Users\\me\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe' }), '');
});
