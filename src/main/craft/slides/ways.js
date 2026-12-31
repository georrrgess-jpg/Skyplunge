'use strict';
// Other compositions for the layouts that a deck uses most, so that two slides with steps or figures do not look like one slide
// with other words: ./deck.js takes the next one that suits what the slide says. They fill the slide by themselves, which the
// first composition of a layout does only when there is much to say.
const { frame, grid, marks, common, has, clean, listed, M } = require('./layouts');
const { plain } = require('./source');
const { find } = require('./icons');
const { width } = require('./type');

/** The largest size at which each of these stays on one line and within h. */
const single = (s, texts, w, h, max, min) => Math.max(min, Math.floor(Math.min(max, h / 1.2, ...texts.map((t) => (w * 0.88) / Math.max(0.01, width(plain(t), { font: s.theme.head, size: 1, bold: !!s.theme.bold }))))));
const short = (list, n) => list.every((t) => plain(t || '').length <= n);
const parts = (d) => clean(d.items);

const WAYS = {
  steps: {
    // Stairs that rise to the right: each step stands higher than the one before.
    stairs: {
      fits: (d) => { const n = parts(d).length; return n <= 5 && short(parts(d).map((i) => i.parts[0]), 30) && short(parts(d).map((i) => i.parts[1]), n > 4 ? 60 : 90); },
      draw(s, d) {
        const b = frame(s, d), items = parts(d), n = items.length, gap = 12, w = (b.w - gap * (n - 1)) / n, pad = 18, rise = Math.min(46, (b.h * 0.42) / (n - 1)), low = b.h - rise * (n - 1), lit = marks(d, items.map((i) => i.parts[0]));
        const inner = w - 2 * pad, head = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w: inner, h: 70 })), { max: 29, min: 15, font: s.theme.head, b: true }), headH = Math.max(...items.map((i) => s.measure([s.para(i.parts[0])], { w: inner, size: head, font: s.theme.head, b: true }).h));
        const top = pad + 44, size = common(s, items.filter((i) => has(i.parts[1])).map((i) => ({ paras: [s.para(i.parts[1])], w: inner, h: low - top - headH - 8 - pad })), { max: 23, min: 13, step: 0.5, font: s.theme.body });
        items.forEach((it, i) => {
          s.part = i;
          const x = b.x + i * (w + gap), h = low + i * rise, y = b.y + b.h - h, on = lit < 0 ? i === n - 1 : lit === i, was = s.ground;
          s.rect(x, y, w, h, on ? 'a1' : 'panel', { role: 'card' });
          if (on) s.on('accent');
          s.text(String(i + 1), { x: x + pad, y: y + pad - 6, w: inner, h: 40, size: 34, font: 'head', b: true, color: on ? 'ink' : 'a1', role: 'mark' });
          s.text(it.parts[0], { x: x + pad, y: y + top, w: inner, h: headH + 2, size: head, font: 'head', b: true, role: 'head' });
          if (has(it.parts[1])) s.text(it.parts[1], { x: x + pad, y: y + top + headH + 8, w: inner, h: h - top - headH - 8 - pad, size, color: on ? 'ink' : 'soft', role: 'text' });
          s.on(was);
        });
      },
    },
    // One below the other, with large numbers: for steps that need a sentence.
    ladder: {
      fits: (d) => parts(d).length <= 5 && parts(d).every((i) => has(i.parts[1])),
      draw(s, d) {
        const b = frame(s, d), items = parts(d), n = items.length, lit = marks(d, items.map((i) => i.parts[0])), h = b.h / n, r = Math.min(23, h * 0.32), x = b.x + 2 * r + 26, lead = (b.w - (x - b.x)) * 0.36, rest = b.x + b.w - x - lead - 20;
        const head = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w: lead, h: h - 14 })), { max: 25, min: 15, font: s.theme.head, b: true }), size = common(s, items.map((i) => ({ paras: [s.para(i.parts[1])], w: rest, h: h - 14 })), { max: 21, min: 14, step: 0.5, font: s.theme.body });
        s.line(b.x + r, b.y + h / 2, b.x + r, b.y + b.h - h / 2, { color: 'line', wide: 2 });
        items.forEach((it, i) => {
          s.part = i;
          const y = b.y + i * h, m = y + h / 2, on = lit < 0 || lit === i;
          if (i) s.line(x, y, b.x + b.w, y);
          s.shape('oval', b.x, m - r, 2 * r, 2 * r, { fill: on ? 'a1' : 'ground', line: 'a1', wide: 2 });
          s.text(String(i + 1), { x: b.x, y: m - r, w: 2 * r, h: 2 * r, size: Math.round(r * 0.85), font: 'head', b: true, color: on ? 'on' : 'a1', align: 'c', valign: 'm', role: 'mark' });
          s.text(it.parts[0], { x, y: y + 6, w: lead, h: h - 12, size: head, font: 'head', b: true, valign: 'm', role: 'head' });
          s.text(it.parts[1], { x: x + lead + 20, y: y + 6, w: rest, h: h - 12, size, color: 'soft', valign: 'm', role: 'text' });
        });
      },
    },
  },
  figures: {
    // The one that matters large on a field of colour, the others beside it.
    hero: {
      fits: (d) => { const n = parts(d).length; return n > 1 && n <= 4 && short(parts(d).map((i) => i.parts[0]), 9); },
      draw(s, d) {
        const b = frame(s, d), items = parts(d), at = Math.max(0, marks(d, items.map((i) => i.parts[0]))), first = items[at], rest = items.filter((_, i) => i !== at), W = Math.round(b.w * 0.44), was = s.ground, pad = 28, words = (i) => [s.para(i.parts[1] || '', { b: true }), ...(has(i.parts[2]) ? [s.para(i.parts[2], { k: 0.84, before: 0.35 })] : [])];
        s.part = 0;
        s.rect(b.x, b.y, W, b.h, 'a1', { role: 'card' });
        s.on('accent');
        s.text(first.parts[0], { x: b.x + pad, y: b.y + 20, w: W - 2 * pad, h: b.h * 0.52, size: single(s, [first.parts[0]], W - 2 * pad, b.h * 0.52, 124, 30), font: 'head', color: 'ink', valign: 'b', role: 'figure', lead: 0.92 });
        s.text(words(first), { x: b.x + pad, y: b.y + b.h * 0.52 + 32, w: W - 2 * pad, h: b.h * 0.48 - 32 - 16, max: 24, min: 15, role: 'text' });
        s.on(was);
        const x = b.x + W + 40, w = b.x + b.w - x, say = has(d.say) ? s.fit([s.para(d.say)], { w, h: 80, max: 19, min: 14, font: s.theme.body }).h + 26 : 0, h = (b.h - say) / rest.length, fw = w * 0.42;
        const big = single(s, rest.map((i) => i.parts[0]), fw, h - 24, 60, 20), size = common(s, rest.map((i) => ({ paras: words(i), w: w - fw - 18, h: h - 20 })), { max: 22, min: 14, step: 0.5, font: s.theme.body });
        rest.forEach((it, i) => {
          s.part = i + 1;
          const y = b.y + i * h;
          if (i) s.line(x, y, x + w, y);
          s.text(it.parts[0], { x, y: y + 8, w: fw, h: h - 16, size: big, font: 'head', color: 'a1', valign: 'm', role: 'figure', lead: 0.95 });
          s.text(words(it), { x: x + fw + 18, y: y + 8, w: w - fw - 18, h: h - 16, size, valign: 'm', role: 'text' });
        });
        if (say) { s.part = rest.length + 1; s.line(x, b.y + b.h - say + 6, x + w, b.y + b.h - say + 6); s.text(d.say, { x, y: b.y + b.h - say + 18, w, h: say - 18, max: 19, min: 14, color: 'soft', role: 'text' }); }
      },
    },
    // Tiles of the same size.
    tiles: {
      fits: (d) => { const n = parts(d).length; return n > 1 && n <= 4 && !has(d.say) && short(parts(d).map((i) => i.parts[0]), n > 3 ? 7 : 10); },
      draw(s, d) {
        const b = frame(s, d), items = parts(d), n = items.length, four = n === 4, per = four ? 2 : n, rows = four ? 2 : 1, gap = 16, w = (b.w - gap * (per - 1)) / per, h = (b.h - gap * (rows - 1)) / rows, pad = 24, lit = marks(d, items.map((i) => i.parts[0]));
        const words = (i) => [s.para(i.parts[1] || '', { b: true }), ...(has(i.parts[2]) ? [s.para(i.parts[2], { k: 0.84, before: 0.35 })] : [])], fw = four ? w * 0.42 : w - 2 * pad, fh = four ? h - 24 : h * 0.5, tw = four ? w - fw - pad - 22 : w - 2 * pad, th = four ? h - 24 : h * 0.5 - 40;
        const big = single(s, items.map((i) => i.parts[0]), fw - (four ? pad : 0), fh, four ? 64 : n === 2 ? 104 : 84, 24), size = common(s, items.map((i) => ({ paras: words(i), w: tw, h: th })), { max: n === 2 ? 28 : 23, min: 14, step: 0.5, font: s.theme.body });
        items.forEach((it, i) => {
          s.part = i;
          const x = b.x + (i % per) * (w + gap), y = b.y + Math.floor(i / per) * (h + gap), on = lit === i, was = s.ground;
          s.rect(x, y, w, h, on ? 'a1' : 'panel', { role: 'card' });
          if (on) s.on('accent');
          s.text(it.parts[0], { x: x + pad, y: y + 12, w: fw - (four ? pad : 0), h: fh, size: big, font: 'head', color: on ? 'ink' : 'a1', valign: four ? 'm' : 'b', role: 'figure', lead: 0.95 });
          s.text(words(it), four ? { x: x + fw + 14, y: y + 12, w: tw, h: th, size, valign: 'm', role: 'text' } : { x: x + pad, y: y + fh + 22, w: tw, h: th, size, role: 'text' });
          s.on(was);
        });
      },
    },
  },
  points: {
    // Each point a card, for three, four or six of them.
    cards: {
      fits: (d) => { const i = parts(d); return !has(d.picture) && !has(d.art) && !has(d.text) && [3, 4, 6].includes(i.length) && i.every((x) => has(x.parts[1]) && !x.under.length) && short(i.map((x) => x.parts[0]), 40) && short(i.map((x) => x.parts.slice(1).join('. ')), i.length === 6 ? 80 : 130); },
      draw(s, d) {
        const b = frame(s, d), items = parts(d), n = items.length, per = n === 4 ? 2 : 3, rows = Math.ceil(n / per), gap = 16, w = (b.w - gap * (per - 1)) / per, h = (b.h - gap * (rows - 1)) / rows, pad = 22, inner = w - 2 * pad, lit = marks(d, items.map((i) => i.parts[0]));
        const head = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w: inner, h: h * 0.4 })), { max: rows > 1 ? 23 : 27, min: 15, font: s.theme.head, b: true }), headH = Math.max(...items.map((i) => s.measure([s.para(i.parts[0])], { w: inner, size: head, font: s.theme.head, b: true }).h));
        const text = items.map((i) => [s.para(i.parts.slice(1).filter(has).join('. '))]), size = common(s, text.map((paras) => ({ paras, w: inner, h: h - 2 * pad - headH - 14 })), { max: rows > 1 ? 19 : 22, min: 14, step: 0.5, font: s.theme.body });
        items.forEach((it, i) => {
          s.part = i;
          const x = b.x + (i % per) * (w + gap), y = b.y + Math.floor(i / per) * (h + gap), on = lit === i, was = s.ground;
          s.rect(x, y, w, h, on ? 'a1' : 'panel', { role: 'card' });
          if (on) s.on('accent'); else if (!s.theme.corner) s.shape('rect', x, y, 4, h, { fill: 'a1', role: 'card' });
          s.text(it.parts[0], { x: x + pad, y: y + pad, w: inner, h: headH + 2, size: head, font: 'head', b: true, role: 'head' });
          s.text(text[i], { x: x + pad, y: y + pad + headH + 10, w: inner, h: h - 2 * pad - headH - 10, size, color: on ? 'ink' : 'soft', role: 'text' });
          s.on(was);
        });
      },
    },
    // Short points without more to them: large, in rows, each with its number.
    rows: {
      fits: (d) => { const i = parts(d); return !has(d.picture) && !has(d.art) && !has(d.text) && i.length >= 3 && i.length <= 5 && i.every((x) => !has(x.parts[1]) && !x.under.length) && short(i.map((x) => x.parts[0]), 90); },
      draw(s, d) {
        const b = frame(s, d), items = parts(d);
        grid(s, items.map((it, i) => [{ text: String(i + 1), b: true, color: 'a1', font: s.theme.head, k: 1.15 }, { text: it.parts[0] }]), { ...b, cols: [1, 13], max: 28, min: 16, pad: 0.6, role: 'body', stretch: 2.2, even: true });
      },
    },
  },
  compare: {
    // Two columns on the slide itself with a line between them.
    open: {
      fits: (d) => d.groups.length === 2,
      draw(s, d) {
        const b = frame(s, d), two = d.groups.slice(0, 2), lit = marks(d, two.map((g) => g.head)), gap = 64, w = (b.w - gap) / 2;
        const paras = two.map((g) => [...String(g.text || '').split('\n').filter(has).map((t) => s.para(t, {})), ...listed(s, clean(g.items))]), head = common(s, two.map((g) => ({ paras: [s.para(g.head)], w, h: 60 })), { max: 30, min: 18, font: s.theme.head, b: true }), headH = Math.max(...two.map((g) => s.measure([s.para(g.head)], { w, size: head, font: s.theme.head, b: true }).h));
        const size = common(s, paras.map((p) => ({ paras: p, w, h: b.h - headH - 34 })), { max: 25, min: 14, step: 0.5, font: s.theme.body }), high = Math.max(...paras.map((p) => s.measure(p, { w, size, font: s.theme.body }).h));
        s.line(b.x + b.w / 2, b.y + 4, b.x + b.w / 2, b.y + Math.min(b.h, headH + 34 + high + 10));
        two.forEach((g, i) => {
          s.part = i;
          const x = b.x + i * (w + gap), on = lit < 0 ? 1 : lit === i;
          s.text(g.head, { x, y: b.y, w, h: headH + 2, size: head, font: 'head', b: true, color: on ? 'a1' : 'soft', role: 'head' });
          s.line(x, b.y + headH + 14, x + w, b.y + headH + 14, { color: on ? 'a1' : 'soft', wide: on ? 3 : 1.25 });
          s.text(paras[i], { x, y: b.y + headH + 30, w, h: b.h - headH - 30, size, role: 'text' });
        });
      },
    },
  },
  columns: {
    // One below the other, the heading on the left: for two or three.
    bands: {
      fits: (d) => d.groups.length > 1 && d.groups.length <= 3 && d.groups.every((g) => has(g.text) && !g.items.length) && short(d.groups.map((g) => g.head), 34),
      draw(s, d) {
        const b = frame(s, d), all = d.groups, n = all.length, gap = 14, h = (b.h - gap * (n - 1)) / n, icons = all.every((g) => find(g.icon)), pad = 26, x0 = b.x + pad + (icons ? 62 : 0), lead = b.w * 0.33, x1 = x0 + lead + 24, rest = b.x + b.w - x1 - pad, lit = marks(d, all.map((g) => g.head));
        const head = common(s, all.map((g) => ({ paras: [s.para(g.head)], w: lead, h: h - 20 })), { max: 27, min: 16, font: s.theme.head, b: true }), size = common(s, all.map((g) => ({ paras: [s.para(g.text)], w: rest, h: h - 20 })), { max: 21, min: 14, step: 0.5, font: s.theme.body });
        all.forEach((g, i) => {
          s.part = i;
          const y = b.y + i * (h + gap), on = lit === i, was = s.ground;
          s.rect(b.x, y, b.w, h, on ? 'a1' : 'panel', { role: 'card' });
          if (on) s.on('accent');
          if (icons) s.icon(g.icon, b.x + pad, y + h / 2 - 20, 40, on ? 'ink' : 'a1');
          s.text(g.head, { x: x0, y: y + 8, w: lead, h: h - 16, size: head, font: 'head', b: true, valign: 'm', role: 'head' });
          s.text(g.text, { x: x1, y: y + 8, w: rest, h: h - 16, size, color: on ? 'ink' : 'soft', valign: 'm', role: 'text' });
          s.on(was);
        });
      },
    },
  },
};

/**
 * Which composition a slide gets. The first one of a deck depends on its theme, so that not every deck begins alike, and each
 * further slide of the same layout gets another one.
 * @param used Map layout -> how many had it so far  @param good (name) => whether it looks well with these words
 * @returns the name of one of WAYS, '' for the first composition, null when none is good
 */
function way(d, used, theme = '', good = () => true) {
  const all = WAYS[d.layout];
  if (!all) return '';
  const names = ['', ...Object.keys(all)], from = (used.get(d.layout) ?? [...`${theme}${d.layout}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % names.length);
  for (let k = 0; k < names.length; k++) {
    const name = names[(from + k) % names.length];
    if ((name && !all[name].fits(d)) || !good(name)) continue;
    used.set(d.layout, from + k + 1);
    return name;
  }
  return null;
}

module.exports = { WAYS, way, M };
