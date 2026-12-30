'use strict';
// Ready-made pieces for shapes, written in the same language as the shapes themselves: the numbers come from the usual tables
// (metric screws, 20 degree involute gears, 60 degree threads), with the play that a printed part needs. Only what a shape
// uses goes into the .scad file that they get. Everything stands on z = 0 with its middle at x = 0, y = 0.
const { Reader } = require('./scad');

const SOURCE = `// One printed piece. turn: how it is laid on the printer.
module part(name, turn = [0, 0, 0]) { children(); }
// Block with round upright edges. top, bottom: slanted edge there; soft = true: every edge round.
module rbox(size, r = 3, top = 0, bottom = 0, soft = false) {
  w = size[0]; d = size[1]; h = size[2]; q = min(r, w / 2 - 0.01, d / 2 - 0.01);
  if (soft) { s = min(q, h / 2); hull() for (x = [-1, 1], y = [-1, 1], z = [s, h - s]) translate([x * (w / 2 - s), y * (d / 2 - s), z]) sphere(r = s, $fn = 32); }
  else if (top > 0 || bottom > 0) hull() {
    translate([0, 0, bottom]) linear_extrude(height = h - top - bottom) rrect([w, d], q);
    if (bottom > 0) linear_extrude(height = 0.01) rrect([w - 2 * bottom, d - 2 * bottom], max(0.1, q - bottom));
    if (top > 0) translate([0, 0, h - 0.01]) linear_extrude(height = 0.01) rrect([w - 2 * top, d - 2 * top], max(0.1, q - top));
  }
  else linear_extrude(height = h) rrect([w, d], q);
}
// Flat rectangle with round corners.
module rrect(size, r = 3) {
  w = size[0]; d = size[1]; q = min(r, w / 2 - 0.01, d / 2 - 0.01);
  if (q > 0.05) { hull() for (x = [-1, 1], y = [-1, 1]) translate([x * (w / 2 - q), y * (d / 2 - q)]) circle(r = q, $fn = 48); } else square([w, d], center = true);
}
// Open box: size is outside.
module shell(size, r = 3, wall = 2, floor = 2) {
  difference() { rbox(size, r); translate([0, 0, floor]) rbox([size[0] - 2 * wall, size[1] - 2 * wall, size[2]], max(0.1, r - wall)); }
}
// Lid with a rim that goes inside such a box. It lies with the rim up, ready to be printed, or with on = true it sits on the box.
module lid(size, r = 3, wall = 2, h = 2, rim = 4, clear = 0.2, on = false) {
  if (on) translate([0, 0, size[2] + h]) mirror([0, 0, 1]) lid(size, r, wall, h, rim, clear);
  else union() {
  rbox([size[0], size[1], h], r);
  difference() {
    rbox([size[0] - 2 * wall - 2 * clear, size[1] - 2 * wall - 2 * clear, h + rim], max(0.1, r - wall - clear));
    translate([0, 0, h]) rbox([size[0] - 4 * wall - 2 * clear, size[1] - 4 * wall - 2 * clear, h + rim], max(0.1, r - 2 * wall - clear));
  } }
}
module tube(h, d, wall = 2) { difference() { cylinder(d = d, h = h); hole(d - 2 * wall, h); } }
module prism(n, d, h) { cylinder(d = d, h = h, $fn = n); }
module wedge(size) { translate([-size[0] / 2, size[1] / 2, 0]) rotate([90, 0, 0]) linear_extrude(height = size[1]) polygon([[0, 0], [size[0], 0], [0, size[2]]]); }
module roof(size) { translate([0, size[1] / 2, 0]) rotate([90, 0, 0]) linear_extrude(height = size[1]) polygon([[-size[0] / 2, 0], [size[0] / 2, 0], [0, size[2]]]); }
module torus(d, t) { translate([0, 0, t / 2]) rotate_extrude() translate([d / 2 - t / 2, 0]) circle(d = t); }
module dome(d) { intersection() { sphere(d = d); cylinder(d = d + 2, h = d); } }
// To be cut away. A hole that is really d wide: the straight pieces of the circle touch it from outside.
module hole(d, h) { n = max(24, ceil(d * 2)); translate([0, 0, -0.01]) cylinder(d = d / cos(180 / n), h = h + 0.02, $fn = n); }
// Long hole, l from end to end.
module slot(l, d, h) { translate([0, 0, -0.01]) linear_extrude(height = h + 0.02) hull() for (x = [-1, 1]) translate([x * (l - d) / 2, 0]) circle(d = d, $fn = 32); }
// Hole that lies along y and prints without support: a drop with its tip up. Its middle is at z = 0.
module drop(d, l) { rotate([90, 0, 0]) translate([0, 0, -l / 2]) linear_extrude(height = l) union() { circle(d = d, $fn = 48); polygon([[-d / 2 * cos(45), d / 2 * sin(45)], [0, d / 2 / sin(45)], [d / 2 * cos(45), d / 2 * sin(45)]]); } }
// Screws: [name, clearance hole, countersunk head, socket head, its height, nut across flats, its height, pitch, thickness]
METRIC = [["M2", 2.4, 4.4, 3.8, 2, 4, 1.6, 0.4, 2], ["M2.5", 2.9, 5.5, 4.5, 2.5, 5, 2, 0.45, 2.5], ["M3", 3.4, 6.5, 5.5, 3, 5.5, 2.4, 0.5, 3], ["M4", 4.5, 8.6, 7, 4, 7, 3.2, 0.7, 4], ["M5", 5.5, 10.6, 8.5, 5, 8, 4.7, 0.8, 5], ["M6", 6.6, 12.8, 10, 6, 10, 5.2, 1, 6], ["M8", 9, 17, 13, 8, 13, 6.8, 1.25, 8], ["M10", 11, 21, 16, 10, 16, 8.4, 1.5, 10]];
function metric(m) = let (f = [for (r = METRIC) if (r[0] == m) r]) len(f) > 0 ? f[0] : METRIC[2];
// To be cut away, from z = 0 up to h with the head at the top. head: "none", "flat" (countersunk), "socket" or "nut". m: "M3" or the screw's width in mm for wood screws.
module screw_hole(m = "M3", h = 5, head = "none") {
  t = is_num(m) ? ["", m + 0.5, m * 2 + 0.6, m * 2, m, m * 1.8, m * 0.8, 1, m] : metric(m); k = (t[2] - t[1]) / 2;
  hole(t[1], h);
  if (head == "flat") { translate([0, 0, h - k]) cylinder(d1 = t[1], d2 = t[2], h = k + 0.01, $fn = 48); translate([0, 0, h]) cylinder(d = t[2], h = 0.02, $fn = 48); }
  if (head == "socket") translate([0, 0, h - t[4] - 0.2]) hole(t[3] + 0.5, t[4] + 0.2);
  if (head == "nut") translate([0, 0, h - t[6] - 0.2]) cylinder(d = (t[5] + 0.3) / cos(30), h = t[6] + 0.22, $fn = 6);
}
// Round rod with a 60 degree thread. As a hole: difference() { ...; thread(d, pitch, h, clear = 0.4); } with the same d and pitch.
module thread(d, pitch, h, clear = 0) {
  n = max(24, min(72, ceil(d * 3))); e = 0.6134 * pitch; R = d / 2 + clear / 2; k = 4 * (ceil(h / pitch) + 1);
  w = min(0.06, clear / 3 / pitch); ph = [w, 0.25 - w, 0.5625 - w, 0.6875 + w]; // room beside the flanks as well
  rs = [R - e, R - e, R, R];
  function p(i, j) = [rs[j % 4] * cos(360 * i / n), rs[j % 4] * sin(360 * i / n), pitch * (floor(j / 4) + ph[j % 4] + i / n - 1)];
  function id(i, j) = i == n ? j + 4 : i == 0 ? j : k + 5 + (i - 1) * (k + 1) + j;
  all = concat([for (j = [0 : k + 4]) p(0, j)], [for (i = [1 : n - 1], j = [0 : k]) p(i, j)], [[0, 0, -pitch / 2], [0, 0, pitch * (k / 4 - 0.5)]]); a = len(all) - 2; b = a + 1;
  intersection() {
    polyhedron(points = all, faces = concat([for (i = [0 : n - 1], j = [0 : k - 1]) each [[id(i, j), id(i + 1, j + 1), id(i + 1, j)], [id(i, j), id(i, j + 1), id(i + 1, j + 1)]]],
      [for (i = [0 : n - 1]) each [[a, id(i, 0), id(i + 1, 0)], [b, id(i + 1, k), id(i, k)]]], [for (j = [0 : 3]) each [[a, j + 1, j], [b, k + j, k + j + 1]]]));
    if (clear > 0) translate([0, 0, -0.01]) cylinder(r = R + 1, h = h + 0.02); // open at both ends
    else hull() { cylinder(r = R - e, h = h); translate([0, 0, e]) cylinder(r = R + 0.01, h = h - 2 * e); }
  }
  if (clear > 0) { translate([0, 0, -0.01]) cylinder(r1 = R + 0.2, r2 = R - e, h = e + 0.2); translate([0, 0, h - e - 0.19]) cylinder(r1 = R - e, r2 = R + 0.2, h = e + 0.2); }
}
// Box from flat plates that are cut out and glued: tabs on all edges, open above, or with a lid that lies on it. What stands in { } behind it is cut out of the plates.
module laser_box(size, t = 3, tab = 14, lid = false) {
  w = size[0]; d = size[1]; h = size[2];
  module comb(l, k) { n = max(3, 2 * floor(l / tab / 2) + 1); for (i = [k : 2 : n - 1]) translate([-l / 2 + i * l / n, -t, -t]) cube([l / n, 2 * t, 2 * t]); }
  module below(k) { for (s = [-1, 1]) translate([0, s * d / 2, 0]) comb(w, k); }
  module beside(k) { for (s = [-1, 1]) translate([s * w / 2, 0, 0]) rotate(90) comb(d, k); }
  module upright(k) { for (s = [-1, 1], r = [-1, 1]) translate([s * w / 2, r * d / 2, h / 2]) rotate([0, 90, 0]) comb(h, k); }
  part("bottom") difference() { translate([-w / 2, -d / 2, 0]) cube([w, d, t]); below(0); beside(0); children(); }
  part("front", turn = [90, 0, 0]) difference() { translate([-w / 2, -d / 2, 0]) cube([w, t, h]); below(1); upright(1); children(); }
  part("back", turn = [90, 0, 0]) difference() { translate([-w / 2, d / 2 - t, 0]) cube([w, t, h]); below(1); upright(1); children(); }
  part("left", turn = [0, 90, 0]) difference() { translate([-w / 2, -d / 2, 0]) cube([t, d, h]); beside(1); upright(0); children(); }
  part("right", turn = [0, 90, 0]) difference() { translate([w / 2 - t, -d / 2, 0]) cube([t, d, h]); beside(1); upright(0); children(); }
  if (lid) { part("lid") difference() { translate([-w / 2, -d / 2, h]) cube([w, d, t]); children(); } part("lid inside") difference() { translate([-w / 2 + t + 0.4, -d / 2 + t + 0.4, h - t]) cube([w - 2 * t - 0.8, d - 2 * t - 0.8, t]); children(); } }
}
// Cap that is screwed on thread(d, pitch, h) at the same place: open below, closed above, ribs for the fingers.
module screw_cap(d, pitch, h, wall = 2.4, top = 2.4) {
  D = d + 0.8 + 2 * wall; n = floor(D * 0.7);
  difference() {
    union() { cylinder(d = D, h = h + 0.4 + top); for (i = [0 : n - 1]) rotate(360 * i / n) translate([D / 2 - 0.3, 0, 0]) cylinder(d = 2, h = h + 0.4 + top - 1, $fn = 12); }
    thread(d, pitch, h + 0.4, clear = 0.4);
  }
}
// Spur gear. Two gears run together when mod is the same and their middles are gear_distance(teeth1, teeth2, mod) apart. helix: slant in degrees; herringbone = true needs no thrust.
function gear_distance(a, b, mod = 2) = (a + b) * mod / 2;
function gear_outside(teeth, mod = 2) = (teeth + 2) * mod;
function inv(rb, r) = r <= rb ? 0 : tan(acos(rb / r)) * 180 / PI - acos(rb / r);
module gear2d(teeth, mod = 2, play = 0.2) {
  rp = teeth * mod / 2; rb = rp * cos(20); ra = rp + mod; rf = rp - 1.25 * mod; s = 7; r0 = max(rb, rf); half = 90 / teeth - play / rp / 4 * 180 / PI + inv(rb, rp);
  flank = [for (i = [0 : s]) let (r = r0 + (ra - r0) * i / s) [r, half - inv(rb, r)]];
  foot = min(half + (rf < rb ? 0.12 * 180 / teeth : 0), 172 / teeth);
  tooth = concat([[rf, -foot]], [for (f = flank) [f[0], -f[1]]], [for (i = [s : -1 : 0]) flank[i]], [[rf, foot]]);
  polygon([for (t = [0 : teeth - 1], q = tooth) [q[0] * cos(360 * t / teeth + q[1]), q[0] * sin(360 * t / teeth + q[1])]]);
}
module gear(teeth, mod = 2, h = 8, bore = 5, helix = 0, herringbone = false, play = 0.2) {
  tw = h * tan(helix) / (teeth * mod / 2) * 180 / PI;
  difference() {
    if (herringbone) { linear_extrude(height = h / 2, twist = tw / 2, slices = 8) gear2d(teeth, mod, play); translate([0, 0, h]) mirror([0, 0, 1]) linear_extrude(height = h / 2, twist = tw / 2, slices = 8) gear2d(teeth, mod, play); }
    else if (helix != 0) linear_extrude(height = h, twist = tw, slices = 12) gear2d(teeth, mod, play);
    else linear_extrude(height = h) gear2d(teeth, mod, play);
    if (bore > 0) hole(bore, h);
  }
}
// Straight row of teeth along x; the pitch line is at y = 0, the back at y = -back.
module rack(teeth, mod = 2, h = 8, back = 6, play = 0.2) {
  p = PI * mod; t = tan(20); w = p / 4 - play / 4;
  linear_extrude(height = h) translate([-teeth * p / 2, 0]) polygon(concat([[0, -back]], [for (i = [0 : teeth - 1]) let (x = (i + 0.5) * p) each [[x - w - 1.25 * mod * t, -1.25 * mod], [x - w + mod * t, mod], [x + w - mod * t, mod], [x + w + 1.25 * mod * t, -1.25 * mod]]], [[teeth * p, -back]]));
}
// Springy tongue that stands up, w wide along y, with its hook to +x. The hole for it is snap_hole().
module snap(l = 12, w = 8, t = 1.8, hook = 1) { translate([0, w / 2, 0]) rotate([90, 0, 0]) linear_extrude(height = w) polygon([[-t, 0], [0.8, 0], [0, 1.2], [0, l - 2.6 * hook], [hook, l - 1.8 * hook], [hook, l - 1.4 * hook], [-t * 0.35, l], [-t, l]]); }
module snap_hole(l = 12, w = 8, hook = 1, clear = 0.3) { translate([-0.01, -w / 2 - clear, l - 2.6 * hook - clear]) cube([hook + 2 * clear, w + 2 * clear, 2.6 * hook + 2 * clear]); }
// Hinge printed in one go, open and flat: along x, the axis at y = 0, z = r. side = 1 or -1 for one half alone.
module hinge(l = 60, leaf = 25, t = 3, r = 4, knuckles = 5, clear = 0.4, side = 0) {
  k = (l - (knuckles - 1) * clear) / knuckles; pin = r * 0.5;
  module at(i) { translate([-l / 2 + i * (k + clear), 0, r]) rotate([0, 90, 0]) children(); }
  module half(s, first) {
    difference() {
      union() {
        translate([-l / 2, s > 0 ? r + clear : -leaf, 0]) cube([l, leaf - r - clear, t]);
        for (i = [first : 2 : knuckles - 1]) { at(i) cylinder(r = r, h = k, $fn = 48); translate([-l / 2 + i * (k + clear), s > 0 ? 0 : -r - clear - 0.01, 0]) cube([k, r + clear + 0.01, t]); }
      }
      if (first == 1) for (i = [1 : 2 : knuckles - 1]) at(i) translate([0, 0, -0.01]) cylinder(r = pin + clear, h = k + 0.02, $fn = 48);
    }
    if (first == 0) at(0) cylinder(r = pin, h = l, $fn = 48);
  }
  if (side >= 0) half(1, 0);
  if (side <= 0) half(-1, 1);
}
// Letters that stand up from z = 0, their middle at 0, 0.
module label(words, size = 10, h = 1, w = 0) { linear_extrude(height = h) resize([w, 0], auto = w > 0) text(str(words), size = size, font = "Liberation Sans:style=Bold", halign = "center", valign = "center"); }
// Three-cornered rib: a along x, b up z, t thick, in the corner at 0, 0, 0.
module rib(a, b, t = 3) { translate([0, t / 2, 0]) rotate([90, 0, 0]) linear_extrude(height = t) polygon([[0, 0], [a, 0], [0, b]]); }
// Hollow round filling l long along y for the inner corner between a floor and a wall that stands at x = 0.
module cove(r, l) { translate([0, l / 2, 0]) rotate([90, 0, 0]) linear_extrude(height = l) difference() { square(r); translate([r, r]) circle(r = r, $fn = 64); } }
// Many of the same, round the middle.
module row(n, step) { for (i = [0 : n - 1]) translate([(i - (n - 1) / 2) * step, 0, 0]) children(); }
module grid(nx, ny, dx, dy) { for (i = [0 : nx - 1], j = [0 : ny - 1]) translate([(i - (nx - 1) / 2) * dx, (j - (ny - 1) / 2) * dy, 0]) children(); }
module around(n, r = 0) { for (i = [0 : n - 1]) rotate([0, 0, 360 * i / n]) translate([r, 0, 0]) children(); }
module both(v = [1, 0, 0]) { children(); mirror(v) children(); }
// To be cut away: six-sided holes in a field of w by d, with bars between them.
module honeycomb(size, cell = 8, bar = 1.6) {
  s = cell + bar; dy = s * cos(30); nx = floor((size[0] - cell) / s / 2); ny = floor((size[1] - cell * 1.1547) / dy / 2);
  for (j = [-ny : ny], i = [-nx : nx]) let (x = i * s + (j % 2 == 0 ? 0 : s / 2)) if (abs(x) <= (size[0] - cell) / 2 + 0.01) translate([x, j * dy, -0.01]) rotate([0, 0, 30]) cylinder(d = cell * 1.1547, h = size[2] + 0.02, $fn = 6);
}
`;

const PROGRAM = new Reader(SOURCE).program();
const OWN = new Map(PROGRAM.filter((s) => s.name && s.do !== 'call').map((s) => [s.name, s]));
/** Each piece of the text with what it needs of the others. */
const PIECES = (() => {
  const lines = SOURCE.split('\n'), heads = PROGRAM.map((s) => s.line - 1), out = new Map();
  PROGRAM.forEach((s, i) => { let from = heads[i]; while (from > 0 && lines[from - 1].startsWith('//')) from--; let to = i + 1 < heads.length ? heads[i + 1] : lines.length; while (to > heads[i] + 1 && (!lines[to - 1] || lines[to - 1].startsWith('//'))) to--; out.set(s.name, lines.slice(from, to).join('\n')); });
  for (const [name, text] of out) out.set(name, { text, needs: [...OWN.keys()].filter((o) => o !== name && new RegExp(`\\b${o}\\b`).test(text.replace(/^\/\/.*$/gm, ''))) });
  return out;
})();

/** The pieces that a source uses, as text to stand before it. What it defines itself is left out. */
function used(source) {
  const own = new Set([...source.matchAll(/\b(?:module|function)\s+(\w+)/g)].map((m) => m[1])), take = new Set(), add = (n) => { if (!take.has(n)) { take.add(n); PIECES.get(n).needs.forEach(add); } };
  for (const n of PIECES.keys()) if (!own.has(n) && new RegExp(`\\b${n}\\s*\\(`).test(source)) add(n);
  return [...PIECES].filter(([n]) => take.has(n)).map(([, p]) => p.text).join('\n');
}

module.exports = { SOURCE, PROGRAM, NAMES: [...OWN.keys()], used };
