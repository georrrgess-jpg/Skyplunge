'use strict';
// Trouble for the core of the things made inside other programs (src/main/craft): a full disk, a file that another program holds,
// a shelf that cannot be read, a model that says nothing of use, a PC that slept. No half thing may stay behind.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Shelf, nameOf } = require('../src/main/craft/shelf');
const { Craft } = require('../src/main/craft');
const { make } = require('../src/main/craft/maker');
const { run } = require('../src/main/craft/run');
const critic = require('../src/main/critic');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-trouble-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })); return d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const no = (code) => Object.assign(new Error(`${code}: something, copyfile 'a' -> 'b'`), { code });
const tree = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath || e.path, e.name)).split(path.sep).join('/')).sort() : []);
function shelfIn(d) {
  const shelf = new Shelf({ dir: path.join(d, 'own'), home: () => path.join(d, 'Bob') });
  const files = (all) => { const at = fs.mkdtempSync(path.join(d, 'x')); return Object.entries(all).map(([name, text]) => { const f = path.join(at, path.basename(name)); fs.writeFileSync(f, text); return { path: f, what: 'it', folder: path.dirname(name) === '.' ? '' : path.dirname(name) }; }); };
  return { shelf, files, read: (p) => Object.fromEntries(p.files.map((f) => [path.basename(f.path), fs.readFileSync(f.path, 'utf8')])) };
}
/** Fails the n-th call of a function of the file system. */
function failing(t, of, name, code, n = 1) {
  const was = of[name];
  let calls = 0;
  t.mock.method(of, name, function (...a) { if (++calls >= n) { const e = no(code); if (of === fsp) return Promise.reject(e); throw e; } return was.apply(this, a); });
}

test('a disk that is full while a new thing is put away leaves no half thing in the documents', async (t) => {
  const d = folder(t), { shelf, files } = shelfIn(d);
  failing(t, fsp, 'copyFile', 'ENOSPC', 2);
  await assert.rejects(shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a', 'b.txt': 'b' }) }));
  assert.deepEqual(tree(path.join(d, 'Bob')), []);
  assert.equal(fs.existsSync(path.join(d, 'Bob', 'Fox')), false, 'no empty folder either');
  assert.equal(shelf.list().length, 0);
});

test('a disk that is full while a thing is changed leaves the version before in its place', async (t) => {
  for (const whole of [false, true]) {
    const d = folder(t), { shelf, files, read } = shelfIn(d);
    const one = await shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a', 'src/b.txt': 'b' }) }, { whole });
    failing(t, fsp, 'copyFile', 'ENOSPC', 2);
    await assert.rejects(shelf.put({ tool: 'x', title: 'Fox', request: 'bigger', source: '2', files: files({ 'a.txt': 'A', 'src/b.txt': 'B', 'c.txt': 'C' }) }, { project: one, whole }));
    t.mock.restoreAll();
    assert.deepEqual(read(shelf.get(one.id)), { 'a.txt': 'a', 'b.txt': 'b' });
    assert.deepEqual(tree(one.folder), ['a.txt', 'src/b.txt']);
    const two = await shelf.put({ tool: 'x', title: 'Fox', request: 'bigger', source: '2', files: files({ 'a.txt': 'A', 'src/b.txt': 'B' }) }, { project: shelf.get(one.id), whole });
    assert.deepEqual([read(two), two.version], [{ 'a.txt': 'A', 'b.txt': 'B' }, 2]);
  }
});

test('when only his own list cannot be saved, the finished thing is there all the same', async (t) => {
  const d = folder(t), { shelf, files, read } = shelfIn(d);
  failing(t, fs, 'openSync', 'ENOSPC');
  const one = await shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a' }) });
  assert.deepEqual([read(one), shelf.get(one.id)?.id], [{ 'a.txt': 'a' }, one.id]);
});

test('a file that another program has open does not keep the change from them', async (t) => {
  const d = folder(t), { shelf, files, read } = shelfIn(d);
  const one = await shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a' }) });
  failing(t, fsp, 'rename', 'EBUSY');
  const two = await shelf.put({ tool: 'x', title: 'Fox', request: 'bigger', source: '2', files: files({ 'a.txt': 'A' }) }, { project: one });
  assert.deepEqual([read(two), fs.readFileSync(path.join(one.folder, 'a.txt'), 'utf8')], [{ 'a v2.txt': 'A' }, 'a']);
});

test('of a program whose file is held, the change goes whole into a folder of its own', async (t) => {
  const d = folder(t), { shelf, files } = shelfIn(d), { rename } = fsp;
  const one = await shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a', 'b.txt': 'b' }) }, { whole: true });
  t.mock.method(fsp, 'rename', async (from, to) => { if (/^b\.txt$/.test(path.basename(from))) throw no('EPERM'); return rename(from, to); });
  const two = await shelf.put({ tool: 'x', title: 'Fox', request: 'bigger', source: '2', files: files({ 'a.txt': 'A', 'b.txt': 'B' }) }, { project: one, whole: true });
  assert.notEqual(two.folder, one.folder);
  assert.deepEqual([tree(two.folder), tree(one.folder), fs.readFileSync(path.join(one.folder, 'a.txt'), 'utf8')], [['a.txt', 'b.txt'], ['a.txt', 'b.txt'], 'a']);
});

test('two things of one name that are ready at the same moment get a folder each', async (t) => {
  const d = folder(t), { shelf, files, read } = shelfIn(d);
  const all = await Promise.all(['one', 'two', 'three'].map((s) => shelf.put({ tool: 'x', title: 'Fox', request: s, source: s, files: files({ 'fox.txt': s }) })));
  assert.equal(new Set(all.map((p) => p.folder)).size, 3);
  assert.deepEqual(all.map(read), [{ 'fox.txt': 'one' }, { 'fox.txt': 'two' }, { 'fox.txt': 'three' }]);
});

test('a list that is broken, empty or from another version stops nothing', async (t) => {
  const d = folder(t), dir = path.join(d, 'own');
  fs.mkdirSync(dir, { recursive: true });
  for (const text of ['', '{', '[]', 'null', '{"made":{}}', '{"made":"x"}', '{"made":[null,1,{"id":"a","tool":"x"},{"id":"b","tool":"x","title":"Owl","folder":"/gone","files":"no"}]}']) {
    fs.writeFileSync(path.join(dir, 'made.json'), text);
    const { shelf, files } = shelfIn(d);
    for (const p of shelf.list()) {
      assert.ok(typeof p.title === 'string' && Array.isArray(p.files) && typeof p.folder === 'string', text);
      shelf.newest(p.id, () => '');
      shelf.before(p.id);
    }
    const p = await shelf.put({ tool: 'x', title: 'Fox', request: 'a fox', source: '1', files: files({ 'a.txt': 'a' }) });
    assert.equal(shelf.list()[0], p);
  }
  fs.mkdirSync(path.join(dir, 'zz'), { recursive: true });
  for (const text of ['{', '[]', '{"versions":{}}', '{"versions":[null,{}]}']) {
    fs.writeFileSync(path.join(dir, 'zz', 'before.json'), text);
    assert.deepEqual(shelfIn(d).shelf.before('zz').filter((v) => !v), []);
    shelfIn(d).shelf.versionOf('zz', 2);
  }
});

test('what falls off the end of the list leaves nothing behind that nobody could delete any more', async (t) => {
  const d = folder(t), { shelf, files } = shelfIn(d), shot = path.join(d, 'look.png');
  fs.writeFileSync(shot, 'png');
  const put = (n) => shelf.put({ tool: 'x', title: `T ${n}`, request: 'a', source: '1', files: files({ 'a.txt': 'a' }), pictures: [shot], inputs: [{ name: 'in.txt', path: files({ 'in.txt': 'secret' })[0].path, size: 6 }] });
  const first = await put(0);
  for (let n = 1; n <= 60; n++) await put(n);
  assert.equal(shelf.get(first.id), null);
  assert.deepEqual([fs.existsSync(first.picture), fs.existsSync(shelf.own(first.id)), fs.existsSync(first.files[0].path)], [false, false, true]);
});

test('names that Windows does not take are made into some that it does', () => {
  for (const s of ['CON', 'con.tar', 'NUL ', 'COM1.x', '..', '...', '', '../../x', 'a/b\\c', 'x'.repeat(300), 'tail. ', '\u0000', 'Füchse 🦊 im Schnee']) {
    const n = nameOf(s);
    assert.ok(n && n.length <= 80 && !/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(n) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(n), `${s} -> ${n}`);
  }
});

// --- the conversation -----------------------------------------------------------------------------------
const tool = (more = {}) => ({ key: 'p', name: 'Pretender', brief: 'Write.', critic: 'p', eye: true, check: (s) => (/forbidden/.test(s) ? ['A “cube(” needs a closing bracket in line 3.'] : []),
  async make({ source, dir }) { if (/fails/.test(source)) throw no('ENOSPC'); if (/broken/.test(source)) throw Object.assign(new Error('Traceback: line 1'), { mend: true }); const f = path.join(dir, 'a.txt'); fs.writeFileSync(f, source); return { files: [{ path: f }], pictures: [f], facts: {} }; }, ...more });
const talk = (t, replies, more = {}) => make({ tool: tool(), request: 'a fox', dir: folder(t), rounds: 3, critic: { ...critic, picture: () => ({ type: 'input_text', text: 'picture' }) }, craft: new Craft({ tools: new Map() }), think: async () => { const r = replies.length > 1 ? replies.shift() : replies[0]; if (r instanceof Error) throw r; return r; }, ...more });

test('a good version is not thrown away because the second round came to nothing', async (t) => {
  for (const e of [Object.assign(new Error('no line'), { code: 'network' }), new Error('there was not enough left of the limit for it')]) {
    const got = await talk(t, ['title: Fox\n```\none\n```', e]);
    assert.deepEqual([got.source, got.title], ['one', 'Fox']);
    assert.ok(got.tells?.length, 'and he says that it was not looked over to the end');
  }
  const got = await talk(t, ['title: Fox\n```\none\n```', 'score: 5\nwrong: small\n```\nfails\n```', 'done x']);
  assert.equal(got.source, 'one');
  // A stop and a no are no reason to hand anything over.
  const ctl = new AbortController(), stops = Object.assign(new Error('stopped'), {});
  await assert.rejects(talk(t, ['```\none\n```', stops], { signal: ctl.signal, step: (s) => /better/.test(s) && ctl.abort() }), /stopped/);
  await assert.rejects(talk(t, ['```\none\n```', Object.assign(new Error('You didn’t want that.'), { cancelled: true })]), /want that/);
});

test('what he says when it did not work out is meant for the user, and not for the model', async (t) => {
  for (const r of ['', 'Sure! Here is a fox.', '```change\n<<<<\nx\n====\ny\n>>>>\n```', '```\nforbidden\n```']) {
    const e = await talk(t, [r]).then(() => null, (x) => x);
    assert.ok(e, r);
    assert.doesNotMatch(e.message, /fenced block|Not run yet|These lines|Write the whole source|:$/i, `${JSON.stringify(r)} -> ${e.message}`);
  }
});

test('a full disk is not given to the model to mend, whoever ran into it', async (t) => {
  for (const text of ['The solid could not be worked out: ENOSPC: no space left on device, write. Build it in another way.', 'OSError: [Errno 28] No space left on device']) {
    let asked = 0;
    const e = await talk(t, ['```\none\n```'], { think: async () => (asked++, '```\none\n```'), tool: tool({ make: async () => { throw Object.assign(new Error(text), { mend: true }); } }) }).then(() => null, (x) => x);
    assert.deepEqual([asked, e.code], [1, 'ENOSPC']);
  }
});

test('a slash in a title stays in the name of its file', async (t) => {
  const d = folder(t), { shelf, files } = shelfIn(d), [f] = files({ 'deck.pptx': 'x' });
  const p = await shelf.put({ tool: 'x', title: 'Q1/Q2 results', request: 'a', source: '1', files: [{ ...f, name: 'Q1/Q2 results.pptx' }] });
  assert.equal(path.relative(shelf.home(), p.files[0].path), path.join('Q1 Q2 results', 'Q1 Q2 results.pptx'));
});

test('who is stopped while waiting for room leaves the line, and the one behind it gets in', async () => {
  const going = [], craft = new Craft({ tools: new Map(), run: (file, _args, { signal }) => new Promise((ok, no) => { going.push(file); if (file === 'a') setTimeout(ok, 60); else ok(); signal?.addEventListener('abort', () => no(new Error('stopped'))); }) }), ctl = new AbortController();
  craft.heavy = () => 1;
  const a = craft.run('a', []), b = craft.run('b', [], { signal: ctl.signal }), c = craft.run('c', []);
  ctl.abort();
  await assert.rejects(b, /stopped/);
  await Promise.all([a, c]);
  assert.deepEqual([going, craft.busy, craft.line.length], [['a', 'c'], 0, 0]);
});

// --- programs -------------------------------------------------------------------------------------------
test('a program is not ended for the time that the PC slept', { skip: process.platform === 'win32', timeout: 20000 }, async () => {
  const script = `const { run } = require(${JSON.stringify(path.resolve(__dirname, '../src/main/craft/run'))});
    run(process.execPath, ['-e', 'console.log(process.pid); setTimeout(() => console.log("end"), 900)'], { ms: 2500, quiet: 2000, onLine: (l) => /^\\d+$/.test(l) && console.log(l) }).then((r) => console.log('fine ' + r.code), (e) => console.log('ended ' + e.message));`;
  const c = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  c.stdout.on('data', (s) => (out += s));
  while (!/\d+/.test(out)) await sleep(20);
  const inner = Number(/\d+/.exec(out)[0]);
  process.kill(c.pid, 'SIGSTOP'); process.kill(inner, 'SIGSTOP');
  await sleep(3500);
  process.kill(c.pid, 'SIGCONT');
  await sleep(100);
  try { process.kill(inner, 'SIGCONT'); } catch {} // it was ended
  await new Promise((r) => c.on('close', r));
  assert.match(out, /fine 0/);
});

test('what a program has started goes with it when it is stopped, also when it has gone first', { skip: process.platform === 'win32' }, async () => {
  let pid = 0;
  const going = run(process.execPath, ['-e', 'const c = require("child_process").spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "inherit" }); console.log(c.pid); setTimeout(() => process.exit(0), 100)'], { ms: 1200, onLine: (l) => (pid ||= Number(l)) });
  await going.catch(() => {});
  await sleep(100);
  const lives = () => { try { process.kill(pid, 0); return !/\bZ\b/.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(')')[1].slice(0, 3)); } catch { return false; } };
  const still = lives();
  if (still) process.kill(pid, 'SIGKILL');
  assert.ok(pid && !still);
});

test('a program that writes without end is ended in time, and Bob is not held up', async () => {
  let most = 0, last = Date.now();
  const beat = setInterval(() => { most = Math.max(most, Date.now() - last); last = Date.now(); }, 20);
  await assert.rejects(run(process.execPath, ['-e', 'const s = "x".repeat(65536); (function f() { while (process.stdout.write(s)); process.stdout.once("drain", f); })()'], { ms: 1500, quiet: 1000, onLine: () => {} }), (e) => e.late && e.out.length <= 400000);
  clearInterval(beat);
  assert.ok(most < 700, `${most} ms`);
});
