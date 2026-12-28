'use strict';
// Reads a 3D file back that has just been made of a hologram (../../renderer/holo-export.js), before Bob says that it is
// saved: whether it is whole, how many triangles it has, and how large it is in millimetres.

function stl(data) {
  if (data.length < 84) throw new Error('the file is too short');
  const n = data.readUInt32LE(80);
  if (!n || data.length !== 84 + n * 50) throw new Error('the file is not whole');
  const all = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) all.push([0, 4, 8].map((o) => data.readFloatLE(84 + i * 50 + 12 + k * 12 + o)));
  return { triangles: n, ...room(all), corners: all };
}

function glb(data) {
  if (data.length < 28 || data.readUInt32LE(0) !== 0x46546c67 || data.readUInt32LE(4) !== 2) throw new Error('this is no GLB file');
  if (data.readUInt32LE(8) !== data.length) throw new Error('the file is not whole');
  const long = data.readUInt32LE(12), json = JSON.parse(data.subarray(20, 20 + long).toString('utf8')), from = 28 + long;
  if (data.readUInt32LE(24 + long) !== 0x004e4942 || data.readUInt32LE(20 + long) !== json.buffers[0].byteLength || from + json.buffers[0].byteLength !== data.length) throw new Error('its shapes are missing');
  const all = [], names = [];
  for (const node of json.nodes) {
    names.push(node.name);
    for (const { attributes, material } of json.meshes[node.mesh].primitives) {
      const a = json.accessors[attributes.POSITION], view = json.bufferViews[a.bufferView];
      if (!json.materials[material] || json.accessors[attributes.NORMAL].count !== a.count) throw new Error(`${node.name} has no colour`);
      for (let i = 0; i < a.count; i++) all.push([0, 4, 8].map((o) => data.readFloatLE(from + view.byteOffset + i * 12 + o) * 1000));
    }
  }
  return { triangles: all.length / 3, names, ...room(all), corners: all };
}

function room(all) {
  if (!all.length || all.some((q) => !q.every(Number.isFinite))) throw new Error('there is a place in it that is no number');
  const size = [0, 1, 2].map((k) => { let min = Infinity, max = -Infinity; for (const q of all) (min = Math.min(min, q[k])), (max = Math.max(max, q[k])); return max - min; });
  return { size };
}

/** @param data Buffer  @param kind 'stl' | 'glb'  @returns { triangles, size: [mm], corners, names? }; throws when it is not whole */
const readBack = (data, kind) => (kind === 'stl' ? stl : glb)(Buffer.from(data));

module.exports = { readBack };
