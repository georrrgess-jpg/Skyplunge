'use strict';
// Lines of a flowchart or a map of a system, as boxes, lines and groups.
const { body, item, arrows, list, pair, keyOf, strip } = require('./parse');

const MOST = 70;
// Mermaid and Graphviz put a short name before the words: A[Start], B{In stock?}, C([End])
const SHORT = /^([\w-]{1,24})\s*(\[\(|\(\[|\(\(|\[\[|\{\{|\[|\{|\()\s*"?([^]*?)"?\s*(\)\]|\]\)|\)\)|\]\]|\}\}|\]|\}|\))$/;
const SHAPES = { '{': 'choice', '{{': 'choice', '([': 'end', '((': 'end' };

function readGraph(lines, { net = false } = {}, problems = []) {
  const { about, rows } = body(lines, { meta: ['direction', 'layout', 'dir'] });
  const nodes = new Map(), edges = [], groups = [], alias = new Map();
  const waiting = []; // lines without an arrow, judged once all boxes are known

  const get = (text) => {
    let s = strip(text), shape;
    const m = SHORT.exec(s);
    if (m && (m[2] !== '(' || /^[A-Z]\d*$/.test(m[1]))) {
      const made = item(m[3]);
      alias.set(keyOf(m[1]), keyOf(made.label));
      s = m[3];
      shape = SHAPES[m[2]];
    }
    const it = item(s);
    if (!it.label) return null;
    const key = alias.get(keyOf(it.label)) || keyOf(it.label);
    let n = nodes.get(key);
    if (!n) {
      if (nodes.size >= MOST) {
        if (nodes.size === MOST && !problems.some((p) => /only the first/.test(p))) problems.push(`only the first ${MOST} boxes are shown; split it into several diagrams`);
        return null;
      }
      n = { id: key, label: it.label };
      nodes.set(key, n);
    }
    if (it.sub) n.sub = it.sub;
    if (it.icon) n.icon = it.icon;
    if (it.color) n.color = it.color;
    if (shape) n.shape = shape;
    return n;
  };
  const line = (a, b, set) => {
    if (!a || !b) return;
    if (set.reverse) [a, b] = [b, a];
    if (a === b) return void problems.push(`"${a.label}" points at itself, which is left out`);
    const same = edges.find((e) => e.a === a.id && e.b === b.id);
    if (same) {
      if (set.label && set.label !== same.label) same.label = same.label ? `${same.label} / ${set.label}` : set.label;
      return;
    }
    const opposite = edges.find((e) => e.a === b.id && e.b === a.id);
    if (opposite && !opposite.label && !set.label) return void (opposite.both = true);
    edges.push({ id: `${a.id}>${b.id}`, a: a.id, b: b.id, label: set.label || '', both: set.both, dash: set.dash, plain: set.plain });
  };

  let cut = rows.map((r) => ({ r, ...arrows(r.text) }));
  // "Anna - Ben: school": where nothing has an arrow, a dash is a line between two.
  const dashed = /^([^:]{1,40}?)\s+-\s+([^:]{1,40}?)(?=\s*(?::|$))/;
  if (!cut.some((c) => c.arrows.length) && rows.filter((r) => dashed.test(r.text)).length * 2 > rows.length) cut = rows.map((r) => ({ r, ...arrows(r.text.replace(dashed, '$1 -- $2')) }));
  // Names that stand alone somewhere, so that "Step 2: Bake" is not taken for a box with a word on its line.
  const whole = new Set(cut.flatMap(({ parts, arrows: a }) => (a.length ? parts.slice(0, -1) : [])).map((p) => keyOf(item(p).label)));
  let inside = null;
  for (const { r, parts, arrows: heads } of cut) {
    if (/^(?:end|\}|%%.*)$/i.test(r.text)) {
      inside = null;
      continue;
    }
    if (/^(?:graph|flowchart|digraph)\b/i.test(r.text) && !heads.length) {
      if (/\b(?:LR|RL)\b/.test(r.text)) about.direction = 'right';
      continue;
    }
    const opening = !heads.length && /^(?:subgraph|group|cluster|zone)\s+([^:]+?)\s*:?\s*(?:\{)?$/i.exec(r.text);
    if (opening) {
      inside = { id: keyOf(opening[1]), ...item((SHORT.exec(opening[1]) || [])[3] || opening[1]), members: [] };
      groups.push(inside);
      continue;
    }
    if (!heads.length) {
      waiting.push({ text: r.text, inside });
      if (inside) inside.members.push(r.text);
      continue;
    }
    // Words after a colon at the end belong to the last line.
    let last = parts.at(-1);
    const at = last.lastIndexOf(': ');
    if (at > 0 && !heads.at(-1).label && !whole.has(keyOf(item(last).label)) && !/^(?:(?:step|phase|stage|part|day|week|level|option|plan|q)(?:\s+[\da-z]{1,2}|\d{1,2})|\d{1,2})$/i.test(last.slice(0, at).trim()) && last.length - at < 60) {
      heads.at(-1).label = strip(last.slice(at + 2));
      last = parts[parts.length - 1] = last.slice(0, at);
    }
    // "In stock? yes -> Pack it"
    const asked = /^(.+\?)\s+(\S[^?]{0,24})$/.exec(parts[0]);
    if (asked && !heads[0].label && !/^[@+(]/.test(asked[2])) {
      parts[0] = asked[1];
      heads[0].label = strip(asked[2]);
    }
    const several = (p) => {
      const some = /\s&\s/.test(p) && !whole.has(keyOf(item(p).label)) ? p.split(/\s&\s/) : list(p, /,/);
      if (some.length < 2) return [p];
      return (net && some.every((s) => s.split(/\s+/).length <= 5)) || some.every((s) => whole.has(keyOf(item(s).label)) || nodes.has(keyOf(item(s).label))) ? some : [p];
    };
    let from = several(parts[0]).map(get).filter(Boolean);
    heads.forEach((h, i) => {
      const to = several(parts[i + 1]).map(get).filter(Boolean);
      if (!to.length && !parts[i + 1]) problems.push(`"${r.text.slice(0, 50)}" leads nowhere`);
      for (const a of from) for (const b of to) line(a, b, h);
      from = to;
    });
    if (inside) inside.members.push(...parts);
  }
  for (const w of waiting) {
    const [name, rest] = pair(w.text);
    if (rest === null || w.inside) {
      const n = get(w.text);
      if (!n) continue;
      continue;
    }
    const members = list(rest, /[,;]/);
    const known = members.filter((m) => nodes.has(alias.get(keyOf(item(m).label)) || keyOf(item(m).label)));
    if (members.length && (net || known.length)) groups.push({ id: keyOf(item(name).label), ...item(name), members });
    else {
      // "Pay: by card or cash" says more about a box.
      const n = get(name);
      if (n && !n.sub) n.sub = rest;
    }
  }
  const real = [];
  for (const g of groups) {
    let some = 0;
    for (const m of g.members) {
      const n = get(m);
      if (n && !n.group && n.id !== g.id) (n.group = g.id), some++;
    }
    if (some && !real.some((o) => o.id === g.id)) real.push({ id: g.id, label: g.label, color: g.color });
  }
  // A group that is itself a box, "Backend -> Database" with "Backend: API, Worker", points from its first member.
  for (const g of real) {
    const self = nodes.get(g.id);
    if (!self) continue;
    const first = [...nodes.values()].find((n) => n.group === g.id);
    for (const e of edges) {
      if (e.a === g.id) e.a = first.id;
      if (e.b === g.id) e.b = first.id;
    }
    nodes.delete(g.id);
  }
  const ok = edges.filter((e) => e.a !== e.b);
  const direction = about.direction || about.dir || about.layout || '';
  return { nodes: [...nodes.values()], edges: ok, groups: real, source: about.source, sub: about.subtitle, ...(direction ? { right: /right|lr|horizontal|across|side/i.test(direction) } : {}) };
}

module.exports = { readGraph };
