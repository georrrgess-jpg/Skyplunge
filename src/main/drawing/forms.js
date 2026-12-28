'use strict';
// Forms of a scene that are made for understanding: who says what to whom, a worked example,
// a common mistake set right, causes with their why, a look inside, and the whole in one
// picture. Each fills the stage. One that can not say all its words says false and leaves
// the scene to a plainer form, so that nothing is ever cut or lies on something else.
const { entries, body, item, pair, list, arrows, keyOf, strip, powers } = require('./parse');
const { read } = require('./formula');
const { drawPic, guessPic, heartOf } = require('./pics');
const { plate, numeral, connector, field, pictureOf } = require('./plates');
const { bend, W, H, TOP, EDGE, LOW } = require('./stage');
const { chain: chained } = require('./chain');
const { FIGURES, figure, nameOf, placeOf } = require('./figures');
const { toneOf } = require('./states');
const { route, sheen, lift, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const L = EDGE, R = W - EDGE, wide = R - L, B = H - LOW + 10, high = B - TOP, n1 = (v) => Number(v.toFixed(1)), white = '#ffffff';
const cut = (...all) => all.some((b) => b && /…$/.test(b.lines.at(-1)));
const block = (s, max, size, set = {}) => wrap(s, { max, size, weight: 560, lines: 4, lead: 1.27, ...set });
const g = (els, x, y, k = 1) => ({ t: 'g', x: n1(x), y: n1(y), k, els });
const count = (scene, i, hue, x, y, k = 0.72) => g(numeral(scene, i, hue), x, y, k);
/** A sign in a disc: right or wrong. */
const mark = (t, good, x, y, r = 15, no = t.bad, yes = t.good) => [circle(x, y, r, { fill: good ? yes : no }), path(good ? `M${n1(x - r * 0.42)} ${n1(y + r * 0.04)}l${n1(r * 0.3)} ${n1(r * 0.32)}l${n1(r * 0.56)} ${n1(-r * 0.66)}` : `M${n1(x - r * 0.33)} ${n1(y - r * 0.33)}l${n1(r * 0.66)} ${n1(r * 0.66)}m0 ${n1(-r * 0.66)}l${n1(-r * 0.66)} ${n1(r * 0.66)}`, { stroke: t.dark ? t.paper : white, sw: r * 0.17 })];
const sheet = (t, w, h, r = 16, hue) => [...lift(t, 0, 0, w, h, r), rect(0, 0, w, h, r, { fill: t.raised, stroke: hue === undefined ? t.line : t.mix(t.line, t.colour(hue), 0.5), sw: 1.4 })];

/** A sum as in a book, or plain words where it is none. @returns { w, h, els(x, y): around the middle line, from x on } */
function sum(scene, s, size, max, ink = scene.theme.ink) {
  const raw = strip(s).replace(/^\$+(?!\d)|\$+$/g, '').replace(/([\d./]+)\s*÷\s*([\d./]+)/g, '($1) / ($2)').replace(/(?<![\w.)\]])(\d+)\/(\d+)(?![\w.(])/g, '($1/$2)');
  if (/[=<>≈≤≥/^*×·√²³]|\d\s*[-+−]\s*\d/.test(raw) && !/\p{L}{3,}\s+\p{L}{3,}\s+\p{L}{2,}/u.test(raw)) {
    try {
      const { setFormula } = require('./closeup'), tree = read(raw.replace(/(?<=\d),(?=\d{3}(?!\d))/g, '').replace(/[$€£]\s?(?=\d)/g, ''), [], { free: true }), els = [];
      const paint = (e) => els.push(e.t === 'text' ? { ...e, fill: ink } : { ...e, stroke: ink }), sign = /[$€£]/.exec(raw)?.[0];
      let b = setFormula(tree, size, (_, made) => made.forEach(paint), paint);
      if (b.w > max) b = setFormula(tree, (size * max) / b.w, (_, made) => made.forEach(paint), paint), (b.small = true);
      if (!sign && (!b.small || (size * max) / b.w > 15)) return { w: b.w, h: b.up + b.down, up: b.up, down: b.down, els: (x, y) => { els.length = 0; b.put(x, y); return els.splice(0); } };
    } catch { /* it is said in words */ }
  }
  const m = wrap(powers(raw), { max, size: Math.min(size, 20), weight: 680, lines: 3, lead: 1.24 });
  return { w: m.w, h: m.h, up: m.h / 2, down: m.h / 2, cut: cut(m), els: (x, y) => words(m, x, y, { a: 'start', fill: ink }) };
}

// ------------------------------------------------------------- who says what to whom ---
/** "A -> B: words", each line one message, in the order they were written. */
function messages(lines) {
  const out = [], names = new Map();
  for (const { text: raw } of body(lines).rows) {
    const { parts, arrows: heads } = arrows(raw);
    if (!heads.length) return null;
    let last = parts.at(-1), said = heads.at(-1).label || '';
    const at = last.indexOf(': ');
    if (!said && at > 0) (said = last.slice(at + 2)), (last = last.slice(0, at));
    const all = [...parts.slice(0, -1), last].map(item);
    if (all.some((p) => !p.label)) return null;
    all.forEach((p) => { const k = keyOf(p.label); names.set(k, { ...p, ...names.get(k), icon: names.get(k)?.icon || p.icon, sub: names.get(k)?.sub || p.sub }); });
    all.slice(1).forEach((p, i) => { const [a, b] = heads[i].reverse ? [p, all[i]] : [all[i], p]; out.push({ a: keyOf(a.label), b: keyOf(b.label), said: strip(i === all.length - 2 ? said : heads[i].label || ''), both: heads[i].both }); });
  }
  return { all: out, names };
}
/** Do these lines tell of messages to and fro, which would lie on top of each other as arrows? */
function talking(lines) {
  const m = messages(lines);
  if (!m || m.names.size > 3 || m.all.length < 3 || m.all.length > 8) return false;
  return new Set(m.all.map((q) => `${q.a}>${q.b}`)).size < m.all.length && m.all.every((q) => q.a !== q.b);
}

function sequence(scene, lines) {
  const m = messages(lines), t = scene.theme;
  if (!m || m.names.size < 2 || m.names.size > 4 || !m.all.length || m.all.length > 9 || m.all.some((q) => q.a === q.b)) return false;
  const who = [...m.names].map(([id, n], i) => ({ ...n, id, hue: n.color ?? i * 2 % 8, pic: pictureOf(n.label, n.icon, t.world) })), two = who.length === 2, rows = m.all.length;
  // Two stand at the sides, as tall as the stage; more stand in a row above, each over its own line.
  const w = two ? 196 : Math.min(210, (wide - 20 * (who.length - 1)) / who.length), top = two ? TOP : TOP + 138, X = who.map((_, i) => (two ? (i ? R - w / 2 : L + w / 2) : L + w / 2 + (i * (wide - w)) / (who.length - 1)));
  const inner = two ? [L + w + 8, R - w - 8] : null, step = Math.min(112, (B - top - (two ? 8 : 14)) / rows), y0 = two ? TOP + (high - step * rows) / 2 : top + 10 + Math.max(0, (B - top - 14 - step * rows) / 2), at = new Map(who.map((p, i) => [p.id, i]));
  const made = m.all.map((q) => {
    const a = at.get(q.a), b = at.get(q.b), s = Math.sign(b - a), x0 = two ? inner[a] : X[a] + s * 9, x1 = two ? inner[b] : X[b] - s * 9, max = Math.abs(x1 - x0) - 60, m2 = /^([^,.;:?!]{2,30})(?:,|:|;| -)\s+(\S.*)$/.exec(q.said), large = step > 78, head = powers(m2 ? m2[1] : q.said), rest = m2 ? powers(m2[2]) : '';
    const big = head ? block(head, max, large ? 21 : 17.5, { weight: 700, lines: rest ? 1 : 2 }) : null, small = rest ? block(rest, max, large ? 17.5 : 16.4, { lines: 2 }) : null;
    return { ...q, x0, x1, s, a, b, big, small, up: (big?.h || 0) + 7, down: (small?.h || 0) + (small ? 6 : 0) };
  });
  if (made.some((q) => cut(q.big, q.small) || q.up + q.down + 12 > step)) return false;
  who.forEach((p, i) => {
    const name = block(p.label, w - 24, 19, { weight: 720, lines: 2, lead: 1.2 }), sub = p.sub ? block(p.sub, w - 24, 16.4, { lines: 2 }) : null;
    if (two) {
      const split = high - name.h - (sub ? sub.h + 4 : 0) - 34;
      scene.item(`s:${p.id}`, { x: X[i] - w / 2, y: TOP, enter: 'pop' }, [...plate(scene, 0, 0, w, high, p.hue, { split }), drawPic(scene, p.pic, w / 2, split / 2, 158, { hue: t.colour(p.hue) }), ...words(name, w / 2, split + 16 + name.h / 2, { fill: t.ink }), ...(sub ? words(sub, w / 2, split + 20 + name.h + sub.h / 2, { fill: t.soft }) : [])]);
    } else {
      scene.item(`axis:${p.id}`, { x: X[i], y: TOP + 128, enter: 'draw' }, [path(`M0 0V${n1(B - TOP - 128)}`, { stroke: t.mix(t.paper, t.colour(p.hue), 0.45), sw: 5 })]);
      scene.item(`s:${p.id}`, { x: X[i] - w / 2, y: TOP, enter: 'pop' }, [...plate(scene, 0, 0, w, 128, p.hue, { split: 128 - name.h - 18 }), drawPic(scene, p.pic, w / 2, (128 - name.h - 18) / 2, Math.min(80, 108 - name.h), { hue: t.colour(p.hue) }), ...words(name, w / 2, 128 - 9 - name.h / 2, { fill: t.ink })]);
    }
  });
  made.forEach((q, i) => {
    const y = y0 + step * i + q.up + (step - q.up - q.down) / 2, hue = toneOf(q.said).hue || who[q.a].hue, mid = (q.x0 + q.x1) / 2;
    scene.item(`e:${i}`, { x: 0, y, enter: 'draw' }, connector(scene, [[q.x0, 0], [q.x1, 0]], hue, { from: q.both }));
    scene.moves(`e:${i}`, `M${n1(q.x0)} 0L${n1(q.x1)} 0`, { from: `s:${q.a === undefined ? '' : who[q.a].id}`, to: `s:${who[q.b].id}`, at: i });
    scene.item(`t:${i}`, { x: mid, y }, [count(scene, i + 1, hue, q.x0 + q.s * 22 - mid, -21, 0.84), ...(q.big ? words(q.big, 0, -8 - q.big.h / 2, { fill: t.word(hue) }) : []), ...(q.small ? words(q.small, 0, 9 + q.small.h / 2, { fill: t.ink }) : [])]);
  });
  scene.pace = made.map((_, i) => [`e:${i}`, `t:${i}`]);
  return true;
}

// ------------------------------------------------------------------ a worked example ---
function worked(scene, lines, { topic = '' } = {}) {
  const t = scene.theme, steps = [];
  let task = '', given = [], answer = '';
  for (const { text: raw } of body(lines).rows) {
    const s = raw.replace(/^(?:\d{1,2}[.)]|step\s+\d+\s*[:.)-])\s*/i, ''), told = /^(task|question|problem|find|given|known|answer|result|solution|so)\s*:\s*(\S.*)$/i.exec(s);
    if (told && /^(?:given|known)$/i.test(told[1])) given.push(...list(told[2]));
    else if (told && /^(?:answer|result|solution|so)$/i.test(told[1])) answer = told[2];
    else if (told && !task) task = told[2];
    else {
      const m = /^(.+?)\s*:\s+(\S.*)$/.exec(s) || /^(.+?=.+?)\s+(?:--|—|–|#|\/\/)\s+(\S.*)$/.exec(s);
      steps.push(m ? { f: m[1], why: powers(strip(m[2])) } : { f: s, why: '' });
    }
  }
  if (!task && steps.length > 2 && !/[=]/.test(steps[0].f) && !steps[0].why) task = steps.shift().f;
  if (!answer && steps.length > 1 && !steps.at(-1).why && steps.at(-1).f.length < 34) answer = steps.pop().f;
  if (!steps.length || steps.length > 6 || given.length > 5) return false;
  const pic = (guessPic(task, t.world) || guessPic(topic, t.world)), art = task && pic ? 92 : 0;
  // A short sum is written large: three lines in small type in the middle of a stage look lost.
  for (const [size, small, k] of [[40, 23, 1.3], [35, 21, 1.24], [31, 19.5, 1.14], [27, 17.5, 1], [24, 17, 1], [21, 16.4, 1], [19, 16.4, 1], [18, 15, 1]]) {
    const chip = 16.4 * k, tall1 = 30 * k, ask = task ? block(powers(strip(task)), wide - art - 50, size > 30 ? 24 : size > 22 ? 21 : 18.5, { weight: 700, lines: 3 }) : null, facts = given.map((s) => { const l = powers(strip(s)); return { l, w: widthOf(l, chip, 640) + 28 * k }; });
    const factRow = facts.reduce((a, q) => a + q.w + 10, 0) > wide - art - 40 ? null : 34;
    if (facts.length && !factRow) { if (k > 1) continue; return false; }
    // What is known lies free on the stage; only a task has a plate of its own.
    const bare = facts.length && !ask, head = bare ? tall1 + 8 : ask || facts.length ? Math.max(art ? 104 : 0, (ask?.h || 0) + (facts.length ? tall1 + 12 : 0) + 28) : 0, foot = answer ? 58 * k : 0;
    const max = steps.some((q) => q.why) ? 430 : wide - 90, X0 = 58 * k, F = steps.map((q) => sum(scene, q.f, size, q.why ? max : wide - 90)), col = Math.min(max, Math.max(170, ...F.filter((_, i) => steps[i].why).map((f) => f.w))), X = X0 + col + 44;
    if (k > 1 && F.some((f) => f.small)) continue;
    const why = steps.map((q) => (q.why ? block(q.why, wide - X - 20, small, { lines: 3 }) : null)), need = F.map((f, i) => Math.max(f.h + 16 * k, (why[i]?.h || 0) + 16 * k, 42 * k)), gap = 8 * k, all = head + foot + need.reduce((a, b) => a + b, 0) + gap * (steps.length + (head ? 1 : 0) + (foot ? 1 : 0) - 1);
    if (all > high || F.some((f) => f.cut) || cut(ask, ...why)) continue;
    const more = Math.min(34, (high - all) / (steps.length + 1)), tall = all + more * steps.length;
    let y = TOP + (high - tall) / 2;
    if (head) {
      const x0 = bare ? 0 : art ? art + 36 : 24, y0 = bare ? 0 : head - tall1 - 14;
      scene.item('s:task', { x: L, y, enter: 'pop' }, [...(bare ? [] : plate(scene, 0, 0, wide, head, 0, { across: art ? art + 16 : 0 })), ...(art ? [drawPic(scene, pic, (art + 16) / 2, head / 2, art * 0.9, { hue: t.colour(0) })] : []),
        ...(ask ? words(ask, (art ? art + 36 : 24), (facts.length ? 16 + ask.h / 2 : head / 2), { a: 'start', fill: t.ink }) : []),
        ...facts.map((q, i) => { const x = x0 + facts.slice(0, i).reduce((a, p) => a + p.w + 10, 0); return [rect(x, y0, q.w, tall1, tall1 / 2, { fill: t.tint(2, 1.3), stroke: t.rim(2), sw: 1.2 }), text(q.l, x + q.w / 2, y0 + tall1 / 2, chip, { b: 640, fill: t.ink })]; }).flat()]);
      y += head + gap;
    }
    scene.item('axis', { x: L + 27 * k, y, enter: 'draw' }, [path(`M0 12V${n1(tall - head - foot - gap * 2 - 14)}`, { stroke: t.mix(t.paper, t.colour(0), 0.4), sw: 3, dash: '1 8' })]);
    scene.pace = [];
    steps.forEach((q, i) => {
      const h = need[i] + more, last = i === steps.length - 1 && !answer, up = h / 2 + (F[i].up - F[i].down) / 2;
      scene.item(`q:${i}`, { x: L, y, enter: 'up' }, [rect(0, 0, wide, h, 14, { fill: last ? t.tint('green', 1.4) : t.raised, stroke: last ? t.rim('green') : t.line, sw: 1.4 }), count(scene, i + 1, i % 8, 28 * k, h / 2, 0.86 * k), ...F[i].els(X0, up), ...(why[i] ? [path(`M${n1(X - 20)} 12V${n1(h - 12)}`, { stroke: t.mix(t.paper, t.colour(i), 0.55), sw: 2.4 }), ...words(why[i], X, h / 2, { a: 'start', fill: t.soft })] : [])]);
      scene.pace.push([`q:${i}`]);
      y += h + gap;
    });
    if (foot) {
      const s = powers(strip(answer)), big = Math.min(26 * k, (26 * (wide - 110 - 82 * k)) / widthOf(s, 26, 720)), rA = 16.4 * k, xA = 30 * k;
      if (big < 15) continue;
      scene.item('s:answer', { x: L, y, enter: 'pop' }, [rect(0, 0, wide, foot, 16, { fill: sheen(scene, 'green', { deep: true }) }), circle(xA, foot / 2, rA, { fill: white, o: 0.22 }), path(`M${n1(xA - 6.5 * k)} ${n1(foot / 2 + 0.6)}l${n1(4.6 * k)} ${n1(4.8 * k)}l${n1(8.6 * k)} ${n1(-10 * k)}`, { stroke: white, sw: 3 * k }), text('Answer', X0, foot / 2, 17 * k, { a: 'start', b: 620, fill: white }), text(s, X0 + widthOf('Answer', 17 * k, 620) + 24, foot / 2, big, { a: 'start', b: 720, fill: white })]);
      scene.pace.push(['s:answer']);
    }
    return true;
  }
  return false;
}

// -------------------------------------------------------------- a mistake set right ---
function myth(scene, lines, { of = '', topic = '' } = {}) {
  const t = scene.theme, whys = [];
  let think = '', fact = '';
  const said = body(lines).rows.flatMap((r) => r.text.split(/[,;]\s*(?=(?:why|because|proof|reason|fact|in fact|truth)\s*:)/i));
  for (const raw of said) {
    const m = /^(think|people think|myth|wrong|not|many think|you may think|belief|fact|in fact|truth|true|right|so|really|reality|actually|why|because|proof|reason)\s*:\s*(\S.*)$/i.exec(raw), k = m?.[1].toLowerCase(), s = strip(m ? m[2] : raw);
    if (k && /^(?:why|because|proof|reason)$/.test(k)) whys.push(s);
    else if (k && /fact|tru|right|so|real|actual/.test(k) && !fact) fact = s;
    else if (k && !think) think = s;
    else if (!k && !think) think = s;
    else if (!k && !fact) fact = s;
    else whys.push(s);
  }
  if (!think || !fact || whys.length > 4) return false;
  const say = (s) => powers(s.replace(/\s*@[a-z][\w-]*/g, '')), a = item(think), b = item(fact), name = nameOf(of) || nameOf(topic), art = name && !FIGURES[name][4] ? figure(scene, name) : null;
  const pics = [a, b].map((q, i) => pictureOf(q.label, q.icon, t.world)), bare = (p) => /^solid/.test(p), core = pics.find((p) => !bare(p)) || heartOf([of, topic], [], t.world), sign = (i) => (bare(pics[i]) ? core || ['question', 'bulb'][i] : pics[i]); // both speak of the same thing
  const wA = 356, wB = wide - wA - 24, under = whys.length === 1 ? 64 : whys.length ? 98 : 0, h = Math.min(high - under - (under ? 18 : 0), under > 64 ? 290 : 340), y0 = TOP + (high - h - under - (under ? 18 : 0)) / 2;
  for (const size of [22, 19.5, 17.5]) {
    const A = block(say(think), wA - 48, size - 1, { weight: 640, lines: 5 }), F = block(say(fact), wB - 48, size + 2.5, { weight: 720, lines: 5 }), wh = whys.map((s) => block(say(s), (wide - 16 * (whys.length - 1)) / whys.length - 66, 16.4, { lines: 5 }));
    const pic = Math.min(150, h - 28 - 62 - A.h - 34, (h - 60 - F.h - 38) / 1.12);
    if (cut(A, F, ...wh) || pic < 74 || wh.some((q) => q.h > under - 22)) continue;
    scene.item('s:myth', { x: L, y: y0 + 14, enter: 'pop' }, [...sheet(t, wA, h - 28, 20), rect(0, 0, wA, h - 28, 20, { fill: t.tint('red', 0.55), stroke: t.mix(t.paper, t.bad, 0.4), sw: 1.4 }), ...mark(t, false, 38, 36), text('What people think', 62, 36, 17, { a: 'start', b: 680, fill: t.bad }), drawPic(scene, sign(0), wA / 2, 62 + pic / 2, pic * 0.92, { hue: t.colour('red'), o: 0.72 }), ...words(A, 24, h - 28 - 22 - A.h / 2, { a: 'start', fill: t.ink })]);
    const pw = art ? Math.min((pic * 1.12) / art.h, (wB - 60) / art.w) : 0;
    scene.item('s:fact', { x: L + wA + 24, y: y0, enter: 'pop' }, [...sheet(t, wB, h, 22), rect(0, 0, wB, h, 22, { fill: t.tint('green', 0.9), stroke: t.good, sw: 2.4 }), ...mark(t, true, 40, 40, 17), text('In fact', 67, 40, 18, { a: 'start', b: 700, fill: t.good }), ...(art ? [g(art.els, wB / 2, 58 + (pic * 1.12) / 2, Number(pw.toFixed(4)))] : [drawPic(scene, sign(1), wB / 2, 58 + pic * 0.56, pic * 1.1, { hue: t.colour('green') })]), ...words(F, 26, h - 24 - F.h / 2, { a: 'start', fill: t.ink })]);
    // One reason is one line under both; several are counted.
    if (wh.length === 1) scene.item('s:0', { x: L, y: y0 + h + 18, enter: 'up' }, [circle(24, under / 2, 21, { fill: t.tint('gold', 1.4) }), drawPic(scene, 'bulb', 24, under / 2, 34), ...words(block(say(whys[0]).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), wide - 90, 19, { weight: 620, lines: 2 }), 60, under / 2, { a: 'start', fill: t.ink })]);
    else whys.forEach((_, i) => {
      const w = (wide - 16 * (whys.length - 1)) / whys.length;
      scene.item(`s:${i}`, { x: L + i * (w + 16), y: y0 + h + 18, enter: 'up' }, [rect(0, 0, w, under, 16, { fill: t.raised, stroke: t.line, sw: 1.4 }), count(scene, i + 1, (i + 1) % 8, 31, under / 2, 0.84), ...words(wh[i], 58, under / 2, { a: 'start', fill: t.ink })]);
    });
    scene.pace = [['s:myth'], ['s:fact'], ...whys.map((_, i) => [`s:${i}`])];
    return true;
  }
  return false;
}

// ------------------------------------------------------------- the whole in one picture ---
function recap(scene, lines, { of = '', topic = '', before = [], seed = 0 } = {}) {
  const t = scene.theme;
  let all = entries(lines).list.map((e) => ({ ...e }));
  if (all.length < 2) all = [...all, ...before.map((s) => ({ label: s.title, sub: s.gist, pic: s.pic, from: s }))].filter((e, i, l) => e.label && l.findIndex((q) => keyOf(q.label) === keyOf(e.label)) === i).slice(0, 5);
  if (all.length < 2 || all.length > 6) return false;
  const n = all.length, name = [topic, of].map(nameOf).find((q) => q && !FIGURES[q][4]), art = name ? figure(scene, name) : null, heart = art ? null : heartOf([topic, of], [], t.world) || all.map((e) => e.pic || pictureOf(e.label, e.icon, t.world)).find((p) => !/^solid/.test(p)) || 'bulb';
  const r = 158, cx = L + r + 8, cy = TOP + high / 2, x = cx + r + 92, max = R - x - (n < 4 ? 70 : 58), step = Math.min(n < 4 ? 132 : 108, high / n), P = Math.min(n < 4 ? 54 : 42, step / 2 - 7);
  all.forEach((e, i) => {
    e.hue = e.color ?? i % 8;
    e.pic ||= pictureOf(e.label, e.icon, t.world);
    if (/^solid/.test(e.pic)) e.pic = (e.sub && guessPic(e.sub, t.world)) || e.pic;
  });
  let m = null;
  for (const [a, b, l] of [[26, 20, 2], [21, 16.5, 2], [19, 15.5, 2], [17, 15, 2]]) {
    m = all.map((e) => ({ title: block(e.label, max, a, { weight: 720, lines: e.sub ? 1 : 2, lead: 1.22 }), sub: e.sub ? block(e.sub, max, b, { lines: l }) : null }));
    if (!cut(...m.flatMap((q) => [q.title, q.sub])) && m.every((q) => q.title.h + (q.sub ? q.sub.h + 2 : 0) < step - 6)) break;
    m = null;
  }
  if (!m) return false;
  scene.item('decor:heart', { x: cx, y: cy, enter: 'pop' }, [circle(0, 0, r + 14, { fill: t.colour(seed % 3), o: t.dark ? 0.12 : 0.1 }), circle(0, 0, r, { fill: field(scene, seed % 3), stroke: t.rim(seed % 3), sw: 2 }), art ? g(art.els, 0, 0, Number(Math.min((r * 1.62) / Math.hypot(art.w, art.h) * 1.12, 1.4).toFixed(4))) : drawPic(scene, heart, 0, 0, r * 1.42)]);
  all.forEach((e, i) => {
    const y = cy + (i - (n - 1) / 2) * step, a = ((i - (n - 1) / 2) / Math.max(1, n - 1)) * 1.5, from = [cx + Math.cos(a) * (r + 14), cy + Math.sin(a) * (r + 14)], arc = Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2), px = x - arc * arc * 26, pts = bend(from, [px - P - 8, y]), h = m[i].title.h + (m[i].sub ? m[i].sub.h + 2 : 0);
    scene.item(`e:${i}`, { x: 0, y: 0, enter: 'draw' }, [path(route(pts, 10), { stroke: t.mix(t.paper, t.colour(e.hue), 0.75), sw: 3.2 }), circle(...from, 5, { fill: t.colour(e.hue), stroke: t.paper, sw: 2 })]);
    scene.item(`s:${i}`, { x: px, y, enter: 'pop' }, [circle(0, 0, P, { fill: field(scene, e.hue), stroke: t.rim(e.hue), sw: 1.6 }), drawPic(scene, e.pic, 0, 0, P * 1.46, { hue: t.colour(e.hue) }), ...words(m[i].title, P + 20, -h / 2 + m[i].title.h / 2, { a: 'start', fill: t.ink }), ...(m[i].sub ? words(m[i].sub, P + 20, h / 2 - m[i].sub.h / 2, { a: 'start', fill: t.soft }) : [])]);
  });
  scene.pace = all.map((_, i) => [`e:${i}`, `s:${i}`]);
  return true;
}

// ------------------------------------------------------------------ causes and their why ---
function cause(scene, lines) {
  const t = scene.theme, m = messages(body(lines).rows.map((r) => r.text).filter((s) => arrows(s).arrows.length));
  if (!m || !m.all.length || m.names.size > 9) return false;
  const nodes = [...m.names].map(([id, n], i) => ({ ...n, id, hue: n.color ?? i % 8, pic: pictureOf(n.label, n.icon, t.world), out: m.all.filter((e) => e.a === id) })), edges = m.all.filter((e, i) => m.all.findIndex((q) => q.a === e.a && q.b === e.b) === i && e.a !== e.b);
  // Columns by what comes before what.
  const at = new Map(nodes.map((n) => [n.id, 0]));
  for (let i = 0; i <= nodes.length; i++) for (const e of edges) if (at.get(e.b) <= at.get(e.a)) at.set(e.b, at.get(e.a) + 1);
  const depth = Math.max(...at.values()) + 1;
  if (depth > nodes.length || depth < 2) return false; // it leads round
  for (const n of [...nodes].reverse()) if (n.out.length) at.set(n.id, Math.min(...n.out.map((e) => at.get(e.b))) - 1);
  const single = Array.from({ length: depth }, (_, c) => nodes.filter((n) => at.get(n.id) === c)), chain = single.every((c) => c.length === 1);
  const last = nodes.filter((n) => !n.out.length), end = last.length === 1 ? last[0] : null;
  if (depth > 5 && !chain) return false;
  if (chain && chained(scene, single.map(([n]) => n), Object.fromEntries(nodes.map((n) => [n.id, powers(n.out.map((e) => e.said).filter(Boolean).join(', '))])))) return true;
  // A long chain stands in two rows, both read from left to right.
  const per = chain && depth > 4 ? Math.ceil(depth / 2) : depth, bands = chain && depth > 4 ? 2 : 1, rows = Math.max(...single.map((c) => c.length));
  if (per > 5 || rows > 4) return false;
  for (const [gap, size, small, art] of [[62, 19.5, 17, 1.55], [58, 18.5, 16.4, 1.3], [58, 18.5, 16.4, 1], [50, 17.5, 16.4, 1], [38, 16.4, 15, 1]]) {
    const w = Math.min(270, (wide - gap * (per - 1)) / per), low = w - 28;
    let fits = true;
    for (const n of nodes) {
      const hero = n === end, whys = n.out.filter((e) => e.said), many = n.out.length > 1;
      n.beside = !hero && (rows > 2 || (rows > 1 && whys.length > 1));
      n.p = Math.min(w - 40, hero ? 118 * art : (rows > 2 ? 46 : bands > 1 || rows > 1 ? 62 : 112) * art);
      n.name = block(n.label, n.beside ? low - n.p - 6 : low, hero ? size + 2 : size, { weight: 720, lines: 3, lead: 1.2 });
      n.why = whys.map((e) => ({ e, m: block(powers(e.said), low - (many ? 18 : 0), small, { lines: 5 }) }));
      const head = n.beside ? Math.max(n.p, n.name.h) + 20 : n.p + n.name.h + (hero ? 36 : 26);
      n.head = head;
      n.h = head + (n.why.length ? n.why.reduce((a, q) => a + q.m.h + 8, 0) + 14 : 0);
      if (cut(n.name, ...n.why.map((q) => q.m))) fits = false;
    }
    const tall = single.map((c) => c.reduce((a, n) => a + n.h, 0) + 16 * (c.length - 1));
    if (!fits || (bands > 1 ? 2 * Math.max(...nodes.map((n) => n.h)) + 34 > high : tall.some((h) => h > high))) continue;
    const spots = new Map(), x0 = L + (wide - (per * w + (per - 1) * gap)) / 2, bandH = Math.max(...nodes.map((n) => n.h));
    single.forEach((c, i) => {
      const col = i % per, band = Math.floor(i / per), g2 = c.length > 1 ? Math.min(40, (high - tall[i] + 16 * (c.length - 1)) / (c.length - 1)) : 0;
      let y = bands > 1 ? TOP + (high - 2 * bandH - 34) / 2 + band * (bandH + 34) : TOP + (high - tall[i] + 16 * (c.length - 1) - g2 * (c.length - 1)) / 2;
      for (const n of c) (n.x = x0 + col * (w + gap)), (n.y = y), spots.set(n.id, n), (y += n.h + g2);
    });
    edges.forEach((e, i) => {
      const a = spots.get(e.a), b = spots.get(e.b), into = edges.filter((q) => q.b === e.b), k = into.indexOf(e), y1 = b.y + b.head / 2 + (into.length > 1 ? (k - (into.length - 1) / 2) * Math.min(18, b.h / into.length / 2) : 0), y = a.y + (a.out.length > 1 && a.why.length > 1 ? a.head + 14 + a.why.slice(0, a.out.indexOf(e)).reduce((s, q) => s + q.m.h + 8, 0) + 10 : a.head / 2);
      const pts = b.x > a.x ? bend([a.x + w + 3, y], [b.x - 4, y1]) : [[a.x + w / 2, a.y + a.h + 3], [a.x + w / 2, a.y + a.h + 17], [b.x + w / 2, a.y + a.h + 17], [b.x + w / 2, b.y - 3]];
      const id = `${e.a}>${e.b}`;
      scene.item(`e:${id}`, { x: 0, y: 0, enter: 'draw' }, connector(scene, pts, a.hue, { r: 14 }));
      scene.moves(`e:${id}`, route(pts, 14), { from: `n:${e.a}`, to: `n:${e.b}`, at: at.get(e.a) });
    });
    for (const n of nodes) {
      const hero = n === end, els = hero ? [...lift(t, 0, 0, w, n.h, 20, 1.3), rect(0, 0, w, n.h, 20, { fill: sheen(scene, n.hue, { deep: true, down: true }) }), circle(w / 2, 16 + n.p / 2, n.p / 2 + 4, { fill: white, o: t.dark ? 0.16 : 0.9 }), drawPic(scene, n.pic, w / 2, 16 + n.p / 2, n.p * 0.82, { hue: t.colour(n.hue) }), ...words(n.name, w / 2, 26 + n.p + n.name.h / 2, { fill: white })]
        : [...plate(scene, 0, 0, w, n.h, n.hue, { split: n.beside ? 0 : n.p + 12 }), ...(n.beside ? [circle(14 + n.p / 2, 10 + n.p / 2, n.p / 2, { fill: field(scene, n.hue) }), drawPic(scene, n.pic, 14 + n.p / 2, 10 + n.p / 2, n.p * 0.84, { hue: t.colour(n.hue) }), ...words(n.name, 24 + n.p, n.head / 2, { a: 'start', fill: t.ink })] : [drawPic(scene, n.pic, w / 2, 6 + n.p / 2, n.p * 0.94, { hue: t.colour(n.hue) }), ...words(n.name, w / 2, n.p + 19 + n.name.h / 2, { fill: t.ink })])];
      let y = n.head + 8;
      if (n.why.length) els.push(path(`M14 ${n1(n.head + 1)}H${n1(w - 14)}`, { stroke: t.mix(t.line, t.colour(n.hue), 0.5), sw: 1.4 }));
      for (const q of n.why) {
        const many = n.out.length > 1, own = many ? spots.get(q.e.b).hue : n.hue;
        if (many) els.push(rect(14, y + 4, 4, q.m.h - 6, 2, { fill: t.colour(own) }));
        els.push(...words(q.m, many ? 28 : 14, y + 2 + q.m.h / 2, { a: 'start', fill: t.soft }));
        y += q.m.h + 8;
      }
      scene.item(`n:${n.id}`, { x: n.x, y: n.y, enter: 'pop' }, els);
    }
    return true;
  }
  return false;
}

// ------------------------------------------------------------------------- a look inside ---
/** What one looks through: a rim with paper in it. */
function lens(scene, hue, r, rim = 4) {
  const t = scene.theme;
  return [circle(0, rim, r + rim - 1, { fill: t.shade, o: t.dark ? 0.4 : 0.12 }), circle(0, 0, r + rim, { fill: t.dark ? t.mix(t.raised, white, 0.12) : white, stroke: t.colour(hue), sw: rim > 5 ? 3 : 2.2 }), circle(0, 0, r, { fill: field(scene, hue) })];
}

function zoom(scene, lines, { of = '', topic = '' } = {}) {
  const t = scene.theme, { rows } = body(lines), way = [], inside = [];
  rows.forEach(({ text: raw }, i) => {
    const cutUp = arrows(raw);
    if (!way.length && cutUp.arrows.length) return void way.push(...cutUp.parts.map(item).filter((q) => q.label));
    const [name, rest] = pair(raw), it = item(name), key = /^(?:into|of|inside|in)$/i.test(name) && rest ? item(rest) : null;
    if (key) return void way.push(key);
    if (!way.length && (rest === null || !i) && rows.length > 2 && rest === null) return void way.push(it);
    if (it.label) inside.push({ ...it, sub: rest ? item(rest).label : it.sub });
  });
  if (!way.length) way.push(item(of.replace(/^(?:into|inside|in|what is in|what's in|a look (?:into|inside)|zoom(?:ing)? into)\s+(?:an? |the )?/i, '') || topic));
  if (!way[0].label || way.length > 4 || inside.length > 6 || (!inside.length && way.length < 2)) return false;
  way.forEach((q, i) => { q.fig = nameOf(q.label); q.hue = q.color ?? i % 8; q.pic = pictureOf(q.label, q.icon, t.world); });
  const last = way.at(-1);
  if (inside.length && way.length === 1 && !last.fig) last.fig = nameOf(of) || nameOf(topic);
  const n = way.length, known = last.fig ? inside.filter((q) => placeOf(last.fig, q.label)).length : 0, large = last.fig && (known >= Math.min(2, inside.length) || !inside.length) ? figure(scene, last.fig) : null;
  // What has no parts to show is the last lens by itself; with one step only, the thing stands beside its lens.
  const first = n === 1 ? [{ ...last, whole: true }] : way.slice(0, -1), said = inside.length > 0, Rb = said ? 176 : 188, room = said ? 238 : 0, r = first.length === 1 ? 104 : first.length === 2 ? 74 : 50;
  const cx = said ? R - room - Rb - 40 : R - Rb - 30, cy = TOP + high / 2 + 2, left = cx - Rb - 26 - L, m0 = first.length, fall = m0 < 2 ? 0 : m0 < 3 ? 205 : 142;
  const spots = first.map((_, i) => [m0 < 2 ? L + left / 2 - 8 : L + r + 2 + (i % 2) * Math.min(120, left - r * 2 - 8), cy - 14 + (i - (m0 - 1) / 2) * fall]);
  const names = first.map((q) => block(q.label, r * 2 + 40, 17.5, { weight: 700, lines: m0 > 1 ? 1 : 2 }));
  if (cut(...names)) return false;
  const lensOf = (i) => (i < first.length ? { x: spots[i][0], y: spots[i][1], r } : { x: cx, y: cy, r: Rb });
  const labels = inside.map((q) => ({ name: block(q.label, room, 18, { weight: 720, lines: 2, lead: 1.2 }), sub: q.sub ? block(q.sub, room, 16.4, { lines: 3 }) : null })), sums = labels.map((q) => q.name.h + (q.sub ? q.sub.h + 1 : 0)), free = high - sums.reduce((a, b) => a + b, 0);
  if (free < 12 * inside.length || cut(...labels.flatMap((q) => [q.name, q.sub]))) return false;
  // Where on the thing before one looks: a small ring there, from which the next lens opens.
  first.forEach((q, i) => {
    const me = lensOf(i), to = lensOf(i + 1), art = q.fig && !FIGURES[q.fig][4] ? figure(scene, q.fig) : null, k = art ? Math.min((me.r * 1.5) / art.w, (me.r * 1.5) / art.h) : 0, spot = art && way[i + 1] ? placeOf(q.fig, way[i + 1].label) : null, eye = spot ? [me.x + (spot[0] / 100 - 0.5) * art.w * k, me.y + (spot[1] / 100 - 0.5) * art.h * k] : [me.x + me.r * 0.18, me.y + me.r * 0.06], er = me.r * 0.2;
    // Two lines that open from the ring to the rim of the next lens.
    const d = Math.hypot(to.x - eye[0], to.y - eye[1]), a = Math.atan2(to.y - eye[1], to.x - eye[0]), b = Math.acos(Math.max(-1, Math.min(1, (er - to.r) / d))), pt = (o, rr, s) => [o[0] + Math.cos(a + s * b) * rr, o[1] + Math.sin(a + s * b) * rr], E = [pt(eye, er, 1), pt([to.x, to.y], to.r, 1), pt([to.x, to.y], to.r, -1), pt(eye, er, -1)], c = t.colour(way[Math.min(i + 1, n - 1)].hue);
    scene.item(`s:${i}`, { x: me.x, y: me.y, enter: 'pop' }, [...lens(scene, q.hue, me.r), ...(art ? [g(art.els, 0, 0, Number(k.toFixed(4)))] : [drawPic(scene, q.pic, 0, 0, me.r * 1.42, { hue: t.colour(q.hue) })])]);
    scene.item(`t:${i}`, { x: me.x, y: me.y + me.r + 11 }, words(names[i], 0, names[i].h / 2, { fill: t.ink }));
    scene.item(`e:${i}`, { enter: 'fade' }, [path(`M${E.map((p) => p.map(n1).join(' ')).join('L')}Z`, { fill: c, o: t.dark ? 0.2 : 0.14 }), path(`M${E[0].map(n1).join(' ')}L${E[1].map(n1).join(' ')}M${E[3].map(n1).join(' ')}L${E[2].map(n1).join(' ')}`, { stroke: c, sw: 1.8, o: 0.8 }), circle(eye[0], eye[1], er, { fill: t.paper, o: 0.28 }), circle(eye[0], eye[1], er, { fill: 'none', stroke: c, sw: 3 })]);
  });
  // The lens itself: a rim with light on it, and what is seen through it.
  const c = t.colour(last.hue), rim = lens(scene, last.hue, Rb, 7);
  const glass = path(`M${n1(-Rb * 0.8)} ${n1(-Rb * 0.42)}A${n1(Rb * 0.92)} ${n1(Rb * 0.92)} 0 0 1 ${n1(-Rb * 0.3)} ${n1(-Rb * 0.86)}`, { stroke: white, sw: 7, o: t.dark ? 0.3 : 0.75 });
  const top = n > 1 ? block(last.label, 260, 18, { weight: 720, lines: 1 }) : null;
  let where;
  if (large) {
    const k = Math.min((Rb * 1.84) / Math.hypot(large.w, large.h), 1.5) * (Math.abs(large.w - large.h) < 60 ? 1.1 : 1);
    where = inside.map((q) => { const p = placeOf(last.fig, q.label); return p ? [(p[0] / 100 - 0.5) * large.w * k, (p[1] / 100 - 0.5) * large.h * k] : null; });
    scene.item('figure', { x: cx, y: cy, enter: 'pop' }, [...rim, g(large.els, 0, 0, Number(k.toFixed(4))), glass]);
  } else {
    const m = inside.length || 1, ring = m === 1 ? 0 : m < 4 ? Rb * 0.46 : Rb * 0.58, size = m === 1 ? 190 : m < 4 ? 116 : 90;
    // Two of them stand aslant, so that the line of the lower one passes under the other.
    where = m === 2 ? [[56, -58], [-56, 56]] : inside.map((_, i) => { const a = -Math.PI / 2 + ((i + (m === 2 ? 0.5 : 0)) / m) * Math.PI * 2; return [Math.cos(a) * ring, Math.sin(a) * ring]; });
    const own = last.fig && !inside.length ? figure(scene, last.fig) : null;
    scene.item('figure', { x: cx, y: cy, enter: 'pop' }, [...rim, ...(inside.length ? [] : [own ? g(own.els, 0, 0, Number(((Rb * 1.84) / Math.hypot(own.w, own.h)).toFixed(4))) : drawPic(scene, last.pic, 0, 0, Rb * 1.3, { hue: c })]), glass]);
    inside.forEach((q, i) => { q.hue = q.color ?? (i + 1) % 8; q.pic = pictureOf(q.label, q.icon, t.world); scene.item(`d:${i}`, { x: cx + where[i][0], y: cy + where[i][1], enter: 'pop' }, [circle(0, 0, size * 0.56, { fill: t.raised, o: 0.7 }), drawPic(scene, q.pic, 0, 0, size, { hue: t.colour(q.hue) })]); });
  }
  if (top) scene.item('t:last', { x: cx, y: cy + Rb - 14 }, [rect(-top.w / 2 - 16, -16, top.w + 32, 32, 16, { fill: t.deep(last.hue) }), ...words(top, 0, 0, { fill: white })]);
  if (said) {
    // Names to the right, in the order of their places, so that no two lines cross.
    const order = inside.map((q, i) => ({ q, i, p: where[i], h: sums[i], m: labels[i] })).sort((a, b) => (a.p ? a.p[1] : 999) - (b.p ? b.p[1] : 999)), gap = Math.min(38, free / inside.length), all = order.reduce((s, o) => s + o.h, 0) + gap * (order.length - 1);
    let y = cy - all / 2;
    if (y < TOP) y = TOP;
    for (const o of order) {
      const x = cx + Rb + 44, mid = y + o.h / 2, hue = o.q.color ?? (large ? o.i % 8 : (o.i + 1) % 8), from = o.p ? [cx + o.p[0], cy + o.p[1]] : null;
      if (from) scene.item(`l:${keyOf(o.q.label)}`, { enter: 'draw' }, ((d) => [path(d, { stroke: t.paper, sw: 5.5 }), path(d, { stroke: t.chip(hue), sw: 2.3 }), circle(from[0], from[1], 6, { fill: t.chip(hue), stroke: t.paper, sw: 2.4 })])(`M${n1(from[0])} ${n1(from[1])}L${n1(x - 24)} ${n1(mid)}H${n1(x - 8)}`));
      else scene.item(`l:${keyOf(o.q.label)}`, { x: x - 8, y: mid, enter: 'pop' }, [rect(-2.5, -o.h / 2, 5, o.h, 2.5, { fill: t.chip(hue) })]);
      scene.item(`t:${keyOf(o.q.label)}`, { x, y }, [...words(o.m.name, 0, o.m.name.h / 2, { a: 'start', fill: t.ink }), ...(o.m.sub ? words(o.m.sub, 0, o.h - o.m.sub.h / 2, { a: 'start', fill: t.soft }) : [])]);
      y += o.h + gap;
    }
  }
  return true;
}

// --------------------------------------------------------------------- when nothing fits ---
/** All that was written, tidily one under the other: what a form falls back to that could not make sense of its lines. */
function listed(scene, lines, { topic = '' } = {}) {
  const t = scene.theme, all = body(lines).rows.map((r) => { const [name, rest] = pair(r.text.replace(/\s*(?:->|→|=>)\s*/g, ' → ')), it = item(name); return { ...it, sub: rest ? item(rest).label : it.sub }; }).filter((e) => e.label).slice(0, 10);
  if (!all.length) return false;
  const two = all.length > 5, per = two ? Math.ceil(all.length / 2) : all.length, w = two ? (wide - 24) / 2 : wide * 0.86, x0 = two ? L : W / 2 - w / 2, step = Math.min(96, (high + 6) / per), P = Math.min(62, step - 18);
  all.forEach((e, i) => {
    const pic = pictureOf(e.label, e.icon, t.world), sign = /^solid/.test(pic) ? (e.sub && guessPic(e.sub, t.world)) || pic : pic, x = x0 + (two && i >= per ? w + 24 : 0), y = TOP + (high - per * step) / 2 + (i % per) * step, max = w - P - 46;
    let title, sub;
    for (const k of [1, 0.88, 0.78]) {
      title = block(e.label, max, 19 * k, { weight: 700, lines: e.sub ? 1 : 2, lead: 1.2 }), sub = e.sub ? block(e.sub, max, 16.4 * Math.max(k, 0.94), { lines: 2 }) : null;
      if (!cut(title, sub) && title.h + (sub?.h || 0) < step - 14) break;
    }
    if (title.h + (sub?.h || 0) > step - 12) sub = null;
    const h = title.h + (sub ? sub.h : 0);
    scene.item(`s:${i}`, { x, y, enter: 'pop' }, [rect(0, 0, w, step - 10, 16, { fill: t.raised, stroke: t.line, sw: 1.4 }), rect(9, (step - 10 - P) / 2, P, P, 14, { fill: field(scene, i % 8) }), drawPic(scene, sign, 9 + P / 2, (step - 10) / 2, P * 0.84, { hue: t.colour(i) }), ...words(title, P + 28, (step - 10 - h) / 2 + title.h / 2, { a: 'start', fill: t.ink }), ...(sub ? words(sub, P + 28, (step - 10 + h) / 2 - sub.h / 2, { a: 'start', fill: t.soft }) : [])]);
  });
  return true;
}

module.exports = { FORMS: { sequence, worked, myth, recap, cause, zoom }, listed, talking, sum, block, mark, count, cut, L, R, wide, B, high };
