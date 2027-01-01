// The helpers of motion.js on a real page: that things travel, open gaps and leave without a jump, also when they are
// interrupted, scrolled, removed or written in meanwhile; that nothing waits for them; and that less motion means less.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { launch } = require('./ui-browser'), { filmed } = require('./motion-film'), { easeOf } = require('../src/main/ease');

const at = (f) => path.join(__dirname, '../src/renderer', f), read = (f) => fs.readFileSync(at(f), 'utf8');
let browser = null, why = '';
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

/** An empty page in Bob's colours with a list of five rows in a card, and m = motion.js. */
async function page(t, { motion = 'auto' } = {}) {
  if (!browser) return t.skip(why);
  const p = await filmed(browser, t, 'island', 600, 500, (ease) => { window.bobApi = { ease, on() {}, send: () => (window.ready = true) }; }, easeOf({ motion }));
  await p.evaluate(async () => {
    window.m = await import('/motion.js');
    for (let i = 0; i < 1e4; i++) clearTimeout(i), cancelAnimationFrame(i); // the bar itself is out of it from here on
    document.body.innerHTML = '<div id="box" class="ground" style="position:absolute;left:40px;top:40px;width:300px;border-radius:16px"><div id="scroll" style="max-height:400px;overflow-y:auto"><ul id="list" style="margin:0;padding:0;list-style:none"></ul></div><p id="after" style="margin:0;height:30px">After</p></div>';
    window.row = (n, h = 40) => Object.assign(document.createElement('li'), { id: `r${n}`, innerHTML: `<button>Row ${n}</button>`, style: `height:${h}px;background:#456` });
    window.$ = (id) => document.getElementById(id);
    $('list').append(...[1, 2, 3, 4, 5].map((n) => row(n)));
    window.y = (id) => Math.round($(id).getBoundingClientRect().top * 10) / 10;
    /** So many pictures further, with what `see` finds in each. */
    window.go = async (n, see) => { const all = []; for (let i = 0; i < n; i++) { await film.step(); all.push(see?.()); } return all; };
    await new Promise((r) => setTimeout(r, 50));
    film.freeze();
  });
  return p;
}
const steady = (ys, most) => { for (let i = 1; i < ys.length; i++) assert.ok(Math.abs(ys[i] - ys[i - 1]) <= most, `${ys[i - 1]} to ${ys[i]} in ${ys}`); };

test('the springs of motion.js are the ones of theme.css, quick and without a jump at the start', async () => {
  const { MOVE, SCENE, POP, TIME, CURVE } = await import(pathToFileURL(at('motion.js')).href), css = read('theme.css'), token = (n) => new RegExp(`--${n}: ([^;]+);`).exec(css)[1];
  for (const [n, v] of [['d-press', TIME.press], ['d-quick', TIME.quick], ['d-move', TIME.move], ['d-scene', TIME.scene]]) assert.equal(token(n), `${v}ms`);
  assert.deepEqual([token('glide'), token('spring'), token('in')], [CURVE.out, CURVE.spring, CURVE.in]);
  for (const s of [MOVE, SCENE]) assert.ok(s.at(1000 / 60) < 0.08 && s.at(200) > 0.9 && s.at(s.time) === 1 && Math.max(...Array.from({ length: 420 }, (_, i) => s.at(i))) < 1.004);
  assert.ok(Math.max(...Array.from({ length: 420 }, (_, i) => POP.at(i))) > 1.04, 'only a tick goes past a little');
});

test('a new row opens a gap, one that goes fades where it stood, and what is below goes along', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const before = [y('r3'), y('after')];
    m.flow($('list'), () => ($('list').insertBefore(row(9), $('r2')), $('r4').remove(), $('r5').remove()));
    const start = { y3: y('r3'), after: y('after'), nine: getComputedStyle($('r9')).opacity, copies: document.querySelectorAll('.parting li').length, inert: document.querySelector('.parting').inert, still: $('list').children.length };
    const film = await go(24, () => [y('r3'), y('after')]);
    return { before, start, film, left: document.querySelectorAll('.parting').length, end: [y('r3'), y('after'), getComputedStyle($('r9')).opacity] };
  });
  assert.deepEqual([r.start.y3, r.start.after], r.before, 'they set off from where they stood');
  assert.deepEqual([r.start.nine, r.start.copies, r.start.inert, r.start.still], ['0', 2, true, 4]);
  steady([r.before[0], ...r.film.map((f) => f[0])], 40 * 0.16);
  assert.deepEqual([r.left, r.end], [0, [160, 200, '1']]);
});

test('a movement that is interrupted goes on from its place and with its speed', async (t) => {
  const p = await page(t);
  if (!p) return;
  const ys = await p.evaluate(async () => {
    const all = [y('r5')], see = () => y('r5');
    m.flow($('list'), () => $('list').prepend(row(6, 120)));
    all.push(...await go(6, see));
    m.flow($('list'), () => $('r6').remove());
    all.push(...await go(4, see));
    m.flow($('list'), () => $('list').prepend(row(7, 80)));
    all.push(...await go(26, see));
    return all;
  });
  steady(ys, 120 * 0.17);
  const v = ys.slice(1).map((n, i) => n - ys[i]);
  assert.ok(v[6] > 0, `it slows down before it turns round: ${v.slice(4, 10)}`);
  for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i] - v[i - 1]) < 12, `no kick: ${v}`);
  assert.equal(ys.at(-1), 280);
});

test('rows that vanish on their way, or for good, leave nothing behind and nobody waiting', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const said = [];
    m.leave($('r2'), () => said.push('gone')).then((x) => said.push(x));
    m.flow($('list'), () => $('r1').remove());
    await go(2);
    $('box').remove(); // the whole page is closed
    m.flow($('box') || document.createElement('div'), () => said.push('done all the same'));
    m.shared(null, document.createElement('p')); m.swapText(document.createElement('p'), 'x'); m.morph(document.createElement('p'), () => {}); m.pop(document.createElement('p')); m.arrive(document.createElement('p'));
    await go(40);
    return { said, layers: document.querySelectorAll('.parting').length, body: document.body.children.length };
  });
  assert.deepEqual([r.said.includes('gone'), r.said.includes(true), r.said.includes('done all the same'), r.layers, r.body], [true, true, true, 0, 0]);
  assert.deepEqual(p.errors, []);
});

test('when Windows is told to show less motion, or more again, the page hears of it although something asks with every picture', async (t) => {
  if (!browser) return t.skip(why);
  const p = await filmed(browser, t, 'overlay', 600, 500, (ease) => { window.bobApi = { ease, on() {}, send: () => (window.ready = true) }; }, easeOf({})), cdp = p.context().newCDPSession();
  await p.evaluate(async () => { const { calm } = await import('/ease.js'); (function ask() { window.asked = calm(); requestAnimationFrame(ask); })(); });
  for (const [value, mark] of [['reduce', 'less'], ['no-preference', ''], ['reduce', 'less']]) {
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
    await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual(await p.evaluate(() => [window.asked, document.documentElement.dataset.motion || '']), [!!mark, mark], value);
  }
  assert.deepEqual(p.errors, []);
});

test('what is called back on its way out comes back from where it is, and is not taken away', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    let gone = 0;
    m.leave($('r2'), () => gone++);
    const out = await go(4, () => +getComputedStyle($('r2')).opacity);
    m.recall($('r2'));
    m.arrive($('r2'));
    const back = +getComputedStyle($('r2')).opacity, end = await go(20, () => +getComputedStyle($('r2')).opacity);
    return { gone, out: out.at(-1), back, end: end.at(-1), there: !!$('r2') };
  });
  assert.ok(Math.abs(r.out - r.back) < 0.05 && r.back < 0.8, `${r.out} to ${r.back}`);
  assert.deepEqual([r.gone, r.end, r.there], [0, 1, true]);
});

test('scrolling: nothing that was out of sight comes up, and a list scrolled by hand does not slide back', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    $('scroll').style.maxHeight = '120px';
    $('scroll').scrollTop = 60;
    const f = m.flows($('scroll'), { rows: () => [...$('list').children] });
    f.go({ still: true });
    m.flow($('list'), () => $('r1').remove()); // above the edge
    const copies = document.querySelectorAll('.parting li').length;
    await go(24);
    f.go({ still: true });
    $('scroll').scrollTop = 10;
    await go(2);
    f.go();
    return { copies, moving: $('list').getAnimations({ subtree: true }).length, cut: (() => { m.flow($('list'), () => $('r2').remove()); return getComputedStyle(document.querySelector('.parting li')).clipPath; })() };
  });
  assert.deepEqual([r.copies, r.moving], [0, 0]);
  assert.match(r.cut, /^inset\(10px 0px 0px\)$/, 'of one that is half out of sight only the half leaves that was seen');
});

test('the keyboard stays where it is, and a click counts from the first picture on', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const b = $('r3').firstChild;
    let clicks = 0;
    b.onclick = () => clicks++;
    b.focus();
    m.flow($('list'), () => m.place($('list'), [$('r1'), row(8), $('r2'), $('r3'), $('r5')]));
    const q = b.getBoundingClientRect();
    document.elementFromPoint(q.x + 5, q.y + 5).click(); // where it is seen
    const old = document.querySelector('.parting li').getBoundingClientRect();
    return { focus: document.activeElement === b, clicks, under: !!document.elementFromPoint(old.x + 5, old.y + 5)?.closest('.parting') };
  });
  assert.deepEqual(r, { focus: true, clicks: 1, under: false });
});

test('while somebody types, and with very many rows, nothing travels: it cross-fades in place', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    m.flow($('list'), () => $('list').append(...Array.from({ length: 20 }, (_, i) => row(20 + i, 8))));
    const many = [...$('list').children].filter((li) => getComputedStyle(li).transform !== 'none').length, fades = [...$('list').children].filter((li) => getComputedStyle(li).opacity < 1).length;
    await go(30);
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    return { many, fades };
  });
  assert.deepEqual([r.many, r.fades], [0, 20]);
  await p.type('a');
  const moves = await p.evaluate(() => (m.flow($('list'), () => $('list').prepend(row(99))), [...$('list').children].filter((li) => getComputedStyle(li).transform !== 'none').length));
  assert.equal(moves, 0);
});

test('a box takes another size: its ground is stretched with true corners, its words never are', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    m.morph($('box'), () => { $('box').style.width = '460px'; $('after').textContent = 'Something else'; $('after').style.height = '130px'; });
    const see = () => { const g = getComputedStyle($('box'), '::before'), s = new DOMMatrix(g.transform), [rx, ry] = g.borderTopLeftRadius.split(' ').map(parseFloat); return { w: 460 * s.a, h: 330 * s.d, rx: rx * s.a, ry: (ry ?? rx) * s.d, words: getComputedStyle($('after')).transform + getComputedStyle($('box')).transform, o: +getComputedStyle($('after')).opacity }; };
    return [see(), ...await go(24, see)];
  });
  assert.ok(Math.abs(r[0].w - 300) < 1 && Math.abs(r[0].h - 230) < 1 && r[0].o < 0.05, JSON.stringify(r[0]));
  steady(r.map((f) => f.w), 160 * 0.16);
  for (const f of r) assert.ok(Math.abs(f.rx - 16) < 0.6 && Math.abs(f.ry - 16) < 0.6 && f.words === 'nonenone', JSON.stringify(f));
  assert.ok(r.at(-1).w === 460 && r.at(-1).o === 1);
});

test('words change softly, only figures that differ roll, and many changes in a row never lie over one another', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const el = $('after'), old = () => document.querySelectorAll('.parting p').length, out = {};
    out.same = m.swapText(el, 'After');
    m.swapText(el, 'Before');
    out.first = [el.textContent, +getComputedStyle(el).opacity, old()];
    for (const words of ['One', 'Two', 'Three']) await go(3), m.swapText(el, words), out.most = Math.max(out.most || 0, old());
    await go(20);
    out.end = [el.textContent, getComputedStyle(el).opacity, document.querySelectorAll('.parting').length];
    m.swapText(el, '3 of 12');
    await go(20);
    m.swapText(el, '4 of 12');
    out.roll = [el.textContent, getComputedStyle(el).opacity, [...document.querySelectorAll('.parting span span')].map((s) => s.textContent).join('')];
    await go(24);
    out.after = document.querySelectorAll('.parting').length;
    return out;
  });
  assert.deepEqual(r.first, ['Before', 0, 1]);
  assert.deepEqual([r.same, r.most, r.end, r.roll, r.after], [false, 1, ['Three', '1', 0], ['4 of 12', '1', '34'], 0]);
});

test('one thing goes from one place to another, and a scene has begun with all of it within 160 ms', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const card = Object.assign(document.createElement('div'), { id: 'card', textContent: 'Row 1', style: 'position:absolute;left:400px;top:300px;width:120px;height:30px' }), from = m.held($('r1'));
    $('r1').remove();
    document.body.append(card);
    m.shared(from, card);
    const see = () => card.getBoundingClientRect().x, xs = [see(), ...await go(28, see)];
    m.scene($('box'), [$('r2'), $('r3'), null, $('r4'), $('r5'), $('after'), card, $('list')]);
    const late = Math.max(...document.getAnimations().map((a) => a.effect.getTiming().delay));
    return { xs, late };
  });
  assert.equal(r.xs[0], 40);
  assert.equal(r.xs.at(-1), 400);
  steady(r.xs, 360 * 0.13);
  assert.ok(r.late <= 160);
});

test('less motion: nothing travels, everything has faded over within a tenth of a second', async (t) => {
  const p = await page(t, { motion: 'less' });
  if (!p) return;
  const r = await p.evaluate(async () => {
    m.flow($('list'), () => ($('list').prepend(row(9)), $('r4').remove()));
    m.morph($('box'), () => ($('box').style.width = '400px'));
    m.swapText($('after'), 'Other');
    m.arrive($('r2')); m.pop($('r3')); m.scene(null, [$('r5')]);
    m.play($('r1'), [{ transform: 'translateX(40px)' }, { transform: 'none' }]);
    m.shared($('r1'), $('after'));
    const all = document.getAnimations().map((a) => ({ props: Object.keys(a.effect.getKeyframes()[0]).filter((k) => !/ffset|easing|composite/.test(k)), end: a.effect.getComputedTiming().endTime }));
    await go(9);
    return { all: all.filter((a) => a.props.join() !== 'opacity' && a.props.join() !== 'overflow' && a.end > 1), late: Math.max(...all.filter((a) => a.props.join() === 'opacity').map((a) => a.end)), left: document.querySelectorAll('.parting').length };
  });
  assert.deepEqual([r.all, r.late <= 100, r.left], [[], true, 0]);
});

test('one mark glides from what was chosen to what is, and starts from where it is', async (t) => {
  const p = await page(t);
  if (!p) return;
  const xs = await p.evaluate(async () => {
    $('list').style.position = 'relative';
    let on = 'r1';
    const move = m.marker($('list'), () => $(on)), see = () => $('list').querySelector('.marker').getBoundingClientRect().top;
    move();
    const all = [see()];
    on = 'r5'; move();
    all.push(...await go(5, see));
    on = 'r2'; move();
    all.push(...await go(24, see));
    return all;
  });
  assert.deepEqual([xs[0], xs.at(-1)], [40, 80]);
  steady(xs, 160 * 0.16);
});

test('a place that closes with other things in it is seen as it was, until it is opened again', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const f = m.flows($('list'), { rows: () => [...$('list').children] });
    f.go({ still: true });
    const stood = y('r4');
    f.hold(); $('r1').remove(); f.close();
    const shut = [y('r4'), ...await go(5, () => y('r4'))];
    f.hold(); f.go();
    return { stood, shut, back: [y('r4'), ...await go(26, () => y('r4'))] };
  });
  assert.deepEqual([...new Set(r.shut)], [r.stood]);
  steady([r.stood, ...r.back], 40 * 0.17);
  assert.equal(r.back.at(-1), r.stood - 40);
});

test('what leaves while something in it moves, leaves as it looks just then', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    m.flow($('list'), () => $('list').prepend(row(8, 90)));
    await go(5);
    const before = y('r2'), from = m.held($('box'));
    $('box').remove();
    m.shared(from, document.body.appendChild(Object.assign(document.createElement('div'), { textContent: 'New', style: 'position:absolute;left:40px;top:40px;width:300px;height:300px' })));
    return { before, copy: Math.round(document.querySelector('.parting #r2').getBoundingClientRect().top * 10) / 10 };
  });
  assert.ok(Math.abs(r.before - r.copy) < 1, JSON.stringify(r));
});

test('a box that has other corners than before gets them on the way, and they are round in every picture', async (t) => {
  const p = await page(t);
  if (!p) return;
  const all = await p.evaluate(async () => {
    const b = Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:absolute;left:0;top:0;width:80px;height:20px;border-radius:0 0 14px 14px;transform-origin:0 0' });
    m.stretch(b, { w: 80, h: 20 }, { x: 0, y: 0, w: 320, h: 100 }, null, { corners: [24, 24, 24, 24] });
    const see = () => { const g = getComputedStyle(b), s = new DOMMatrix(g.transform), [x, y] = g.borderBottomRightRadius.split(' ').map(parseFloat); return [x * s.a, (y ?? x) * s.d, parseFloat(g.borderTopLeftRadius) * s.a]; };
    return [see(), ...await go(22, see)];
  });
  for (const [x, y] of all) assert.ok(Math.abs(x - y) < 1 && x > 13 && x < 25, JSON.stringify(all));
  assert.ok(Math.abs(all[0][2] - 24) < 1 && all.at(-1)[2] === 0);
  steady(all.map((c) => c[2]), 24 * 0.17);
});

test('a row that is only drawn again stays where it is: by its key, or by saying which one it stands for', async (t) => {
  const p = await page(t);
  if (!p) return;
  const r = await p.evaluate(async () => {
    const busy = () => [...$('list').children].filter((li) => li.getAnimations().length).map((li) => li.id);
    m.flow($('list'), () => $('list').replaceChildren(...[1, 2, 3, 4, 5].map((n) => row(n))), { key: (li) => li.id });
    const byKey = busy(), old = $('r3'), next = row(3);
    m.glide($('list'), () => old.replaceWith(next), new Map([[next, old]]));
    const said = busy();
    m.glide($('list'), () => $('list').prepend(row(0)));
    return { byKey, said, all: busy(), copies: document.querySelectorAll('.parting li').length };
  });
  assert.deepEqual(r, { byKey: [], said: [], all: ['r0', 'r1', 'r2', 'r3', 'r4', 'r5'], copies: 0 });
});
