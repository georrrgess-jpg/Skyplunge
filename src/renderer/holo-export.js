// A model as a file for other programs: STL for a 3D printer, GLB with names and colours for everything else. Only three.js
// is used here, so that a test can load it without a window and read the file back.
import * as T from '/three/three.module.min.js';

const SHINES = 1; // the layer of what is only light, see holo-stage.js

/** What of a model is solid, seen from the model itself. @param body see holo-body.js, standing as it is to be written */
export function pieces(body) {
  body.root.updateWorldMatrix(true, true);
  const home = body.root.matrixWorld.clone().invert(), list = [];
  for (const { p, meshes } of body.parts) {
    if (p.air || p.jet || p.flame || p.cuts) continue;
    for (const m of meshes) {
      if (!m.isMesh || m.layers.mask === 1 << SHINES) continue;
      const own = home.clone().multiply(m.matrixWorld), places = [];
      if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { const at = new T.Matrix4(); m.getMatrixAt(i, at); places.push(own.clone().multiply(at)); }
      else places.push(own);
      list.push({ name: p.name, colour: p.colour || '#b9c2d8', finish: p.finish, geometry: m.geometry, places });
    }
  }
  return list;
}

/** Closes what is open, as the inside of a tube without ends: a printer needs to know what is inside. @returns [corners], three numbers each, three corners a triangle */
export function closed(g) {
  const at = g.attributes.position, index = g.index, n = index ? index.count : at.count, seen = new Map(), corners = [], faces = [];
  g.computeBoundingBox();
  const grain = Math.max(1e-9, g.boundingBox.getSize(new T.Vector3()).length() * 1e-5);
  const corner = (i) => {
    const q = [at.getX(i), at.getY(i), at.getZ(i)], key = q.map((v) => Math.round(v / grain)).join();
    if (!seen.has(key)) seen.set(key, corners.push(q) - 1);
    return seen.get(key);
  };
  for (let i = 0; i + 2 < n; i += 3) {
    const f = [0, 1, 2].map((k) => corner(index ? index.getX(i + k) : i + k));
    if (f[0] !== f[1] && f[1] !== f[2] && f[2] !== f[0]) faces.push(f);
  }
  // An edge that no other face goes back along is a rim.
  const edges = new Map();
  for (const f of faces) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], back = `${b},${a}`; if (edges.get(back)) edges.set(back, edges.get(back) - 1); else edges.set(`${a},${b}`, (edges.get(`${a},${b}`) || 0) + 1); }
  const on = new Map();
  for (const [e, k] of edges) if (k === 1) { const [a, b] = e.split(',').map(Number); on.has(a) ? on.set(a, null) : on.set(a, b); }
  for (const start of [...on.keys()]) {
    const rim = [];
    let a = start;
    while (on.get(a) !== undefined && on.get(a) !== null && rim.length < 4000) { const b = on.get(a); rim.push(a); on.delete(a); a = b; }
    if (a !== start || rim.length < 3) continue;
    const mid = corners.push([0, 1, 2].map((k) => rim.reduce((s, i) => s + corners[i][k], 0) / rim.length)) - 1;
    rim.forEach((x, i) => faces.push([rim[(i + 1) % rim.length], x, mid]));
  }
  return faces.flatMap((f) => f.map((i) => corners[i]));
}

/** Everything as triangles in millimetres, standing on the ground. @param size how long its longest side is to be, or its `side` 'x' | 'y' | 'z'; 0 for the numbers as they are @param by how many millimetres one step of the model is */
function solids(list, { size = 100, side, by = 1 } = {}) {
  const v = new T.Vector3(), all = list.map(({ geometry, places, ...rest }) => {
    const own = closed(geometry), out = new Float32Array(own.length * places.length * 3);
    let n = 0;
    for (const m of places) {
      const turned = m.determinant() < 0; // seen in a mirror, what was the outside would be the inside
      for (let i = 0; i < own.length; i += 3) for (const k of turned ? [0, 2, 1] : [0, 1, 2]) { v.fromArray(own[i + k]).applyMatrix4(m).toArray(out, n); n += 3; }
    }
    return { ...rest, at: out };
  }).filter((p) => p.at.length);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of all) for (let i = 0; i < p.at.length; i++) { const k = i % 3; if (p.at[i] < min[k]) min[k] = p.at[i]; if (p.at[i] > max[k]) max[k] = p.at[i]; }
  const span = max.map((x, k) => Math.max(1e-9, x - min[k])), f = size ? size / (span['xyz'.indexOf(side)] || Math.max(...span)) : by, from = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  for (const p of all) for (let i = 0; i < p.at.length; i++) p.at[i] = (p.at[i] - from[i % 3]) * f;
  return all;
}

/** Without colours, in millimetres, and lying as printers have it: z is up. @returns Uint8Array */
export function stl(list, how) {
  const all = solids(list, how), n = all.reduce((s, p) => s + p.at.length / 9, 0), data = new DataView(new ArrayBuffer(84 + n * 50)), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), up = new T.Vector3();
  [...'Made by Bob, in millimeters'].forEach((x, i) => data.setUint8(i, x.charCodeAt(0)));
  data.setUint32(80, n, true);
  let o = 84;
  const put = (q) => { for (const x of q) data.setFloat32(o, x, true), (o += 4); };
  for (const { at } of all) for (let i = 0; i < at.length; i += 9) {
    const [p, q, r] = [a, b, c].map((v, k) => v.set(at[i + k * 3], -at[i + k * 3 + 2], at[i + k * 3 + 1]));
    up.copy(q).sub(p).cross(c.clone().sub(p)).normalize();
    put(up);
    for (const v of [p, q, r]) put(v);
    o += 2;
  }
  return new Uint8Array(data.buffer);
}

const LOOK = { metal: [1, 0.32], shiny: [0.05, 0.22], glass: [0, 0.06], glow: [0, 0.5], rough: [0, 0.92], wood: [0, 0.62], cloth: [0, 0.95] };
/** With names and colours, in metres, y is up. @returns Uint8Array */
export function glb(list, how, title = 'Hologram') {
  const all = solids(list, how), json = { asset: { version: '2.0', generator: 'Bob' }, scene: 0, scenes: [{ name: title, nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }, bits = [];
  let far = 0;
  const looks = new Map(), store = (data, more) => { json.bufferViews.push({ buffer: 0, byteOffset: far, byteLength: data.byteLength, target: 34962 }); json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: data.length / 3, type: 'VEC3', ...more }); bits.push(data); far += data.byteLength; return json.accessors.length - 1; };
  const c = new T.Color();
  for (const { name, colour, finish, at } of all) {
    const key = `${colour} ${finish}`;
    if (!looks.has(key)) {
      const [metallicFactor, roughnessFactor] = LOOK[finish] || [0, 0.7];
      c.set(colour);
      const rgb = [c.r, c.g, c.b].map((v) => Number(v.toFixed(4)));
      looks.set(key, json.materials.push({ name: key, pbrMetallicRoughness: { baseColorFactor: [...rgb, finish === 'glass' ? 0.35 : 1], metallicFactor, roughnessFactor }, ...(finish === 'glass' && { alphaMode: 'BLEND' }), ...(finish === 'glow' && { emissiveFactor: rgb }) }) - 1);
    }
    const place = at.map((v) => v / 1000), g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(place, 3)), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    g.computeVertexNormals();
    for (let i = 0; i < place.length; i++) { const k = i % 3; if (place[i] < min[k]) min[k] = place[i]; if (place[i] > max[k]) max[k] = place[i]; }
    json.meshes.push({ name, primitives: [{ attributes: { POSITION: store(place, { min, max }), NORMAL: store(softer(place, g.attributes.normal.array)) }, material: looks.get(key) }] });
    json.scenes[0].nodes.push(json.nodes.push({ name, mesh: json.meshes.length - 1 }) - 1);
  }
  json.buffers.push({ byteLength: far });
  const text = new TextEncoder().encode(JSON.stringify(json)), pad = (4 - (text.length % 4)) % 4, out = new Uint8Array(12 + 8 + text.length + pad + 8 + far), d = new DataView(out.buffer);
  [0x46546c67, 2, out.length, text.length + pad, 0x4e4f534a].forEach((x, i) => d.setUint32(i * 4, x, true));
  out.fill(32, 20, 20 + text.length + pad).set(text, 20);
  let o = 20 + text.length + pad;
  d.setUint32(o, far, true);
  d.setUint32(o + 4, 0x004e4942, true);
  o += 8;
  for (const b of bits) out.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), o), (o += b.byteLength);
  return out;
}
/** Round things look round: where faces meet at a small angle, the light goes over the edge without a break. */
function softer(place, flat) {
  const near = new Map(), out = new Float32Array(flat.length), key = (i) => `${Math.round(place[i] * 1e6)},${Math.round(place[i + 1] * 1e6)},${Math.round(place[i + 2] * 1e6)}`;
  for (let i = 0; i < place.length; i += 3) { const k = key(i); near.has(k) ? near.get(k).push(i) : near.set(k, [i]); }
  for (const all of near.values()) for (const i of all) {
    let [x, y, z] = [0, 0, 0];
    for (const j of all) if (flat[i] * flat[j] + flat[i + 1] * flat[j + 1] + flat[i + 2] * flat[j + 2] > 0.76) (x += flat[j]), (y += flat[j + 1]), (z += flat[j + 2]);
    const l = Math.hypot(x, y, z) || 1;
    out.set([x / l, y / l, z / l], i);
  }
  return out;
}
