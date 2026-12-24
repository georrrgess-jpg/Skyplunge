// The model itself: its parts as things in space, how they move, come apart and open.
import * as T from '/three/three.module.min.js';
import { shapeOf, turnOf, curveOf } from './holo-shapes.js';
import { material, dress, shared, ringLook, swirlLook, lensLook, jetLook, dots, spot } from './holo-look.js';

const TAU = Math.PI * 2, AXIS = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) };
const keyOf = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const SOLID_BALL = new Set(['ball', 'shell', 'dots']);

/** The shadow of something in four dimensions */
function tesseract(p) {
  const corners = Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].map((k) => (i >> k) & 1 ? 1 : -1)), edges = [];
  for (let a = 0; a < 16; a++) for (let k = 0; k < 4; k++) if (!((a >> k) & 1)) edges.push([a, a | (1 << k)]);
  const g = new T.Group(), look = (s) => dress(new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#8fb8ff', emissiveIntensity: 0.05, roughness: 0.3, side: T.DoubleSide }), { ...p, whole: true, finish: s });
  const rods = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 1, 10), look('shiny'), edges.length), balls = new T.InstancedMesh(new T.SphereGeometry(0.1, 20, 14), look('shiny'), 16);
  g.add(rods, balls);
  const m = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), c = new T.Color(), near = new T.Color('#ffb52e'), far = new T.Color('#2b3cff');
  g.userData.step = (t) => {
    const a = t * 0.42, b = t * 0.27, at = corners.map(([x, y, z, w]) => {
      const x2 = x * Math.cos(a) - w * Math.sin(a), w2 = x * Math.sin(a) + w * Math.cos(a), y2 = y * Math.cos(b) - z * Math.sin(b), z2 = y * Math.sin(b) + z * Math.cos(b), k = 3.1 / (3.1 - w2);
      return Object.assign(new T.Vector3(x2, y2, z2).multiplyScalar(k * 0.92), { w: w2 });
    });
    at.forEach((v, i) => (balls.setMatrixAt(i, m.compose(v, q.identity(), one.setScalar(0.75 + 0.3 * (v.w + 1)))), balls.setColorAt(i, c.lerpColors(far, near, (v.w + 1.42) / 2.84))));
    edges.forEach(([i, j], k) => {
      const d = at[j].clone().sub(at[i]), l = d.length(), thick = 0.8 + 0.3 * (at[i].w + at[j].w) / 2;
      rods.setMatrixAt(k, m.compose(at[i].clone().add(at[j]).multiplyScalar(0.5), q.setFromUnitVectors(AXIS.y, d.normalize()), one.set(thick, l, thick)));
      rods.setColorAt(k, c.lerpColors(far, near, (at[i].w + at[j].w + 2.84) / 5.68));
    });
    for (const x of [rods, balls]) (x.instanceMatrix.needsUpdate = true), (x.instanceColor.needsUpdate = true);
  };
  g.userData.step(0.6);
  return g;
}

export class Body {
  /** @param model { parts, beat?, ... } as made by the main process */
  constructor(model) {
    this.model = model;
    this.root = new T.Group();
    this.parts = [];
    this.byId = new Map();
    this.apart = 0;
    this.wires = [];
    this.wired = 0; // how many of the parts have their lines already
    for (const p of model.parts) this.add(p);
    this.measure();
  }

  find(name) {
    return this.byId.get(name) || this.parts.find((x) => keyOf(x.p.name) === keyOf(name));
  }

  add(p) {
    p = { ...p, at: p.at || [0, 0, 0], turn: p.turn || [0, 0, 0] };
    const hold = new T.Group(), lean = new T.Group(), spin = new T.Group(), one = { p, hold, lean, spin, meshes: [], mats: [], born: performance.now(), burst: new T.Vector3(), shift: new T.Vector3() };
    // In a plane of their own, which leans: electrons on their ring
    const out = p.plane && p.at;
    if (out) p.at = [0, 0, 0];
    hold.position.set(...p.at);
    // Copies around an axis go around the middle of the model, or of the part that they are on, unless the part says otherwise.
    const own = p.lift || p.flatfan || p.plane, round = p.copies?.axis;
    if (!round || own) lean.setRotationFromEuler(turnOf(p.turn));
    hold.add(lean);
    lean.add(spin);
    const parent = p.in && this.find(p.in);
    one.parent = parent || null;
    (parent ? (SOLID_BALL.has(parent.p.shape) ? parent.lean : parent.spin) : this.root).add(hold);
    this.fill(one, own, round, out);
    if (p.orbit) {
      one.sun = this.find(p.orbit.of) || null;
      const from = one.sun ? new T.Vector3(...one.sun.p.at) : new T.Vector3(), d = new T.Vector3(...p.at).sub(from);
      one.far = p.orbit.r || Math.hypot(d.x, d.z) || 2;
      one.start = d.lengthSq() > 0.001 && !p.orbit.r ? Math.atan2(-d.z, d.x) : this.parts.length * 2.4;
      const n = 128, way = new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({ length: n }, (_, i) => new T.Vector3(Math.cos((i / n) * TAU) * one.far, 0, Math.sin((i / n) * TAU) * one.far))), new T.LineBasicMaterial({ color: '#8fb4ff', transparent: true, opacity: one.sun?.p.orbit ? 0.16 : 0.3, depthWrite: false }));
      way.raycast = () => {};
      if (one.sun) one.sun.hold.add(way);
      else (way.position.y = p.at[1]), this.root.add(way);
    }
    this.parts.push(one);
    this.byId.set(p.id, one);
    return one;
  }

  /** What there is to see of a part */
  fill(one, own, round, out) {
    let { p } = one;
    const { spin } = one, put = (o) => ((o.userData.part = one), spin.add(o), one.meshes.push(o), o);
    if (p.four) {
      const g = tesseract(p);
      g.children.forEach((m) => ((m.userData.part = one), one.meshes.push(m), one.mats.push(m.material)));
      one.step = g.userData.step;
      return void spin.add(g);
    }
    if (p.shape === 'dots') {
      const m = put(dots(p, p.smoke ? 'smoke' : p.fountain ? 'fountain' : 'still'));
      m.raycast = () => {};
      return;
    }
    if (p.rings || p.swirl) {
      const [from, to] = p.rings || p.swirl, m = put(new T.Mesh(new T.RingGeometry(from, to, 160, 1).rotateX(-Math.PI / 2), (p.rings ? ringLook : swirlLook)(from, to)));
      m.renderOrder = 3;
      return;
    }
    if (p.faces) {
      const r = p.size[0], m = put(new T.Mesh(new T.RingGeometry(r * 0.8, r * 1.5, 96, 3), lensLook(r)));
      m.renderOrder = 2; // behind the near half of what goes round it
      return;
    }
    if (p.jet || p.flame) {
      const m = put(new T.Mesh(new T.ConeGeometry(p.size[0], p.size[1], 40, 1, true), jetLook(p.colour, p.flame)));
      if (!p.flame) m.scale.y = -1; // it widens outwards
      m.renderOrder = 4;
      return;
    }
    const big = Math.max(0.05, ...(p.points ? p.points.flat().map(Math.abs) : p.size.slice(0, 3)));
    if (p.points && p.shape === 'path' && p.bead) p = one.p = { ...p, size: [p.size[0] ?? 0.02], soft: 0.3 };
    const g = shapeOf(p), mat = material({ ...p, grain: 5 / big });
    if (out) g.translate(...out);
    if (p.lift) g.translate(0, p.lift, 0);
    if (p.squash) g.scale(...p.squash);
    if (p.flat) g.scale(1, p.flat, 1);
    if (p.phase) g.rotateY((p.phase * Math.PI) / 180);
    if (p.air) mat.depthWrite = false;
    one.mats.push(mat);
    const n = p.copies?.n || 1;
    if (n > 1) {
      const m = put(new T.InstancedMesh(g, mat, n)), at = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), one3 = new T.Vector3(1, 1, 1);
      if (round && !own) {
        // Seen from the middle: the place and the lean of the first, taken round.
        const lean = new T.Matrix4().compose(one.hold.position.clone(), new T.Quaternion().setFromEuler(turnOf(p.turn)), one3);
        one.hold.position.set(0, 0, 0);
        for (let i = 0; i < n; i++) m.setMatrixAt(i, at.makeRotationAxis(AXIS[round], (i / n) * TAU).multiply(lean));
        one.ring = true;
      } else for (let i = 0; i < n; i++) m.setMatrixAt(i, round ? at.makeRotationAxis(AXIS[round], (i / n) * TAU) : at.compose(v.set(...p.copies.step).multiplyScalar(i), q, one3));
      m.computeBoundingSphere();
      m.computeBoundingBox();
    } else put(new T.Mesh(g, mat));
    for (const m of one.meshes) {
      m.castShadow = !['glass', 'glow'].includes(p.finish) && !p.air && !p.void && p.skin !== 'sun';
      m.receiveShadow = p.finish !== 'glow' && !p.void;
      if (p.finish === 'glass' || p.air) m.renderOrder = 2;
    }
    if (p.shine || p.pulse || p.void) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: spot(), color: p.shine ? '#ff9a3c' : p.void ? '#ff8a3a' : p.colour, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: p.void ? 0.35 : 0.8 }));
      s.scale.setScalar(p.size[0] * (p.void ? 7 : p.shine ? 4.6 : 5));
      s.raycast = () => {};
      s.renderOrder = -1;
      spin.add(s);
      one.halo = s;
    }
    if (p.bead) {
      one.curve = curveOf(p.points);
      one.bead = put(new T.Mesh(new T.SphereGeometry(p.bead, 22, 16), material({ ...p, shape: 'ball', soft: undefined, flow: 0 })));
      one.mats.push(one.bead.material);
    }
  }

  /** How large it is at rest, and where each part goes when the thing is taken apart */
  measure() {
    const { root } = this, box = new T.Box3(), v = new T.Vector3();
    for (const x of this.parts) x.shift.set(0, 0, 0), (x.hold.scale.setScalar(1));
    this.place(0, 0);
    const kept = [root.parent, root.position.clone(), root.quaternion.clone(), root.scale.clone()];
    kept[0]?.remove(root);
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    root.scale.setScalar(1);
    root.updateMatrixWorld(true);
    for (const x of this.parts) {
      x.box = new T.Box3();
      for (const m of x.meshes) if (m !== x.bead) x.box.expandByObject(m, false);
      if (x.p.four) x.box.set(new T.Vector3(-2.3, -2.3, -2.3), new T.Vector3(2.3, 2.3, 2.3)); // as far as it ever reaches, about
      if (x.p.smoke) x.box.expandByVector(v.setScalar(-x.p.size[0] * 0.2));
      x.mid = x.box.getCenter(new T.Vector3());
      if (x.p.shape === 'path' && x.p.points && !x.parent) x.mid = curveOf(x.p.points).getPoint(0.5).add(v.set(...x.p.at));
      if (x.p.shape === 'blob' && !x.parent && x.p.points) x.mid = x.p.points.reduce((a, b) => a.add(v.set(b[0] || 0, b[1] || 0, b[2] || 0)), new T.Vector3()).divideScalar(x.p.points.length).add(v.set(...x.p.at));
      if (x.p.orbit) {
        const s = x.box.getSize(new T.Vector3()).x / 2, c = x.sun ? x.sun.mid : v.set(0, 0, 0).clone(), far = x.far + s;
        for (const k of [-1, 1]) box.expandByPoint(new T.Vector3(c.x + far * k, x.mid.y + s * k, c.z + far * k * 0.999));
      } else if (!x.box.isEmpty()) box.union(x.box);
    }
    if (box.isEmpty()) box.set(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1));
    this.box = box;
    this.mid = box.getCenter(new T.Vector3());
    const orbits = this.parts.some((x) => x.p.orbit);
    this.orbits = orbits;
    if (orbits) this.mid.set(0, 0, 0);
    // How far it reaches to the side as it turns, and up and down
    const reach = (boxes) => {
      let r = 0, low = Infinity, high = -Infinity;
      for (const b of boxes) {
        if (b.isEmpty()) continue;
        r = Math.max(r, ...[b.min.x, b.max.x].flatMap((x) => [b.min.z, b.max.z].map((z) => Math.hypot(x - this.mid.x, z - this.mid.z))));
        low = Math.min(low, b.min.y);
        high = Math.max(high, b.max.y);
      }
      return { r, low, high };
    };
    const real = this.parts.filter((x) => !x.p.jet && !x.p.flame), size = box.getSize(new T.Vector3()).length() / 2;
    // The corners of a box reach further than what is round inside it.
    const soft = (x) => (['ball', 'shell', 'ring', 'disc', 'tube', 'cone', 'turned', 'dots', 'blob', 'pipe', 'dome', 'gear'].includes(x.p.shape) && !x.p.orbit ? 0.8 : 1);
    this.rest = reach([box]);
    this.rest.r = Math.max(0.01, ...real.map((x) => (x.p.orbit ? (x.sun?.p.orbit ? 0 : x.far + (x.p.size[0] || 0) * 1.5) : reach([x.box]).r * soft(x))));
    // The way out: as the model says, or away from the middle. Those that lie inside each other are laid out in a row.
    const nested = this.parts.filter((x) => !x.p.burst && !x.p.stays && !x.parent && !x.p.orbit && x.mid.distanceTo(this.mid) < size * 0.06 && !x.p.quiet).sort((a, b) => a.box.getSize(v).x - b.box.getSize(new T.Vector3()).x);
    this.parts.forEach((x) => (x.nest = null));
    if (nested.length > 1) nested.forEach((x, i) => (x.nest = { i, r: i ? (Math.max(...x.p.size) + Math.max(...nested[i - 1].p.size)) / 2 : Math.max(...x.p.size) * 0.5 }));
    let along = 0;
    const row = nested.length > 1 ? nested.map((x, i) => { const s = x.box.getSize(new T.Vector3()).x; along += i ? s / 2 : 0; const at = along; along += s / 2 + size * 0.12; return at; }) : [];
    for (const x of this.parts) {
      x.burst.set(0, 0, 0);
      if (x.p.stays || x.p.orbit) continue;
      if (x.p.burst) x.burst.set(...x.p.burst);
      else if (nested.length > 1 && nested.includes(x)) x.burst.set(row[nested.indexOf(x)] - (along - size * 0.12) / 2 + (nested[0].box.getSize(v).x / 4), 0, 0);
      else if (!x.parent && !orbits) x.burst.copy(x.mid).sub(this.mid).multiplyScalar(0.85);
    }
    const away = this.parts.filter((x) => !x.p.orbit).map((x) => x.box.clone().translate(this.shiftOf(x, 1)));
    this.wide = away.length ? reach(away) : this.rest;
    if (nested.length > 1) this.wide.r *= 0.86;
    if (orbits) this.wide = this.rest;
    this.row = nested.length > 1;
    this.canPart = this.parts.some((x) => x.burst.lengthSq() > 0.0001);
    shared.uLow.value = box.min.y;
    shared.uHigh.value = box.max.y;
    root.position.copy(kept[1]);
    root.quaternion.copy(kept[2]);
    root.scale.copy(kept[3]);
    kept[0]?.add(root);
  }

  /** A part goes along with the one that it is on. */
  shiftOf(x, k) {
    const v = x.burst.clone().multiplyScalar(k);
    for (let up = x.parent; up; up = up.parent) v.addScaledVector(up.burst, k);
    return v;
  }

  /** @param t the model's own time  @param k how far it is apart, 0 to 1 */
  place(t, k) {
    const beat = this.model.beat ? (() => { const f = (t / this.model.beat) % 1; return Math.exp(-(((f - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((f - 0.34) / 0.07) ** 2)); })() : 0;
    for (const x of this.parts) {
      const { p, hold, spin } = x, at = x.ring ? [0, 0, 0] : p.at;
      hold.position.set(...at).addScaledVector(x.burst, k);
      x.shift.copy(this.shiftOf(x, k));
      if (p.orbit) {
        const a = x.start + (t / p.orbit.secs) * TAU, c = x.sun ? x.sun.hold.position : hold.position.set(0, 0, 0);
        hold.position.set(c.x + Math.cos(a) * x.far, c.y + (x.sun ? 0 : p.at[1]), c.z - Math.sin(a) * x.far);
      }
      if (p.spin) spin.quaternion.setFromAxisAngle(AXIS[p.spin.axis], (t / p.spin.secs) * TAU);
      if (x.step) x.step(t);
      if (x.bead) x.bead.position.copy(x.curve.getPoint(0.5 - 0.5 * Math.cos((t / p.flow) * Math.PI)));
      if (p.pulse && x.halo) x.halo.material.opacity = 0.6 + 0.3 * Math.sin(t * p.pulse);
      if (p.sway) spin.rotation.y = Math.sin(t * 2.2) * 0.28;
      if (beat && p.shape === 'blob') spin.scale.setScalar(1 - beat * 0.055);
      if (p.crank) this.crank(x, t, k);
    }
  }

  /** Turns what always faces whoever looks */
  face(camera) {
    for (const { p, spin } of this.parts) if (p.faces) spin.quaternion.copy(spin.parent.getWorldQuaternion(new T.Quaternion()).invert()).multiply(camera.quaternion);
  }

  /** The round and round of a crankshaft, and what hangs on it */
  crank(x, t, k) {
    const { r, long, phase, secs, part, turn } = x.p.crank, a = (t / secs + phase) * TAU, y = Math.cos(a) * r, z = Math.sin(a) * r, axle = -1.6, top = axle + y + Math.sqrt(long * long - z * z), h = x.hold.position;
    if (part === 'piston') h.y = top + x.burst.y * k;
    else if (part === 'web') x.spin.rotation.x = a;
    else if (part === 'rod') {
      h.y = (axle + y + top) / 2 + x.burst.y * k;
      h.z = z / 2 + x.burst.z * k;
      x.spin.rotation.x = -Math.asin(z / long);
    } else {
      const f = (((t / secs + phase) / 2 - turn / 4) % 1 + 1) % 1;
      const s = f < 0.2 ? Math.sin((f / 0.2) * Math.PI) * (1 - k) : 0;
      x.spin.scale.set(Math.max(0.001, s), Math.max(0.001, s * 0.8), Math.max(0.001, s));
    }
  }

  /** The uniforms of each part, and whether it throws a shadow now */
  light({ picked, cut, revealed }) {
    for (const x of this.parts) {
      for (const m of x.mats) {
        const u = m.userData.u;
        u.uShift.value.copy(x.shift).add(new T.Vector3(this.mid.x, 0, this.mid.z));
        u.uLit.value += ((picked && (x === picked || x.parent === picked || (x.p.quiet && keyOf(x.p.name).startsWith(keyOf(picked.p.name)))) ? 1 : 0) - u.uLit.value) * 0.18;
      }
      const shade = revealed && (x.p.whole || cut < 0.02);
      for (const m of x.meshes) if (m.userData.casts === undefined) m.userData.casts = m.castShadow; else m.castShadow = m.userData.casts && shade;
    }
  }

  /** The lines of a blueprint */
  edges(k) {
    if (k > 0.01 && this.wired < this.parts.length) {
      for (const x of this.parts.slice(this.wired)) for (const m of x.meshes) {
        if (!m.isMesh || m.isInstancedMesh && m.count > 40 || !m.material.userData.u || !m.geometry.attributes.position || m.geometry.attributes.position.count > 9000) continue;
        const mat = new T.LineBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0 }), g = new T.EdgesGeometry(m.geometry, 32), add = (matrix) => {
          const l = new T.LineSegments(g, mat);
          if (matrix) (l.matrixAutoUpdate = false), l.matrix.copy(matrix);
          l.raycast = () => {};
          m.add(l);
        };
        if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) add((() => { const q = new T.Matrix4(); m.getMatrixAt(i, q); return q; })());
        else add();
        this.wires.push(mat);
      }
      this.wired = this.parts.length;
    }
    this.wires.forEach((m) => ((m.opacity = k * 0.8), (m.visible = k > 0.01)));
  }

  /** The middle of a part as it stands now, in the world */
  centre(x, out = new T.Vector3(), cut = 0) {
    // What lies inside something else is shown on the cut.
    if (x.nest && cut > 0.5) {
      const a = 0.95 - x.nest.i * 0.52;
      return this.root.localToWorld(out.set(Math.cos(a) * x.nest.r, Math.sin(a) * x.nest.r, 0.02).add(x.mid).add(x.shift));
    }
    if (x.p.orbit || x.parent) return x.hold.getWorldPosition(out);
    return this.root.localToWorld(out.copy(x.mid).add(x.shift).add(x.p.crank?.part === 'piston' ? new T.Vector3(0, x.hold.position.y - x.p.at[1] - x.shift.y, 0) : new T.Vector3()));
  }

  free() {
    this.root.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) m.dispose();
    });
    this.root.removeFromParent();
  }
}
