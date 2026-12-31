// The hologram's page: the camera, the light, the hand that turns it, the names beside it.
import { calm } from './ease.js';
import * as T from '/three/three.module.min.js';
import { applyTheme } from './themes.js';
import { Body } from './holo-body.js';
import { shared, room, baseLook, beamLook, dots } from './holo-look.js';
import { Stage, Pace, LIGHTS, FLOOR } from './holo-stage.js';
import { hides, passing, share, sideFor, stack, staying } from './holo-signs.js';
import { Seat, clamp } from './seat.js';
import { hand } from './hand.js';
import { TIME, flow, play, swapText } from './motion.js';
import { PlanView } from './holo-plan.js';

const $ = (id) => document.getElementById(id);
const holo = $('holo'), canvas = $('space'), signs = $('signs'), lines = $('lines'), head = $('head'), tools = $('tools'), dusk = $('dusk');
const TAU = Math.PI * 2;
const LOOKS = ['real', 'light', 'blueprint'];
const WISHED_MS = 9000; // so long it turns when they ask for that, also where it stands still otherwise

let model = null, body = null, geo = { x: 0, y: 0, s: 700, w: 1000 }, bar = 92;
let front = null, lifted = 0; // the part that was brought forward, and how far it has come
const want = { apart: 0, cut: 0, zoom: 1, pitch: 0.2, light: 0, plan: 0, speed: 1, turn: true, names: true, frozen: false, look: 'real' };
const now = { apart: 0, cut: 0, zoom: 1, pitch: 0.2, yaw: 0, light: 0, plan: 0, fit: 1, base: -1, dim: 0 };
let push = 0, yawTo = null, clock = 0, born = 0, picked = null, held = null, awake = 0, writing = false, sat = 0, easing = false;

// ------------------------------------------------------------------ the stage ---
function begin() {
  try {
    return new Stage(canvas);
  } catch (e) {
    bobApi.send('holo:lost', { never: true }); // no graphics card that can do it, and none pretended
    throw e;
  }
}
const stage = begin(), renderer = stage.renderer, pace = new Pace();
const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 0.5, 30), turner = new T.Group();
scene.add(turner);
scene.environment = room(renderer);
for (const l of [LIGHTS, FLOOR]) camera.layers.enable(l);
scene.add(stage.floor);
const key = new T.DirectionalLight('#fff1de', 2.7), rim = new T.DirectionalLight('#a9c6ff', 1.7), sun = new T.PointLight('#fff0d0', 0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 9 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.014;
key.shadow.radius = 7;
rim.position.set(-3, 1.2, -3.5);
scene.add(key, key.target, rim, sun);

const base = new T.Group(), plate = new T.Mesh(new T.CircleGeometry(1, 72).rotateX(-Math.PI / 2), baseLook()), beam = new T.Mesh(new T.CylinderGeometry(0.98, 0.6, 1, 56, 1, true).translate(0, 0.5, 0), beamLook()), dust = dots({ size: [1, 90], colour: '#ffffff' }, 'dust');
plate.renderOrder = -3;
beam.renderOrder = -2;
base.add(plate, beam, dust);
for (const o of base.children) o.layers.set(LIGHTS); // the lamp that seems to carry it: only in the look of a hologram
scene.add(base);

// The case that it stands in: the model has a square in its middle, with room for the names at its sides, a title above and the buttons below.
const WIDE = 1.76, MORE = 108, UP = 50, FOOT = 62;
/** With a plan, a panel has the right of the case; the wood in the middle needs less room for names then. */
const PLANNED = 1.3, sideOf = (s) => (planner.on ? Math.round(clamp(s * 0.5, 276, 372)) : 0);
const caseOf = (s) => (planner.on ? s * PLANNED + sideOf(s) : s * WIDE);
/** @returns the side of the square for a case of this width */
const squareIn = (w) => (planner.on ? clamp(w / (PLANNED + 0.5), (w - 372) / PLANNED, (w - 276) / PLANNED) : w / WIDE);
const planner = new PlanView({
  holo, send: (m) => (stir(), bobApi.send('holo:plan', m)), stir: () => stir(), relabel: () => body && name(),
  light: (letter) => pick(letter ? body.parts.find((x) => x.p.name.startsWith(`${letter}  `) && planner.there(x.p)) || null : null),
});
const stand = new Seat({
  space: () => ({ w: innerWidth, h: innerHeight, top: bar }),
  auto() {
    const W = innerWidth, H = innerHeight, high = (H - bar - FOOT) * 0.93, s = Math.round(clamp(Math.min(high, planner.on ? squareIn(W * 0.94) : W * 0.52), 300, 900)), w = Math.round(caseOf(s)), free = H - bar - FOOT - s;
    const x = (W - w) / 2, y = bar + free * 0.6 - UP;
    return stand.inside(x, y, w, s + MORE);
  },
  high: (w) => squareIn(w) + MORE, wide: (h) => caseOf(h - MORE), get least() { return planner.on ? 660 : 380; },
});
/** Where it stands on the screen */
function lay(r = stand.rect()) {
  if (bar > 92 && r.y < bar - UP) r = stand.inside(r.x, bar - UP, r.w, r.h); // a question of Bob's hangs there, for a while
  geo.at = r;
  const s = Math.round(squareIn(r.w)), side = sideOf(s), fine_ = clamp(s / 600, 0.74, 1).toFixed(2);
  Object.assign(geo, { s, x: Math.round(r.x + (r.w - side - s) / 2), y: r.y + UP });
  if (geo.fine !== fine_) (geo.fine = fine_), holo.style.setProperty('--fine', fine_), signOf.forEach((q) => (q.high = 0)); // smaller words in a smaller case
  holo.classList.toggle('little', r.w < 640);
  // Wider than high, as there is room for wings; x is that of the square in its middle.
  const { x, y } = geo;
  geo.w = Math.round(Math.min(s * (side ? PLANNED : 1.6), innerWidth)); // next to a panel nothing may reach under it
  geo.left = Math.round(x + s / 2 - geo.w / 2);
  camera.aspect = geo.w / s;
  camera.updateProjectionMatrix();
  Object.assign(canvas.style, { left: `${geo.left}px`, top: `${y}px` });
  stage.size(geo.w, s);
  const top = y - 26;
  geo.case = { from: r.x, to: r.x + r.w - side };
  if (side) Object.assign(planner.el.style, { left: `${r.x + r.w - side - 12}px`, top: `${r.y + 48}px`, width: `${side}px`, height: `${r.h - 60}px` }), planner.edge();
  for (const el of [dusk, $('frame')]) Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  const beyond = r.w < 640 && !side ? (r.w - s) / 2 - 24 : 0; // a small case is wider than its model, and the title needs that
  Object.assign(head.style, { left: `${x - beyond}px`, width: `${s + beyond * 2}px`, top: `${top}px` });
  Object.assign(tools.style, { left: `${x + s / 2}px`, top: `${y + s - 2}px` });
  tell();
}

// Moved by the top of its case, made larger and smaller by the edges and corners of it.
const keep = () => bobApi.send('holo:kept', { kind: 'hologram', at: stand.at });
const grip = hand({
  panel: $('frame'), heads: [$('grip')], seat: stand, rect: () => geo.at,
  put: (r) => (stir(), lay(r)), hold: (how) => bobApi.send('holo:hold', how), done: keep,
});
bobApi.on('holo:hop', (p) => model && grip.hop(p));
/** Something was said about its place or size. */
function settle(wish, still = false) {
  if (!model) return;
  stir();
  stand.tell(geo.at, wish);
  lay();
  if (!still) keep();
}
bobApi.on('holo:seat', ({ n, wish, still }) => {
  const from = geo.at?.w;
  settle(wish, still);
  bobApi.send('holo:seated', { n, from, rect: geo.at, at: stand.at });
});

/** How far the model goes to each side now, as a part of half the height */
const reachNow = () => (body ? (body.rest.r + (body.wide.r - body.rest.r) * now.apart) * now.fit * now.zoom : 0.8);

let told = '';
/** What of the window takes the mouse */
function tell() {
  if (!model) return;
  // All of the case, as nobody expects to click through something that looks solid.
  const rects = [geo.at || dusk.getBoundingClientRect(), tools.getBoundingClientRect()].map((b) => ({ x: b.x, y: b.y, w: b.width ?? b.w, h: b.height ?? b.h }));
  for (const el of signs.children) if (!el.classList.contains('off')) { const r = el.getBoundingClientRect(); r.width && rects.push({ x: r.x, y: r.y, w: r.width, h: r.height }); }
  const text = JSON.stringify(rects.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v)]))));
  if (text !== told) bobApi.send('holo:rect', JSON.parse((told = text)));
}

// ------------------------------------------------------------------- the names ---
const signOf = new Map();
/** Those that are there already stay as they are, or all of them would blink with each new part. @param stay those that go on with a part that was written anew */
function name(stay = new Map()) {
  const here = new Set(body.parts), kept = new Set(stay.values());
  for (const [x, s] of signOf) {
    if (here.has(x) && !x.p.quiet) continue;
    signOf.delete(x);
    if (!kept.has(s)) s.el.remove(), s.g.remove();
  }
  for (const [x, s] of stay) signOf.set(x, s), (s.x = x);
  for (const x of body.parts) {
    if (x.p.quiet || signOf.has(x)) continue;
    const el = document.createElement('button'), note = document.createElement('p'), title = document.createElement('span');
    title.textContent = x.p.name;
    el.append(title, note);
    el.className = 'off';
    const sign = { x, el, note, side: 0, at: null, tries: 0, missed: 0, seen: false, touch: null, spot: null };
    el.onclick = () => pick(picked === sign.x ? null : sign.x, true); // its part may have been written anew since
    signs.append(el);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), line = document.createElementNS(g.namespaceURI, 'path'), dot = document.createElementNS(g.namespaceURI, 'circle');
    dot.setAttribute('r', 3);
    g.setAttribute('class', 'off');
    g.append(line, dot);
    lines.append(g);
    signOf.set(x, Object.assign(sign, { g, line, dot }));
  }
}

const FADE_MS = 280; // a little more than the names take to fade, see holo.css
const v = new T.Vector3(), ray = new T.Raycaster();
/** What a ray meets, without what has been cut away. Glass is looked through. */
function meets() {
  const hits = ray.intersectObject(body.root, true).filter(({ object: o, point }) => {
    const x = o.userData.part;
    if (!x || x.p.jet || x.p.flame) return false;
    if (x.p.whole || now.cut < 0.5) return true;
    const p = body.root.worldToLocal(point.clone()).sub(x.shift).sub(body.mid);
    if (body.model.cut === 'x') return p.x < 0.001;
    return body.model.cut === 'z' ? p.z < 0.001 : Math.abs(Math.atan2(p.x, p.z) - Math.PI / 4) > Math.PI / 4 - 0.01;
  });
  const clear = ({ object: { userData: { part: x } } }) => x.p.finish === 'glass' || x.p.air;
  return { solid: hits.find((h) => !clear(h)), glass: hits.find((h) => clear(h) && !h.object.userData.part.p.air) };
}

/** Looks where a part can be seen, a few of them each time, so that its line ends on it and not on what hides it. */
let turnOf = 0;
function lookAt() {
  const all = [...signOf];
  if (!all.length || beneath()) return;
  const [x, s] = all[turnOf++ % all.length], places = [], close = planner.spot(x); // from close by, where both can be seen
  if (x.p.shape === 'dots' || x.p.jet || x.p.four) return void ((s.seen = true), (s.touch = null));
  if (close) places.push(body.root.localToWorld(close));
  else if (s.touch) places.push(body.root.localToWorld(v.copy(s.touch).add(x.shift)).clone());
  if (!close) places.push(body.centre(x, new T.Vector3(), now.cut));
  // Somewhere else on it, another place each time
  const m = x.meshes[s.tries % x.meshes.length], at = m.geometry.attributes.position;
  s.tries++;
  for (let i = 0; i < 2 && !close; i++) {
    const q = v.fromBufferAttribute(at, Math.floor(Math.random() * at.count));
    if (m.isInstancedMesh) { const k = new T.Matrix4(); m.getMatrixAt(0, k); q.applyMatrix4(k); }
    places.push(m.localToWorld(q).clone());
  }
  for (const p of places) {
    ray.set(camera.position, p.sub(camera.position).normalize());
    const { solid, glass } = meets(), hit = x.p.finish === 'glass' ? glass : solid;
    if (hit?.object.userData.part !== x) continue;
    s.touch = body.root.worldToLocal(hit.point.clone()).sub(x.shift);
    s.seen = true;
    s.missed = 0;
    return;
  }
  if (++s.missed > 2) (s.seen = false), (s.touch = null);
}

/** Whether each name stands under its own thing: apart in a row, or going round. */
const beneath = () => !!(body.orbits || (body.row && now.apart > 0.5));
function seat(x) {
  const s = signOf.get(x);
  if (s?.touch && !beneath() && !x.p.crank && !x.p.spin) {
    const to = body.root.localToWorld(v.copy(s.touch).add(x.shift));
    s.spot = s.spot ? s.spot.lerp(to, 0.25) : to.clone();
    v.copy(s.spot);
  } else body.centre(x, v, now.cut), s && (s.spot = null);
  return onPage(v);
}
/** Where a place in the world is on the page */
const onPage = (q) => (q.project(camera), { x: geo.left + ((q.x + 1) / 2) * geo.w, y: geo.y + ((1 - q.y) / 2) * geo.s });

let lettered = 0;
function letter() {
  const t = performance.now(), step = share(t - lettered), shown = t - born > (calm() ? 100 : 1500), all = [...signOf], mid = geo.x + geo.s / 2, near = beneath();
  lettered = t;
  const many = { left: 0, right: 0 };
  for (const [, s] of all) if (s.side && !s.hid) many[s.side < 0 ? 'left' : 'right']++;
  const list = [], taken = [], out = geo.s * clamp(reachNow() * 0.5 + 0.07, 0.4, 0.78);
  for (const [x, s] of all) {
    const p = seat(x), on = x === picked, off = hides({ shown: shown && !!model, names: want.names, on, picked: !!picked, near, coming: x.late && x.hold.scale.x < 0.9, seen: s.seen, close: !!planner.joint, touch: !!s.touch });
    s.el.classList.toggle('off', off);
    s.g.classList.toggle('off', off || near);
    s.el.classList.toggle('on', on);
    s.g.classList.toggle('on', on);
    s.el.classList.toggle('near', near);
    if (s.on !== on) (s.on = on), (s.note.textContent = on ? x.p.note : ''), (s.high = 0);
    if (s.near !== near) (s.near = near), (s.high = 0);
    if (!s.high) (s.high = s.el.offsetHeight), (s.width = s.el.offsetWidth); // measured once, not in each picture
    if (off) {
      if (!s.hid) s.hid = t;
      else if (t - s.hid > FADE_MS) s.at = null, s.side = 0, s.hops = 0; // it comes back where it belongs by then
      continue;
    }
    s.hid = 0;
    if (near) {
      const px = clamp(p.x - s.width / 2, 8, innerWidth - s.width - 8), r = (Math.max(...x.p.size) || 0.2) * now.fit * now.zoom * geo.s * 0.42;
      let py = p.y + Math.min(r, geo.s * 0.2) + 7;
      for (let i = 0; i < 6; i++) {
        const hit = taken.find((q) => px < q.x + q.w && px + s.width > q.x && py < q.y + q.h && py + s.high > q.y);
        if (!hit) break;
        py = hit.y + hit.h + 2;
      }
      taken.push({ x: px, y: py, w: s.width, h: s.high });
      s.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      continue;
    }
    // To the other side only when its thing is well over there, and never across the model: it fades out here and comes up there.
    const side = p.x < mid ? -1 : 1;
    if (!s.side) (s.side = sideFor(p.x - mid, geo.s * 0.12, many)), many[s.side < 0 ? 'left' : 'right']++;
    else if (side === s.side || Math.abs(p.x - mid) < geo.s * 0.12) s.leaves = 0;
    else {
      s.leaves ||= t;
      s.el.classList.add('off');
      s.g.classList.add('off');
      if (t - s.leaves < FADE_MS) {
        if (s.at) continue; // it stays where it is until it cannot be seen any more
      } else Object.assign(s, { side, leaves: 0, at: null });
    }
    // Things at about the same height must not make their names change places all the time.
    if (s.level === undefined || Math.abs(p.y - s.level) > 26) s.level = p.y;
    list.push({ x, s, p });
  }
  // Two columns, each in the order in which their things lie from top to bottom, so that no lines cross.
  for (const side of [-1, 1]) {
    const mine = list.filter((q) => q.s.side === side).sort((a, b) => a.s.level - b.s.level);
    stack(mine.map((q) => ({ want: q.p.y, high: q.s.high })), geo.y + geo.s * 0.1, geo.y + geo.s * 0.92).forEach((y, i) => (mine[i].y = y));
    const hops = passing(mine.map((q) => ({ is: q.s.at && !q.s.leaves && !q.s.hops ? q.s.at.y : null, to: q.y })));
    for (const [i, q] of mine.entries()) {
      const { s, p } = q;
      // What has gone out to get past another name stays out until it is over there.
      if (hops.has(i) || s.hops) {
        s.hops ||= t;
        s.el.classList.add('off');
        s.g.classList.add('off');
        if (t - s.hops < FADE_MS) continue;
        Object.assign(s, { hops: 0, at: null });
      }
      const edge = side < 0 ? Math.max(14, geo.case.from + 18, mid - out - s.width) : Math.min(innerWidth - 14 - s.width, geo.case.to - 18 - s.width, mid + out); // never over the edge of the case
      s.at = s.at ? { x: s.at.x + (edge - s.at.x) * step, y: s.at.y + (q.y - s.at.y) * step } : { x: edge, y: q.y };
      s.el.style.transform = `translate(${s.at.x.toFixed(1)}px, ${s.at.y.toFixed(1)}px)`;
      const from = side < 0 ? s.at.x + s.width : s.at.x, high = s.at.y + Math.min(s.high / 2, 16), bend = from + side * -14;
      s.line.setAttribute('d', `M${from.toFixed(1)} ${high.toFixed(1)}H${bend.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
      s.dot.setAttribute('cx', p.x.toFixed(1));
      s.dot.setAttribute('cy', p.y.toFixed(1));
    }
  }
}

/** One part comes out to the front, large, and the rest steps back. @param k how much larger, 0 for as much as suits it */
let out = null; // the part that is out there, also while it goes back
function bring(x, k = 0) {
  front = x;
  if (x) (out = x), (out.by = Number(k) || 0);
  pick(x);
  yawTo = null; // it comes round to them by itself
}
const mid_ = new T.Vector3(), to_ = new T.Vector3(), here_ = new T.Vector3();
function carry(soft) {
  lifted += ((front ? 1 : 0) - lifted) * soft;
  if (!out) return;
  if (!front && lifted < 0.01) return out.hold.scale.setScalar(1), (out = null), void (lifted = 0);
  scene.updateMatrixWorld(true);
  const x = out, up = x.hold.parent, r = Math.max(0.02, x.box.getSize(to_).length() / 2) * now.fit, by = 1 + (clamp(x.by || 0.52 / r, 1.15, 5) - 1) * lifted;
  // From where its middle is now to a place between the model and whoever looks at it
  const at = x.hold.position, middle = body.root.localToWorld(mid_.copy(x.mid).add(x.shift)), goal = to_.copy(camera.position).normalize().multiplyScalar(1.35).sub(middle).multiplyScalar(lifted).add(middle);
  x.shift.add(body.root.worldToLocal(goal.clone()).sub(body.root.worldToLocal(middle.clone())));
  const origin = up.localToWorld(here_.copy(at)).sub(middle).multiplyScalar(by); // it grows round its middle
  at.copy(up.worldToLocal(goal.clone().add(origin)));
  x.hold.scale.setScalar(by);
}

/** Turns the light on one part. @param mine whether the user did it */
function pick(x, mine = false) {
  picked = x;
  if (front && front !== x) front = null;
  planner.labels(x);
  if (mine) bobApi.send('holo:pick', { id: x?.p.id || null });
  stir();
  if (!x || body.orbits || x.p.four || planner.on) return void (yawTo = null);
  // Bring it round to the front, unless it lies near the middle.
  const at = x.mid.clone().add(x.shift).sub(body.mid);
  if (Math.hypot(at.x, at.z) > body.rest.r * 0.25 && !want.cut) yawTo = now.yaw + ((((Math.atan2(-at.x, at.z) + 0.3 - now.yaw) % TAU) + TAU * 1.5) % TAU) - Math.PI;
}

// ----------------------------------------------------------------- the picture ---
const stir = () => ((awake = performance.now()), model && wake());
let last = 0, asleep = true, looked = 0;
// Even the plainest picture takes too long here. A model that turns by itself would keep the whole PC busy for one picture a
// second, so it moves only when there is a reason to, in fewer dots, and stands still in all of them after that.
let weary = false;
const thinly = (thin) => stage.thin !== thin && ((stage.thin = thin), stage.size(geo.w, geo.s));
const draw = () => stage.render(scene, camera, base.position.y, { ground: base.visible });
/** Whether the next picture would be the same as this one: held still, and arrived where it was going. */
const dimmed = () => (picked ? 1 : planner.dim);
/** Whether it goes round by itself now, see step() */
const turning = () => want.turn && !want.frozen && !picked && !calm();
/** Whether something is to be seen that changes without anybody doing anything: the light of the hologram look runs along as well. */
const lives = () => !want.frozen && (turning() || body.moves || now.light > 0.002);
const rests = (t) => (weary || !lives()) && !held && !writing && yawTo === null && Math.abs(push) < 0.01 && Math.abs(now.cut - want.cut) < 0.001 && Math.abs(dimmed() - now.dim) < 0.004 && Math.abs((front ? 1 : 0) - lifted) < 0.004
  && ['apart', 'zoom', 'pitch', 'light', 'plan'].every((k) => Math.abs(now[k] - want[k]) < 0.002) && t - awake > 2500 && t - born > 4000;
function frame(t) {
  if (asleep) return;
  if (model && rests(t)) {
    asleep = true; // whatever happens next wakes it
    if (weary) thinly(false), draw(), tidy(Math.max(14, signOf.size * 3));
    return;
  }
  requestAnimationFrame(frame);
  // Half as often when nobody touches it: it only turns slowly then.
  const busy = held || t - awake < 1500 || t - born < 3000;
  if (t - last < (weary && !held ? 180 : busy ? 12 : 30)) return;
  const dt = Math.min(0.4, (t - last) / 1000);
  // Pictures that keep coming late: draw it more simply.
  const less = t - born > 700 && !locked && !weary ? pace.next(t - last, busy ? 17 : 34) : 0;
  if (less && stage.lower(less)) lights(), lay(), known(true);
  else if (less > 1 || (less && !busy)) (weary = true), known(true); // too slow even for half as many pictures as while they are at it
  last = t;
  step(dt, t);
  thinly(weary && !locked);
  draw();
  // Where the lines end is looked for at once when it has just moved, and now and then after that: each look costs as much as the picture.
  const soon = !weary && (t - born < 5000 || t - awake < 2000);
  if (soon || t - looked > 120) (looked = t), lookAt(), soon && lookAt();
  letter();
  planner.on && planner.measure((q) => onPage(body.root.localToWorld(q)), planner.i < 0 && want.names && now.apart < 0.02 && !picked && planner.near < 0.05 && t - born > (calm() ? 100 : 1700));
}

/** The names go on to their places without a new picture, which costs next to nothing: there were too few pictures for that. */
function tidy(n) {
  if (!asleep || !model || !n) return;
  lookAt();
  letter();
  tell();
  setTimeout(tidy, 70, n - 1);
}

function step(dt, t) {
  const soft = calm() ? 1 : 1 - Math.exp(-dt * 5);
  for (const k of ['apart', 'zoom', 'pitch', 'light', 'plan']) now[k] += (want[k] - now[k]) * soft;
  now.cut += clamp(want.cut - now.cut, -dt * 1.1, dt * 1.1);
  now.dim += (dimmed() - now.dim) * soft;
  if (!want.frozen) clock += dt * want.speed;
  if (yawTo !== null) {
    now.yaw += (yawTo - now.yaw) * soft;
    if (Math.abs(yawTo - now.yaw) < 0.01) yawTo = null;
  } else if (!held) {
    now.yaw += push * dt;
    push *= Math.exp(-dt * 2.6);
    if (turning()) {
      if (body.model.still || want.cut) now.yaw += Math.cos(t / 3400) * dt * 0.1 * want.speed;
      else if (!body.orbits) now.yaw += ((dt * TAU) / (body.model.spin || 34)) * want.speed;
      else now.yaw += dt * 0.03;
    }
  }
  body.place(clock, now.apart, calm() || writing ? Infinity : (t - born) / 1000 - 0.12);
  if (planner.place(dt, now.apart, calm())) awake = t;
  canvas.classList.toggle('closeup', !!planner.joint);
  // As large as fits, at rest and apart
  // From above, what is high comes nearer to the eye and shows its whole width: it must not run through its title.
  const above = clamp((Math.abs(now.pitch) - 0.45) / 0.7, 0, 1);
  const size = (r) => {
    const half = (r.high - r.low) / 2, at = 0.9 / Math.max(r.r / (body.orbits ? 1.45 : 1.3), half * 1.09 * Math.cos(now.pitch) + r.r * Math.sin(Math.abs(now.pitch)) * (body.orbits ? 0.8 : 0.62)); // what is tall leaves room for two lines of text above it
    return at + (Math.min(at, 4.8 / (4.75 * r.r * (body.orbits ? 0.9 : 1) + 0.82 * half)) - at) * above;
  };
  // The measures of a plan need room of their own.
  const a = body.rest, b = body.wide, fit = (size(a) + (size(b) - size(a)) * now.apart) * (planner.on ? 0.87 : 1), midY = ((a.high + a.low) / 2) * (1 - now.apart) + ((b.high + b.low) / 2) * now.apart, low = a.low * (1 - now.apart) + b.low * now.apart;
  // While it grows, and until it has the size that it will have
  if (writing) easing = true;
  else if (Math.abs(fit - now.fit) < fit * 0.004) easing = false;
  now.fit = sat && easing ? now.fit + (fit - now.fit) * soft : fit;
  sat = 1;
  const f = now.fit;
  body.root.scale.setScalar(f);
  body.root.position.set(-body.mid.x * f, -midY * f, -body.mid.z * f);
  turner.rotation.y = now.yaw;
  turner.position.y = body.model.hover ? Math.sin(t / 1300) * 0.03 : 0;
  // What can stand stands on the glass; the rest floats over it.
  now.base += (clamp((low - midY) * f - (body.stands && now.apart < 0.02 ? 0 : 0.09), -1.12, -0.2) - now.base) * (now.base === -1 ? 1 : soft);
  base.position.y = now.base;
  const wide = clamp(a.r * f * 0.72, 0.42, 0.72);
  base.scale.set(wide, 1, wide);
  plate.scale.setScalar(1.12);
  // To a joint of a plan: what is seen gets larger, and its place comes to the middle.
  const near = planner.near;
  turner.position.x = turner.position.z = 0;
  if (near) turner.position.sub(v.copy(planner.at).sub(body.mid).setY(planner.at.y - midY).multiplyScalar(f * near).applyAxisAngle(camera.up, now.yaw));
  camera.zoom = 1 + (2.05 / Math.max(0.05, (planner.wide || 1) * f) - 1) * near;
  if (near || camera.wasNear) camera.updateProjectionMatrix();
  camera.wasNear = near;
  base.visible = now.zoom < 2.4 && near < 0.12;
  plate.visible = beam.visible = dust.visible = now.light > 0.01;
  stage.floor.material.uniforms.uRim.value = body.orbits ? 0 : 1;
  stage.floor.material.uniforms.uSize.value = clamp(a.r * f * 1.12, 0.62, 1.06);
  camera.position.set(0, Math.sin(now.pitch), Math.cos(now.pitch)).multiplyScalar(4.75 / now.zoom).add(v.set(0, -0.03, 0));
  camera.up.set(0, 1, 0);
  camera.lookAt(0, -0.03, 0);
  body.face(camera);
  carry(soft);
  key.position.set(1.9, 3.1, 2.6).applyAxisAngle(new T.Vector3(1, 0, 0), 0);
  if (body.model.sunlight) turner.localToWorld(key.position.set(4.4, 0.25, 0));
  shared.uTime.value = t / 1000;
  shared.uReveal.value = calm() || !body.solo ? 2 : ((t - born) / 1500) * 1.15;
  shared.uCut.value = now.cut * now.cut * (3 - 2 * now.cut);
  shared.uHolo.value = now.light;
  shared.uPlan.value = now.plan;
  shared.uDim.value = now.dim;
  scene.updateMatrixWorld(true);
  shared.uRoot.value.copy(body.root.matrixWorld).invert();
  body.light({ picked, lit: picked ? null : (x) => planner.lit(x), cut: now.cut, revealed: shared.uReveal.value > 1.1 && now.light < 0.5 });
  body.edges(now.plan);
  for (const x of body.parts) if (x.late) {
    const k = clamp((t - x.born) / 420, 0, 1);
    x.hold.scale.setScalar(k < 1 ? Math.max(0.001, 1 - (1 - k) ** 3 * Math.cos(k * 5)) : 1);
    if (k === 1) x.late = false;
  }
  const s = renderer.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan((camera.fov * Math.PI) / 360));
  scene.traverseVisible((o) => o.isPoints && (o.material.uniforms.uScale.value = s));
}

function wake() {
  if (!asleep) return;
  asleep = false;
  last = performance.now() - 16;
  requestAnimationFrame(frame);
}

// --------------------------------------------------------------------- the hand ---
/** Which part is under the pointer */
function under(e) {
  ray.setFromCamera(new T.Vector2(((e.clientX - geo.left) / geo.w) * 2 - 1, 1 - ((e.clientY - geo.y) / geo.s) * 2), camera);
  const { solid, glass } = meets(), hit = (solid || glass)?.object.userData.part;
  if (!hit) return null;
  // A nameless piece belongs to the one with a name that is like it: the second piston is a piston, too.
  if (!hit.p.quiet || planner.on) return hit.p.fix ? null : hit;
  if (hit.parent && !hit.parent.p.quiet) return hit.parent;
  const like = body.parts.filter((x) => !x.p.quiet && x.p.shape === hit.p.shape && x.p.colour === hit.p.colour && String(x.p.size) === String(hit.p.size));
  return like[0] || null;
}

canvas.addEventListener('pointerdown', (e) => {
  held = { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp, move: e.button === 2 || e.shiftKey };
  if (!held.move && want.turn) (want.turn = false), press(); // touched, it is theirs: it stays as they leave it until they want it to turn again
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('held');
  bobApi.send('holo:hold', held.move ? 'move' : true);
  push = 0;
  yawTo = null;
  stir();
});
canvas.addEventListener('pointermove', (e) => {
  stir();
  if (!held) return void canvas.classList.toggle('part', !!under(e));
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  held.far += Math.hypot(dx, dy);
  if (held.move) {
    lay(stand.take(stand.inside(geo.at.x + dx, geo.at.y + dy, geo.at.w, geo.at.h)));
  } else {
    const k = 3.4 / geo.s;
    now.yaw += dx * k;
    push = (dx * k) / Math.max(0.008, (e.timeStamp - held.at) / 1000);
    want.pitch = now.pitch = clamp(now.pitch + dy * k, -0.6, 1.5);
  }
  Object.assign(held, { x: e.clientX, y: e.clientY, at: e.timeStamp });
});
const drop = (e) => {
  if (!held) return;
  if (held.far < 5 && !held.move && e.type === 'pointerup') pick(((x) => (x === picked ? null : x))(under(e)), true);
  if (held.move) keep();
  if (e.timeStamp - held.at > 80) push = 0;
  push = clamp(push, -6, 6);
  held = null;
  canvas.classList.remove('held');
  bobApi.send('holo:hold', false);
};
canvas.addEventListener('pointerup', drop);
canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('dblclick', () => act({ do: 'reset' }));
canvas.addEventListener('wheel', (e) => (stir(), (want.zoom = clamp(want.zoom * Math.exp(-e.deltaY * 0.0012), 0.5, 3.2))), { passive: true });
document.addEventListener('mouseleave', () => held || bobApi.send('holo:out'));
tools.addEventListener('click', (e) => {
  const what = e.target.closest('button')?.dataset.do;
  if (what) bobApi.send('holo:act', { name: what });
});

// ------------------------------------------------------------- what he is told ---
function press() {
  if (!tools.animate || holo.hidden) return pressed();
  flow(tools, pressed, { within: holo }); // its bar is as wide as its words, which are others when it is apart
}
function pressed() {
  const set = (what, on) => tools.querySelector(`[data-do=${what}]`).setAttribute('aria-pressed', String(!!on));
  set('apart', want.apart);
  set('open', want.cut);
  set('spin', want.turn && !want.frozen);
  set('names', want.names);
  const show = (what, on) => (tools.querySelector(`[data-do=${what}]`).hidden = !on);
  show('apart', body?.canPart && !writing && planner.i < 0);
  show('open', model?.opens && !writing);
  show('tour', !writing && body?.parts.some((x) => x.p.note));
  const t = tools.querySelector('[data-do=apart] span');
  swapText(t, want.apart ? 'Put together' : 'Take apart');
}

/** How far it has to turn for the cut to be seen */
const opened = () => ({ z: 0.32, x: -1.2 })[model.cut] ?? -0.62;

function act(m) {
  if (!body) return;
  stir();
  const { value } = m;
  switch (m.do) {
    case 'apart': want.apart = clamp(Number(value), 0, 1.6); break;
    case 'open':
      if (want.cut !== (value ? 1 : 0)) for (const [x, s] of signOf) if (!x.p.whole) (s.touch = null), (s.seen = false), (s.missed = 0); // what a line pointed at may be gone now
      want.cut = value ? 1 : 0;
      // Turn the opening to the front.
      if (value) yawTo = now.yaw + (((opened() - now.yaw) % TAU) + TAU * 1.5) % TAU - Math.PI;
      break;
    case 'turn': want.turn = !!value; want.frozen = false; push = 0; if (value) awake += WISHED_MS; break;
    case 'freeze': want.frozen = !!value; push = 0; break;
    case 'speed': want.speed = clamp(want.speed * value, 0.1, 12); want.frozen = false; awake += WISHED_MS; break;
    case 'zoom': want.zoom = value === 0 ? 1 : clamp(want.zoom * value, 0.5, 3.2); break;
    case 'around': yawTo = now.yaw + (value * Math.PI) / 180; break;
    case 'view': want.pitch = { top: 1.45, below: -0.55, side: 0.02, front: 0.12 }[value] ?? (model.tilt ?? 0.2); if (value === 'front') yawTo = Math.round(now.yaw / TAU) * TAU; break;
    case 'names': want.names = !!value; break;
    case 'look': want.look = LOOKS.includes(value) ? value : 'real'; want.light = want.look === 'light' ? 1 : 0; want.plan = want.look === 'blueprint' ? 1 : 0; break;
    case 'place': settle({ place: String(value) }); break;
    case 'size': settle(value ? { k: Number(value) } : { usual: true }); break;
    case 'front': bring(value ? body.byId.get(value) || null : null, m.k); break;
    case 'pick': pick(value ? body.byId.get(value) || null : null); break;
    case 'reset': Object.assign(want, { zoom: 1, pitch: model.tilt ?? 0.2, speed: 1, frozen: false }); pick(null); break;
  }
  press();
}

/** What stands there now stays as a picture for a moment and fades over what comes. @param all with its names and their lines */
function parting(all) {
  if (!body || holo.hidden || calm() || holo.querySelector('.ghost') || !(getComputedStyle(holo).opacity > 0.05)) return;
  const g = document.createElement('div'), p = document.createElement('canvas'), k = Math.min(1, 1200 / canvas.width); // it is only seen while it fades
  Object.assign(p, { width: Math.round(canvas.width * k), height: Math.round(canvas.height * k) });
  p.style.cssText = `position:absolute;left:${canvas.style.left};top:${canvas.style.top};width:${canvas.clientWidth}px;height:${canvas.clientHeight}px`;
  try {
    draw();
    p.getContext('2d').drawImage(canvas, 0, 0, p.width, p.height);
  } catch { return; } // then the next one is simply there
  g.className = 'ghost';
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.append(p);
  if (all) for (const el of [lines, signs]) g.append(el.cloneNode(true)); // after those in the page, whose ids they share: nobody finds these
  head.before(g);
  play(g, [{ opacity: 1 }, { opacity: 0 }], { time: TIME.move, curve: 'linear' }).then(() => g.remove());
}

function show(m) {
  parting(true);
  body?.free();
  const before = model?.id === m.id;
  model = m;
  body = new Body(m);
  turner.add(body.root);
  planner.show(m, body);
  writing = !!m.writing;
  Object.assign(want, { apart: 0, cut: m.open ? 1 : 0, zoom: 1, pitch: m.tilt ?? 0.2, speed: 1, turn: true, frozen: false });
  Object.assign(now, { apart: 0, cut: 0, zoom: calm() ? 1 : 0.86, pitch: (m.tilt ?? 0.2) + (calm() ? 0 : 0.25), base: -1, yaw: (m.turn ?? 0) + (before || calm() ? 0 : -1.2) });
  yawTo = m.open ? opened() : before ? null : m.turn ?? 0;
  shared.uCutWay.value = { z: 1, x: 2 }[m.cut] || 0;
  shared.uCut.value = 0;
  sat = 0;
  picked = front = out = null;
  lifted = 0;
  easing = false;
  if (holo.hidden) stand.at = m.seat || null; // where they had put the last one; one that takes the place of another stands where that stood
  lights();
  swapText($('name'), m.title);
  swapText($('about'), m.about || '');
  born = performance.now();
  weary &&= stage.soft; // a graphics card may have had much to do just then, and gets another chance
  pace.clear();
  stir();
  name();
  holo.hidden = false;
  lay();
  press();
  wake();
  requestAnimationFrame(() => holo.classList.add('on'));
}

/** The same thing, written better: it takes the place of the old one as it stands and turns, without a new entrance. */
function swap(m) {
  if (!body || !model) return show(m);
  parting(false);
  body.free();
  model = m;
  body = new Body(m);
  turner.add(body.root);
  planner.show(m, body, true);
  writing = false;
  easing = true;
  picked = front = out = null;
  lifted = 0;
  // It is as they had it: as far apart, cut open or not.
  want.apart = body.canPart ? m.keep?.apart ?? 0 : 0;
  const was = want.cut;
  want.cut = m.keep?.open ?? (m.open ? 1 : 0);
  if (want.cut && !was) yawTo = toward(opened());
  lay();
  shared.uCutWay.value = { z: 1, x: 2 }[m.cut] || 0;
  lights();
  if ($('name').textContent !== m.title) $('name').textContent = m.title;
  $('about').textContent = m.about || '';
  // What was added at a side is turned to where one sees it.
  const [new_] = (m.fresh || []).map((id) => body.byId.get(id)).filter(Boolean), off = new_ && !want.cut && !body.orbits && new_.mid.clone().sub(body.mid);
  if (off && Math.hypot(off.x, off.z) > body.rest.r * 0.4) yawTo = toward(Math.atan2(-off.x, off.z) + 0.3);
  // What has been added comes up where it belongs, and nothing else moves.
  if (!calm()) for (const id of m.fresh || []) { const x = body.byId.get(id); if (x) (x.late = true), (x.born = performance.now() + 60); }
  stir();
  name(staying(signOf, body.parts));
  press();
}

/** The Sun of a model is its light; else a lamp above it. */
function lights() {
  const m = model;
  const star = body.parts.find((x) => x.p.shine);
  sun.intensity = star ? 3.4 : 0;
  key.intensity = star ? 0.25 : m.sunlight ? 3.4 : 2.7;
  rim.intensity = star || m.sunlight ? 0.12 : 1.7;
  key.castShadow = !star && !m.sunlight && stage.grade > 0;
  scene.environmentIntensity = star ? 0.1 : m.sunlight ? 0.07 : 0.72;
}

/** Another part of what is just being built */
function more({ part, done, model: whole }) {
  if (!body) return;
  if (part) {
    const x = body.add(part);
    x.late = !calm();
    body.measure();
    born = Math.min(born, performance.now() - 1400);
  }
  if (done) {
    writing = false;
    Object.assign(model, whole);
    $('about').textContent = model.about || '';
  }
  name();
  press();
  stir();
}

function gone() {
  if (!model) return;
  model = null;
  if (!calm()) want.zoom *= 0.88; // it draws back while it fades, as it came forward
  holo.classList.remove('on');
  setTimeout(() => {
    if (model) return;
    asleep = true;
    holo.hidden = true;
    body?.free();
    body = null;
    signs.replaceChildren();
    lines.replaceChildren();
    signOf.clear();
    told = '';
    bobApi.send('holo:gone');
  }, calm() ? 0 : TIME.scene * 0.7 + 30); // as long as holo.css takes
}

/** A picture of it, on nothing, twice as fine. With its names if they are on. */
async function shoot({ job }) {
  try {
    const { s, w } = geo, px = 1600, pw = Math.round((px * w) / s);
    stage.size(pw, px, 1, false);
    // As it will be when it has come to rest
    for (const k of ['apart', 'zoom', 'pitch', 'light', 'plan', 'cut']) now[k] = want[k];
    step(0, performance.now());
    stage.render(scene, camera, base.position.y, { ground: base.visible });
    const W = Math.max(pw, Math.round(px * 1.5)), out = new OffscreenCanvas(W, px), g = out.getContext('2d'), k = px / s, ox = (W - px) / 2; // where the square begins
    const back = g.createRadialGradient(W / 2, px * 0.45, 0, W / 2, px * 0.5, W * 0.62);
    back.addColorStop(0, '#1a2140');
    back.addColorStop(1, '#080a15');
    g.fillStyle = back;
    g.fillRect(0, 0, W, px);
    g.drawImage(canvas, (W - pw) / 2, 0);
    stage.size(w, s);
    stage.render(scene, camera, base.position.y, { ground: base.visible });
    letter();
    g.textBaseline = 'middle';
    if (want.names) for (const [x, q] of signOf) {
      if (q.el.classList.contains('off')) continue;
      const r = q.el.getBoundingClientRect(), near = q.el.classList.contains('near'), X = clamp((r.x - geo.x) * k + ox, 20, W - 20), Y = (r.y - geo.y) * k;
      if (!near) {
        const p = seat(x), side = q.side < 0 ? X + r.width * k : X;
        g.strokeStyle = 'rgba(255,255,255,0.6)';
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(side, Y + (r.height * k) / 2);
        g.lineTo((p.x - geo.x) * k + ox, (p.y - geo.y) * k);
        g.stroke();
      }
      g.fillStyle = 'rgba(13,16,30,0.86)';
      g.beginPath();
      g.roundRect(X, Y, r.width * k, r.height * k, 26);
      g.fill();
      g.fillStyle = '#f3f5fb';
      g.font = `600 ${(near ? 12.5 : 14) * k}px Onest`;
      g.fillText(x.p.name, X + (near ? 8 : 12) * k, Y + Math.min(r.height * k, 32 * k) / 2);
    }
    g.fillStyle = '#ffffff';
    g.font = '720 54px Onest';
    g.fillText(model.title, 56, 74);
    const data = new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
    bobApi.send('holo:made', { job, data });
  } catch (e) {
    bobApi.send('holo:made', { job, error: e.message });
  }
}

/** The model as a file: as it is at rest, whole and together, whatever they are doing with it. @param how see holo-export.js */
async function solid({ job, kind, ...how }) {
  try {
    if (!body) throw new Error('there is no hologram');
    const { pieces, stl, glb } = await import('./holo-export.js');
    body.place(0, 0, Infinity);
    for (const x of body.parts) x.hold.scale.setScalar(1); // one that is out at the front is up to five times as large, and a new one has only begun to grow
    const list = pieces(body);
    stir();
    bobApi.send('holo:made', { job, data: kind === 'stl' ? stl(list, how) : glb(list, how, model.title) });
  } catch (e) {
    bobApi.send('holo:made', { job, error: e.message });
  }
}

bobApi.on('settings', (s) => {
  const t = applyTheme(s.accent, s.look);
  shared.uTint.value.set(t.a).lerp(new T.Color('#ffffff'), 0.12);
  stir();
});
bobApi.on('holo:show', show);
bobApi.on('holo:swap', swap);
bobApi.on('holo:more', more);
bobApi.on('holo:do', act);
bobApi.on('holo:close', gone);
bobApi.on('holo:shoot', shoot);
bobApi.on('holo:solid', solid);
bobApi.on('holo:plan', (m) => {
  if (!body || !planner.on) return;
  if (picked) pick(null);
  const was = planner.joint;
  Object.assign(want, { apart: 0, cut: 0, ...(planner.near || was ? { zoom: 1 } : {}) });
  planner.go(m);
  for (const s of signOf.values()) Object.assign(s, { touch: null, spot: null, seen: false, missed: 0 }); // seen from elsewhere, another place of it is in sight
  if (planner.joint) (want.pitch = planner.view.pitch), (yawTo = toward(planner.view.yaw));
  else if (was) (want.pitch = model.tilt ?? 0.2), (yawTo = toward(model.turn ?? 0));
  else if (Number.isFinite(m.turn)) yawTo = toward(m.turn); // a step that is seen better from another side
  press();
});
/** The way to an angle that is the shorter one */
const toward = (a) => now.yaw + ((((a - now.yaw) % TAU) + TAU * 1.5) % TAU) - Math.PI;
/** How much this PC can draw, so that it need not stumble again at each start. After two weeks it is tried anew: it may just have been busy. */
function known(now_) {
  try {
    if (now_) return localStorage.setItem('holo-grade', JSON.stringify({ name: stage.name, grade: stage.grade, weary: weary && stage.soft, at: Date.now() })); // a graphics card may just have had much to do
    const was = JSON.parse(localStorage.getItem('holo-grade') || 'null');
    if (was?.name === stage.name && Date.now() - was.at < 14 * 864e5) (stage.grade = Math.min(stage.grade, clamp(Number(was.grade) || 0, 0, 3))), (weary = was.weary === true);
  } catch {} // without it, it is only found out again
}
known();
/** For a film or a picture: always as fine as it can be. */
let locked = false;
bobApi.on('holo:grade', (g) => ((locked = g !== null), g === null || (stage.grade = clamp(Number(g), 0, 3)), model && (lights(), lay(), stir())));
bobApi.on('holo:room', ({ top }) => ((bar = Math.max(92, top || 0)), model && (lay(), stir())));
addEventListener('resize', () => model && (lay(), stir()));
document.fonts?.addEventListener('loadingdone', () => signOf.forEach((s) => (s.high = 0)));
setInterval(() => asleep || tell(), 400);
canvas.addEventListener('webglcontextlost', () => bobApi.send('holo:lost'));
bobApi.send('holo:ready');
