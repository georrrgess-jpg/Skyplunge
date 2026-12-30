'use strict';
// A model as Tinkercad's own shapes, put together by typing instead of dragging: every size and every place is a number, so
// nothing depends on where a click lands. The ruler in the corner of the workplane makes places something to type. Holes are
// grouped with just the solids that they cut, as each finished group is hidden before the next is begun.
//
// parts: [{ shape, size: [l, w, h], at: [x, y, z], turn: [x, y, z], hole, group, name, params: { Radius: 2 } }], in mm.
//   `at` is the middle of the bottom of the shape as it stands before it is turned; it is turned around its middle, first about x, then y, then z.
// Or what ../shape/native.js gives, { items, groups }: there `corner` and `at` say where the shape stands once it is turned, and
// groups lie in one another, some of them as holes.

const SHAPES = ['Box', 'Cylinder', 'Sphere', 'Cone', 'Roof', 'Round Roof', 'Wedge', 'Text', 'Torus', 'Tube', 'Polygon', 'Pyramid', 'Half Sphere', 'Paraboloid'];
const BED = 200, MOST = 1000; // the workplane as it comes, and the largest that the grid settings take
const LIMITS = { sides: [3, 64] };
const DISC = /^(?:Cylinder|Tube|Cone|Paraboloid)$/, BALL = /^Sphere$/;

const n2 = (v) => Math.round(v * 100) / 100;
const spin = ([x, y, z], [a, b, c]) => {
  const r = Math.PI / 180, turn = (u, v, t) => [u * Math.cos(t * r) - v * Math.sin(t * r), u * Math.sin(t * r) + v * Math.cos(t * r)];
  [y, z] = turn(y, z, a);
  [z, x] = turn(z, x, b);
  [x, y] = turn(x, y, c);
  return [x, y, z];
};
/** The box around a part as it stands in the end: what the ruler measures to. exact: false when the corners of its shape are only guessed */
function around(p) {
  const [l, w, h] = p.size, t = p.turn || [0, 0, 0], mid = [p.at[0], p.at[1], p.at[2] + h / 2], pts = [];
  const right = t.every((v) => Math.abs(v / 90 - Math.round(v / 90)) < 1e-6), ring = Array.from({ length: 180 }, (_, i) => [Math.cos((i * Math.PI) / 90), Math.sin((i * Math.PI) / 90)]);
  if (!right && DISC.test(p.shape)) for (const [c, s] of ring) pts.push([(l / 2) * c, (w / 2) * s, -h / 2], /^(?:Cylinder|Tube)$/.test(p.shape) ? [(l / 2) * c, (w / 2) * s, h / 2] : [0, 0, h / 2]);
  else if (!right && BALL.test(p.shape)) for (const [c, s] of ring) for (const [c2, s2] of ring) pts.push([(l / 2) * c * s2, (w / 2) * s * s2, (h / 2) * c2]);
  else for (const x of [-l / 2, l / 2]) for (const y of [-w / 2, w / 2]) for (const z of [-h / 2, h / 2]) pts.push([x, y, z]);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of pts) spin(q, t).forEach((v, i) => { lo[i] = Math.min(lo[i], v + mid[i]); hi[i] = Math.max(hi[i], v + mid[i]); });
  if (p.corner) return { lo: [...p.corner, p.at[2]], hi: [0, 1].map((i) => 2 * p.at[i] - p.corner[i]).concat(p.at[2] + hi[2] - lo[2]), exact: true };
  return { lo, hi, exact: right || DISC.test(p.shape) || BALL.test(p.shape) || p.shape === 'Box' };
}

const seenAs = (p) => p.name || p.shape;
/** Parts and groups as a tree: { of: [part], kids: [group], hole, name } */
function treeOf(input) {
  if (Array.isArray(input)) {
    const names = [...new Set(input.map((p) => p.group).filter((g) => g !== undefined && g !== null && g !== ''))];
    return { parts: input, root: { of: input.filter((p) => !names.includes(p.group)), kids: names.map((g) => ({ name: String(g), of: input.filter((p) => p.group === g), kids: [] })) } };
  }
  const parts = input.items.map((i) => ({ ...i, name: `${i.shape} ${i.n}` })), node = (id) => ({ of: parts.filter((p) => (p.group || 0) === id), kids: (input.groups || []).filter((g) => (g.in || 0) === id).map((g) => ({ ...node(g.id), name: `group ${g.id}`, hole: g.hole })) });
  return { parts, root: node(0) };
}
const same = (a, b) => ['shape', 'size', 'turn', 'hole', 'params'].every((k) => JSON.stringify(a[k] || (k === 'turn' ? [0, 0, 0] : null)) === JSON.stringify(b[k] || (k === 'turn' ? [0, 0, 0] : null)));
/** Parts that are alike, and of those the longest row with equal steps first: [{ of, copies: [part], step, run }] */
function rows(parts) {
  const left = [...parts], out = [];
  while (left.length) {
    const first = left.shift(), like = left.filter((p) => same(p, first));
    let run = [];
    for (const p of like) {
      const d = p.at.map((v, i) => v - first.at[i]), chain = [p];
      for (let k = 2; ; k++) {
        const next = like.find((q) => q.at.every((v, i) => Math.abs(v - first.at[i] - k * d[i]) < 0.006));
        if (!next || chain.includes(next)) break;
        chain.push(next);
      }
      if (chain.length > run.length) run = chain;
    }
    if (run.length < 2) run = [];
    const rest = like.filter((p) => !run.includes(p));
    out.push({ of: first, run, rest });
    for (const p of like) left.splice(left.indexOf(p), 1);
  }
  return out;
}

/**
 * @returns { steps: [{ do, expect }], notes: [text], bed: [l, w], shift: [x, y] }
 */
function plan(input, { bed = BED } = {}) {
  const { parts, root } = treeOf(input);
  if (!parts.length) throw new Error('there is nothing to build');
  if (parts.some((p) => p.shape === 'Import')) return { steps: [{ do: 'press Import; choose the STL file of the whole model; press Import', expect: 'it stands on the workplane in its right size' }], notes: ['Tinkercad has no shape for some of its pieces, so it comes in as one.'], bed: [bed, bed], shift: [0, 0], whole: true };
  const notes = [], steps = [], add = (what, expect) => steps.push({ do: what, expect });
  for (const p of parts) {
    if (!SHAPES.includes(p.shape)) throw new Error(`Tinkercad has no shape “${p.shape}”; it has ${SHAPES.join(', ')}`);
    if (p.size?.length !== 3 || p.size.some((v) => !(v > 0)) || p.at?.length !== 3 || p.at.some((v) => !Number.isFinite(v))) throw new Error(`${seenAs(p)} needs a size and a place in mm`);
    for (const [k, v] of Object.entries(p.params || {})) { const [lo, hi] = LIMITS[k.toLowerCase()] || [-Infinity, Infinity]; if (v > hi || v < lo) notes.push(`${seenAs(p)}: ${k} goes from ${lo} to ${hi}.`); }
    if (p.upright) notes.push(`${seenAs(p)}: only its upright edges are round. A Radius rounds all edges, so it stays sharp here; for the exact shape import the STL.`);
  }
  const boxes = new Map(parts.map((p) => [p, around(p)])), all = [...boxes.values()];
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((b) => b.lo[i]))), hi = [0, 1, 2].map((i) => Math.max(...all.map((b) => b.hi[i])));
  const wide = [0, 1].map((i) => { const need = hi[i] - lo[i]; return need <= bed ? bed : Math.min(MOST, Math.ceil((need + 10) / 50) * 50); });
  if (hi[0] - lo[0] > MOST || hi[1] - lo[1] > MOST) notes.push(`It is larger than the ${MOST} mm that the workplane can have: build it smaller and scale it, or in pieces.`);
  if (lo[2] < -0.005) notes.push(`It reaches ${n2(-lo[2])} mm below the workplane; fine for holes, a solid has to be lifted before printing.`);
  // The ruler lies in the corner, so nothing may stand on its other side: the model goes to the middle of the bed.
  const shift = [0, 1].map((i) => n2(wide[i] / 2 - (lo[i] + hi[i]) / 2));
  if (wide.some((v) => v > bed)) add(`press Edit Grid at the bottom right; set Width: ${wide[0]}, Length: ${wide[1]}; press Update Grid`, 'the workplane is larger');
  add('key r; click the front left corner of the workplane', 'the ruler starts in that corner. Click a shape: boxes with its distances show. The round button on the ruler must say that it measures to the edge, not to the middle');

  const where = (p) => { const b = boxes.get(p); return `left ${n2(b.lo[0] + shift[0])}, front ${n2(b.lo[1] + shift[1])}, up ${n2(b.lo[2])}`; };
  const put = (list) => {
    for (const { of: p, run, rest } of rows(list)) {
      const name = seenAs(p), turn = p.turn || [0, 0, 0], params = Object.entries(p.params || {}).filter(([k]) => !/^(?:note|height)$/.test(k) && !(p.upright && /^(?:radius|steps)$/.test(k))).map(([k, v]) => `, ${k} ${v}`).join('');
      if (!boxes.get(p).exact) notes.push(`${name} is turned by an odd angle, so check its place in the picture.`);
      add(`add ${p.shape}; type length ${n2(p.size[0])}, width ${n2(p.size[1])}, height ${n2(p.size[2])}${params}`, `${name} is selected and has these sizes`);
      const turns = ['x', 'y', 'z'].map((a, i) => (turn[i] ? `turn ${a} ${n2(turn[i])}; ` : '')).join('');
      add(`${turns}type ${where(p)}${p.hole ? '; key h' : ''}`, p.hole ? `${name} is striped, at that place` : `${name} is at that place`);
      if (run.length) {
        add(`key ctrl+d; type ${where(run[0])}`, `a second ${name}`);
        if (run.length > 1) add(`key ctrl+d x${run.length - 1}`, `${run.length + 1} ${name} in a row, the last at ${where(run.at(-1))}. If not: key ctrl+z, and type each place`);
      }
      for (const q of rest) add(`key ctrl+d; type ${where(q)}`, `one more ${name} there`);
    }
  };
  // Each group is made alone: what is finished is hidden meanwhile, so that "select all" takes just what belongs together.
  const hidden = [], hide = (name) => { add('key ctrl+a; key ctrl+h', `${name} is hidden, the workplane is empty`); hidden.push(name); };
  const show = (keep) => {
    if (!hidden.length) return;
    add('key ctrl+shift+h', 'everything shows again');
    for (const name of hidden.splice(0)) if (keep && !keep.includes(name)) { add(`click ${name}; key ctrl+h`, `only ${name} is hidden again`); hidden.push(name); }
  };
  const make = (g, last) => {
    g.kids.forEach((k) => make(k, false));
    put(g.of);
    if (g.kids.length) show(g.kids.map((k) => k.name));
    if (!g.of.some((p) => !p.hole) && !g.kids.some((k) => !k.hole)) notes.push(`${g.name} holds only holes, so it cuts nothing by itself.`);
    if (g.of.length + g.kids.length > 1) add('key ctrl+a; key ctrl+g', `${g.name} is one piece${g.of.some((p) => p.hole) || g.kids.some((k) => k.hole) ? ' with its holes cut' : ''}`);
    else g.name = g.of[0] ? seenAs(g.of[0]) : g.kids[0]?.name;
    if (g.hole) add('key h', `${g.name} is striped`);
    if (!last) hide(g.name);
  };
  const { of: loose, kids } = root, cutsAll = loose.length > 0 && kids.length > 0 && loose.every((p) => p.hole);
  kids.forEach((g, i) => make(g, i === kids.length - 1 && !loose.length));
  put(loose);
  if (cutsAll) {
    show();
    add('key ctrl+a; key ctrl+g', 'the holes are cut through all of it');
  } else {
    if (loose.length > 1 && loose.some((p) => p.hole)) add('key ctrl+a; key ctrl+g', 'the holes are cut');
    show();
  }
  add('key ctrl+a; key f', `all is selected: ${n2(hi[0] - lo[0])} long, ${n2(hi[1] - lo[1])} wide, ${n2(hi[2] - lo[2])} high`);
  return { steps, notes, bed: wide, shift };
}

/** For the model that works on the screen: what is meant by the words above, and the steps. */
const HOW = `How to do these in Tinkercad: "add" is a click on the shape in the list on the right and one on the empty workplane. Sizes go into the panel of the shape, or into its white boxes. "type left, front, up" goes into the ruler's boxes along x, along y and for the height over the workplane, enter after each. No height box: key d, then key ctrl+up, one step of Snap Grid each. "turn" is a click on that curved arrow and the degrees. Look after each step; ctrl+z when it is not as expected.`;
const lines = ({ steps, notes }) => [HOW, ...steps.map((s, i) => `${i + 1}. ${s.do} | then: ${s.expect}`), ...notes.map((n) => `Note: ${n}`)].join('\n');

module.exports = { plan, lines, around, rows, SHAPES, BED, MOST };
