'use strict';
// From the lines a model wrote to a finished picture.
const { header, guessKind } = require('./parse');
const { makeTheme } = require('./theme');
const { Scene, toSvg } = require('./scene');
const { readGraph } = require('./read-graph');
const { graph } = require('./graph');
const { tree, mind } = require('./trees');
const flows = require('./flows');
const boxes = require('./boxes');
const charts = require('./charts');
const { info } = require('./info');
const { sankey } = require('./rivers');
const { waterfall } = require('./waterfall');
const { heat, sparks } = require('./cells');
const { cards, decide, layers, before } = require('./cards');
const { calc } = require('./calc');
const { formula, code, shot } = require('./closeup');
const { finish } = require('./page');
const { worldOf, scenery } = require('./worlds');
const { hash, within } = require('./pics');

const CHARTS = new Set(['bar', 'stacked', 'line', 'area', 'pie', 'donut', 'scatter', 'progress', 'kpi', 'heat', 'sparks', 'calc', 'table', 'code', 'shot', 'gantt', 'before', 'waterfall', 'plot', 'worked', 'effect']);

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
const LIKE = { zoom: 'Leaf -> Leaf cell -> Chloroplast', worked: '3x = 15: take 5 away on both sides', plot: 'y = x^2', cause: 'Frost -> Less coffee: the beans freeze', scale: 'Virus: 100 nm', spectrum: 'Acid -> Basic: 0 to 14', myth: 'think: The Sun is yellow', like: 'Compressor = your hand on a bicycle pump', effect: 'Pressure: 1 to 8 bar, 2', recap: 'Leaf: turns light into sugar' };

const DRAW = {
  tree,
  mind,
  steps: flows.steps,
  cycle: flows.cycle,
  timeline: flows.timeline,
  pyramid: flows.pyramid,
  funnel: flows.funnel,
  sequence: flows.sequence,
  venn: boxes.venn,
  matrix: boxes.matrix,
  swot: boxes.swot,
  table: boxes.table,
  parts: boxes.parts,
  gantt: boxes.gantt,
  bar: charts.bars,
  stacked: (scene, lines, h, p, o) => charts.bars(scene, lines, h, p, { ...o, stacked: true }),
  line: charts.line,
  area: (scene, lines, h, p, o) => charts.line(scene, lines, h, p, { ...o, area: true }),
  pie: (scene, lines, h, p, o) => charts.pie(scene, lines, h, p, { ...o, donut: false }),
  donut: charts.pie,
  scatter: charts.scatter,
  progress: charts.progress,
  kpi: charts.kpi,
  info,
  sankey,
  waterfall,
  heat,
  sparks,
  cards,
  decide,
  layers,
  before,
  calc,
  formula,
  code,
  shot,
  flow: (scene, lines, head, problems, o) => graph(scene, { ...head, ...readGraph(lines, {}, problems) }, o),
  ...Object.fromEntries(Object.keys(LIKE).map((kind) => [kind, staged(kind)])),
  net: (scene, lines, head, problems, o) => graph(scene, { ...head, ...readGraph(lines, { net: true }, problems) }, { ...o, net: true }),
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
  const drawn = within(h.title, () => DRAW[kind](scene, lines, h, problems, { picture, growing, way, values, still }));
  const page = finish(scene, { ...drawn, sub: drawn.sub || drawn.subtitle });
  if (world !== 'neutral') {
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
