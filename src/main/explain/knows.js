'use strict';
// What an explanation itself says of each part of its picture: what it is, what it takes in and gives on, where it is
// told of. It is read out of the lines that are there already, so a press on a part is answered at once and for nothing.
// The same goes for "what if I take this away": the arrows say what then no longer arrives where.
const { body, pair, item, keyOf } = require('../drawing/parse');
const { readGraph } = require('../drawing/read-graph');
const { readLike } = require('../drawing/like');

const PLAIN = new Set(['parts', 'recap', 'steps', 'timeline', 'cycle', 'cards', 'layers', 'kpi']); // where "Name: words" says what a thing is
const end = (s) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}`.replace(/([^.!?…])$/, '$1.') : '');
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
/** "the pump" and "Pumps" are the pump. */
const near = (a, b) => {
  const [x, y] = [a, b].map((s) => keyOf(s).replace(/^(?:the|a|an) /, ''));
  return x === y || `${x}s` === y || x === `${y}s`;
};

/** Everything that is joined by arrows, over all scenes. @returns { nodes: [{ id, label }], edges: [{ a, b, label, k: the scene }] } */
function net(story) {
  const nodes = new Map(), edges = new Map();
  story.scenes.forEach((s, k) => {
    if (s.kind || !s.lines.length) return;
    const g = readGraph(s.lines);
    g.nodes.forEach((n) => nodes.has(n.id) || nodes.set(n.id, { id: n.id, label: n.label }));
    g.edges.forEach((e) => edges.has(e.id) || edges.set(e.id, { id: e.id, a: e.a, b: e.b, label: e.label || '', both: e.both, k }));
  });
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/** @returns { name, what, takes: [], gives: [], steps: [], like } of a part, by its name; `what` is empty when nothing is said of it */
function about(story, name, g = net(story)) {
  const all = story.scenes, of = (list) => (list || []).find((x) => near(x.of, name))?.text;
  const term = all.map((s) => of(s.terms)).find(Boolean), note = all.map((s) => of(s.notes)).find(Boolean);
  let plain = '', like = '';
  for (const s of all) {
    if (s.kind === 'like' && !like) like = readLike(s.lines).rows.find(([a]) => near(a.label, name))?.[1].label || '';
    if (!PLAIN.has(s.kind) || plain) continue;
    for (const { text } of body(s.lines).rows) {
      const [a, b] = pair(text);
      if (b && near(item(a).label, name)) { plain = item(b).label; break; }
    }
  }
  const label = new Map(g.nodes.map((n) => [n.id, n.label])), me = g.nodes.find((n) => near(n.label, name))?.id, side = (from, to) => g.edges.filter((e) => e[to] === me && e[from] !== me).map((e) => (e.label ? `${e.label} (${from === 'a' ? 'from' : 'to'} ${label.get(e[from])})` : label.get(e[from]))).slice(0, 3);
  const what = [term || plain, note && note !== term ? note : ''].filter(Boolean).slice(0, 2).map(end).join(' ');
  const steps = all.flatMap((s, i) => (`${s.title}\n${s.lines.join('\n')}`.toLowerCase().includes(keyOf(name)) ? [i] : []));
  return { name, what, takes: me ? side('a', 'b') : [], gives: me ? side('b', 'a') : [], steps, like, joined: !!me };
}

/**
 * The picture without one of its parts.
 * @returns { name, id, cut: ids of the arrows that go with it, starved: ids of what gets nothing any more, text, sure: it was written by the one who explains } or null when nothing hangs on it
 */
function without(story, name, upto = Infinity) {
  const g = net(story), edges = g.edges.filter((e) => e.k <= upto), label = new Map(g.nodes.map((n) => [n.id, n.label])), me = g.nodes.find((n) => near(n.label, name))?.id, own = story.without?.find((w) => near(w.of, name))?.text || '';
  if (!me) return own ? { name, id: '', cut: [], starved: [], text: end(own), sure: true } : null;
  const cut = edges.filter((e) => e.a === me || e.b === me), starved = new Set(), dead = new Set([me]);
  // Whatever got all that it gets from what is gone gets nothing now, and so on along the arrows.
  for (let more = true; more; ) {
    more = false;
    for (const n of g.nodes) {
      if (dead.has(n.id)) continue;
      const into = edges.filter((e) => e.b === n.id || (e.both && e.a === n.id));
      if (into.length && into.every((e) => dead.has(e.b === n.id ? e.a : e.b))) dead.add(n.id), starved.add(n.id), (more = true);
    }
  }
  if (!cut.length) return own ? { name, id: me, cut: [], starved: [], text: end(own), sure: true } : null;
  const out = cut.filter((e) => e.a === me), first = out.filter((e) => starved.has(e.b)), rest = [...starved].filter((id) => !out.some((e) => e.b === id)).map((id) => label.get(id));
  const lost = out.map((e) => (e.label ? `“${e.label}” to ${label.get(e.b)}` : `the way to ${label.get(e.b)}`));
  const still = (id) => { const e = edges.find((q) => q.b === id && !dead.has(q.a)); return e ? `${label.get(id)} still gets ${e.label ? `“${e.label}” ` : 'something '}from ${label.get(e.a)}.` : ''; };
  const text = own ? end(own) : [
    lost.length ? `Gone with it: ${and(lost)}.` : `Nothing else hangs on it here. It is where ${and(cut.map((e) => (e.label ? `“${e.label}”` : `the way from ${label.get(e.a)}`)))} ends.`,
    first.length && rest.length ? `Then nothing reaches ${and(rest)} either.` : lost.length && !first.length ? still(out[0].b) : '',
  ].filter(Boolean).join(' ');
  return { name, id: me, cut: cut.map((e) => e.id), starved: [...starved], text, sure: !!own };
}

/** The whole in one sentence: as it was written, else what the last scene or the title says. */
function gistOf(story) {
  if (story.gist) return end(story.gist);
  const last = story.scenes.findLast((s) => s.kind === 'recap' && s.say) || story.scenes.at(-1);
  return end(/^.{20,220}?[.!?](?=\s|$)/.exec((last?.say || last?.title || story.title).replace(/^(?:so|now|and so|in short|all together)[,:]?\s+/i, ''))?.[0] || last?.say?.slice(0, 200) || last?.title || story.title);
}

module.exports = { net, about, without, gistOf, near, end };
