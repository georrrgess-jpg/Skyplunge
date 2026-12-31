'use strict';
// The look that Bob brings along for web pages: one line in the head of a page becomes typefaces, colours for day and night,
// everything one presses, and drawings. Whether it can be read is reckoned here; how it behaves is tried in test/program-electron.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const kit = require('../src/main/craft/program/kit');
const { split, reread, join } = require('../src/main/craft/program/files');
const { PALETTES } = require('../src/main/craft/picture/kit');
const { contrast } = require('../src/main/craft/motion/look');
const program = require('../src/main/craft/tools/program');
const { textTokens } = require('../src/main/sight');

const page = (link, body = '<h1>Hi</h1>') => `=== index.html ===\n<!doctype html><html lang="en"><head><title>A</title><meta name="viewport" content="width=device-width, initial-scale=1">${link}</head><body>${body}</body></html>`;
const dress = (source) => kit.dress(split(source).files);

test('one line in the head brings the look, and the page needs nothing from anywhere', () => {
  const { files, wrong, kit: on } = dress(page('<link rel="stylesheet" href="kit.css" data-theme="clay">', '<i data-icon="cart"></i>'));
  assert.deepEqual([wrong, on, [...files.keys()]], [[], true, ['index.html', 'kit.css', 'kit.js']]);
  const css = files.get('kit.css');
  assert.match(css, /font-family:"Fraunces";src:url\(data:font/);
  assert.match(css, /prefers-color-scheme:dark/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /url\(["']?https?:/);
  assert.match(files.get('index.html'), /kit\.css"[^>]*>\n<script src="kit\.js"><\/script>/);
  new Function(files.get('kit.js')); // it can be read
  assert.match(files.get('kit.js'), /ICONS = \{"cart":"<svg/);
  assert.doesNotMatch(files.get('kit.js'), /"plane":/);
});

test('a page without that line, or with a kit of its own, stays as it was written', () => {
  const plain = page('<link rel="stylesheet" href="style.css">');
  assert.deepEqual([...dress(plain).files], [...split(plain).files]);
  assert.equal(dress(`${page('<link rel="stylesheet" href="kit.css">')}\n=== kit.css ===\nbody{color:red}`).files.get('kit.css').trim(), 'body{color:red}');
});

test('what is not there is said, with what there is', () => {
  const wrong = (link, body) => dress(page(link, body)).wrong.join(' | ');
  assert.match(wrong('<link rel="stylesheet" href="kit.css" data-theme="rainbow">'), /no data-theme “rainbow”; there are ember/);
  assert.match(wrong('<link rel="stylesheet" href="kit.css" data-fonts="Papyrus">'), /data-fonts is two of Anton/);
  assert.match(wrong('<link rel="stylesheet" href="kit.css" data-accent="red">'), /data-accent is a colour/);
  assert.match(wrong('<link rel="stylesheet" href="kit.css">', '<i data-icon="unicorn"></i>'), /no data-icon “unicorn”; there are /);
  assert.match(dress('=== a.svg ===\nflumph').wrong.join(), /a\.svg: there is no drawing/);
  assert.match(program.check(page('<link rel="stylesheet" href="kit.css" data-theme="rainbow">'), { options: { kind: 'web' } }).join(), /rainbow/);
  assert.deepEqual(program.check(`${page('<link rel="stylesheet" href="kit.css">', '<h1>Hi</h1><img src="hero.svg" alt="A dog">')}\n=== hero.svg ===\ndog brown`, { options: { kind: 'web' } }), []);
});

test('signs whose names a script puts together are all there', () => {
  const js = dress(page('<link rel="stylesheet" href="kit.css">', '<script>for (const t of ["sun", "moon"]) document.body.append(kit.icon(t));</script>')).files.get('kit.js');
  assert.match(js, /"moon":/);
  assert.match(js, /"plane":/);
});

test('every palette can be read by day and by night, in its bands, and with an accent of their own', () => {
  const of = (k) => Object.fromEntries(['ground', 'ink', 'accent', 'second', 'quiet', 'on-accent'].map((n, i) => [n, PALETTES[k][i]])), bad = [];
  const look = (name, p) => { const m = kit.modes(p); for (const mode of ['light', 'dark']) { const t = m[mode]; for (const [a, b, least] of [['ink', 'ground', 7], ['ink', 'panel', 7], ['on-accent', 'accent', 4.5], ['on-accent', 'accent-up', 4.5], ['accent-ink', 'ground', 4.5], ['accent-ink', 'panel', 4.5], ['soft', 'ground', 4.5], ['soft', 'panel', 4.5], ['rim', 'panel', 3], ['good', 'panel', 4.5], ['bad', 'panel', 4.5]]) if (contrast(t[a], t[b]) < least - 0.02) bad.push(`${name} ${mode}: ${a} on ${b} ${contrast(t[a], t[b]).toFixed(2)}`); } };
  for (const k of Object.keys(PALETTES)) look(k, of(k));
  for (const accent of ['#ffee00', '#777777', '#e4002b', '#00a550', '#0057b8', '#ffffff', '#000000']) look(accent, { ...of('ice'), accent, 'on-accent': '' });
  assert.deepEqual(bad, []);
});

test('a drawing that is named in one line is painted, and goes on being that line when the page is changed later', (t) => {
  const source = '=== hero.svg ===\nsky sunset | mountains\nsea 62\n=== own.svg ===\n<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>', { files, wrong } = dress(source), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(wrong, []);
  assert.match(files.get('hero.svg'), /^<!-- painted by Bob --><svg [^>]*xmlns=/);
  assert.doesNotMatch(files.get('hero.svg'), /data-crop|currentColor/);
  assert.match(files.get('own.svg'), /M0 0/);
  for (const [n, text] of files) fs.writeFileSync(path.join(dir, n), text);
  const project = { source, folder: dir, files: [...files.keys()].map((n) => ({ path: path.join(dir, n) })) };
  assert.equal(reread(project), join(split(source).files));
  fs.writeFileSync(path.join(dir, 'hero.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
  assert.match(reread(project), /circle r="4"/, 'what they have drawn themselves is theirs');
});

test('the instructions name only what the kit has, and stay short', () => {
  const text = require('../src/main/craft/program/brief').more[0].text, css = fs.readFileSync(path.join(__dirname, '../src/main/craft/program/kit/kit.css'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '../src/main/craft/program/kit/behave.js'), 'utf8');
  assert.ok(textTokens(text) < 1150, String(textTokens(text)));
  for (const c of 'top name stay band quiet accent dark hero split mid cover wrap grid row apart stack kicker lead num tag good bad card lifts sign list steps ticks foot btn main plain large icon field seg switch empty app s3 s9 tall bar ring sway new'.split(' ')) { assert.match(css, new RegExp(`\\.${c}(?![\\w-])`), c); assert.match(text, new RegExp(`\\b${c}\\b`), c); }
  for (const v of [...text.matchAll(/(--[a-z][\w-]*)/g)].map((m) => m[1])) assert.ok(css.includes(v) || dress(page('<link rel="stylesheet" href="kit.css">')).files.get('kit.css').includes(`${v}:`), v);
  for (const f of [...text.matchAll(/\bkit\.(load|save|toast|change|count|icon)\b/g)].map((m) => m[1])) assert.match(js, new RegExp(`window\\.kit = \\{[^}]*\\b${f}\\b`));
  const { signs } = { signs: /data-icon="cart"><\/i>: ([^.]+)\./.exec(text)[1].split(' ') };
  assert.ok(signs.length > 60 && !signs.includes('undefined'));
});

test('the critic says what looks as if nobody had cared, and leaves alone who wants it plain', async () => {
  const critic = require('../src/main/critic');
  const desk = { overflow: [], contrast: [], nameless: [], unlabelled: [], noalt: [], tiny: [], small: [], covered: [], cut: [], canvases: [], words: 200, used: 22, blue: ['<a> “Prices”'] };
  const made = { report: { main: 'index.html', page: { pages: { 'index.html': { desk, phone: desk } }, wrong: [], again: [], asked: [], own: [], press: { dead: [], still: [], covered: [] }, hollow: ['<ul id="days">'] } } };
  const say = async (request, source) => (await critic.measure({ kind: 'program', request, made, source, ready: {} })).findings.map((f) => f.what).join('\n');
  const all = await say('a site for my bakery', page('', '<a href="#x">Prices</a>'));
  for (const re of [/blue of the browser/, /typefaces of the system/, /mouse is over/, /Only 22 percent/, /Still empty/, /without a single picture/]) assert.match(all, re);
  assert.equal(await say('a plain html page without css', page('', '<a href="#x">Prices</a>')), '');
});

test('a class that nothing knows is named, one that a script looks for or the kit has is not', () => {
  const { measure } = require('../src/main/critic/measures/program'), empty = { contrast: [], overflow: [], nameless: [], unlabelled: [], noalt: [], tiny: [], small: [], cut: [], canvases: [], blue: [], words: 5, used: 60 };
  const of = (body) => measure({ request: 'a bill splitter', source: page('<link rel="stylesheet" href="kit.css">', body), made: { report: { main: 'index.html', page: { pages: { 'index.html': { desk: empty, phone: empty } }, wrong: [], again: [], asked: [], own: [], press: { dead: [], still: [], covered: [] } } } } }).map((f) => f.what).join();
  assert.match(of('<p class="num">1</p><p class="grand">9</p>'), /no?r you have a style for \.grand$/i);
  assert.doesNotMatch(of('<main class="app"><p class="num row-a">1</p><i class="switch tick"></i></main><script>document.querySelector(".row-a, .tick")</script>'), /have a style for/);
});
