// The bar in motion, filmed at sixty pictures a second: nothing pops up, vanishes, jumps or is other words from one picture
// to the next, and no word ever stands outside of the glass. To see the pictures: node test/motion-film.js <folder> [which]
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { launch } = require('./ui-browser'), { CASES, film, bar, wait, says } = require('./motion-film-bar');

let browser = null, why = '';
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

/** @param most how much of its way anything may go in one picture. 1 would be a jump; the springs make 0.15 of it. */
async function calm(t, what, { most = 0.5, ms = 440 } = {}) {
  if (!browser) return t.skip(why);
  const r = await film(browser, t, what, { frames: ms / 16.7 + 8 }), told = (l) => l.slice(0, 4).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`);
  assert.deepEqual(r.errors, []);
  for (const k of ['popIn', 'popOut', 'jumps', 'cuts', 'spill']) assert.deepEqual(told(r[k]), [], `${what} ${k}`);
  assert.ok(r.kick <= 0.23 && r.most <= most, `${what}: the quickest picture has ${r.most} of the way (${r.quickest}), in the middle ${r.kick}`);
  assert.ok(r.ms <= ms, `${what}: ${r.ms} ms`);
}
const more = (name) => !!CASES[name][2]; // something else happens on the way
for (const name of Object.keys(CASES)) test(`the bar is calm: ${name}`, (t) => calm(t, name, more(name) ? { ms: Math.max(540, 440 + (CASES[name][2].again[0] * 1000) / 60) } : {})); // it is still within 440 ms of the last change

test('less motion: the bar has its size at once, and only fades', async (t) => {
  if (!browser) return t.skip(why);
  const p = await bar(browser, t, { motion: 'less' });
  const seen = await p.evaluate(async (say) => {
    window.film.freeze();
    window.tell('caption', { kind: 'say', text: say });
    const all = document.getAnimations().map((a) => ({ what: a.transitionProperty || a.animationName || a.effect.target.id, on: a.effect.target.outerHTML.slice(0, 60), ends: a.effect.getComputedTiming().endTime, moves: Object.keys(a.effect.getKeyframes()[0]).filter((k) => /transform|clip|scale|translate/i.test(k)) }));
    return all.filter((a) => a.ends > 1 && a.ends < 1e6 && (a.moves.length || a.ends > 160));
  }, 'It opens at nine.');
  assert.deepEqual(seen, []);
});

test('the keys and the glass they lie on set off in the same picture, also when the one was on its way already', async (t) => {
  if (!browser) return t.skip(why);
  const p = await bar(browser, t);
  await p.evaluate(`() => { ${says.WORK('Send the minutes', 'Writing')} }`);
  await wait(900);
  // He asks: the first of the two moves the words and the keys a little, the second opens the glass.
  const seen = await p.evaluate(async () => {
    window.tell('state', { state: 'asking' });
    window.tell('approval', { id: 1, question: 'Send “Minutes of Monday” to Dana and Lee?', risk: 'out' });
    const at = (id) => document.getAnimations().filter((a) => a.effect.target.id === id && !a.effect.pseudoElement && a.effect.getKeyframes().some((f) => f.transform)).at(-1), set = (a) => !!a && a.startTime !== null;
    return { glass: !!at('glass'), controls: !!at('controls'), together: set(at('glass')) === set(at('controls')) };
  });
  assert.deepEqual(seen, { glass: true, controls: true, together: true });
});

test('the bar at rest draws nothing over and over, not even while he works', async (t) => {
  if (!browser) return t.skip(why);
  const p = await bar(browser, t);
  await p.evaluate(`() => { ${says.NEAR} ${says.WORK('Book the hall', 'Looking')} ${says.steps(says.HALL, 2)} }`);
  await wait(900);
  const forever = await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime === Infinity).flatMap((a) => a.effect.getKeyframes().flatMap((f) => Object.keys(f))).filter((k) => !/^(?:computedOffset|offset|easing|composite|opacity|transform|translate|scale|rotate)$/.test(k)));
  assert.deepEqual(forever, [], 'what goes on without an end is only moved or faded, and never painted again');
});

// --- one place for all times and curves ---
const root = path.join(__dirname, '../src/renderer');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(?:js|css|html)$/.test(e.name) ? [path.join(dir, e.name)] : []));
// These have curves of their own from before. The number may only go down; at 0 the line goes too.
const OWN = { 'canvas-camera.js': 1, 'canvas-lift.css': 1, 'canvas-lift.js': 1, 'canvas-motion.js': 1, 'canvas-page.css': 2, 'canvas-scene.js': 4, 'canvas-studio.css': 2, 'canvas-studio.js': 1, 'deck-river.js': 1, 'here.js': 1, 'home/movies.css': 3, 'overlay.html': 1, 'overlay.js': 1, 'play.js': 2, 'refs.js': 1, 'work-frame.js': 1 };
test('times and curves come from motion.js and theme.css', () => {
  const found = {};
  for (const f of files(root)) {
    const n = (fs.readFileSync(f, 'utf8').match(/cubic-bezier\(/g) || []).length, name = path.relative(root, f).replaceAll('\\', '/');
    if (n && !['motion.js', 'theme.css'].includes(name)) found[name] = n;
  }
  for (const [f, n] of Object.entries(found)) assert.ok(n <= (OWN[f] || 0), `${f} has ${n} curves of its own; take --glide, --spring or motion.js`);
});

test('the clock of a step fades in after its first second, and then counts on without moving', async (t) => {
  if (!browser) return t.skip(why);
  const r = await film(browser, t, 'plan-step', { frames: 150 }); // two and a half seconds
  assert.deepEqual([r.popIn, r.popOut, r.jumps].map((l) => l.map((x) => `${x.at} ms ${x.name}`)), [[], [], []]);
});
