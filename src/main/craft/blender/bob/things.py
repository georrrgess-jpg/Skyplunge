"""Things that are asked for again and again and are tedious to build: wheels, plants, books, a sofa, lamps, curtains, steam, fire."""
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
  R = r * 0.72
  ring = lathe([(R * 0.90, -w * 0.9), (R, -w * 0.92), (R * 1.02, -w * 0.84), (R * 0.97, -w * 0.7), (R * 0.97, w * 0.7), (R * 1.02, w * 0.84), (R, w * 0.92), (R * 0.90, w * 0.9), (R * 0.90, -w * 0.9)], axis=axis, sides=72, mat=rim, name='Rim', angle=30)
  parts = [t, ring]
  turn = {'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'z': Matrix.Identity(4)}[axis]
  for side in (1, -1):
    z = side * w * 0.55
    if style == 'sport':
      for i in range(spokes):
        a = 2 * math.pi * i / spokes
        for da in (-0.17, 0.17):
          p = [(math.cos(a + da * 0.55) * R * 0.16, math.sin(a + da * 0.55) * R * 0.16, z), (math.cos(a + da) * R * 0.94, math.sin(a + da) * R * 0.94, z + side * w * 0.12)]
          parts.append(tube([turn @ Vector(q) for q in p], [R * 0.085, R * 0.055], curve=False, sides=8, caps='flat', mat=rim))
    else:
      disc = lathe([(0, z - side * w * 0.1), (R * 0.93, z - side * w * 0.1), (R * 0.93, z), (R * 0.6, z + side * w * (0.24 if style == 'retro' else -0.1)), (0, z + side * w * 0.3)], axis=axis, mat=rim, angle=30)
      parts.append(disc)
  parts.append(cylinder(R * 0.2, w * 1.45, axis=axis, mat=rim, sides=32))
  parts.append(cylinder(R * 0.60, w * (0.12 if style == 'sport' else 1.0), axis=axis, mat='gunmetal', bevel=0))
  if style == 'sport':
    parts.append(cylinder(R * 0.88, w * 0.04, axis=axis, mat='#101113', bevel=0))
  o = combine.join(parts, name='Wheel')
  o.location = vec(at)
  return o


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


def sofa(width=2.0, color='#7d8f8a', at=(0, 0, 0), seats=2, mat='linen', legs='walnut', rot=None, pillows=('#e3b04b', '#e9e1d2')):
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
  g = combine.group('Sofa', out, at=at, rot=rot)
  g['bob_seat'] = (0.0, -0.17, 0.53)  # “on the sofa” is there, and not on top of its back
  return g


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
      stage.carry(g)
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
    stage.carry(g)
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
