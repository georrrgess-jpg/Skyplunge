"""Things that are asked for again and again and are tedious to build: wheels, a car, plants, books, a sofa, lamps, curtains, steam, fire."""
import math
import random

import bpy
from mathutils import Matrix, Vector

from . import base, combine, stage
from .base import bounds, finish, tag, vec
from .materials import make, paint
from .solids import box, capsule, circle, cone, cushion, cylinder, lathe, loft, plate, rounded, sheet, solid, sphere, torus, tube


def wheel(r=0.33, width=0.22, at=(0, 0, 0), spokes=5, rim='aluminium', tyre='rubber', axis='x', style='sport'):
  """A wheel with tyre, rim, spokes and hub. style: sport, truck, retro."""
  w = width / 2
  t = lathe([(r * 0.70, -w * 0.86), (r * 0.80, -w), (r * 0.93, -w * 0.97), (r * 0.995, -w * 0.72), (r, -w * 0.3), (r, w * 0.3), (r * 0.995, w * 0.72), (r * 0.93, w * 0.97), (r * 0.80, w), (r * 0.70, w * 0.86), (r * 0.70, -w * 0.86)], axis=axis, sides=72, mat=tyre, name='Tyre', angle=50)
  grooves = [lathe([(r * 1.0005, z - w * 0.05), (r * 1.004, z - w * 0.05), (r * 1.004, z + w * 0.05), (r * 1.0005, z + w * 0.05)], axis=axis, sides=72, mat='#0c0c0d') for z in ()]
  R = r * 0.72
  ring = lathe([(R * 0.90, -w * 0.9), (R, -w * 0.92), (R * 1.02, -w * 0.84), (R * 0.97, -w * 0.7), (R * 0.97, w * 0.7), (R * 1.02, w * 0.84), (R, w * 0.92), (R * 0.90, w * 0.9), (R * 0.90, -w * 0.9)], axis=axis, sides=72, mat=rim, name='Rim', angle=30)
  parts = [t, ring, *grooves]
  turn = {'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'z': Matrix.Identity(4)}[axis]
  for side in (1, -1):
    z = side * w * 0.55
    if style == 'sport':
      for i in range(spokes):
        a = 2 * math.pi * i / spokes
        for da in (-0.17, 0.17):
          p = [(math.cos(a + da * 0.55) * R * 0.16, math.sin(a + da * 0.55) * R * 0.16, z), (math.cos(a + da) * R * 0.94, math.sin(a + da) * R * 0.94, z + side * w * 0.12)]
          parts.append(tube([turn @ Vector(q) for q in p], [R * 0.085, R * 0.055], curve=False, sides=8, mat=rim))
    else:
      disc = lathe([(0, z - w * 0.1), (R * 0.93, z - w * 0.1), (R * 0.93, z), (R * 0.6, z + side * w * (0.24 if style == 'retro' else -0.1)), (0, z + side * w * 0.3)], axis=axis, mat=rim, angle=30)
      parts.append(disc)
    parts.append(cylinder(R * 0.2, w * 0.35, at=turn @ Vector((0, 0, z)), axis=axis, mat=rim, sides=32))
  parts.append(cylinder(R * 0.60, w * 0.12, axis=axis, mat='gunmetal', bevel=0))
  if style == 'sport':
    parts.append(cylinder(R * 0.88, w * 0.04, axis=axis, mat='#101113', bevel=0))
  o = combine.join(parts, name='Wheel')
  o.location = vec(at)
  return o


CARS = {  # length, width, height, wheelbase, wheel radius, ground clearance; belt: height of the shoulder; roof from … to as share of the length
  'sport': (4.4, 1.9, 1.22, 2.6, 0.35, 0.13, 0.62, (0.30, 0.42, 0.62, 0.90)),
  'sedan': (4.7, 1.82, 1.43, 2.8, 0.33, 0.17, 0.66, (0.26, 0.40, 0.68, 0.86)),
  'hatchback': (4.0, 1.76, 1.48, 2.55, 0.32, 0.17, 0.64, (0.22, 0.38, 0.80, 0.97)),
  'suv': (4.6, 1.92, 1.72, 2.7, 0.38, 0.24, 0.62, (0.24, 0.37, 0.84, 0.97)),
  'mini': (3.2, 1.62, 1.45, 2.15, 0.30, 0.16, 0.62, (0.20, 0.36, 0.76, 0.95)),
}


def car(kind='sedan', color='#b3141c', at=(0, 0, 0), rot=None, trim='gunmetal', on=0.0, spokes=5):
  """A whole car, its nose towards -y. kind: sedan, sport, hatchback, suv, mini."""
  if kind not in CARS:
    raise ValueError(f'kind is one of {", ".join(CARS)}')
  L, W, H, WB, r, low, belt, (g0, g1, g2, g3) = CARS[kind]
  hw, body = W / 2, make('car paint', color)
  shoulder = H * belt
  y = lambda s: (s - 0.5) * L
  # The lower body: stations from nose to tail with half width, underside and upper side.
  nose = shoulder * (0.80 if kind == 'sport' else 0.90)
  st = [(0.0, 0.74, low + 0.14, nose - 0.17), (0.018, 0.86, low + 0.05, nose - 0.08), (0.06, 0.95, low, nose - 0.02), (0.16, 0.995, low, nose + 0.02), (g0 + 0.02, 1.0, low, shoulder), (0.5, 1.0, low, shoulder + 0.012), (g3 - 0.06, 1.0, low, shoulder + 0.02), (0.94, 0.965, low + 0.02, shoulder + (0.0 if kind in ('sedan', 'sport') else 0.02)), (0.982, 0.90, low + 0.08, shoulder - 0.05), (1.0, 0.80, low + 0.16, shoulder - 0.12)]
  rows = base.spline([(s * 10, w, a, b) for s, w, a, b in st], 6)
  n, verts, m = 40, [], len(rows)
  for s, w, a, b in rows:
    c, h = (a + b) / 2, (b - a) / 2
    for i in range(n):
      t = 2 * math.pi * i / n
      cx, cz = math.cos(t), math.sin(t)
      x = math.copysign(abs(cx) ** 0.36, cx) * hw * w
      z = c + math.copysign(abs(cz) ** 0.42, cz) * h
      # Sides that lean in above the shoulder line and a crease that catches the light.
      up = base.clamp((z - c) / max(h, 1e-6))
      x *= 1 - 0.075 * up ** 2.2 - 0.05 * base.clamp((c - z) / max(h, 1e-6)) ** 2
      if cz > 0.2:
        z += 0.030 * (1 - (x / hw) ** 2)
      verts.append((x, y(s / 10), z))
  faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)] + [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
  hull = finish(solid('Body', verts, faces), edge=0, angle=32, mat=body)
  front, rear = y(0.5) - WB / 2 - (0.02 if kind != 'sport' else -0.02) * L, y(0.5) + WB / 2 - 0.02 * L
  tw = W * 0.125
  for wy in (front, rear):
    combine.cut(hull, cylinder(r * 1.17, W * 1.2, at=(0, wy, r + 0.012), axis='x', bevel=0, sides=72, mat='#0b0c0d'))
  # The cabin: glass all around, a painted roof on top of it, pillars between.
  roof, foot = H, shoulder - 0.03
  def cabin(grow, zlo, zhi, mat, name):
    rings, k = [], 14
    for q in range(k + 1):
      t = zlo + (zhi - zlo) * q / k
      z = foot + (roof - foot) * t
      e = t ** 1.25
      f0, f1 = y(g0) + (y(g1) - y(g0)) * t ** 0.92, y(g3) + (y(g2) - y(g3)) * t ** (1.1 if kind in ('sedan', 'sport') else 1.7)
      half = hw * (0.90 - 0.20 * e) + grow
      rings.append((z + grow * (q == k), f0 - grow, f1 + grow, half))
    # rounded over at the top
    vs, ns = [], 48
    for i, (z, a, b, h) in enumerate(rings):
      for j in range(ns):
        t = 2 * math.pi * j / ns
        cx, cy = math.cos(t), math.sin(t)
        vs.append((math.copysign(abs(cx) ** 0.38, cx) * h * (1 - 0.06 * abs(cy) ** 3), (a + b) / 2 + math.copysign(abs(cy) ** 0.30, cy) * (b - a) / 2, z))
    fs = [(i * ns + j, i * ns + (j + 1) % ns, (i + 1) * ns + (j + 1) % ns, (i + 1) * ns + j) for i in range(k) for j in range(ns)]
    top = len(vs)
    z, a, b, h = rings[-1]
    for ring_, up in ((0.90, 0.020), (0.6, 0.036), (0.25, 0.042)):
      for j in range(ns):
        q = vs[(k * ns) + j]
        vs.append((q[0] * ring_, (a + b) / 2 + (q[1] - (a + b) / 2) * ring_, z + up))
    for i in range(3):
      p0 = k * ns if i == 0 else top + (i - 1) * ns
      p1 = top + i * ns
      fs += [(p0 + j, p0 + (j + 1) % ns, p1 + (j + 1) % ns, p1 + j) for j in range(ns)]
    fs += [tuple(range(top + 2 * ns, top + 3 * ns)), tuple(range(ns))]
    return finish(solid(name, vs, fs), edge=0, angle=40, mat=mat)
  glass = cabin(0, 0, 0.965, make('glossy black', '#0d1114', rough=0.03), 'Windows')
  shell = cabin(0.012, 0.0, 1.0, body, 'Roof')
  # Out of the painted shell the windows are cut: front, back, and two on each side.
  mid = y((g1 + g2) / 2)
  z0, z1 = foot + (roof - foot) * 0.13, foot + (roof - foot) * 0.86
  side = []
  lean0 = lambda t: y(g0) + (y(g1) - y(g0)) * t ** 0.92
  lean1 = lambda t: y(g3) + (y(g2) - y(g3)) * t ** (1.1 if kind in ('sedan', 'sport') else 1.7)
  pil, half = L * 0.030, mid + L * 0.012
  for a, b in (((lambda t: lean0(t) + pil * 1.5), (lambda t: half - pil * 0.45)), ((lambda t: half + pil * 0.45), (lambda t: lean1(t) - pil * 2.1))):
    if kind == 'sport' and a(0.5) > half:
      pass
    pts = [(a(0.13), z0), (b(0.13), z0), (b(0.5), (z0 + z1) / 2), (b(0.86), z1), (a(0.86), z1), (a(0.5), (z0 + z1) / 2)]
    p = plate(pts, W * 1.3, bevel=0)
    p.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    side.append(p)
  for y0, sgn in ((lean0, -1), (lean1, 1)):
    # windscreen and rear window are cut from the front and the back
    f = plate(rounded(W * 0.90, z1 - z0, 0.05, at=(0, (z0 + z1) / 2)), L * 0.22, stand=True, bevel=0)
    f.location.y = y0(0.45) + sgn * L * 0.045
    for v in f.data.vertices:
      t = (v.co.z - z0) / (z1 - z0)
      v.co.x *= 1 - 0.19 * t
    side.append(f)
  shell = base.apply(shell)
  keep = shell
  for s in side:
    combine.cut(keep, s)
  parts = [hull, glass, keep]
  # Doors, sills, lights, grille, mirrors, plate.
  zc = (low + shoulder) / 2
  black, clear = make('matte plastic', '#121314', rough=0.5), make('chrome')
  for s in (-1, 1):
    xs = s * hw
    for d in (lean0(0.0) + L * 0.055, half + L * 0.012, lean1(0.05) - L * 0.075):
      g = box((0.03, 0.007, shoulder - low - 0.17), at=(xs, d, zc + 0.05), bevel=0)
      combine.cut(hull, g)
    for d in (half - L * 0.03, half + L * 0.155):
      h = capsule((0, d - 0.075, shoulder - 0.115), (0, d + 0.075, shoulder - 0.115), 0.014, mat=body)
      combine.move(h, (xs * 1.2, 0, 0))
      combine.stick(h, hull, way=(-s, 0, 0), sink=-0.004)
      parts.append(h)
    m = loft([(0, 0.02, 0, 0.09, 0.05), (0, -0.05, 0.004, 0.10, 0.065), (0, -0.11, 0.0, 0.06, 0.04)], mat=body, square=0.3)
    m.location = (s * (hw * 0.90 + 0.10), lean0(0.18) + L * 0.055, shoulder + 0.075)
    parts += [m, capsule((s * hw * 0.80, lean0(0.18) + L * 0.055, shoulder + 0.01), (s * (hw * 0.90 + 0.06), lean0(0.18) + L * 0.05, shoulder + 0.06), 0.018, mat=black)]
    # headlight and tail light lie in the skin of the body
    hl = _patch(hull, [(s * hw * 0.50, nose - 0.115), (s * hw * 0.88, nose - 0.10), (s * hw * 0.90, nose - 0.175), (s * hw * 0.54, nose - 0.20)], -1, make('glass', '#f4f8ff', rough=0.05), y(0) - 0.4)
    dl = sphere((0.055, 0.03, 0.05), at=(s * hw * 0.70, y(0.03), nose - 0.15), mat=make('lamp', '#ffffff', glow=5))
    combine.stick(dl, hull, way=(0, 1, 0), sink=0.022)
    tl = _patch(hull, [(s * hw * 0.52, shoulder - 0.13), (s * hw * 0.86, shoulder - 0.12), (s * hw * 0.86, shoulder - 0.20), (s * hw * 0.52, shoulder - 0.205)], 1, make('glossy plastic', '#c01018', glow=0.8), y(1) + 0.4)
    parts += [x for x in (hl, dl, tl) if x]
    parts.append(box((0.05, WB - r * 2.6, 0.09), at=(s * (hw - 0.045), (front + rear) / 2, low + 0.045), mat=black, bevel=0.02))
  gr = _patch(hull, [(-hw * 0.44, low + 0.30), (hw * 0.44, low + 0.30), (hw * 0.50, low + 0.12), (-hw * 0.50, low + 0.12)], -1, black, y(0) - 0.4)
  rb = _patch(hull, [(-hw * 0.6, low + 0.22), (hw * 0.6, low + 0.22), (hw * 0.55, low + 0.10), (-hw * 0.55, low + 0.10)], 1, black, y(1) + 0.4)
  np = box((0.46, 0.012, 0.10), at=(0, y(1) + 0.3, (low + shoulder) / 2 + 0.02), mat='#eef0ee', bevel=0.004)
  combine.stick(np, hull, way=(0, -1, 0), sink=0.0)
  parts += [x for x in (gr, rb, np) if x]
  if gr:
    for i in range(4):
      z = low + 0.145 + i * 0.045
      b = _patch(hull, [(-hw * 0.46, z + 0.008), (hw * 0.46, z + 0.008), (hw * 0.46, z), (-hw * 0.46, z)], -1, make(trim), y(0) - 0.4, lift=0.012)
      parts.append(b)
  under = box((W * 0.80, L * 0.86, 0.10), at=(0, 0, low + 0.07), mat=black, bevel=0.03)
  parts.append(under)
  wheels = []
  for wy in (front, rear):
    for s in (-1, 1):
      wheels.append(wheel(r, tw * 2, at=(s * (hw - tw * 1.02), wy, r), spokes=spokes, style='sport' if kind != 'mini' else 'retro'))
  shell_ = combine.join([p for p in parts if p], name='Car body')
  g = combine.group('Car', shell_, wheels, at=at, rot=rot, on=on)
  return g


def _patch(hull, outline, way, mat, start, lift=0.004):
  """A piece laid onto the front or the back of a body, following its curve."""
  from mathutils.bvhtree import BVHTree
  tree = combine._tree_of(hull)
  (a, b, c, d), n, m, vs, fs = [Vector((p[0], p[1])) for p in outline], 14, 5, [], []
  for j in range(m + 1):
    for i in range(n + 1):
      u, v = i / n, j / m
      p = a.lerp(b, u).lerp(d.lerp(c, u), v)
      hit = tree.ray_cast(Vector((p.x, start, p.y)), Vector((0, -way, 0)))
      if not hit[0]:
        return None
      vs.append(hit[0] + Vector((0, way * lift, 0)))
  fs = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)]
  o = solid('Patch', vs, fs, fix=False)
  t = o.modifiers.new('t', 'SOLIDIFY')
  t.thickness, t.offset = 0.02, 0
  return finish(base.apply(o), edge=0, angle=40, mat=mat)


def plant(height=0.9, at=(0, 0, 0), kind='monstera', pot='#e8e2d8', seed=1, on=None, rot=None):
  """A plant in a pot. kind: monstera, snake, fern, cactus, succulent."""
  rnd, H = random.Random(seed), height
  pr, ph = H * 0.17, H * 0.30
  out = [lathe([(0, 0), (pr * 0.72, 0), (pr * 0.78, ph * 0.03), (pr, ph * 0.97), (pr * 0.99, ph), (pr * 0.90, ph), (pr * 0.86, ph * 0.9), (0, ph * 0.88)], mat=make('ceramic', pot), angle=40), lathe([(0, ph * 0.87), (pr * 0.89, ph * 0.87), (pr * 0.88, ph * 0.90), (0, ph * 0.915)], mat='soil')]
  z0, green = ph * 0.9, '#3f7d3c'
  def leaf(p, d, l, w, droop, color, cuts=False, thick=0.01):
    n, vs, fs = 9, [], []
    side = d.cross(Vector((0, 0, 1))).normalized() if d.xy.length > 1e-6 else Vector((1, 0, 0))
    for i in range(n):
      t = i / (n - 1)
      half = w * math.sin(math.pi * (0.06 + 0.90 * t ** 0.75)) ** 0.85 * (0.62 if cuts and i in (3, 5) else 1)
      c = p + d * l * t - Vector((0, 0, droop * l * t * t))
      vs += [c + side * half - Vector((0, 0, half * 0.25)), c, c - side * half - Vector((0, 0, half * 0.25))]
    for i in range(n - 1):
      for k in (0, 1):
        fs.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    o = solid('Leaf', vs, fs, fix=False)
    m = o.modifiers.new('t', 'SOLIDIFY')
    m.thickness = H * thick
    return finish(o, edge=0, soft=2, mat=make('leaf', color, rough=0.35))
  if kind == 'monstera':
    for i in range(11):
      a, up = i * 2.4, 0.35 + 0.65 * (1 - i / 11)
      d = Vector((math.cos(a), math.sin(a), 0))
      tip = Vector((0, 0, z0)) + d * H * rnd.uniform(0.14, 0.30) * (1.2 - up * 0.6) + Vector((0, 0, (H - z0) * up * 0.88))
      out.append(tube([(d * pr * 0.3 + Vector((0, 0, z0 - 0.01 * H)))[:], (tip * 0.5 + Vector((0, 0, z0 * 0.7)))[:], tip[:]], H * 0.008, sides=8, mat='#5d8a45'))
      out.append(leaf(tip - d * H * 0.02, (d + Vector((0, 0, 0.35))).normalized(), H * rnd.uniform(0.24, 0.32), H * rnd.uniform(0.095, 0.13), 0.75, base.shade(green, rnd.uniform(0.8, 1.25)), cuts=True))
  elif kind == 'snake':
    for i in range(12):
      a, r = i * 2.4, pr * 0.55 * math.sqrt((i + 0.5) / 12)
      d = Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, 1)).normalized()
      out.append(leaf(Vector((math.cos(a) * r, math.sin(a) * r, z0 - 0.02 * H)), d, (H - z0) * rnd.uniform(0.6, 1.0), H * 0.035, 0.0, base.shade('#4c7a45', rnd.uniform(0.8, 1.3)), thick=0.014))
  elif kind == 'fern':
    for i in range(26):
      a, up = i * 2.4, rnd.uniform(0.5, 1.4)
      d = Vector((math.cos(a), math.sin(a), up)).normalized()
      out.append(leaf(Vector((0, 0, z0)), d, H * rnd.uniform(0.45, 0.62), H * 0.035, 0.7, base.shade('#5a9a45', rnd.uniform(0.75, 1.25)), thick=0.006))
  elif kind == 'cactus':
    def ribbed(h, r, at_):
      o = lathe([(0, 0), (r * 0.8, h * 0.01), (r, h * 0.15), (r, h * 0.75), (r * 0.75, h * 0.93), (0, h)], sides=96, curve=True)
      for v in o.data.vertices:
        v.co.xy *= 1 + 0.10 * math.cos(math.atan2(v.co.y, v.co.x) * 12)
      base.smooth(o, 180)
      return finish(o, at=at_, edge=0, angle=180, mat=make('leaf', '#4b8a55', rough=0.5))
    out.append(ribbed((H - z0) * 1.0, H * 0.085, (0, 0, z0 - 0.01 * H)))
    for s, z, l in ((1, 0.42, 0.34), (-1, 0.30, 0.28)):
      p = Vector((s * H * 0.07, 0, z0 + (H - z0) * z))
      out.append(tube([p[:], (p + Vector((s * H * 0.12, 0, H * 0.01)))[:], (p + Vector((s * H * 0.145, 0, H * 0.07)))[:], (p + Vector((s * H * 0.145, 0, H * l)))[:]], H * 0.045, sides=24, mat=make('leaf', '#4b8a55', rough=0.5)))
    out.append(sphere(H * 0.03, at=(0, 0, H * 0.985), mat='#e8628a'))
  else:
    for i in range(34):
      a, t = i * 2.4, i / 34
      d = Vector((math.cos(a), math.sin(a), 0.25 + 2.4 * (1 - t) ** 2)).normalized()
      out.append(leaf(Vector((0, 0, z0 + H * 0.02 * (1 - t))), d, H * (0.12 + 0.17 * t), H * 0.045, -0.25, base.shade('#7fae8a', 0.8 + 0.4 * t), thick=0.03))
  return combine.group('Plant', out, at=at, rot=rot, on=on)


def books(n=5, at=(0, 0, 0), size=0.24, lying=False, seed=1, colors=None, on=None, rot=None):
  """Books in a row along x with their backs to the viewer, or lying on a pile."""
  rnd = random.Random(seed)
  colors = colors or ['#b5483a', '#2f5d7c', '#d9a441', '#3f6b4f', '#e8dcc4', '#6a4a7a', '#26323f', '#c77b4a']
  out, x = [], 0.0
  for i in range(n):
    h, w, t = size * rnd.uniform(0.82, 1.05), size * rnd.uniform(0.62, 0.74), size * rnd.uniform(0.10, 0.2)
    c = colors[(i + seed) % len(colors)]
    # built standing, its back to -y
    cover = [box((t * 0.09, w, h), at=(s * t * 0.455, 0, h / 2), mat=c, bevel=t * 0.03) for s in (-1, 1)]
    back = box((t, t * 0.12, h), at=(0, -w / 2 + t * 0.06, h / 2), mat=c, bevel=t * 0.05)
    pages = box((t * 0.84, w * 0.94, h * 0.955), at=(0, -w * 0.005, h / 2), mat='#f1e8d4', bevel=0)
    bands = [box((t * 1.02, t * 0.13, h * 0.012), at=(0, -w / 2 + t * 0.06, h * z), mat=make('gold'), bevel=0) for z in (0.14, 0.80, 0.86)]
    b = combine.join(cover + [back, pages] + bands, name='Book')
    if lying:
      b.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((0, 0, -h / 2)))
      b.location.z = x + t / 2
      b.rotation_euler.z = math.radians(rnd.uniform(-14, 14))
    else:
      b.location.x = x + t / 2
    x += t * 1.015
    out.append(b)
  if not lying:
    for b in out:
      b.location.x -= x / 2
  return combine.group('Books', out, at=at, rot=rot, on=on)


def sofa(width=2.0, at=(0, 0, 0), color='#7d8f8a', seats=2, mat='linen', legs='walnut', rot=None, pillows=('#e3b04b', '#e9e1d2')):
  """Looks towards -y. seats=1 gives an armchair (width about 0.95)."""
  W, D, m = width, 0.92, make(mat, color)
  arm = 0.17
  inner = W - 2 * arm
  out = [box((W - 0.04, D - 0.06, 0.20), at=(0, 0, 0.24), mat=m, bevel=0.03), cushion((W - 0.02, 0.26, 0.66), at=(0, D / 2 - 0.13, 0.47), puff=0.10, mat=m)]
  for s in (-1, 1):
    out.append(cushion((arm + 0.02, D, 0.44), at=(s * (W / 2 - arm / 2), 0, 0.38), puff=0.10, mat=m))
  w = inner / seats
  for i in range(seats):
    x = -inner / 2 + w * (i + 0.5)
    out.append(cushion((w - 0.005, D - 0.22, 0.20), at=(x, -0.10, 0.42), puff=0.20, mat=m))
    c = cushion((w - 0.01, 0.22, 0.46), at=(x, D / 2 - 0.32, 0.70), puff=0.30, mat=m)
    c.rotation_euler.x = math.radians(-10)
    out.append(c)
  for i, c in enumerate(pillows or ()):
    s = -1 if i % 2 == 0 else 1
    if i < 2 * seats:
      p = cushion((0.42, 0.15, 0.40), at=(s * (inner / 2 - 0.24), D / 2 - 0.47, 0.70), puff=0.55, mat=make(mat, c))
      p.rotation_euler = (math.radians(-18), math.radians(s * 6), math.radians(s * -10))
      out.append(p)
  for sx in (-1, 1):
    for sy in (-1, 1):
      out.append(cone(0.024, 0.15, at=(sx * (W / 2 - 0.12), sy * (D / 2 - 0.12), 0.075), mat=legs, rot=(180, 0, 0), tip=0.016))
  return combine.group('Sofa', out, at=at, rot=rot)


def lamp(height=1.5, at=(0, 0, 0), kind='floor', color='#f3e8d2', metal='brass', on=None, lit=True):
  """kind: floor, table, hanging (then `at` is where it hangs from)."""
  H = height
  if kind == 'hanging':
    out = [tube([(0, 0, 0), (0, 0, -H)], H * 0.004, curve=False, sides=8, mat='#1b1b1b'), lathe([(0.02, -H + 0.02), (0.05, -H), (0.20, -H - 0.17), (0.205, -H - 0.18), (0.195, -H - 0.17), (0.045, -H - 0.005), (0.02, -H + 0.005)], mat=make('painted wood', color) if color != '#f3e8d2' else metal), sphere(0.055, at=(0, 0, -H - 0.10), mat=make('lamp') if lit else 'frosted glass')]
    g = tag(combine.group('Lamp', out, at=at), 'bob_air')
    b = vec(at) + Vector((0, 0, -H - 0.20))
    lit and stage.light('point', at=b, power=0.0, size=0.1) and None
    if lit:
      stage.NOTE['extra'][-1:] = [('point', b, b + Vector((0, 0, -1)), 1.2, 0.12, '#ffd9a0')]
    return g
  r = H * (0.13 if kind == 'floor' else 0.36)
  sh = H * (0.19 if kind == 'floor' else 0.42)
  out = [lathe([(0, 0), (r * 0.85, 0), (r * 0.87, H * 0.01), (r * 0.80, H * 0.018), (0, H * 0.025)], mat=metal), cylinder(H * 0.007 if kind == 'floor' else H * 0.02, H - sh * 0.6, at=(0, 0, (H - sh * 0.6) / 2), mat=metal, sides=24)]
  if kind == 'table':
    out.append(lathe([(0, 0.02 * H), (r * 0.5, 0.05 * H), (r * 0.62, 0.22 * H), (r * 0.30, 0.44 * H), (r * 0.14, 0.52 * H), (0, 0.53 * H)], curve=True, mat='glazed ceramic'))
  shade_ = lathe([(r * 1.08, H - sh), (r * 0.78, H), (r * 0.77, H), (r * 1.07, H - sh)], mat=make('cotton', color, glow=0.9 if lit else 0), angle=20)
  bulb = sphere(H * 0.022 if kind == 'floor' else H * 0.05, at=(0, 0, H - sh * 0.5), mat=make('lamp') if lit else 'frosted glass')
  for a in range(3):
    t = a * 2 * math.pi / 3
    out.append(tube([(0, 0, H - sh * 0.62), (math.cos(t) * r * 0.79, math.sin(t) * r * 0.79, H - sh * 0.03)], H * 0.002, curve=False, sides=6, mat=metal))
  g = combine.group('Lamp', out + [shade_, bulb], at=at, on=on)
  if lit:
    p = base.world(g).translation + Vector((0, 0, H - sh * 0.5))
    stage.NOTE['extra'].append(('point', p, p + Vector((0, 0, -1)), 0.55, 0.1, '#ffd9a0'))
  return g


def curtain(size=(1.0, 2.2), at=(0, 0, 0), color='#e9dfcd', folds=7, mat='linen'):
  """Hangs in folds in the x-z plane; at is the middle of its upper edge."""
  w, h = size
  o = sheet((w, h), height=lambda x, y: 0.045 * math.sin((x / w + 0.5) * folds * 2 * math.pi) * (0.7 + 0.3 * (0.5 - y / h)) + 0.012 * math.sin(x * 31 + y * 2), cells=folds * 14, thick=0.004)
  o.data.transform(Matrix.Translation((0, 0, -h / 2)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
  return finish(o, at=at, edge=0, angle=180, mat=make(mat, color), name='Curtain')


def steam(at=(0, 0, 0), height=0.12, width=0.05, strength=1.0, wisps=3, seed=1):
  """Curling steam over something hot. at: where it rises."""
  rnd, out = random.Random(seed), []
  p0 = vec(at)
  for i in range(wisps):
    x, ph, h = (i - (wisps - 1) / 2) * width * 0.55, rnd.uniform(0, 6.28), height * rnd.uniform(0.75, 1.05)
    rows, n = [], 34
    for k in range(n):
      t = k / (n - 1)
      c = p0 + Vector((x + math.sin(t * 7.5 + ph) * width * 0.30 * t ** 0.8, math.cos(t * 5 + ph) * width * 0.12 * t, h * t))
      rows.append((c, width * (0.10 + 0.26 * t ** 0.7) * (0.75 + 0.25 * math.sin(t * 9 + ph)), 0.55 * math.cos(t * 4 + ph)))
    vs, fs, m = [], [], 12
    for c, w, tw in rows:
      for j in range(m + 1):
        u = j / m * 2 - 1
        vs.append(c + Vector((u * w * math.cos(tw), u * w * math.sin(tw) * 0.6, 0)))
    fs = [(k * (m + 1) + j, k * (m + 1) + j + 1, (k + 1) * (m + 1) + j + 1, (k + 1) * (m + 1) + j) for k in range(n - 1) for j in range(m)]
    o = solid('Steam', vs, fs, fix=False)
    uv = o.data.uv_layers.new(name='UV')
    for l, li in ((l, i2) for i2, l in enumerate(o.data.loops)):
      a, b = divmod(l.vertex_index, m + 1)
      uv.data[li].uv = (b / m, a / (n - 1))
    base.smooth(o, 180)
    o.data.materials.append(_wisp(strength, seed + i))
    tag(o, 'bob_air')
    o['bob_ghost'] = True
    out.append(o)
  return out


def _wisp(strength, seed):
  """A veil that is thickest in the middle and lets go at every edge."""
  from .materials import Net
  m = bpy.data.materials.new('Steam')
  if bpy.app.version < (5, 0):
    m.use_nodes = True
  t = m.node_tree
  t.nodes.clear()
  net, out = Net(t), t.nodes.new('ShaderNodeOutputMaterial')
  at = net.node('ShaderNodeTexCoord').outputs['UV']
  s = net.split(at)
  u = net.math('PINGPONG', s[0], 0.5)
  soft = net.math('POWER', net.math('MULTIPLY', u, 2.0), 1.5)
  ends = net.ramp(s[1], (0.0, 0.0), (0.14, 1.0), (0.5, 0.65), (1.0, 0.0))
  n = net.ramp(net.noise(net.stretch(at, 1.6, 2.6, 1), 1.8, 5, 0.55, 1.2 + seed * 0.1), (0.30, 0.0), (0.72, 1.0))
  a = net.math('MULTIPLY', net.math('MULTIPLY', soft, ends), net.math('MULTIPLY', n, 0.62 * strength), clamp=True)
  e = net.node('ShaderNodeEmission', Color=(1, 1, 1, 1), Strength=0.75)
  mix = net.node('ShaderNodeMixShader')
  t.links.new(a, mix.inputs[0])
  t.links.new(net.node('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
  t.links.new(e.outputs[0], mix.inputs[2])
  t.links.new(mix.outputs[0], out.inputs['Surface'])
  m['bob_clear'] = True
  return m


def flame(at=(0, 0, 0), height=0.5, width=None, down=False, color='#ff7a18', core='#ffe9a0', flicker=True, parent=None, seconds=4):
  """A flame, upwards, or downwards out of a rocket. It flickers when something else moves too."""
  w, out = (width or height * 0.36) / 2, []
  for f, col, power, k in ((1.0, color, 3.5, 1.0), (0.66, core, 9.0, 0.6)):
    h, r = height * f, w * k
    o = lathe([(0, 0), (r * 0.55, h * 0.02), (r, h * 0.2), (r * 0.72, h * 0.52), (r * 0.25, h * 0.85), (0, h)], curve=True, mat=make('glow', col, glow=power, name=f'Flame {col} {power}'))
    if down:
      o.data.transform(Matrix.Rotation(math.pi, 4, 'X'))
    o.location = vec(at)
    o.name = 'Flame'
    tag(o, 'bob_air')
    if parent is not None:
      base.hang(o, parent)
    if flicker:
      rnd, fps = random.Random(int(f * 10)), bpy.context.scene.render.fps
      for i in range(int(seconds * fps / 3) + 1):
        o.scale = (rnd.uniform(0.88, 1.1), rnd.uniform(0.88, 1.1), rnd.uniform(0.8, 1.15))
        o.keyframe_insert('scale', frame=1 + i * 3)
    out.append(o)
  return out
