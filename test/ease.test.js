'use strict';
// What makes Bob easier to see and use: the choices, how they reach every window at once, and that the looks they lead to
// can be read, reckoned from the colours in theme.css themselves.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { EASE, easeOf, textFactor } = require('../src/main/ease');

const dir = path.join(__dirname, '../src/renderer'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const main = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');

test('the size of words goes by the setting, else by Windows, and stays from 1 to 2', () => {
  assert.equal(textFactor({ textSize: 0 }), 1);
  assert.equal(textFactor({ textSize: 0 }, { textScale: 150 }), 1.5);
  assert.equal(textFactor({ textSize: 130 }, { textScale: 150 }), 1.3);
  assert.equal(textFactor({ textSize: 900 }), 2);
  assert.equal(textFactor({ textSize: 20 }), 1);
});

test('a window that is enlarged as a whole does not enlarge its words a second time', () => {
  assert.deepEqual([easeOf({ textSize: 200 }).text, easeOf({ textSize: 200 }, {}, { zoomed: true }).text], [2, 1]);
  assert.equal(easeOf({ textSize: 200 }, {}, { zoomed: true }).factor, 2);
  assert.equal(easeOf({ textSize: 150 }).roomy, true); // large words come with large things to press
});

test('what is sent is whole, and never more than that', () => {
  const e = easeOf({ contrast: 'high', secret: 'x', instructions: 'private words' });
  assert.equal(e.contrast, 'high');
  assert.doesNotMatch(JSON.stringify(e), /private|secret/);
  assert.equal(e.captions.who, 'off');
  assert.equal(EASE.voiceSpeed, 1.1); // as he has always spoken
});

test('every window gets it: before its first frame, after it is loaded again, and with each change', () => {
  assert.match(main, /additionalArguments: \[`--bob-ease=/);
  assert.match(main, /'did-finish-load', \(\) => putEase/);
  assert.match(/function broadcastSettings\(\) \{[\s\S]*?\n\}/.exec(main)[0], /easy\.forEach/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8'), /'ease'/);
  assert.match(main, /require\('\.\/camera\/access'\)\.mediaAccess\(electronSession\.defaultSession/);
  const { mediaAccess } = require('../src/main/camera/access');
  const capture = { webContents: { getURL: () => 'bob://app/capture.html' } };
  const home = { webContents: { getURL: () => 'bob://window/home.html' } };
  let check;
  mediaAccess({ setPermissionCheckHandler: (fn) => (check = fn), setPermissionRequestHandler() {} },
    { capture: () => capture, home: () => home, camera: () => null });
  for (const { webContents: wc } of [capture, home]) {
    assert.ok(check(wc, 'media', wc.getURL(), { mediaType: 'audio', isMainFrame: true }), 'the microphone is allowed there as well');
    assert.ok(!check(wc, 'media', wc.getURL(), { mediaType: 'video', isMainFrame: true }));
  }
  assert.match(main, /page === 'home' \? 'window' : 'app'/, 'or the bar would be enlarged with his window: Chromium goes by the host');
  assert.match(read('themes.js'), /^import '\.\/ease\.js'/m);
});

test('put on in a window: marks on the root, words that stay, and stillness', async (t) => {
  const was = { document: globalThis.document, window: globalThis.window, matchMedia: globalThis.matchMedia };
  t.after(() => Object.assign(globalThis, was));
  const root = { dataset: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; } } }, heard = {};
  Object.assign(globalThis, { document: { documentElement: root }, matchMedia: () => ({ matches: false, addEventListener() {} }), window: { bobApi: { ease: { text: 1.5, contrast: 'high' }, on: (c, f) => (heard[c] = f) } } });
  const e = await import(`${pathToFileURL(path.join(dir, 'ease.js'))}?own`);
  assert.deepEqual([root.dataset.contrast, root.dataset.text, root.style.props['--text'], root.dataset.motion], ['high', 'large', '1.5', undefined]);
  const seen = [];
  e.onEase((x) => seen.push(x.stay));
  heard.ease({ contrast: 'auto', motion: 'less', stay: 0, text: 1 });
  assert.deepEqual([root.dataset.contrast, root.dataset.motion, root.dataset.text, e.calm(), e.lasts(4000)], [undefined, 'less', undefined, true, Infinity]);
  heard.ease({ stay: 2 });
  assert.equal(e.lasts(4000), 8000);
  assert.deepEqual(seen, [0, 2]);
});

// ---------------------------------------------------------------- contrast ---
const css = read('theme.css');
const block = (head) => { const i = css.indexOf(`${head} {`); return css.slice(i, css.indexOf('\n}', i)); };
const DARK = block(':root {\n  color-scheme: dark;').length > 10 ? block(':root {\n  color-scheme: dark;') : css.slice(css.indexOf(':root {\n  color-scheme: dark;'), css.indexOf("\n:root[data-look='light']"));
const LIGHT = block(":root[data-look='light']"), HIGH = block(":root[data-contrast='high']"), HIGH_LIGHT = block(":root[data-contrast='high'][data-look='light']");
/** A token as [r, g, b, a] */
const token = (name, ...from) => {
  const v = from.map((b) => new RegExp(`${name}: ([^;]+);`).exec(b)?.[1]).find(Boolean);
  const hex = /^#([0-9a-f]{6})/i.exec(v), rgba = /^rgba\(([^)]+)\)/.exec(v);
  return hex ? [...[0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)), 1] : rgba[1].split(',').map(Number);
};
const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
const bright = (c) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => ((x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05))(bright(a), bright(b));

test('words and edges can be seen, in every look', () => {
  for (const [look, ground, words, quiet, edge, ...from] of [
    ['dark', [40, 41, 48], 12, 5.5, 3, DARK], ['light', [255, 255, 255], 12, 5.5, 3, LIGHT, DARK],
    ['high contrast, dark', [0, 0, 0], 15, 9, 7, HIGH, DARK], ['high contrast, light', [255, 255, 255], 15, 9, 7, HIGH_LIGHT, HIGH, LIGHT, DARK],
  ]) {
    for (const [name, least] of [['--cream', words], ['--dust', quiet], ['--edge', edge], ['--coral', 4.5], ['--mint', 4.5]]) {
      const c = contrast(over(token(name, ...from), ground), ground);
      assert.ok(c >= least, `${name} in ${look}: ${c.toFixed(2)}, not ${least}`);
    }
    const lit = over(token('--pick', ...from), ground), c = contrast(over(token('--cream', ...from), lit), lit);
    assert.ok(c >= 4.5, `words on what is chosen in ${look}: ${c.toFixed(2)}`);
  }
});

test('a switch shows which way it stands by its shape, and has an edge both ways', () => {
  const s = read('panel.css');
  assert.match(s, /\.switch \{[^}]*box-shadow: inset 0 0 0 1\.5px var\(--edge\)/);
  assert.match(s, /:root\[data-look='light'\] \{ --switch-edge: color-mix/);
  assert.doesNotMatch(s, /\.switch[^{]*\{[^}]*--glow/);
});

test('only what is Bob himself glows', () => {
  for (const f of ['panel.css', 'home.css', 'settings.css', 'home/kit.css']) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /var\(--glow\)/, f);
});
