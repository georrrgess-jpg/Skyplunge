'use strict';
// The looks of the whole after the nine parts of 2.1 were joined: one kind of switch, one slim scrollbar, a light
// of its own for each page that can still be read, one voice on all pages, and no looks made up by a page itself.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '../src/renderer');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const PAGES = ['start', 'memory', 'files', 'connections', 'skills', 'web', 'history', 'tutorials'];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const bright = (c) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => ((x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05))(bright(a), bright(b));
const over = (top, under, share) => top.map((v, i) => v * share + under[i] * (1 - share));
/** The words a page shows: what stands between quotes, without what is said to the machine. */
const said = (f) => [...read(f).replace(/^\s*\/\/.*$|\/\*[\s\S]*?\*\/|\s\/\/ .*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]);

test('a switch looks the same whether it is a button or a checkbox', () => {
  const css = read('panel.css');
  assert.match(read('settings.html'), /type="checkbox"[^>]* class="switch"/);
  assert.match(css, /\.switch \{[^}]*appearance: none/, 'or Chromium draws a box of its own under it');
  for (const rule of css.match(/^\.switch[^{]*aria-checked[^{]*\{/gm)) assert.match(rule, /:checked/, rule);
});

test('the scrollbars are slim and have no arrows, in every window', () => {
  for (const f of ['theme.css', 'island.css', 'canvas-more.css', 'canvas.css', 'tasks.css', 'teach.css', 'home.css', 'settings.css', 'home/kit.css']) {
    assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /scrollbar-(?:width: (?:thin|auto)|color)/, `${f}: this brings the arrows back`);
  }
  assert.match(read('theme.css'), /::-webkit-scrollbar-button[^{]*\{ display: none/);
});

test('the light of each page can be read on its cards, dark and light', () => {
  const css = read('home/kit.css'), theme = read('theme.css');
  for (const page of [...PAGES.slice(1), 'crew', 'settings', 'camera', 'review']) {
    const [night, day] = [...css.matchAll(new RegExp(`\\[data-area='${page}'\\]\\)? \\{ --area: (#[0-9a-f]{6})`, 'g'))].map((m) => rgb(m[1]));
    assert.ok(night && day, page);
    const sheet = over([255, 255, 255], rgb(/--ink-2: (#[0-9a-f]{6})/.exec(theme)[1]), 0.052);
    for (const [look, area, ground] of [['dark', night, sheet], ['light', day, [255, 255, 255]]]) {
      const c = contrast(area, over(area, ground, 0.15)); // a number on its own tint
      assert.ok(c >= 4.5, `${page} in ${look}: ${c.toFixed(2)}`);
    }
  }
});

test('the head of a page is plain words on the sheet: no frame, no tile, and its light fades before it reaches them', () => {
  const css = read('home/kit.css'), rule = (s) => new RegExp(`^${s.replace(/\./g, '\\.')} \\{([^}]*)`, 'm').exec(css)?.[1] || '';
  for (const s of ['.page-head', '.emblem']) assert.doesNotMatch(rule(s), /background|box-shadow|border-radius/, s);
  assert.match(rule('.wash'), /mask: [^;]*transparent/);
  assert.match(rule('.wash'), /pointer-events: none/);
  assert.doesNotMatch(read('home/kit.js') + read('settings.js'), /sky-line|'rays'/);
});

test('words, weights and corners in Bob’s window and on the desktop come in steps, and in no others', () => {
  for (const f of ['home.css', 'settings.css', 'home/kit.css', 'home/crew.css', 'home/photos.css', 'home/rewind.css', 'home/rules.css', 'home/study.css', 'home/guides.css', 'home/tutorials.css',
    'island.css', 'answers.css', 'live-cards.css', 'tasks.css', 'text.css', 'teach.css', 'monitors.css', 'canvas.css']) {
    for (const line of read(f).split('\n').filter((l) => !/\.su-|\.likeness|\.combo|\.cw-|\.rs-leaf/.test(l))) {
      for (const [, px] of line.matchAll(/font-size: ([\d.]+)px/g)) assert.ok(Number(px) > 36, `${f}: ${line.trim().slice(0, 120)}`); // only a figure of its own may stand outside
      assert.doesNotMatch(line, /font-weight: \d/, `${f}: ${line.trim().slice(0, 120)}`);
      for (const [, px] of line.matchAll(/border-radius: ([\d.]+)px[;} ]/g)) assert.ok(Number(px) < 7 || Number(px) === 99, `${f}: ${line.trim().slice(0, 120)}`);
    }
  }
});

test('no two pages wear the same sign, and no page the sign of something one does', async () => {
  const signs = [...read('home.js').matchAll(/name: '(\w+)', title: '[^']*', icon: '(\w+)'/g)].map((m) => m[2]);
  assert.ok(signs.length > 15);
  assert.equal(new Set(signs).size, signs.length, signs.join(' '));
  for (const act of ['undo', 'copy', 'bin', 'search', 'plus']) assert.ok(!signs.includes(act), act);
  const { ICONS } = await import(require('url').pathToFileURL(path.join(dir, 'icons.js')));
  for (const s of signs) assert.ok(ICONS[s], s);
});

test('the one thing a page is there for has the warm button, on every page alike', () => {
  const lead = { crew: 'Get it done', rules: 'Make a rule', tutorials: 'Start filming', memory: 'Remember', learned: 'Teach', web: 'Look it up', spaces: 'Save what is open', skills: 'Teach me something', rewind: 'Switch it on' };
  for (const [page, word] of Object.entries(lead)) assert.match(read(`home/${page}.js`), new RegExp(`button\\([^\\n]*'${word}'[^\\n]*'flow'\\)`), page);
});

test('the three pages for learning are one family: one card on their shelves, one way to go on, and a button that waits is no dimmed colour', () => {
  const learn = read('home/learn.css'), own = { study: 'st-deck', sheets: 'sh-card', guides: 'sg-book' };
  for (const [page, card] of Object.entries(own)) {
    assert.match(learn, new RegExp(`:is\\([^)]*\\.${card}[^)]*\\) \\{ [^}]*background: var\\(--tile\\)`), page);
    assert.doesNotMatch(read(`home/${page}.css`), new RegExp(`^\\.${card} \\{[^}]*(?:background|padding|border-radius)`, 'm'), `${page} has no card of its own`);
  }
  for (const page of ['sheets', 'guides']) assert.match(read(`home/${page}.js`), /class: `onward [^\n]*[^]{0,900}'flow big'/, page);
  assert.match(read('home/kit.css'), /\.btn:is\(\.main, \.flow\):disabled \{ opacity: 1; background: var\(--fill-2\)/);
  assert.match(read('home/sheets.js'), /button\('Make it', [^\n]*'main'\)/, 'the warm one is for going on, or for the first try');
});

test('a row of Rewind keeps its words beside the sign in a narrow window', () => {
  const css = read('home/rewind.css'), narrow = css.slice(css.indexOf('max-width: 680px'));
  // Three columns and four things: without a place of its own the title falls under the sign, 38 pixels wide.
  for (const what of ['.mark', '.grow', '.acts']) assert.match(narrow, new RegExp(`\\.rw:not\\(\\.first\\) > \\${what} \\{ grid-area: `));
});

test('every page speaks as Bob himself, and wears only what the kit has', () => {
  for (const page of PAGES) {
    for (const text of said(`home/${page}.js`)) assert.doesNotMatch(text, /(?:^|[\s“])(?:he|his|him|himself|Bob (?:uses|asks|reads|can|is|has|had|keeps|knows|will|starts|does|picked|forgets))\b/i, `${page}: ${text}`);
    assert.doesNotMatch(read(`home/${page}.js`), /\bstyle: |\.style\b/, `${page} has looks of its own`);
  }
});

test('what explains a setting is a sentence, and never a wall of them', () => {
  for (const [, html] of read('settings.html').matchAll(/<small[^>]*>([\s\S]*?)<\/small>/g)) {
    const text = html.replace(/<[^>]+>/g, '');
    if (!text) continue; // filled in by settings.js
    assert.match(text, /\.$/, text);
    assert.ok(text.length < 130, `${text.length} letters: ${text}`);
  }
  for (const [, block] of read('settings.js').matchAll(/^ {2}(?:voice|pace|approval): \{ (.*) \},$/gm)) for (const [, text] of block.matchAll(/: '([^']+)'/g)) assert.match(text, /\.$/, text);
});

test('signs without words have a name, also in a narrow window', () => {
  assert.match(read('home.js'), /title: p\.title, onclick: \(\) => go\(p\.name/);
  assert.match(read('home.js'), /class: 'more', title: 'More'/, 'and what the narrow list has no room for stands behind a sign with a name');
});

test('the sign that he is watching follows dark and light', () => {
  assert.match(read('teach.js'), /applyTheme\(s\.accent, s\.look\)/);
  assert.doesNotMatch(read('teach.css'), /rgba\(255, 255, 255|, white\)/, 'white on white cannot be seen');
});

test('Bob stands on the start page as large as he always has', () => {
  const css = read('home.css');
  assert.match(css, /^\.hero \{[^}]*grid-template-columns: minmax\(0, 1fr\) 200px;/m);
  assert.doesNotMatch(/^\.hero canvas \{[^}]*\}/m.exec(css)[0], /zoom|scale/); // only a small window makes him smaller
});

test('on the desktop only live.js speaks to a screen reader', () => {
  for (const f of ['island', 'text', 'teach', 'video', 'tasks', 'widgets', 'monitors']) {
    assert.doesNotMatch(read(`${f}.html`), /aria-live|role="(?:status|alert)"/, f);
    if (f !== 'monitors') assert.match(read(`${f}.js`), /from '\.\/live\.js'/, f);
  }
});

test('widgets have one width and one gap between them, and nothing on a task that is open looks struck out', () => {
  const css = read('widgets.css'), [, gap, column] = /GAP = (\d+)[\s\S]*COLUMN = (\d+)/.exec(read('widgets/places.js'));
  assert.match(css, new RegExp(`width: var\\(--wide, ${column}px\\)`)); // as wide as a column of the grid they snap to, see widgets/places.js
  assert.equal((Number(column) + Number(gap)) % 12, 0);
  for (const line of css.split('\n').filter((l) => /^\.w(?:\[data-kind|:is\(\[data-kind)[^{ ]*\{ width:/.test(l.replace(') {', '){').replace('] {', ']{')))) assert.match(line, /'table'/, line.slice(0, 140));
  // The contrast themes of Windows draw a line through words in their own colour, also one that was meant to be clear.
  for (const line of read('tasks.css').split('\n').filter((l) => /line-through/.test(l))) assert.match(line.split('{')[0], /\.ticked|\.done/, line.slice(0, 120));
});

test('signs grow with the words beside them, and nothing asks Windows alone whether to stand still', () => {
  for (const f of ['island.css', 'answers.css', 'tasks.css', 'panel.css']) assert.match(read(f), /svg \{[^}]*width: calc\(\d+px \* var\(--sign\)\)/, f);
  for (const f of ['island.js', 'thread.js', 'tasks.js', 'overlay.js', 'overlay-spot.js', 'canvas.js', 'canvas-strokes.js', 'holo.js', 'widgets.js']) assert.doesNotMatch(read(f), /prefers-reduced-motion/, f);
});

test('what is only a spot of colour is still to be seen in the contrast themes of Windows', () => {
  for (const [f, what] of [['text.css', 'li::before'], ['teach.css', '.eye'], ['tasks.css', '.row'], ['answers.css', '.glass'], ['widgets.css', '.w']]) {
    const block = read(f).split('@media (forced-colors: active)')[1];
    assert.ok(block?.includes(what), `${f}: ${what}`);
  }
});

test('in a contrast theme the colours of a widget can still be seen where one chooses among them', () => {
  const css = read('widgets.css'), block = css.split('@media (forced-colors: active)').at(-1);
  assert.match(block, /:is\(\.w-swatch, \.w-hue\) \{ forced-color-adjust: none;/);
  assert.match(block, /:root \.w-look \.w-swatch \{ background: var\(--c\) !important;/, 'also the chosen one, which would else be in the colour of what is chosen');
  assert.match(block, /:root \.w-look \.w-hue \{ background: var\(--hues\) padding-box !important;/);
  assert.match(css, /--hues: linear-gradient\(90deg, hsl\(0 /);
});
