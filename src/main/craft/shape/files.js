'use strict';
// Writes solids and outlines in the formats that other programs take: STL, 3MF, OBJ and SVG in real millimetres.
const zlib = require('zlib');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\x00-\x1f]/g, ' ');
const n5 = (v) => String(Math.round(v * 1e5) / 1e5);

function stl({ points, faces }, name = 'Bob') {
  const b = Buffer.alloc(84 + faces.length * 50);
  b.write(`Made by Bob, in mm: ${name}`.replace(/[^\x20-\x7e]/g, '?').slice(0, 79), 0, 'latin1'); // it must not begin with “solid”
  b.writeUInt32LE(faces.length, 80);
  faces.forEach((f, i) => {
    const [p, q, r] = f.map((c) => points[c]), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, at = 84 + i * 50;
    n.forEach((x, k) => b.writeFloatLE(x / l, at + k * 4));
    [p, q, r].forEach((c, j) => c.forEach((x, k) => b.writeFloatLE(x, at + 12 + j * 12 + k * 4)));
  });
  return b;
}

/** @param parts [{ name, points, faces }] */
function obj(parts) {
  const out = ['# Made by Bob, in mm'];
  let from = 1;
  for (const p of parts) {
    out.push(`o ${p.name.replace(/\s+/g, '_') || 'part'}`, ...p.points.map((q) => `v ${q.map(n5).join(' ')}`), ...p.faces.map((f) => `f ${f.map((c) => c + from).join(' ')}`));
    from += p.points.length;
  }
  return `${out.join('\n')}\n`;
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 8; k--;) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** @param files { 'folder/name': text or Buffer } */
function zip(files) {
  const body = [], list = [];
  let at = 0;
  for (const [name, data] of Object.entries(files)) {
    const raw = Buffer.from(data), packed = zlib.deflateRawSync(raw, { level: 9 }), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12);
    h.writeUInt32LE(crc(raw), 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
    body.push(h, n, packed); list.push(c, n);
    at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22), k = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(k, 8); end.writeUInt16LE(k, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, dir, end]);
}

/** All parts as things of their own, as they lie on the printer. @param parts [{ name, points, faces, color }] */
function mf3(parts, title = '') {
  const mesh = (p) => `<mesh><vertices>${p.points.map(([x, y, z]) => `<vertex x="${n5(x)}" y="${n5(y)}" z="${n5(z)}"/>`).join('')}</vertices><triangles>${p.faces.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh>`;
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${esc(title)}</metadata><metadata name="Application">Bob</metadata><resources><basematerials id="1">${parts.map((p) => `<base name="${esc(p.name || title)}" displaycolor="${(p.color || '#e8a33d').toUpperCase()}FF"/>`).join('')}</basematerials>${parts.map((p, i) => `<object id="${i + 2}" type="model" name="${esc(p.name || title)}" pid="1" pindex="${i}">${mesh(p)}</object>`).join('')}</resources><build>${parts.map((_, i) => `<item objectid="${i + 2}"/>`).join('')}</build></model>`;
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/3dmodel.model': model,
  });
}

/** Lines to be cut, as laser cutters want them: red, very thin, in real size. @param list [{ name, rings: [[[x, y], …]] }] in mm, y up */
function outlineSvg(list, gap = 5) {
  let x = gap, h = 0;
  const out = [];
  for (const { name, rings } of list) {
    const all = rings.flat(), x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
    out.push(`<path id="${esc(name || 'outline').replace(/\s+/g, '-')}" d="${rings.map((r) => `M${r.map(([a, b]) => `${n5(a - x0 + x)} ${n5(y1 - b + gap)}`).join('L')}Z`).join('')}"/>`);
    x += x1 - x0 + gap; h = Math.max(h, y1 - y0);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n5(x)}mm" height="${n5(h + 2 * gap)}mm" viewBox="0 0 ${n5(x)} ${n5(h + 2 * gap)}">\n<g fill="none" stroke="#ff0000" stroke-width="0.05">\n${out.join('\n')}\n</g>\n</svg>\n`;
}

module.exports = { stl, obj, mf3, zip, outlineSvg };
