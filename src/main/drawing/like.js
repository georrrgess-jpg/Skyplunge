'use strict';
// One good comparison, side by side: what is explained, and what they know from their life, thing for thing.
// Under it stands where the comparison stops being true, as every comparison does somewhere.
//
//   | # like It works like a bicycle pump
//   | Compressor = your hand on the pump
//   | Hot gas = the warm end of the pump
//   | breaks: a pump lets the air out, here the same gas goes round
const { body, item, powers } = require('./parse');
const BREAKS = /^(?:breaks?(?: down)?|but|limits?|stops|where it (?:breaks|stops|ends)|not like)\s*:\s*(\S.*)$/i;

/** @returns { rows: [[this, that]], breaks } what the lines say, for the picture and for whoever asks */
function readLike(lines) {
  const rows = [];
  let breaks = '';
  for (const { text: raw } of body(lines).rows) {
    const b = BREAKS.exec(raw), m = !b && (/^(.+?)\s*(?:<->|->|=|→|~|≈)\s*(\S.*)$/.exec(raw) || /^([^:]+?)\s*:\s+(\S.*)$/.exec(raw) || /^(.+?)\s+is like\s+(\S.*)$/i.exec(raw));
    if (b) breaks ||= powers(b[1]);
    else if (m) rows.push([item(m[1]), item(m[2].replace(/^like\s+/i, ''))]);
  }
  return { rows: rows.filter((r) => r.every((q) => q.label)).slice(0, 4), breaks };
}

function like(scene, lines) {
  const t = scene.theme, { rows, breaks } = readLike(lines), n = rows.length;
  if (!n || (n < 2 && !breaks)) return false;
  // Looking up a comparison only needs readLike, without building a stage.
  const { drawPic, pictureOf } = require('./pics');
  const { field } = require('./plates');
  const { W, H, TOP, EDGE, LOW } = require('./stage');
  const { lift, rect, path, circle, text, words, wrap } = require('./page');
  const L = EDGE, wide = W - 2 * EDGE, B = H - LOW + 10;
  const foot = breaks ? 78 : 0, top = TOP + 34, room = B - top - (foot ? foot + 16 : 0), step = Math.min(112, room / n), h = step - 12, mid = W / 2, gap = 92, w = (wide - gap) / 2, P = Math.min(40, h / 2 - 6);
  const made = [21, 19, 17].map((size) => rows.map((r) => r.map((q) => ({ ...q, m: wrap([q.label, q.sub && `(${q.sub})`].filter(Boolean).join(' '), { max: w - P * 2 - 56, size, weight: 680, lines: 2, lead: 1.22 }) }))));
  const fits = made.find((all) => all.flat().every((q) => !/…$/.test(q.m.lines.at(-1)) && q.m.h < h - 8)), end = breaks ? wrap(breaks, { max: wide - 250, size: 18, weight: 600, lines: 2, lead: 1.26 }) : null;
  if (!fits || (end && /…$/.test(end.lines.at(-1)))) return false;
  const y0 = top + (room - step * n) / 2 + step / 2;
  scene.item('words:0', { x: L + 6, y: y0 - step / 2 - 14 }, [text('Here', 0, 0, 16.4, { a: 'start', b: 640, fill: t.soft })]);
  scene.item('words:1', { x: mid + gap / 2 + 6, y: y0 - step / 2 - 14 }, [text('What you know', 0, 0, 16.4, { a: 'start', b: 640, fill: t.soft })]);
  fits.forEach((r, i) => {
    const y = y0 + i * step, hue = r[0].color ?? i % 8;
    r.forEach((q, k) => {
      const x = k ? mid + gap / 2 : L, px = P + 14;
      scene.item(`s:${i}:${k}`, { x, y, enter: 'pop' }, [
        ...(k ? [] : lift(t, 0, -h / 2, w, h, 16)),
        rect(0, -h / 2, w, h, 16, { fill: k ? t.mix(t.paper, t.raised, 0.6) : t.raised, stroke: k ? t.mix(t.line, t.colour(hue), 0.35) : t.mix(t.paper, t.colour(hue), 0.5), sw: 1.5, ...(k ? { dash: '5 6' } : {}) }),
        circle(px, 0, P, { fill: field(scene, hue), stroke: t.rim(hue), sw: 1.4 }), drawPic(scene, pictureOf(q.label, q.icon, k ? 'neutral' : t.world), px, 0, P * 1.44, { hue: t.colour(hue) }),
        ...words(q.m, px + P + 18, 0, { a: 'start', fill: t.ink }),
      ]);
    });
    // Two soft waves: about the same, not the same.
    const wave = (dy) => `M${mid - 22} ${dy}q11 -9 22 0t22 0`;
    scene.item(`e:${i}`, { x: 0, y, enter: 'draw' }, [path(wave(-5), { stroke: t.word(hue), sw: 3 }), path(wave(6), { stroke: t.word(hue), sw: 3 })]);
  });
  if (end) {
    const y = B - foot / 2, c = t.word('gold');
    scene.item('note:breaks', { x: L, y, enter: 'up' }, [rect(0, -foot / 2, wide, foot, 16, { fill: t.raised, stroke: t.rim('gold'), sw: 1.8 }), path('M20 0h16l5 -9l7 18l5 -9h16', { stroke: c, sw: 2.6 }), text('Not the same', 84, 0, 17.5, { a: 'start', b: 720, fill: c }), ...words(end, 218, 0, { a: 'start', fill: t.ink })]);
  }
  scene.pace = [...rows.map((_, i) => [`s:${i}:1`, `e:${i}`, `s:${i}:0`]), ...(end ? [['note:breaks']] : [])];
  return true;
}

module.exports = { like, readLike };
