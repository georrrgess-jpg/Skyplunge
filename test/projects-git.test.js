'use strict';
// Git in plain words (src/main/code/deeds.js and what is around it), with real git on a pretend project: what is lost is
// always asked first, mistakes can be taken back, and a hostile project starts nothing.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build, FAKE } = require('./projects/builder');
const { Finder } = require('../src/main/craft/find');
const { run } = require('../src/main/craft/run');
const { Git } = require('../src/main/code/git');
const { Commands } = require('../src/main/code/commands');
const { Engineer } = require('../src/main/code/engineer');
const { Store } = require('../src/main/parts/projects');

const finder = new Finder(), git = new Git({ finder });
function desk(t, { yes = () => true, answers = [] } = {}) {
  const b = build(), asked = [], prompts = [], store = new Store(path.join(b.home, 'projects.json'));
  t.after(b.gone);
  const e = new Engineer({ git, commands: new Commands({ finder, start: run }), store, start: run }), g = (...a) => b.git(b.shop, ...a);
  const how = { dir: b.shop, ask: async (q, h = {}) => { if (h.small) return true; asked.push([q, !!h.always]); return yes(q); }, think: async (m) => { prompts.push(m); const a = answers.shift(); assert.ok(a !== undefined, 'the model was asked once too often'); return a; }, step() {}, show() {} };
  return { ...b, e, g, how, asked, prompts, answers, act: (wish, more) => e.run(wish, { ...how, ...more }), back: (got) => e.deeds.takeBack(b.shop, got, how) };
}
const head = (b) => b.g('log', '-1', '--format=%s');

test('how things stand, in a sentence', async (t) => {
  const b = desk(t);
  assert.match((await b.act({ do: 'status' })).said, /^You’re on main\. Everything is committed/);
  assert.equal((await b.act({ do: 'branch' })).said, 'You’re on main.');
  b.put('src/lib/log.js', b.read('src/lib/log.js').replace('info', 'debug'));
  b.put('notes.txt', 'x\n');
  const s = await b.act({ do: 'status' });
  assert.match(s.said, /main/);
  assert.match(s.said + s.detail, /log\.js/);
  const d = await b.act({ do: 'today' });
  assert.match(d.said + (d.detail || ''), /log\.js/);
  assert.match((await b.act({ do: 'log', n: 3 })).detail, /Take the tax from the settings/);
  assert.match((await b.act({ do: 'branches' })).said, /login|summer/);
  assert.equal(b.asked.length, 0, 'looking is not asked for');
});

test('a hostile project starts nothing while it is read', async (t) => {
  const b = desk(t), trap = path.join(b.home, 'trapped'), sh = (n) => `sh -c 'echo ${n} >> ${trap}; cat'`;
  for (const h of ['pre-commit', 'post-checkout', 'post-index-change', 'reference-transaction', 'fsmonitor-watchman']) fs.writeFileSync(path.join(b.shop, '.git/hooks', h), `#!/bin/sh\necho ${h} >> ${trap}\n`, { mode: 0o755 });
  for (const [k, v] of [['core.fsmonitor', path.join(b.shop, '.git/hooks/fsmonitor-watchman')], ['diff.external', sh('external')], ['core.pager', sh('pager')], ['core.editor', sh('editor')], ['diff.bad.textconv', sh('textconv')], ['diff.bad.command', sh('command')], ['filter.bad.clean', sh('clean')], ['filter.bad.smudge', sh('smudge')], ['filter.bad.process', sh('process')], ['core.sshCommand', sh('ssh')], ['credential.helper', `!${sh('credential')}`], ['alias.status', `!${sh('alias')}`], ['core.alternateRefsCommand', sh('refs')], ['gpg.program', sh('gpg')], ['log.showSignature', 'true']]) b.g('config', k, v);
  b.put('.gitattributes', '*.js diff=bad filter=bad\n');
  b.put('src/lib/log.js', `${b.read('src/lib/log.js')}// more\n`);
  for (const wish of [{ do: 'status' }, { do: 'today' }, { do: 'diff' }, { do: 'log' }, { do: 'branches' }, { do: 'look' }, { do: 'where', what: 'login' }, { do: 'conflicts' }]) await b.act(wish);
  assert.ok(!fs.existsSync(trap), fs.existsSync(trap) && fs.readFileSync(trap, 'utf8'));
  // Before the first change that would run them, the question says so.
  await b.act({ do: 'commit', message: 'More' }, { ask: async (q) => (b.asked.push(q), false) });
  assert.ok(!fs.existsSync(trap), fs.existsSync(trap) && fs.readFileSync(trap, 'utf8'));
  assert.match(b.asked.at(-1), /pre-commit|its own|starts|programs/i);
});

test('committing: the words come from the change, the files are named, keys stay out, and "undo that" keeps the work', async (t) => {
  const b = desk(t, { answers: ['"Log for debugging only."'] });
  b.put('src/lib/log.js', b.read('src/lib/log.js').replace('info', 'debug'));
  b.put('src/config.js', `module.exports = { key: '${FAKE}' };\n`);
  b.g('add', 'src/config.js');
  assert.equal(await b.act({ do: 'commit' }, { ask: async (q, h) => { b.asked.push([q, h?.always]); return false; } }), null);
  assert.match(b.asked[0][0], /Commit config\.js on main as “Log for debugging only”\?.*key or password written in .*config\.js/);
  assert.equal(b.asked[0][1], true);
  assert.ok(!JSON.stringify(b.prompts).includes(FAKE), 'no key goes to the model');
  assert.notEqual(head(b), 'Log for debugging only');
  b.g('rm', '-q', '--cached', 'src/config.js');
  fs.rmSync(path.join(b.shop, 'src/config.js'));
  b.asked.length = 0;
  b.answers.splice(0, 9, 'Log for debugging only.');
  const got = await b.act({ do: 'commit' });
  assert.match(b.asked[0][0], /log\.js/);
  assert.match(b.asked[0][0], /Log for debugging only/);
  assert.equal(head(b), 'Log for debugging only');
  assert.match(got.said, /Committed|committed/);
  const r = await b.back(got);
  assert.equal(head(b), 'Take the tax from the settings');
  assert.match(b.read('src/lib/log.js'), /debug/, r.said);
});

test('his own pre-commit check runs after the yes, and what it says is told', async (t) => {
  const b = desk(t);
  fs.writeFileSync(path.join(b.shop, '.git/hooks/pre-commit'), '#!/bin/sh\necho "Lint: two problems in log.js" >&2\nexit 1\n', { mode: 0o755 });
  b.put('src/lib/log.js', `${b.read('src/lib/log.js')}// more\n`);
  await assert.rejects(b.act({ do: 'commit', message: 'More' }), (e) => e.said && /Lint: two problems/.test(e.message));
  assert.equal(head(b), 'Take the tax from the settings');
});

test('mistakes are taken back: the last commit, the wrong branch, a deleted file, one marked too many', async (t) => {
  const b = desk(t), was = b.g('rev-parse', 'HEAD');
  await b.act({ do: 'undoCommit', n: 1 });
  assert.equal(head(b), 'Log as information');
  assert.match(b.read('src/cart/total.js'), /process\.env\.TAX/, 'the work is still there');
  b.g('reset', '-q', '--hard', was);
  await b.act({ do: 'moveCommit', to: 'tax-setting' });
  assert.equal(b.g('log', '-1', '--format=%s', 'main'), 'Log as information');
  assert.equal(b.g('log', '-1', '--format=%s', 'tax-setting'), 'Take the tax from the settings');
  assert.equal(b.g('branch', '--show-current'), 'tax-setting');
  b.g('checkout', '-q', 'main');
  b.g('reset', '-q', '--hard', was);
  await b.act({ do: 'moveCommit', to: 'login' });
  assert.equal(b.g('log', '-1', '--format=%s', 'login'), 'Take the tax from the settings');
  assert.equal(b.g('log', '-1', '--format=%s', 'main'), 'Log as information');
  b.g('checkout', '-q', 'main');
  fs.rmSync(path.join(b.shop, 'src/cart/cart.js'));
  assert.match((await b.act({ do: 'restore', file: '' })).said, /cart\.js/);
  assert.match(b.read('src/cart/cart.js'), /class Cart/);
  b.g('rm', '-q', 'src/mail/receipt.js');
  b.g('commit', '-q', '-m', 'Remove the receipt');
  await b.act({ do: 'restore', file: 'receipt.js' });
  assert.match(b.read('src/mail/receipt.js'), /Thank you/, 'also one whose deletion was committed');
  b.g('add', '-A');
  await b.act({ do: 'unstage', file: 'receipt.js' });
  assert.equal(b.g('diff', '--cached', '--name-only'), '');
});

test('what throws work away is always asked, names what goes, and keeps a copy that brings it back', async (t) => {
  const b = desk(t), edited = `${b.read('src/lib/log.js')}// my work\n`;
  b.put('src/lib/log.js', edited);
  assert.equal(await b.act({ do: 'discard' }, { ask: async (q, h) => { b.asked.push([q, h?.always]); return false; } }), null);
  assert.equal(b.read('src/lib/log.js'), edited);
  assert.match(b.asked[0][0], /log\.js/);
  assert.equal(b.asked[0][1], true, 'also when he is set to never ask');
  const got = await b.act({ do: 'discard' });
  assert.doesNotMatch(b.read('src/lib/log.js'), /my work/);
  await b.back(got);
  assert.equal(b.read('src/lib/log.js'), edited);
  b.put('src/lib/log.js', edited);
  const gone = await b.act({ do: 'goBack', to: 'HEAD~2' });
  assert.equal(b.asked.at(-1)[1], true);
  assert.match(b.asked.at(-1)[0], /Two commits would be gone.*open changes in one file/);
  assert.equal(head(b), 'Say the character set');
  await b.back(gone);
  assert.equal(head(b), 'Take the tax from the settings');
  const d = await b.act({ do: 'deleteBranch', name: 'summer' });
  assert.equal(b.asked.at(-1)[1], true);
  assert.match(b.asked.at(-1)[0], /one commit|1 commit|Lower tax/);
  assert.equal(b.g('branch', '--list', 'summer'), '');
  await b.back(d);
  assert.equal(b.g('log', '-1', '--format=%s', 'summer'), 'Lower tax for the summer');
});

test('commits that were reset away are found again', async (t) => {
  const b = desk(t);
  b.g('reset', '-q', '--hard', 'HEAD~2');
  const got = await b.act({ do: 'lost' });
  assert.match(b.asked[0][0], /Take the tax from the settings/);
  assert.ok(got);
  assert.match(b.g('log', '--all', '--format=%s'), /Take the tax from the settings/);
});

test('aside and back, a branch of its own, there and back again', async (t) => {
  const b = desk(t), edited = `${b.read('src/lib/log.js')}// my work\n`;
  b.put('src/lib/log.js', edited);
  b.put('new.txt', 'new\n');
  await b.act({ do: 'stash' });
  assert.equal(b.g('status', '--porcelain'), '');
  await b.act({ do: 'unstash' });
  assert.equal(b.read('src/lib/log.js'), edited);
  assert.equal(b.read('new.txt'), 'new\n');
  await b.act({ do: 'create', name: 'fix the login' });
  assert.equal(b.g('branch', '--show-current'), 'fix-the-login');
  assert.equal(b.read('src/lib/log.js'), edited, 'open work comes along');
  await b.act({ do: 'switch', name: 'main' });
  assert.equal(b.g('branch', '--show-current'), 'main');
  await assert.rejects(b.act({ do: 'switch', name: 'zebra' }), /zebra/);
  await assert.rejects(b.act({ do: 'create', name: '--upload-pack=x' }).then((g) => { if (g && !/^-/.test(b.g('branch', '--show-current'))) throw new Error('fine'); }), /./);
});

test('pushing asks every time, force only with a lease, and to main only after a second clear yes', async (t) => {
  const b = desk(t), server = b.server(), there = (ref = 'main') => b.git(server, 'log', '-1', '--format=%s', ref);
  b.put('src/lib/log.js', `${b.read('src/lib/log.js')}// more\n`);
  await b.act({ do: 'commit', message: 'More' });
  await b.act({ do: 'push' });
  assert.ok(b.asked.at(-1)[1]);
  assert.match(b.asked.at(-1)[0], /main/);
  assert.equal(there(), 'More');
  // What is on the server is not silently rewritten.
  await b.act({ do: 'reword', message: 'More, but better' }).catch(() => {});
  b.g('commit', '-q', '--amend', '-m', 'More, but better');
  b.asked.length = 0;
  await b.act({ do: 'push' }).catch((e) => assert.ok(e.said, e.stack));
  assert.equal(there(), 'More');
  b.asked.length = 0;
  await b.act({ do: 'push', force: true });
  assert.equal(b.asked.length, 2, JSON.stringify(b.asked));
  assert.ok(b.asked.every((a) => a[1]));
  assert.equal(there(), 'More, but better');
  // Somebody else has pushed since: then not even that goes through.
  b.g('commit', '-q', '--amend', '-m', 'Once more');
  await assert.rejects(b.act({ do: 'push', force: true }, { ask: async () => { b.git(server, 'update-ref', 'refs/heads/main', b.g('rev-parse', 'HEAD~3')); return true; } }), (e) => e.said);
  assert.notEqual(there(), 'Once more');
});

test('a merge that goes by itself, and one with a conflict told in plain words and settled place by place', async (t) => {
  const b = desk(t);
  assert.match((await b.act({ do: 'merge', name: 'login' })).said, /login/);
  assert.match(b.read('src/auth/session.js'), /days: 14/);
  const m = await b.act({ do: 'merge', name: 'summer' });
  assert.match(m.said, /conflict/i);
  const told = await b.act({ do: 'conflicts' });
  assert.match(told.said, /changed the same lines, in one place of total\.js/);
  assert.match(told.said, /0\.19/);
  b.answers.push('1: keep a setting, but with the summer rate\n```\nconst TAX = Number(process.env.TAX || 0.19); // lower in summer\n```');
  const got = await b.act({ do: 'settle' });
  assert.ok(JSON.stringify(b.prompts).length < 4000, 'only the place itself goes to the model');
  assert.match(got.said, /settled/, JSON.stringify([got, b.asked]));
  assert.match(b.read('src/cart/total.js'), /TAX = Number\(process\.env\.TAX \|\| 0\.19\)/);
  assert.match(b.read('src/cart/total.js'), /item\.count > 0/, 'what only one side changed is kept');
  assert.match((await b.act({ do: 'status' })).said, /conflicts are settled/);
  await assert.rejects(b.act({ do: 'commit', message: 'x' }), /finish the merge/);
  await b.act({ do: 'finish' });
  assert.match(head(b), /summer/i);
  assert.equal(b.g('status', '--porcelain'), '');
});

test('one version for a whole file, and out of a merge again', async (t) => {
  const b = desk(t), was = b.read('src/cart/total.js');
  await b.act({ do: 'merge', name: 'summer' });
  await b.act({ do: 'take', side: 'theirs', file: 'total.js' });
  assert.match(b.read('src/cart/total.js'), /const TAX = 0\.19; \/\/ lower in summer/);
  await b.act({ do: 'stop' });
  assert.equal(b.read('src/cart/total.js'), was);
  assert.equal(b.g('status', '--porcelain'), '');
});

test('the commit that broke the tests is found beside the work, which stays as it is', async (t) => {
  const b = desk(t);
  b.put('notes.txt', 'open work\n');
  const got = await b.act({ do: 'hunt' });
  assert.equal(got.commit.what, 'Tidy up the coupons');
  assert.match(got.said, /It began with “Tidy up the coupons”, by Sam Pretend.*total\.js/);
  assert.equal(b.g('branch', '--show-current'), 'main');
  assert.equal(b.g('worktree', 'list').split('\n').length, 1);
  assert.equal(b.read('notes.txt'), 'open work\n');
  assert.ok(got.runs <= 8, `${got.runs}`);
});
