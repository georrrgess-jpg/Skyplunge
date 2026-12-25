'use strict';
// Amounts that run from one thing to the next, as bands as wide as they are large:
// "Salary -> Budget: 3200", "Budget -> Rent: 1100".
const { body, item, arrows, list, pair, keyOf } = require('./parse');
const { readNumber, style, unitOf } = require('./text');
const { rect, path, text, words, wrap, widthOf } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const W = 780, BAR = 16, MOST = 60;

function sankey(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines), nodes = new Map(), links = [], samples = [];
  const get = (s) => {
    const it = item(s), key = keyOf(it.label);
    if (!nodes.has(key)) nodes.set(key, { key, ...it, i: nodes.size, in: [], out: [] });
    const n = nodes.get(key);
    n.color ??= it.color;
    return n;
  };
  /** Would the line lead back to where it came from? Water does not run in circles. */
  const reaches = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), a.out.some((l) => reaches(l.b, b, seen))));
  for (const { text: raw } of rows) {
    const cut = arrows(raw);
    let from, to, amount;
    if (cut.arrows.length) {
      const [last, said] = pair(cut.parts.at(-1)), tail = said === null && /^(.*\S)\s+([$€£¥]?\d[\d.,]*\s?(?:%|[kmb]n?)?)$/i.exec(last);
      [from, to, amount] = [cut.parts[0], tail ? tail[1] : last, said ?? tail?.[2] ?? cut.arrows.at(-1).label];
      if (cut.parts.length > 2) problems.push(`"${raw.slice(0, 50)}": one arrow a line, each with its own amount`);
    } else {
      // "Rent: 1100" flows out of the subject itself.
      const [name, rest] = pair(raw);
      if (rest && list(rest).length === 1) [from, to, amount] = [headline.title || 'All', name, rest];
    }
    const number = readNumber(amount || '');
    if (!to || !number || number.value <= 0) {
      problems.push(`"${raw.slice(0, 50)}" needs an amount above zero, such as "Salary -> Rent: 1100"`);
      continue;
    }
    if (links.length >= MOST) {
      if (!problems.some((p) => /only the first/.test(p))) problems.push(`only the first ${MOST} flows fit`);
      continue;
    }
    const a = get(from), b = get(to);
    if (reaches(b, a)) {
      problems.push(`"${a.label} -> ${b.label}" leads back in a circle, which is left out`);
      continue;
    }
    const same = a.out.find((l) => l.b === b);
    samples.push(number);
    if (same) {
      same.v += number.value;
      continue;
    }
    const link = { a, b, v: number.value };
    links.push(link), a.out.push(link), b.in.push(link);
  }
  const all = [...nodes.values()].filter((n) => n.in.length || n.out.length);
  if (!links.length) throw new Error('a sankey needs lines such as "| Salary -> Rent: 1100"');
  if (!unitOf(samples)) problems.push('the amounts have different units and cannot be compared');
  const show = style(samples), sum = (l) => l.reduce((s, q) => s + q.v, 0);
  all.forEach((n) => (n.v = Math.max(sum(n.in), sum(n.out))));
  const depth = (n) => (n.at ??= n.in.length ? 1 + Math.max(...n.in.map((l) => depth(l.a))) : 0);
  all.forEach(depth);
  const cols = Math.max(...all.map((n) => n.at));
  // What ends early stands at the far side with the other ends, where there is room for its name.
  all.forEach((n) => !n.out.length && (n.at = cols));
  const columns = Array.from({ length: cols + 1 }, (_, c) => all.filter((n) => n.at === c));
  const name = (n) => (n.m ||= wrap(n.label, { max: n.at && n.at < cols ? 132 : 168, size: 14.5, weight: 680, lines: 2 }));
  const gapOf = (c) => Math.max(18, ...columns[c].map((n) => (c && c < cols ? name(n).h + 26 : 14)));
  const need = (c) => columns[c].reduce((s, n) => s + (c && c < cols ? 0 : Math.max(0, name(n).h + 22)), 0);
  const most = Math.max(...columns.map((c) => c.length)), H = Math.max(300, Math.min(620, 90 + most * 52), ...columns.map((_, c) => need(c)));
  const scale = Math.min(...columns.map((c, i) => (H - (c.length - 1) * gapOf(i)) / c.reduce((s, n) => s + n.v, 0)));
  const tall = (n) => Math.max(3, n.v * scale);
  let held = false;
  const spread = (c, i) => {
    // Each as near to the middle of what it is joined to as the others let it be; names need room as well.
    const box = (n) => Math.max(tall(n), i && i < cols ? 0 : name(n).h + 22), g = i && i < cols ? gapOf(i) : 8;
    c.sort((p, q) => (held ? p.k - q.k : p.y - q.y));
    for (let round = 0; round < 80; round++) for (let k = 1; k < c.length; k++) {
      const over = c[k - 1].y + box(c[k - 1]) / 2 + g - (c[k].y - box(c[k]) / 2);
      if (over > 0) (c[k - 1].y -= over / 2), (c[k].y += over / 2);
    }
    const top = Math.min(...c.map((n) => n.y - box(n) / 2)), end = Math.max(...c.map((n) => n.y + box(n) / 2));
    const by = top < 0 ? -top : end > H ? H - end : 0;
    c.forEach((n) => (n.y += by));
  };
  const pull = (c, i, side, end) => {
    c.forEach((n) => {
      const l = n[side];
      if (l.length) n.y = l.reduce((s, q) => s + q[end].y * q.v, 0) / sum(l);
    });
    spread(c, i);
  };
  /** How much water crosses other water. */
  const crossed = () => links.reduce((s, p, i) => s + links.slice(i + 1).reduce((q, r) => q + ((p.a.y - r.a.y) * (p.b.y - r.b.y) < 0 && Math.max(p.a.at, r.a.at) < Math.min(p.b.at, r.b.at) ? Math.min(p.v, r.v) : 0), 0), 0);
  // Two ways to put them in order: as one runs into the next, and each near what it is joined to. The calmer one is shown.
  const tries = [true, false].map((asTold) => {
    let turn = 0;
    const order = new Map(), go = (n) => !order.has(n) && (order.set(n, turn++), n.out.forEach((l) => go(l.b)));
    all.filter((n) => !n.in.length).forEach(go);
    columns.forEach((c, i) => {
      if (asTold) c.sort((p, q) => order.get(p) - order.get(q));
      else c.sort((p, q) => p.i - q.i);
      const whole = c.reduce((s, n) => s + tall(n), 0) + gapOf(i) * (c.length - 1);
      let y = (H - whole) / 2;
      c.forEach((n, k) => ((n.y = y + tall(n) / 2), (n.k = k), (y += tall(n) + gapOf(i))));
    });
    held = asTold;
    columns.forEach(spread);
    for (let round = 0; round < 6; round++) {
      columns.forEach((c, i) => i && pull(c, i, 'in', 'a'));
      columns.slice(0, -1).reverse().forEach((c, i) => pull(c, cols - 1 - i, 'out', 'b'));
    }
    return { cost: crossed(), at: all.map((n) => n.y) };
  });
  const calm = tries[0].cost <= tries[1].cost ? tries[0] : tries[1];
  all.forEach((n, i) => (n.y = calm.at[i]));
  columns.forEach((c) => c.sort((p, q) => p.y - q.y));
  const top = Math.min(...all.map((n) => n.y - tall(n) / 2 - (n.at && n.at < cols ? name(n).h + 24 : 0)));
  const side = (c) => Math.max(...columns[c].map((n) => Math.max(name(n).w, widthOf(show(n.v), 13, 600)))) + 14;
  const L = side(0), R = side(cols), X = (c) => L + (c / cols) * (W - L - R - BAR);
  // Colours belong to the ends that differ: on the side with more of them.
  const wide = columns[0].length > columns[cols].length ? 0 : cols;
  let hue = 0;
  columns[wide].forEach((n) => (n.hue = n.color ?? hue++ % 8));
  all.forEach((n) => (n.hue ??= n.color ?? (n.out.length + n.in.length > 2 ? 'grey' : hue++ % 8)));
  const paint = (n) => (n.hue === 'grey' ? t.mix(t.edge, t.hues[2], 0.35) : t.colour(n.hue));
  for (const n of all) {
    n.out.sort((p, q) => p.b.y - q.b.y);
    n.in.sort((p, q) => p.a.y - q.a.y);
    let y = n.y - tall(n) / 2;
    n.out.forEach((l) => ((l.y0 = y), (y += l.v * scale)));
    y = n.y - tall(n) / 2;
    n.in.forEach((l) => ((l.y1 = y), (y += l.v * scale)));
  }
  links.forEach((l, i) => {
    const x0 = X(l.a.at) + BAR, x1 = X(l.b.at), m = (x0 + x1) / 2, h = Math.max(1.5, l.v * scale), fill = scene.gradient(`river${i}`, [t.mix(t.paper, paint(l.a), 0.42), t.mix(t.paper, paint(l.b), 0.42)]);
    const id = `f:${l.a.key}>${l.b.key}`;
    scene.item(id, { enter: 'fade', tip: `${l.a.label} to ${l.b.label}: ${show(l.v)}` }, [path(`M${n1(x0)} ${n1(l.y0)}C${n1(m)} ${n1(l.y0)} ${n1(m)} ${n1(l.y1)} ${n1(x1)} ${n1(l.y1)}V${n1(l.y1 + h)}C${n1(m)} ${n1(l.y1 + h)} ${n1(m)} ${n1(l.y0 + h)} ${n1(x0)} ${n1(l.y0 + h)}Z`, { fill, o: 0.9 })]);
    scene.moves(id, `M${n1(x0)} ${n1(l.y0 + h / 2)}C${n1(m)} ${n1(l.y0 + h / 2)} ${n1(m)} ${n1(l.y1 + h / 2)} ${n1(x1)} ${n1(l.y1 + h / 2)}`, { from: `n:${l.a.key}`, to: `n:${l.b.key}`, at: l.a.at });
  });
  for (const n of all) {
    const h = tall(n), first = !n.at, last = n.at === cols, value = show(n.v), els = [rect(0, -h / 2, BAR, h, 5, { fill: paint(n) })];
    if (first || last) {
      const x = first ? -10 : BAR + 10, a = first ? 'end' : 'start', full = name(n).h + 17;
      els.push(...words(name(n), x, -full / 2 + name(n).h / 2, { a, fill: t.ink }), text(value, x, full / 2 - 8, 13, { a, b: 600, fill: t.soft }));
    } else els.push(...words(name(n), BAR / 2, -h / 2 - 22 - name(n).h / 2, { fill: t.ink }), text(value, BAR / 2, -h / 2 - 12, 13, { b: 600, fill: t.mix(t.soft, t.ink, 0.7) })); // it stands on a river, not on paper
    scene.item(`n:${n.key}`, { x: X(n.at), y: n.y, enter: 'pop', tip: `${n.label}: ${value}` }, els);
  }
  const from = Math.min(0, top);
  scene.shift(0, -from);
  return { ...about, title: headline.title, w: W, h: Math.max(...all.map((n) => n.y + Math.max(tall(n), !n.at || n.at === cols ? name(n).h + 17 : 0) / 2)) - from };
}

module.exports = { sankey };
