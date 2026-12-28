'use strict';
// From the lines a model wrote to a finished picture.
const { header, guessKind } = require('./parse');
const { makeTheme } = require('./theme');
const { Scene, toSvg } = require('./scene');
const { finish } = require('./page');
const { worldOf, scenery } = require('./worlds');

// These draw only explicit icons. A chart of numbers needs no picture dictionary.
const NUMBERS = new Set(['bar', 'stacked', 'line', 'area', 'pie', 'donut', 'scatter', 'progress', 'kpi', 'waterfall']);
const CHARTS = new Set([...NUMBERS, 'heat', 'sparks', 'calc', 'table', 'code', 'shot', 'gantt', 'before', 'plot', 'worked', 'effect']);

/** The forms made for the stage of an explanation, cut out of it to stand alone. Lines that such a form can not read become a list. */
const staged = (kind) => (scene, lines, head, problems, o) => {
  const { SCENES } = require('./scenes'), { listed } = require('./forms'), { W, H, TOP, EDGE, LOW } = require('./stage'), about = { ...o, problems, of: head.title, topic: head.title };
  if (!SCENES[kind](scene, lines, about)) {
    scene.items.length = 0;
    scene.ids.clear();
    if (!listed(scene, lines, about)) throw new Error(`"${kind}" needs a few lines of its own, such as "| ${LIKE[kind]}"`);
  }
  scene.shift(-EDGE, -TOP);
  return { title: head.title, w: W - EDGE * 2, h: H - TOP - LOW + 6 };
};
const LIKE = { holo: 'heart', photo: 'Golden Gate Bridge', zoom: 'Leaf -> Leaf cell -> Chloroplast', worked: '3x = 15: take 5 away on both sides', plot: 'y = x^2', cause: 'Frost -> Less coffee: the beans freeze', scale: 'Virus: 100 nm', spectrum: 'Acid -> Basic: 0 to 14', myth: 'think: The Sun is yellow', like: 'Compressor = your hand on a bicycle pump', effect: 'Pressure: 1 to 8 bar, 2', recap: 'Leaf: turns light into sugar' };

// A first chart needn't load graph layout, illustrations or the other kinds of page.
// Keep all module paths and the allowed names here, independent of the input.
const family = (load, ...names) => Object.fromEntries(names.map((name) => [name, (...args) => load()[name](...args)]));
function links(scene, lines, head, problems, o) {
  const { readGraph } = require('./read-graph');
  const { graph } = require('./graph');
  return graph(scene, { ...head, ...readGraph(lines, { net: o.net }, problems) }, o);
}

const DRAW = {
  ...family(() => require('./trees'), 'tree', 'mind'),
  ...family(() => require('./flows'), 'steps', 'cycle', 'timeline', 'pyramid', 'funnel', 'sequence'),
  ...family(() => require('./boxes'), 'venn', 'matrix', 'swot', 'table', 'parts', 'gantt'),
  ...family(() => require('./charts'), 'line', 'scatter', 'progress', 'kpi'),
  bar: (...args) => require('./charts').bars(...args),
  stacked: (scene, lines, h, p, o) => require('./charts').bars(scene, lines, h, p, { ...o, stacked: true }),
  area: (scene, lines, h, p, o) => require('./charts').line(scene, lines, h, p, { ...o, area: true }),
  pie: (scene, lines, h, p, o) => require('./charts').pie(scene, lines, h, p, { ...o, donut: false }),
  donut: (...args) => require('./charts').pie(...args),
  ...family(() => require('./info'), 'info'),
  ...family(() => require('./rivers'), 'sankey'),
  ...family(() => require('./waterfall'), 'waterfall'),
  ...family(() => require('./cells'), 'heat', 'sparks'),
  ...family(() => require('./cards'), 'cards', 'decide', 'layers', 'before'),
  ...family(() => require('./calc'), 'calc'),
  ...family(() => require('./closeup'), 'formula', 'code', 'shot'),
  flow: links,
  net: (scene, lines, head, problems, o) => links(scene, lines, head, problems, { ...o, net: true }),
  ...Object.fromEntries(Object.keys(LIKE).map((kind) => [kind, staged(kind)])),
};

/**
 * @param head the first line without the command: "flow Coffee order"  @param lines the body
 * @param values where the handles are that were dragged, by name  @param still it is for paper: no handles
 * @param growing it is still being written  @param way the direction it has on the board now
 * @returns { scene, svg, title, kind, problems, way }; throws, in one helpful line, when nothing can be drawn
 */
function render(head, lines, { dark = false, accent, picture, growing, way, values, still } = {}) {
  const h = header(head), problems = [];
  // A headline on a line of its own is a headline, not the first of the things.
  const own = !h.title && /^\s*\|?\s*title\s*:\s*(\S[^|]*)$/i.exec(lines.find((l) => l.trim()) || '');
  if (own) (h.title = own[1].trim()), (lines = lines.slice(lines.findIndex((l) => l.trim()) + 1));
  // The waterfall model of software, and one in the woods, have no amounts.
  if (h.kind === 'waterfall' && lines.filter((l) => /\d/.test(l)).length < 2) (h.kind = null), (h.title = /^waterfall\b/i.test(h.title) ? h.title : `Waterfall ${h.title}`.trim());
  const kind = h.kind || guessKind(lines);
  // A topic brings its world, as in an explanation. Figures and what is for paper stay plain.
  const world = h.color || still || CHARTS.has(kind) ? 'neutral' : worldOf(h.title);
  const theme = makeTheme({ dark, accent, world, lead: h.color && makeTheme({}).colour(h.color) });
  const scene = new Scene(theme);
  const draw = () => DRAW[kind](scene, lines, h, problems, { picture, growing, way, values, still });
  const drawn = NUMBERS.has(kind) ? draw() : require('./pics').within(h.title, draw);
  const page = finish(scene, { ...drawn, sub: drawn.sub || drawn.subtitle });
  if (world !== 'neutral') {
    const { hash } = require('./pics');
    const count = scene.items.length;
    page.h += 34; // the ground that it stands on
    scenery(scene, { w: page.w, h: page.h, seed: hash(h.title), i: 0, over: page.items });
    page.items.unshift(...scene.items.splice(count));
  }
  return { scene: page, svg: toSvg(page), title: h.title, kind, problems, way: drawn.right };
}

/** A drawing without its title and margins, for a page that has its own. @returns { scene, w, h }, or { list } of lines where a list says more */
function bare(kind, theme, lines, { picture, values, still, of, stage, width, title = '', problems = [] } = {}) {
  const scene = new Scene(theme), made = DRAW[kind](scene, lines, { ...header(''), title }, problems, { picture, values, still, of, stage, ...(width && { width }) });
  return made.list ? made : { scene, w: made.w, h: made.h };
}

module.exports = { render, bare };
