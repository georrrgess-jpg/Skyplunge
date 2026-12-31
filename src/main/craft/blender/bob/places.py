"""The country around an outdoor scene in one word: beach, meadow, street, mountains, desert. It is built at the very end, when the
size of the thing and the way the camera looks are known: near things at the edges, the horizon behind, and nothing in front of
what is meant. All of it is scenery, so that it is neither measured nor exported with the thing."""
import math
import random

import bpy
from mathutils import Vector, noise

from . import base
from .base import clamp, rgb

PLACES = ('beach', 'meadow', 'street', 'mountains', 'desert')
ALSO = {'sea': 'beach', 'seaside': 'beach', 'coast': 'beach', 'ocean': 'beach', 'shore': 'beach', 'field': 'meadow', 'park': 'meadow', 'garden': 'meadow', 'grassland': 'meadow', 'countryside': 'meadow', 'hills': 'meadow', 'farm': 'meadow',
        'road': 'street', 'city': 'street', 'town': 'street', 'urban': 'street', 'mountain': 'mountains', 'alps': 'mountains', 'dunes': 'desert', 'canyon': 'desert', 'savanna': 'desert'}
GROUND = {'beach': 'sand', 'meadow': 'grass', 'street': 'asphalt', 'mountains': 'grass', 'desert': 'sand'}


def smooth(x):
  x = clamp(x)
  return x * x * (3 - 2 * x)


def named(place):
  key = str(place).lower().strip()
  key = ALSO.get(key, key)
  if key not in PLACES:
    raise ValueError(f'place is one of {", ".join(PLACES)}')
  return key


class Land:
  """Where things stand around the subject: u to the right of the picture, v away from the viewer, k the size that trees and distances go by."""
  def __init__(self, b, R, az, low, haze, far, wide):
    a = math.radians(az)
    self.b, self.R, self.low, self.haze = b, R, low, haze
    self.right, self.away = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    self.k = max(clamp(R, 1.2, 7.0), R * 0.8)
    self.az, self.far, self.wide = az, far, wide

  def edge(self, share, v):
    """How far to the side something stands at the depth v, 1 being the edge of the picture."""
    return share * (self.far + v) * self.wide

  def at(self, u, v, z=0.0):
    c = self.b.centre
    p = Vector((c.x, c.y, 0)) + self.right * u + self.away * v
    return Vector((p.x, p.y, self.b.bottom + z))

  def uv(self, x, y):
    p = Vector((x, y, 0))
    return p.dot(self.right), p.dot(self.away)

  def put(self, things, u, v, z=0.0, turn=0.0):
    """Moves something that was made at 0, 0 to its place."""
    for o in base.flat(things):
      o.location = o.location + self.at(u, v, z)
      if turn:
        o.rotation_euler.z += math.radians(turn)
    return base.tag(things, 'bob_set')


def _strip(name, rows, mat, haze, angle=180):
  """A net of points: rows of equal length."""
  n = len(rows[0])
  faces = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(rows) - 1) for i in range(n - 1)]
  o = base.solid(name, [p for r in rows for p in r], faces, fix=False)
  me = o.data
  if sum(p.normal.z for p in me.polygons) < 0:
    me.flip_normals()
  base.smooth(o, angle)
  o.data.materials.append(haze(mat) if haze else mat)
  o['bob_set'] = True
  return o


def _far(land, name, dist, height, colors, seed=1, sides=(-62, 62), deep=0.5, shape='hills', only=None):
  """Hills, mountains or mesas on the horizon: a piece of real land, so that the sun shapes it."""
  from .materials import make
  k, rows, (n, m) = land.k, [], (420, 80) if shape == 'mountains' else (150, 16)
  off = seed * 17.3
  def high(a, t):
    x = a / 14
    if shape == 'mountains':
      # Ridges that carry smaller ridges, on a few broad massifs.
      q = Vector((x * 0.8 + off, t * 0.9, seed))
      h, f, w, was = 0.0, 1.0, 0.6, 1.0
      for _ in range(6):
        ridge = (1 - min(1, abs(noise.noise(q * f)) * 1.9)) ** 2
        h += ridge * w * was
        was, f, w = min(1, ridge * 1.6), f * 2.1, w * 0.5
      return h * (0.72 + 0.5 * noise.noise(Vector((x * 0.45 + off, 2.2, seed))))
    if shape == 'mesas':
      h = noise.noise(Vector((x * 1.4 + off, 0.3, seed)))
      top = 0.72 + 0.2 * noise.noise(Vector((round(x * 0.8), off, 1)))
      return top * smooth((h + 0.06) / 0.12) + 0.05 * noise.noise(Vector((x * 9, t * 6, off)))
    return max(0.0, 0.42 + 0.55 * noise.noise(Vector((x * 0.9 + off, t * 1.3, seed))) + 0.1 * noise.noise(Vector((x * 5, t * 4, off))))
  for j in range(m + 1):
    t = j / m
    rise = math.sin(math.pi * min(1, t * 1.02)) if shape != 'mesas' else smooth(t * 4) * smooth((1 - t) * 4)
    row = []
    for i in range(n + 1):
      a = sides[0] + (sides[1] - sides[0]) * i / n
      d = dist * k * (1 + deep * (t - 0.5))
      edge = smooth(min(i, n - i) / n * 7) if only else 1
      h = height * k * high(a, t * 2) * rise * edge
      row.append(land.at(math.sin(math.radians(a)) * d, math.cos(math.radians(a)) * d, h - 0.12 * k))
    rows.append(row)
  o = _strip(name, rows, make('matte plastic', colors[0], rough=0.95), land.haze, 180)
  # Colours by height and steepness: rock, green or snow lies where it would lie.
  bottom, top = land.b.bottom, height * k
  for c in colors[1:]:
    o.data.materials.append(land.haze(make('snow' if c == 'snow' else 'matte plastic', None if c == 'snow' else c, **({} if c == 'snow' else {'rough': 0.95}))))
  for p in o.data.polygons:
    z = (p.center.z - bottom) / top + 0.10 * noise.noise(p.center / (k * 2.2))
    if shape == 'mountains':
      p.material_index = 2 if z > 0.40 and p.normal.z > 0.42 else 1 if z > 0.16 or p.normal.z < 0.6 else 0
    elif len(colors) > 1:
      p.material_index = 1 if p.normal.z < 0.75 else 0
  return o


def _instances(land, make_one, spots, seed=3):
  """A few kinds, many places: the copies share their mesh."""
  rnd, kinds = random.Random(seed), {}
  for u, v, size, kind in spots:
    if kind not in kinds:
      kinds[kind] = make_one(kind)
      o = kinds[kind]
    else:
      from .combine import copy
      o = copy(kinds[kind], at=(0, 0, 0))
    for x in base.flat(o):
      x.location = land.at(u, v, 0)
      x.scale = [s * size / (x.get('bob_as') or 1.0) for s in x.scale]
      x['bob_as'] = size
      x.rotation_euler.z = rnd.uniform(0, 6.28)
    base.tag(o, 'bob_set')


def beach(land, plain, time):
  from .materials import make
  from .nature import palm, rock
  k = land.k
  sea = -0.035 * k
  shore = lambda u: k * (3.9 + 0.55 * noise.noise(Vector((u / k / 5, 1.7, 0))) + 0.16 * noise.noise(Vector((u / k / 1.4, 6.1, 0)))) + max(0, land.R - k) * 1.2
  def high(u, v):
    down = v - (shore(u) - 0.8 * k)
    dune = smooth((abs(u) / k - 5) / 8) * smooth((3 * k - v) / (6 * k)) * k * (0.5 + 0.5 * noise.noise(Vector((u / k / 4, v / k / 4, 2))))
    return (sea * down / (0.8 * k) if down > 0 else 0) * (1 if down < 6 * k else 6 * k / down) + max(0, dune)
  plain('sand', high=high)
  water = {'sunset': '#3c5f7c', 'morning': '#4f93a3', 'night': '#12283f', 'overcast': '#5d7f88'}.get(time, '#2489a6')
  plain('sea', color=water, level=sea, name='Sea', waves=0.0)
  # Two lines of foam that follow the water's edge.
  foam = make('matte plastic', '#fbfdfd', rough=0.7)
  for i, (off, wide) in enumerate(((0.02, 0.075), (0.75, 0.05))):
    rows = [[], []]
    for j in range(260):
      u = (j / 259 - 0.5) * 60 * k
      w = wide * k * max(0.12 if i == 0 else 0.0, 0.75 + 1.5 * noise.noise(Vector((u / k * 1.9, i * 5.0, 3))))
      v = shore(u) + off * k + 0.12 * k * noise.noise(Vector((u / k * 0.7, 9.0 + i, 0)))
      rows[0].append(land.at(u, v - w * 0.4, sea + 0.003 * k))
      rows[1].append(land.at(u, v + w, sea + 0.003 * k))
    _strip('Foam', rows, foam, None)
  _far(land, 'Headland', 70, 9, ['#5f7d63', '#8a8676'], seed=4, sides=(-40, -7), shape='hills', only=True)
  for u, v, h, s in ((-0.80, 2.9, 2.5, 3), (-0.97, 2.2, 2.0, 8), (0.99, 2.6, 2.2, 5)):
    land.put(palm(h * k, seed=s), land.edge(u, v * k), v * k)
  rnd = random.Random(5)
  for i in range(7):
    s = rnd.uniform(0.05, 0.16) * k
    land.put(rock(s, seed=i + 2, mat='sandstone'), land.edge(rnd.choice((-1, 1)) * rnd.uniform(0.7, 1), 2 * k), rnd.uniform(1.2, 3.4) * k, -s * 0.15)


def _tufts(land, n, height, color='#5f9440'):
  """Grass that stands up where it can be seen, thinner towards the back; farther off its colour is enough."""
  from .nature import grass
  from .solids import sheet
  long = land.far * 0.55 + 7 * land.k
  middle = land.at(0, -land.far * 0.55 + long / 2)
  under = sheet((2 * land.edge(1.45, 7 * land.k), long), cells=6, at=middle, rot=(0, 0, land.az), name='Under')
  c = land.b.centre
  def where(x, y, z):
    u, v = land.uv(x - c.x, y - c.y)
    return abs(u) < land.edge(1.45, v) and (v < 2 * land.k or (hash((round(u, 3), round(v, 3))) % 100) / 100 > (v - 2 * land.k) / (6 * land.k))
  o = grass(under, n=n, height=height, where=where, color=color)
  if o:
    base.tag(o, 'bob_set')
  bpy.data.objects.remove(under)


def meadow(land, plain, time):
  from .nature import bush, flower, tree
  k = land.k
  plain('grass')
  _far(land, 'Hills', 60, 7, ['#6f9455'], seed=2)
  _far(land, 'Hills behind', 110, 19, ['#6d8d74'], seed=7)
  rnd = random.Random(4)
  spots = []
  for i in range(30):
    a, d = rnd.uniform(-34, 34), rnd.uniform(11, 30)
    if abs(a) < 7 and d < 18: continue
    spots.append((math.sin(math.radians(a)) * d * k, math.cos(math.radians(a)) * d * k, rnd.uniform(0.8, 1.35), i % 3))
  spots += [(land.edge(-0.84, 5 * k), 5 * k, 1.25, 0), (land.edge(0.9, 8 * k), 8 * k, 1.1, 1)]
  spots[-2:] = [(*spots[-2][:3], 3), (*spots[-1][:3], 3)]  # the two that stand near are finer
  _instances(land, lambda i: tree(2.1 * k, kind=('round', 'wide', 'tall', 'round')[i], seed=i + 1, detail=1.0 if i == 3 else 0.5), spots)
  _tufts(land, 34000, 0.034 * k)
  _instances(land, lambda i: bush(0.5 * k, seed=i + 1), [(s * rnd.uniform(3, 7) * k, rnd.uniform(3, 8) * k, rnd.uniform(0.6, 1.2), i % 2) for i, s in enumerate((-1, 1, -1, 1, 1))], 6)
  spots = []
  for i in range(150):
    v = rnd.uniform(-0.45 * land.far, 6 * k)
    u = land.edge(rnd.choice((-1, 1)) * rnd.uniform(0.25, 1.0), v)
    if math.hypot(u, v) < 1.15 * land.R: continue
    spots.append((u, v, rnd.uniform(0.7, 1.3), i % 3))
  _instances(land, lambda i: flower(0.14 * k, color=('#ffffff', '#f2c230', '#d84a6a')[i], kind='daisy', seed=i + 1), spots, 8)


def mountains(land, plain, time):
  from .nature import pine, rock
  k = land.k
  plain('grass')
  _far(land, 'Foothills', 55, 6, ['#4f6f4a'], seed=5)
  _far(land, 'Mountains', 110, 34, ['#4a6146', '#5f646c', 'snow'], seed=3, deep=0.6, shape='mountains')
  rnd, spots = random.Random(9), []
  for i in range(46):
    a, d = rnd.uniform(-36, 36), rnd.uniform(9, 32)
    if abs(a) < 9 and d < 20: continue
    spots.append((math.sin(math.radians(a)) * d * k, math.cos(math.radians(a)) * d * k, rnd.uniform(0.7, 1.35), i % 3))
  spots += [(land.edge(-0.8, 4.5 * k), 4.5 * k, 1.35, 0), (land.edge(-0.95, 6.5 * k), 6.5 * k, 1.1, 1), (land.edge(0.88, 6 * k), 6 * k, 1.25, 2)]
  _instances(land, lambda i: pine(2.4 * k, seed=i + 1), spots)
  _tufts(land, 34000, 0.034 * k)
  for i in range(8):
    s = rnd.uniform(0.12, 0.4) * k
    land.put(rock(s, seed=i + 3, mat='stone'), land.edge(rnd.choice((-1, 1)) * rnd.uniform(0.55, 1), 2 * k), rnd.uniform(0.6, 5) * k, -s * 0.15)


def _saguaro(h, seed):
  """A tall cactus with ribs and two arms."""
  from .combine import join
  from .materials import make
  from .solids import tube
  r, m = h * 0.075, make('matte plastic', '#4f7a48', rough=0.75)
  ribs = [(r * math.cos(2 * math.pi * i / 48) * (1 - 0.16 * (i % 4 < 2)), r * math.sin(2 * math.pi * i / 48) * (1 - 0.16 * (i % 4 < 2))) for i in range(48)]
  arm = lambda s, z, up: tube([(0, 0, z), (s * h * 0.13, 0, z + h * 0.01), (s * h * 0.19, 0, z + h * 0.08), (s * h * 0.19, 0, z + up)], r * 0.62, mat=m, name='Cactus')
  return join(tube([(0, 0, -h * 0.02), (0, 0, h * 0.5), (h * 0.01, 0, h * 0.9), (h * 0.01, 0, h * 0.97), (h * 0.01, 0, h)], [r, r * 1.08, r * 0.92, r * 0.62, r * 0.12], mat=m, profile=ribs, name='Cactus'), arm(1, h * (0.34 + 0.05 * (seed % 3)), h * 0.34), arm(-1, h * 0.46, h * 0.28), name='Cactus')


def desert(land, plain, time):
  from .nature import rock
  k = land.k
  def high(u, v):
    d = math.hypot(u, v) / max(k, land.R)
    crest = noise.noise(Vector((u / k / 13, v / k / 8, 4.2)))
    return smooth((d - 5) / 16) * k * (0.2 + 1.9 * max(0, 0.75 - abs(crest) * 2.4))
  plain('sand', color='#d9a066', high=high)
  _far(land, 'Mesas', 80, 15, ['#c98a5c', '#a9583a'], seed=6, shape='mesas', deep=0.3)
  _far(land, 'Mesas behind', 130, 26, ['#b98672', '#a0604e'], seed=11, shape='mesas', deep=0.3)
  _instances(land, lambda i: _saguaro(1.9 * k, i + 1), [(land.edge(u, v * k), v * k, h, i) for u, v, h, i in ((-0.82, 3.5, 1.0, 0), (0.86, 6, 1.15, 1), (-0.6, 13, 1.1, 1), (0.45, 18, 0.9, 0), (0.95, 20, 1.2, 0))])
  rnd = random.Random(8)
  for i in range(10):
    s = rnd.uniform(0.08, 0.35) * k
    land.put(rock(s, seed=i + 3, mat='sandstone'), land.edge(rnd.choice((-1, 1)) * rnd.uniform(0.55, 1), 2 * k), rnd.uniform(0.8, 6) * k, -s * 0.15)


def street(land, plain, time):
  """The street runs along the thing, as a car stands in it, with houses on the far side."""
  from .ready import building
  from .solids import box
  b, m = land.b, land.k / 2.2  # a car gives real metres
  along = Vector((1, 0, 0)) if b.size.x >= b.size.y * 0.9 else Vector((0, 1, 0))
  over = Vector((-along.y, along.x, 0))
  if over.dot(land.away) < 0: over = -over
  turn = math.degrees(math.atan2(over.y, over.x)) - 90
  c = Vector((b.centre.x, b.centre.y, b.bottom))
  spot = lambda s, t, z=0.0: c + along * s + over * t + Vector((0, 0, z))
  half = max(3.4 * m, min(b.size.x, b.size.y) * 0.5 + 1.6 * m)
  plain('asphalt')
  flags = _sized('concrete', '#a8a196', 2.4 * m)
  s0 = 1 if along.dot(land.away) >= 0 else -1  # the end of the street that is seen
  def slab(size, s, t, z, mat, name, bevel=0):
    return base.tag(box(size, at=spot(s, t, z), rot=(0, 0, turn), mat=mat, bevel=bevel, name=name), 'bob_set')
  for side in (1, -1):
    if side < 0 and over.dot(land.away) > 0.35: slab((160 * m, 0.16 * m, 0.13 * m), 0, -(half + 3.2 * m) - 40 * m, 0.0, 'concrete', 'Kerb'); continue
    slab((160 * m, 3.4 * m, 0.13 * m), 0, side * (half + 1.7 * m), 0.06 * m, flags, 'Pavement')
    slab((160 * m, 0.16 * m, 0.17 * m), 0, side * half, 0.06 * m, 'concrete', 'Kerb', 0.02 * m)
  for i in range(-14, 15):
    slab((2.4 * m, 0.13 * m, 0.006 * m), i * 5 * m, -half * 0.96, 0.004 * m, make_white(), 'Line')
  rnd, x, i = random.Random(12), -34 * m * (1 if s0 > 0 else 1.6), 0
  colors, lit = ['#b5674a', '#d9c3a0', '#8b9aa3', '#e2d6bf', '#a4574a', '#c7a56b', '#6f7f78'], {'night': 0.7, 'sunset': 0.4}.get(time, 0.08)
  shops = ('BAKERY', '', 'CAFÉ', '', 'BOOKS', '', 'FLOWERS')
  end = 34 * m * (1.6 if s0 > 0 else 1)
  while x < end:
    w = rnd.uniform(7.5, 10.5)
    h = building(w, 7, rnd.choice((3, 4, 4, 5)), colors[i % 7], shop=shops[i % 7], lit=lit, seed=i + 2)
    if time == 'night':  # the windows are not what the picture is about
      for q in {o.name: q for o in base.meshes(h) for q in o.data.materials if q and q.name.lower().startswith('lamp')}.values(): _dim(q, 0.45)
    if lit < 0.2:  # by day a shop window mirrors the street instead of shining into it
      from .materials import make, paint
      for o in base.meshes(h):
        if o.name.startswith('Shop window'): paint(o, make('glossy black', '#2a3b46', rough=0.05))
    for o in base.flat(h):
      o.scale = [q * m for q in o.scale]
      o.rotation_euler.z += math.radians(turn)
      o.location = spot(x + w * m / 2, half + 3.4 * m + 3.5 * m)
    base.tag(h, 'bob_set')
    x += (w + 0.05) * m
    i += 1
  if time == 'night': _lamps(land, spot, m, half, s0)


def _dim(m, share):
  if m.get('bob_dim') or not m.use_nodes: return
  for n in m.node_tree.nodes:
    if 'Emission Strength' in n.inputs: n.inputs['Emission Strength'].default_value *= share
  m['bob_dim'] = True


def _lamps(land, spot, m, half, s0):
  """By night the lamps of the street light the thing: one is seen on the far side, the other stands behind the viewer. Without them it is black before bright windows."""
  from . import stage
  from .ready import street_lamp
  b, extra = land.b, stage.NOTE['extra']
  high = max(4.6 * m, b.size.z * 1.9)
  for s in (-1, 1):
    foot, had = spot(s * s0 * (b.size.x + b.size.y) * 0.5 + s * 3.4 * m, half + 0.5 * m, 0.1 * m), len(extra)
    base.tag(street_lamp(high, at=tuple(foot)), 'bob_set')
    del extra[had:]  # its own light would be asked for again each time the picture is made
    stage.NOTE['tied'].pop(had, None)
    top = foot + Vector((0, 0, high * 0.8))
    stage._lamp('Street light', 'POINT', top, b.centre, 0.30 * 30 * (top - b.centre).length_squared, high * 0.05, '#ffcf92')
  side = Vector((land.away.y, -land.away.x, 0))
  top = b.centre - land.away * high * 1.0 - side * high * 0.75 + Vector((0, 0, high * 0.8))
  stage._lamp('Street light', 'AREA', top, b.centre, 0.55 * 30 * (top - b.centre).length_squared, high * 0.22, '#ffd9a8')


def _sized(name, color, size):
  """A material whose pattern has the size of the real thing, however long the piece is that carries it."""
  from .materials import _set, make
  m = make(name, color).copy()
  if 'bob_scale' in m:
    _set(m, size, 'z')
    m['bob_fit'] = True
  return m


def make_white():
  from .materials import make
  return make('matte plastic', '#e9e7de', rough=0.8)


BUILD = {'beach': beach, 'meadow': meadow, 'mountains': mountains, 'desert': desert, 'street': street}
