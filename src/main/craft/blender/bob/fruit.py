"""Fruit with what makes it look picked and not turned on a lathe: skin in several tones, a dimple, a stalk, a leaf, small marks."""
import math
import random

from mathutils import Vector, noise as mnoise

from . import base, combine
from .base import finish, rgb, shade, solid, spline
from .materials import make
from .nature import _col_mat, _mix, _points_colored
from .solids import tube

GREEN, BARK = '#4c8a34', '#5a3d22'


def _skin(name, profile, color, size, wobble=lambda a, t: 1.0, bend=None, sides=96, rough=0.3, coat=0.25, bumps=0.0, seed=1, steps=8):
  """A body round z from the bottom up through [(radius, z), …]. wobble(angle, t): how far out it goes there; color(p, t, angle) => (r, g, b)."""
  P = spline(profile, steps)
  P[0], P[-1] = (0.0, P[0][1]), (0.0, P[-1][1])
  n, verts, faces, about = len(P), [], [], []
  for i, (r, z) in enumerate(P):
    t = i / (n - 1)
    for j in range(1 if i in (0, n - 1) else sides):
      a = 2 * math.pi * j / sides
      k = max(0.0, r) * wobble(a, t)
      if bumps:
        k *= 1 + bumps * mnoise.noise(Vector((math.cos(a) * 3 * k, math.sin(a) * 3 * k, z * 3)) / size + Vector((seed, 0, 0)))
      p = Vector((math.cos(a) * k, math.sin(a) * k, z))
      verts.append(bend(p, t) if bend else p)
      about.append((t, a))
  at = lambda i, j: 0 if i == 0 else len(verts) - 1 if i == n - 1 else 1 + (i - 1) * sides + j % sides
  for i in range(n - 1):
    for j in range(sides):
      q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
      faces.append(tuple(dict.fromkeys(q)))
  o = solid(name, verts, faces)
  data = iter(about)
  _points_colored(o, lambda p, normal: color(p, *next(data)))
  return finish(o, name=name, edge=0, angle=180, mat=_col_mat('plastic', rough=rough, coat=coat))


def _leaf(length, at, turn=0, up=25, color=GREEN):
  """A leaf with a folded middle, a drooping tip and paler veins."""
  n, m, verts, faces = 26, 13, [], []
  half = lambda t: length * 0.27 * math.sin(math.pi * min(1, t) ** 0.8) ** 0.85 * (1 + 0.03 * math.sin(t * 60)) + length * 0.004
  for i in range(n + 1):
    t = i / n
    for j in range(m):
      s = 2 * j / (m - 1) - 1
      x = s * half(t)
      z = length * (0.16 * math.sin(math.pi * t * 0.9) - 0.30 * t * t) + abs(s) ** 1.3 * half(t) * 0.42 + length * 0.006 * math.sin(t * 40 - abs(s) * 9) * abs(s)
      verts.append((x, t * length, z))
  for i in range(n):
    for j in range(m - 1):
      a = i * m + j
      faces.append((a, a + 1, a + m + 1, a + m))
  o = solid('Leaf', verts, faces, fix=False)
  main, light = rgb(color), rgb(shade(color, 1.55))
  def tone(p, normal):
    t, s = p.y / length, abs(p.x) / max(half(p.y / length), 1e-9)
    vein = max(0.0, 1 - s * 9) + 0.55 * max(0.0, 1 - abs(((t * 8 - s * 2.2) % 1) - 0.5) * 9)
    return _mix(tuple(x * (0.82 + 0.3 * t) for x in main), light, vein * 0.7)
  _points_colored(o, tone)
  thick = o.modifiers.new('t', 'SOLIDIFY')
  thick.thickness = length * 0.012
  return finish(o, name='Leaf', at=at, rot=(up, 0, turn), soft=1, mat=_col_mat('plastic', rough=0.42))


def _stalk(points, r, color=BARK):
  k = len(points)
  return tube(points, [r * (1.0 if i < k - 1 else 1.55) for i in range(k)], sides=14, mat=make('matte plastic', color), name='Stalk')


def _apple(s, color, rnd, leaf, seed):
  red, gold, dark = rgb(color or '#b8141c'), rgb('#e2b53c' if color is None else shade(color, 1.7)), rgb(shade(color or '#b8141c', 0.62))
  body = [(0, 0.10), (0.07, 0.065), (0.17, 0.012), (0.27, 0.02), (0.40, 0.16), (0.485, 0.38), (0.50, 0.56), (0.455, 0.74), (0.34, 0.855), (0.20, 0.865), (0.09, 0.80), (0.03, 0.72), (0, 0.70)]
  lobes = lambda a, t: 1 + 0.035 * math.cos(5 * a + 0.4) * max(0, 1 - t * 2.6) ** 1.2 + 0.016 * math.cos(5 * a + 0.4) * max(0, t * 2 - 1.1) + 0.02 * math.cos(a - 1)
  spots = [(rnd.uniform(0.12, 0.78), rnd.uniform(0, 2 * math.pi), rnd.uniform(0.0035, 0.0065)) for _ in range(190)]
  near = {}  # the few spots at the height of a ring
  def tone(p, t, a):
    q = p / s
    n = mnoise.noise(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, q.z * 1.6 + seed)))
    streak = mnoise.noise(Vector((math.cos(a) * 17, math.sin(a) * 17, q.z * 1.4 + seed)))
    c = _mix(red, dark, 0.45 * (n + 0.25))
    blush = max(0.0, (t - 0.70) / 0.24) + 0.55 * max(0.0, n - 0.12) * 2 + max(0.0, (0.13 - t) / 0.13)
    c = _mix(c, gold, min(0.92, blush * (0.72 + 0.8 * streak)))
    c = _mix(c, gold, 0.24 * max(0.0, streak - 0.08) * 2)
    if t > 0.93 or t < 0.035:
      c = _mix(c, rgb('#7c6a2c'), 0.7)
    if t not in near:
      near[t] = [x for x in spots if abs(t - x[0]) < x[2]]
    for u, b, w in near[t]:
      off = math.hypot((t - u) / w, ((a - b + math.pi) % (2 * math.pi) - math.pi) / (w * 2.3))
      if off < 1:
        c = _mix(c, gold, 0.75 * (1 - off * off))
    return c
  parts = [_skin('Apple', [(r * s, z * s) for r, z in body], tone, s, lobes, sides=300, bumps=0.012, seed=seed, rough=0.24, coat=0.45, steps=14)]
  top = [(0, 0, 0.68 * s), (0.012 * s, 0, 0.80 * s), (0.045 * s, 0.01 * s, 0.93 * s), (0.10 * s, 0.015 * s, 1.03 * s)]
  parts.append(_stalk(top, 0.017 * s))
  if leaf:
    parts.append(_leaf(0.52 * s, (0.035 * s, 0.008 * s, 0.90 * s), turn=-68, up=20))
  for i in range(5):  # what is left of the blossom, underneath
    a = i * 2 * math.pi / 5
    parts.append(tube([(0, 0, 0.10 * s), (math.cos(a) * 0.03 * s, math.sin(a) * 0.03 * s, 0.075 * s)], 0.007 * s, sides=6, mat=make('matte plastic', '#4a3a22'), name='Blossom'))
  return parts


def _pear(s, color, rnd, leaf, seed):
  main, blush, rust = rgb(color or '#b9b83a'), rgb('#c9803a' if color is None else shade(color, 0.75)), rgb('#7a5a26')
  body = [(0, 0.045), (0.06, 0.025), (0.14, 0.0), (0.26, 0.045), (0.345, 0.18), (0.355, 0.32), (0.30, 0.47), (0.205, 0.62), (0.155, 0.75), (0.125, 0.87), (0.075, 0.94), (0.02, 0.945), (0, 0.935)]
  def tone(p, t, a):
    n = mnoise.noise(Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, t * 3 + seed)))
    c = _mix(main, blush, 0.75 * max(0.0, math.cos(a + 1.2)) * (0.5 + n))
    fleck = mnoise.noise(p / s * 62)
    return _mix(c, rust, (0.55 if fleck > 0.42 else 0.0) + 0.5 * max(0.0, (0.10 - t) / 0.10) + 0.6 * max(0.0, (t - 0.93) / 0.07))
  lean = lambda p, t: p + Vector((0.055 * s * t ** 2.2, 0, 0))
  parts = [_skin('Pear', [(r * s, z * s) for r, z in body], tone, s, lambda a, t: 1 + 0.022 * math.cos(2 * a + 1), bend=lean, sides=150, rough=0.4, coat=0.15, bumps=0.03, seed=seed)]
  parts.append(_stalk([(0.055 * s, 0, 0.90 * s), (0.06 * s, 0, 1.0 * s), (0.10 * s, 0.01 * s, 1.10 * s), (0.16 * s, 0.01 * s, 1.17 * s)], 0.014 * s))
  if leaf:
    parts.append(_leaf(0.40 * s, (0.075 * s, 0, 1.03 * s), turn=-110, up=12))
  return parts


def _citrus(s, color, rnd, leaf, seed, lemon):
  main = rgb(color or ('#f2cb1c' if lemon else '#ee7d12'))
  green, deep = rgb('#8a9a2a'), tuple(x * 0.7 for x in main)
  body = ([(0, 0), (0.035, 0.004), (0.06, 0.05), (0.15, 0.13), (0.29, 0.27), (0.35, 0.47), (0.33, 0.66), (0.23, 0.83), (0.10, 0.93), (0.055, 0.97), (0, 0.985)] if lemon
          else [(0, 0.022), (0.06, 0.012), (0.19, 0.03), (0.37, 0.16), (0.475, 0.37), (0.49, 0.53), (0.43, 0.74), (0.28, 0.90), (0.12, 0.945), (0.04, 0.935), (0, 0.925)])
  def tone(p, t, a):
    pore = mnoise.noise(p / s * 48)
    c = _mix(main, deep, 0.55 * max(0.0, pore - 0.08))
    return _mix(c, green, 0.65 * max(0.0, (t - 0.94) / 0.06) + 0.12 * max(0.0, mnoise.noise(Vector((math.cos(a), math.sin(a), t * 2 + seed)))))
  o = _skin('Lemon' if lemon else 'Orange', [(r * s, z * s) for r, z in body], tone, s, sides=150, rough=0.36, coat=0.2, bumps=0.02, seed=seed)
  o.data.materials[0] = _peel()
  parts, top = [o], (0.985 if lemon else 0.93) * s
  for i in range(5):
    a = i * 2 * math.pi / 5
    parts.append(tube([(0, 0, top), (math.cos(a) * 0.04 * s, math.sin(a) * 0.04 * s, top + 0.004 * s)], [0.012 * s, 0.006 * s], sides=8, mat=make('matte plastic', '#5f7a2c'), name='Calyx'))
  parts.append(_stalk([(0, 0, top - 0.01 * s), (0.004 * s, 0, top + 0.03 * s), (0.012 * s, 0, top + 0.055 * s)], 0.012 * s, '#6b6a34'))
  if leaf:
    parts.append(_leaf(0.46 * s, (0.006 * s, 0, top + 0.03 * s), turn=-60, up=6, color='#3d7a30'))
  if lemon:  # it lies as lemons do
    g = combine.group('Lemon whole', parts)
    g.rotation_euler = (math.radians(6), math.radians(80), math.radians(25))
    return [g]
  return parts


def _peel():
  """The skin of an orange: the colours of its points, and fine pores in the light."""
  m = _col_mat('plastic', rough=0.36, coat=0.2, name='Peel')
  t = m.node_tree
  if not t.nodes.get('bob pores'):
    p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    cells, bump, at = t.nodes.new('ShaderNodeTexVoronoi'), t.nodes.new('ShaderNodeBump'), t.nodes.new('ShaderNodeTexCoord')
    cells.name = 'bob pores'
    cells.inputs['Scale'].default_value = 42
    bump.inputs['Strength'].default_value = 0.22
    bump.inputs['Distance'].default_value = 0.002
    t.links.new(at.outputs['Generated'], cells.inputs['Vector'])
    t.links.new(cells.outputs['Distance'], bump.inputs['Height'])
    t.links.new(bump.outputs[0], p.inputs['Normal'])
  return m


def _cherries(s, color, rnd, leaf, seed):
  red, dark = rgb(color or '#a50f22'), rgb(shade(color or '#a50f22', 0.45))
  body = [(0, 0.03), (0.08, 0.012), (0.20, 0.02), (0.38, 0.15), (0.49, 0.42), (0.47, 0.66), (0.33, 0.85), (0.17, 0.885), (0.06, 0.85), (0, 0.81)]
  top, parts = Vector((0.05 * s, 0.05 * s, 1.02 * s)), []
  for x, y, turn in ((-0.27, 0.02, 0.0), (0.27, -0.05, 2.1)):
    k = 0.46 * s
    tone = lambda p, t, a, turn=turn: _mix(red, dark, 0.35 + 0.8 * mnoise.noise(Vector((math.cos(a), math.sin(a), t * 2 + turn + seed))) + 0.6 * max(0.0, (t - 0.9) / 0.1))
    o = _skin('Cherry', [(r * k, z * k) for r, z in body], tone, k, lambda a, t: 1 - 0.05 * math.exp(-((a - math.pi) * 3) ** 2), sides=96, rough=0.14, coat=0.6, seed=seed)
    o.location = (x * s, y * s, 0)
    a = Vector((x * s, y * s, 0.82 * k))
    parts += [o, _stalk([a, a.lerp(top, 0.35) + Vector((x * 0.16 * s, 0, 0.06 * s)), a.lerp(top, 0.75) + Vector((x * 0.10 * s, 0, 0.04 * s)), top], 0.011 * s, '#6f8a35')]
  if leaf:
    parts.append(_leaf(0.42 * s, tuple(top - Vector((0, 0, 0.01 * s))), turn=-75, up=2))
  return parts


def _strawberry(s, color, rnd, leaf, seed):
  red, pale = rgb(color or '#cf1a20'), rgb('#f0c9a0')
  body = [(0, 0), (0.05, 0.006), (0.14, 0.07), (0.27, 0.28), (0.36, 0.52), (0.39, 0.70), (0.33, 0.86), (0.18, 0.93), (0.06, 0.925), (0, 0.915)]
  P = [(r * s, z * s) for r, z in body]
  o = _skin('Strawberry', P, lambda p, t, a: _mix(red, pale, 0.75 * max(0.0, (t - 0.84) / 0.16)), s, lambda a, t: 1 + 0.03 * math.cos(3 * a + 1), sides=110, rough=0.2, coat=0.5, bumps=0.04, seed=seed)
  parts, line, seeds = [o], spline(P, 8), make('plastic', '#e8c35a')
  from .solids import sphere
  for i in range(180):
    t = 0.05 + 0.80 * ((i + 0.5) / 180) ** 0.72
    r, z = line[min(len(line) - 1, int(t * (len(line) - 1)))]
    a = i * 2.39996
    out = Vector((math.cos(a), math.sin(a), 0.15 - 0.5 * (1 - t)))
    d = sphere((0.007 * s, 0.007 * s, 0.013 * s), detail=1, mat=seeds, name='Seed')
    d.rotation_euler = out.to_track_quat('X', 'Z').to_euler()
    d.location = (math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, z)
    combine.stick(d, o, way=-out, sink=0.009 * s)
    parts.append(d)
  for i in range(9):
    parts.append(_leaf(rnd.uniform(0.24, 0.31) * s, (0, 0, 0.915 * s), turn=i * 40 + rnd.uniform(-7, 7), up=rnd.uniform(4, 16)))
  parts.append(_stalk([(0, 0, 0.90 * s), (0.01 * s, 0, 1.02 * s), (0.05 * s, 0, 1.12 * s)], 0.018 * s, '#6f9a3a'))
  g = combine.group('Strawberry whole', parts)
  g.rotation_euler = (0, math.radians(66), math.radians(38))  # on its side, the tip towards the viewer
  return [g]


def _banana(s, color, rnd, leaf, seed):
  main, brown, green = rgb(color or '#f0c62a'), rgb('#4a3018'), rgb('#a9b53a')
  parts, R, half = [], 0.52 * s, math.radians(56)
  def curve(p, t):  # upright like a smile, with the stalk at the right, which is where the bunch hangs together
    a = -half + 2 * half * t
    return Vector(((R - p.x) * math.sin(a) - R * math.sin(half), p.y, R - (R - p.x) * math.cos(a)))
  for k, turn in enumerate((-25, 0, 25)):
    r = [(0, 0), (0.030, 0.005), (0.040, 0.03), (0.075, 0.10), (0.098, 0.28), (0.104, 0.5), (0.096, 0.72), (0.070, 0.86), (0.036, 0.93), (0.032, 1.0), (0, 1.003)]
    def tone(p, t, a, k=k):
      spot = mnoise.noise(Vector((math.cos(a) * 5, math.sin(a) * 5, t * 26 + 7 * k + seed)))
      c = _mix(main, green, 0.55 * max(0.0, (t - 0.80) / 0.2) + 0.25 * max(0.0, (0.12 - t) / 0.12))
      c = _mix(c, brown, 0.85 if spot > 0.50 else 0.0)
      return _mix(c, brown, max(0.0, (0.035 - t) / 0.035) + max(0.0, (t - 0.985) / 0.015))
    o = _skin('Banana', [(x * s, z * s) for x, z in r], tone, s, lambda a, t: 1 + 0.055 * math.cos(5 * a), bend=curve, sides=80, rough=0.42, coat=0.1, seed=seed + k)
    o.rotation_euler = (0, 0, math.radians(turn))
    parts.append(o)
  parts.append(tube([(-0.05 * s, 0, R * (1 - math.cos(half)) - 0.045 * s), (0.02 * s, 0, R * (1 - math.cos(half)) + 0.02 * s)], 0.036 * s, sides=16, mat=make('matte plastic', '#6b5a2a'), name='Crown'))
  return parts


KINDS = {'apple': (_apple, 0.085), 'pear': (_pear, 0.11), 'orange': (lambda *a: _citrus(*a, False), 0.08), 'lemon': (lambda *a: _citrus(*a, True), 0.09),
         'cherries': (_cherries, 0.055), 'strawberry': (_strawberry, 0.045), 'banana': (_banana, 0.19)}
SAME = {'cherry': 'cherries', 'bananas': 'banana', 'apples': 'apple', 'pears': 'pear', 'oranges': 'orange', 'lemons': 'lemon', 'strawberries': 'strawberry'}


def fruit(kind='apple', size=None, color=None, leaf=True, at=(0, 0, 0), rot=None, on=None, seed=1):
  """kind: apple, pear, orange, lemon, cherries, strawberry, banana (a bunch). size: how tall; without it that of a real one. seed: another one of the kind."""
  key = SAME.get(str(kind).lower(), str(kind).lower())
  if key not in KINDS:
    raise ValueError(f'fruit() knows {", ".join(KINDS)}; build {kind} from lathe, tube and shape')
  build, real = KINDS[key]
  parts = build(size or real, color, random.Random(seed), leaf, seed)
  g = combine.group(key.capitalize(), parts, rot=rot)
  down = base.bounds(g).bottom
  g.location = Vector(base.vec(at)) - Vector((0, 0, down if at[2] == 0 or on is not None else 0))
  if on is not None:
    g.location.z += base.level(on) - base.bounds(g).bottom
  return g
