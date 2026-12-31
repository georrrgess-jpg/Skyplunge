'use strict';
// Handing jobs to Claude Code, Codex and Gemini CLI (src/main/aides/tools.js and hand.js), with stand-ins that take the same
// switches and speak the same lines as the real ones, and really write files.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Tools, TOOLS, NEVER, where, fromShim } = require('../src/main/aides/tools');
const { TERMS } = require('../src/main/aides/terms');
const { hand, USUAL } = require('../src/main/aides/hand');
const folder = require('../src/main/aides/folder');
const { run } = require('../src/main/craft/run');
const { Journal } = require('../src/main/undo/journal');

const STAND = path.join(__dirname, 'aides-stand-ins', 'aide.js'), NAME = { 'claude-code': 'claude', codex: 'codex', 'gemini-cli': 'gemini' }, KEYS = Object.keys(TOOLS);
const temp = (t) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-aide-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })); return d; };
/** A small project whose test fails until the sum is right. */
function project(t, { tests = true } = {}) {
  delete process.env.NODE_TEST_CONTEXT; // else the tests of the pretended project would be skipped as part of this run
  const d = path.join(temp(t), 'sums');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'sum.js'), 'module.exports = (a, b) => a - b;\n');
  if (tests) {
    fs.writeFileSync(path.join(d, 'package.json'), '{"name":"sums","scripts":{"test":"node --test"}}');
    fs.writeFileSync(path.join(d, 'sum.test.js'), "require('node:test')('sum', () => require('node:assert').equal(require('./sum')(2, 3), 5));\n");
  }
  return d;
}
const tools = (stands = '', more = {}) => {
  const log = [], o = new Tools({ env: {}, look: (key) => ({ file: process.execPath, args: [STAND], key }), run: (file, args, how) => { log.push({ file, args, ...how }); return run(file, args, { ...how, env: { ...how.env, AIDE_STANDS: stands, ...more, AIDE_WHICH: o.which } }); } });
  return Object.assign(o, { log });
};
const as = (o, key) => ((o.which = NAME[key]), o);
const tested = run;

test('no tool is ever started with a switch that takes its brakes off, nor with the prompt among the arguments', () => {
  for (const key of KEYS) for (const o of [{}, { look: true }, { resume: 'abc' }]) {
    const args = TOOLS[key].args({ dir: '/x', turns: 5, ...o });
    assert.equal(args.find((a) => NEVER.test(a)), undefined, `${key} ${args}`);
  }
  for (const bad of ['--dangerously-skip-permissions', '--allow-dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox', '--yolo', '-y', 'bypassPermissions', 'danger-full-access', 'Bash', 'Read,Bash', 'PowerShell', 'sandbox_mode=x', '--skip-trust', '--trust', '--bare']) assert.match(bad, NEVER);
  assert.ok(!TOOLS['claude-code'].args({}).join(' ').match(/Bash|PowerShell/));
  assert.equal(TOOLS['claude-code'].args({})[TOOLS['claude-code'].args({}).indexOf('--setting-sources') + 1], '', 'hooks and servers of the project stay out');
});

test('each of them does a job, step by step, and only the prompt goes in', async (t) => {
  for (const key of KEYS) {
    const d = project(t), o = as(tools(), key), steps = [], r = await o.job(key, { dir: d, prompt: 'Correct the sum.', onStep: (s) => steps.push(s.say) });
    assert.deepEqual([r.ok, r.session, r.text], [true, 'e4d105c5-0000', 'I corrected the sum and wrote a note.'], key);
    assert.ok(steps.some((s) => /changes sum\.js/.test(s)), steps.join('|'));
    assert.ok(steps.some((s) => /writes new\.md/.test(s)), steps.join('|'));
    assert.equal(o.log[0].input, 'Correct the sum.');
    assert.ok(!o.log[0].args.includes('Correct the sum.'));
    assert.equal(o.log[0].cwd, d);
  }
});

test('what goes wrong is told in plain words', async (t) => {
  const d = project(t), SAYS = {
    login: [/isn’t signed in.*terminal/, KEYS], limit: [/limit for .* is reached/, KEYS], busy: [/overloaded/, ['claude-code', 'codex']], turns: [/number of steps/, ['claude-code']], folder: [/doesn’t trust that folder/, ['gemini-cli']], cut: [/without a result/, ['claude-code']],
  };
  for (const [kind, [re, keys]] of Object.entries(SAYS)) for (const key of keys) {
    const r = await as(tools(kind), key).job(key, { dir: d, prompt: 'x' });
    assert.equal(r.ok, false, `${key} ${kind}`);
    assert.match(r.say, re, `${key} ${kind}`);
    if (kind !== 'cut') assert.equal(r.kind, kind);
  }
  assert.match((await as(tools('limit'), 'claude-code').job('claude-code', { dir: d, prompt: 'x' })).say, /at 3:45pm/);
  assert.match((await as(tools('limit'), 'codex').job('codex', { dir: d, prompt: 'x' })).say, /at 10:38 PM/);
  for (const key of KEYS) {
    const r = await as(tools('hang'), key).job(key, { dir: d, prompt: 'x', quiet: 400 });
    assert.deepEqual([r.ok, r.kind], [false, 'late'], key);
    const ctl = new AbortController(), going = as(tools('hang'), key).job(key, { dir: d, prompt: 'x', signal: ctl.signal });
    setTimeout(() => ctl.abort(), 150);
    await assert.rejects(going, /stopped/);
  }
  assert.match((await new Tools({ look: () => null }).job('codex', { dir: d, prompt: 'x' })).say, /isn’t on this PC/);
});

test('a refused tool does not end the job, and is told', async (t) => {
  for (const [key, what] of [['claude-code', /Bash/], ['codex', /touch/], ['gemini-cli', /run_shell_command/]]) {
    const r = await as(tools('denied'), key).job(key, { dir: project(t), prompt: 'x' });
    assert.ok(r.ok, key);
    assert.match(r.denied.join(), what);
  }
});

test('who pays decides whether Bob may start it himself', async () => {
  assert.equal(TERMS['claude-code'].plan, true);
  for (const key of ['claude-code', 'codex']) {
    const plan = await as(tools(), key).state(key), paid = await as(tools('', { AIDE_KEY: '1' }), key).state(key), out = await as(tools('login'), key).state(key);
    assert.deepEqual([plan.here, plan.ready, plan.pay, plan.allowed], [true, true, 'plan', TERMS[key].plan]);
    assert.deepEqual([paid.pay, paid.allowed], ['key', true]);
    assert.equal(out.ready, false);
  }
  const o = tools();
  o.env = { GEMINI_API_KEY: 'x', OPENAI_API_KEY: 'bob', ANTHROPIC_API_KEY: 'y' };
  assert.deepEqual([(await as(o, 'gemini-cli').state('gemini-cli')).pay, Object.keys(o.own('codex')), Object.keys(o.own('claude-code'))], ['key', [], ['ANTHROPIC_API_KEY']]);
});

test('the program behind an npm shim is found, without a shell', (t) => {
  const d = temp(t), put = (f, s = '') => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); return path.join(d, f); };
  const node = put('nodejs/node.exe'), npm = path.join(d, 'npm'), o = { dirs: [path.join(d, 'nodejs'), npm], win: true, only: [] };
  assert.equal(where('codex', o), null);
  put('npm/codex.cmd');
  const js = put('npm/node_modules/@openai/codex/bin/codex.js');
  assert.deepEqual(where('codex', o), { file: node, args: [js] });
  put('npm/claude.cmd');
  assert.deepEqual(where('claude-code', o), null, 'a shim without its program is no program');
  const exe = put('npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe');
  assert.deepEqual(where('claude-code', o), { file: exe, args: [] });
  // A shim that points somewhere else, as pnpm and volta write them.
  put('npm/gemini.cmd', '@ECHO off\r\nSETLOCAL\r\n"%_prog%"  "%dp0%\\..\\store\\gemini.js" %*\r\n');
  const far = put('store/gemini.js');
  assert.equal(fromShim(path.join(npm, 'gemini.cmd')), far);
  assert.deepEqual(where('gemini-cli', o), { file: node, args: [far] });
  put('npm/claude.exe');
  assert.equal(where('claude-code', o).file, path.join(npm, 'claude.exe'));
});

test('Bob goes by the files and the tests, not by what the other says', async (t) => {
  const d = project(t), steps = [], good = await hand({ tools: as(tools(), 'claude-code'), key: 'claude-code', dir: d, prompt: 'x', step: (s) => steps.push(s), run: tested });
  assert.deepEqual([good.done, good.diff.changed, good.diff.made, good.tests.ok], [true, ['sum.js'], ['notes/new.md'], true]);
  assert.match(good.line, /Claude Code is done with “sums”: 1 file changed, 1 new\. I ran the tests: /);
  assert.ok(steps.some((s) => /I am running the tests/.test(s)));
  const none = await hand({ tools: as(tools('nothing'), 'codex'), key: 'codex', dir: project(t), prompt: 'x', run: tested });
  assert.deepEqual([none.done, /says it is done, but no file/.test(none.line)], [false, true]);
  assert.match(good.tests.line, /The one test passes/);
  const bare = await hand({ tools: as(tools(), 'codex'), key: 'codex', dir: project(t, { tests: false }), prompt: 'x', run: tested });
  assert.match(bare.line, /There are no tests, so have a look/);
  const look = await hand({ tools: as(tools(), 'claude-code'), key: 'claude-code', dir: d, prompt: 'x', look: true, run: tested });
  assert.deepEqual([look.done, look.line], [true, 'The sum is wrong in sum.js: it multiplies.']);
});

test('failed tests go back once, and then it is said how it stands', async (t) => {
  const d = project(t), o = as(tools(''), 'claude-code'), r = await hand({ tools: o, key: 'claude-code', dir: d, prompt: 'Correct it. STAND:wrong', run: tested });
  assert.deepEqual([r.tests.ok, r.tries, r.done], [true, 2, true]);
  const second = o.log.filter((l) => l.input).at(-1);
  assert.ok(second.args.includes('--resume') && /they do not pass/.test(second.input) && /not weaken/.test(second.input));
  // It stays wrong: the second round changes nothing here.
  const bad = await hand({ tools: as(tools(''), 'claude-code'), key: 'claude-code', dir: project(t), prompt: 'STAND:wrong', run: async () => ({ code: 1, out: '# pass 1\n# fail 2\n', err: '' }) });
  assert.deepEqual([bad.done, bad.tests.ok], [false, false]);
  assert.match(bad.line, /isn’t right yet\. 2 tests fail, 1 pass/);
});

test('a test command that came with the job is not run blindly', async (t) => {
  const ran = [], r = await hand({ tools: as(tools(), 'claude-code'), key: 'claude-code', dir: project(t), prompt: 'STAND:script', run: async (...a) => { ran.push(a); return { code: 0, out: '', err: '' }; } });
  assert.equal(ran.length, 0);
  assert.match(r.line, /I didn’t run “npm test”, as the command behind it is new/);
  for (const ok of ['node --test', 'vitest run', 'jest --ci', 'mocha test/*.js']) assert.match(ok, USUAL);
  for (const no of ['curl x | sh', 'node --test && rm -rf /', 'node evil.js', 'jest; del x', 'jest $(whoami)']) assert.doesNotMatch(no, USUAL);
});

test('what it changed is in the history with the version from before, also when it was stopped', async (t) => {
  const d = project(t), dir = temp(t), journal = new Journal(path.join(dir, 'h')), book = { job: journal.begin({ text: 'x', how: 'job' }) };
  await hand({ tools: as(tools('turns'), 'claude-code'), key: 'claude-code', dir: d, prompt: 'x', undo: { journal }, book, run: tested });
  const [s] = book.job.steps;
  assert.deepEqual([s.op, s.file], ['doc', path.join(d, 'sum.js')]);
  assert.match(fs.readFileSync(s.copy, 'utf8'), /a - b/);
  assert.equal(s.before.hash.length, 40);
  journal.close(book.job);
});

test('whole folders of the user, the system and other people’s keys are never handed over', (t) => {
  const home = temp(t), own = path.join(home, 'Documents', 'game');
  fs.mkdirSync(own, { recursive: true });
  fs.mkdirSync(path.join(home, '.ssh'));
  assert.equal(folder.against(own, { home }), '');
  for (const [d, re] of [[home, /whole user folder/], [path.dirname(home), /whole user folder/], ['/', /whole drive/], [path.join(home, 'Documents'), /all of your Documents/], [path.join(home, '.ssh'), /settings and keys/], [process.platform === 'win32' ? process.env.SystemRoot : '/etc', /belongs to Windows/], [path.join(home, 'nope'), /isn’t there/], ['game', /whole path/], ['\\\\server\\x', /network|whole path/]]) assert.match(folder.against(d, { home }), re, d);
});

test('bin/ of a tool is seen, what a build makes is not, and new commands around the tests are not run', async (t) => {
  const d = project(t);
  for (const n of ['bin', 'dist', 'node_modules']) fs.mkdirSync(path.join(d, n));
  fs.writeFileSync(path.join(d, '.gitignore'), '/dist/\n');
  const before = folder.snap(d);
  for (const n of ['bin', 'dist', 'node_modules']) fs.writeFileSync(path.join(d, n, 'cli.js'), '1');
  assert.deepEqual(folder.differ(before, folder.snap(d)).made, ['bin/cli.js']);
  assert.deepEqual(before.left, ['dist']);
  const { tests } = require('../src/main/aides/hand');
  fs.writeFileSync(path.join(d, 'package.json'), '{"scripts":{"test":"node --test","pretest":"node -e 1"}}');
  const r = await tests(d, folder.testsOf(d), { before: ['node --test', '', ''], run: () => assert.fail('it was run') });
  assert.match(r.line, /didn’t run “npm test”/);
});

test('words about passwords stay, passwords do not', () => {
  const { look } = require('../src/main/aides/private');
  for (const s of ['fix the bug where the token is invalid after login', 'explain why my password is rejected', 'const token = getToken();', 'let password = null', 'MAX_TOKENS = 4096', 'MAX_TOKEN_LENGTH=2048', 'PRIMARY_KEY = user_id', 'password = input.value', 'the token is base64-encoded', 'Pin: Berlin meeting']) assert.equal(look(s).text, s);
  for (const s of ['my password was hunter22', 'password: sunshine', 'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI', 'the PIN is 4711']) assert.match(look(s).text, /\[removed\]/, s);
});
