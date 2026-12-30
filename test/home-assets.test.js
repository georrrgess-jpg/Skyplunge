'use strict';
// Home combines its bundled styles only while the window is opening.
// Keep the CSP and the absolute URL of every CSS asset unchanged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { home } = require('./own-home');
const withStyles = require('../src/main/home-sheet');
const source = path.join(__dirname, '../src/renderer');

test('Home keeps the original markup, policy, cascade and local asset addresses', async () => {
  const file = path.join(source, 'home.html'), original = await fs.readFile(file, 'utf8');
  const address = 'bob://window/home.html';
  const response = await withStyles(file);
  assert.match(response.headers.get('content-type'), /^text\/html; charset=utf-8$/i);
  const body = await response.text(), sheets = [...body.matchAll(/<style>([\s\S]*?)<\/style>/g)];
  let i = 0;
  const seen = new Set();
  async function check(css, from, after) {
    for (const [, relative] of css.matchAll(/(?:@import\s+|url\(\s*)['"]?([^'")\s;]+)/gi)) {
      if (/^data:|^#/.test(relative)) continue;
      const old = new URL(relative, from), now = new URL(relative, after);
      assert.equal(now.href, old.href, from);
      assert.equal(now.protocol, 'bob:');
      assert.equal(now.host, 'window');
      if (seen.has(now.pathname)) continue;
      seen.add(now.pathname);
      const target = path.join(source, now.pathname.startsWith('/assets/') ? '../..' : '.', now.pathname);
      await fs.access(target);
      if (target.endsWith('.css')) await check(await fs.readFile(target, 'utf8'), old, now);
    }
  }
  const originalLinks = [...original.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)];
  for (const [, name] of originalLinks) {
    const css = await fs.readFile(path.join(source, name), 'utf8');
    if (body.includes('<link rel="stylesheet" href="' + name + '">')) continue;
    assert.equal(sheets[i++][1], css, name);
    await check(css, new URL(name, address), address);
  }
  assert.equal(i, sheets.length);
  assert.ok(i > 1);
  const restored = originalLinks.filter(([tag]) => !body.includes(tag));
  let n = 0;
  assert.equal(body.replace(/<style>[\s\S]*?<\/style>/g, () => restored[n++][0]), original);
  for (const page of ['/home/start.css', '/home/find.css', '/work-frame.css', '/find.svg', '/assets/onest.woff2']) assert.ok(seen.has(page), page);
});

test('an unfamiliar, external, escaped or markup-containing stylesheet stays a link', async () => {
  const dir = await fs.mkdtemp(path.join(home, 'style-'));
  const file = path.join(dir, 'home.html');
  const html = ['../other.css', 'https://invalid.test/style.css', 'home/uses-relative.css', 'unsafe.css'].map((name) => '<link rel="stylesheet" href="' + name + '">').join('\n');
  await fs.mkdir(path.join(dir, 'home'));
  await fs.writeFile(file, html);
  await fs.writeFile(path.join(dir, 'home/uses-relative.css'), 'i { background: url("image.svg"); }');
  await fs.writeFile(path.join(dir, 'unsafe.css'), '/* </sTyLe> */');
  assert.equal(await (await withStyles(file)).text(), html);
});

test('all that the first page is made of is asked for at once, and nothing that is no longer needed', async () => {
  const html = await fs.readFile(path.join(source, 'home.html'), 'utf8'), need = new Set();
  async function follow(file) {
    if (need.has(file)) return;
    need.add(file);
    const code = await fs.readFile(path.join(source, file), 'utf8');
    for (const [, from] of code.matchAll(/^(?:import|export)\s(?:[^;'"]*?\sfrom\s+)?'(\.[^']+)'/gm)) await follow(path.posix.join(path.posix.dirname(file), from));
  }
  for (const file of ['home.js', 'home/start.js', 'home/start-composer.js']) await follow(file);
  const asked = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(([, name]) => name);
  assert.deepEqual([...asked].sort(), [...need].sort(), 'home.html has one <link rel="modulepreload"> for each of them');
  for (const [, name] of html.matchAll(/<link rel="preload" as="style" href="([^"]+)">/g)) await fs.access(path.join(source, name));
});

test('an installed Bob puts the page together once, and one that is worked on sees each change', async () => {
  const dir = await fs.mkdtemp(path.join(home, 'again-'));
  for (const [folder, second] of [['app.asar', 'one'], ['app', 'two']]) {
    const file = path.join(dir, folder, 'home.html');
    await fs.mkdir(path.join(dir, folder));
    await fs.writeFile(file, '<link rel="stylesheet" href="a.css">');
    await fs.writeFile(path.join(dir, folder, 'a.css'), 'one');
    assert.equal(await (await withStyles(file)).text(), '<style>one</style>');
    await fs.writeFile(path.join(dir, folder, 'a.css'), 'two');
    assert.equal(await (await withStyles(file)).text(), `<style>${second}</style>`, folder);
  }
});
