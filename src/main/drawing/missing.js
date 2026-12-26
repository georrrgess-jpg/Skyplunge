'use strict';
// A picture of an explanation with one part taken away: the part is an empty outline, its arrows are gone, and what
// gets nothing any more says so in words, as a paler colour alone would tell nobody.
const { rect, path, text, widthOf } = require('./page');
const { toSvg } = require('./scene');

/** How far the shapes of an item go around its own place. */
function reach(els) {
  const b = [Infinity, Infinity, -Infinity, -Infinity], take = (x0, y0, x1, y1) => ((b[0] = Math.min(b[0], x0)), (b[1] = Math.min(b[1], y0)), (b[2] = Math.max(b[2], x1)), (b[3] = Math.max(b[3], y1)));
  for (const e of els) {
    if (e.t === 'rect') take(e.x, e.y, e.x + e.w, e.y + e.h);
    else if (e.t === 'circle') take(e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r);
    else if (e.t === 'text') { const w = widthOf(e.v, e.s, e.b) / 2, x = e.a === 'start' ? e.x + w : e.a === 'end' ? e.x - w : e.x; take(x - w, e.y - e.s, x + w, e.y + e.s * 0.3); }
  }
  return Number.isFinite(b[0]) ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : null;
}

/** @param frame from Story.frame()  @param w from explain/knows.js: without()  @returns the frame without it */
function taken(frame, t, { id, cut, starved }) {
  const { scene } = frame, gone = new Set(cut), none = new Set(starved), dead = (e) => { const [a, b] = e.split('>'); return gone.has(e) || none.has(a) || (none.has(b) && a === id); }, more = [];
  const items = scene.items.filter((it) => !(it.id.startsWith('decor:lit:') && (it.id.slice(10) === id || none.has(it.id.slice(10)))) && !(it.of && it.of === `n:${id}`)).map((it) => {
    const [kind, name] = [it.id[0], it.id.slice(2)];
    if (it.id[1] !== ':') return it;
    if (kind === 'e' || kind === 'l') return gone.has(name) ? { ...it, dim: 0.07 } : dead(name) ? { ...it, dim: 0.4 } : it;
    if (kind !== 'n' || (name !== id && !none.has(name))) return it;
    const r = reach(it.els), k = it.k || 1;
    if (r && name === id) more.push({ id: 'decor:gone', x: it.x, y: it.y, k, enter: 'fade', els: [rect(r.x, r.y, r.w, r.h, 14, { fill: 'none', stroke: t.edge, sw: 2, dash: '7 7' })] });
    if (r) {
      const words = name === id ? 'taken away' : 'gets nothing', w = widthOf(words, 16.4, 660) + 44;
      more.push({ id: `decor:tag:${name}`, x: Number((it.x + (r.x + r.w / 2) * k).toFixed(2)), y: Number((it.y + (r.y + 12) * k).toFixed(2)), k: Math.max(0.9, k), enter: 'pop', els: [rect(-w / 2, -15, w, 30, 15, { fill: name === id ? t.solid : t.raised, stroke: name === id ? t.solid : t.edge, sw: 1.4 }), path(name === id ? `M${-w / 2 + 15} 0h10` : `M${-w / 2 + 14} -5l10 10m0 -10l-10 10`, { stroke: name === id ? t.onSolid : t.ink, sw: 2.2 }), text(words, 10, 0, 16.4, { b: 660, fill: name === id ? t.onSolid : t.ink })] });
    }
    return { ...it, dim: name === id ? 0.1 : 0.72 };
  });
  const motion = (scene.motion || []).filter((m) => !dead(String(m.on).slice(2))), page = { ...scene, items: [...items, ...more], motion };
  if (!motion.length) delete page.motion, delete page.loop;
  return { ...frame, scene: page, svg: toSvg(page) };
}

module.exports = { taken };
