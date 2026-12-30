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

// Whatever is no script or page of Bob's own is read by somebody else: by the user's Blender, Python, GIMP or Photoshop. They
// cannot look into the archive that he is packed as. So each has to be in the package, and to be written out before it is used.
const FOR_OTHERS = {
  'src/main/craft/blender/*.py': 'Blender', 'src/main/craft/blender/bob/*.py': 'Blender',
  'src/main/craft/notebook/runner.py': 'Python',
  'src/main/craft/picture/gimp/*.scm': 'GIMP',
  'src/main/photoshop/script/*.jsx': 'Photoshop', // sent as text, never as a file
};
const all = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(path.join(dir, f.name)) : [path.relative(root, path.join(dir, f.name)).split(path.sep).join('/')]));

test('every file that another program reads is named here and packed', () => {
  const own = /\.(?:js|mjs|css|html|json|svg|md|png|ico|woff2?|ttf|wasm)$/, files = all(path.join(root, 'src'));
  // What Python has made of the files beside them belongs to this computer only.
  const compiled = files.filter((f) => /\/__pycache__\/|\.pyc$/.test(f));
  assert.deepEqual([...compiled, 'src/main/craft/blender/bob/__pycache__/base.cpython-312.pyc', 'src/a.pyc'].filter(packed), [], 'never packed');
  const others = files.filter((f) => !own.test(f) && !compiled.includes(f)), listed = (f) => Object.keys(FOR_OTHERS).some((p) => minimatch(f, p));
  assert.deepEqual(others.filter((f) => !listed(f)), [], 'new files for another program: add them to FOR_OTHERS, and write them out before the program is started');
  for (const p of Object.keys(FOR_OTHERS)) assert.ok(others.some((f) => minimatch(f, p)), `${p} is no longer there`);
  assert.deepEqual(files.filter((f) => !packed(f) && !compiled.includes(f)), []);
});

test('no program is ever pointed at something inside Bob', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-handed ü ')), seen = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { TOOLS } = require('../src/main/craft'), { encode } = require('../src/main/craft/picture/png'), step = () => {}, signal = new AbortController().signal;
  const run = (key) => async (file, args) => {
    seen.push([key, args, all(dir).length]);
    for (const a of args.filter((x) => path.isAbsolute(x) && /\.(?:py|scm)$/.test(x))) assert.ok(fs.existsSync(a), `${key}: ${a} is not there when the program starts`);
    throw new Error('far enough');
  };
  const pic = path.join(dir, 'a b.png');
  fs.writeFileSync(pic, encode({ w: 4, h: 4, data: Buffer.alloc(64, 200) }));
  const at = (key) => { const d = path.join(dir, key); fs.mkdirSync(d); return { dir: d, title: 'x', options: {}, signal, step, run: run(key), program: { file: '/x' }, inputs: [], request: `edit "${pic}"` }; };
  await TOOLS.get('blender').make({ ...at('blender'), source: 'import bob\nbob.box()' }).catch(() => {});
  await TOOLS.get('photo').make({ ...at('photo'), source: `open "${pic}"\nvignette amount=60 size=40\nexport "a" as=png` }).catch(() => {});
  await TOOLS.get('notebook').make({ ...at('notebook'), source: '# %% [markdown]\n# # A\n# %%\nprint(1)', ready: { runs: true, python: { file: '/x', env: {}, has: ['numpy'] }, data: [], language: 'python' } }).catch((e) => { if (!/far enough/.test(e.message)) throw e; });
  assert.deepEqual([...new Set(seen.map(([key]) => key))], ['blender', 'photo', 'notebook'], 'each was started');
  for (const [key, args] of seen) for (const a of args) assert.ok(!String(a).replace(/\\/g, '/').includes(`${root.split(path.sep).join('/')}/src`), `${key} is given ${a}, which it cannot read once Bob is packed`);
});
