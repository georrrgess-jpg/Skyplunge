'use strict';
// How a subject looks on the pages for learning: its colour and a picture for its cover, and drawings to stand among the words.
// The same pictures and diagrams as on the board, so that a deck, a worksheet and an explanation of one topic look alike.
const { makeTheme } = require('../drawing/theme');
const { KIND } = require('../drawing/parse');

// The hue of a world on Bob's own pages, by name in renderer/home/learn.css, and the picture when the name of the topic has none.
const HUE = { space: 'violet', sea: 'blue', body: 'red', earth: 'orange', nature: 'green', food: 'orange', music: 'pink', sport: 'teal', law: 'slate', history: 'amber', money: 'green', tech: 'blue', machines: 'slate', science: 'teal', maths: 'violet', neutral: 'amber' };
const SIGN = { space: 'planet', sea: 'wave', body: 'heart', earth: 'globe', nature: 'leaf', food: 'apple', music: 'music', sport: 'ball', law: 'scales', history: 'castle', money: 'coin', tech: 'laptop', machines: 'gear', science: 'flask', maths: 'calculator', neutral: 'book' };
const LANGUAGE = /\b(?:french|spanish|german|italian|latin|english|japanese|chinese|mandarin|korean|portuguese|russian|arabic|vocabulary|grammar|verbs?|vocab)\b/i;
// What a drawing among words may be; the rest needs a board of its own.
const FIGURES = new Set(['flow', 'net', 'tree', 'mind', 'steps', 'cycle', 'timeline', 'pyramid', 'funnel', 'sequence', 'venn', 'matrix', 'table', 'parts', 'bar', 'stacked', 'line', 'area', 'pie', 'donut', 'scatter', 'formula', 'layers', 'before', 'cards', 'heat', 'sankey', 'info', 'kpi', 'zoom', 'worked', 'plot', 'cause', 'scale', 'spectrum', 'myth', 'recap']);
// A chart of a few numbers is drawn as narrow as the column it stands in, or its numbers shrink with it.
const CHART = new Set(['bar', 'stacked', 'line', 'area']);
const themes = { light: () => makeTheme({ dark: false }), dark: () => makeTheme({ dark: true }) };
const LEAD = { amber: 'gold', orange: 'coral', slate: 'blue' };
const kept = new Map();
let count = 0;

/** Two drawings on one page must not share the names of their colours. */
const apart = (svg) => {
  const id = `f${(count = (count + 1) % 1e6)}-`;
  return svg.replace(/\bid="([^"]+)"/g, `id="${id}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`);
};

/** @returns { world, hue: a name, art: { light, dark } a square picture } of a subject */
function subject(name, more = '') {
  const key = `${name}|${String(more).slice(0, 200)}`;
  if (kept.has(key)) return kept.get(key);
  const { Scene, toSvg } = require('../drawing/scene');
  const { guessPic, drawPic } = require('../drawing/pics');
  const { worldOf } = require('../drawing/worlds');
  const world = worldOf(name, more, 1), tongue = LANGUAGE.test(name), pic = guessPic(name, world) || (tongue ? 'chat' : SIGN[world]);
  const art = {};
  for (const look of ['light', 'dark']) {
    const scene = new Scene(themes[look]());
    let els = [];
    for (const p of [pic, SIGN[world], 'book']) {
      try {
        els = [drawPic(scene, p, 50, 50, 84, { still: true })];
        break;
      } catch { /* there is no such picture */ }
    }
    scene.item('pic', { x: 0, y: 0 }, els);
    art[look] = apart(toSvg({ w: 100, h: 100, paper: 'none', items: scene.items, fills: scene.fills }));
  }
  const got = { world, hue: tongue ? 'pink' : HUE[world] || 'amber', art };
  if (kept.size > 300) kept.clear();
  kept.set(key, got);
  return got;
}

/**
 * A drawing to stand among words, in the lines of a diagram, see drawing/parse.js.
 * @param f { kind, title, lines: a list, or a text, hue: that of the subject it belongs to, see subject() }
 * @returns { light, dark, w, h, title, kind }, or null when nothing can be drawn of it
 */
function figure({ kind, title = '', lines, hue = 'amber' } = {}) {
  const k = KIND.get(String(kind || '').trim().toLowerCase());
  const own = (Array.isArray(lines) ? lines : String(lines || '').split('\n')).slice(0, 40).map((l) => String(l).replace(/^\s*\|\s?/, '').slice(0, 300)).filter((l) => l.trim());
  if (!FIGURES.has(k) || !own.length) return null;
  const { bare } = require('../drawing');
  const { toSvg } = require('../drawing/scene');
  try {
    const out = { title: String(title).slice(0, 120), kind: k };
    for (const look of ['light', 'dark']) {
      const { scene, w, h } = bare(k, makeTheme({ dark: look === 'dark', quiet: LEAD[hue] || hue }), own, { still: true, width: CHART.has(k) && own.length <= 8 ? 440 : 0 });
      if (!(w > 0 && h > 0 && w < 6000 && h < 6000)) return null;
      const pad = 10;
      for (const it of scene.items) (it.x = (it.x || 0) + pad), (it.y = (it.y || 0) + pad);
      Object.assign(out, { [look]: apart(toSvg({ w: w + pad * 2, h: h + pad * 2, paper: 'none', items: scene.items, fills: scene.fills, title: out.title })), w: Math.round(w + pad * 2), h: Math.round(h + pad * 2) });
    }
    return out;
  } catch (error) {
    // A broken or missing renderer is an installation error, not malformed lesson data.
    if (error?.code === 'MODULE_NOT_FOUND' || error instanceof SyntaxError) throw error;
    return null;
  }
}

module.exports = { subject, figure, HUE, FIGURES };
