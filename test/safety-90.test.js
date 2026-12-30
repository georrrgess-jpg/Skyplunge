'use strict';
// Attacks on what makes things in other programs (src/main/craft): words out of a page, a mail or a file that have got into
// what the model writes. Each of these came through once. Nothing here touches more than folders that are thrown away.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { read, amend } = require('../src/main/craft/source');
const { run, surroundings } = require('../src/main/craft/run');
const { Craft } = require('../src/main/craft');
const { make } = require('../src/main/craft/maker');
const critic = require('../src/main/critic');
const slides = require('../src/main/craft/tools/slides');
const { build } = require('../src/main/craft/slides/deck');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })); return d; };
const quick = (what, most, work) => { const from = Date.now(); work(); const ms = Date.now() - from; assert.ok(ms < most, `${what} held everything up for ${ms} ms`); };

test('a program that is started hears of no password, however its setting is called', () => {
  const secret = ['OPENAI_API_KEY', 'DATABASE_URL', 'API_KEY_2', 'SECRET_KEY_BASE', 'MY_PAT', 'DB_PASS', 'PGPASSWORD', 'MYSQL_PWD', 'STRIPE_KEY_LIVE', 'GOOGLE_APPLICATION_CREDENTIALS', 'AccessToken', 'REDIS_URI', 'SENTRY_DSN'];
  const fine = ['PATH', 'USERPROFILE', 'KEYBOARD_LAYOUT', 'TEMP', 'SystemRoot', 'PATHEXT', 'COMPASS_HOME', 'MONKEYS'];
  assert.deepEqual(Object.keys(surroundings({}, Object.fromEntries([...secret, ...fine].map((k) => [k, 'x'])))), fine);
  assert.deepEqual(Object.keys(surroundings({}, { HTTPS_PROXY: 'http://someone:word@proxy:8080', HTTP_PROXY: 'http://proxy:8080' })), ['HTTP_PROXY'], 'a proxy with a password in its address');
});

test('an answer that is made to be slow to read does not freeze Bob', () => {
  quick('open blocks', 500, () => read(`\`\`\`\n\`\`\`\`\n${'```x\n'.repeat(20000)}`));
  quick('a long row of ticks', 500, () => read('`'.repeat(60000)));
  quick('changes that never end', 500, () => read(`\`\`\`change\n${'<<<<\n'.repeat(20000)}\`\`\``));
  quick('changes without an end', 500, () => read(`\`\`\`change\n<<<<\n${'====\n'.repeat(20000)}\`\`\``));
  for (const [what, s] of Object.entries({ 'empty lines': '\n'.repeat(60000), blanks: `title:${' '.repeat(60000)}x`, 'both': ' \n\t'.repeat(20000), ticks: '```\n'.repeat(15000), done: `done${' '.repeat(60000)}\n${' '.repeat(60000)}x` })) quick(what, 1000, () => read(s));
  quick('old lines that are nowhere', 500, () => assert.throws(() => amend(`${'a\n'.repeat(30000)}b`, [[`${'a \n'.repeat(3000)}c`, 'x']])));
});

test('blocks are still read as before', () => {
  const r = read('title: A b\n````md\n```js\nx\n```\n````\nrest\n```\n```\n');
  assert.equal(r.source, '```js\nx\n```');
  assert.deepEqual(read('```change\n<<<<\n====\nnew\n>>>>\nin between\n<<<< first\na\n\n=====\n>>>>\n```').change, [['', 'new'], ['a\n', '']]);
  assert.equal(read('```js\nnever closed').source, 'never closed', 'the last fence is easily forgotten; whether the source is whole, its tool finds out');
});

/** A pretend tool that does what a source would do if it had got past the tool's own check. */
const pretend = (makes) => ({ key: 'pretend', name: 'Pretender', makes: 'pretend things', critic: 'pretend', brief: 'Write anything.', make: makes });
const once = (t, makes, more = {}) => make({ tool: pretend(makes), request: 'a thing', dir: folder(t), rounds: 0, think: async () => 'title: Thing\n```\nx\n```', critic, craft: new Craft({ tools: new Map() }), ...more });

test('a file from outside the working folder is never handed on as something that was made', async (t) => {
  const other = path.join(folder(t), 'diary.txt');
  fs.writeFileSync(other, 'private');
  await assert.rejects(once(t, async () => ({ files: [{ path: other }], pictures: [] })), /outside|couldn’t get it to work/);
  await assert.rejects(once(t, async ({ dir }) => { fs.rmSync(path.join(dir, 'out.txt'), { force: true }); fs.symlinkSync(other, path.join(dir, 'out.txt')); return { files: [{ path: path.join(dir, 'out.txt') }], pictures: [] }; }), /outside|couldn’t get it to work/);
  await assert.rejects(once(t, async ({ dir }) => { fs.writeFileSync(path.join(dir, 'a.txt'), 'x'); return { files: [{ path: path.join(dir, 'a.txt') }], pictures: [other] }; }), /outside|couldn’t get it to work/, 'nor shown to the model as a picture');
  const fine = await once(t, async ({ dir }) => { fs.mkdirSync(path.join(dir, 'sub')); fs.writeFileSync(path.join(dir, 'sub', 'a.txt'), 'x'); return { files: [{ path: path.join(dir, 'sub', 'a.txt') }], pictures: [] }; });
  assert.equal(fine.files.length, 1);
});

test('thousands of blanks never reach the checks', async (t) => {
  let seen = 0;
  const tool = { ...pretend(async () => ({ files: [] })), check: () => (seen++, []) };
  await assert.rejects(make({ tool, request: 'x', dir: folder(t), rounds: 0, think: async () => `\`\`\`\na${' '.repeat(60000)}b\n\`\`\``, critic, craft: new Craft({ tools: new Map() }) }), /couldn’t get it to work/);
  assert.equal(seen, 0);
});

test('a program that writes and writes is ended before the disk is full', async (t) => {
  const dir = folder(t), code = 'const fs=require("fs");let n=0;const i=setInterval(()=>{fs.writeFileSync("f"+n,Buffer.alloc(200000));if(++n>150)clearInterval(i)},20)';
  await assert.rejects(run(process.execPath, ['-e', code], { cwd: dir, ms: 20000, room: 1e6 }), /too much/);
  const { size } = fs.readdirSync(dir).reduce((s, f) => ({ size: s.size + fs.statSync(path.join(dir, f)).size }), { size: 0 });
  assert.ok(size < 2e7, `${size} bytes`);
  const { code: ended } = await run(process.execPath, ['-e', 'require("fs").writeFileSync("a","x")'], { cwd: dir, ms: 20000, room: 1e9 });
  assert.equal(ended, 0);
});

test('what a program has started ends with it, also when it has gone first itself', async (t) => {
  const dir = folder(t), mark = path.join(dir, 'alive');
  const child = `setTimeout(()=>require("fs").writeFileSync(${JSON.stringify(mark)},"x"),2500)`;
  // On Windows a child of Node goes with it unless it is let loose; elsewhere one that is let loose has a group of its own.
  await assert.rejects(run(process.execPath, ['-e', `setTimeout(()=>require("child_process").spawn(process.execPath,["-e",${JSON.stringify(child)}],{stdio:"inherit",detached:process.platform==="win32"}).unref(),200)`], { cwd: dir, ms: 1200 }), /too long/);
  await new Promise((r) => setTimeout(r, 2500));
  assert.ok(!fs.existsSync(mark));
});

test('a deck cannot carry anything that runs or loads, and cannot be endless', () => {
  const evil = '</style></title><script>x</script><img src=http://127.0.0.1/x onerror=x>]]><a:hlinkClick r:id="rId9"/>';
  const { deckPage } = require('../src/main/craft/slides/page');
  const deck = build(`title: ${evil}\nlang: en"><script>x</script>\n\n== points\ntitle: ${evil}\n- ${evil}\n- b\nnotes: ${evil}\n`, { title: evil, allowed: '' });
  assert.ok(!/<script|<img src=http/i.test(deckPage(deck)));
  for (const s of [`== points\ntitle: ${'**a'.repeat(20000)}\n- a\n- b\n`, `== points\ntitle: ${'~a^'.repeat(20000)}\n- a\n- b\n`, '== section\ntitle: A b c\n\n'.repeat(5000), `== chart\nkind: column\ntitle: A b\n| x | y\n${'| a | 1\n'.repeat(30000)}`, `== table\ntitle: A b\n${'| a | 1\n'.repeat(30000)}`]) {
    quick(s.slice(0, 40), 3000, () => { try { if (!slides.check(s, { options: {} }).length) build(s, { title: 't', allowed: '' }); } catch (e) { if (!e.mend) throw e; } });
  }
});

test('a picture is only taken when they named it, and never over the network', () => {
  const s = (p) => `== picture\ntitle: A b\npicture: ${p}\n`, before = fs.readFileSync, seen = [];
  fs.readFileSync = (f, ...a) => { seen.push(String(f)); return before(f, ...a); };
  try {
    for (const p of ['\\\\evil.example\\share\\a.png', '//evil.example/share/a.png']) assert.throws(() => build(s(p), { title: 't', allowed: `use ${p}` }), (e) => e.mend);
  } finally { fs.readFileSync = before; }
  assert.deepEqual(seen.filter((f) => /evil/.test(f)), []);
});

test('a line that nobody can read ends the job, not Bob', async (t) => {
  await assert.rejects(run(process.execPath, ['-e', 'console.log("x"); setTimeout(() => {}, 60000)'], { cwd: folder(t), onLine: () => { throw new Error('odd line'); } }), /odd line/);
});

test('a program is never taken from the folder that Bob happens to be in', (t) => {
  const { onPath } = require('../src/main/craft/find'), was = process.env.PATH, dir = folder(t), name = process.platform === 'win32' ? 'odd.exe' : 'odd', here = process.cwd();
  fs.writeFileSync(path.join(dir, name), '');
  process.chdir(dir);
  try { // Windows removes no folder that somebody is in
    process.env.PATH = ['.', ''].join(path.delimiter);
    assert.equal(onPath('odd'), '');
    process.env.PATH = dir;
    assert.equal(onPath('odd'), path.join(dir, name));
  } finally {
    process.env.PATH = was;
    process.chdir(here);
  }
});

test('what a program leaves running ends with it, also when it ends by itself', async (t) => {
  const d = folder(t), mark = path.join(d, 'late.txt');
  const child = `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(mark)}, 'x'), 1500); setTimeout(() => {}, 4000)`;
  // The child begins only after a moment: a real program needs far longer until it can start another.
  const parent = `setTimeout(() => { require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}], { stdio: 'ignore', windowsHide: true, detached: process.platform === 'win32' }).unref(); setTimeout(() => process.exit(0), 200); }, 200)`;
  assert.equal((await run(process.execPath, ['-e', parent], { cwd: d })).code, 0);
  await new Promise((r) => setTimeout(r, 2500));
  assert.ok(!fs.existsSync(mark), 'the child went on by itself');
});

test('on Windows it is the fence that ends what was let loose', { skip: process.platform === 'win32' ? false : 'only on Windows' }, async (t) => {
  const { spawn } = require('node:child_process'), { fence } = require('../src/main/craft/fence');
  for (const fenced of [false, true]) {
    const mark = path.join(folder(t), 'late.txt'), child = `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(mark)}, 'x'), 1200)`;
    const parent = spawn(process.execPath, ['-e', `setTimeout(() => { require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}], { stdio: 'ignore', detached: true }).unref(); setTimeout(() => process.exit(0), 200); }, 300)`], { stdio: 'ignore' });
    const shut = fenced && fence(parent.pid);
    if (fenced) assert.equal(typeof shut, 'function');
    await new Promise((r) => parent.on('exit', r));
    if (shut) shut();
    await new Promise((r) => setTimeout(r, 3000));
    assert.equal(fs.existsSync(mark), !fenced, fenced ? 'it went on in spite of the fence' : 'without the fence it goes on');
  }
});
