"""Trees, stones, land, plants, clouds and water. Everything grows from a seed, so another number gives another one."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise as mnoise

from . import base, combine
from .base import bounds, finish, flat_shaded, from_bm, rgb, solid, tag, vec
from .materials import make, paint
from .organic import blob, rough
from .solids import cone, cylinder, lathe, loft, sphere, tube


def _col_mat(kind='matte plastic', **k):
  return make(kind, color='attribute', **k)


def _faces_colored(o, color):
  """Each face gets its own colour: color(centre, normal) => (r, g, b) linear."""
  me = o.data
  data = []
  for p in me.polygons:  # the corners of the faces stand in the mesh in the order of the faces
    data += [*color(p.center, p.normal), 1.0] * p.loop_total
  me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', data)


def _points_colored(o, color):
  me = o.data
  data = []
  for v in me.vertices:
    data += [*color(v.co, v.normal), 1.0]
  me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', data)


def _mix(a, b, t):
  t = base.clamp(t)
  return tuple(x + (y - x) * t for x, y in zip(a, b))


def rock(size=1, at=(0, 0, 0), seed=1, mat='stone', lowpoly=False, on=None, flat=0.7, **k):
  """A stone with broken faces. size: its longest side; flat: how low it is."""
  rnd = random.Random(seed)
  o = sphere(0.5, detail=2 if lowpoly else 5)
  cuts = []
  for _ in range(16):
    n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8))).normalized()
    cuts.append((n, rnd.uniform(0.30, 0.44)))
  s = Vector((1, rnd.uniform(0.65, 0.95), flat * rnd.uniform(0.85, 1.1)))
  for v in o.data.vertices:
    p = v.co.copy()
    for n, d in cuts:
      h = p.dot(n) - d
      if h > 0:
        p -= n * h * 0.94
    if not lowpoly:
      q = p * 2.2 + Vector((seed * 3.7, 0, 0))
      p *= 1 + 0.05 * mnoise.fractal(q, 0.8, 2, 5) + 0.02 * mnoise.fractal(q * 4, 0.8, 2, 3)
    v.co = Vector((p.x * s.x, p.y * s.y, p.z * s.z))
  f = size / bounds(o).most
  o.data.transform(Matrix.Scale(f, 4))
  o.data.update()
  k.setdefault('name', 'Rock')
  o = finish(o, at=at, on=on, mat=mat, edge=0, angle=180 if not lowpoly else 0.1, **k)
  return flat_shaded(o) if lowpoly else o


LEAF = {'spring': '#8fbf4a', 'summer': '#4f8f38', 'dark': '#2f6b35', 'autumn': '#d9822b', 'red': '#b8402a', 'blossom': '#f2b3c4', 'yellow': '#e3b532', 'winter': '#dfe8ee'}


def tree(height=4, at=(0, 0, 0), kind='round', leaves='summer', seed=1, lowpoly=False, detail=1.0, on=None, rot=None, name='Tree', trunk='bark'):
  """kind: round, tall, wide, birch, bare, real (single leaves), or pine, palm. leaves: summer, spring, autumn, red, blossom, winter or a colour."""
  if kind == 'pine':
    return pine(height, at, seed=seed, lowpoly=lowpoly, on=on, rot=rot)
  if kind == 'palm':
    return palm(height, at, seed=seed, on=on, rot=rot)
  rnd, H = random.Random(seed), height
  color = LEAF.get(leaves, leaves)
  bark = '#e6e2d8' if kind == 'birch' else None
  tr = make(trunk, bark) if bark else make('#6b4a32' if lowpoly else trunk)
  parts, tips = [], []
  spread = {'round': 1.0, 'tall': 0.6, 'wide': 1.5, 'birch': 0.7, 'bare': 1.1, 'real': 1.05}.get(kind, 1.0)
  sides = 6 if lowpoly else 14
  lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * H * 0.03
  top = Vector((0, 0, H * 0.62)) + lean * 2
  r0 = H * (0.026 if kind == 'birch' else 0.04)
  line = [(0, 0, -H * 0.02), tuple(lean * 0.4 + Vector((0, 0, H * 0.2))), tuple(lean + Vector((0, 0, H * 0.42))), tuple(top)]
  parts.append(tube(line, [r0 * 1.55, r0, r0 * 0.75, r0 * 0.35], sides=sides, steps=3 if lowpoly else 8))
  def branch(p, d, l, r, depth):
    mid = p + d * l * 0.5 + Vector((0, 0, l * 0.05))
    end = p + (d + Vector((0, 0, 0.35))).normalized() * l
    parts.append(tube([tuple(p), tuple(mid), tuple(end)], [r, r * 0.7, r * 0.3], sides=max(5, sides - 6), steps=2 if lowpoly else 5))
    if depth:
      for _ in range(rnd.choice((2, 3))):
        q = p.lerp(end, rnd.uniform(0.5, 0.95))
        e = (d + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.1, 0.8)))).normalized()
        branch(q, e, l * rnd.uniform(0.5, 0.7), r * 0.45, depth - 1)
    else:
      tips.append(end)
  n = 7 if kind in ('bare', 'real') else 5
  for i in range(n):
    a, z = i * 2.4 + rnd.uniform(-0.3, 0.3), 0.36 + 0.24 * i / n
    p = Vector((0, 0, H * z)) + lean * z * 2
    branch(p, Vector((math.cos(a) * spread, math.sin(a) * spread, rnd.uniform(0.4, 0.9))).normalized(), H * rnd.uniform(0.22, 0.32) * (1.15 - z * 0.7), r0 * 0.42, 2 if kind in ('bare', 'real') else 0)
  tips.append(top)
  wood = combine.join(parts, name='Trunk')
  wood['bob_roots'] = True  # they go into the ground, and do not say where the ground is
  paint(wood, tr)
  out = [wood]
  if kind != 'bare' and leaves:
    if kind == 'real':
      out.append(_leaves(tips, H, color, rnd, detail))
    else:
      cr = H * 0.3 * (0.75 if kind in ('tall', 'birch') else 1)
      c0 = Vector((lean.x * 1.6, lean.y * 1.6, H * (0.70 if kind != 'tall' else 0.62)))
      balls = [(c0, cr)]
      for i in range(11 if not lowpoly else 6):
        a, u = i * 2.4, rnd.uniform(-0.55, 0.8)
        w = math.sqrt(1 - u * u * 0.8)
        balls.append((c0 + Vector((math.cos(a) * w * cr * 0.78 * spread, math.sin(a) * w * cr * 0.78 * spread, u * cr * (0.75 if kind != 'tall' else 1.7))), cr * rnd.uniform(0.42, 0.62)))
      out.append(_crown(balls, H, color, seed, lowpoly, kind))
  g = combine.group(name, out, at=at, rot=rot, on=on)
  return g


def _crown(balls, H, color, seed, lowpoly, kind):
  if lowpoly:
    objs = []
    for i, (c, r) in enumerate(balls[:5]):
      bm = bmesh.new()
      bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r * 1.1)
      rnd = random.Random(seed * 31 + i)
      for v in bm.verts:
        v.co = v.co * rnd.uniform(0.88, 1.1) + c
      objs.append(from_bm('Crown', bm))
    o = combine.join(objs, name='Crown')
    b, col = bounds(o), rgb(color)
    _faces_colored(o, lambda p, n: _mix(tuple(x * 0.55 for x in col), tuple(min(1, x * 1.35 + 0.02) for x in col), (p.z - b.bottom) / b.size.z * 0.6 + n.z * 0.25 + 0.15))
    flat_shaded(o)
    paint(o, _col_mat(rough=0.9))
    return o
  o = blob([(*(c / H), r / H) for c, r in balls], detail=46)
  o.data.transform(Matrix.Scale(H, 4))
  o.location = (0, 0, 0)
  from .organic import refine
  rough(o, H * 0.035, H * 0.09, seed, 2)
  refine(o, H * 0.022)
  rough(o, H * 0.028, H * 0.028, seed + 3, 2, sharp=False)
  b, col = bounds(o), rgb(color)
  dark, light = tuple(x * 0.42 for x in col), tuple(min(1, x * 1.45 + 0.03) for x in col)
  _points_colored(o, lambda p, n: _mix(dark, light, 0.45 * (p.z - b.bottom) / b.size.z + 0.30 * n.z + 0.35 * mnoise.noise(p * (18 / H)) + 0.28))
  o.name = 'Crown'
  base.smooth(o, 180)
  paint(o, _col_mat('leaf', bump=0))
  return o


def _leaves(tips, H, color, rnd, detail):
  """Thousands of small leaves round the ends of the branches."""
  verts, faces, cols, col = [], [], [], rgb(color)
  n = int(16000 * detail / max(1, len(tips)))
  for t in tips:
    r = H * rnd.uniform(0.09, 0.14)
    for _ in range(n):
      d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8)))
      p = t + d * r * 0.62
      s = H * rnd.uniform(0.013, 0.022)
      m = Matrix.Rotation(rnd.uniform(0, 6.28), 3, 'Z') @ Matrix.Rotation(rnd.uniform(-0.9, 0.9), 3, 'X')
      i = len(verts)
      verts += [p + m @ Vector(q) * s for q in ((0, -1, 0), (0.5, 0, 0.12), (0, 1.1, 0), (-0.5, 0, 0.12))]
      faces += [(i, i + 1, i + 2), (i, i + 2, i + 3)]
      f = rnd.uniform(0.6, 1.35) * (0.8 + 0.25 * d.length / 1.7)
      cols += [tuple(min(1, x * f * (1.15 if k == 0 and rnd.random() < 0.3 else 1)) for k, x in enumerate(col))] * 2
  o = solid('Leaves', verts, faces, fix=False)
  layer = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
  import numpy as np
  layer.data.foreach_set('color', np.array([(*c, 1) for c in cols for _ in range(3)], np.float32).ravel())
  m = _col_mat('leaf', bump=0)
  o.data.materials.append(m)
  p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
  p.inputs['Subsurface Weight'].default_value = 0
  return tag(o, 'bob_air')


def pine(height=5, at=(0, 0, 0), color='#2f6b45', seed=1, lowpoly=False, snow=False, on=None, rot=None):
  """A fir with drooping tiers; snow=True lays snow on them."""
  rnd, H = random.Random(seed), height
  trunk = cone(H * 0.035, H * 0.5, at=(0, 0, H * 0.25), tip=H * 0.02, sides=8 if lowpoly else 16, bevel=0)
  paint(trunk, make('#5d412c' if lowpoly else 'bark'))
  tiers, n = [], 5 if lowpoly else 9
  sides = 9 if lowpoly else 48
  for i in range(n):
    t = i / (n - 1)
    z, r, h = H * (0.17 + 0.62 * t ** 0.92), H * (0.24 * (1 - t) ** 0.85 + 0.045), H * (0.27 - 0.1 * t)
    c = lathe([(0, z + h * 0.10), (r * 0.55, z + h * 0.03), (r, z), (r * 0.62, z + h * 0.24), (r * 0.30, z + h * 0.58), (0, z + h)], sides=sides, curve=not lowpoly)
    for v in c.data.vertices:
      a, q = math.atan2(v.co.y, v.co.x), v.co.xy.length / r
      if lowpoly:
        v.co.z += rnd.uniform(-0.012, 0.012) * H * (q > 0.5)
        v.co.xy *= rnd.uniform(0.92, 1.08) if q > 0.5 else 1
      else:
        w = math.sin(a * 11 + i * 2.1) * 0.10 + math.sin(a * 23 + i) * 0.05 + mnoise.noise((math.cos(a) * 3, math.sin(a) * 3, i * 5.0)) * 0.12
        v.co.xy *= 1 + w * q
        v.co.z -= abs(math.sin(a * 5.5 + i * 1.05)) * 0.10 * r * q * q
    c.rotation_euler.z = 0
    tiers.append(c)
  o = combine.join(tiers, name='Needles')
  if not lowpoly:
    rough(o, H * 0.010, H * 0.022, seed, 3)
  col, white = rgb(color), rgb('#eef4f8')
  dark, light = tuple(x * 0.45 for x in col), tuple(min(1, x * 1.6 + 0.015) for x in col)
  def paint_it(p, m):
    c = _mix(dark, light, p.xy.length / (H * 0.25) * 0.55 + p.z / H * 0.35 + m.z * 0.15)
    return _mix(c, white, (m.z - 0.25) * 4 + mnoise.noise(p * (14 / H)) * 0.8) if snow else c
  if lowpoly:
    _faces_colored(o, paint_it)
    flat_shaded(o)
  else:
    _points_colored(o, paint_it)
    base.smooth(o, 180)
  paint(o, _col_mat('matte plastic', rough=0.9))
  return combine.group('Pine', trunk, o, at=at, rot=rot, on=on)


def palm(height=5, at=(0, 0, 0), seed=1, on=None, rot=None, coconuts=3):
  rnd, H = random.Random(seed), height
  a = rnd.uniform(0, 6.28)
  lean = Vector((math.cos(a), math.sin(a), 0)) * H * 0.16
  line = [Vector((0, 0, -H * 0.02)), lean * 0.18 + Vector((0, 0, H * 0.3)), lean * 0.5 + Vector((0, 0, H * 0.6)), lean + Vector((0, 0, H * 0.86))]
  pts = base.spline([tuple(p) for p in line], 10)
  radii = [H * (0.034 - 0.014 * i / len(pts)) * (1.13 if i % 2 else 0.95) for i in range(len(pts))]
  trunk = tube(pts, radii, curve=False, sides=16, mat=make('#a98a62', rough=0.85))
  trunk['bob_roots'] = True
  top, out = line[-1], [trunk]
  verts, faces = [], []
  for k in range(13):
    b, up = k * 2.4 + rnd.uniform(-0.2, 0.2), rnd.uniform(0.25, 1.0) if k > 4 else rnd.uniform(0.9, 1.5)
    d, L = Vector((math.cos(b), math.sin(b), 0)), H * rnd.uniform(0.36, 0.46)
    side, spine = d.cross(Vector((0, 0, 1))), []
    for i in range(15):
      t = i / 14
      spine.append(top + d * L * (t - 0.12 * t * t) + Vector((0, 0, L * (up * 0.55 * t - (0.62 + up * 0.35) * t * t))))
    for i in range(1, 15):  # each frond is many narrow leaves on both sides of a rib
      for s in (-1, 1):
        t = i / 14
        w = L * 0.27 * math.sin(math.pi * (0.12 + 0.86 * t)) ** 0.7
        p, q = spine[i - 1], spine[i]
        tip = q + side * s * w + d * w * 0.55 - Vector((0, 0, w * 0.55))
        j = len(verts)
        verts += [p, q, tip, p.lerp(q, 0.4) + side * s * w * 0.45 + d * w * 0.15 - Vector((0, 0, w * 0.12))]
        faces += [(j, j + 1, j + 2, j + 3)]
  leaves = solid('Fronds', verts, faces, fix=False)
  col = rgb('#4f9440')
  _faces_colored(leaves, lambda p, n: tuple(x * rnd.uniform(0.7, 1.35) for x in col))
  leaves.data.materials.append(_col_mat('matte plastic', rough=0.55))
  m = leaves.modifiers.new('Thickness', 'SOLIDIFY')
  m.thickness = H * 0.002
  base.apply(leaves)
  out.append(leaves)
  for i in range(coconuts):
    a = i * 2.1
    out.append(sphere(H * 0.028, at=top + Vector((math.cos(a) * H * 0.032, math.sin(a) * H * 0.032, -H * 0.012)), detail=3, mat='#5a3d25'))
  return combine.group('Palm', out, at=at, rot=rot, on=on)


def bush(size=1, at=(0, 0, 0), color='#4f8f38', seed=1, lowpoly=False, on=None, berries=None):
  rnd = random.Random(seed)
  balls = [(Vector((0, 0, 0.3)), 0.33)] + [(Vector((math.cos(i * 1.26) * 0.27, math.sin(i * 1.26) * 0.24, rnd.uniform(0.18, 0.32))), rnd.uniform(0.18, 0.26)) for i in range(5)]
  o = _crown(balls, 1.0, LEAF.get(color, color), seed, lowpoly, 'round')
  o.data.transform(Matrix.Scale(size, 4))
  o.name = 'Bush'
  parts = [o]
  if berries:
    for _ in range(26):
      v = o.data.vertices[rnd.randrange(len(o.data.vertices))]
      if v.normal.z > -0.2:
        parts.append(sphere(size * 0.022, at=v.co + v.normal * size * 0.008, detail=2, mat=make('glossy plastic', '#c2272d' if berries is True else berries)))
  return combine.group('Bush', parts, at=at, on=on)


def flower(height=0.4, at=(0, 0, 0), color='#e84a6f', kind='daisy', seed=1, on=None):
  """kind: daisy, tulip, sunflower, rose."""
  rnd, H = random.Random(seed), height
  lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * H * 0.07
  top = lean + Vector((0, 0, H))
  out = [tube([(0, 0, -H * 0.01), tuple(lean * 0.2 + Vector((0, 0, H * 0.5))), tuple(top)], H * 0.014, sides=8, mat='#4f8a3c')]
  def petal(l, w, up, cup, mat, a, z=0):
    vs, fs, n = [], [], 7
    for i in range(n):
      t = i / (n - 1)
      half = w * math.sin(math.pi * (0.10 + 0.82 * t)) ** 0.8
      y, h = l * t * math.cos(up), l * (t * math.sin(up) + cup * t * t)
      vs += [(-half, y, h + half * 0.35), (0, y, h), (half, y, h + half * 0.35)]
    for i in range(n - 1):
      for k in (0, 1):
        fs.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    p = solid('Petal', vs, fs, fix=False)
    m = p.modifiers.new('t', 'SOLIDIFY')
    m.thickness = w * 0.10
    finish(p, at=top + Vector((0, 0, z)), rot=(0, 0, math.degrees(a)), mat=mat, soft=1)
    return p
  if kind in ('daisy', 'sunflower'):
    big = kind == 'sunflower'
    n, l = (22, H * 0.26) if big else (14, H * 0.24)
    pc = color if not big or color != '#e84a6f' else '#f2b41f'
    for i in range(n):
      out.append(petal(l * rnd.uniform(0.92, 1.05), l * (0.16 if big else 0.2), 0.18 + 0.1 * (i % 2), -0.12, pc, i * 2 * math.pi / n))
    out.append(sphere((l * 0.42, l * 0.42, l * 0.2), at=top + Vector((0, 0, l * 0.04)), detail=3, mat=make('bark' if big else 'fuzz', '#4a2e1a') if big else '#f0b429'))
  elif kind == 'tulip':
    for i in range(6):
      out.append(petal(H * 0.26, H * 0.085, 1.25, 0.10 if i % 2 else -0.02, color, i * math.pi / 3, 0))
  else:
    for i in range(18):
      t = i / 17
      out.append(petal(H * (0.09 + 0.12 * t), H * (0.05 + 0.05 * t), 1.45 - 0.95 * t, 0.12, base.shade(color, 0.75 + 0.35 * t), i * 2.4, -H * 0.03 * t))
  for s in (0, 2.6):
    vs = [(0, 0, 0), (H * 0.05, H * 0.12, H * 0.07), (0, H * 0.32, H * 0.05), (-H * 0.05, H * 0.12, H * 0.07)]
    leaf = solid('Leaf', vs, [(0, 1, 2, 3)], fix=False)
    m = leaf.modifiers.new('t', 'SOLIDIFY')
    m.thickness = H * 0.006
    finish(leaf, at=lean * 0.1 + Vector((0, 0, H * 0.25)), rot=(20, 0, math.degrees(s)), soft=2, mat='#4f8a3c')
    out.append(leaf)
  return combine.join(out, name='Flower') if at == (0, 0, 0) and on is None else finish(combine.join(out, name='Flower'), at=at, on=on, edge=0, name='Flower')


def mushroom(height=0.3, at=(0, 0, 0), color='#c8321f', dots=True, seed=1, on=None):
  rnd, H = random.Random(seed), height
  stem = lathe([(0, 0), (H * 0.15, 0), (H * 0.17, H * 0.06), (H * 0.11, H * 0.35), (H * 0.10, H * 0.62), (0, H * 0.66)], curve=True, mat='cream')
  cap = lathe([(0, H * 0.60), (H * 0.2, H * 0.57), (H * 0.40, H * 0.52), (H * 0.45, H * 0.55), (H * 0.40, H * 0.74), (H * 0.24, H * 0.92), (0, H)], curve=True, mat=make('ceramic', color))
  paint(cap, '#efe2c8', where=lambda c, n: n.z < -0.3)
  out = [stem, cap, lathe([(H * 0.11, H * 0.42), (H * 0.2, H * 0.40), (H * 0.19, H * 0.415), (H * 0.10, H * 0.47)], mat='cream')]
  if dots:
    for i in range(16):
      a, t = i * 2.4, 0.08 + 0.80 * (i / 16) ** 0.7
      r, z = H * 0.43 * math.sin(t * 1.45), H * (0.56 + 0.44 * math.cos(t * 1.45))
      d = H * rnd.uniform(0.028, 0.052)
      n = Vector((math.cos(a) * math.sin(t * 1.45), math.sin(a) * math.sin(t * 1.45), math.cos(t * 1.45)))
      s = sphere((d, d, d * 0.4), detail=2, mat='#f6efe0')
      s.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
      s.location = (math.cos(a) * r, math.sin(a) * r, z)
      combine.stick(s, cap, way=-n, sink=d * 0.15)
      out.append(s)
  return combine.group('Mushroom', out, at=at, on=on)


def cloud(size=2, at=(0, 0, 0), seed=1, color='#ffffff', flat=0.55):
  """A solid, friendly cloud with a flat underside."""
  rnd = random.Random(seed)
  balls = [(0, 0, 0.1, 0.27)]
  for i in range(8):
    x = (i / 7 - 0.5) * 0.72
    h = 1 - (abs(x) / 0.42) ** 2
    balls.append((x, rnd.uniform(-0.08, 0.08), rnd.uniform(0.02, 0.17) * max(0.2, h), rnd.uniform(0.12, 0.17) + 0.06 * max(0, h)))
  o = blob(balls, detail=52)
  low = -0.05
  for v in o.data.vertices:
    if v.co.z < low:
      v.co.z = low + (v.co.z - low) * 0.18
  o.data.transform(Matrix.Diagonal((size, size, size * (flat + 0.35), 1)))
  finish(o, at=at, name='Cloud', edge=0, angle=180, mat=make('matte plastic', color, rough=1.0))
  return tag(o, 'bob_air')


def grass(on=None, size=(2, 2), n=1500, height=0.08, color='#5c9a3a', seed=1, where=None):
  """Tufts of grass on a surface, or on a flat piece of `size`."""
  rnd, tufts = random.Random(seed), []
  for k in range(4):
    vs, fs, cs, col = [], [], [], rgb(color)
    for _ in range(9):
      a, h, w = rnd.uniform(0, 6.28), height * rnd.uniform(0.55, 1.15), height * 0.05
      p, d, s = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), 0)) * height * 0.18, Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
      i, l = len(vs), rnd.uniform(0.15, 0.6)
      for t, q in ((0, 1), (0.45, 0.8), (0.8, 0.45)):
        c = p + d * h * l * t * t + Vector((0, 0, h * t))
        vs += [c - s * w * q, c + s * w * q]
      vs.append(p + d * h * l + Vector((0, 0, h * 0.98)))
      fs += [(i, i + 1, i + 3, i + 2), (i + 2, i + 3, i + 5, i + 4), (i + 4, i + 5, i + 6)]
      f = rnd.uniform(0.75, 1.25)
      cs += [tuple(x * f * 0.6 for x in col), tuple(x * f for x in col), tuple(min(1, x * f * 1.4) for x in col)]
    t = solid(f'Tuft {k}', vs, fs, fix=False)
    layer = t.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(t.data.polygons, cs):
      for i in p.loop_indices:
        layer.data[i].color = (*c, 1)
    t.data.materials.append(_col_mat('matte plastic', rough=0.8))
    tufts.append(t)
  made = None
  if on is None:
    from .solids import sheet
    on = made = sheet(size, cells=4, mat=make('grass'))
    made['bob_land'] = True
  o = combine.scatter(on, tufts, n, seed, (0.7, 1.25), align=0.4, where=where, sink=height * 0.03, name='Grass')
  if o and any(x.get('bob_set') for x in base.meshes(on)):
    base.tag(o, 'bob_set')  # what grows on scenery is scenery
  return o


ZONES = {
  'hills': ['#7ba04e', '#8fb558', '#a5c768', '#98a56c'],
  'mountains': ['#4d6b3a', '#6b6a5c', '#837c72', '#f4f7fa'],
  'island': ['#ecd9a8', '#86b957', '#66a34a', '#9b9388'],
  'dunes': ['#c99f66', '#dcb47a', '#e8c891', '#f0d6a4'],
  'canyon': ['#a8552f', '#c4723f', '#d99a63', '#e0b07c'],
  'snow': ['#dde8f0', '#eaf1f6', '#f6fafc', '#ffffff'],
  'moon': ['#5d5d60', '#77777a', '#8d8d90', '#a3a3a6'],
}


def terrain(size=20, height=3, kind='hills', seed=1, lowpoly=False, cells=None, colors=None, thick=None, flat=None, rule=None):
  """Land. kind: hills, mountains, island, dunes, canyon, snow, moon. size: a number or (x, y). flat=(x, y, r): level ground there to build on.
  rule(x, y, z) => z to shape it yourself. It is a block with sides, thick below its lowest place; 0 leaves only the surface."""
  if kind not in ZONES:
    raise ValueError(f'kind is one of {", ".join(ZONES)}')
  w, d = (size, size) if isinstance(size, (int, float)) else size
  n = cells or (34 if lowpoly else 170)
  m, off = max(w, d), Vector((seed * 13.7, seed * 7.1, seed * 3.3))
  rnd = random.Random(seed)
  craters = [(rnd.uniform(-w / 2, w / 2), rnd.uniform(-d / 2, d / 2), m * rnd.uniform(0.02, 0.10)) for _ in range(26)] if kind == 'moon' else []
  def z(x, y):
    p = Vector((x / m * 3, y / m * 3, 0)) + off
    f = mnoise.fractal(p, 0.9, 2.1, 7) * 0.5 + 0.5
    if kind in ('mountains', 'snow'):
      r = mnoise.ridged_multi_fractal(p * 0.75, 0.95, 2.1, 7, 0.95, 2.2) / 3.2
      h = r ** 1.5 * (0.6 + 0.8 * f)
    elif kind == 'dunes':
      q = (x * 0.9 + y * 0.45) / m * 9 + mnoise.noise(p) * 2.6
      s = q % 1.0
      h = (s / 0.72 if s < 0.72 else (1 - s) / 0.28) ** 1.5 * (0.4 + 0.6 * f) + 0.02 * f
    elif kind == 'canyon':
      c = abs(mnoise.noise(p * 0.7))
      h = base.clamp((c - 0.04) / 0.16) * (0.8 + 0.3 * f)
      h = math.floor(h * 6 + 0.5) / 6 * 0.75 + h * 0.25
    elif kind == 'moon':
      h = 0.30 * f
      for cx, cy, r in craters:
        q = math.hypot(x - cx, y - cy) / r
        if q < 1.6:
          h += (r / m) * 4 * ((q * q - 1) * 0.5 if q < 1 else 0.16 * (1.6 - q))
    elif kind == 'island':
      r = math.hypot(x / w * 2, y / d * 2) + mnoise.noise(p * 1.3) * 0.22
      e = base.clamp((0.86 - r) / 0.86)
      h = -0.35 + 0.50 * min(1, e * 4.2) + 0.85 * e ** 1.6 * (0.45 + f)
    else:
      h = f * 0.9
    h *= height
    if flat:
      q = base.clamp((math.hypot(x - flat[0], y - flat[1]) - flat[2]) / flat[2])
      h = h * q + (1 - q) * height * (0.35 if kind != 'island' else 0.3)
    return rule(x, y, h) if rule else h
  from .solids import sheet
  o = sheet((w, d), height=z, cells=n)
  if lowpoly:
    for v in o.data.vertices:
      if abs(v.co.x) < w * 0.49 and abs(v.co.y) < d * 0.49:
        v.co.x += rnd.uniform(-0.3, 0.3) * w / n
        v.co.y += rnd.uniform(-0.3, 0.3) * w / n
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY')
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
  zone = [rgb(c) for c in (colors or ZONES[kind])]
  lo, hi = min(v.co.z for v in o.data.vertices), max(v.co.z for v in o.data.vertices)
  def color(p, nrm):
    t, steep = (p.z - lo) / max(hi - lo, 1e-9), 1 - nrm.z
    wob = mnoise.noise(Vector((p.x, p.y, 0)) * (14 / m)) * 0.09
    if kind == 'island':
      t = 0 if p.z < height * (0.20 + wob * 0.5) else base.clamp(0.33 + (p.z / height - 0.2) * 0.45 + wob)
      c = zone[0] if t == 0 else _mix(zone[1], zone[2], (t - 0.33) * 3)
      return _mix(c, zone[3], (steep - (0.30 if lowpoly else 0.36)) * 9) if t else c
    if kind == 'mountains':
      snow = base.clamp((t + wob * 1.4 - 0.60) * 9) * base.clamp((0.52 - steep) * 6)
      c = _mix(zone[0], zone[1], (t + wob - 0.14) * 6)
      c = _mix(c, zone[2], steep * 1.4)
      return _mix(c, zone[3], snow)
    x = base.clamp(t + wob * 1.5) * (len(zone) - 1)
    i = min(len(zone) - 2, int(x))
    c = _mix(zone[i], zone[i + 1], x - i)
    return _mix(c, tuple(a * 0.62 for a in c), (steep - 0.3) * 1.6) if kind in ('hills', 'canyon') else c
  thick = m * 0.035 if thick is None else thick
  if thick:
    _sides(o, lo - thick)
  if lowpoly:
    _faces_colored(o, lambda p, q: color(p, q) if q.z > 0.05 else tuple(a * 0.55 for a in zone[1 if kind != 'canyon' else 0]))
    flat_shaded(o)
  else:
    _points_colored(o, color)
    base.smooth(o, 60 if thick else 180)
  o.name = o.data.name = 'Terrain'
  o['bob_land'] = True
  paint(o, _col_mat('matte plastic', rough=0.95) if lowpoly else _col_mat('stone', bump=0.35))
  return o


def island(size=10, height=2.5, seed=1, lowpoly=True, sea=True, **k):
  """An island in the sea: land and water in one group. The beach is a little above z = 0, the water at 0."""
  land = terrain(size, height, 'island', seed, lowpoly, **k)
  del land['bob_land']  # an island is always meant as a whole
  if not sea:
    return land
  w = size * 1.04
  sea = water(w, lowpoly=lowpoly, seed=seed, thick=max(w * 0.05, w * 0.004 - base.bounds(land).bottom))  # it hides the foot of the land
  del sea['bob_land']
  return land, sea


def _sides(o, z):
  bm = bmesh.new()
  bm.from_mesh(o.data)
  rim = [e for e in bm.edges if e.is_boundary]
  new = bmesh.ops.extrude_edge_only(bm, edges=rim)['geom']
  low = [g for g in new if isinstance(g, bmesh.types.BMVert)]
  for v in low:
    v.co.z = z
  bmesh.ops.contextual_create(bm, geom=[e for e in bm.edges if e.is_boundary])
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  bm.to_mesh(o.data)
  bm.free()


def water(size=10, z=0.0, mat='sea', wave=None, lowpoly=False, seed=1, thick=None, color=None, round=False, at=(0, 0)):
  """A sheet of water, its top at z. round=True for a disc; lowpoly for facets."""
  from .solids import sheet
  w, d = (size, size) if isinstance(size, (int, float)) else size
  h = (w * 0.006 if wave is None else wave)
  off = seed * 9.1
  o = sheet((w, d), cells=44 if lowpoly else 130, height=lambda x, y: h * mnoise.fractal(Vector((x / w * 13 + off, y / w * 13, 0)), 0.8, 2, 3))
  if lowpoly:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
  if round:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.xy.length > w * 0.5], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
  if thick is None or thick:
    _sides(o, -(thick or w * 0.05))
  finish(o, name='Water', at=(*at, z), edge=0, angle=40, mat=make('sea' if lowpoly and mat == 'sea' else mat, color or ('#2f9db5' if lowpoly else None), bump=0 if lowpoly else None, rough=0.18 if lowpoly else None))
  o['bob_land'] = True
  return flat_shaded(o) if lowpoly else o
