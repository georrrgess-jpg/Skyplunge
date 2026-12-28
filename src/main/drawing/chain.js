'use strict';
// One thing leads to the next: large pictures that stand free in one line and grow towards what comes of it, the arrow
// between them, the name under each and why it follows under that. Cards of the same words with a small picture in each
// looked like a form that somebody has to fill in.
const { drawPic } = require('./pics');
const { connector, ground, halo, field } = require('./plates');
const { circle, words, wrap, route } = require('./page');
const { TOP, W, H, EDGE, LOW } = require('./stage');

const L = EDGE, wide = W - 2 * EDGE, B = H - LOW + 10, high = B - TOP, cut = (m) => m && /…$/.test(m.lines.at(-1));

/**
 * @param nodes { id, label, hue, pic } from the first to the last  @param whys { [id]: why the next follows from it }
 * @returns false where the words have no room, so that a plainer form takes them
 */
function chain(scene, nodes, whys) {
  const t = scene.theme, n = nodes.length;
  if (n < 2 || n > 5) return false;
  const grow = [0, 0, 0.42, 0.24, 0.16, 0.1][n], base = Math.min(82, 250 / n), r = nodes.map((_, i) => base * (1 + grow * i)), col = wide / n;
  for (const [size, small] of [[21, 18], [19.5, 17], [18, 16.4], [17, 15.4]]) {
    const name = nodes.map((q, i) => wrap(q.label, { max: col - 26, grow: col - 8, size: i === n - 1 ? size + 3 : size, weight: 740, lines: 3, lead: 1.2 }));
    const why = nodes.map((q) => (whys[q.id] ? wrap(whys[q.id], { max: col - 30, grow: col - 12, size: small, weight: 540, lines: 4, lead: 1.26 }) : null));
    if ([...name, ...why].some(cut)) continue;
    const under = Math.max(...nodes.map((_, i) => name[i].h + (why[i] ? 8 + why[i].h : 0))), top = Math.max(...r), all = top * 2 + 34 + under;
    if (all > high) continue;
    // All stand on one floor; what is left of the room goes above and below.
    const floor = TOP + (high - all) * 0.46 + top * 2, X = nodes.map((_, i) => L + col * (i + 0.5));
    nodes.forEach((q, i) => {
      if (!i) return;
      const y = floor - Math.min(r[i - 1], r[i]) * 0.98, a = [X[i - 1] + r[i - 1] + 10, y], b = [X[i] - r[i] - 9, y];
      const bow = Math.min(16, (b[0] - a[0]) * 0.16), pts = Array.from({ length: 13 }, (_, k) => { const u = k / 12; return [a[0] + (b[0] - a[0]) * u, y - Math.sin(u * Math.PI) * bow]; });
      if (b[0] - a[0] < 24) return;
      const id = `${nodes[i - 1].id}>${q.id}`;
      scene.item(`e:${id}`, { x: 0, y: 0, enter: 'draw' }, connector(scene, pts, nodes[i - 1].hue, { r: 14, wide: 1.25 }));
      scene.moves(`e:${id}`, route(pts, 14), { from: `n:${nodes[i - 1].id}`, to: `n:${q.id}`, at: i - 1 });
    });
    nodes.forEach((q, i) => {
      const R = r[i], c = t.colour(q.hue), hero = i === n - 1, y = floor - R;
      scene.item(`n:${q.id}`, { x: X[i], y, enter: 'pop' }, [
        ...(hero ? [halo(scene, 0, 0, R * 1.62, t.mix(c, '#ffffff', t.dark ? 0.15 : 0.45), t.dark ? 0.5 : 0.7)] : []), ground(scene, 0, R + 5, R * 0.86, R * 0.13),
        circle(0, 0, R, { fill: field(scene, q.hue), stroke: t.dark ? t.mix(t.raised, c, 0.55) : '#ffffff', sw: hero ? 4 : 3 }), drawPic(scene, q.pic, 0, 0, R * 1.42, { hue: c }),
        ...words(name[i], 0, R + 30 + name[i].h / 2, { fill: hero ? t.word(q.hue) : t.ink }), ...(why[i] ? words(why[i], 0, R + 38 + name[i].h + why[i].h / 2, { fill: t.soft }) : []),
      ]);
    });
    return true;
  }
  return false;
}

module.exports = { chain };
