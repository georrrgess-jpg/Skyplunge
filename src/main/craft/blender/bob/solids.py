"""Solid things: boxes, turned and swept shapes, plates with holes, text. All are closed, face outwards and have soft edges."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import base
from .base import finish, from_bm, solid, spline, vec


def box(size=1, at=(0, 0, 0), bevel=None, **k):
  """A block. size: a number or (x, y, z); bevel: width of the rounded edges, 0 for sharp."""
  sx, sy, sz = (size,) * 3 if isinstance(size, (int, float)) else size
  x, y, z = sx / 2, sy / 2, sz / 2
  v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
  o = solid('Box', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], fix=False)
  return finish(o, at=at, edge=bevel, **k)


AXES = {'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'z': Matrix.Identity(4)}


def lathe(profile, sides=64, curve=False, at=(0, 0, 0), bevel=0, axis='z', angle=35, **k):
  """Turned on a lathe: profile is [(radius, z), …] from the bottom up. For something hollow go up outside and down again inside.
  curve=True draws a smooth line through the points."""
  P = [(max(0.0, float(r)), float(z)) for r, z in profile]
  if curve:
    P = [(max(0.0, r), z) for r, z in spline(P, 6)]
  big = max(max(r for r, _ in P), 1e-9)
  P = [p for i, p in enumerate(P) if not i or math.dist(p, P[i - 1]) > big * 1e-5]
  closed = math.dist(P[0], P[-1]) < big * 1e-4
  if closed:
    P.pop()
  closed = closed or len(P) > 3 and min(P[0][0], P[-1][0]) > big * 1e-5 and abs(P[0][1] - P[-1][1]) < big * 0.02
  verts, rings, faces = [], [], []
  for r, z in P:
    if r < big * 1e-5:
      rings.append([len(verts)] * sides)
      verts.append((0, 0, z))
    else:
      rings.append(list(range(len(verts), len(verts) + sides)))
      verts += [(r * math.cos(2 * math.pi * i / sides), r * math.sin(2 * math.pi * i / sides), z) for i in range(sides)]
  pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
  for a, b in pairs:
    for i in range(sides):
      j = (i + 1) % sides
      f = [a[i], a[j], b[j], b[i]]
      f = [x for n, x in enumerate(f) if x not in f[:n]]
      if len(f) > 2:
        faces.append(f)
  if not closed:
    for ring, r in ((rings[0], P[0][0]), (rings[-1], P[-1][0])):
      if r >= big * 1e-5:
        faces.append(ring)
  o = solid('Turned', verts, faces)
  if axis != 'z':
    o.data.transform(AXES[axis])
  return finish(o, at=at, edge=bevel, angle=angle, **k)


def cylinder(r=0.5, h=1, at=(0, 0, 0), r2=None, axis='z', sides=64, bevel=None, **k):
  """A cylinder, or a cone when the upper radius r2 differs. axis: 'x', 'y' or 'z'; few sides give a hexagon and the like."""
  top = r if r2 is None else r2
  o = lathe([(0, -h / 2), (r, -h / 2), (top, h / 2), (0, h / 2)], sides=sides, axis=axis, bevel=0, angle=30)
  _merge_caps(o)
  return finish(o, at=at, edge=bevel, angle=30 if sides > 12 else 20, **k)


def _merge_caps(o):
  bm = bmesh.new()
  bm.from_mesh(o.data)
  bmesh.ops.dissolve_limit(bm, angle_limit=0.001, verts=bm.verts, edges=bm.edges)
  bm.to_mesh(o.data)
  bm.free()


def cone(r=0.5, h=1, at=(0, 0, 0), tip=0.0, **k):
  return cylinder(r, h, at, r2=tip, **k)


def sphere(r=0.5, at=(0, 0, 0), detail=4, **k):
  """A ball; r may be (rx, ry, rz) for an egg or a disc."""
  rs = (r,) * 3 if isinstance(r, (int, float)) else r
  bm = bmesh.new()
  bmesh.ops.create_cube(bm, size=1)
  bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2 ** detail - 1, use_grid_fill=True)
  for v in bm.verts:  # evenly spread, no poles
    a, b, c = (x * 2 for x in v.co)
    n = Vector((a * math.sqrt(max(0, 1 - b * b / 2 - c * c / 2 + b * b * c * c / 3)), b * math.sqrt(max(0, 1 - c * c / 2 - a * a / 2 + c * c * a * a / 3)), c * math.sqrt(max(0, 1 - a * a / 2 - b * b / 2 + a * a * b * b / 3))))
    v.co = Vector((n.x * rs[0], n.y * rs[1], n.z * rs[2]))
  return finish(from_bm('Ball', bm), at=at, edge=0, angle=180, **k)


def torus(r=0.5, thick=0.1, at=(0, 0, 0), axis='z', sides=64, squash=1.0, **k):
  """A ring: r to the middle of the material, thick is the radius of the material."""
  return lathe([(r + thick * math.cos(a), thick * squash * math.sin(a)) for a in [2 * math.pi * i / 20 for i in range(21)]], sides=sides, at=at, axis=axis, angle=180, **k)


def _frames(path, closed=False):
  """Directions along a path without a twist: (tangent, side, up) for each point."""
  n, out = len(path), []
  tan = []
  for i in range(n):
    a, b = (path[(i - 1) % n], path[(i + 1) % n]) if closed else (path[max(0, i - 1)], path[min(n - 1, i + 1)])
    t = b - a
    tan.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
  t = tan[0]
  up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
  side = t.cross(up).normalized()
  for i in range(n):
    if i:
      q = tan[i - 1].rotation_difference(tan[i])
      side = q @ side
    side = (side - tan[i] * side.dot(tan[i])).normalized()
    out.append((tan[i], side, side.cross(tan[i])))
  return out


def tube(points, r=0.05, curve=True, closed=False, sides=20, caps='round', profile=None, at=(0, 0, 0), bevel=0, steps=8, **k):
  """Something bent along a line: wires, handles, limbs, tails. r: one radius or one for each point. curve=False keeps corners.
  profile: [(x, y), …] for another cross-section than a circle. caps: 'round' or 'flat'."""
  pts = [vec(p) for p in points]
  rs = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
  if len(rs) != len(pts):
    rs = [rs[min(len(rs) - 1, round(i * (len(rs) - 1) / max(1, len(pts) - 1)))] for i in range(len(pts))]
  rows = [(*p, q) for p, q in zip(pts, rs)]
  if curve and len(rows) > 2:
    rows = spline(rows, steps, closed)
  P, R = [Vector(x[:3]) for x in rows], [max(1e-6, x[3]) for x in rows]
  F = _frames(P, closed)
  shape = [Vector(p) for p in profile] if profile else [Vector((math.cos(2 * math.pi * i / sides), math.sin(2 * math.pi * i / sides))) for i in range(sides)]
  n, rings = len(shape), []
  scale = (lambda q: q) if not profile else (lambda q: q / max(R[0], 1e-9) if isinstance(r, (list, tuple)) else 1)
  if caps == 'round' and not closed and not profile:
    for a in (80, 60, 40, 20):
      rings.append((P[0] - F[0][0] * R[0] * math.sin(math.radians(a)), F[0], R[0] * math.cos(math.radians(a))))
  rings += list(zip(P, F, R))
  if caps == 'round' and not closed and not profile:
    for a in (20, 40, 60, 80):
      rings.append((P[-1] + F[-1][0] * R[-1] * math.sin(math.radians(a)), F[-1], R[-1] * math.cos(math.radians(a))))
  verts = [c + (f[1] * s.x + f[2] * s.y) * scale(q) for c, f, q in rings for s in shape]
  m = len(rings)
  faces = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for i in range(m if closed else m - 1) for j in range(n)]
  if not closed:
    faces += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
  return finish(solid('Tube', verts, faces), at=at, edge=bevel, angle=50 if profile else 60, **k)


def capsule(a, b, r=0.1, r2=None, **k):
  """A limb with round ends from a to b, r at a and r2 at b."""
  return tube([a, b], [r, r if r2 is None else r2], curve=False, **k)


def loft(sections, sides=40, square=0, curve=True, caps='round', steps=6, at=(0, 0, 0), **k):
  """A body through cross-sections, the way to make animals, bottles, boats, cars, shoes: [(x, y, z, width, height), …], where width
  and height are half sizes. Along y or z width goes along x; along x it goes along y. square 0 is an ellipse, 1 nearly a box;
  a section may have its own as a sixth value."""
  rows = [tuple(s) + ((square,) if len(s) == 5 else ()) for s in sections]
  if curve and len(rows) > 2:
    rows = [(*r[:3], max(1e-5, r[3]), max(1e-5, r[4]), base.clamp(r[5])) for r in spline(rows, steps)]
  P = [Vector(r[:3]) for r in rows]
  way = P[-1] - P[0]
  main = max(range(3), key=lambda i: abs(way[i]))
  side0 = Vector((0, 1, 0)) if main == 0 else Vector((1, 0, 0))
  rings = []
  for i, p in enumerate(P):
    t = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)])
    t = t.normalized() if t.length > 1e-9 else way.normalized()
    s = (side0 - t * side0.dot(t)).normalized()
    u = t.cross(s) if main != 1 else s.cross(t)
    if main == 2 and u.y < 0 or main != 2 and u.z < 0:
      u = -u
    rings.append((p, s, u, *rows[i][3:6], t))
  if caps == 'round':
    def cap(ring, sign):
      p, s, u, w, h, q, t = ring
      d = min(w, h)
      return [(p + t * sign * d * 0.7 * math.sin(math.radians(a)), s, u, w * math.cos(math.radians(a)), h * math.cos(math.radians(a)), q, t) for a in (25, 48, 66, 80)]
    rings = cap(rings[0], -1)[::-1] + rings + cap(rings[-1], 1)
  verts = []
  for p, s, u, w, h, q, _t in rings:
    e = 1 - 0.8 * q
    for i in range(sides):
      a = 2 * math.pi * i / sides
      c, d = math.cos(a), math.sin(a)
      verts.append(p + s * (w * math.copysign(abs(c) ** e, c)) + u * (h * math.copysign(abs(d) ** e, d)))
  m, n = len(rings), sides
  faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)] + [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
  k.setdefault('angle', 50)
  return finish(solid('Body', verts, faces), at=at, edge=k.pop('bevel', 0), **k)


def _curve(splines, depth, bevel, res=4):
  cu = bpy.data.curves.new('Outline', 'CURVE')
  cu.dimensions, cu.fill_mode, cu.extrude, cu.bevel_depth, cu.bevel_resolution = '2D', 'BOTH', max(0, depth / 2 - bevel), bevel, res
  cu.offset = -bevel
  for pts in splines:
    s = cu.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts):
      q.co = (p[0], p[1], 0, 1)
    s.use_cyclic_u = True
  return base.link(bpy.data.objects.new('Outline', cu))


def _solid_from_curve(o):
  o = base.apply(o)
  bm = bmesh.new()
  bm.from_mesh(o.data)
  size = max(max(abs(x) for x in v.co) for v in bm.verts) if bm.verts else 1
  bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 2e-5)
  bmesh.ops.dissolve_limit(bm, angle_limit=0.002, verts=bm.verts, edges=bm.edges)
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  bm.to_mesh(o.data)
  bm.free()
  o.data.materials.clear()
  return o


STAND = Matrix.Rotation(math.pi / 2, 4, 'X')


def plate(outline, thick=0.1, holes=(), bevel=None, curve=False, stand=False, at=(0, 0, 0), **k):
  """A flat piece cut out along an outline [(x, y), …] with holes [[(x, y), …], …]. curve=True rounds the outline.
  stand=True: it stands upright and faces the viewer, y of the outline is then the height. For logos, gears, brackets, silhouettes."""
  lines = [[vec(p) for p in l] for l in [outline, *holes]]
  if curve:
    lines = [spline([tuple(p) for p in l], 8, closed=True) for l in lines]
  size = min(max(p[i] for p in lines[0]) - min(p[i] for p in lines[0]) for i in (0, 1))
  b = min(thick * 0.12, size * 0.02) if bevel is None else min(bevel, thick * 0.49)
  o = _solid_from_curve(_curve(lines, thick, b))
  if stand:
    o.data.transform(STAND)
  o.name = 'Plate'
  return finish(o, at=at, edge=0, angle=30, **k)


def circle(r=1, at=(0, 0), sides=48, r2=None):
  """An outline for plate: a circle or an ellipse."""
  return [(at[0] + r * math.cos(2 * math.pi * i / sides), at[1] + (r2 or r) * math.sin(2 * math.pi * i / sides)) for i in range(sides)]


def rounded(w, h, r=0.1, at=(0, 0)):
  """An outline for plate: a rectangle with round corners."""
  r = min(r, w / 2, h / 2)
  return [(at[0] + sx * (w / 2 - r) + r * math.cos(math.radians(a)), at[1] + sy * (h / 2 - r) + r * math.sin(math.radians(a))) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in [a0 + 90 * i / 8 for i in range(9)]]


def star(points=5, r=1, inner=0.45, at=(0, 0)):
  return [(at[0] + q * math.sin(math.pi * i / points), at[1] + q * math.cos(math.pi * i / points)) for i in range(points * 2) for q in [r if i % 2 == 0 else r * inner]]


def polygon(sides=6, r=1, at=(0, 0), turn=0):
  return [(at[0] + r * math.sin(2 * math.pi * i / sides + math.radians(turn)), at[1] + r * math.cos(2 * math.pi * i / sides + math.radians(turn))) for i in range(sides)]


def gear(r=1, teeth=16, thick=0.3, hole=None, depth=None, **k):
  """A gear wheel; r is to the tips of the teeth."""
  d = depth or r * 2.2 / teeth
  hole = r * 0.25 if hole is None else hole
  out = []
  for i in range(teeth):
    for f, q in ((-0.27, r - d), (-0.14, r), (0.14, r), (0.27, r - d)):
      a = 2 * math.pi * (i + f) / teeth
      out.append((q * math.cos(a), q * math.sin(a)))
  return plate(out, thick, [circle(hole)] if hole else [], **{'bevel': thick * 0.06, **k})


FONTS = {'arial': 'arial.ttf', 'arial bold': 'arialbd.ttf', 'bold': 'arialbd.ttf', 'impact': 'impact.ttf', 'georgia': 'georgia.ttf', 'georgia bold': 'georgiab.ttf', 'times': 'times.ttf', 'segoe': 'segoeui.ttf', 'segoe bold': 'segoeuib.ttf',
  'verdana': 'verdana.ttf', 'comic': 'comic.ttf', 'courier': 'cour.ttf', 'script': 'segoesc.ttf', 'serif': 'georgiab.ttf', 'black': 'ariblk.ttf'}


def text(words, size=1, thick=0.2, bevel=None, stand=True, font=None, at=(0, 0, 0), align='CENTER', spacing=1.0, **k):
  """Letters as a solid. size is the height of a capital; stand=True faces the viewer. font: 'bold', 'serif', 'impact', 'script' …"""
  import os
  cu = bpy.data.curves.new('Text', 'FONT')
  file = os.path.join(os.environ.get('WINDIR', ''), 'Fonts', FONTS.get(str(font).lower(), '')) if font and os.environ.get('WINDIR') else ''
  if file and os.path.isfile(file):
    cu.font = bpy.data.fonts.load(file, check_existing=True)
  real = size / 0.7
  b = min(thick * 0.15, size * 0.02) if bevel is None else min(bevel, thick * 0.49, size * 0.05)
  cu.body, cu.size, cu.align_x, cu.align_y, cu.space_character = str(words), real, align, 'CENTER', spacing
  cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset, cu.resolution_u = max(0, thick / 2 - b), b, 3, -b * 0.6, 8
  o = _solid_from_curve(base.link(bpy.data.objects.new('Text', cu)))
  if stand:
    o.data.transform(STAND)
  o.name = f'Text {words}'[:40]
  o['bob_text'] = 1
  return finish(o, at=at, edge=0, angle=30, **k)


def sheet(size=(1, 1), height=None, cells=60, thick=0, at=(0, 0, 0), **k):
  """A surface with height(x, y) => z, such as a wavy flag or a blanket; thick makes it a solid."""
  w, d = (size, size) if isinstance(size, (int, float)) else size
  nx, ny = cells, max(2, round(cells * d / w))
  verts = [(w * (i / nx - 0.5), d * (j / ny - 0.5), height(w * (i / nx - 0.5), d * (j / ny - 0.5)) if height else 0) for j in range(ny + 1) for i in range(nx + 1)]
  faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
  o = solid('Sheet', verts, faces, fix=False)
  if thick:
    m = o.modifiers.new('Thickness', 'SOLIDIFY')
    m.thickness, m.offset = thick, -1
    base.apply(o)
  return finish(o, at=at, edge=0, angle=60, **k)


def cushion(size=(1, 1, 0.3), at=(0, 0, 0), puff=0.5, **k):
  """Something soft and stuffed: pillows, seats, mattresses. puff 0 is a rounded block, 1 a ball."""
  sx, sy, sz = (s / 2 for s in size)
  o = sphere(1, detail=5)
  e = 0.28 + 0.72 * puff
  for v in o.data.vertices:
    x, y, z = v.co
    m = max(abs(x), abs(y), 1e-9)
    flat = (abs(x) ** 2 + abs(y) ** 2) ** 0.5
    s = flat / m if flat > 1e-9 else 1
    s = 1 + (s - 1) * (1 - puff * 0.5)
    v.co = (math.copysign(abs(x * s) ** e, x) * sx, math.copysign(abs(y * s) ** e, y) * sy, math.copysign(abs(z) ** (0.55 + 0.35 * puff), z) * sz)
  k.setdefault('name', 'Cushion')
  return finish(o, at=at, edge=0, angle=180, **k)
