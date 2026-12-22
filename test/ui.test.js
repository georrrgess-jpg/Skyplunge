'use strict';
// What the bar, Bob and the settings promise, checked without opening a window.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const at = (f) => path.join(__dirname, '../src/renderer', f);
const read = (f) => fs.readFileSync(at(f), 'utf8');
const load = (f) => import(at(f));

/** A canvas that only counts how often it is painted on, and a clock that moves when the test says so. */
function stage({ calm = false } = {}) {
  let now = 0, asked = [], timers = [];
  const count = { frames: 0, clears: 0 };
  const canvas = () => {
    const ctx = new Proxy({}, {
      get(t, k) {
        if (k in t) return t[k];
        if (/^create/.test(k)) return () => ({ addColorStop(_, c) { assert.doesNotMatch(c, /NaN|undefined/); } });
        return (...a) => {
          if (k === 'clearRect') count.clears++;
          for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} got ${v}`);
        };
      },
    });
    return { width: 1, height: 1, style: {}, getContext: () => ctx };
  };
  Object.assign(globalThis, {
    window: { devicePixelRatio: 1 },
    matchMedia: () => ({ matches: calm }),
    performance: { now: () => now },
    requestAnimationFrame: (f) => asked.push(f),
    cancelAnimationFrame: () => (asked = []),
    OffscreenCanvas: class { constructor() { Object.assign(this, canvas()); } },
    Path2D: class { moveTo() {} lineTo() {} },
  });
  const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  globalThis.setTimeout = (f, ms) => timers.push({ f, at: now + ms });
  globalThis.clearTimeout = () => (timers = []);
  const run = (seconds) => {
    const before = count.frames;
    for (const end = now + seconds * 1000; now < end;) {
      now += 1000 / 60;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.f());
      const list = asked;
      asked = [];
      list.forEach((f) => { count.frames++; f(now); });
    }
    return count.frames - before;
  };
  return { canvas, run, count, done: () => Object.assign(globalThis, real) };
}

const bob = async (s, options) => {
  const { Bob } = await load('bob.js');
  return new Bob(s.canvas(), options);
};

test('asleep, Bob asks for no picture at all', async (t) => {
  const s = stage();
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  b.setState('off');
  s.run(3);
  assert.strictEqual(s.run(60), 0);
  b.lookAt(0.9, 0.9); // nor when the mouse moves
  assert.strictEqual(s.run(10), 0);
});

test('awake with nothing to do he blinks and looks round now and then, and rests in between', async (t) => {
  const s = stage();
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  b.setState('ready');
  s.run(3);
  const frames = s.run(60);
  assert.ok(frames > 20, `he is alive: ${frames}`);
  assert.ok(frames < 60 * 60 * 0.2, `and idle most of the time: ${frames} of 3600`);
});

test('every mood can be drawn in every colour, at any loudness, and melts into any other', async (t) => {
  const s = stage();
  t.after(s.done);
  const { THEMES } = await load('themes.js');
  const b = await bob(s, { size: 84 });
  const moods = ['off', 'ready', 'muted', 'hearing', 'thinking', 'acting', 'drawing', 'yielding', 'watching', 'asking', 'error', 'done', 'wave'];
  for (const [i, from] of moods.entries()) {
    b.accent = THEMES[i % THEMES.length].a;
    for (const to of moods) {
      b.setState(from);
      s.run(0.05);
      b.setState(to);
      b.level = Math.random();
      s.run(0.1);
    }
    b.level = 0;
  }
  b.setState('ready');
  s.run(4);
  assert.ok(Object.entries(b.vel).every(([, v]) => Math.abs(v) < 0.01), 'and he comes to rest');
});

test('with reduced motion he changes his face at once and then holds still', async (t) => {
  const s = stage({ calm: true });
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  b.setState('thinking');
  s.run(1.5);
  assert.strictEqual(s.run(20), 0);
  assert.strictEqual(b.sparks.length, 0);
  b.setState('done');
  assert.strictEqual(b.sparks.length, 0);
});

test('the thread lies still until there is something to show', async (t) => {
  const s = stage();
  t.after(s.done);
  const { Thread } = await load('thread.js');
  const th = new Thread(s.canvas());
  th.set('ready', { width: 200 });
  s.run(2);
  assert.strictEqual(s.run(30), 0);
  for (const mode of ['hearing', 'thinking', 'acting', 'drawing', 'asking']) {
    th.set(mode, { width: 260 });
    assert.ok(s.run(1) > 50, `${mode} moves`);
  }
  th.set('acting', { width: 260, plan: { steps: ['a', 'b', 'c'], at: 2 } });
  s.run(2);
  assert.ok(Math.abs(th.fill - 1.5) < 0.01, 'one step done and half way in the second');
  th.set('none', { width: 76 });
  s.run(2);
  assert.strictEqual(s.run(30), 0);
});

test('the edges of the bar land on whole pixels at every scale, and it always fits', async () => {
  const { snapWidth } = await load('bar.js');
  for (const room of [620, 512, 480]) {
    for (let want = 76; want < 800; want += 7) {
      const w = snapWidth(want, room);
      assert.ok(w <= room - 8 && w >= 76, `${want} in ${room} gave ${w}`);
      for (const scale of [1, 1.25, 1.5, 1.75, 2]) assert.strictEqual((((room - w) / 2) * scale) % 1, 0, `${w} of ${room} at ${scale}`);
    }
  }
});

test('the cost is said quietly, and what was saved only if somebody counted it', async () => {
  const { costLine } = await load('bar.js');
  assert.deepStrictEqual(costLine(0, null), { cost: '', saved: '' });
  assert.deepStrictEqual(costLine(0.0312, null), { cost: '3¢ this session', saved: '' });
  assert.deepStrictEqual(costLine(0.004, null), { cost: 'Under 1¢ this session', saved: '' });
  assert.deepStrictEqual(costLine(1.5, { saved: 0.21 }), { cost: '$1.50 this session', saved: 'saved 21¢' });
  assert.strictEqual(costLine(0.03, { turns: 2, usd: 0.02, saved: { pictures: 3, parts: 1 } }).saved, '', 'a count of pictures is not money');
});

test('suggestions match what is typed so far, your own words first', async () => {
  const { suggest } = await load('bar.js');
  const ideas = ['What’s the weather?', 'Open YouTube', 'Draw me a cat'];
  assert.deepStrictEqual(suggest('', { recent: ['open my mail'], fitting: ['Add a total row'], ideas, max: 2 }), ['Add a total row', 'What’s the weather?']);
  assert.deepStrictEqual(suggest('op', { recent: ['open my mail'], ideas }), ['open my mail', 'Open YouTube']);
  assert.deepStrictEqual(suggest('open youtube', { ideas }), [], 'nothing to add to what is already there');
  assert.deepStrictEqual(suggest('zebra', { ideas }), []);
});

test('jobs that wait are counted, the one he is doing is not; drawing is recognised by its words', async () => {
  const { behind, isDrawing } = await load('bar.js');
  assert.strictEqual(behind([{ state: 'running' }, { state: 'waiting' }, { state: 'background' }, { state: 'done' }, { state: 'failed' }]), 2);
  assert.ok(isDrawing('acting', 'Drawing a cat') && isDrawing('drawing', ''));
  assert.ok(!isDrawing('acting', 'Withdrawing money') && !isDrawing('ready', 'Drawing a cat'));
});

// ------------------------------------------------------------ can it be read? ---
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const contrast = (a, b) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const mix = (a, b, part) => a.map((v, i) => v * part + b[i] * (1 - part));
const token = (css, name) => rgb(new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(css)[1]);

test('words can be read on the glass and on the buttons, in every colour', async () => {
  const { THEMES, light: lightness } = await load('themes.js');
  const theme = read('theme.css'), panel = read('panel.css');
  const glass = rgb(/linear-gradient\(180deg, (#[0-9a-f]{6})/.exec(panel)[1]); // the lightest part of it
  const white = [255, 255, 255];
  for (const { name, a, b } of THEMES) {
    const lit = mix(rgb(b), glass, 0.4); // where Bob throws most light on it
    const near = mix(rgb(b), glass, 0.13);
    assert.ok(contrast(token(theme, 'cream'), lit) >= 4.5, `${name}: words beside Bob`);
    for (const t of ['dust', 'coral', 'mint']) assert.ok(contrast(token(theme, t), near) >= 4.5, `${name}: ${t} ${contrast(token(theme, t), near).toFixed(2)}`);
    assert.ok(contrast(mix(rgb(a), white, 0.72), lit) >= 4.5, `${name}: "Step 2 of 4"`);
    // The button runs from the first colour half way to the second.
    const on = lightness(a) > 0.2 ? rgb('#17090f') : white;
    for (const c of [rgb(a), mix(rgb(a), rgb(b), 0.5)]) assert.ok(contrast(on, c) >= 4.5, `${name}: words on the button, ${contrast(on, c).toFixed(2)}`);
  }
});

test('the yes and the no stand at opposite ends, with words and signs of their own', () => {
  const html = read('island.html'), css = read('island.css');
  const row = /<div class="row">([\s\S]*?)<\/div>/.exec(html)[1];
  assert.match(row, /id="yes"[\s\S]*Yes, do it[\s\S]*class="hint"[\s\S]*id="no"[\s\S]*Don’t/);
  assert.match(css, /\.row \{[^}]*justify-content: space-between/);
  assert.match(html, /id="approval" role="alertdialog" aria-labelledby="question"/);
});

test('every button has a name, and motion can be switched off', () => {
  for (const page of ['island.html', 'settings.html']) {
    for (const [tag, inside] of [...read(page).matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => [m[1], m[2]])) {
      const words = inside.replace(/<[^>]*>/g, '').trim();
      assert.ok(words || /aria-label="[^"]+"/.test(tag) || /id="shortcut"/.test(tag), `${page}: <button${tag}>`);
    }
  }
  assert.match(read('theme.css'), /prefers-reduced-motion: reduce/);
  assert.match(read('theme.css'), /:focus-visible \{ outline: 2px/);
});

test('every setting has its place, a heading above it and something to find it by', () => {
  const html = read('settings.html'), js = read('settings.js');
  for (const id of ['key', 'saveKey', 'getKey', 'accent', 'inkSize', 'inkColour', 'micId', 'voice', 'pace', 'mouse', 'approval', 'budget', 'instructions', 'town', 'units', 'shortcut', 'launchAtLogin', 'version', 'wake']) {
    assert.strictEqual(html.split(`id="${id}"`).length, 2, id);
  }
  // Everything the script reaches for is there.
  for (const [, id] of js.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `settings.js wants #${id}`);
  for (const section of html.split('<section').slice(1)) assert.match(section, /<h2>[^<]+<\/h2>/);
  const island = read('island.html');
  for (const [, id] of read('island.js').matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(island.includes(`id="${id}"`), `island.js wants #${id}`);
});

test('the light round the screen stands still once it is there', () => {
  const css = read('overlay.html').split('#marks')[0];
  assert.doesNotMatch(css, /infinite/, 'a moving light has the whole screen put together again for every frame');
});
