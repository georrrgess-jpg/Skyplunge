'use strict';
// Nothing that is said, and nothing that a site sends, may keep Bob busy for so long that he stands still. Each check runs in
// a process of its own with an end to it: a pattern that hangs could not be stopped from in here.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const { linear } = require('../src/main/linear');

/** Runs `(input) => …` often enough for a fair time. @returns { value, ms } */
function timed(code, input) {
  const run = `const f = ${code}; const input = ${JSON.stringify(input)}; f('hm'); const t = process.hrtime.bigint(); const value = f(input); console.log(JSON.stringify({ value, ms: Number(process.hrtime.bigint() - t) / 1e6 }));`;
  const out = spawnSync(process.execPath, ['--require', require.resolve('./own-home'), '-e', run], { cwd: __dirname, encoding: 'utf8', timeout: 20e3 });
  assert.ok(!out.error, `hangs: ${out.error?.message}`);
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout.trim().split('\n').pop());
}
const HUMMED = ['u'.repeat(30) + 'm'.repeat(30) + 'x', 'm'.repeat(40) + 'x', 'ha'.repeat(40) + 'x', 'mmm hmm '.repeat(20) + 'x'];

test('a long “ummmm”, “mmmm” or laugh does not freeze him, whatever he is doing', () => {
  const places = {
    'thinking aloud': "require('../src/main/breath').hums", 'thinking aloud while he works': "(t) => require('../src/main/breath').hums(t, true)",
    'on the phone': "require('../src/main/talk/call').listens", 'during a job': "(t) => require('../src/main/talk/amid').amid(t, {})?.kind ?? null",
  };
  for (const [where, code] of Object.entries(places)) {
    const each = timed(`(t) => (Array.isArray(t) ? t : [t]).map((x) => { const at = process.hrtime.bigint(); (${code})(x); return Number(process.hrtime.bigint() - at) / 1e6; })`, HUMMED).value;
    each.forEach((ms, i) => assert.ok(ms < 50, `${where}: ${ms} ms for ${HUMMED[i].slice(0, 12)}…`));
  }
});

test('a robots file full of stars does not freeze him', () => {
  const allows = (path) => `(text) => require('../src/main/webtable/allowed').robots(text).allows('https://x.example${path}')`;
  const many = timed(allows('/' + 'a'.repeat(300)), 'User-agent: *\nDisallow: /' + '*a'.repeat(200) + 'b$');
  assert.equal(many.value, true);
  assert.ok(many.ms < 50, `${many.ms} ms`);
  const blanks = timed(allows('/a'), 'User-agent: *\nDisallow: /' + ' '.repeat(100e3) + 'x');
  assert.ok(blanks.ms < 100, `${blanks.ms} ms`);
});

test('stars in a robots file mean what they always did', () => {
  const { robots } = require('../src/main/webtable/allowed');
  const allowed = (rule, path) => robots(`User-agent: *\nDisallow: ${rule}`).allows('https://x.example' + path);
  for (const [rule, no, yes] of [
    ['/*.pdf$', ['/a.pdf', '/a.pdf/b.pdf'], ['/a.pdf?x', '/a.pd']], ['/a*b*c', ['/abc', '/axxbxxcxx'], ['/acb', '/ab']], ['/a$', ['/a'], ['/ab', '/']],
    ['/a*$', ['/a', '/abc'], ['/b']], ['/x**y', ['/xy', '/x1y2'], ['/x']], ['/*a*a$', ['/aa', '/a-a'], ['/a']], ['/p.html', ['/p.html?q=1'], ['/pxhtml']],
  ]) {
    for (const path of no) assert.equal(allowed(rule, path), false, `${rule} ${path}`);
    for (const path of yes) assert.equal(allowed(rule, path), true, `${rule} ${path}`);
  }
  // Too long to be a path: what it forbids stays forbidden, and it permits nothing.
  const long = '/a' + 'b'.repeat(3000);
  assert.equal(robots(`User-agent: *\nDisallow: ${long}`).allows('https://x.example' + long), false);
  assert.equal(robots(`User-agent: *\nDisallow: /a\nAllow: ${long}`).allows('https://x.example' + long), false);
});

test('a linear pattern says the same as the one it is made from', () => {
  const pattern = /^(?:(?:u+[hm]+|m+h*m*|ha+(?:ha+)*|(?:that |it )?is (?:ok|\(so\)))[\s,.!-]*)+$/i, same = linear(pattern);
  let yes = 0;
  const parts = ['um', 'UHH', 'mhm', 'm', 'haha', 'h', 'a', 'that is ok', 'is (so)', 'it is', ' ', ', ', '!', '-', 'x', '\n'];
  for (let n = 0; n < 5000; n++) {
    let text = '';
    for (let k = n; k > 0; k = Math.floor(k / parts.length)) text += parts[k % parts.length];
    assert.equal(same.test(text), pattern.test(text), JSON.stringify(text));
    yes += same.test(text);
  }
  assert.ok(yes > 100);
  // What it cannot do it refuses, instead of meaning something else.
  for (const odd of [/um/, /^(um)$/, /^(?=u)m$/, /^um\b$/, /^m{2}$/, /^m+?$/]) assert.throws(() => linear(odd).test('um'), /linear pattern/, String(odd));
});
