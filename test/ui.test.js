'use strict';
// What the bar, Bob and the settings promise, checked without opening a window.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const at = (f) => path.join(__dirname, '../src/renderer', f);
const read = (f) => fs.readFileSync(at(f), 'utf8');
const load = (f) => import(pathToFileURL(at(f)).href);

/** A canvas that only counts how often it is painted on, and a clock that moves when the test says so. */
function stage({ calm = false } = {}) {
  let now = 0, asked = [], timers = [], ids = 0;
  const count = { frames: 0, clears: 0 };
  const view = { devicePixelRatio: 1 };
  const canvas = (seen = true) => {
    const ctx = new Proxy({}, {
      get(t, k) {
        if (k in t) return t[k];
        if (/^create/.test(k)) return () => ({ addColorStop(_, c) { assert.doesNotMatch(c, /NaN|undefined/); } });
        return (...a) => {
          if (k === 'clearRect' && seen) count.clears++;
          for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} got ${v}`);
        };
      },
    });
    return { width: 1, height: 1, style: {}, getContext: () => ctx };
  };
  Object.assign(globalThis, {
    window: view,
    matchMedia: () => ({ matches: calm }),
    performance: { now: () => now },
    requestAnimationFrame: (f) => (asked.push({ f, id: ++ids }), ids),
    cancelAnimationFrame: (id) => (asked = asked.filter((a) => a.id !== id)),
    OffscreenCanvas: class { constructor() { Object.assign(this, canvas(false)); } },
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
      list.forEach(({ f }) => { count.frames++; f(now); });
    }
    return count.frames - before;
  };
  return { canvas, run, count, view, done: () => Object.assign(globalThis, real) };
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

test('while he only waits for you he hardly draws: watching you do it, or a question left open', async (t) => {
  const s = stage();
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  const { Thread } = await load('thread.js');
  const th = new Thread(s.canvas());
  for (const mode of ['watching', 'asking', 'yielding']) {
    b.setState(mode);
    th.set(mode, { width: 300 });
    s.count.clears = 0;
    s.run(2);
    assert.ok(s.count.clears > 20, `${mode} is seen to begin`);
    s.run(6);
    s.count.clears = 0;
    s.run(60);
    assert.ok(s.count.clears < 60 * 12, `${mode}: ${s.count.clears} pictures in a minute, only his blinks`);
  }
});

test('the bright light of a question stays on when it stops pulsing', async (t) => {
  const s = stage();
  t.after(s.done);
  const { pulse } = await load('bob.js');
  assert.ok(Math.max(...[0.3, 0.6, 1, 2, 3].map((x) => Math.abs(pulse(x)))) > 0.5, 'it pulses at first');
  for (const later of [5, 9, 600]) assert.strictEqual(pulse(later), 0);
  for (let x = 0; x < 6; x += 1 / 60) assert.ok(Math.abs(pulse(x + 1 / 60) - pulse(x)) < 0.1, 'and it never jumps');
});

test('voices are drawn at the pace they are heard: thirty times a second for Bob, sixty for your waves', async (t) => {
  const s = stage();
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  b.setState('hearing');
  b.level = 0.5;
  s.run(2);
  s.count.clears = 0;
  s.run(2);
  assert.ok(s.count.clears > 50 && s.count.clears < 80, `Bob: ${s.count.clears / 2} a second`);
  b.stop();
  const { Thread } = await load('thread.js');
  const th = new Thread(s.canvas());
  th.set('hearing', { width: 300 });
  const rate = () => {
    s.count.clears = 0;
    for (let i = 0; i < 60; i++) {
      th.hear(0.3 + 0.2 * Math.sin(i));
      s.run(0.03); // two pictures
    }
    return s.count.clears / 2;
  };
  rate();
  assert.ok(rate() > 55, 'your voice');
  th.set('ready', { width: 300 });
  rate();
  const his = rate();
  assert.ok(his > 25 && his < 40, `his own voice: ${his}`);
});

test('moving to a screen of another scale does not set him running twice', async (t) => {
  const s = stage();
  t.after(s.done);
  const b = await bob(s, { size: 84 });
  b.setState('thinking');
  s.run(1);
  s.view.devicePixelRatio = 1.5;
  s.run(1);
  const frames = s.run(2);
  assert.ok(frames <= 122, `${frames / 2} frames a second`);
  assert.strictEqual(b.canvas.width, 126, 'and he is sharp there');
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

test('the part of the window that takes the mouse never lets go of a pointer that stays where it is', async () => {
  const { barRect, snapWidth } = await load('bar.js');
  const inside = (r, x, y) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  const room = 620;
  for (const state of ['off', 'ready', 'acting', 'asking']) {
    const small = { w: state === 'off' ? 76 : 172, h: 0 }, large = { w: snapWidth(state === 'off' ? 288 : 476, room), h: state === 'off' ? 0 : 180 };
    const away = barRect({ state, hovering: false, room, ...small }), near = barRect({ state, hovering: true, room, ...large });
    for (let x = 0; x <= room; x += 4) for (let y = 0; y < 90; y++) {
      if (inside(away, x, y)) assert.ok(inside(near, x, y), `${state}: coming near at ${x},${y} must not push the pointer off again`);
    }
    assert.ok(inside(near, room / 2, 0), `${state}: nor may sliding up to the very edge`);
  }
  const rest = barRect({ state: 'off', hovering: false, w: 76, h: 0, room });
  assert.ok(rest.height <= 24 && rest.width < 100, 'at rest he takes no more than he shows');
  assert.ok(!inside(barRect({ state: 'ready', hovering: false, w: 200, h: 0, room }), 310, 2), 'awake, the tabs above him can still be clicked');
});

test('what was saved is added up over the session, in words that say what it was', async () => {
  const { costLine, addSpent } = await load('bar.js');
  // What the agent reports after each request: steps that needed no new picture, and steps where a part of it did.
  let sum = addSpent(null, { turns: 4, usd: 0.02, saved: { pictures: 3, parts: 1 } });
  sum = addSpent(sum, { turns: 6, usd: 0.03, saved: { pictures: 4, parts: 0 } });
  assert.deepStrictEqual(costLine(0.05, sum), { cost: '5¢ this session', saved: '7 screenshots skipped, 1 trimmed' });
  assert.strictEqual(costLine(0.05, addSpent(null, { turns: 1, usd: 0.01, saved: { pictures: 1, parts: 0 } })).saved, '1 screenshot skipped');
  assert.strictEqual(costLine(0.05, addSpent(null, { turns: 1, usd: 0.01, saved: { pictures: 0, parts: 2 } })).saved, '2 screenshots trimmed');
  assert.strictEqual(costLine(0.05, addSpent(null, { turns: 1, usd: 0.01, saved: { pictures: 0, parts: 0 } })).saved, '');
  for (const odd of [undefined, {}, { saved: null }, { saved: { pictures: 'x', parts: -1 } }]) assert.strictEqual(costLine(0.05, addSpent(null, odd)).saved, '');
  assert.match(fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8'), /agent\.on\('spent', \(\w+\) => send\(island, 'spent'/);
});

test('the cost is said quietly, and never more exactly than anyone needs', async () => {
  const { costLine } = await load('bar.js');
  assert.deepStrictEqual(costLine(0, null), { cost: '', saved: '' });
  assert.deepStrictEqual(costLine(0.0312, null), { cost: '3¢ this session', saved: '' });
  assert.deepStrictEqual(costLine(0.004, null), { cost: 'Under 1¢ this session', saved: '' });
  assert.deepStrictEqual(costLine(1.5, null), { cost: '$1.50 this session', saved: '' });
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
    assert.ok(contrast(mix(rgb(a), white, Number(/--tint: color-mix\(in srgb, var\(--bob\) (\d+)%, white/.exec(theme)[1]) / 100), lit) >= 4.5, `${name}: "2 of 4"`);
    // The button runs from the first colour half way to the second.
    const on = lightness(a) > 0.2 ? rgb('#17090f') : white;
    for (const c of [rgb(a), mix(rgb(a), rgb(b), 0.5)]) assert.ok(contrast(on, c) >= 4.5, `${name}: words on the button, ${contrast(on, c).toFixed(2)}`);
  }
});

test('the weather can be read under every sky', () => {
  const css = read('island.css'), white = [255, 255, 255];
  const skies = [...css.matchAll(/^\.sky(\.?[\w.,\s]*) \{[^}]*?linear-gradient\(120deg, ([^)]*)\)/gm)];
  assert.ok(skies.length >= 6);
  for (const [, name, stops] of skies) for (const [hex] of stops.matchAll(/#[0-9a-f]{6}/g)) {
    assert.ok(contrast(white, rgb(hex)) >= 4.5, `${name || 'clear'}: white on ${hex} is ${contrast(white, rgb(hex)).toFixed(2)}`);
  }
  assert.doesNotMatch(/\.source \{[^}]*\}/.exec(css)[0], /opacity/);
});

test('the bar says what a click on Bob does, and offers the voice only while he can hear', async () => {
  const { faceLabel, canHear } = await load('bar.js');
  assert.strictEqual(faceLabel('off'), 'Wake Bob');
  assert.strictEqual(faceLabel('ready'), 'Bob');
  assert.ok(canHear({ voice: true, muted: false }));
  assert.ok(!canHear({ voice: true, muted: true }) && !canHear({ voice: false, muted: false }));
  const html = read('island.html'), js = read('island.js');
  assert.match(js, /if \(a\) say\(`Is this okay\? [^;]*, true\)/, 'a question is said aloud by a screen reader, though the window never takes the focus');
  assert.doesNotMatch(html, /aria-live|role="(?:status|alert)"/, 'and nothing that changes by itself is read out: only live.js speaks');
  assert.match(js, /\$\('hint'\)\.hidden = !canHear/);
});

test('settings fit a small or strongly enlarged screen', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main/home.js'), 'utf8'), css = read('settings.css');
  const [, w, h] = /minWidth: (\d+), minHeight: (\d+)/.exec(main).map(Number);
  assert.ok(w <= 480 && h <= 400, `${w}x${h}: 800x600 at 150% leaves 533x400`);
  assert.match(css, /@media \(max-width: 760px\)/);
});

test('the no stands before the yes, together at the right, with words and signs of their own', () => {
  const html = read('island.html'), css = read('answers.css');
  const row = /<div class="row">([\s\S]*?)<\/div>/.exec(html)[1];
  assert.match(row, /id="hint"[\s\S]*id="no"[\s\S]*Don’t[\s\S]*id="yes"[\s\S]*Yes, do it/);
  assert.match(css, /\.mid \{ flex: 1/, 'what else one can do stands at the left');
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
  for (const id of ['key', 'saveKey', 'getKey', 'accent', 'inkSize', 'inkColour', 'micId', 'voice', 'pace', 'mouse', 'approval', 'budget', 'instructions', 'town', 'units', 'shortcut', 'launchAtLogin', 'version', 'look']) {
    assert.strictEqual(html.split(`id="${id}"`).length, 2, id);
  }
  // Everything the script reaches for is there.
  const frame = read('home.html'); // the settings are a page of Bob's window
  for (const [, id] of js.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`) || frame.includes(`id="${id}"`), `settings.js wants #${id}`);
  for (const [, id] of html.matchAll(/id="([\w-]+)"/g)) assert.ok(!frame.includes(`id="${id}"`), `#${id} is there twice`);
  for (const section of html.split('<section').slice(1)) assert.match(section.includes('settings-easier.js') ? read('settings-easier.js').replace(/h\('h2', \{\}, '(.+?)'\)/, '<h2>$1</h2>') : section, /<h2>[^<]+<\/h2>/); // one is made by a script of its own
  const island = read('island.html');
  for (const [, id] of read('island.js').matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(island.includes(`id="${id}"`), `island.js wants #${id}`);
});

test('the light round the screen stands still once it is there', () => {
  const css = read('overlay.html').split('#marks')[0];
  assert.doesNotMatch(css, /infinite/, 'a moving light has the whole screen put together again for every frame');
});
