// A small hologram in a picture of an explanation: it builds itself up where its drawing stood, turns, and can be turned.
// From its parts thin lines lead to their names beside it. It is the same model as the large ones (holo.js), without
// their case and buttons. canvas-lift.js loads this only when a scene has one, and the drawing stays where there is no
// graphics card for it. One is drawn at a time: what leaves the board keeps its last picture.
import * as T from '/three/three.module.min.js';
import { Body } from './holo-body.js';
import { shared, room, spot } from './holo-look.js';

const NS = 'http://www.w3.org/2000/svg', TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FRAME = 1000 / 40, LASTS = 100000, SWAY = 0.55; // so often, for so long after somebody last touched it, and so far to each side when its parts have names
const FAR = 4.75, VIEW = 26;
const kept = new Map(); // the last few bodies: going back to a scene must not build it again
let set = null, live = null, waits = 0;

/** Lamps, camera and the one renderer, made with the first model and given back some time after the last. */
function begin() {
  if (set) return set;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(VIEW, 1, 0.5, 30), turner = new T.Group();
  scene.environment = room(renderer);
  const key = new T.DirectionalLight('#fff4e6', 2.5), rim = new T.DirectionalLight('#9fc0ff', 1.3), sun = new T.PointLight('#fff0d0', 0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 9 });
  Object.assign(key.shadow, { bias: -0.0006, normalBias: 0.012, radius: 5 });
  rim.position.set(-3, 1.2, -3.5);
  const floor = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: spot(), color: '#0b1226', transparent: true, opacity: 0.4, depthWrite: false }));
  floor.renderOrder = -5;
  scene.add(turner, key, key.target, rim, sun, floor);
  return (set = { renderer, scene, camera, turner, key, sun, floor });
}
function end() {
  if (!set || live) return;
  kept.forEach((b) => b.free());
  kept.clear();
  set.renderer.dispose();
  set.renderer.forceContextLoss();
  set = null;
}

class Small {
  /** @param g the group of the picture with the drawing in it  @param o { w, h, model, names: [{ id, item, to: [x, y], colour }] }  @param calm no motion wanted */
  constructor(g, { w, h, model, names = [], paper = '#ffffff', cut = false }, calm) {
    names = names.map((n) => ({ ...n })); // the scene itself is compared with the next one, so nothing may hang on it
    Object.assign(this, { g, w, h, model, names, calm, still: [...g.children], yaw: cut ? (model.cut === 'z' ? 0.32 : -0.62) : model.turn || 0, // what is open faces whoever looks
      pitch: clamp(model.tilt ?? 0.2, 0.08, 0.6), push: 0, clock: 0, open: 0, wantOpen: cut ? 1 : 0, lit: null, last: 0 });
    const s = begin(), key = JSON.stringify(model);
    s.renderer.getContext(); // throws here when it was lost
    this.body = kept.get(key) || new Body(model);
    kept.delete(key);
    kept.set(key, this.body);
    this.drawn = 0;
    for (const [k, b] of kept) if (kept.size > 3 && k !== key) b.free(), kept.delete(k);
    this.yaw0 = this.yaw;
    const box = document.createElementNS(NS, 'foreignObject');
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h })) box.setAttribute(k, v);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'small-holo';
    this.canvas.style.cssText = `display:block;width:${w}px;height:${h}px;touch-action:none;cursor:grab`;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', `${model.title}, a model. The arrow keys turn it.`);
    this.pen = this.canvas.getContext('2d');
    box.append(this.canvas);
    this.wires = document.createElementNS(NS, 'g');
    this.wires.classList.add('wires');
    for (const n of names) {
      const line = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle');
      line.style.cssText = `fill:none;stroke:${n.colour};stroke-width:1.6px;stroke-linecap:round`;
      dot.style.cssText = `r:4.5px;fill:${n.colour};stroke:${paper};stroke-width:2px`;
      this.wires.append(line, dot);
      Object.assign(n, { line, dot, part: this.body.find(n.id) });
    }
    g.append(box, this.wires);
    this.hands();
    live = this;
    this.born = this.woken = performance.now();
    const fade = (n, frames, o) => (calm ? null : n.animate(frames, { fill: 'both', easing: 'ease', ...o }));
    // The drawing goes as the model builds itself up in its place.
    this.still.forEach((n) => (calm ? (n.style.opacity = 0) : fade(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 420 })));
    fade(this.wires, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 900 });
    this.go();
  }

  hands() {
    let at = null, moved = 0;
    const c = this.canvas, woke = () => ((this.woken = performance.now()), (this.drawn = Math.min(this.drawn, 1)), this.go());
    c.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.stopPropagation(); // else the board would be moved
      c.setPointerCapture(e.pointerId);
      c.style.cursor = 'grabbing';
      at = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      moved = this.push = 0;
      this.own = true;
    });
    c.addEventListener('pointermove', (e) => {
      if (!at) return;
      const k = 0.0075, dx = (e.clientX - at.x) * k, dt = Math.max(1, e.timeStamp - at.t) / 1000;
      this.yaw += dx;
      this.pitch = clamp(this.pitch + (e.clientY - at.y) * k * 0.7, -0.5, 1.25);
      this.push = clamp(dx / dt, -5, 5);
      moved += Math.abs(e.clientX - at.x) + Math.abs(e.clientY - at.y);
      at = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      woke();
    });
    const up = (e) => {
      if (!at) return;
      if (this.calm || e.timeStamp - at.t > 90) this.push = 0; // it was held still before it was let go
      at = null;
      c.style.cursor = 'grab';
      woke();
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('click', (e) => moved > 5 && e.stopPropagation());
    c.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      this.own = true;
      this.yaw += by[0];
      this.pitch = clamp(this.pitch + by[1], -0.5, 1.25);
      woke();
    });
    this.held = () => !!at;
  }

  /** What is spoken of glows, and the rest steps back. @param ids of items on the board */
  light(ids) {
    const n = this.names.find((q) => ids.includes(q.item));
    if (this.lit === (n || null)) return;
    this.lit = n || null;
    this.woken = performance.now();
    this.drawn = Math.min(this.drawn, 1);
    this.go();
  }

  go() {
    if (this.on || live !== this) return;
    this.on = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  frame(t) {
    this.on = false;
    if (live !== this) return;
    if (!this.canvas.isConnected) return this.leave();
    const dt = Math.min(0.1, (t - this.last) / 1000), settled = this.shown > 1.1 && this.open === this.wantOpen;
    if (t - this.last < FRAME - 4) return (this.on = true), void requestAnimationFrame((q) => this.frame(q));
    this.last = t;
    try {
      this.draw(dt, t);
    } catch (e) {
      console.warn('The small hologram stopped', e.message);
      return this.leave(true);
    }
    // With less motion it stands still once it is there; else it rests when nobody has looked after it for a while.
    if (this.calm ? this.drawn > 14 && settled && !this.held() : t - this.woken > LASTS) return;
    this.on = true;
    requestAnimationFrame((q) => this.frame(q));
  }

  draw(dt, t) {
    const { renderer, scene, camera, turner, key, sun, floor } = set, { body, model, w, h } = this;
    if (turner.children[0] !== body.root) turner.clear().add(body.root);
    // As sharp as it is seen, but never more than a graphics chip in a processor likes.
    const m = this.canvas.getScreenCTM?.() || this.wires.getScreenCTM(), k = Math.min(2.4, 1500 / Math.max(w, h), (m ? Math.hypot(m.a, m.b) : 1) * Math.max(1.5, Math.min(2, devicePixelRatio || 1))), W = Math.round((w * k) / 8) * 8, H = Math.round((W * h) / w);
    if (Math.abs(this.canvas.width - W) > 16 || !this.drawn) (this.canvas.width = W), (this.canvas.height = H);
    const cw = this.canvas.width, ch = this.canvas.height, size = renderer.getSize(new T.Vector2());
    if (size.x !== cw || size.y !== ch) renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    if (!this.calm) {
      this.clock += dt;
      this.yaw += this.push * dt;
      this.push *= Math.exp(-dt * 2.6);
      if (Math.abs(this.push) < 0.01) this.push = 0;
      if (!this.held()) {
        // With names beside it, it turns to and fro, so that its lines do not run through one another.
        if ((this.names.length || this.wantOpen) && !this.own) this.yaw = this.yaw0 + Math.sin(this.clock / 2.6) * (this.wantOpen ? SWAY / 2 : SWAY);
        else if (!this.lit && !this.push) this.yaw += body.orbits ? dt * 0.03 : (dt * TAU) / (model.spin || 30);
      }
    }
    body.place(this.clock, 0);
    const a = body.rest, half = (a.high - a.low) / 2, wide = Math.min(1.2, camera.aspect);
    const f = Math.min((1.04 * wide) / a.r, 0.88 / Math.max(0.01, half * Math.cos(this.pitch) + a.r * Math.sin(Math.abs(this.pitch)) * (body.orbits ? 0.8 : 0.6)));
    body.root.scale.setScalar(f);
    body.root.position.set(-body.mid.x * f, (-(a.high + a.low) / 2) * f + 0.05, -body.mid.z * f);
    turner.rotation.y = this.yaw;
    turner.position.y = model.hover && !this.calm ? Math.sin(t / 1300) * 0.03 : 0;
    const night = !!(model.sunlight || body.orbits || model.hover);
    floor.visible = !night;
    floor.position.y = 0.05 - half * f - 0.03;
    floor.scale.set(a.r * f * 1.2, 1, a.r * f * 0.8); // flat enough to end inside the picture
    camera.position.set(0, Math.sin(this.pitch) * FAR, Math.cos(this.pitch) * FAR);
    camera.lookAt(0, 0, 0);
    body.face(camera);
    key.position.set(1.9, 3.1, 2.6);
    if (model.sunlight) turner.localToWorld(key.position.set(4.4, 0.25, 0));
    sun.intensity = 0;
    const age = (t - this.born) / 1300;
    this.shown = this.calm ? 2 : age * 1.15;
    // First it is seen whole, then it opens.
    if (this.shown > 1.15) this.open += clamp(this.wantOpen - this.open, -1, this.calm ? 1 : dt * 0.9);
    const cut = this.open * this.open * (3 - 2 * this.open);
    Object.assign(shared.uLow, { value: body.box.min.y }), Object.assign(shared.uHigh, { value: body.box.max.y });
    shared.uCutWay.value = model.cut === 'z' ? 1 : 0;
    for (const [n, v] of Object.entries({ uTime: this.calm ? 1 : t / 1000, uReveal: this.shown, uCut: cut, uHolo: 0, uPlan: 0 })) shared[n].value = v;
    this.dim = (this.dim || 0) + ((this.lit ? 1 : 0) - (this.dim || 0)) * (this.calm ? 1 : 1 - Math.exp(-dt * 6));
    shared.uDim.value = this.dim * 0.8;
    scene.updateMatrixWorld(true);
    shared.uRoot.value.copy(body.root.matrixWorld).invert();
    body.light({ picked: this.lit?.part || null, cut, revealed: this.shown > 1.1 });
    body.edges(0);
    const dot = ch / (2 * Math.tan((VIEW * Math.PI) / 360));
    scene.traverseVisible((o) => o.isPoints && (o.material.uniforms.uScale.value = dot));
    renderer.render(scene, camera);
    this.pen.clearRect(0, 0, cw, ch);
    this.pen.drawImage(renderer.domElement, 0, 0);
    this.drawn += 1;
    this.join();
  }

  /** The thin lines from the parts to their names */
  join() {
    const { camera } = set, p = new T.Vector3(), mid = new T.Vector3();
    set.turner.getWorldPosition(mid);
    for (const n of this.names) {
      if (!n.part) continue;
      this.body.centre(n.part, p, this.open);
      const near = p.distanceTo(camera.position) <= mid.distanceTo(camera.position) + 0.12;
      p.project(camera);
      const x = ((p.x + 1) / 2) * this.w, y = ((1 - p.y) / 2) * this.h, [tx, ty] = n.to, bend = tx - Math.min(46, Math.max(16, (tx - x) * 0.25)), on = this.lit === n;
      n.line.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${bend.toFixed(1)} ${ty.toFixed(1)}H${tx.toFixed(1)}`);
      n.dot.setAttribute('cx', x.toFixed(1));
      n.dot.setAttribute('cy', y.toFixed(1));
      const o = this.lit && !on ? 0.16 : near ? 0.8 : 0.34;
      n.line.style.opacity = o * (on ? 1.2 : 0.75);
      n.dot.style.opacity = o * 1.2;
    }
  }

  /** @param broken it cannot be drawn: the drawing takes its place again */
  leave(broken) {
    if (broken) {
      this.still.forEach((n) => (n.getAnimations().forEach((q) => q.cancel()), (n.style.opacity = '')));
      this.canvas.parentNode?.remove();
      this.wires.remove();
    }
    if (live === this) live = null;
    clearTimeout(waits);
    waits = setTimeout(end, 20000);
  }
}

/** @returns the small hologram in its place, or null when this PC cannot show one */
export function hang(g, spec, calm) {
  try {
    clearTimeout(waits);
    return new Small(g, spec, calm);
  } catch (e) {
    console.warn('No small hologram here:', e.message);
    return null;
  }
}
