'use strict';
// Works out one shape from its source and writes all its files. It runs as a thread of its own (see ../tools/shape.js), so that
// Bob goes on listening meanwhile, and what takes too long can be ended at once.
const fs = require('fs');
const path = require('path');
const { isMainThread, parentPort, workerData } = require('worker_threads');
const { run } = require('./scad');
const { PROGRAM, used } = require('./library');
const { compute, solid, outlines, pieces, GRID } = require('./solid');
const { spin, on, bad } = require('./form');
const { triangles } = require('./flat');
const checks = require('./checks');
const files = require('./files');
const view = require('./view');
const native = require('./native');
const { rgb } = require('./paint');

const mm = (v) => String(Math.round(v * 100) / 100);
const cleanName = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'Shape';
const PRINTERS = [[/a1 ?mini|bambu.*mini/i, [180, 180, 180]], [/bambu|x1|p1[sp]|a1\b/i, [256, 256, 256]], [/prusa.*mini/i, [180, 180, 180]], [/prusa|mk[34]/i, [250, 210, 220]], [/cr-?10|300/i, [300, 300, 400]], [/ender|cr-?6/i, [220, 220, 250]]];
/** The bed from an option such as “bed=180x180x180” or “printer=Bambu A1 mini”, else a usual one. */
function bedOf({ bed, printer } = {}) {
  const n = String(bed || '').match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  if (n.length > 1 && n.every((v) => v >= 40)) return [n[0], n[1], n[2] || 250];
  return PRINTERS.find(([re]) => re.test(printer || bed || ''))?.[1] || [220, 220, 250];
}

/** The outline of a solid at a height, as rings. */
function cut(tree, z, box) {
  const [x0, y0] = box.min.map((v) => v - 5), [x1, y1] = box.max.map((v) => v + 5), h = box.max[2] - z + 5, points = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]].flatMap((p) => [p, [p[0], p[1], z + h]]);
  const slab = { solid: solid(points, [[0, 6, 4, 2], [1, 3, 5, 7], [0, 2, 3, 1], [2, 4, 5, 3], [4, 6, 7, 5], [6, 0, 1, 7]]) };
  const { at, faces } = outlines(pieces({ op: 'intersection', of: [tree, slab] })), out = [];
  let area = 0;
  for (const { n, parts, flat } of faces) if (n[2] < -0.999) for (const p of parts) {
    if (Math.abs(at[p.outer[0]][2] / GRID - z) > 1e-3) continue;
    for (const t of triangles(p, flat)) { const [a, b, c] = t.map((i) => at[i].map((v) => v / GRID)); area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; }
    for (const r of [p.outer, ...p.holes]) out.push(r.map((i) => [at[i][0] / GRID, at[i][1] / GRID]));
  }
  return { rings: out, area };
}

/** The far half of everything, to look inside: whether a lid grips, a floor is thick enough, a pin reaches its hole. */
function inside(all, box) {
  const x = (box.min[0] + box.max[0]) / 2 + 0.0137, lo = box.min.map((v) => v - 5), hi = box.max.map((v) => v + 5), points = [[lo[0], lo[1]], [x, lo[1]], [x, hi[1]], [lo[0], hi[1]]].flatMap(([a, b]) => [[a, b, lo[2]], [a, b, hi[2]]]);
  const half = { solid: solid(points, [[0, 6, 4, 2], [1, 3, 5, 7], [0, 2, 3, 1], [2, 4, 5, 3], [4, 6, 7, 5], [6, 0, 1, 7]]) };
  // The finished mesh is quick to cut, but its corners are rounded: where that goes wrong, the way it was made is cut instead.
  const halved = (p) => {
    const within = (m) => !m.open && (!m.points.length || checks.boxOf(m.points).min.every((v, k) => v > box.min[k] - 0.01)), quick = compute({ op: 'intersection', of: [{ solid: solid(p.points, p.faces) }, half] });
    if (within(quick)) return quick;
    if (p.faces.length > 20000) return null; // that would take too long for a picture
    const sure = compute({ op: 'intersection', of: [p.tree, half] });
    return within(sure) ? sure : null;
  };
  const pale = (c) => { const n = rgb(c).map((v) => Math.round(255 - (255 - v) * 0.4)); return `#${n.map((v) => v.toString(16).padStart(2, '0')).join('')}`; };
  return all.map((p) => { const cutColor = pale(p.color), m = halved(p); return m && { ...p, points: m.points, faces: m.faces, mark: (i) => (m.faces[i].every((c) => Math.abs(m.points[c][0] - x) < 1e-4) ? cutColor : null) }; }).filter((p) => p?.faces.length);
}

/** @returns { files, pictures, facts, notes, found } */
function make({ source, title, dir, options = {} }, { step = () => {} } = {}) {
  const shape = run(source, { library: PROGRAM }), bed = bedOf(options), name = cleanName(title);
  if (!shape.parts.length) throw bad('Nothing comes out of this: every piece is only defined, cut away or switched off. Call the modules at the end.');
  if (shape.parts.length > 24) throw bad('More than 24 parts are too many for one go.');
  const colors = new Set(), parts = shape.parts.map((p, i) => {
    step(shape.parts.length > 1 ? `Working out ${p.name || 'the shape'}` : 'Working out the solid');
    const mesh = compute(p.tree);
    if (!mesh.faces.length) throw bad(`${p.name ? `The part “${p.name}”` : 'The shape'} is empty: everything of it is cut away. Look at the order in difference(): the first thing stays, the rest is cut out of it.`);
    let color = p.tree.color || view.CALM[i % view.CALM.length];
    if (colors.has(color) && !p.tree.color) color = view.CALM.find((c) => !colors.has(c)) || color;
    colors.add(color);
    return { name: p.name || (shape.parts.length > 1 ? 'rest' : ''), tree: p.tree, turn: p.turn, mesh, color };
  });
  const laser = /^(?:yes|true|1|on)$/i.test(options.laser || '');
  step(laser ? 'Laying out the plates' : 'Checking whether it can be printed');
  // Each part as it is printed: turned, set down, and next to the others.
  const laid = parts.map((p) => {
    const m = spin(...p.turn), pts = p.turn.some(Boolean) ? p.mesh.points.map((q) => on(m, q)) : p.mesh.points, b = checks.boxOf(pts), mid = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]];
    return { ...p, points: pts.map((q) => [q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]]), faces: p.mesh.faces, open: p.mesh.open, pinched: p.mesh.pinched, size: b.size, from: p.turn.some(Boolean) ? null : mid };
  });
  let x = 0, y = 0, deep = 0;
  const wide = Math.max(bed[0] - 10, ...laid.map((p) => p.size[0])), rows = [];
  for (const p of [...laid].sort((a, b) => b.size[1] - a.size[1])) { if (x && x + p.size[0] > wide) (x = 0), (y += deep + 8), (deep = 0); rows.push([p, x, y]); x += p.size[0] + 8; deep = Math.max(deep, p.size[1]); }
  const right = Math.max(...rows.map(([p, a]) => a + p.size[0])), far = Math.max(...rows.map(([p, , b]) => b + p.size[1])), found = [], notes = [];
  for (const [p, a, b] of rows) { const dx = a + p.size[0] / 2 - right / 2, dy = b + p.size[1] / 2 - far / 2; p.lies = p.points.map((q) => [q[0] + dx, q[1] + dy, q[2]]); }
  const got = laid.map((p) => checks.part(p, { bed, laser, name: parts.length > 1 ? p.name : '' }));
  got.forEach((g) => found.push(...g.found));
  if (!laser && parts.length > 1 && (right > bed[0] || far > bed[1]) && !found.some((f) => /does not fit/.test(f.what))) notes.push('All parts together do not fit on the bed at once; print them one after the other.');
  let play = [];
  if (parts.length > 1) { step('Checking whether the parts fit together'); const f = checks.fits(parts, { laser }); found.push(...f.found); play = f.play; }

  step('Writing the files');
  const out = [], write = (f, data, what) => { const file = path.join(dir, f); fs.writeFileSync(file, data); out.push({ path: file, what }); return file; };
  const flat = laid.map((p) => ({ name: p.name, points: p.lies, faces: p.faces, color: p.color }));
  write(`${name}.3mf`, files.mf3(flat, title), parts.length > 1 ? 'all parts laid out for printing; opens in every slicer' : 'for printing; opens in every slicer');
  for (const p of laid) write(`${name}${parts.length > 1 ? ` - ${cleanName(p.name)}` : ''}.stl`, files.stl(p, p.name || title), parts.length > 1 ? `only ${p.name}` : 'for printing or for importing into Tinkercad');
  const all = parts.map((p) => ({ name: p.name || title, points: p.mesh.points, faces: p.mesh.faces, tree: p.tree, color: p.color }));
  const box = checks.boxOf(all.flatMap((p) => p.points)), sum = (k) => got.reduce((n, g) => n + (g[k] || 0), 0), thin = Math.min(...got.map((g) => g.thin ?? Infinity));
  const long = (m) => { m = Math.max(5, Math.round(m / 5) * 5); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; }, facts = { size: `${box.size.map(mm).join(' × ')} mm` };
  if (parts.length > 1) facts.parts = parts.length;
  if (laser) Object.assign(facts, { sheet: `${[...new Set(laid.map((p) => mm(p.size[2])))].join(' and ')} mm thick, ${mm(right)} × ${mm(far)} mm for all pieces side by side` });
  else Object.assign(facts, { volume: `${mm(sum('volume') / 1000)} cm³`, material: `about ${Math.max(1, Math.round(sum('gram')))} g of PLA`, time: `${long(sum('minutes'))} on a fast printer, ${long(sum('minutes') * 2.4)} on an older one`, support: sum('support') > 20 ? `${Math.round(sum('support'))} mm² have to be held up` : 'none needed' });
  if (!laser && Number.isFinite(thin)) facts['thinnest wall'] = `${mm(thin)} mm`;
  if (play.length) facts.play = play.map((p) => `${mm(p.least)} mm between ${p.a} and ${p.b}`).join('; ');
  const values = Object.entries(shape.values).slice(0, 12).map(([k, v]) => `${k} = ${Array.isArray(v) ? v.map(mm).join(' × ') : typeof v === 'number' ? mm(v) : `“${v}”`}`.slice(0, 40));
  const drawing = write(`${name} drawing.png`, view.sheet({ title, meshes: all, inside: laser ? null : inside(all, box), lines: values }).png(1), 'from all sides, with measures');
  const warn = found.map((f) => `! ${f.what}`.slice(0, 66)), lay = view.plate({ meshes: flat.map((p, i) => ({ ...p, mark: (k) => (got[i].hang.has(k) ? '#e0483e' : null) })), bed, title: laser ? 'Cut from the sheet' : 'On the printer', lines: laser ? [`Sheet: ${facts.sheet}`, ...warn] : [`Bed ${bed.slice(0, 2).join(' × ')} mm`, `Material: ${facts.material}`, `Time: ${facts.time}`, `Support: ${facts.support}`, ...(play.length ? play.map((p) => `Play ${p.a} / ${p.b}: ${mm(p.least)} mm`) : []), ...warn] });
  const plate = path.join(dir, 'plate.png');
  fs.writeFileSync(plate, lay.png(1));

  const lib = used(source);
  write(`${name}.scad`, `// ${title}. Made by Bob. Opens in OpenSCAD (openscad.org); change the numbers below and press F6.\n$fa = 4; $fs = 0.5;\n\n${source.trim()}\n${lib ? `\n// ---- pieces from Bob's collection that are used above ----\n${lib}\n` : ''}`, 'the same shape for OpenSCAD, with all its numbers to change');
  // What has the same outline all the way up can be cut from a sheet as well.
  const sheets = [];
  for (const p of laid) { // as it lies, not as it stands in the whole
    const b = checks.boxOf(p.points);
    if (!laser && b.size[2] > 12) continue;
    const c = cut({ solid: solid(p.points, p.faces) }, b.min[2] + b.size[2] / 2, b), v = got[laid.indexOf(p)].volume;
    if (c.rings.length && (laser || Math.abs(c.area * b.size[2] - v) < v * 0.004)) sheets.push({ name: p.name || title, rings: c.rings });
  }
  if (sheets.length) write(`${name} outline.svg`, files.outlineSvg(sheets), 'real size, for a laser cutter or for Tinkercad');
  const tinker = native.list(parts);
  if (tinker.html) write(`${name} in Tinkercad.html`, native.page(title, tinker), 'which shapes to place where, to build it there so that it can be edited');
  write(`${name}.obj`, files.obj(all), 'for other 3D programs');
  if (shape.said.length) notes.push(`echo: ${shape.said.slice(0, 6).join(' | ')}`);
  return { files: out, pictures: [drawing, plate], facts, notes, found, tinkercad: tinker.items };
}

if (!isMainThread && workerData?.shape) {
  try { parentPort.postMessage({ made: make(workerData.shape, { step: (text) => parentPort.postMessage({ step: text }) }) }); } catch (e) { parentPort.postMessage({ error: e.message, mend: !!e.mend, stack: e.stack }); }
}

module.exports = { make, bedOf, cut };
