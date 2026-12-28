// The plan beside a hologram: what is built comes together step by step, with the measures of the finished thing, the joints
// from close by, and a panel with the steps, the pieces, how to saw them and what to buy. ../main/buildplan/scene.js makes it.
import * as T from '/three/three.module.min.js';

const NS = 'http://www.w3.org/2000/svg', COME = 0.7, GO = 0.22;
const ease = (x) => 1 - (1 - x) ** 3, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TABS = [['steps', 'Build'], ['pieces', 'Pieces'], ['sawing', 'Sawing'], ['buy', 'To buy']];
const ICONS = {
  back: 'M14.5 6 8.5 12l6 6', next: 'm9.5 6 6 6-6 6', near: 'M10.8 5a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 10.8 5zM15 15l4.5 4.5M10.8 8.4v4.8M8.4 10.8h4.8', print: 'M7.5 9V4.5h9V9M7.5 16.5H5V9.8h14v6.7h-2.5M7.5 13.8h9v5.7h-9z',
  pdf: 'M6.5 4.5h7l4 4v11h-11zM13.5 4.5v4h4M9.3 15.2h5.4M9.3 12.2h5.4', solid: 'M12 4 5 8v8l7 4 7-4V8zM5 8l7 4 7-4M12 12v8',
};
/** An element. @param more its class, or its properties  @param children text or elements */
function el(tag, more = {}, ...children) {
  const e = document.createElement(tag), { data, ...rest } = typeof more === 'string' ? { className: more } : more;
  Object.assign(e, rest);
  Object.assign(e.dataset, data);
  e.append(...children.filter((c) => c || c === 0));
  return e;
}
const icon = (name) => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s; };
const button = (cls, name, text, does, more = {}) => el('button', { className: cls, onclick: does, ...more }, name && name !== 'next' && icon(name), text && el('span', {}, text), name === 'next' && icon(name));

export class PlanView {
  /** @param o { holo: where the panel goes, send(what), stir() when something moves, relabel() when other parts have a name now, light(letter) } */
  constructor(o) {
    Object.assign(this, o);
    this.el = el('aside', { id: 'plan', hidden: true });
    this.dims = document.createElementNS(NS, 'svg');
    this.dims.id = 'dims';
    this.dims.setAttribute('aria-hidden', 'true');
    this.holo.append(this.dims, this.el);
    this.plan = null;
    this.tab = 'steps';
    this.near = 0; // how far the eye has gone to the joint
    this.at = new T.Vector3();
  }

  get on() {
    return !!this.plan;
  }
  get i() {
    return this.plan?.i ?? -1;
  }

  /** @param again it is the same plan with other measures: nothing comes in anew */
  show(model, body, again = false) {
    const was = this.plan;
    this.plan = model.plan || null;
    this.body = body;
    this.by = model.by || 1; // mm for each step of the model
    this.el.hidden = this.dims.hidden = !this.plan;
    this.holo.classList.toggle('planned', this.on);
    if (!this.on) return;
    if (!again || !was) (this.tab = 'steps'), (this.near = 0);
    this.joint = null;
    this.since = 0;
    this.states(true);
    this.labels();
    this.draw(true);
  }

  /** Main says which step it is now. */
  go({ i, joint = null, tab }) {
    if (!this.on) return;
    const moved = i !== undefined && i !== this.plan.i;
    if (i !== undefined) this.plan.i = i;
    if (joint !== null && joint !== undefined) this.aim(this.plan.steps[this.i]?.joints.find((j) => j.k === joint) || null);
    else this.joint = null;
    this.tab = tab || 'steps';
    this.states();
    this.labels();
    this.draw(moved);
    this.stir();
  }

  // ------------------------------------------------------------- what stands there ---
  /** Whether a part is there at this step */
  there(p) {
    if (this.joint) return p.id === this.joint.a || p.id === this.joint.b || (p.fix && p.step === this.i && p.joints.includes(this.joint.k));
    return this.i < 0 || p.step <= this.i;
  }
  /** What comes in, one after the other, and the screws last */
  states(at_once = false) {
    const now = performance.now() / 1000;
    let n = 0, last = 0;
    for (const x of this.body.parts) {
      const goal = this.there(x.p) ? 1 : 0;
      x.k ??= at_once ? goal : 1;
      if (at_once) x.k = goal;
      if (x.goal === goal && !at_once) continue;
      x.goal = goal;
      if (goal && x.k < 1 && !x.p.fix) (x.due = now + 0.08 + Math.min(n++ * 0.11, 0.9)), (last = Math.max(last, x.due));
    }
    for (const x of this.body.parts) if (x.p.fix && x.goal && x.k < 1) x.due = Math.max(last + COME * 0.8, now + 0.1);
    for (const x of this.body.parts) if (x.p.fix) this.only(x, this.joint?.k);
  }
  /** Of the screws of this step only those of one joint, or all of them */
  only(x, k) {
    const m = x.meshes[0], one = new T.Matrix4(), none = new T.Matrix4().makeScale(0, 0, 0);
    if (!m?.isInstancedMesh || x.shown === k) return;
    x.all ||= Array.from({ length: m.count }, (_, i) => (m.getMatrixAt(i, one), one.clone()));
    x.all.forEach((q, i) => m.setMatrixAt(i, k === undefined || x.p.joints[i] === k ? q : none));
    m.instanceMatrix.needsUpdate = true;
    x.shown = k;
  }

  /** Puts each part where it is in this moment. After Body.place. @returns whether something moves still */
  place(dt, apart, calm) {
    if (!this.on) return false;
    const now = performance.now() / 1000, size = 1.15;
    let moves = false;
    // The joint is put together before one's eyes, again and again.
    const beat = this.joint && !calm ? ((now - this.since) % 5.2) : 9, open = this.joint && !calm ? 1 - ease(clamp((beat - 0.5) / 0.9, 0, 1)) : 0, drive = calm ? 1 : ease(clamp((beat - 1.5) / 1.1, 0, 1));
    for (const x of this.body.parts) {
      const { p, hold } = x;
      if (x.k < x.goal) { if (now >= (x.due || 0)) x.k = calm ? 1 : Math.min(1, x.k + dt / COME); moves = true; }
      else if (x.k > x.goal) (x.k = calm || this.joint ? 0 : Math.max(0, x.k - dt / GO)), (moves = true);
      hold.visible = x.k > 0.001 && !(p.fix && (apart > 0.02 || (this.i < 0 && !this.joint)));
      const far = 1 - ease(x.k);
      if (far > 0.0001) hold.position.add(new T.Vector3(...p.from).multiplyScalar(far * (p.fix ? p.long * 1.7 : size))), hold.scale.setScalar(Math.max(0.001, Math.min(1, x.k * 5))), (x.came = true);
      else if (x.came && !x.entering) hold.scale.setScalar(1), (x.came = false);
      if (this.joint) {
        moves = true;
        const dir = this.dir;
        if (p.fix) hold.position.addScaledVector(this.way, -(1 - drive) * p.long * 1.6).addScaledVector(dir, -open * this.gap);
        else if (p.id === this.joint.a) hold.position.addScaledVector(dir, -open * this.gap);
      }
    }
    const goal = this.joint ? 1 : 0, was = this.near;
    this.near = calm ? goal : this.near + (goal - this.near) * (1 - Math.exp(-dt * 5.5));
    if (Math.abs(goal - this.near) < 0.002) this.near = goal;
    return moves || was !== this.near;
  }
  /** Turns to a joint. */
  aim(joint) {
    this.joint = joint;
    if (!joint) return;
    this.since = performance.now() / 1000;
    this.at.set(...joint.at);
    const fix = this.body.parts.find((x) => x.p.fix && x.p.step === this.i && x.p.joints.includes(joint.k)), a = this.body.byId.get(joint.a), b = this.body.byId.get(joint.b);
    this.dir = new T.Vector3(...joint.n);
    this.way = new T.Vector3(...(fix ? fix.p.from.map((v) => -v) : joint.n));
    // The end of the joint that is nearest to whoever looks, as in the middle of a long board there is nothing to be seen
    if (fix) { const i = fix.p.joints.lastIndexOf(joint.k), first = fix.p.joints.indexOf(joint.k), q = [first, i].map((n) => new T.Vector3(...fix.p.places[n].slice(0, 3))).sort((u, v) => v.z - u.z || v.x - u.x)[0]; this.at.lerp(q, 0.8); }
    this.gap = fix ? fix.p.long * 1.5 : 0;
const mm = 1 / this.by, less = Math.min(...[a, b].map((x) => x.box.getSize(new T.Vector3()).toArray().sort((u, v) => u - v)[1]));
    this.wide = clamp(Math.max(230 * mm, less * 1.5, this.gap * 3.4), 0.26, 1.9); // how much is to be seen, in steps of the model
    // From where both can be seen: the side that the screws go in at, and what lies behind it
    const [x, y, z] = joint.look, right = joint.at[0] > 0.02 ? 1 : -1, az = Math.abs(y) > 0.5 ? right * 0.8 : Math.abs(x) > 0.5 ? Math.sign(x) * 0.72 : z > 0 ? right * 0.95 : right * 2.2;
    this.view = { yaw: -az, pitch: y > 0.5 ? 0.62 : y < -0.5 ? -0.34 : 0.34 };
  }

  /** Where the name of a part of the joint points to, or null @returns a place in the model */
  spot(x) {
    const { joint, wide } = this, one = joint && (x.p.id === joint.a ? 1 : x.p.id === joint.b ? -1 : 0);
    if (!one) return null;
    const at = this.at.clone().addScaledVector(this.dir, -one * wide * 0.3).add(new T.Vector3(0, one * wide * 0.12 * (Math.abs(this.dir.y) > 0.5 ? 0 : 1), 0)), { min, max } = x.box, soft = (k) => Math.min((max[k] - min[k]) * 0.3, wide * 0.05);
    for (const k of ['x', 'y', 'z']) at[k] = clamp(at[k], min[k] + soft(k), max[k] - soft(k));
    return at.add(x.shift);
  }

  // ----------------------------------------------------------------- names and measures ---
  /** One name for each kind of piece that is new in this step */
  labels(picked = null) {
    if (!this.on) return;
    const had = new Set();
    for (const x of this.body.parts) {
      const mine = !x.p.fix && (x === picked || (this.i >= 0 && !picked && (this.joint ? x.p.id === this.joint.a || x.p.id === this.joint.b : x.p.step === this.i)));
      x.p.quiet = !mine || (had.has(x.p.name) && x !== picked);
      if (!x.p.quiet) had.add(x.p.name);
    }
    this.relabel();
  }
  /** Which parts have the light: those of this step */
  lit(x) {
    return this.on && this.i >= 0 && !this.joint && x.p.step === this.i;
  }
  get dim() {
    return this.on && this.i > 0 && !this.joint && this.tab === 'steps' ? 0.42 : 0;
  }

  /** The measures of the finished thing, along the edges that one sees. @param to(vector in the model) => { x, y } on the page */
  measure(to, shown) {
    const { dims } = this;
    dims.classList.toggle('off', !shown);
    if (!shown || !this.on) return;
    const [min, max] = this.plan.box.map((q) => new T.Vector3(...q)), at = (x, y, z) => to(new T.Vector3(x, y, z)), low = min.y, X = [min.x, max.x], Z = [min.z, max.z], all = X.flatMap((x) => Z.map((z) => ({ x, z, p: at(x, low, z) })));
    const mid = to(new T.Vector3((X[0] + X[1]) / 2, low, (Z[0] + Z[1]) / 2)), front = all.reduce((a, b) => (b.p.y > a.p.y ? b : a)), side = all.reduce((a, b) => (b.p.x < a.p.x ? b : a)); // the corner that is nearest, and the one furthest to the left
    const lines = [
      [front.p, at(front.x === X[0] ? X[1] : X[0], low, front.z), 0], [side.p, at(side.x, max.y, side.z), 1], [front.p, at(front.x, low, front.z === Z[0] ? Z[1] : Z[0]), 2],
    ];
    // What reaches beyond the body, as a roof does, must not lie under the line for its height.
    const b = this.body.box, edge = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => at(n & 1 ? b.max.x : b.min.x, n & 2 ? b.max.y : b.min.y, n & 4 ? b.max.z : b.min.z).x));
    if (!this.marks) this.marks = lines.map(() => { const g = document.createElementNS(NS, 'g'), a = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'text'); g.append(a, t); dims.append(g); return { g, a, t }; });
    lines.forEach(([a, b, i], n) => {
      const { g, a: path, t } = this.marks[n], dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy) || 1;
      let nx = -dy / long, ny = dx / long;
      if ((i === 1 ? nx : ny * 4 + nx * Math.sign((a.x + b.x) / 2 - mid.x)) * (i === 1 ? 1 : -1) > 0) (nx = -nx), (ny = -ny); // away from the thing
      const off = i === 1 ? Math.max(26, a.x - edge + 20) : 26, p = { x: a.x + nx * off, y: a.y + ny * off }, q = { x: b.x + nx * off, y: b.y + ny * off }, text = this.plan.dims[i], room = text.length * 8.2 + 14, ux = dx / long, uy = dy / long, c = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, gap = long > room + 24 ? (Math.abs(ux) * room + Math.abs(uy) * 24) / 2 : 0, f = (v) => v.toFixed(1), tick = (o) => `M${f(o.x + nx * 5)} ${f(o.y + ny * 5)}L${f(o.x - nx * 5)} ${f(o.y - ny * 5)}`;
      g.classList.toggle('off', long < 14);
      path.setAttribute('d', `${tick(p)}${tick(q)}M${f(p.x)} ${f(p.y)}L${f(c.x - ux * gap)} ${f(c.y - uy * gap)}M${f(c.x + ux * gap)} ${f(c.y + uy * gap)}L${f(q.x)} ${f(q.y)}`);
      const push = gap ? 0 : 16;
      t.setAttribute('x', f(c.x + nx * push));
      t.setAttribute('y', f(c.y + ny * push + 5));
      if (t.textContent !== text) t.textContent = text;
    });
  }

  // ------------------------------------------------------------------------- the panel ---
  draw(fresh = false) {
    const { plan, i, tab, joint } = this, tabs = el('nav', { role: 'tablist' }, ...TABS.map(([id, name]) => el('button', { role: 'tab', ariaSelected: String(tab === id), onclick: () => { this.tab = id; this.light(null); this.draw(true); this.stir(); } }, name)));
    const page = el('div', `page ${tab}`), foot = el('footer'), send = (what, more = {}) => this.send({ do: what, ...more });
    const paper = () => el('div', 'paper', button('quiet', 'print', 'Print', () => send('print')), button('quiet', 'pdf', 'Save as PDF', () => send('pdf')), button('quiet', 'solid', '3D file', () => send('solid')));
    if (tab === 'pieces') {
      page.append(el('p', 'say', `${plan.count} pieces. Each letter stands on the drawing, too.`), el('ul', 'list', ...plan.pieces.map((p) => el('li', { tabIndex: 0, onpointerenter: () => this.light(p.letter), onpointerleave: () => this.light(null), onfocus: () => this.light(p.letter), onblur: () => this.light(null) }, el('b', 'letter', p.letter), el('span', {}, el('strong', {}, `${p.n > 1 ? `${p.n} × ` : ''}${p.name}`), el('small', {}, p.size), p.note && el('small', {}, p.note))))));
      foot.append(paper());
    } else if (tab === 'sawing') {
      page.append(el('p', 'say', plan.waste), ...plan.boards.map((b) => { const box = el('div', 'board', el('small', {}, b.text)), pic = el('div', { className: 'pic', innerHTML: b.svg }); pic.style.width = `${(b.long * 100).toFixed(1)}%`; const s = pic.firstElementChild; s.removeAttribute('width'); s.removeAttribute('height'); box.append(pic); return box; }));
      foot.append(paper());
    } else if (tab === 'buy') {
      page.append(el('h3', {}, 'Wood'), el('ul', 'plain', ...plan.boards.map((b) => el('li', {}, b.text))), el('h3', {}, 'And'), el('ul', 'plain', ...plan.hardware.map((t) => el('li', {}, t))), el('h3', {}, 'Tools'), el('ul', 'plain', ...plan.tools.map((t) => el('li', {}, t))), el('h3', {}, 'Mind this'), ...[...plan.safety, ...plan.notes].map((t) => el('p', 'say', t)));
      foot.append(paper());
    } else if (i < 0) {
      const step = (axis, by, name) => el('button', { className: 'nudge', ariaLabel: `${name} ${by < 0 ? 'less' : 'more'}`, onclick: () => send('size', { axis, by }) }, by < 0 ? '−' : '+');
      page.append(el('h2', {}, plan.asks || 'How large?'), el('div', 'sizes', ...plan.sizes.map((s) => el('div', {}, el('span', {}, s.name), s.set && step(s.axis, -1, s.name), el('b', {}, s.text), s.set && step(s.axis, 1, s.name))), plan.shelves ? el('div', {}, el('span', {}, 'Shelves'), step('shelves', -1, 'Shelves'), el('b', {}, String(plan.shelves)), step('shelves', 1, 'Shelves')) : null));
      if (plan.woods.length > 1) page.append(el('h2', {}, 'Which wood?'), el('div', 'woods', ...plan.woods.map((w) => el('button', { ariaPressed: String(w.id === plan.wood), onclick: () => send('wood', { value: w.id }) }, w.name[0].toUpperCase() + w.name.slice(1)))));
      page.append(el('div', 'units', ...[['cm', 'Centimetres'], ['in', 'Inches']].map(([id, name]) => el('button', { ariaPressed: String(plan.kind === id), onclick: () => send('unit', { value: id }) }, name))));
      foot.append(button('main', 'next', 'Start building', () => send('next')), el('small', {}, `${plan.steps.length} steps, ${plan.count} pieces`));
    } else if (joint) {
      const st = plan.steps[i], k = st.joints.indexOf(joint);
      page.append(el('small', 'where', `Step ${i + 1}, from close by`), el('h2', {}, joint.says[0]), el('p', {}, joint.says[1]));
      foot.append(el('div', 'pair', button('quiet', 'back', 'Whole step', () => send('step', { i })), st.joints.length > 1 && button('quiet', 'next', 'Next joint', () => send('joint', { k: st.joints[(k + 1) % st.joints.length].k }))));
    } else {
      const st = plan.steps[i], last = i === plan.steps.length - 1;
      page.append(el('div', 'dots', ...plan.steps.map((s, n) => el('button', { ariaLabel: `Step ${n + 1}: ${s.title}`, title: s.title, className: n < i ? 'done' : n === i ? 'now' : '', onclick: () => send('step', { i: n }) }))), el('small', 'where', `Step ${i + 1} of ${plan.steps.length}`), el('h2', {}, st.title), el('p', {}, st.text));
      if (st.pieces.length) page.append(el('div', 'chips', ...st.pieces.map(({ letter, n }) => { const p = plan.pieces.find((q) => q.letter === letter); return el('div', {}, el('b', 'letter', letter), el('span', {}, el('strong', {}, `${n > 1 ? `${n} × ` : ''}${p.name}`), el('small', {}, p.size))); })));
      if (st.how) page.append(el('p', 'how', st.how));
      if (st.joints.length) page.append(button('look', 'near', st.joints.length > 1 ? 'See the joints' : 'See the joint', () => send('joint', { k: st.joints[0].k })));
      foot.append(el('div', 'pair', button('quiet', 'back', 'Back', () => send('back')), button('main', last ? '' : 'next', last ? 'Finished' : 'Next', () => send('next'))));
    }
    if (fresh) page.classList.add('fresh');
    const top = !fresh && this.el.querySelector('.page')?.scrollTop, held = document.activeElement?.closest?.('#plan') && [...this.el.querySelectorAll('button')].indexOf(document.activeElement);
    this.el.replaceChildren(tabs, page, foot);
    if (top) page.scrollTop = top;
    if (held > -1) this.el.querySelectorAll('button')[held]?.focus(); // the keyboard stays where it was
    this.edge();
    page.onscroll = () => this.edge();
  }
  /** Whether there is more below */
  edge() {
    const p = this.el.querySelector('.page');
    p?.classList.toggle('more', p.scrollHeight - p.scrollTop - p.clientHeight > 6);
  }
}
