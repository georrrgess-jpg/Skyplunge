'use strict';
// Nothing that is said, and nothing that a site sends, may keep Bob busy for so long that he stands still. Each check runs in
// a process of its own with an end to it: a pattern that hangs could not be stopped from in here.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const { linear } = require('../src/main/linear');

/** Runs `(input) => …`, which gets its text by stdin, since a command line on Windows holds only 32,000 letters, often enough for a fair time. @returns { value, ms } */
function timed(code, input) {
  const run = `const f = ${code}; const input = JSON.parse(require('fs').readFileSync(0, 'utf8')); f('hm'); const t = process.hrtime.bigint(); const value = f(input); console.log(JSON.stringify({ value, ms: Number(process.hrtime.bigint() - t) / 1e6 }));`;
  const out = spawnSync(process.execPath, ['--require', require.resolve('./own-home'), '-e', run], { cwd: __dirname, encoding: 'utf8', timeout: 20e3, input: JSON.stringify(input) });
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
    each.forEach((ms, i) => assert.ok(ms < 150, `${where}: ${ms} ms for ${HUMMED[i].slice(0, 12)}…`));
  }
});

test('a robots file full of stars does not freeze him', () => {
  const allows = (path) => `(text) => require('../src/main/webtable/allowed').robots(text).allows('https://x.example${path}')`;
  const many = timed(allows('/' + 'a'.repeat(300)), 'User-agent: *\nDisallow: /' + '*a'.repeat(200) + 'b$');
  assert.equal(many.value, true);
  assert.ok(many.ms < 150, `${many.ms} ms`);
  const blanks = timed(allows('/a'), 'User-agent: *\nDisallow: /' + ' '.repeat(100e3) + 'x');
  assert.ok(blanks.ms < 200, `${blanks.ms} ms`);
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

test('long words, a long “okay”, one sound over and over or “spelled” again and again do not freeze him either', () => {
  const long = 'I think that the international organisations representatives considerably misunderstand requirements when they collaborate with';
  const places = [
    ["(t) => require('../src/main/breath').restAfter(t)", long, 2400],
    ["(t) => require('../src/main/talk/around').around(t)", 'm'.repeat(60) + 'x', ''],
    ["(t) => require('../src/main/heard').madeUp(t)", 'a'.repeat(400) + 'b', ''],
    ["(t) => require('../src/main/heard').madeUp(t)", 'ha-'.repeat(150) + 'x', ''],
    ["(t) => String(require('../src/main/dictation/words').heard(t))", "that's spelled ".repeat(40), 'null'],
  ];
  for (const [code, input, value] of places) {
    const got = timed(code, input);
    assert.ok(got.ms < 200, `${got.ms} ms for ${input.slice(0, 20)}…`);
    if (value !== 'null') assert.equal(got.value, value, input.slice(0, 20));
  }
});

test('the same small sound twelve times and nothing else was said by nobody, as before', () => {
  const { madeUp } = require('../src/main/heard');
  for (const t of ['ha '.repeat(12), 'Ha, ha! '.repeat(6), 'no no '.repeat(6) + 'no', 'la-la-'.repeat(8), 'Thank you.'.repeat(12), 'ééé'.repeat(6)]) assert.equal(madeUp(t), 'loop', t);
  for (const t of ['ha '.repeat(11), 'ha '.repeat(12) + 'who', 'one two three four five six seven eight nine ten eleven twelve']) assert.equal(madeUp(t), '', t);
});

// Not only speech: text on the screen, in files, from a website and from the model goes through patterns too.
const FOREIGN = [
  ['a word on the screen', "(t) => require('../src/main/ocr/sense').good(t)", 'a' + "'s".repeat(28) + '\t', 0],
  ['keys to press', "(t) => { try { return require('../src/main/parser').parseLine(t).op; } catch { return ''; } }", 'press win+t' + '+e'.repeat(27) + ' x', 'press'],
  ['a formula', "(t) => require('../src/main/drawing/closeup').chemical(t)", 'Aa' + 'AA0'.repeat(18) + 'x', 'Aa' + 'AA0'.repeat(18) + 'x'],
  ['the small numbers in a formula', "(t) => require('../src/main/drawing/closeup').chemical(t)", 'x' + 'AA00'.repeat(20) + ' H_2', 'x' + 'AA00'.repeat(20) + ' H₂'],
  ['the empty cells of a table', "(t) => { const all = []; require('../src/main/library/texts').html(t, { para: (p) => all.push(p), head() {} }); return all.length; }", '<td></td>'.repeat(40) + 'x', 1],
  ['what to correct', "(t) => require('../src/main/text/wishes').understand(t)?.fix ?? null", 'fix the spelling' + ', grammar'.repeat(30) + ', tone', null],
  ['the size of something to build', "(t) => require('../src/main/buildplan/says').wish(t)", 'how do i build a wooden table ' + '1'.repeat(59) + '~', null],
  ['a picture like another', "(t) => require('../src/main/art/reference').fromReference(t, {})", 'redraw my dog to ' + 's'.repeat(270) + ',', null],
  ['how words should look in Word', "(t) => { try { return require('../src/main/packs/office').ops.word.parse(t); } catch { return 'refused'; } }", 'format ' + '"A"'.repeat(40), 'refused'],
  ['what a worksheet is about', "(t) => require('../src/main/sheets/phrases').understand(t)?.act", 'make a worksheet about frogs ' + 'with,'.repeat(40) + 'x', 'make'],
  ['a little more', "(t) => require('../src/main/placing/more').after(t, {})", 'tiny bit '.repeat(30) + 'x', null],
  ['the places in a picture', "(t) => require('../src/main/art/scene').readItem(t).n.length", 'sun 0,.' + '0,00,.'.repeat(28) + 'x', 0],
  ['how something in a drawing is turned', "(t) => require('../src/renderer/svg-rules.js').allowed('g', [['transform', t]]).length", ('translate(1)' + ' '.repeat(3)).repeat(14) + 'x', 0],
  ['how fast he talks', `(t) => { const skills = [], talk = { use: (s) => skills.push(s), emit() {}, on() {}, agent: {}, skills };
    require('../src/main/parts/speech')({ talk, settings: { get: () => 0 } });
    skills[0].match('speak slower').run();
    return skills[0].match(t); }`, 'way too '.repeat(7) + 'x', null],
];
for (const [what, code, input, value] of FOREIGN) test(`text made to be hard to read does not freeze him: ${what}`, () => {
  const got = timed(code.replace(/\n\s*/g, ' '), input);
  assert.deepEqual(got.value, value);
  assert.ok(got.ms < 200, `${got.ms} ms`);
});

test('“format” in Word finds the end of the words as before: colons in quotes belong to them', () => {
  const { parse } = require('../src/main/packs/office').ops.word, words = (line) => parse(`format ${line}`).args.on;
  assert.deepEqual(words('"Note: read this": bold'), { words: 'Note: read this' });
  assert.deepEqual(words('5" pipe: bold'), { words: '5" pipe' });
  assert.deepEqual(words('“To: Ann”: bold, red'), { words: 'To: Ann' });
  assert.deepEqual(words('under "Costs: 2026": bold'), { under: 'Costs: 2026' });
  assert.equal(words('selection: bold'), 'selection');
  assert.deepEqual(words('"Note: bold'), { words: '"Note' }, 'a quotation mark that is never closed is a letter like any other');
});
