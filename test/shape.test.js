'use strict';
// Exact solids: that every one is closed, has the right volume, and that faults in a source or a part are found and named.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { compute, solid, volume } = require('../src/main/craft/shape/solid');
const { run } = require('../src/main/craft/shape/scad');
const { PROGRAM, used, NAMES } = require('../src/main/craft/shape/library');
const checks = require('../src/main/craft/shape/checks');
const native = require('../src/main/craft/shape/native');
const { stl } = require('../src/main/craft/shape/files');
const { Paint } = require('../src/main/craft/shape/paint');
const { widthOf } = require('../src/main/craft/shape/font');
const work = require('../src/main/craft/shape/work');
const tool = require('../src/main/craft/tools/shape');
const measure = require('../src/main/critic/measures/shape');
const { TOOLS } = require('../src/main/craft');
const wishes = require('./maker-wishes');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-shape-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const parts = (source) => run(source, { library: PROGRAM }).parts;
const whole = (source) => { const m = compute(parts(source)[0].tree); assert.equal(m.open, 0, source); return m; };
const vol = (source) => volume(whole(source));
const near = (a, b, by = 1e-3) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const fault = (source, re) => assert.throws(() => { for (const p of parts(source)) compute(p.tree); }, (e) => { assert.ok(e.mend, e.stack); assert.match(e.message, re); return true; });
/** As it lies on the bed. */
const laid = (m) => { const z = checks.boxOf(m.points).min[2]; return { ...m, points: m.points.map((p) => [p[0], p[1], p[2] - z]) }; };
const found = (source, o = {}) => parts(source).flatMap((p) => checks.part(laid(compute(p.tree)), o).found.map((f) => f.what)).join('\n');

test('solids are joined and cut exactly, also where faces lie on each other', () => {
  near(vol('cube(10); translate([10, 0, 0]) cube(10);'), 2000, 1e-9);
  near(vol('union() { cube(10); translate([5, 5, 5]) cube(10); }'), 1875, 1e-9);
  near(vol('difference() { cube(10); translate([2, 2, 0]) cube([6, 6, 10]); }'), 640, 1e-9);
  near(vol('intersection() { cube(10); translate([5, 0, 0]) cube(10); }'), 500, 1e-9);
  assert.equal(whole('cube(10); translate([10, 0, 0]) cube(10);').faces.length, 12, 'two flush blocks are one block');
  assert.equal(compute(parts('difference() { sphere(5); sphere(5); }')[0].tree).faces.length, 0);
});

test('whatever is joined and cut stays closed, and the volumes add up', () => {
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = (a) => Math.round(r() * a);
  const one = () => `translate([${n(6)}, ${n(6)}, ${n(6)}]) ${r() < 0.4 ? `rotate([${n(90)}, ${n(90)}, ${n(90)}]) ` : ''}${[`cube([${2 + n(6)}, ${2 + n(6)}, ${2 + n(6)}])`, `cylinder(d = ${2 + n(6)}, h = ${2 + n(6)}, $fn = 20)`, `sphere(d = ${2 + n(6)}, $fn = 14)`][Math.floor(r() * 3)]};`;
  for (let k = 0; k < 40; k++) {
    const a = `union() { ${one()} ${one()} ${one()} }`, b = `union() { ${one()} ${one()} }`;
    const [va, vb, both, only, all] = [a, b, `intersection() { ${a} ${b} }`, `difference() { ${a} ${b} }`, `${a} ${b}`].map(vol);
    near(both + only, va, 1e-3);
    near(all + both, va + vb, 1e-3);
  }
});

test('the source is OpenSCAD: names, functions, lists, modules, flat outlines', () => {
  near(vol('w = 4; function f(x) = x * 2; module a(h = 3) { cube([w, f(w), h]); } a(); translate([20, 0, 0]) a(h = 1);'), 128);
  near(vol('for (i = [0 : 2]) translate([i * 5, 0, 0]) cube([i + 1, 1, 1]);'), 6);
  near(vol('linear_extrude(height = 2) difference() { square(10); translate([2, 2]) square(3); }'), 182);
  near(vol('linear_extrude(height = 1) offset(delta = 1) square(10);'), 144);
  near(vol('linear_extrude(height = 1) polygon([for (p = [[0, 0], [4, 0], [4, 4]]) p]);'), 8);
  near(vol('module two() { children(0); translate([0, 0, 9]) children(1); } two() { cube(1); cube(2); }'), 9);
  near(vol('difference() { if (true) { cube(4); translate([10, 0, 0]) cube(4); } translate([-1, -1, 2]) cube(20); }'), 64);
  near(vol('mirror([1, 0, 0]) rotate([0, 90, 0]) translate([1, 1, 1]) cube([1, 2, 3]);'), 6);
  near(vol('hull() { cube(2); translate([8, 0, 0]) cube(2); }'), 40);
  assert.equal(compute(parts('w = 1; w = 5; cube(w);')[0].tree).points.reduce((m, p) => Math.max(m, p[0]), 0), 5, 'the last value counts');
});

test('ready pieces are as large as they say', () => {
  near(vol('rbox([20, 10, 5], r = 0);'), 1000);
  for (const [source, w] of [['rbox([40, 30, 10], 4, top = 1, bottom = 1);', [40, 30, 10]], ['rbox([40, 30, 10], 4, soft = true);', [40, 30, 10]], ['shell([60, 40, 20]);', [60, 40, 20]], ['wedge([10, 20, 5]);', [10, 20, 5]], ['roof([10, 20, 5]);', [10, 20, 5]], ['torus(20, 4);', [20, 20, 4]], ['hinge();', [60, 50, 8]], ['thread(8, 1.25, 12);', [8, 8, 12]]]) {
    const size = checks.boxOf(whole(source).points).size;
    size.forEach((v, k) => near(v, w[k], 0.06));
  }
  const inner = checks.boxOf(compute(parts('intersection() { cube([99, 99, 0.5], center = true); hole(6, 5); }')[0].tree).points).size;
  assert.ok(inner[0] >= 6 && inner[0] < 6.1, 'a hole is never narrower than it says');
  for (const n of ['rbox', 'gear', 'thread', 'hinge']) assert.ok(NAMES.includes(n));
  assert.match(used('gear(20);'), /module gear2d/);
  assert.doesNotMatch(used('gear(20);'), /module hinge/);
});

test('two gears run together: at their distance they do not touch, half a tooth further on they would', () => {
  const pair = (turn) => volume(compute(parts(`intersection() { gear(24, 2, 4, 5); translate([gear_distance(24, 12, 2), 0, 0]) rotate(${turn}) gear(12, 2, 4, 5); }`)[0].tree));
  assert.ok(pair(15) < 0.05, `they overlap by ${pair(15)}`);
  assert.ok(pair(0) > 5);
});

test('a screw goes into its nut', () => {
  const p = parts('part("screw") thread(12, 1.75, 16); part("nut") difference() { prism(6, 22, 8); thread(12, 1.75, 8, clear = 0.4); }').map((x) => ({ name: x.name, tree: x.tree, mesh: compute(x.tree) }));
  const got = checks.fits(p);
  assert.deepEqual(got.found, []);
  assert.ok(volume(p[1].mesh) > 800);
});

test('faults in a source are named, with the line and what to do', () => {
  fault('cube(3)', /line 1: “;” was expected|line 1/);
  fault('cube(3);\nfoo();', /line 2: there is no module foo/);
  fault('wal = 2;\ncube(wall);', /line 2: “wall” has no value here. Did you mean wal\?/);
  fault('cylinder(h = 0, d = 3);', /the height has to be more than 0/);
  fault('square(3);', /flat/);
  fault('linear_extrude(height = 2) polygon([[0, 0], [4, 4], [4, 0], [0, 4]]);', /crosses itself/);
  fault('module a() { a(); } a();', /without an end/);
  fault('x = [for (i = [0 : 1e9]) i]; cube(1);', /too many steps|too long/);
  fault('label("日本");', /cannot be made/);
  fault('rbox(1, 2, 3, 4, 5, 6, 7, 8);', /takes only/);
  fault('part("a") part("b") cube(1);', /another part/);
  fault('import("C:/x.stl");', /no module import/);
  assert.match(tool.check('import("x.stl");')[0], /Files cannot be brought in/);
  assert.match(tool.check('include <x.scad>\ncube(1);')[0], /other files cannot be used/);
  assert.deepEqual(tool.check('module leg() cube(3);\nleg(); rbox([3, 3, 3]);'), []);
});

test('what cannot be printed is found, and what can be printed is left in peace', () => {
  assert.match(found('cube(10); translate([0, 0, 20]) cube(10);'), /hangs in the air/);
  assert.match(found('cube([5, 20, 40]); translate([0, 0, 36]) cube([30, 20, 4]);'), /stick out over nothing/);
  assert.match(found('difference() { cube([20, 20, 20]); translate([0.3, 0.3, 2]) cube([19.4, 19.4, 30]); }'), /only 0.3 mm/);
  assert.match(found('sphere(10);'), /touches the bed with only|need support/);
  assert.match(found('cube([300, 20, 20]);'), /does not fit on a bed/);
  assert.match(found('cube(10); translate([10, 10, 0]) cube(10);'), /touch only along a line/);
  assert.match(found('hull() { cube([10, 20, 1]); translate([60, 0, 40]) cube([10, 20, 1]); }'), /tips over/);
  assert.equal(found('shell([60, 40, 20]);'), '');
  assert.equal(found('difference() { cube([30, 20, 20]); translate([10, -1, 5]) cube([10, 22, 10]); }'), '', 'a short bridge holds by itself');
  assert.equal(found('hinge();'), '');
});

test('parts that do not fit are found', () => {
  const both = (play) => { const list = parts(`part("box") shell([50, 40, 20]); part("lid", turn = [180, 0, 0]) translate([0, 0, 22]) mirror([0, 0, 1]) lid([50, 40, 20], clear = ${play});`).map((p) => ({ name: p.name, tree: p.tree, mesh: compute(p.tree) })); return checks.fits(list); };
  near(both(0.2).play[0].least, 0.2, 0.01);
  assert.equal(both(0.2).found.length, 0);
  assert.match(both(0).found[0].what, /no play/);
  assert.match(both(-0.3).found[0].what, /run into each other/);
});

test('the files are there, the zip opens and the STL is as large as it should be', async (t) => {
  const dir = folder(t), steps = [];
  const made = await tool.make({ source: 'w = 30;\npart("plate") difference() { rbox([w, 20, 3]); hole(5, 3); }\npart("pin") translate([0, 0, 0]) cylinder(d = 4.6, h = 12);', title: 'Plate: a/b', options: { bed: '180x180x180' }, dir, step: (s) => steps.push(s) });
  const names = made.files.map((f) => path.basename(f.path));
  for (const re of [/^Plate a b\.3mf$/, /plate\.stl$/, /pin\.stl$/, /drawing\.png$/, /\.scad$/, /outline\.svg$/, /\.obj$/, /in Tinkercad\.html$/]) assert.ok(names.some((n) => re.test(n)), `${re} is not in ${names}`);
  const zip = fs.readFileSync(made.files[0].path), at = zip.lastIndexOf('3D/3dmodel.model', zip.indexOf('PK\x01\x02')) + 16;
  assert.match(zlib.inflateRawSync(zip.subarray(at)).toString(), /unit="millimeter"/);
  assert.equal(made.facts.parts, 2);
  assert.match(made.facts.size, /^30 × 20 × 12 mm$/);
  assert.ok(steps.length > 2);
  assert.match(fs.readFileSync(made.files.find((f) => /svg$/.test(f.path)).path, 'utf8'), /width="[\d.]+mm"/);
  const b = stl(whole('cube(10);'));
  assert.equal(b.length, 84 + 12 * 50);
  await assert.rejects(tool.make({ source: 'cube(wide);', title: 'x', options: {}, dir }), (e) => e.mend && /has no value/.test(e.message));
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), 30);
  await assert.rejects(tool.make({ source: 'for (i = [0 : 60]) rotate(i) translate([i, 0, 0]) sphere(9, $fn = 90);', title: 'x', options: {}, dir, signal: ctl.signal }), /stopped/);
});

test('the list for Tinkercad says the same as the solid: built again from it, it is as large', () => {
  const source = 'difference() { union() { cube([40, 30, 5], center = true); translate([10, 5, 2.5]) cylinder(d = 8, h = 12, $fn = 64); translate([-10, 0, 2]) rotate([0, 0, 30]) cube([6, 8, 10]); translate([-12, -9, 2.5]) sphere(d = 7); } translate([10, 5, -5]) cylinder(d = 4, h = 30, $fn = 64); rotate([90, 0, 0]) translate([0, 0, -20]) cylinder(d = 2, h = 40, $fn = 32); }';
  const p = parts(source).map((x) => ({ name: '', tree: x.tree, mesh: compute(x.tree) })), { items, html } = native.list(p);
  assert.ok(html);
  assert.doesNotMatch(native.page('x', native.list(p)), /<td>-\d/);
  assert.deepEqual(items.map((i) => i.shape), ['Box', 'Cylinder', 'Box', 'Sphere', 'Cylinder', 'Cylinder']);
  assert.deepEqual(items.map((i) => i.hole), [false, false, false, false, true, true]);
  assert.deepEqual(items[2].turn, [0, 0, 30]);
  // Somebody who types these numbers: turned round its middle, then set to where its lower left corner should be.
  const again = (i) => { const [w, d, h] = i.size, form = i.shape === 'Box' ? `cube([${w}, ${d}, ${h}], center = true)` : i.shape === 'Sphere' ? `sphere(d = ${w})` : `cylinder(d = ${w}, h = ${h}, center = true, $fn = ${i.params.sides})`, turned = `rotate([${i.turn}]) ${form};`, b = checks.boxOf(whole(turned).points); return `translate([${i.at[0] - (b.min[0] + b.max[0]) / 2}, ${i.at[1] - (b.min[1] + b.max[1]) / 2}, ${i.at[2] - b.min[2]}]) ${turned}`; };
  near(vol(`difference() { union() { ${items.filter((i) => !i.hole).map(again).join(' ')} } ${items.filter((i) => i.hole).map(again).join(' ')} }`), volume(p[0].mesh), 0.5);
});

test('pictures and letters', () => {
  const p = new Paint(60, 30).rect(5, 5, 20, 20, { fill: '#ff0000' }).text(30, 20, 'Ab', { size: 12 });
  assert.deepEqual([...p.png().subarray(0, 4)], [137, 80, 78, 71]);
  assert.match(p.svg(), /<text x="30"/);
  near(widthOf('iiii', 10), 8.88, 0.02);
  assert.throws(() => p.line(0, 0, NaN, 2), /not a number/);
});

test('the critic holds it against the wish', () => {
  const made = { found: [], facts: { size: '80 × 50 × 30 mm' } }, say = (request, source = 'a = 1;') => measure.measure({ request, made, source }).map((f) => f.what).join('\n');
  assert.equal(say('a box of 80 x 50 x 30 mm'), '');
  assert.match(say('a box of 90 x 50 x 30 mm'), /90 mm/);
  assert.equal(say('a box 8 cm wide with a 12 mm hole', 'hole_d = 12;'), '');
  assert.match(say('a box with a lid'), /lid/);
  assert.equal(say('a box without a lid'), '');
  assert.equal(say('a bottle cap with a thread'), '');
  assert.ok(measure.rubric.length < 1800);
});

test('it knows which wishes are for it', () => {
  const wrong = [...wishes.shape.filter((w) => !tool.wants(w)).map((w) => `not taken: ${w}`), ...[...wishes.neither, ...wishes.circuit].filter((w) => tool.wants(w)).map((w) => `taken: ${w}`), ...wishes.shapeMore.filter((w) => !tool.follows(w)).map((w) => `not gone on: ${w}`), ...wishes.notMore.filter((w) => tool.follows(w)).map((w) => `gone on: ${w}`)];
  assert.deepEqual(wrong, []);
  assert.ok(wishes.shape.length >= 60 && wishes.neither.length >= 60);
  assert.ok(tool.brief.length < 14000 && TOOLS.has('shape'));
});

test('threads are closed, their cap turns on them and their flanks need no support', () => {
  for (const pitch of [1.75, 4]) whole(`thread(20, ${pitch}, 12, clear = 0.4);`);
  const list = parts('part("jar") { cylinder(d = 26, h = 6); translate([0, 0, 5.99]) thread(20, 2.5, 10); } part("cap", turn = [180, 0, 0]) translate([0, 0, 6.09]) screw_cap(20, 2.5, 10);').map((p) => ({ name: p.name, turn: p.turn, tree: p.tree, mesh: compute(p.tree) }));
  const { found: clash, play } = checks.fits(list);
  assert.deepEqual(clash, []);
  assert.ok(play[0].least > 0.08 && play[0].least < 0.4, `${play[0].least}`);
  assert.deepEqual(checks.part(laid(list[0].mesh)).found, []);
});

test('a lid sits on its box by itself', () => {
  const list = parts('part("box") shell([60, 40, 20]); part("lid", turn = [180, 0, 0]) lid([60, 40, 20], on = true);').map((p) => ({ name: p.name, tree: p.tree, mesh: compute(p.tree) })), { found: clash, play } = checks.fits(list), b = checks.boxOf(list[1].mesh.points);
  assert.deepEqual(clash, []);
  near(play[0].least, 0.2, 0.02);
  near(b.max[2], 22); near(b.min[2], 16);
});

test('a box for the laser: the plates fill it without running into each other, and are cut as they lie', async (t) => {
  const source = 'laser_box([100, 80, 60], 3, lid = true) translate([0, -40, 30]) rotate([90, 0, 0]) cylinder(d = 20, h = 20, center = true);', list = parts(source).map((p) => ({ name: p.name, tree: p.tree, mesh: compute(p.tree) }));
  assert.deepEqual(list.map((p) => p.name), ['bottom', 'front', 'back', 'left', 'right', 'lid', 'lid inside']);
  assert.deepEqual(checks.fits(list, { laser: true }).found, []);
  near(list.slice(0, 5).reduce((n, p) => n + volume(p.mesh), 0), 100 * 80 * 60 - 94 * 74 * 57 - 3 * 100 * Math.PI, 8); // nothing missing in the corners either
  const dir = folder(t), made = await tool.make({ source, title: 'Tea', options: { laser: 'yes' }, dir });
  assert.match(made.facts.sheet, /^3 mm thick/);
  assert.ok(!made.facts.material && !made.found.length, JSON.stringify(made.found));
  const svg = fs.readFileSync(made.files.find((f) => /svg$/.test(f.path)).path, 'utf8');
  assert.ok(Number(svg.match(/height="([\d.]+)mm/)[1]) > 60, svg.slice(0, 200));
});

test('a look inside is only shown when it is right', async (t) => {
  const seen = [], view = require('../src/main/craft/shape/view'), was = view.sheet;
  view.sheet = (o) => { seen.push(o.inside); return was(o); };
  t.after(() => { view.sheet = was; });
  work.make({ source: 'part("cap", turn = [180, 0, 0]) screw_cap(38, 3, 24, wall = 2.4, top = 3);', title: 'Cap', dir: folder(t) });
  const [half] = seen[0], b = checks.boxOf(half.points);
  assert.ok(b.min[1] > -23 && b.min[2] > -0.01 && Math.abs(b.max[0]) < 0.1, `${b.min} ${b.max}`);
  near(volume(half), 7859, 12);
});

test('letters that stand out 1 mm from a wall need no support, a shelf does', () => {
  assert.equal(found('translate([-30, 0, 0]) cube([60, 20, 40]); translate([0, 0.01, 20]) rotate([90, 0, 0]) label("SAMIRA", 9, 1);'), '');
  assert.match(found('translate([-30, 0, 0]) cube([60, 20, 40]); translate([-20, -8, 20]) cube([40, 8.01, 4]);'), /8 mm stick out over nothing at 20 mm height/);
});

test('letters stand as close as in other programs', () => {
  const { widthOf, lineOf } = require('../src/main/craft/shape/font');
  for (const w of ['Tom', 'AVATAR']) {
    assert.ok(widthOf(w, 10, 'bold') < [...w].reduce((n, c) => n + widthOf(c, 10, 'bold'), 0) - 0.1, w);
    near(widthOf(w, 10, 'bold'), lineOf(w, 10, { style: 'bold' }).width, 1e-6);
  }
  assert.equal(widthOf('HHH', 10, 'bold').toFixed(4), (3 * widthOf('H', 10, 'bold')).toFixed(4));
});

test('letters can be told how wide they are', () => {
  const b = checks.boxOf(whole('label("NOOR", 10, 1, w = 42);').points);
  near(b.size[0], 42, 0.01);
  assert.ok(b.size[1] > 5 && b.size[1] < 15);
  near(checks.boxOf(whole('resize([10, 0, 30]) cube([5, 6, 10]);').points).size[2], 30);
});

test('a bed can be named by the printer', () => {
  assert.deepEqual(work.bedOf({ printer: 'Bambu A1 mini' }), [180, 180, 180]);
  assert.deepEqual(work.bedOf({ bed: '300 x 300 x 400 mm' }), [300, 300, 400]);
  assert.deepEqual(work.bedOf(), [220, 220, 250]);
});
