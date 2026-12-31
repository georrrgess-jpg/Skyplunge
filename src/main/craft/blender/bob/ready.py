"""Things that many wish for, whole and right at once, each with a few numbers and colours to make it theirs. A source can go on from
them with everything else in the kit: put a flag on the ship, a cat before the house."""
import math
import random

from mathutils import Matrix, Vector

from . import base, combine
from .base import finish, shade
from .materials import make, paint
from .solids import box, capsule, circle, cone, cushion, cylinder, lathe, loft, plate, polygon, rounded, solid, sphere, star, text, torus, tube

V = Vector
METAL, DARK = 'brushed steel', '#1d1f23'


def _whole(name, parts, at, rot, on, size=1.0):
  g = combine.group(name, *[p for p in base.flat(parts)])
  if size != 1.0:
    combine.resize(g, size, about=(0, 0, 0))
  g.location = base.vec(at)
  if rot is not None:
    g.rotation_euler = base.euler(rot)
  if on is not None:
    from .base import bounds
    g.location.z += base.level(on) - bounds(g).bottom
  return g


def _colour(c, other):
  """“hat='top hat'” means the hat that is there anyway."""
  try:
    base.rgb(c)
    return c
  except Exception:
    return other


def _window(m, b, w, h, y, frame, lit):
  """A window in a wall that stands along x (or along y) at y, looking to the front of it."""
  s, t = (-1 if y <= 0 else 1), 0.05
  out = [box((w, 0.02, h), at=(m, y, b + h / 2), bevel=0, mat=make('lamp', '#ffd9a0', glow=0.9) if lit else make('glossy black', '#20303c', rough=0.04), name='Window')]
  for x, z, ww, hh in ((m, b + t / 2, w + t, t), (m, b + h - t / 2, w + t, t), (m - w / 2 + t / 2, b + h / 2, t, h), (m + w / 2 - t / 2, b + h / 2, t, h)) + ((m, b + h / 2, t * 0.7, h), (m, b + h * 0.55, w, t * 0.7)):
    out.append(box((ww, 0.09, hh), at=(x, y + s * 0.045, z), bevel=0.004, mat=frame, name='Window frame'))
  out.append(box((w + 0.22, 0.20, 0.05), at=(m, y + s * 0.10, b - 0.025), bevel=0.008, mat=frame, name='Sill'))
  return out


def _gable(w, d, z, pitch, over, thick, mat):
  """A roof with two slopes, its ridge along x. @returns the slopes and how high the ridge is"""
  h = d / 2 * math.tan(math.radians(pitch))
  out, run = [], d / 2 + over
  length = run / math.cos(math.radians(pitch))
  for s in (-1, 1):
    o = box((w + 2 * over, length, thick), bevel=0.01, mat=mat, name='Roof')
    o.rotation_euler = (-s * math.radians(pitch), 0, 0)
    o.location = (0, s * run / 2, z + h - run / 2 * math.tan(math.radians(pitch)) + thick / 2 / math.cos(math.radians(pitch)))
    out.append(o)
  out.append(cylinder(thick * 0.6, w + 2 * over, axis='x', at=(0, 0, z + h + thick * 0.75), sides=16, mat=mat, name='Ridge'))
  return out, h


def house(width=9, depth=7, kind='family', wall=None, roof=None, door=None, floors=None, lit=False, at=(0, 0, 0), rot=None, on=0.0):
  """A whole house, its front towards -y. kind: family (gable roof, porch, chimney), cottage (small, steep roof, shutters), modern (flat boxes, much glass, terrace and pool)."""
  k = str(kind).lower()
  if k in ('modern', 'villa', 'dream', 'luxury', 'mansion', 'contemporary', 'minimal'):
    return _modern(width * 1.35 if width == 9 else width, depth * 1.15 if depth == 7 else depth, wall, door, lit, at, rot, on)
  cottage = k in ('cottage', 'cabin', 'hut', 'cosy', 'cozy', 'small', 'farmhouse')
  w, d, n = (width * 0.75, depth * 0.8, 1) if cottage and width == 9 else (width, depth, 2)
  n = floors or n
  wood = k == 'cabin'
  W = make('planks', '#8a5a34') if wood and not wall else make(wall) if wall and not str(wall).startswith('#') else make('plaster', wall or ('#f3ead8' if cottage else '#f5f2ea'))
  R = make(roof) if roof and not str(roof).startswith('#') else make('tiles', roof or ('#7c4a36' if cottage else '#4b5560'), scale=0.7)
  F, D = make('painted wood', '#fbfaf6'), make('painted wood', door or ('#3f6f5b' if cottage else '#b5432f'))
  fh, foot, t = 2.7, 0.35, 0.22
  top = foot + fh * n
  parts = [box((w + 0.3, d + 0.3, foot), at=(0, 0, foot / 2), bevel=0.02, mat='stone', name='Base')]
  body = plate([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], fh * n, bevel=0, mat=W, name='Walls')
  body.location.z = foot + fh * n / 2 if abs(base.bounds(body).bottom) > 1e-6 else foot
  combine.move(body, by=(0, 0, foot - base.bounds(body).bottom))
  parts.append(body)
  slopes, h = _gable(w, d, top, 48 if cottage else 36, 0.45, 0.14, R)
  parts += slopes
  for s in (-1, 1):  # the triangles under the roof
    g = plate([(-d / 2, 0), (d / 2, 0), (0, h)], t, bevel=0, mat=W, name='Gable')
    g.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    g.location = (s * (w / 2 - t / 2), 0, top - 0.01)
    parts.append(g)
    parts += _side_window(s * w / 2, 0, top + h * 0.22, 0.8, min(1.0, h * 0.4), F, lit)
    for f in range(n):
      parts += _side_window(s * w / 2, -d * 0.22, foot + fh * f + 0.95, 1.1, 1.25, F, lit) + _side_window(s * w / 2, d * 0.24, foot + fh * f + 0.95, 1.1, 1.25, F, lit)
  dx = 0 if not cottage else -w * 0.12
  spots = [x for x in ((-w * 0.34, -w * 0.12, w * 0.12, w * 0.34) if w > 8 else (-w * 0.34, w * 0.30))]
  for f in range(n):
    for x in spots:
      if f == 0 and abs(x - dx) < 1.35:
        continue
      b, ww = foot + fh * f + 0.90, 1.15
      parts += _window(x, b, ww, 1.35, -d / 2 - 0.01, F, lit) + _window(x, b, ww, 1.35, d / 2 + 0.01, F, lit)
      if cottage:
        for s in (-1, 1):
          parts.append(box((0.42, 0.05, 1.40), at=(x + s * (ww / 2 + 0.26), -d / 2 - 0.03, b + 0.675), bevel=0.01, mat=D, name='Shutter'))
        parts.append(box((ww, 0.22, 0.20), at=(x, -d / 2 - 0.18, b - 0.17), bevel=0.02, mat='terracotta', name='Flower box'))
        rnd = random.Random(int(x * 10))
        parts += [sphere(rnd.uniform(0.055, 0.085), at=(x - ww / 2 + 0.08 + i * (ww - 0.16) / 8, -d / 2 - 0.20, b - 0.02 + rnd.uniform(0, 0.05)), detail=2, mat=['#e2566b', '#f5b7c8', '#4f8a3c', '#f2c94c'][i % 4], name='Flowers') for i in range(9)]
  # door, steps and a small roof on posts
  parts += [box((1.05, 0.08, 2.1), at=(dx, -d / 2 - 0.03, foot + 1.05), bevel=0.01, mat=D, name='Door'), box((0.36, 0.02, 0.5), at=(dx, -d / 2 - 0.075, foot + 1.55), bevel=0.01, mat=make('glossy black', '#243642', rough=0.05), name='Door glass'), sphere(0.045, at=(dx + 0.40, -d / 2 - 0.11, foot + 1.0), mat='brass', name='Knob')]
  parts += [box((0.10, 0.12, 2.2), at=(dx + s * 0.58, -d / 2 - 0.04, foot + 1.10), bevel=0.01, mat=F, name='Door frame') for s in (-1, 1)] + [box((1.26, 0.14, 0.12), at=(dx, -d / 2 - 0.04, foot + 2.20), bevel=0.01, mat=F, name='Door frame')]
  parts += [box((2.3 - 0.35 * i, 1.5 - 0.40 * i, foot * (i + 1) / 3 ), at=(dx, -d / 2 - 0.70 + 0.15 * i, foot * (i + 1) / 6), bevel=0.015, mat='stone', name='Step') for i in range(3)]
  parts += [box((0.13, 0.13, 2.25), at=(dx + s * 0.88, -d / 2 - 1.05, foot * 0.55 + 1.15), bevel=0.015, mat=F, name='Post') for s in (-1, 1)]
  pr = box((2.3, 1.55, 0.10), at=(dx, -d / 2 - 0.66, foot + 2.52), rot=(14, 0, 0), bevel=0.02, mat=R, name='Porch roof')
  parts.append(pr)
  cx, cy = w * 0.28, d * 0.18
  z0 = top + h * (1 - cy / (d / 2)) - 0.3
  parts += [box((0.62, 0.62, 1.6), at=(cx, cy, z0 + 0.8), bevel=0.01, mat='brick', name='Chimney'), box((0.76, 0.76, 0.12), at=(cx, cy, z0 + 1.62), bevel=0.02, mat='stone', name='Chimney top'), cylinder(0.13, 0.3, at=(cx, cy, z0 + 1.80), mat='terracotta', name='Chimney pot')]
  return _whole('House', parts, at, rot, on)


def _side_window(x, y, b, w, h, frame, lit):
  s, t = (-1 if x < 0 else 1), 0.05
  out = [box((0.02, w, h), at=(x, y, b + h / 2), bevel=0, mat=make('lamp', '#ffd9a0', glow=0.9) if lit else make('glossy black', '#20303c', rough=0.04), name='Window')]
  for yy, z, ww, hh in ((y, b + t / 2, w + t, t), (y, b + h - t / 2, w + t, t), (y - w / 2 + t / 2, b + h / 2, t, h), (y + w / 2 - t / 2, b + h / 2, t, h), (y, b + h / 2, t * 0.7, h), (y, b + h * 0.55, w, t * 0.7)):
    out.append(box((0.09, ww, hh), at=(x + s * 0.045, yy, z), bevel=0.004, mat=frame, name='Window frame'))
  out.append(box((0.20, w + 0.22, 0.05), at=(x + s * 0.10, y, b - 0.025), bevel=0.008, mat=frame, name='Sill'))
  return out


def _modern(w, d, wall, door, lit, at, rot, on):
  W, wood, dark = make('plaster', wall or '#f6f4ef'), make('planks', '#9a673c'), make('matte plastic', '#2a2d31')
  glass = make('lamp', '#ffdca8', glow=0.55) if lit else make('glossy black', '#2c414d', rough=0.03)
  parts = [box((w * 1.35, d * 1.75, 0.16), at=(w * 0.02, -d * 0.22, 0.08), bevel=0.02, mat='concrete', name='Terrace')]
  z, h = 0.16, 3.0
  # ground floor: glass between a wooden and a stone end, set back under the upper floor
  parts += [box((w * 0.34, d * 0.80, h), at=(-w * 0.30, d * 0.06, z + h / 2), bevel=0.01, mat=wood, name='Garage wing'), box((w * 0.60, d * 0.72, h), at=(w * 0.17, d * 0.10, z + h / 2), bevel=0.01, mat=W, name='Living room')]
  fy = d * 0.10 - d * 0.36
  gx0, gw = w * -0.10, w * 0.52
  parts.append(box((gw, 0.06, h - 0.35), at=(gx0 + gw / 2, fy - 0.03, z + (h - 0.35) / 2 + 0.05), bevel=0, mat=glass, name='Glass front'))
  parts += [box((0.07, 0.14, h - 0.30), at=(gx0 + gw * i / 5, fy - 0.05, z + (h - 0.30) / 2 + 0.03), bevel=0.004, mat=dark, name='Glass frame') for i in range(6)] + [box((gw + 0.07, 0.14, 0.07), at=(gx0 + gw / 2, fy - 0.05, zz), bevel=0.004, mat=dark, name='Glass frame') for zz in (z + 0.05, z + h - 0.30)]
  gy = d * 0.06 - d * 0.40
  parts += [box((w * 0.25, 0.08, 2.35), at=(-w * 0.30, gy - 0.03, z + 1.175), bevel=0.01, mat=dark, name='Garage door')] + [box((w * 0.25, 0.03, 0.02), at=(-w * 0.30, gy - 0.075, z + 0.47 * i), bevel=0, mat=METAL, name='Garage groove') for i in range(1, 5)]
  # upper floor, pushed forward over the glass
  uz, uh, uw, ud, ux, uy = z + h, 2.9, w * 0.74, d * 0.86, w * 0.16, -d * 0.06
  parts += [box((uw, ud, 0.24), at=(ux, uy, uz + 0.12), bevel=0.01, mat=W, name='Floor slab'), box((uw - 0.5, ud * 0.80, uh - 0.2), at=(ux, uy + ud * 0.09, uz + uh / 2), bevel=0, mat=W, name='Upper floor'), box((uw + 0.5, ud + 0.4, 0.26), at=(ux, uy, uz + uh + 0.05), bevel=0.015, mat=W, name='Flat roof')]
  parts += [box((0.24, ud, uh), at=(ux + s * (uw / 2 - 0.12), uy, uz + uh / 2), bevel=0.01, mat=W, name='Side wall') for s in (-1, 1)]
  ufy = uy + ud * 0.09 - ud * 0.40
  parts.append(box((uw * 0.62, 0.06, uh - 0.55), at=(ux + uw * 0.14, ufy - 0.03, uz + 0.28 + (uh - 0.55) / 2), bevel=0, mat=glass, name='Upper glass'))
  parts += [box((0.06, 0.12, uh - 0.50), at=(ux + uw * (0.14 - 0.31 + 0.62 * i / 4), ufy - 0.05, uz + 0.26 + (uh - 0.5) / 2), bevel=0.004, mat=dark, name='Glass frame') for i in range(5)]
  slats = 9
  parts += [box((0.11, 0.09, uh - 0.24), at=(ux - uw / 2 + 0.38 + i * 0.24, ufy - 0.08, uz + 0.24 + (uh - 0.24) / 2), bevel=0.008, mat=wood, name='Slat') for i in range(slats)]
  # a balcony rail of glass
  ry = uy - ud / 2 + 0.06
  parts += [box((uw - 0.5, 0.025, 0.95), at=(ux, ry, uz + 0.72), bevel=0, mat=make('glass', '#dff0f2'), name='Rail glass'), box((uw - 0.48, 0.06, 0.05), at=(ux, ry, uz + 1.20), bevel=0.01, mat=METAL, name='Rail')]
  parts += [cylinder(0.09, h, at=(ux + uw / 2 - 0.5, uy - ud / 2 + 0.35, z + h / 2), mat=dark, name='Column')]
  # pool and two loungers
  px, py, pw, pd = w * 0.22, -d * 0.76, w * 0.52, d * 0.34
  parts += [box((pw + 0.5, pd + 0.5, 0.10), at=(px, py, 0.18), bevel=0.02, mat='stone', name='Pool rim'), box((pw, pd, 0.06), at=(px, py, 0.215), bevel=0.004, mat=make('water', '#38b6d1', rough=0.05), name='Pool')]
  for i in range(2):
    x, y = -w * 0.20 - i * 1.15, -d * 0.76
    parts += [box((0.7, 1.35, 0.10), at=(x, y - 0.25, 0.42), bevel=0.04, mat='#ffffff', name='Lounger'), box((0.7, 0.75, 0.10), at=(x, y + 0.68, 0.62), rot=(38, 0, 0), bevel=0.04, mat='#ffffff', name='Lounger back')] + [box((0.6, 0.06, 0.26), at=(x, y + yy, 0.29), bevel=0.01, mat=wood, name='Lounger leg') for yy in (-0.75, 0.30)]
  return _whole('House', parts, at, rot, on)


def spaceship(length=8, kind='explorer', color='#e8eaee', color2='#e4572e', glow='#4fc3ff', at=(0, 0, 0), rot=None, on=None, flying=True):
  """A spaceship, its nose towards -y. kind: explorer (round, stubby wings), fighter (slim, long swept wings), saucer."""
  M, A, D, G = make('car paint', color, rough=0.32), make('car paint', color2, rough=0.35), make('gunmetal'), make('glow', glow, glow=7)
  pane, parts = make('glossy black', '#0e2030', rough=0.03), []
  if str(kind).lower() in ('saucer', 'ufo', 'flying saucer', 'alien'):
    parts = [lathe([(0, -0.10), (0.16, -0.10), (0.30, -0.055), (0.50, 0.0), (0.495, 0.012), (0.34, 0.075), (0.20, 0.10), (0, 0.10)], mat=M, name='Hull'), sphere((0.185, 0.185, 0.15), at=(0, 0, 0.095), mat=make('glass', '#bfeaff'), name='Dome'), torus(0.50, 0.010, at=(0, 0, 0.005), mat=A, name='Rim'), torus(0.19, 0.010, at=(0, 0, 0.098), mat=D, name='Dome ring'), cylinder(0.12, 0.03, at=(0, 0, -0.105), mat=G, name='Engine')]
    parts += [sphere(0.017, at=(0.42 * math.cos(a), 0.42 * math.sin(a), 0.045), detail=3, mat=G, name='Lamp') for a in [2 * math.pi * i / 16 for i in range(16)]]
    parts += [box((0.02, 0.10, 0.008), at=(0.29 * math.cos(a), 0.29 * math.sin(a), 0.088), rot=(0, 18, math.degrees(a)), bevel=0.003, mat=D, name='Panel') for a in [2 * math.pi * i / 8 for i in range(8)]]
    parts += [capsule((0, 0.02, 0.09), (0, 0.02, 0.15), 0.030, mat='#79c267', name='Pilot'), sphere((0.045, 0.040, 0.042), at=(0, 0.015, 0.185), mat='#8ed67a', name='Pilot head')] + [sphere((0.012, 0.008, 0.017), at=(s * 0.018, -0.022, 0.190), mat='eye', name='Pilot eye') for s in (-1, 1)]
    g = _whole('Spaceship', parts, at, rot, on, length)
  else:
    slim = str(kind).lower() in ('fighter', 'jet', 'x-wing', 'racer', 'sport')
    f = 0.62 if slim else 1.0
    hull = [(0, -0.50, 0.000, 0.004, 0.004), (0, -0.46, 0.000, 0.022 * f, 0.018 * f), (0, -0.36, 0.004, 0.052 * f, 0.042 * f), (0, -0.20, 0.010, 0.086 * f, 0.070 * f), (0, 0.02, 0.012, 0.108 * f, 0.082 * f), (0, 0.24, 0.010, 0.104 * f, 0.078 * f), (0, 0.38, 0.006, 0.080 * f, 0.062 * f)]
    body = loft(hull, square=0.18, mat=M, name='Hull')
    paint(body, A, where=lambda p, n: p.y < -0.42 or 0.215 < p.y < 0.245)
    parts.append(body)
    cz = 0.055 * f + 0.004
    parts.append(loft([(0, -0.335, cz - 0.018, 0.010, 0.006), (0, -0.28, cz, 0.036 * f + 0.004, 0.030 * f + 0.006), (0, -0.18, cz + 0.016 * f, 0.050 * f + 0.004, 0.040 * f + 0.006), (0, -0.07, cz + 0.018 * f, 0.044 * f, 0.030 * f), (0, 0.0, cz + 0.010 * f, 0.022 * f, 0.012 * f)], mat=pane, name='Canopy'))
    parts += [torus(0.0498 * f + 0.004, 0.0035, axis='y', at=(0, -0.18, cz + 0.016 * f), mat=D, name='Canopy frame')]
    span, sweep = (0.52, 0.30) if slim else (0.40, 0.20)
    wing = [(0.06 * f, -0.05), (span * 0.92, 0.02 + sweep), (span, 0.06 + sweep), (span, 0.13 + sweep), (span * 0.9, 0.14 + sweep), (0.06 * f, 0.30)]
    for s in (-1, 1):
      w = plate([(s * x, y) for x, y in wing], 0.016, bevel=0.005, mat=M, name='Wing')
      w.location.z = -0.004
      paint(w, A, where=lambda p, n: abs(p.x) > span * 0.86)
      parts.append(w)
      parts.append(plate([(s * x, y) for x, y in ((0.13, 0.135), (span * 0.80, 0.075 + sweep), (span * 0.80, 0.11 + sweep), (0.13, 0.215))], 0.022, bevel=0.002, mat=D, name='Wing panel'))
      parts[-1].location.z = -0.004
      parts += [capsule((s * span, 0.0 + sweep - 0.10, -0.002), (s * span, 0.17 + sweep, -0.002), 0.013, mat=D, name='Wing tip'), capsule((s * span, sweep - 0.22, -0.002), (s * span, sweep - 0.08, -0.002), 0.0055, mat=METAL, name='Cannon'), sphere(0.010, at=(s * span, 0.185 + sweep, -0.002), detail=3, mat=G, name='Tip light')]
      # engines beside the body
      ex, ez, er = s * (0.105 * f + 0.035), 0.012, 0.044 if not slim else 0.036
      parts += [lathe([(0, -0.02), (er * 0.55, -0.02), (er * 0.85, 0.02), (er, 0.08), (er, 0.22), (er * 0.86, 0.28), (er * 0.72, 0.28), (er * 0.66, 0.24), (0, 0.24)], rot=(-90, 0, 0), at=(0, 0, 0), mat=M, name='Engine')]
      parts[-1].location = (ex, 0.16, ez)
      parts += [torus(er * 0.96, 0.005, axis='y', at=(ex, 0.30, ez), mat=A, name='Engine ring'), torus(er * 0.80, 0.007, axis='y', at=(ex, 0.438, ez), mat=D, name='Nozzle'), cylinder(er * 0.68, 0.03, axis='y', at=(ex, 0.412, ez), mat=G, name='Engine glow'), cone(er * 0.58, 0.16, tip=0.002, rot=(-90, 0, 0), at=(ex, 0.50, ez), mat=make('glow', glow, glow=4), name='Exhaust')]
      fin = plate([(0.20, 0.03), (0.36, 0.17), (0.42, 0.17), (0.40, 0.03)], 0.012, bevel=0.004, mat=A, name='Fin')
      fin.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
      fin.rotation_euler = (0, math.radians(s * 18), 0)
      fin.location = (s * 0.050 * f, 0, 0.045 * f)
      parts.append(fin)
      for i in range(3):
        o = box((0.006, 0.030, 0.012), at=(s * 0.3, 0.02 + i * 0.045, 0.035 * f), bevel=0.002, mat=pane, name='Porthole')
        combine.stick(o, body, way=(-s, 0, 0), sink=0.003)
        parts.append(o)
    parts += [cylinder(0.052 * f, 0.03, axis='y', at=(0, 0.392, 0.006), mat=D, name='Main nozzle'), cylinder(0.041 * f, 0.034, axis='y', at=(0, 0.395, 0.006), mat=G, name='Main glow'), tube([(0, 0.10, 0.09 * f), (0, 0.13, 0.13 * f + 0.02)], [0.004, 0.0015], mat=METAL, name='Aerial')]
    parts += [box((0.05 * f, 0.05, 0.012), at=(0, 0.10 + i * 0.075, 0.085 * f + 0.004), bevel=0.003, mat=D, name='Vent') for i in range(2)]
    g = _whole('Spaceship', parts, at, rot, on, length)
  if flying:
    base.tag([c for c in g.children_recursive if c.type == 'MESH'], 'bob_flies')
    if on is None and base.bounds(g).bottom < length * 0.15:
      g.location.z += length * 0.16 - base.bounds(g).bottom
  return g


def sword(length=1.0, kind='long', color='#2c4f8f', blade=None, gem='#c22436', at=(0, 0, 0), rot=None, on=0.0):
  """A sword, standing on its tip-up end: the point is above. kind: long (knight), fantasy (broad, glowing runes), katana, dagger."""
  k = str(kind).lower()
  fan, kat = k in ('fantasy', 'magic', 'epic', 'hero', 'great'), k in ('katana', 'samurai', 'ninja')
  L, w, t = 0.74, 0.030 if not fan else 0.052, 0.0055 if not fan else 0.010
  S, B, G = make('steel', blade, rough=0.18) if blade else make('steel', rough=0.18), make('leather', color), make('gold' if not kat else 'gunmetal')
  rows, n = [], 26
  for i in range(n + 1):
    u = i / n
    z = 0.255 + L * u
    ww = w * (1 - 0.22 * u)
    if fan:
      ww = w * (1 - 0.16 * u + 0.10 * math.sin(u * math.pi * 2.2))
    if u > 0.86:
      ww *= max(0.02, 1 - ((u - 0.86) / 0.14) ** 1.6)
    tt = t * (1 - 0.35 * u) * (1 if u < 0.9 else max(0.1, (1 - u) / 0.1))
    bend_ = 0.045 * u * u if kat else 0
    if kat:
      a = [(-0.017, 0.10), (-0.012, 0.9), (0.006, 1.0), (0.017, 0.0), (0.006, -1.0), (-0.012, -0.9), (-0.017, -0.10)]
      f = 1 if u < 0.93 else max(0.05, 1 - (u - 0.93) / 0.07)
      rows.append([(x * (f if x > 0 else 1) + bend_ - (0.017 * (1 - f)), y * 0.0045, z) for x, y in a])
    else:
      groove = 0.45 if u < 0.62 else 1.0
      rows.append([(ww * x, tt * y, z) for x, y in ((-1, 0), (-0.42, 0.92), (-0.14, groove), (0.14, groove), (0.42, 0.92), (1, 0), (0.42, -0.92), (0.14, -groove), (-0.14, -groove), (-0.42, -0.92))])
  m = len(rows[0])
  verts = [p for r in rows for p in r]
  faces = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n) for j in range(m)] + [tuple(reversed(range(m))), tuple(range(n * m, (n + 1) * m))]
  parts = [finish(solid('Blade', verts, faces), edge=0, angle=12, mat=S)]
  if kat:
    parts += [cylinder(0.040, 0.008, at=(0, 0, 0.250), mat=G, name='Guard'), torus(0.040, 0.003, at=(0, 0, 0.250), mat='gold', name='Guard rim'), loft([(0, 0, 0.012, 0.0165, 0.012), (0, 0, 0.13, 0.0155, 0.011), (0, 0, 0.247, 0.0165, 0.012)], mat=make('cotton', '#1c1c22'), caps='flat', name='Grip')]
    parts += [box((0.016, 0.027, 0.016), at=(0, 0, 0.03 + i * 0.0235), rot=(0, 45, 0), bevel=0.003, mat=make('cotton', color), name='Wrap') for i in range(9)]
    parts.append(cylinder(0.018, 0.016, at=(0, 0, 0.008), mat='gold', bevel=0.004, name='Pommel'))
  else:
    parts.append(lathe([(0, 0.05), (0.013, 0.05), (0.0155, 0.09), (0.0145, 0.14), (0.0155, 0.19), (0.013, 0.235), (0, 0.235)], mat=B, name='Grip'))
    parts.append(tube([(0.0158 * math.cos(a), 0.0158 * math.sin(a), 0.058 + 0.168 * i / 72) for i, a in enumerate([i * 2 * math.pi / 8 for i in range(73)])], 0.0022, mat='gold', curve=False, name='Grip wire'))
    s_ = 1.35 if fan else 1.0
    for s in (-1, 1):
      parts.append(tube([(0, 0, 0.243), (s * 0.055 * s_, 0, 0.243), (s * 0.095 * s_, 0, 0.252 if not fan else 0.275), (s * 0.118 * s_, 0, 0.270 if not fan else 0.315)], [0.012, 0.0095, 0.0085, 0.010 if not fan else 0.003], mat=G, name='Guard'))
      if not fan:
        parts.append(sphere(0.0135, at=(s * 0.118, 0, 0.271), mat=G, name='Guard end'))
    parts += [box((0.052 * s_, 0.026, 0.030), at=(0, 0, 0.243), bevel=0.007, mat=G, name='Guard block'), lathe([(0, 0), (0.012, 0.002), (0.023, 0.016), (0.024, 0.028), (0.015, 0.045), (0.012, 0.053), (0, 0.053)], mat=G, name='Pommel')]
    for s in (-1, 1):
      parts += [sphere((0.0095 * s_, 0.006, 0.0095 * s_), at=(0, s * 0.0135, 0.243), mat=make('crystal', gem), name='Gem'), sphere((0.009, 0.005, 0.009), at=(0, s * 0.0215, 0.024), mat=make('crystal', gem), name='Pommel gem')]
    if fan:
      for i in range(5):
        z = 0.34 + i * 0.075
        for s in (-1, 1):
          parts.append(plate([(0, 0.022), (0.010, 0), (0, -0.022), (-0.010, 0)], 0.003, stand=True, at=(0, 0, 0), mat=make('glow', '#56d7ff', glow=4), name='Rune'))
          parts[-1].location = (0, s * 0.0052 * (1 - 0.35 * (z - 0.255) / L), z)
  return _whole('Sword', parts, at, rot, on, length * (0.42 if k in ('dagger', 'knife') else 1))


def donut(r=0.05, icing='#f27aa5', dough='#d99a55', sprinkles=True, at=(0, 0, 0), rot=None, on=0.0, seed=1, bite=False):
  """A glazed donut, r is to its outer edge. icing: a colour ('#4a2616' for chocolate); sprinkles: True, False or a list of colours."""
  R, q, rnd = r * 0.64, r * 0.36, random.Random(seed)
  body = torus(R, q, mat=make('bread', dough), name='Dough')
  body.scale.z = 0.86
  base.apply(body)
  band = make('bread', shade(dough, 1.32))
  paint(body, band, where=lambda p, n: abs(p.z) < q * 0.13)
  n, m, th = 180, 26, q * 0.075
  verts, faces = [], []
  drip = [0.0] * n
  for i in range(n):
    a = 2 * math.pi * i / n
    drip[i] = 0.10 * math.sin(a * 5 + 1.1) + 0.09 * math.sin(a * 8 + 2.7) + 0.06 * math.sin(a * 13)
  for i in range(n):
    a = 2 * math.pi * i / n
    lo, hi = math.radians(-8 - 95 * (0.10 + drip[i])), math.radians(168 + 26 * math.sin(a * 7))
    for lay in (0, 1):
      for j in range(m + 1):
        t = lo + (hi - lo) * j / m
        edge = min(j, m - j) / m
        o = q * 1.0 + (th * min(1, (edge * 9) ** 0.5) if lay == 0 else -th * 0.5)
        rr = R + math.cos(t) * o
        verts.append((math.cos(a) * rr, math.sin(a) * rr, math.sin(t) * o * 0.86))
  k = 2 * (m + 1)
  for i in range(n):
    b, c = i * k, (i + 1) % n * k
    for j in range(m):
      faces += [(b + j, c + j, c + j + 1, b + j + 1), (b + m + 1 + j, b + m + 2 + j, c + m + 2 + j, c + m + 1 + j)]
    faces += [(b, b + m + 1, c + m + 1, c), (b + m, c + m, c + 2 * m + 1, b + 2 * m + 1)]
  ice = finish(solid('Icing', verts, faces), edge=0, angle=80, mat=make('glossy plastic', icing, rough=0.16))
  parts = [body, ice]
  if sprinkles:
    cols = sprinkles if isinstance(sprinkles, (list, tuple)) else ['#fff5e0', '#ffd23f', '#3fb8e0', '#ff5d5d', '#7ccf6a', '#8d63d2']
    seen, tries = [], 0
    while len(seen) < 85 and tries < 3000:
      tries += 1
      a, t = rnd.uniform(0, 2 * math.pi), math.radians(rnd.uniform(18, 158))
      nrm = V((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
      p = V((math.cos(a) * R, math.sin(a) * R, 0)) + V((nrm.x * (q + th), nrm.y * (q + th), nrm.z * (q + th) * 0.86))
      if any((p - s).length < r * 0.095 for s in seen):
        continue
      seen.append(p)
      side = nrm.orthogonal().normalized()
      side.rotate(Matrix.Rotation(rnd.uniform(0, 6.28), 3, nrm))
      p = p + nrm * r * 0.008
      parts.append(capsule(p - side * r * 0.036, p + side * r * 0.036, r * 0.0165, mat=make('glossy plastic', rnd.choice(cols)), name='Sprinkle'))
    s = combine.join(parts[2:], name='Sprinkles')
    s['bob_scatter'] = True
    parts = [body, ice, s]
  if bite:
    combine.cut([body], *[sphere(r * 0.24, at=(r * (0.92 + 0.05 * (i % 2)), (i - 1) * r * 0.26, 0)) for i in range(3)])
  return _whole('Donut', parts, at, rot, on)


def burger(r=0.055, cheese=True, patties=1, at=(0, 0, 0), rot=None, on=0.0, seed=2):
  """A burger with everything: bun with sesame, lettuce, tomato, cheese, onion, patty."""
  rnd, z, parts = random.Random(seed), 0.0, []
  bun = make('bread', '#d08a3e')
  parts.append(lathe([(0, 0), (r * 0.86, 0), (r * 0.98, r * 0.07), (r * 0.99, r * 0.22), (r * 0.92, r * 0.28), (0, r * 0.28)], curve=False, mat=bun, soft=1, name='Bun below'))
  z = r * 0.28
  def wave(rr, amp, thick, mat, name, many=11, z0=0, droop=0.0):
    n, k = 144, 7
    vs = []
    for i in range(n):
      a = 2 * math.pi * i / n
      for j in range(k + 1):
        u = j / k
        e = rr * (1 + 0.05 * math.sin(a * 3 + 1) + 0.03 * math.sin(a * many))
        vs.append((math.cos(a) * e * u, math.sin(a) * e * u, z0 + amp * u ** 4 * math.sin(a * many) + 0.4 * amp * u ** 5 * math.sin(a * (many * 2 + 1)) - droop * u ** 6))
    fs = [(i * (k + 1) + j, i * (k + 1) + j + 1, (i + 1) % n * (k + 1) + j + 1, (i + 1) % n * (k + 1) + j) for i in range(n) for j in range(k)]
    o = finish(solid(name, vs, fs), edge=0, angle=80, mat=mat)
    combine.solidify(o, thick)
    return base.apply(o)
  parts.append(wave(r * 1.12, r * 0.075, r * 0.018, make('leaf', '#7dbb3c'), 'Lettuce', 13, z + r * 0.03, r * 0.03))
  z += r * 0.06
  for i in range(3):
    a = i * 2.1 + 0.4
    t = cylinder(r * 0.50, r * 0.075, at=(math.cos(a) * r * 0.45, math.sin(a) * r * 0.45, z + r * 0.045 + i * r * 0.006), mat=make('jelly', '#d8362a', rough=0.2), bevel=r * 0.015, name='Tomato')
    parts.append(t)
  z += r * 0.10
  for p in range(max(1, patties)):
    from .organic import rough as rougher
    pat = lathe([(0, 0), (r * 0.94, 0), (r * 1.03, r * 0.07), (r * 1.02, r * 0.17), (r * 0.93, r * 0.23), (0, r * 0.23)], curve=False, soft=2, at=(0, 0, z), mat=make('chocolate', '#54301b', rough=0.75, bump=1.6), name='Patty')
    parts.append(rougher(pat, r * 0.035, r * 0.16, seed + p) or pat)
    z += r * 0.225
    if cheese:
      s, n = r * 0.98, 24
      vs = [((i / n * 2 - 1) * s, (j / n * 2 - 1) * s) for i in range(n + 1) for j in range(n + 1)]
      ca, sa = math.cos(0.5 + p), math.sin(0.5 + p)
      vs = [(x * ca - y * sa, x * sa + y * ca) for x, y in vs]
      drop = lambda x, y: -max(0, math.hypot(x, y) - r * 0.93) * 1.15
      sq = [(min(1, (r * 0.93 + (math.hypot(x, y) - r * 0.93) * 0.62) / math.hypot(x, y)) if math.hypot(x, y) > r * 0.93 else 1) for x, y in vs]
      o = finish(solid('Cheese', [(x * k, y * k, z + r * 0.012 + drop(x, y)) for (x, y), k in zip(vs, sq)], [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)]), edge=0, angle=80, mat=make('cheese', '#f7b32b'))
      combine.solidify(o, r * 0.035)
      parts.append(base.apply(o))
      z += r * 0.03
  parts += [torus(r * q, r * 0.028, at=(r * 0.10 * s, 0, z + r * 0.03), mat=make('jelly', '#e9d3e6', rough=0.2), name='Onion') for q, s in ((0.62, 1), (0.40, -1))]
  z += r * 0.045
  top = lathe([(0, 0), (r * 0.92, 0), (r * 1.03, r * 0.10), (r * 1.02, r * 0.28), (r * 0.80, r * 0.56), (r * 0.42, r * 0.72), (0, r * 0.76)], at=(0, 0, z), mat=make('bread', '#c97f35', rough=0.35), name='Bun')
  parts.append(top)
  from mathutils.bvhtree import BVHTree
  skin, seeds, spots = BVHTree.FromPolygons([top.matrix_basis @ v.co for v in top.data.vertices], [tuple(p.vertices) for p in top.data.polygons]), [], []
  for _ in range(900):
    if len(seeds) > 75:
      break
    a, u = rnd.uniform(0, 6.283), math.sqrt(rnd.uniform(0, 0.72))
    hit, nrm, _, _ = skin.ray_cast(V((math.cos(a) * r * u, math.sin(a) * r * u, z + r * 2)), V((0, 0, -1)))
    if hit is None or any((hit - q).length < r * 0.10 for q in spots):
      continue
    spots.append(hit)
    e = sphere((r * 0.024, r * 0.036, r * 0.013), detail=2, mat=make('cream', '#f6e7c4'), name='Sesame')
    e.rotation_euler = (nrm.to_track_quat('Z', 'Y') @ Matrix.Rotation(rnd.uniform(0, 6.28), 3, 'Z').to_quaternion()).to_euler()
    e.location = hit + nrm * r * 0.004
    seeds.append(e)
  s = combine.join(seeds, name='Sesame')
  s['bob_scatter'] = True
  return _whole('Burger', parts + [s], at, rot, on)


def fries(height=0.11, n=34, color='#d5322b', label='', at=(0, 0, 0), rot=None, on=0.0, seed=3):
  """A paper box full of fries."""
  h, rnd = height * 0.62, random.Random(seed)
  w0, d0, w1, d1 = h * 0.42, h * 0.22, h * 0.58, h * 0.30
  lip = lambda x: h * (0.80 + 0.32 * (abs(x) / w1) ** 2)
  P, parts, k = make('paper', color), [], 24
  for s in (-1, 1):  # front and back, the front lower in the middle
    vs, fs = [], []
    for i in range(k + 1):
      u = i / k * 2 - 1
      top = (h * (0.72 + 0.28 * u * u)) if s < 0 else h * (1.22 - 0.22 * u * u)
      for j in range(9):
        q = j / 8 * top / h
        f = min(q, 1.25)
        vs.append((u * (w0 + (w1 - w0) * f), s * (d0 + (d1 - d0) * f) * (1 - 0.55 * u ** 4) , j / 8 * top))
    fs = [(i * 9 + j, i * 9 + j + 1, (i + 1) * 9 + j + 1, (i + 1) * 9 + j) for i in range(k) for j in range(8)]
    o = finish(solid('Box', vs, fs), edge=0, angle=80, mat=P)
    combine.solidify(o, h * 0.018)
    parts.append(base.apply(o))
  for s in (-1, 1):
    e = 0.45
    vs = [(s * w0, -d0 * e, 0), (s * w0, d0 * e, 0), (s * w1, d1 * e, h), (s * w1, -d1 * e, h)]
    o = finish(solid('Box side', vs, [(0, 1, 2, 3)]), edge=0, mat=P)
    combine.solidify(o, h * 0.018)
    parts.append(base.apply(o))
  parts.append(box((w0 * 1.9, d0 * 0.8, h * 0.03), at=(0, 0, h * 0.02), bevel=0, mat=P, name='Box bottom'))
  for i in range(n):
    x = rnd.uniform(-0.84, 0.84)
    y = rnd.uniform(-0.26, 0.26) * (1 - 0.6 * x ** 4)
    l, t = height * rnd.uniform(0.66, 0.98), h * 0.052
    f = box((t * 2, t * 2, l), bevel=t * 0.35, mat=make('bread', rnd.choice(['#f0c04c', '#eab43f', '#f5cc62'])), name='Fry')
    f.rotation_euler = (math.radians(rnd.uniform(-3, 3) - y * 5), math.radians(x * 15 + rnd.uniform(-6, 6)), rnd.uniform(0, 1.5))
    f.location = (x * w0 * 0.92, y * d0, h * 0.10 + l / 2 + rnd.uniform(0, h * 0.10))
    parts.append(f)
  return _whole('Fries', parts, at, rot, on)


def finger_ring(size=0.02, metal='gold', stone='#eaf6ff', cut='round', side_stones=True, at=(0, 0, 0), rot=None, on=0.0):
  """A finger ring with a cut stone in six claws, standing upright. size: how wide it is. stone: a colour, '' for a plain band."""
  r = size / 2
  M, parts = make(metal), []
  prof = [(r * 0.90, -r * 0.13), (r * 1.0, -r * 0.13), (r * 1.06, -r * 0.05), (r * 1.06, r * 0.05), (r * 1.0, r * 0.13), (r * 0.90, r * 0.13), (r * 0.90, -r * 0.13)]
  band = lathe(prof, sides=128, rot=(90, 0, 0), at=(0, 0, 0), curve=False, soft=1, mat=M, name='Band')
  parts.append(band)
  if stone:
    g, zt = r * 0.44, r * 1.30
    def gem(R, z, name='Stone'):
      n, rows = 16, [(0.0, -0.86), (0.52, -0.42), (1.0, -0.03), (1.0, 0.03), (0.80, 0.22), (0.56, 0.33)]
      vs, fs = [(0, 0, z + rows[0][1] * R)], []
      for q, (f, zz) in enumerate(rows[1:]):
        for i in range(n):
          a = 2 * math.pi * (i + (0.5 if q % 2 else 0)) / n
          vs.append((math.cos(a) * f * R, math.sin(a) * f * R, z + zz * R))
      fs += [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
      for q in range(len(rows) - 2):
        b, c = 1 + q * n, 1 + (q + 1) * n
        for i in range(n):
          j = (i + 1) % n
          if q % 2 == 0:
            fs += [(b + i, b + j, c + i), (b + j, c + j, c + i)]
          else:
            fs += [(b + i, c + j, c + i), (b + i, b + j, c + j)]
      fs.append(tuple(1 + (len(rows) - 2) * n + i for i in range(n)))
      return finish(solid(name, vs, fs), edge=0, angle=1, mat=make('crystal', stone))
    parts.append(gem(g, zt + g * 0.42))
    parts += [torus(g * 0.62, r * 0.030, at=(0, 0, zt - g * 0.10), mat=M, name='Setting'), lathe([(0, r * 0.98), (r * 0.10, r * 0.98), (g * 0.30, r * 1.06), (g * 0.52, zt - g * 0.08), (g * 0.40, zt - g * 0.08), (0, r * 1.10)], mat=M, name='Setting foot')]
    for i in range(6):
      a = math.pi * 2 * i / 6 + 0.3
      c, s = math.cos(a), math.sin(a)
      parts.append(tube([(c * g * 0.42, s * g * 0.42, r * 1.10), (c * g * 0.92, s * g * 0.92, zt + g * 0.20), (c * g * 1.03, s * g * 1.03, zt + g * 0.46), (c * g * 0.86, s * g * 0.86, zt + g * 0.62)], [r * 0.030, r * 0.032, r * 0.034, r * 0.028], mat=M, name='Claw'))
    if side_stones:
      for s in (-1, 1):
        for i in range(4):
          a = math.radians(90 - s * (27 + i * 12.5))
          q = gem(r * (0.115 - i * 0.008), 0, 'Small stone')
          q.rotation_euler = (0, math.radians(90) - a, 0)
          q.location = (math.cos(a) * r * 1.105, 0, math.sin(a) * r * 1.105)
          b = torus(r * (0.120 - i * 0.008), r * 0.020, mat=M, name='Small setting')
          b.rotation_euler, b.location = q.rotation_euler, V(q.location) * 0.985
          parts += [q, b]
  g = _whole('Ring', parts, at, rot, on)
  return g


def skateboard(length=0.8, color='#ef6a3a', wheels='#f5efe0', art=True, at=(0, 0, 0), rot=None, on=0.0):
  """A skateboard, its nose towards -x: bent deck, grip tape, trucks, wheels, and art below. rot=(90,0,0) shows the art."""
  L, W, th, n, m = 1.0, 0.255, 0.014, 60, 14
  def z_at(x):
    e = max(0, abs(x) - 0.325)
    return 0.62 * e ** 1.25 * 1.05
  def half(x):
    e = max(0, abs(x) - (0.5 - W / 2)) / (W / 2)
    return W / 2 * math.sqrt(max(0, 1 - min(1, e) ** 2.2))
  def slab(dz, thick, scale, mat, name):
    vs, fs = [], []
    for lay in (0, 1):
      for i in range(n + 1):
        x = (-0.5 + i / n) * scale
        x = math.copysign(0.5 * scale - 1e-4, x) if abs(x) > 0.5 * scale - 1e-4 else x
        h = max(0.002, half(x / scale) * scale)
        for j in range(m + 1):
          v = j / m * 2 - 1
          vs.append((x, v * h, z_at(x) + 0.012 * (v * h / (W / 2)) ** 2 + dz + (thick if lay else 0)))
    k = m + 1
    q = (n + 1) * k
    for i in range(n):
      for j in range(m):
        a = i * k + j
        fs += [(a, a + 1, a + k + 1, a + k), (q + a, q + a + k, q + a + k + 1, q + a + 1)]
      fs += [(i * k, (i + 1) * k, q + (i + 1) * k, q + i * k), (i * k + m, q + i * k + m, q + (i + 1) * k + m, (i + 1) * k + m)]
    for j in range(m):
      a = n * k + j
      fs += [(j, q + j, q + j + 1, j + 1), (a, a + 1, q + a + 1, q + a)]
    return finish(solid(name, vs, fs), edge=0, angle=40, mat=mat)
  z = 0.105
  deck = slab(z, th * 0.62, 1.0, 'birch', 'Deck')
  low = slab(z - th * 0.30, th * 0.31, 0.998, make('glossy plastic', color), 'Deck art')
  parts = [deck, low, slab(z + th * 0.615, th * 0.10, 0.988, make('asphalt', '#17181a', scale=0.4), 'Grip tape')]
  if art:
    lo = z - th * 0.30
    for x, r, c in ((0.0, 0.085, '#ffd84d'), (0.0, 0.055, '#fff6e2'), (-0.20, 0.035, '#2f4a8a'), (0.20, 0.035, '#2f4a8a')):
      parts.append(cylinder(r, 0.002, at=(x, 0, lo - 0.0005 - 0.0006 * (c == '#fff6e2')), sides=48, bevel=0, mat=make('glossy plastic', c), name='Sticker'))
    s = plate(star(5, 0.045), 0.002, bevel=0, mat=make('glossy plastic', '#d62f3a'), name='Sticker star')
    s.location = (0, 0, lo - 0.0022)
    parts.append(s)
  for s in (-1, 1):
    x = s * 0.265
    parts += [box((0.085, 0.062, 0.008), at=(x, 0, z - th * 0.30 - 0.004), bevel=0.002, mat=METAL, name='Base plate'), cone(0.022, 0.034, tip=0.013, at=(x + s * 0.004, 0, z - 0.028), rot=(180, s * 14, 0), mat=make('rubber', color), name='Bushing'), loft([(x, -0.075, 0.042, 0.011, 0.010), (x, -0.03, 0.047, 0.014, 0.015), (x, 0, 0.052, 0.020, 0.021), (x, 0.03, 0.047, 0.014, 0.015), (x, 0.075, 0.042, 0.011, 0.010)], mat=METAL, name='Truck'), cylinder(0.0055, 0.262, axis='y', at=(x, 0, 0.040), mat='steel', name='Axle')]
    parts += [cylinder(0.0042, 0.003, at=(x + a * 0.032, b * 0.020, z + th * 0.735 + 0.0005), sides=16, bevel=0.0006, mat='steel', name='Bolt') for a in (-1, 1) for b in (-1, 1)]
    for t in (-1, 1):
      parts += [cylinder(0.038, 0.046, axis='y', at=(x, t * 0.104, 0.038), bevel=0.009, mat=make('glossy plastic', wheels), name='Wheel'), cylinder(0.017, 0.048, axis='y', at=(x, t * 0.104, 0.038), bevel=0.002, mat=METAL, name='Bearing'), cylinder(0.008, 0.012, axis='y', at=(x, t * 0.130, 0.040), sides=6, bevel=0.001, mat='steel', name='Nut')]
  return _whole('Skateboard', parts, at, rot, on, length)


def boat(length=12, kind='pirate', color=None, sail='#f1e7d0', at=(0, 0, 0), rot=None, on=0.0, flag=True):
  """A ship, its bow towards -y. kind: pirate (two decks, three masts, cannons, skull flag), sail (a yacht), rowing."""
  k = str(kind).lower()
  pir, row_ = k in ('pirate', 'galleon', 'ship', 'viking', 'old'), k in ('rowing', 'row', 'rowboat', 'canoe')
  wood = make('planks', color or '#7b4a28') if pir or row_ else make('car paint', color or '#f5f6f8')
  dark, deckm = make('old wood', '#4a2c18'), make('planks', '#b98a58')
  B, H = (0.135, 0.17) if pir else (0.15, 0.10) if row_ else (0.12, 0.13)
  n, m = 48, 18
  def st(u):  # u from bow 0 to stern 1: half width at the rail, keel, height of the rail
    b = B * (math.sin(math.pi * min(1, (u * 0.92 + 0.02)) ** 0.62) ** 0.75 if u < 0.62 else (1 - 0.30 * ((u - 0.62) / 0.38) ** 2) if (pir or not row_) else math.sin(math.pi * (u * 0.98 + 0.01) ** 0.8) ** 0.8)
    if u < 0.62 and not row_:
      b = B * min(1, math.sin(math.pi / 2 * min(1, u / 0.50 + 0.03)) ** 0.8)
    if row_:
      b = B * math.sin(math.pi * (0.03 + 0.85 * u) ** 0.85) ** 0.7
    keel = 0.02 + 0.30 * H * max(0, 1 - u / 0.22) ** 2 + 0.22 * H * max(0, (u - 0.78) / 0.22) ** 2
    rail = H * (1 + 0.38 * max(0, 1 - u / 0.40) ** 2 + (0.42 if pir else 0.10) * max(0, (u - 0.62) / 0.38) ** 2)
    return b, keel, rail
  def shell(inset, lift, mat, name, lo=0.0, hi=1.0):
    vs = []
    for i in range(n + 1):
      u = i / n
      b, ke, ra = st(u)
      b, y = max(0.002, b - inset), -0.5 + u
      for j in range(m + 1):
        t = j / m * 2 - 1
        f = lo + (hi - lo) * abs(t) ** 0.9
        x = math.copysign(b * min(1, (abs(f) ** 0.46)) * (1 - (0.10 if pir else 0) * max(0, f - 0.7) / 0.3), t)
        vs.append((x, y - 0.045 * f * max(0, 1 - u / 0.15), ke + lift + (ra - ke) * f))
    return vs
  outer, inner = shell(0, 0, None, ''), shell(0.012, 0.012, None, '')
  k1, q = m + 1, (n + 1) * (m + 1)
  fs = []
  for i in range(n):
    for j in range(m):
      a = i * k1 + j
      fs += [(a, a + 1, a + k1 + 1, a + k1), (q + a, q + a + k1, q + a + k1 + 1, q + a + 1)]
    fs += [(i * k1, (i + 1) * k1, q + (i + 1) * k1, q + i * k1), (i * k1 + m, q + i * k1 + m, q + (i + 1) * k1 + m, (i + 1) * k1 + m)]
  for j in range(m):
    a = n * k1 + j
    fs += [(j, q + j, q + j + 1, j + 1), (a, a + 1, q + a + 1, q + a)]
  hull = finish(solid('Hull', outer + inner, fs), edge=0, angle=38, mat=wood)
  parts = [hull]
  def deck(u0, u1, h, mat=deckm, name='Deck', inset=0.004):
    pts, w = [], 26
    for i in range(w + 1):
      u = u0 + (u1 - u0) * i / w
      b, ke, ra = st(u)
      f = base.clamp((h(u) - ke) / (ra - ke), 0.02, 1)
      pts.append((max(0.003, b * f ** 0.46 - inset), -0.5 + u, h(u)))
    vs = [(s * x, y, z + e) for e in (0, -0.008) for x, y, z in pts for s in (-1, 1)]
    c = 2 * (w + 1)
    f_ = []
    for i in range(w):
      a = 2 * i
      f_ += [(a, a + 1, a + 3, a + 2), (c + a, c + a + 2, c + a + 3, c + a + 1), (a, a + 2, c + a + 2, c + a), (a + 1, c + a + 1, c + a + 3, a + 3)]
    f_ += [(0, c, c + 1, 1), (2 * w, 2 * w + 1, c + 2 * w + 1, c + 2 * w)]
    return finish(solid(name, vs, f_), edge=0, mat=mat)
  # a rail along the upper edge and a line below it
  for f, r, mt in ((1.0, 0.0055, dark), (0.72, 0.0045, make('gold') if pir else make('car paint', '#1f3b63'))) + (((0.45, 0.004, dark),) if pir else ()):
    for s in (-1, 1):
      line = []
      for i in range(0, n + 1):
        u = i / n
        b, ke, ra = st(u)
        line.append((s * b * f ** 0.46 * (1 - (0.10 if pir else 0) * max(0, f - 0.7) / 0.3) * 1.004, -0.5 + u - 0.045 * f * max(0, 1 - u / 0.15), ke + (ra - ke) * f))
      parts.append(tube(line, r, curve=False, sides=10, mat=mt, name='Rail'))
  if row_:
    parts += [deck(0.10, 0.92, lambda u: 0.035, name='Floor')]
    for u in (0.24, 0.50, 0.76):
      b, ke, ra = st(u)
      parts.append(box((b * 1.86, 0.075, 0.012), at=(0, -0.5 + u, ra * 0.72), bevel=0.003, mat=deckm, name='Bench'))
    for s in (-1, 1):
      b, ke, ra = st(0.55)
      p, a, e = V((s * b * 0.98, 0.05, ra + 0.008)), V((s * b * 0.25, 0.09, ra + 0.05)), V((s * (b + 0.22), -0.02, 0.025))
      parts += [capsule(a, e, 0.006, mat=deckm, name='Oar'), torus(0.011, 0.003, axis='x', at=p, mat='iron', name='Oarlock')]
      bl = box((0.10, 0.036, 0.006), bevel=0.003, mat=deckm, name='Blade')
      bl.rotation_euler = (e - a).to_track_quat('X', 'Z').to_euler()
      bl.location = e + (e - a).normalized() * 0.04
      parts.append(bl)
    return _whole('Boat', parts, at, rot, on, length)
  dz = H * 0.74
  parts.append(deck(0.05, 0.99, lambda u: dz + 0.25 * H * max(0, 1 - u / 0.3) ** 2))
  def sheet_(w0, w1, z0, z1, y, belly, mat, name='Sail'):
    a, b = 16, 12
    vs = [((i / a * 2 - 1) * (w0 + (w1 - w0) * j / b), y - belly * math.sin(math.pi * j / b) ** 0.8 * (1 - 0.35 * (i / a * 2 - 1) ** 2) , z0 + (z1 - z0) * j / b + 0.012 * (1 - (i / a * 2 - 1) ** 2) * (1 - j / b)) for i in range(a + 1) for j in range(b + 1)]
    o = finish(solid(name, vs, [(i * (b + 1) + j, (i + 1) * (b + 1) + j, (i + 1) * (b + 1) + j + 1, i * (b + 1) + j + 1) for i in range(a) for j in range(b)]), edge=0, angle=80, mat=mat)
    combine.solidify(o, 0.003)
    return base.apply(o)
  if pir:
    S = make('linen', sail)
    # the high stern with its cabin, windows and lanterns, and the raised bow
    b, ke, ra = st(0.86)
    z2 = H * 1.18
    parts += [deck(0.70, 0.99, lambda u: z2, name='Upper deck'), box((b * 1.72, 0.012, z2 - dz), at=(0, -0.5 + 0.70, (z2 + dz) / 2), bevel=0.002, mat=wood, name='Cabin wall'), box((0.045, 0.006, 0.062), at=(0, -0.5 + 0.692, dz + 0.031), bevel=0.002, mat=dark, name='Cabin door')]
    yb = 0.5 + 0.002
    bb = st(1.0)
    parts += [box((0.034, 0.008, 0.032), at=((i - 1.5) * 0.042, yb, H * 1.05), bevel=0.002, mat=make('lamp', '#ffcf7a', glow=1.4), name='Stern window') for i in range(4)] + [box((bb[0] * 1.9, 0.014, 0.012), at=(0, yb, z), bevel=0.003, mat='gold', name='Stern trim') for z in (H * 0.88, H * 1.22)]
    for u0, u1, lvl in ((0.70, 0.99, z2),):
      for s in (-1, 1):
        pts = [(s * (st(u)[0] * 0.90 - 0.004), -0.5 + u, lvl + 0.036) for u in (0.71, 0.80, 0.90, 0.985)]
        parts.append(tube(pts, 0.0038, mat=dark, name='Railing'))
        parts += [cylinder(0.0028, 0.038, at=(s * (st(u)[0] * 0.90 - 0.004), -0.5 + u, lvl + 0.018), sides=8, bevel=0, mat=dark, name='Baluster') for u in [0.71 + 0.275 * i / 9 for i in range(10)]]
    parts += [box((0.10, 0.004, 0.038), at=(0, -0.5 + 0.703, z2 + 0.018), bevel=0, mat=dark, name='Railing front'), torus(0.020, 0.003, axis='y', at=(0, -0.5 + 0.77, z2 + 0.030), mat=dark, name='Steering wheel'), box((0.008, 0.012, 0.03), at=(0, -0.5 + 0.778, z2 + 0.014), bevel=0.001, mat=dark, name='Wheel post')]
    parts += [box((0.004, 0.003, 0.050), at=(0, -0.5 + 0.77, z2 + 0.030), rot=(0, a, 0), bevel=0, mat=dark, name='Spoke') for a in (0, 45, 90, 135)]
    # bowsprit, masts, yards and sails
    tip, root = V((0, -0.70, H * 1.72)), V((0, -0.44, H * 1.20))
    parts.append(capsule(root, tip, 0.0075, 0.004, mat=dark, name='Bowsprit'))
    tops = []
    for y, h, f, rows in ((-0.27, 0.62, 0.86, 2), (0.0, 0.78, 1.0, 3), (0.27, 0.56, 0.72, 2)):
      z0 = dz - 0.02 if y < 0.2 else z2 - 0.02
      parts.append(cone(0.0115, h, tip=0.005, at=(0, y, z0 + h / 2), sides=16, bevel=0, mat=dark, name='Mast'))
      tops.append(V((0, y, z0 + h)))
      z = z0 + h * 0.16
      for i in range(rows):
        hh, w0, w1 = h * (0.78 / rows) * (1.12 - 0.12 * i), 0.165 * f * (1 - 0.17 * i), 0.165 * f * (1 - 0.17 * (i + 1))
        o = sheet_(w0, w1, z + 0.006, z + hh - 0.012, y - 0.012, 0.050 * f, S)
        parts += [o, capsule((-w1 * 1.08, y - 0.010, z + hh - 0.008), (w1 * 1.08, y - 0.010, z + hh - 0.008), 0.0048, 0.0048, mat=dark, name='Yard')]
        z += hh
      parts.append(lathe([(0, 0), (0.016, 0), (0.021, 0.022), (0.018, 0.022), (0.014, 0.004), (0, 0.004)], at=(0, y, z0 + h * 0.86), mat=dark, name='Crow’s nest'))
      for s in (-1, 1):
        u = y + 0.5
        parts += [tube([(s * st(min(1, u + d_))[0] * 0.93, y + d_, st(min(1, u + d_))[2]), (0, y, z0 + h * 0.84)], 0.0013, curve=False, sides=6, mat='#2b2119', name='Shroud') for d_ in (0.02, 0.055, 0.09)]
    parts += [tube([a, b_], 0.0012, curve=False, sides=6, mat='#2b2119', name='Stay') for a, b_ in ((tip, tops[0]), (tops[0], tops[1]), (tops[1], tops[2]), (tops[2], V((0, 0.49, H * 1.45))))]
    jib = finish(solid('Jib', [tuple(tip.lerp(root, 0.12) + V((0, 0, 0.012))), tuple(tops[0] * 0.90 + tip * 0.10), (0.018, -0.305, dz + 0.10)], [(0, 1, 2)]), edge=0, mat=S)
    combine.solidify(jib, 0.002)
    parts.append(base.apply(jib))
    if flag:
      t = tops[1]
      vs = [(0.0 + 0.010 * math.sin(i / 14 * 7) * i / 14, t.y + 0.004 + i / 14 * 0.115, t.z - 0.004 - 0.066 * j / 6 + 0.004 * math.sin(i / 14 * 7)) for i in range(15) for j in range(7)]
      o = finish(solid('Flag', vs, [(i * 7 + j, i * 7 + j + 1, (i + 1) * 7 + j + 1, (i + 1) * 7 + j) for i in range(14) for j in range(6)]), edge=0, angle=80, mat=make('cotton', '#141416'))
      combine.solidify(o, 0.002)
      parts.append(base.apply(o))
      for s in (-1, 1):
        c = V((s * 0.0030 + 0.004, t.y + 0.055, t.z - 0.032))
        parts += [sphere((0.0022, 0.0125, 0.0115), at=c, mat='#ffffff', name='Skull'), box((0.0040, 0.012, 0.010), at=c + V((0, 0, -0.011)), bevel=0.001, mat='#ffffff', name='Skull jaw')] + [sphere((0.0022, 0.0034, 0.0036), at=c + V((s * 0.0014, e * 0.0050, 0)), detail=2, mat='#141416', name='Skull eye') for e in (-1, 1)]
    # cannons in their ports
    for i in range(5):
      u = 0.27 + i * 0.105
      b, ke, ra = st(u)
      for s in (-1, 1):
        f = 0.58
        x, z = s * b * f ** 0.46, ke + (ra - ke) * f
        parts += [box((0.008, 0.030, 0.026), at=(x, -0.5 + u, z), bevel=0.001, mat=dark, name='Port'), cylinder(0.0062, 0.050, axis='x', at=(x + s * 0.016, -0.5 + u, z), mat='iron', name='Cannon'), torus(0.0066, 0.0016, axis='x', at=(x + s * 0.040, -0.5 + u, z), mat='iron', name='Muzzle')]
    for s in (-1, 1):
      parts += [box((0.014, 0.014, 0.020), at=(s * bb[0] * 0.80, 0.49, H * 1.50), bevel=0.002, mat=make('lamp', '#ffcf7a', glow=3), name='Lantern'), cone(0.012, 0.010, at=(s * bb[0] * 0.80, 0.49, H * 1.50 + 0.015), mat='gold', name='Lantern top'), cylinder(0.002, H * 0.35, at=(s * bb[0] * 0.80, 0.49, H * 1.34), sides=8, bevel=0, mat='gold', name='Lantern post')]
  else:
    S, mast, h = make('cotton', sail if sail != '#f1e7d0' else '#fbfbf8'), V((0, -0.08, dz)), 1.12
    parts += [cylinder(0.0065, h, at=(0, mast.y, dz + h / 2 - 0.01), mat=METAL, name='Mast'), capsule((0, mast.y, dz + 0.10), (0, 0.36, dz + 0.10), 0.006, mat=METAL, name='Boom')]
    def tri(a, b, c, bulge, name):
      k_ = 14
      vs, idx = [], {}
      for i in range(k_ + 1):
        for j in range(k_ + 1 - i):
          u, v = i / k_, j / k_
          p = V(a) * (1 - u - v) + V(b) * u + V(c) * v
          idx[i, j] = len(vs)
          vs.append((p.x + bulge * 27 * u * v * (1 - u - v) * 0.6 + bulge * 1.2 * (u * (1 - u)) * (1 - v), p.y, p.z))
      f_ = [(idx[i, j], idx[i + 1, j], idx[i, j + 1]) for i in range(k_) for j in range(k_ - i)] + [(idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]) for i in range(k_) for j in range(k_ - i - 1)]
      o = finish(solid(name, vs, f_), edge=0, angle=80, mat=S)
      combine.solidify(o, 0.0025)
      return base.apply(o)
    parts += [tri((0, mast.y + 0.008, dz + 0.112), (0, 0.35, dz + 0.112), (0, mast.y + 0.008, dz + h * 0.95), 0.05, 'Main sail'), tri((0, mast.y - 0.02, dz + 0.07), (0, -0.475, H * 1.42), (0, mast.y - 0.008, dz + h * 0.88), 0.05, 'Jib')]
    parts += [loft([(0, -0.16, dz + 0.012, 0.045, 0.014), (0, -0.05, dz + 0.030, 0.066, 0.036), (0, 0.12, dz + 0.030, 0.066, 0.036), (0, 0.15, dz + 0.018, 0.060, 0.020)], square=0.4, mat=wood, name='Cabin')] + [box((0.004, 0.036, 0.014), at=(s * 0.0665, y, dz + 0.040), bevel=0.001, mat=make('glossy black', '#13202a'), name='Cabin window') for s in (-1, 1) for y in (-0.03, 0.03, 0.09)]
    parts += [tube([a, b_], 0.0012, curve=False, sides=6, mat='steel', name='Stay') for a, b_ in (((0, -0.49, H * 1.42), (0, mast.y, dz + h * 0.97)), ((0, 0.49, H * 1.10), (0, mast.y, dz + h * 0.97)))]
  return _whole('Ship' if pir else 'Boat', parts, at, rot, on, length)


def balloon(height=18, colors=('#e4572e', '#f7c948', '#f5f0e1', '#2f86b7'), at=(0, 0, 0), rot=None, on=None, air=None):
  """A hot air balloon with its basket, burner and ropes. air: how high its basket hangs above the ground."""
  R, parts = 0.36, []
  prof = [(0.075, 0.262), (0.12, 0.31), (0.20, 0.40), (0.29, 0.51), (0.348, 0.62), (0.36, 0.70), (0.340, 0.79), (0.28, 0.88), (0.18, 0.955), (0.08, 0.992), (0.0, 1.0)]
  rows, g, per = base.spline([(z * 10, r) for r, z in prof], 5), 16, 8
  n = g * per
  vs = []
  for z, r in rows:
    for i in range(n):
      a, u = 2 * math.pi * i / n, (i % per) / per
      q = max(0.0004, r) * (1 + 0.040 * math.sin(math.pi * u) ** 0.8)
      vs.append((math.cos(a) * q, math.sin(a) * q, z / 10))
  m = len(rows)
  o = finish(solid('Envelope', vs, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)] + [tuple(range((m - 1) * n, m * n))]), edge=0, angle=60, mat=make('satin', colors[0]))
  mats = [make('satin', c) for c in colors]
  o.data.materials.clear()
  [o.data.materials.append(x) for x in mats]
  for j in range(m - 1):
    for i in range(n):
      o.data.polygons[j * n + i].material_index = (i // per) % len(mats)
  parts.append(o)
  parts += [torus(0.076, 0.004, at=(0, 0, 0.262), mat=make('satin', colors[-1]), name='Mouth ring')]
  b = 0.055
  parts += [plate(rounded(b * 2, b * 2, 0.012), 0.078, holes=[rounded(b * 1.72, b * 1.72, 0.010)], mat=make('knit', '#a9713c', scale=0.5), at=(0, 0, 0), name='Basket'), box((b * 1.9, b * 1.9, 0.008), at=(0, 0, 0.004), bevel=0.002, mat=make('old wood'), name='Basket floor'), tube([(b, b, 0.08), (-b, b, 0.08), (-b, -b, 0.08), (b, -b, 0.08)], 0.0065, closed=True, curve=False, mat=make('leather', '#5b3318'), name='Basket rim')]
  combine.move(parts[-3], by=(0, 0, 0 - base.bounds(parts[-3]).bottom))
  for x in (-1, 1):
    for y in (-1, 1):
      parts += [capsule((x * b * 0.94, y * b * 0.94, 0.07), (x * b * 0.62, y * b * 0.62, 0.150), 0.0022, mat=METAL, name='Frame'), tube([(x * b * 0.62, y * b * 0.62, 0.150), (x * 0.0535, y * 0.0535, 0.262)], 0.0010, curve=False, sides=6, mat='#3a2c20', name='Rope')]
  parts += [tube([(b * 0.62, b * 0.62, 0.15), (-b * 0.62, b * 0.62, 0.15), (-b * 0.62, -b * 0.62, 0.15), (b * 0.62, -b * 0.62, 0.15)], 0.0024, closed=True, curve=False, mat=METAL, name='Frame ring'), capsule((-b * 0.62, 0, 0.15), (b * 0.62, 0, 0.15), 0.0022, mat=METAL, name='Frame bar'), cylinder(0.010, 0.020, at=(0, 0, 0.158), mat=METAL, name='Burner'), cone(0.009, 0.060, tip=0.001, at=(0, 0, 0.198), mat=make('glow', '#ffb14a', glow=6), name='Flame')]
  g = _whole('Balloon', parts, at, rot, on, height)
  base.tag([c for c in g.children_recursive if c.type == 'MESH'], 'bob_flies')
  if on is None:
    g.location.z += height * 0.5 if air is None else air
  return g


def snowman(height=1.6, scarf='#c8323a', hat='#1f2024', melt=0.0, at=(0, 0, 0), rot=None, on=0.0):
  """A snowman with carrot, coal, scarf, hat and twigs for arms. melt: 0 to 1, how far it has melted into its puddle."""
  from .organic import rough
  scarf, hat = _colour(scarf, '#c8323a'), _colour(hat, '#1f2024')
  S, C, parts = make('snow'), make('matte plastic', '#17171a'), []
  for i, (r, z) in enumerate(((0.255, 0.225), (0.190, 0.555), (0.140, 0.805))):
    o = sphere((r, r, r * 0.95), at=(0, 0, z), detail=6, mat=S, name='Snow')
    parts.append(rough(o, r * 0.025, r * 0.6, i + 1) or o)
  parts.append(torus(0.118, 0.035, at=(0, 0, 0.698), mat=make('knit', scarf), name='Scarf'))
  t = box((0.066, 0.022, 0.22), at=(0.062, -0.150, 0.600), rot=(-14, 0, -6), bevel=0.009, mat=make('knit', scarf), name='Scarf end')
  parts.append(t)
  parts += [cone(0.021, 0.15, tip=0.003, at=(0, -0.200, 0.800), rot=(94, 0, 0), mat=make('matte plastic', '#ef7d23'), name='Carrot')]
  for s in (-1, 1):
    parts.append(sphere(0.0165, at=(s * 0.050, -0.126, 0.845), detail=3, mat=C, name='Eye'))
    a, b = V((s * 0.17, -0.01, 0.60)), V((s * 0.37, -0.04, 0.70 if s > 0 else 0.76))
    parts.append(tube([a, a.lerp(b, 0.5) + V((0, 0, -0.012)), b], [0.0115, 0.0095, 0.006], mat='bark', name='Arm'))
    parts += [tube([a.lerp(b, 0.80), a.lerp(b, 0.80) + V((s * w, 0, h))], [0.006, 0.0032], mat='bark', name='Twig') for w, h in ((0.030, 0.070), (0.080, -0.012))]
  parts += [sphere(0.0105, at=(0.066 * math.sin(a), -0.128 - 0.004 * math.cos(a), 0.782 - 0.030 * math.cos(a)), detail=3, mat=C, name='Mouth') for a in [math.radians(-62 + 31 * i) for i in range(5)]]
  parts += [sphere(0.018, at=(0, y, z), detail=3, mat=C, name='Button') for y, z in ((-0.184, 0.625), (-0.194, 0.555), (-0.184, 0.485))]
  H = make('wool', hat)
  parts += [cylinder(0.158, 0.013, at=(0, 0, 0.912), mat=H, name='Hat brim'), cone(0.098, 0.145, tip=0.106, at=(0, 0, 0.985), mat=H, name='Hat'), cylinder(0.1015, 0.030, at=(0, 0, 0.936), mat=make('satin', scarf), name='Hat band')]
  f = base.clamp(float(melt), 0, 1)
  if f:
    low, rest_ = parts[0], parts[1:]
    combine.resize(low, (1 + 0.55 * f, 1 + 0.55 * f, 1 - 0.50 * f), about=(0, 0, 0))
    combine.move(rest_, by=(0, 0, -0.455 * 0.50 * f))
    top = [o for o in rest_ if base.bounds(o).bottom > 0.62 - 0.23 * f]
    combine.turn(top, (3 * f, 9 * f, 0), about=(0, 0, 0.60 - 0.23 * f))
    edge = [(0.42 + 0.30 * f) * (1 + 0.10 * math.sin(3 * a + 1) + 0.07 * math.sin(5 * a)) for a in [2 * math.pi * i / 40 for i in range(40)]]
    pool = plate([(q * math.cos(2 * math.pi * i / 40), q * math.sin(2 * math.pi * i / 40)) for i, q in enumerate(edge)], 0.012, curve=True, bevel=0.005, mat=make('glossy plastic', '#a9cfe0', rough=0.05), name='Puddle')
    combine.move(pool, by=(0, 0, -base.bounds(pool).bottom))
    parts += [pool] + [sphere((0.012, 0.012, 0.020), at=(x, y, 0.30 - 0.12 * f + z), detail=3, mat=make('water', '#cfe6ee'), name='Drop') for x, y, z in ((0.10, -0.22, 0.0), (-0.12, -0.20, 0.05), (0.02, -0.25, -0.05))]
  return _whole('Snowman', parts, at, rot, on, height / 1.06)


def desk(width=1.6, kind='gaming', wood='#2a2c31', glow='#8a4dff', screens=1, chair=True, at=(0, 0, 0), rot=None, on=0.0):
  """A desk that is set up, to be sat at from -y: screen, keyboard, mouse, lamp or lights. kind: gaming (tower, headset, coloured light, racing chair), office (light wood, plant, mug)."""
  game = str(kind).lower() not in ('office', 'work', 'home office', 'study', 'simple', 'minimal')
  w, d, h, t = width, 0.72, 0.74, 0.032
  T = make('oak' if not game else 'matte plastic', None if not game else wood) if game or wood == '#2a2c31' else make(wood)
  D, L, G2 = make('matte plastic', '#17191d'), make('brushed steel') if not game else make('matte plastic', '#1b1d22'), make('glow', '#25d6ff', glow=3)
  G, parts, z = make('glow', glow, glow=3.5), [], h
  parts.append(box((w, d, t), at=(0, 0, h - t / 2), bevel=0.006, mat=T, name='Desk top'))
  for s in (-1, 1):
    x = s * (w / 2 - 0.10)
    parts += [box((0.06, 0.05, h - t), at=(x, 0.10, (h - t) / 2), bevel=0.006, mat=L, name='Desk leg'), box((0.06, d * 0.86, 0.035), at=(x, 0, 0.018), bevel=0.008, mat=L, name='Desk foot'), box((0.055, d * 0.80, 0.03), at=(x, 0, h - t - 0.014), bevel=0.005, mat=L, name='Desk arm')]
  parts.append(box((w - 0.24, 0.03, 0.10), at=(0, 0.12, h - 0.12), bevel=0.004, mat=L, name='Desk beam'))
  if game:
    parts.append(box((w * 0.98, 0.010, 0.010), at=(0, d / 2 + 0.004, h - t / 2), bevel=0.003, mat=G, name='Light strip'))
  n = max(1, min(3, int(screens)))
  sw, sh = (0.80 if n == 1 and game else 0.60), 0.34
  for i in range(n):
    a = (i - (n - 1) / 2)
    m = [box((sw, 0.022, sh), at=(0, 0, 0), bevel=0.006, mat=D, name='Screen'), box((sw - 0.018, 0.004, sh - 0.022), at=(0, -0.0125, 0.002), bevel=0, mat=make('screen', glow if game else '#8fc1e8', glow=1.1), name='Picture')]
    if game:
      m += [plate(circle(0.085, (0.12, 0.02)), 0.002, stand=True, bevel=0, at=(0, 0, 0), mat=make('screen', '#ffb35c', glow=1.6), name='Picture sun')]
      m[-1].location.y = -0.0155
      hills = [(-sw / 2 + 0.012, -sh / 2 + 0.014)] + [(-sw / 2 + 0.012 + (sw - 0.024) * k / 24, -sh / 2 + 0.085 + 0.030 * math.sin(k * 0.9) + 0.020 * math.sin(k * 2.1)) for k in range(25)] + [(sw / 2 - 0.012, -sh / 2 + 0.014)]
      m += [plate(hills, 0.002, stand=True, bevel=0, mat=make('screen', '#1c1440', glow=0.7), name='Picture hills')]
      m[-1].location.y = -0.0170
    else:
      m += [box((sw * f, 0.002, 0.016), at=(-sw / 2 + 0.05 + sw * f / 2, -0.0155, sh / 2 - 0.05 - k * 0.034), bevel=0, mat=make('screen', c, glow=1.0), name='Picture line') for k, (f, c) in enumerate(((0.34, '#ffffff'), (0.62, '#dbe9f5'), (0.55, '#dbe9f5'), (0.66, '#dbe9f5'), (0.40, '#ffd9a0')))]
    g = combine.group('Monitor', m)
    g.location = (a * (sw + 0.015), 0.20 - 0.10 * abs(a), h + 0.14 + sh / 2)
    g.rotation_euler.z = math.radians(-a * 22)
    parts.append(g)
    parts += [capsule((a * (sw + 0.015), 0.245 - 0.10 * abs(a), h + 0.01), (a * (sw + 0.015), 0.225 - 0.10 * abs(a), h + 0.28), 0.016, mat=L, name='Stand'), box((0.24, 0.17, 0.012), at=(a * (sw + 0.015), 0.23 - 0.10 * abs(a), h + 0.006), bevel=0.004, mat=L, name='Stand foot')]
  parts += [box((min(0.92, w * 0.62), 0.34, 0.004), at=(0.06, -0.14, h + 0.002), bevel=0.0015, mat=make('rubber', '#22242a' if game else '#9aa3ab'), name='Mat')]
  ky, kz = -0.14, h + 0.004
  parts.append(box((0.38, 0.135, 0.016), at=(-0.06, ky, kz + 0.008), bevel=0.004, mat=D if game else make('aluminium'), name='Keyboard'))
  keys = []
  cols = ['#ff4d8d', '#b45cff', '#5c7cff', '#2fd1ff'] if game else ['#f4f4f2']
  for r in range(5):
    x, unit = -0.06 - 0.178, 0.356 / 15
    for c in range(15):
      if r == 4 and 4 <= c <= 8:
        if c == 4:
          keys.append(box((unit * 5 - 0.003, unit - 0.003, 0.010), at=(x + unit * 6.5, ky + 0.048 - r * unit, kz + 0.019), bevel=0.002, mat=make('glow', cols[1], glow=0.8) if game else make('matte plastic', cols[0]), name='Key'))
        continue
      keys.append(box((unit - 0.003, unit - 0.003, 0.010), at=(x + unit * (c + 0.5), ky + 0.048 - r * unit, kz + 0.019), bevel=0.002, mat=make('glow', cols[min(len(cols) - 1, c * len(cols) // 15)], glow=0.8) if game else make('matte plastic', cols[0]), name='Key'))
  parts.append(combine.join(keys, name='Keys'))
  parts += [loft([(0.27, ky - 0.055, kz + 0.012, 0.020, 0.010), (0.27, ky - 0.02, kz + 0.017, 0.029, 0.018), (0.27, ky + 0.03, kz + 0.014, 0.027, 0.014), (0.27, ky + 0.055, kz + 0.008, 0.018, 0.007)], mat=D if game else make('glossy plastic', '#f6f6f4'), name='Mouse'), cylinder(0.006, 0.006, axis='x', at=(0.27, ky + 0.032, kz + 0.027), mat=G if game else METAL, name='Mouse wheel')]
  if game:
    x = -w / 2 + 0.16
    parts += [box((0.22, 0.46, 0.45), at=(x, 0.06, h + 0.235), bevel=0.008, mat=D, name='Tower'), box((0.004, 0.40, 0.39), at=(x + 0.112, 0.06, h + 0.24), bevel=0, mat=make('glossy black', '#160f28', rough=0.05), name='Tower glass')]
    parts += [torus(0.058, 0.007, axis='x', at=(x + 0.116, yy, h + zz), mat=G if (k % 2) else G2, name='Fan') for k, (yy, zz) in enumerate(((-0.05, 0.36), (-0.05, 0.22), (0.17, 0.30)))]
    parts += [torus(0.050, 0.006, axis='y', at=(x, -0.173, h + zz), mat=G2 if k % 2 else G, name='Front fan') for k, zz in enumerate((0.11, 0.24, 0.37))] + [cylinder(0.043, 0.004, axis='y', at=(x, -0.171, h + zz), mat=make('gunmetal'), name='Front blades') for zz in (0.11, 0.24, 0.37)]
    for s in (-1, 1):
      sx = w / 2 - 0.13 if s > 0 else -w / 2 + 0.36
      parts += [box((0.11, 0.13, 0.20), at=(sx, 0.20, h + 0.10), bevel=0.012, mat=D, name='Speaker'), cylinder(0.038, 0.010, axis='y', at=(sx, 0.134, h + 0.070), mat=make('rubber', '#33363d'), name='Cone'), torus(0.040, 0.0035, axis='y', at=(sx, 0.131, h + 0.070), mat=G, name='Cone ring'), cylinder(0.018, 0.010, axis='y', at=(sx, 0.134, h + 0.150), mat=make('rubber', '#33363d'), name='Tweeter')]
    hx = w / 2 - 0.17
    parts += [cylinder(0.05, 0.012, at=(hx, -0.05, h + 0.006), mat=D, name='Headset foot'), capsule((hx, -0.05, h), (hx, -0.05, h + 0.235), 0.007, mat=METAL, name='Headset post'), tube([(hx + 0.085 * math.cos(a), -0.05, h + 0.155 + 0.095 * math.sin(a)) for a in [math.pi * i / 12 for i in range(13)]], 0.010, mat=D, name='Headset band')] + [cylinder(0.038, 0.032, axis='x', at=(hx + s * 0.082, -0.05, h + 0.135), bevel=0.010, mat=D, name='Headset cup') for s in (-1, 1)] + [torus(0.026, 0.0035, axis='x', at=(hx + s * 0.1, -0.05, h + 0.135), mat=G, name='Headset light') for s in (-1, 1)]
  else:
    from .things import lamp, plant
    parts += [plant(0.32, at=(-w / 2 + 0.18, 0.16, h), kind='succulent'), lathe([(0, 0), (0.036, 0), (0.040, 0.008), (0.040, 0.092), (0.036, 0.092), (0.036, 0.012), (0, 0.010)], at=(w / 2 - 0.30, -0.10, h), mat=make('ceramic', '#e07a4f'), name='Mug'), torus(0.024, 0.005, axis='y', at=(w / 2 - 0.258, -0.10, h + 0.050), mat=make('ceramic', '#e07a4f'), name='Mug handle')]
    parts += [box((0.20, 0.27, 0.018), at=(w / 2 - 0.26, 0.16, h + 0.009 + i * 0.019), rot=(0, 0, (i - 1) * 7), bevel=0.003, mat=make('matte plastic', c), name='Notebook') for i, c in enumerate(('#38536b', '#d9b45b', '#b9503d'))]
  if chair:
    parts.append(_chair(game, glow, (0, -0.72, 0), (0, 0, 157)))
  return _whole('Desk', parts, at, rot, on)


def _chair(game, glow, at, rot):
  """An office chair, its seat looking towards -y."""
  D, A, M = make('leather' if game else 'cotton', '#1d1e23' if game else '#53626e'), make('leather', glow) if game else make('cotton', '#53626e'), make('matte plastic', '#17181b')
  p = [cushion((0.50, 0.50, 0.11), at=(0, 0, 0.47), puff=0.25, mat=D, name='Seat'), cylinder(0.028, 0.28, at=(0, 0, 0.27), mat=METAL, name='Gas spring'), cylinder(0.045, 0.06, at=(0, 0, 0.115), mat=M, name='Hub'), box((0.24, 0.24, 0.03), at=(0, 0, 0.405), bevel=0.008, mat=M, name='Seat plate')]
  for i in range(5):
    a = 2 * math.pi * i / 5 + 0.3
    e = V((math.cos(a) * 0.29, math.sin(a) * 0.29, 0.075))
    p += [capsule((0, 0, 0.115), e, 0.022, 0.016, mat=M, name='Star'), cylinder(0.030, 0.034, axis='x', at=(e.x, e.y, 0.030), rot=(0, 0, math.degrees(a) + 40), mat=M, name='Castor'), capsule(e, (e.x, e.y, 0.035), 0.009, mat=METAL, name='Castor pin')]
  back = [(0.17, 0.50), (0.215, 0.60), (0.235, 0.82), (0.250, 1.00), (0.205, 1.09), (0.150, 1.22), (0.085, 1.275)] if game else [(0.19, 0.62), (0.225, 0.75), (0.225, 0.95), (0.17, 1.06)]
  o = plate([(x, z) for x, z in back] + [(-x, z) for x, z in reversed(back)], 0.075, stand=True, curve=True, mat=D, bevel=0.03, soft=1, name='Back')
  o.rotation_euler.x = math.radians(-9)
  o.location = (0, 0.150, 0.06)
  p.append(o)
  if game:
    for s in (-1, 1):
      w = loft([(s * 0.195, 0.222, 0.62, 0.038, 0.040), (s * 0.215, 0.235, 0.84, 0.045, 0.050), (s * 0.225, 0.262, 1.02, 0.042, 0.045), (s * 0.19, 0.285, 1.12, 0.026, 0.028)], mat=A, name='Bolster')
      p += [w, cushion((0.10, 0.44, 0.085), at=(s * 0.225, 0.0, 0.512), puff=0.3, mat=A, name='Seat bolster')]
    p += [cushion((0.25, 0.075, 0.12), at=(0, 0.285, 1.14), puff=0.4, mat=A, name='Head cushion'), cushion((0.29, 0.085, 0.17), at=(0, 0.150, 0.68), puff=0.4, mat=A, name='Back cushion')]
  p.append(box((0.10, 0.09, 0.40), at=(0, 0.232, 0.56), rot=(-9, 0, 0), bevel=0.012, mat=M, name='Back bar'))
  for s in (-1, 1):
    p += [box((0.035, 0.05, 0.24), at=(s * 0.285, 0.03, 0.55), bevel=0.008, mat=M, name='Arm post'), box((0.07, 0.27, 0.032), at=(s * 0.285, 0.0, 0.675), bevel=0.012, mat=M, name='Arm rest'), box((0.10, 0.05, 0.025), at=(s * 0.245, 0.03, 0.435), bevel=0.006, mat=M, name='Arm bar')]
  g = combine.group('Chair', p)
  g.location, g.rotation_euler = at, base.euler(rot)
  return g


def treehouse(height=6, seed=2, leaves='#5d9c3f', lit=True, at=(0, 0, 0), rot=None, on=0.0):
  """A hut in a big old tree: platform with railing, ladder, windows, a rope swing. Its door looks towards -y."""
  rnd = random.Random(seed)
  bark, W, dark = make('bark', '#6b4a30'), make('planks', '#a8733f'), make('old wood', '#5a3a22')
  Rf = make('planks', '#7e3f2c')
  L = [make('leaf', shade(leaves, f)) for f in (0.86, 1.0, 1.14)]
  z = 0.42  # where the platform is; all in shares of the height
  parts = [loft([(0, 0.05, 0, 0.110, 0.105), (0.006, 0.048, 0.05, 0.086, 0.082), (0.012, 0.045, 0.14, 0.072, 0.070), (-0.010, 0.05, 0.30, 0.064, 0.062), (0.0, 0.06, 0.48, 0.058, 0.056), (0.03, 0.09, 0.66, 0.042, 0.042), (0.01, 0.10, 0.82, 0.022, 0.022)], caps='flat', mat=bark, name='Trunk')]
  parts += [tube([(0, 0.05, 0.075), (math.cos(a) * 0.09, 0.05 + math.sin(a) * 0.09, 0.028), (math.cos(a) * 0.165, 0.05 + math.sin(a) * 0.165, 0.008)], [0.044, 0.026, 0.008], mat=bark, name='Root') for a in [i * 2 * math.pi / 7 + 0.3 for i in range(7)]]
  tips = [((-0.26, 0.10, 0.70), 0.150), ((0.27, 0.12, 0.72), 0.150), ((-0.10, 0.30, 0.74), 0.150), ((0.14, 0.30, 0.76), 0.140), ((0.01, 0.10, 0.90), 0.165), ((-0.17, 0.0, 0.84), 0.115), ((0.19, 0.0, 0.86), 0.115), ((-0.33, 0.20, 0.60), 0.105), ((0.35, 0.22, 0.62), 0.105)]
  for (x, y, zz), r in tips:
    a = V((0.0, 0.06, min(0.70, zz - 0.18)))
    parts.append(tube([a, a.lerp(V((x, y, zz)), 0.5) + V((0, 0.02, -0.012)), (x, y, zz)], [0.030, 0.021, 0.009], mat=bark, name='Branch'))
    for i in range(6):
      from .solids import sphere as ball
      from .organic import rough
      p = V((x, y, zz)) + V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.5, 0.7))) * r * 0.55 * (i > 0)
      o = ball((r * rnd.uniform(0.62, 0.80),) * 2 + (r * rnd.uniform(0.50, 0.64),), at=p, detail=4, mat=L[i % 3], name='Leaves')
      parts.append(rough(o, r * 0.10, r * 0.24, rnd.randint(1, 99)) or o)
  pw, pd = 0.46, 0.36
  py = -0.055
  parts += [box((pw / 11 - 0.003, pd, 0.013), at=(-pw / 2 + (i + 0.5) * pw / 11, py, z), bevel=0.002, mat=W, name='Board') for i in range(11)] + [box((pw, 0.018, 0.022), at=(0, py + y, z - 0.017), bevel=0.003, mat=dark, name='Beam') for y in (-pd * 0.40, 0, pd * 0.40)]
  parts += [capsule((s * pw * 0.40, py - pd * 0.36, z - 0.02), (s * 0.045, 0.02, z - 0.20), 0.0105, mat=dark, name='Brace') for s in (-1, 1)] + [capsule((s * pw * 0.40, py + pd * 0.36, z - 0.02), (s * 0.045, 0.07, z - 0.18), 0.0105, mat=dark, name='Brace') for s in (-1, 1)]
  # the hut
  hw, hd, hh, hy = 0.29, 0.21, 0.165, py + 0.050
  z0 = z + 0.0065
  parts.append(box((hw, hd, hh), at=(0, hy, z0 + hh / 2), bevel=0.003, mat=W, name='Hut'))
  sl, rh = _gable(hw, hd, 0, 38, 0.030, 0.011, Rf)
  for o in sl:
    o.location.z += z0 + hh
  parts += sl
  for s in (-1, 1):
    g = plate([(-hd / 2, 0), (hd / 2, 0), (0, rh)], 0.010, bevel=0, mat=W, name='Gable')
    g.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    g.location = (s * (hw / 2 - 0.005), hy, z0 + hh - 0.001)
    parts.append(g)
    parts += [box((0.004, 0.070, 0.070), at=(s * (hw / 2 + 0.001), hy, z0 + 0.090), bevel=0, mat=make('lamp', '#ffca78', glow=2.2) if lit else make('glossy black', '#22333c'), name='Window')] + [box((0.010, a, b), at=(s * (hw / 2 + 0.004), hy + y, z0 + 0.090 + zz), bevel=0.001, mat=dark, name='Window frame') for a, b, y, zz in ((0.084, 0.008, 0, 0.036), (0.084, 0.008, 0, -0.036), (0.008, 0.080, 0.036, 0), (0.008, 0.080, -0.036, 0), (0.005, 0.072, 0, 0), (0.072, 0.005, 0, 0))]
  f = hy - hd / 2
  parts += [box((0.066, 0.006, 0.118), at=(-0.055, f - 0.002, z0 + 0.059), bevel=0.001, mat=dark, name='Door'), sphere(0.0045, at=(-0.032, f - 0.008, z0 + 0.058), detail=3, mat='brass', name='Knob'), box((0.066, 0.004, 0.066), at=(0.070, f - 0.001, z0 + 0.092), bevel=0, mat=make('lamp', '#ffca78', glow=2.2) if lit else make('glossy black', '#22333c'), name='Window')]
  parts += [box((a, 0.010, b), at=(0.070 + x, f - 0.004, z0 + 0.092 + zz), bevel=0.001, mat=dark, name='Window frame') for a, b, x, zz in ((0.080, 0.008, 0, 0.034), (0.080, 0.008, 0, -0.034), (0.008, 0.076, 0.034, 0), (0.008, 0.076, -0.034, 0), (0.005, 0.068, 0, 0), (0.068, 0.005, 0, 0))]
  # the railing, open where the ladder comes up
  lx = -pw * 0.33
  e0, e1, fr = -pw / 2 + 0.008, pw / 2 - 0.008, py - pd / 2 + 0.008
  posts = [(e0, fr), (lx + 0.045, fr), (0.05, fr), (e1, fr), (e0, py + pd * 0.10), (e1, py + pd * 0.10)]
  parts += [cylinder(0.0052, 0.078, at=(x, y, z0 + 0.038), sides=12, bevel=0.001, mat=dark, name='Post') for x, y in posts]
  for zz in (0.040, 0.072):
    parts += [capsule((lx + 0.045, fr, z0 + zz), (e1, fr, z0 + zz), 0.0036, mat=W, name='Handrail')] + [capsule((x, fr, z0 + zz), (x, py + pd * 0.10, z0 + zz), 0.0036, mat=W, name='Handrail') for x in (e0, e1)]
  # ladder and swing
  a, b = V((lx, fr - 0.085, 0.0)), V((lx, fr - 0.004, z + 0.060))
  parts += [capsule(a + V((s * 0.028, 0, 0)), b + V((s * 0.028, 0, 0)), 0.0055, mat=dark, name='Ladder') for s in (-1, 1)] + [capsule(a.lerp(b, (i + 0.8) / 11) + V((-0.028, 0, 0)), a.lerp(b, (i + 0.8) / 11) + V((0.028, 0, 0)), 0.0038, mat=W, name='Rung') for i in range(10)]
  sx, sy = 0.29, 0.03
  parts += [tube([(0.02, 0.06, 0.50), (0.18, 0.045, 0.565), (0.36, sy, 0.56)], [0.028, 0.019, 0.010], mat=bark, name='Swing branch')] + [tube([(sx + s * 0.030, sy, 0.565), (sx + s * 0.030, sy - 0.004, 0.110)], 0.0020, curve=False, sides=8, mat='#c9ab7a', name='Rope') for s in (-1, 1)] + [box((0.078, 0.030, 0.007), at=(sx, sy - 0.004, 0.108), bevel=0.002, mat=W, name='Swing')]
  g = _whole('Treehouse', parts, at, rot, on, height)
  return g


def building(width=10, depth=8, floors=4, color='#b5674a', shop='', lit=0.5, seed=1, at=(0, 0, 0), rot=None, on=0.0):
  """A town house for a street, its front towards -y, with a flat roof and a cornice. shop: a name over a shop window; lit: how many windows are lit."""
  rnd, fh, parts = random.Random(seed), 3.1, []
  gf = 3.6
  h = gf + fh * (floors - 1)
  W = make('brick', color, scale=0.45) if rnd.random() < 0.6 else make('plaster', color)
  F, T = make('painted wood', '#f1ede2'), make('stone')
  parts += [box((width, depth, h), at=(0, 0, h / 2), bevel=0.02, mat=W, name='Walls'), box((width + 0.5, depth + 0.4, 0.30), at=(0, 0, h + 0.10), bevel=0.05, mat=T, name='Cornice'), box((width + 0.2, depth + 0.2, 0.45), at=(0, 0, h + 0.40), bevel=0.03, mat=W, name='Parapet'), box((width + 0.10, depth + 0.10, 0.18), at=(0, 0, gf), bevel=0.03, mat=T, name='Band')]
  n, y = max(2, round(width / 2.4)), -depth / 2 - 0.01
  on_ = lambda: make('lamp', rnd.choice(['#ffd08a', '#ffc470', '#ffe0b0']), glow=rnd.uniform(1.0, 2.0)) if rnd.random() < lit else make('glossy black', '#141d26', rough=0.04)
  for f in range(1, floors):
    for i in range(n):
      x, b = (i + 0.5 - n / 2) * width / n, gf + fh * (f - 1) + 0.85
      parts += [box((1.15, 0.04, 1.65), at=(x, y, b + 0.82), bevel=0, mat=on_(), name='Window')] + [box((a, 0.11, c), at=(x + dx, y - 0.03, b + 0.82 + dz), bevel=0.006, mat=F, name='Window frame') for a, c, dx, dz in ((1.27, 0.08, 0, 0.82), (1.27, 0.08, 0, -0.82), (0.08, 1.7, 0.58, 0), (0.08, 1.7, -0.58, 0), (0.05, 1.6, 0, 0), (1.1, 0.05, 0, 0.25))] + [box((1.45, 0.26, 0.09), at=(x, y - 0.08, b - 0.05), bevel=0.01, mat=T, name='Sill')]
  dx = width * 0.36
  if shop:
    sw = width * 0.62
    sx = -width * 0.13
    parts += [box((sw, 0.06, 2.3), at=(sx, y, 1.55), bevel=0, mat=make('lamp', '#ffdca0', glow=2.2), name='Shop window'), box((sw + 0.3, 0.16, 0.62), at=(sx, y - 0.05, 3.10), bevel=0.02, mat=make('painted wood', '#1f3b3a'), name='Shop sign')] + [box((0.09, 0.14, 2.35), at=(sx - sw / 2 + sw * i / 3, y - 0.05, 1.55), bevel=0.01, mat=make('painted wood', '#1f3b3a'), name='Shop frame') for i in range(4)] + [box((sw + 0.2, 0.16, 0.42), at=(sx, y - 0.05, 0.21), bevel=0.01, mat=make('painted wood', '#1f3b3a'), name='Shop base')]
    t = text(shop, size=0.36, thick=0.05, font='bold', at=(0, 0, 0), mat=make('lamp', '#ffe7b8', glow=2.5), name='Shop name')
    b = base.bounds(t)
    combine.move(t, by=(sx - b.centre.x, y - 0.14 - b.back + 0.02, 3.10 - b.centre.z))
    parts.append(t)
    for i in range(12):  # a striped awning
      s = box((sw / 12 + 0.002, 1.05, 0.04), at=(sx - sw / 2 + (i + 0.5) * sw / 12, y - 0.52, 2.62), rot=(20, 0, 0), bevel=0, mat=make('cotton', '#c9423a' if i % 2 else '#f6f1e6'), name='Awning')
      parts.append(s)
  else:
    for i in range(max(1, n - 1)):
      x = (i + 0.5 - n / 2) * width / n
      parts += [box((1.25, 0.04, 1.7), at=(x, y, 1.75), bevel=0, mat=on_(), name='Window')] + [box((a, 0.11, c), at=(x + ddx, y - 0.03, 1.75 + dz), bevel=0.006, mat=F, name='Window frame') for a, c, ddx, dz in ((1.37, 0.08, 0, 0.85), (1.37, 0.08, 0, -0.85), (0.08, 1.75, 0.63, 0), (0.08, 1.75, -0.63, 0), (0.05, 1.65, 0, 0))]
  parts += [box((1.15, 0.08, 2.35), at=(dx, y - 0.01, 1.30), bevel=0.01, mat=make('painted wood', rnd.choice(['#23483f', '#7c2f2a', '#27405e'])), name='Door'), box((1.45, 0.14, 0.14), at=(dx, y - 0.05, 2.55), bevel=0.02, mat=T, name='Lintel'), box((1.6, 0.7, 0.13), at=(dx, y - 0.32, 0.065), bevel=0.02, mat=T, name='Step'), sphere(0.05, at=(dx + 0.42, y - 0.09, 1.25), mat='brass', name='Knob')]
  return _whole('Building', parts, at, rot, on)


def street_lamp(height=4.5, color='#ffd39a', at=(0, 0, 0), rot=None, on=0.0):
  """An old street lamp that really lights what is below it."""
  from .stage import carry, light
  I, H = make('matte plastic', '#1a2422'), 1.0
  parts = [lathe([(0, 0), (0.050, 0), (0.050, 0.015), (0.034, 0.030), (0.026, 0.10), (0.016, 0.13), (0.012, 0.20), (0.010, 0.76), (0.018, 0.775), (0.012, 0.79), (0, 0.79)], curve=False, mat=I, name='Post'), torus(0.017, 0.005, at=(0, 0, 0.20), mat=I, name='Post ring'), lathe([(0, 0.79), (0.024, 0.79), (0.040, 0.90), (0, 0.90)], curve=False, sides=6, mat=make('lamp', color, glow=6), name='Lamp glass'), lathe([(0, 0.90), (0.050, 0.90), (0.046, 0.912), (0.020, 0.945), (0.008, 0.955), (0.006, 0.985), (0, 0.99)], curve=False, sides=24, mat=I, name='Lamp roof')]
  parts += [tube([(0.0245 * math.cos(a), 0.0245 * math.sin(a), 0.79), (0.041 * math.cos(a), 0.041 * math.sin(a), 0.902)], 0.0022, curve=False, sides=6, mat=I, name='Lamp bar') for a in [math.pi / 3 * i for i in range(6)]]
  g = _whole('Street lamp', parts, at, rot, on, height)
  p = V(base.vec(at)) + V((0, 0, height * 0.84))
  try:
    light('point', at=tuple(p + V((0, -height * 0.05, -height * 0.02))), power=0.22, size=height * 0.03, color=color)
    carry(g)
  except Exception:
    pass
  return g


def rain(size=30, height=12, n=1400, at=(0, 0, 0), seed=1):
  """Falling rain over a square, as fine streaks; with ground='wet asphalt' the lights are mirrored below."""
  rnd, vs, fs = random.Random(seed), [], []
  for i in range(int(n)):
    x, y, z, l, w = rnd.uniform(-size / 2, size / 2), rnd.uniform(-size / 2, size / 2), rnd.uniform(0.3, height), rnd.uniform(0.25, 0.55), 0.005
    vs += [(x - w, y, z), (x + w, y, z), (x + w + l * 0.10, y, z + l), (x - w + l * 0.10, y, z + l)]
    fs.append((i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3))
  o = finish(solid('Rain', vs, fs), edge=0, mat=make('glow', '#b9cbe2', glow=0.35))
  o.location = base.vec(at)
  base.tag(o, 'bob_set')
  base.tag(o, 'bob_scatter')
  return base.tag(o, 'bob_air')


def shoe(length=0.29, color='#f4f4f2', color2='#2f6fd0', sole='#ffffff', side=1, at=(0, 0, 0), rot=None, on=0.0):
  """One sneaker, its toe towards -y. side: 1 left, -1 right. pair() puts two together."""
  C, A, S = make('leather', color, bump=0.35), make('leather', color2, bump=0.35), make('rubber', sole)
  lace, parts = make('cotton', '#ffffff' if color2 != '#ffffff' else '#22242a'), []
  # all in shares of the length; the inner side is less curved
  wid = [(-0.500, 0.060, 0.0), (-0.47, 0.115, 0.004), (-0.38, 0.165, 0.010), (-0.22, 0.186, 0.010), (-0.02, 0.158, -0.006), (0.18, 0.138, -0.006), (0.34, 0.140, 0), (0.45, 0.118, 0), (0.50, 0.062, 0)]
  hts = [(-0.500, 0.060), (-0.47, 0.105), (-0.38, 0.148), (-0.26, 0.170), (-0.12, 0.235), (0.04, 0.330), (0.14, 0.385), (0.22, 0.365), (0.34, 0.345), (0.44, 0.390), (0.50, 0.360)]
  rows_w, rows_h = base.spline([(y * 10, w, x) for y, w, x in wid], 10), base.spline([(y * 10, h) for y, h in hts], 10)
  def at_(rows, y, c):
    for p, q in zip(rows, rows[1:]):
      if p[0] <= y * 10 <= q[0]:
        u = (y * 10 - p[0]) / max(1e-9, q[0] - p[0])
        return p[c] + (q[c] - p[c]) * u
    return rows[0][c] if y * 10 < rows[0][0] else rows[-1][c]
  low, n, m = 0.085, 64, 36
  def tread(z0, z1, grow, mat, name):
    ring_ = []
    for i in range(96):
      a = 2 * math.pi * i / 96
      y = -math.cos(a) * (0.5 + grow)
      w = at_(rows_w, base.clamp(y, -0.499, 0.499), 1) + grow
      e = math.sqrt(max(0, 1 - min(1, abs(y) / (0.5 + grow)) ** 14))
      ring_.append(((math.sin(a) >= 0 and 1 or -1) * w * e * (1 if abs(math.sin(a)) > 0.15 else abs(math.sin(a)) / 0.15) + side * at_(rows_w, base.clamp(y, -0.499, 0.499), 2), y))
    o = plate(ring_, z1 - z0, mat=mat, bevel=0.010, name=name)
    combine.move(o, by=(0, 0, z0 - base.bounds(o).bottom))
    for v in o.data.vertices:  # the toe rises a little
      v.co.z += 0.045 * max(0, (-v.co.y - 0.26) / 0.24) ** 2
    return o
  parts += [tread(0.0, 0.022, 0.012, make('rubber', shade(color2, 0.9)), 'Tread'), tread(0.020, low + 0.012, 0.016, S, 'Sole'), tread(0.050, 0.060, 0.0195, A, 'Sole line')]
  vs, fs = [], []
  for i in range(n + 1):
    y = -0.496 + 0.992 * i / n
    w, x0, h = at_(rows_w, y, 1), side * at_(rows_w, y, 2), at_(rows_h, y, 1)
    up = 0.045 * max(0, (-y - 0.26) / 0.24) ** 2
    e = math.sqrt(max(0.0, 1 - min(1, abs(y) / 0.5) ** 9))
    for j in range(m + 1):
      a = math.pi * j / m
      c, s_ = math.cos(a), math.sin(a)
      narrow = 1 - (0.42 if y > -0.05 else 0.25) * s_ ** 1.6
      vs.append((x0 + math.copysign(abs(c) ** 0.55, c) * w * e * narrow, y, low - 0.01 + up + (h - low) * s_ ** 0.62 * (0.35 + 0.65 * e)))
  k = m + 1
  fs = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n) for j in range(m)]
  fs += [tuple(range(m, -1, -1)), tuple(range(n * k, (n + 1) * k))] + [(i * k, (i + 1) * k, (i + 1) * k + m, i * k + m) for i in range(n)]
  up_ = finish(solid('Upper', vs, fs), edge=0, angle=60, mat=C)
  hole = sphere((0.078, 0.150, 0.23), at=(0, 0.285, 0.44), mat=make('cotton', shade(color2, 0.75)))
  combine.cut(up_, hole)
  up_ = base.apply(up_)
  paint(up_, A, where=lambda p, q: p.y < -0.375 and p.z < 0.155 or p.y > 0.40 and p.z < 0.30)
  parts.append(up_)
  parts.append(tube([(0.070 * math.sin(a), 0.285 + 0.140 * math.cos(a), 0.352 + 0.022 * math.cos(a)) for a in [2 * math.pi * i / 28 for i in range(28)]], 0.017, closed=True, mat=A, name='Collar'))
  tongue = loft([(0, 0.10, 0.345, 0.052, 0.014), (0, 0.15, 0.400, 0.054, 0.016), (0, 0.175, 0.455, 0.046, 0.013)], mat=C, name='Tongue')
  parts.append(tongue)
  for i in range(5):
    y = -0.135 + i * 0.058
    z = at_(rows_h, y, 1)
    pts = [(-0.062, y - 0.012, z - 0.034), (-0.03, y - 0.004, z + 0.004), (0.03, y + 0.004, z + 0.004), (0.062, y + 0.012, z - 0.034)]
    parts.append(tube(pts, 0.0085, mat=lace, name='Lace'))
  y, z = 0.115, at_(rows_h, 0.105, 1) + 0.010
  parts += [sphere(0.014, at=(0, y, z), detail=3, mat=lace, name='Knot')] + [tube([(0, y, z), (s * 0.045, y - 0.022, z + 0.022), (s * 0.082, y - 0.010, z - 0.004), (s * 0.045, y + 0.012, z + 0.006), (0, y, z)], 0.0075, mat=lace, name='Bow') for s in (-1, 1)] + [tube([(0, y, z), (s * 0.05, y - 0.05, z - 0.004), (s * 0.085, y - 0.085, z - 0.075)], 0.0070, mat=lace, name='Lace end') for s in (-1, 1)]
  return _whole('Shoe', parts, at, rot, on, length)


def sneakers(length=0.29, color='#f4f4f2', color2='#2f6fd0', sole='#ffffff', at=(0, 0, 0), rot=None, on=0.0):
  """A pair of sneakers, set down as for a photo."""
  a, b = shoe(length, color, color2, sole, 1), shoe(length, color, color2, sole, -1)
  g = combine.group('Sneakers', a, b)
  a.location, a.rotation_euler = (length * 0.30, 0, a.location.z), (0, 0, math.radians(12))
  b.location, b.rotation_euler = (-length * 0.24, length * 0.12, b.location.z), (0, 0, math.radians(-20))
  g.location = base.vec(at)
  if rot is not None:
    g.rotation_euler = base.euler(rot)
  if on is not None:
    g.location.z += base.level(on) - base.bounds(g).bottom
  return g


def guitar(height=1.0, kind='acoustic', color=None, at=(0, 0, 0), rot=None, on=0.0):
  """A guitar standing upright, its strings towards -y. kind: acoustic, electric."""
  el = str(kind).lower() in ('electric', 'rock', 'bass')
  neck, M = make('walnut'), make('steel')
  if el:
    half = [(0.030, 0.012), (0.115, 0.020), (0.158, 0.090), (0.140, 0.170), (0.112, 0.225), (0.128, 0.300), (0.150, 0.370), (0.118, 0.415), (0.075, 0.375), (0.040, 0.330)]
    pts = [(x, z) for x, z in half] + [(-x * (1.02 if z > 0.2 else 1), z + (0.050 if z > 0.30 else 0)) for x, z in reversed(half)]
    depth, top, C = 0.042, 0.36, make('car paint', color or '#c0282d')
  else:
    half = [(0.040, 0.004), (0.125, 0.030), (0.186, 0.110), (0.180, 0.190), (0.132, 0.262), (0.122, 0.305), (0.140, 0.360), (0.142, 0.410), (0.110, 0.462), (0.040, 0.486)]
    pts = [(x, z) for x, z in half] + [(-x, z) for x, z in reversed(half)]
    depth, top, C = 0.100, 0.486, make('birch', color) if color else make('pine', rough=0.25)
  y = -depth / 2  # the front
  side = C if el else make('walnut', rough=0.25)
  parts = [plate(pts, depth, stand=True, curve=True, mat=side, bevel=0.006 if not el else 0.010, name='Body')]
  if not el:
    f = plate(pts, 0.004, stand=True, curve=True, mat=C, bevel=0.0015, name='Top')
    f.location.y = y - 0.001
    parts += [f, cylinder(0.050, 0.003, axis='y', at=(0, y - 0.0035, 0.315), bevel=0, mat=make('matte plastic', '#120c08'), name='Sound hole'), torus(0.055, 0.0035, axis='y', at=(0, y - 0.0035, 0.315), mat=make('walnut'), name='Rosette'), box((0.150, 0.010, 0.026), at=(0, y - 0.007, 0.135), bevel=0.004, mat=make('ebony'), name='Bridge'), box((0.075, 0.006, 0.004), at=(0, y - 0.013, 0.142), bevel=0.001, mat=make('cream', '#f4efe0'), name='Saddle')]
    g = plate([(0.030, 0.275), (0.085, 0.262), (0.098, 0.205), (0.060, 0.170), (0.040, 0.215), (0.052, 0.255)], 0.002, stand=True, curve=True, mat=make('glossy plastic', '#2a1610'), bevel=0.0005, name='Pick guard')
    g.location.y = y - 0.004
    parts.append(g)
  else:
    g = plate([(-0.085, 0.300), (0.070, 0.290), (0.095, 0.180), (0.075, 0.095), (0.030, 0.110), (-0.045, 0.130), (-0.070, 0.210)], 0.003, stand=True, curve=True, mat=make('glossy plastic', '#f7f5ee'), bevel=0.001, name='Pick guard')
    g.location.y = y - 0.001
    parts += [g] + [box((0.072, 0.010, 0.018), at=(0, y - 0.005, z), bevel=0.004, mat=make('glossy black'), name='Pickup') for z in (0.165, 0.220, 0.275)] + [box((0.080, 0.014, 0.028), at=(0, y - 0.006, 0.120), bevel=0.003, mat=M, name='Bridge')]
    parts += [cylinder(0.011, 0.014, axis='y', at=(x, y - 0.009, z), mat=make('glossy black'), name='Knob') for x, z in ((0.075, 0.150), (0.090, 0.118), (0.102, 0.086))]
  hz = 0.90
  parts += [loft([(0, y + 0.012, top - 0.03, 0.028, 0.014), (0, y + 0.010, top + 0.02, 0.027, 0.012), (0, y + 0.008, hz, 0.0225, 0.011)], square=0.25, caps='flat', mat=neck, name='Neck'), box((0.052, 0.008, hz - (0.345 if not el else 0.285)), at=(0, y - 0.006, (hz + (0.375 if not el else 0.295)) / 2), bevel=0.002, mat=make('ebony'), name='Fingerboard')]
  head = plate([(-0.026, 0), (0.026, 0), (0.040, 0.030), (0.036, 0.125), (0.0, 0.135), (-0.036, 0.125), (-0.040, 0.030)], 0.014, stand=True, bevel=0.003, mat=neck, name='Head')
  head.location, head.rotation_euler = (0, y + 0.006, hz - 0.004), (math.radians(-8), 0, 0)
  parts.append(head)
  scale, lo = hz - 0.140, 0.375 if not el else 0.30
  z, n = hz, 0
  while z > lo + 0.012:
    n += 1
    z = 0.140 + scale / 2 ** (n / 12)
    if z > lo:
      parts.append(box((0.050, 0.002, 0.0022), at=(0, y - 0.0105, z), bevel=0, mat=M, name='Fret'))
      if n in (3, 5, 7, 9, 12, 15):
        parts += [cylinder(0.0042, 0.001, axis='y', at=(x, y - 0.0102, z + 0.010 + 0.10 / n), sides=20, bevel=0, mat=make('cream', '#f4efe0'), name='Dot') for x in ((0,) if n != 12 else (-0.011, 0.011))]
  parts.append(box((0.052, 0.012, 0.005), at=(0, y - 0.007, hz), bevel=0.001, mat=make('cream', '#f4efe0'), name='Nut'))
  for i in range(6):
    x = (i - 2.5) * 0.0074
    s_ = -1 if i < 3 else 1
    pz = hz + 0.040 + (i if i < 3 else 5 - i) * 0.032
    py = y + 0.006 + (pz - hz) * math.sin(math.radians(8))
    parts += [tube([(x * 1.25, y - 0.0165, 0.140), (x, y - 0.0140, hz), (s_ * 0.020, py - 0.012, pz)], 0.0008 + 0.00012 * (5 - i), curve=False, sides=6, mat=M, name='String'), cylinder(0.0042, 0.020, axis='y', at=(s_ * 0.020, py - 0.006, pz), sides=16, mat=M, name='Post'), capsule((s_ * 0.034, py, pz), (s_ * 0.054, py, pz), 0.0028, mat=M, name='Peg shaft'), sphere((0.010, 0.005, 0.0085), at=(s_ * 0.058, py, pz), detail=3, mat=make('cream', '#f4efe0') if not el else M, name='Peg')]
  return _whole('Guitar', parts, at, rot, on, height / 1.035)


def ice_cream(height=0.18, flavours=('#f5b7c4', '#6b4226'), cherry=True, sauce=None, at=(0, 0, 0), rot=None, on=0.0, seed=1):
  """An ice cream cone with one to three scoops, the first flavour below. sauce: a colour that runs down the topmost."""
  from .organic import rough
  fl = list(flavours) if isinstance(flavours, (list, tuple)) else [flavours]
  W, parts, rnd = make('bread', '#d9a05b'), [], random.Random(seed)
  r1, zc = 0.185, 0.56
  parts.append(lathe([(0, 0.0), (0.018, 0.004), (r1, zc), (r1 - 0.016, zc), (0.0, 0.05)], curve=False, mat=W, name='Cone'))
  rib, turns = [], 10  # the waffle: two bundles of ridges that cross
  for s in (-1, 1):
    for i in range(turns):
      a0 = 2 * math.pi * i / turns
      rib.append(tube([(math.cos(a0 + s * u * 1.9) * (0.018 + (r1 - 0.018) * u) * 1.004, math.sin(a0 + s * u * 1.9) * (0.018 + (r1 - 0.018) * u) * 1.004, 0.004 + (zc - 0.004) * u) for u in [k / 16 for k in range(17)]], 0.0058, sides=8, curve=False, mat=make('bread', '#b97a38'), name='Waffle'))
  parts.append(combine.join(rib, name='Waffle'))
  parts.append(torus(r1 - 0.002, 0.012, at=(0, 0, zc), mat=W, name='Cone rim'))
  z, R = zc + 0.085, 0.205
  for i, c in enumerate(fl[:3]):
    mat, q = make('cream', c, rough=0.45), R * (1 - 0.09 * i)
    ball = sphere((q, q, q * 0.92), at=(0.012 * (-1) ** i, 0, z), detail=6, mat=mat, name='Scoop')
    parts.append(rough(ball, q * 0.075, q * 0.16, seed + i) or ball)
    skirt = [sphere((q * rnd.uniform(0.16, 0.25), q * rnd.uniform(0.16, 0.25), q * rnd.uniform(0.10, 0.17)), at=(math.cos(a) * q * 0.93, math.sin(a) * q * 0.93, z - q * 0.40 + rnd.uniform(-0.03, 0.03) * q), detail=3, mat=mat, name='Scoop edge') for a in [2 * math.pi * k / 18 for k in range(18)]]
    parts.append(combine.join(skirt, name='Scoop edge'))
    top, last = z + q * 0.92, q
    z += q * 1.28
  if sauce:
    n, vs = 72, []
    zq = top - last * 0.92
    for k in range(9):
      for i in range(n):
        a = 2 * math.pi * i / n
        t = k / 8 * math.radians(48 + 16 * math.sin(a * 5) + 9 * math.sin(a * 8 + 1))
        vs.append((math.cos(a) * math.sin(t) * last * 1.05, math.sin(a) * math.sin(t) * last * 1.05, zq + math.cos(t) * last * 0.98))
    o = finish(solid('Sauce', vs, [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(8) for i in range(n)]), edge=0, angle=80, mat=make('glossy plastic', sauce, rough=0.12))
    combine.solidify(o, last * 0.09)
    parts.append(base.apply(o))
  if cherry:
    parts += [sphere(0.048, at=(0.01, 0, top + 0.026), mat=make('glossy plastic', '#b3122a', rough=0.12), name='Cherry'), tube([(0.01, 0, top + 0.068), (0.025, 0.01, top + 0.115), (0.062, 0.01, top + 0.150)], 0.0045, mat=make('leaf', '#5b7a33'), name='Stalk')]
  g = _whole('Ice cream', parts, at, rot, on)
  f = height / base.bounds(g).size.z
  combine.resize(g, f, about=tuple(base.vec(at)))
  if on is not None:
    g.location.z += base.level(on) - base.bounds(g).bottom
  return g


def tent(width=2.4, color='#e07a3f', lit=True, at=(0, 0, 0), rot=None, on=0.0):
  """A ridge tent, its open entrance towards -y, with poles, ropes and pegs. lit: a warm light inside."""
  w, d, h = 1.0, 1.25, 0.74
  C, C2, P = make('cotton', color), make('cotton', shade(color, 0.80)), make('aluminium')
  parts = [box((w * 0.98, d * 0.98, 0.012), at=(0, 0, 0.006), bevel=0, mat=make('cotton', '#5b6166'), name='Tent floor')]
  def cloth(name, f, nu, nv, mat, thick=0.008):
    vs = [f(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    o = finish(solid(name, vs, [(i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1) for i in range(nu) for j in range(nv)]), edge=0, angle=80, mat=mat)
    combine.solidify(o, thick)
    parts.append(base.apply(o))
  sag = lambda u, v: 0.045 * math.sin(math.pi * u) * math.sin(math.pi * v)
  for s in (-1, 1):
    cloth('Tent wall', lambda u, v: (s * (w / 2 * (1 - v) - sag(u, v)), -d / 2 + d * u, h * v - 0.025 * math.sin(math.pi * u) * v), 18, 12, C)
    # the door is rolled to the side: a narrow flap hangs from the ridge
    cloth('Tent flap', lambda u, v: (s * ((w / 2) * (1 - v) * (1 - 0.34 * u)), -d / 2 - 0.012 - 0.030 * math.sin(u * 9) * (1 - v) * u, h * v * 0.985 + 0.004), 10, 12, C2)
    parts += [tube([(s * 0.004, y * d / 2, h), (s * 0.02, y * (d / 2 + 0.55), 0.03)], 0.005, curve=False, sides=8, mat='#efe6cf', name='Guy rope') for y in ((-1, 1) if s > 0 else ())]
    parts += [tube([(s * w * 0.29, y * d * 0.5, h * 0.42), (s * (w / 2 + 0.34), y * (d * 0.5 + 0.12), 0.03)], 0.005, curve=False, sides=8, mat='#efe6cf', name='Guy rope') for y in (-1, 1)]
    parts += [capsule((s * (w / 2 + 0.33), y * (d * 0.5 + 0.12), -0.01), (s * (w / 2 + 0.37), y * (d * 0.5 + 0.125), 0.06), 0.010, mat=P, name='Peg') for y in (-1, 1)]
  parts += [capsule((0.02, y * (d / 2 + 0.54), -0.01), (0.02, y * (d / 2 + 0.59), 0.06), 0.010, mat=P, name='Peg') for y in (-1, 1)]
  back = plate([(-w / 2, 0), (w / 2, 0), (0, h)], 0.010, stand=True, bevel=0, mat=C2, name='Tent back')
  back.location.y = d / 2 - 0.006
  parts += [back, cylinder(0.011, h + 0.05, at=(0, -d / 2 + 0.012, (h + 0.05) / 2), mat=P, name='Pole'), cylinder(0.011, h + 0.05, at=(0, d / 2 + 0.012, (h + 0.05) / 2), mat=P, name='Pole'), capsule((0, -d / 2 - 0.02, h + 0.002), (0, d / 2 + 0.02, h + 0.002), 0.010, mat=C2, name='Ridge')]
  parts += [box((0.34, 0.95, 0.07), at=(-0.17, 0.08, 0.045), bevel=0.03, mat=make('satin', '#2f5d7c'), name='Sleeping bag'), cushion((0.28, 0.18, 0.09), at=(-0.17, 0.48, 0.09), mat=make('cotton', '#f1ece0'), name='Pillow')]
  if lit:
    parts += [cylinder(0.035, 0.075, at=(0.14, -0.20, 0.055), mat=make('lamp', '#ffc46b', glow=9), name='Lantern'), cylinder(0.040, 0.016, at=(0.14, -0.20, 0.100), mat=make('gunmetal'), name='Lantern top')]
  g = _whole('Tent', parts, at, rot, on, width)
  if lit:
    from .stage import carry, light
    try:
      light('point', at=tuple(V(base.vec(at)) + V((0.12, -0.1, 0.40)) * width), power=0.10, size=0.05 * width, color='#ffb765')
      carry(g)
    except Exception:
      pass
  return g


def campfire(size=1.0, lit=True, at=(0, 0, 0), rot=None, on=0.0, seed=1):
  """A ring of stones with logs and a fire that lights what is around. size: how wide the ring is."""
  from .nature import rock
  from .things import flame
  rnd, parts = random.Random(seed), []
  for i in range(11):
    a = 2 * math.pi * i / 11
    s = rnd.uniform(0.17, 0.23)
    parts.append(rock(s, seed=seed + i, at=(math.cos(a) * 0.43, math.sin(a) * 0.43, 0)))
  B, E = make('bark', '#5a3b26'), make('bread', '#c99a62')
  for i in range(6):
    a = 2 * math.pi * i / 6 + 0.2
    lo, hi = V((math.cos(a) * 0.29, math.sin(a) * 0.29, 0.035)), V((-math.cos(a) * 0.035, -math.sin(a) * 0.035, 0.29))
    parts += [capsule(lo, hi, 0.036, 0.031, mat=B, name='Log')]
  parts += [lathe([(0, 0), (0.30, 0), (0.24, 0.018), (0, 0.030)], mat=make('matte plastic', '#1c1816'), name='Ash')]
  parts += [sphere(rnd.uniform(0.016, 0.030), at=(rnd.uniform(-0.16, 0.16), rnd.uniform(-0.16, 0.16), 0.035), detail=2, mat=make('glow', '#ff6a1f', glow=4), name='Ember') for _ in range(16)] if lit else []
  g = _whole('Campfire', parts, at, rot, on, size)
  if lit:
    from .stage import carry, light
    p = V(base.vec(at))
    if on is not None and not isinstance(on, (int, float)):
      p.z = base.level(on)
    for dx, dy, f in ((0, 0, 1.0), (0.09, 0.05, 0.66), (-0.09, 0.03, 0.70), (0.02, -0.09, 0.52)):
      flame(at=tuple(p + V((dx, dy, 0.10)) * size), height=0.62 * f * size, width=0.26 * f * size, parent=g)
    try:
      light('point', at=tuple(p + V((0, -0.05, 0.55)) * size), power=0.35, size=0.25 * size, color='#ff9a4a')
      carry(g)
    except Exception:
      pass
  return g
