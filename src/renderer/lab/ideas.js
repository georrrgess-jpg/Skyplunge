// How ideas hang together: the neighbours of a topic round it, and all topics as one map. Each is a door to the next.
const NS = 'http://www.w3.org/2000/svg';
const line = (svg, a, b, cls = '') => { const l = document.createElementNS(NS, 'path'), mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.08, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.08; l.setAttribute('d', `M${a[0]} ${a[1]}Q${mx} ${my} ${b[0]} ${b[1]}`); l.setAttribute('class', cls); svg.append(l); return l; };
const sheet = (w, h) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true'); return s; };

/** The neighbours of one topic. @param open(id, name): the id is '' when there is no picture of it yet */
export function ideas({ h, topic, cards, open, cover }) {
  const near = (topic.near || []).slice(0, 6).map(([to, how]) => { const card = cards.find((c) => c.id === to); return { card, name: card?.title || to, how }; }).filter((x) => x.card || !/^[a-z]+$/.test(x.name));
  if (!near.length) return null;
  const box = h('div', { class: 'lab-ideas', role: 'list' }), svg = sheet(100, 100), n = near.length;
  // Half of them to the left and half to the right, so that the words have room.
  const spots = near.map((_, i) => { const left = i % 2 === 0, row = Math.floor(i / 2), rows = Math.ceil((left ? n + 1 : n) / 2 - (left ? 0 : 0)) || 1, count = left ? Math.ceil(n / 2) : Math.floor(n / 2); return [left ? 17 : 83, count === 1 ? 50 : 16 + (68 * row) / Math.max(1, count - 1), rows]; });
  spots.forEach(([x, y]) => line(svg, [50, 50], [x, y]));
  const node = (x, i) => {
    const pic = x.card ? h('canvas', { 'aria-hidden': 'true' }) : h('span', { class: 'lab-new', 'aria-hidden': 'true' }, '+');
    const b = h('button', { class: `lab-idea${x.card ? '' : ' none'}`, onclick: () => open(x.card?.id || '', x.name) }, pic, h('span', {}, h('b', {}, x.name), h('small', {}, x.how), x.card ? null : h('small', { class: 'lab-yet' }, 'Not there yet. I can build it.')));
    const el = h('div', { role: 'listitem', class: 'lab-spot' }, b);
    el.style.left = `${spots[i][0]}%`;
    el.style.top = `${spots[i][1]}%`;
    if (x.card) cover(x.card, pic, 160, 100);
    return el;
  };
  const mid = h('div', { class: 'lab-mid' }, h('b', {}, topic.title));
  box.append(svg, mid, ...near.map(node));
  return box;
}

/** Where each stands on the map: pushed apart, drawn together by what they have to do with each other. Always the same. */
export function places(ids, links, w = 1000, h = 620) {
  const at = ids.map((_, i) => { const a = i * 2.39996, r = 40 + 62 * Math.sqrt(i); return [w / 2 + Math.cos(a) * r * 1.5, h / 2 + Math.sin(a) * r]; }), of = new Map(ids.map((id, i) => [id, i]));
  for (let k = 0; k < 420; k++) {
    const heat = 14 * (1 - k / 420), push = at.map(() => [0, 0]);
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const dx = (at[i][0] - at[j][0]) / 1.35, dy = at[i][1] - at[j][1], d = Math.max(8, Math.hypot(dx, dy)), f = 21000 / d ** 2;
      push[i][0] += (dx / d) * f; push[i][1] += (dy / d) * f; push[j][0] -= (dx / d) * f; push[j][1] -= (dy / d) * f;
    }
    for (const [a, b] of links) { const i = of.get(a), j = of.get(b), dx = at[j][0] - at[i][0], dy = at[j][1] - at[i][1], d = Math.hypot(dx, dy) || 1, f = (d - 170) * 0.05; push[i][0] += (dx / d) * f; push[i][1] += (dy / d) * f; push[j][0] -= (dx / d) * f; push[j][1] -= (dy / d) * f; }
    at.forEach((p, i) => { const f = push[i], m = Math.hypot(...f) || 1, s = Math.min(heat, m); p[0] = Math.max(75, Math.min(w - 75, p[0] + (f[0] / m) * s)); p[1] = Math.max(50, Math.min(h - 75, p[1] + (f[1] / m) * s)); });
  }
  return new Map(ids.map((id, i) => [id, at[i]]));
}

/** All of them as one map. What one stands on lights up with what it leads to. */
export function whole({ h, topics, open, cover }) {
  const ids = topics.map((c) => c.id), links = [], how = new Map();
  for (const c of topics) for (const [to, words] of c.near || []) {
    if (!ids.includes(to)) continue;
    how.set(`${c.id} ${to}`, words);
    if (!links.some(([a, b]) => (a === to && b === c.id) || (a === c.id && b === to))) links.push([c.id, to]);
  }
  const at = places(ids, links), svg = sheet(1000, 620), told = h('p', { class: 'lab-told', role: 'status' }, 'Point at one to see what it leads to.'), box = h('div', { class: 'lab-whole' }, svg);
  const paths = links.map(([a, b]) => ({ a, b, el: line(svg, at.get(a), at.get(b)) })), nodes = new Map();
  const light = (id) => {
    const mates = new Set([id]);
    for (const p of paths) { const on = p.a === id || p.b === id; p.el.setAttribute('class', on ? 'on' : id ? 'off' : ''); if (on) mates.add(p.a).add(p.b); }
    for (const [k, b] of nodes) b.classList.toggle('off', !!id && !mates.has(k));
    const own = topics.find((c) => c.id === id);
    told.replaceChildren(...(own ? [h('b', {}, own.title), ' ', (own.near || []).filter(([to]) => ids.includes(to)).map(([to, words]) => `${words} (${topics.find((c) => c.id === to).title})`).join(' · ') || own.idea] : ['Point at one to see what it leads to.']));
  };
  for (const c of topics) {
    const pic = h('canvas', { 'aria-hidden': 'true' }), b = h('button', { class: `lab-node${c.seen ? ' seen' : ''}`, onclick: () => open(c.id), onpointerenter: () => light(c.id), onfocus: () => light(c.id), onpointerleave: () => light(''), onblur: () => light('') }, pic, h('span', {}, c.title));
    b.style.left = `${at.get(c.id)[0] / 10}%`;
    b.style.top = `${(at.get(c.id)[1] / 620) * 100}%`;
    nodes.set(c.id, b);
    box.append(b);
    cover(c, pic, 120, 120);
  }
  return h('div', {}, h('div', { class: 'lab-whole-room' }, box), told);
}
