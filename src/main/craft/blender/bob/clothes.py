"""Clothes for people: one shell is laid around the body as it stands, cut open where cloth ends, and gets rims, collar, buttons and
pockets that lie on it. All lengths are measured on the figure, so that they fit every style and pose; wear() in beings.py calls it."""
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import base, combine
from .base import clamp, shade
from .materials import cut_along, make
from .organic import fuse
from .solids import cylinder, loft, sphere, tube

V = Vector

# What people say, and what it is here.
WORDS = {
  'jacket': 'jacket|bomber|windbreaker|anorak|tracksuit|track top|puffer|parka|fleece',
  'blazer': 'blazer|suit|suit jacket|suit coat|tuxedo|smoking|dinner jacket|sport coat|sports coat|uniform',
  'coat': 'coat|overcoat|trenchcoat|raincoat|cloak|robe|bathrobe|dressing gown|kimono',
  'cardigan': 'cardigan|knit jacket|knitted jacket|wool jacket',
  'hoodie': 'hoodie|hoody|sweatshirt|sweater|jumper|pullover|hooded top',
  'vest': 'vest|waistcoat|gilet|body warmer',
  'dress': 'dress|gown|frock|sundress',
  'skirt': 'skirt|miniskirt|tutu|kilt',
  'apron': 'apron|pinafore',
  'tie': 'tie|necktie|neck tie',
  'boots': 'boots|boot|wellies|wellingtons',
}
NAMES = tuple(WORDS)
# The colour when none was said; the red of a scarf is not what one expects of boots.
USUAL = {'jacket': '#7a4a2b', 'blazer': '#2b3550', 'coat': '#a98a5f', 'cardigan': '#8a9a7b', 'hoodie': '#5d6b7a', 'vest': '#4a4f57', 'apron': '#e9e2d0', 'boots': '#6a4024'}


def find(word):
  """The piece of clothing that is meant, or None: 'a brown leather jacket' is a jacket."""
  w = ' '.join(str(word).lower().replace('-', ' ').replace('_', ' ').replace("'", '').split())
  if w.endswith('bow tie'):
    return None
  hits = [(len(say), name) for name, line in WORDS.items() for say in line.split('|') if w == say or w.endswith(' ' + say)]
  return max(hits)[1] if hits else None


class _Body:
  """The measures of a figure and what of it is already there, in its own space."""
  def __init__(self, being, A):
    a = A['points']
    self.being, self.a, self.u = being, a, A['size']
    u = self.u
    self.thick, self.sw = a['neck_r'] / u / 0.05, a['body_w'] / u / 0.9
    self.hip, self.sh = a['hip'].z / u, a['neck'].z / u - 0.016
    self.arms = [(p / u, q / u, r / u) for _, p, q, r in a['arms']]
    self.legs = [(p / u, q / u, r / u) for _, p, q, r in a['legs']]
    self.sits = self.legs[0][1].z > self.hip * 0.8
    self.back = base.world(being).inverted()
    self.parts = {}

  def tree(self, names):
    """What lies under a thing, as something that can be asked for the nearest point."""
    verts, faces = [], []
    for o in base.meshes(self.being):
      if o.name.startswith(names) or 'cloth' in names and o.get('bob_cloth'):
        m, n = self.back @ base.world(o), len(verts)
        verts += [m @ v.co / self.u for v in o.data.vertices]
        faces += [[n + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, faces) if faces else None


def _smooth(x):
  x = clamp(x)
  return x * x * (3 - 2 * x)


def _shell(b, name, mat, hem, gone=None, sleeves='long', gap=0.007, flare=0.0, top=True, loose=0.0, thick=0.006, rim=None, pleats=0, neck=(1.12, 1.04), detail=112):
  """The cloth itself, 1 high like the figure in its own measure. hem: how high it ends; gone(p) says where it is open;
  flare: how much wider it is below; loose: how far it stands off the waist."""
  th, sw, hip, sh = b.thick, b.sw, b.hip, b.sh
  w0, d0 = sw * 0.80 * th + gap + loose, 0.066 * th + gap + loose
  low, parts, ends = hem - 0.03, [], []
  if top:
    parts.append(loft([(0, 0, hip - 0.05, w0 + 0.004, d0 + 0.002), (0, 0.002, (hip + sh) / 2, w0, d0), (0, 0, sh - 0.055, sw * 0.96 + gap, 0.068 * th + gap), (0, 0.004, sh - 0.010, sw * 0.68 + gap, 0.050 * th + gap)], sides=40, square=0.15))
  if b.sits and hem < hip - 0.06:
    # A lap: the cloth goes forward over the legs instead of down.
    k = b.legs[0][1]
    far = min(1.0, (hip - hem) / max(0.05, hip - 0.05))
    y = k.y * far * 0.95
    z, r = k.z, 0.047 * th + gap
    parts.append(loft([(0, 0.02, hip, w0, 0.06 * th + gap), (0, y * 0.5, (hip + z) / 2, w0 + 0.006, r + 0.004), (0, y - 0.03, z, abs(k.x) + r + 0.012, r + 0.006)], sides=40, square=0.4))
    ends.append((V((0, y, z)), V((0, -1, 0)), 9))
  else:
    f = clamp((hip - hem) / 0.30, 0, 1.4)
    feet = max(abs(leg[1].y - leg[0].y) for leg in b.legs) * clamp((hip - hem) / max(0.05, hip - b.legs[0][1].z)) * 0.9
    rows = [(0, 0, hip + 0.03, w0, d0), (0, 0, hip - 0.045, w0 + 0.005 + flare * 0.25, d0 + 0.003 + flare * 0.2)]
    if hem < hip - 0.09:
      rows.append((0, 0, (hip - 0.045 + low) / 2, w0 + 0.008 * f + flare * 0.62, d0 + 0.006 * f + flare * 0.55 + feet * 0.45))
    if not top:
      rows.insert(0, (0, 0, hip + 0.07, w0 - 0.01, d0 - 0.008))
    rows.append((0, 0, min(low, hip - 0.06), w0 + 0.010 * f + flare, d0 + 0.010 * f + flare * 0.9 + feet))
    parts.append(loft(rows, sides=44, square=0.12))
    ends.append((V((0, 0, hem)), V((0, 0, -1)), 9))
  o = fuse(parts, detail=detail, soft=7, name=name, mat='#808080', keep_colors=False)
  # Everywhere at least so far from what is under it, and that softly.
  under = b.tree(('Shirt', 'Trousers', 'Arm', 'cloth') if top else ('Shirt', 'Trousers'))
  bm = bmesh.new()
  bm.from_mesh(o.data)
  for turn in range(3):
    for v in bm.verts:
      hit, n, _, d = under.find_nearest(v.co)
      if hit is None or d > 0.08:
        continue
      side = (v.co - hit).dot(n)
      if side < gap:
        v.co = hit + n * gap if side < 0 or d < 1e-6 else hit + (v.co - hit).normalized() * max(d, gap)
    if top:
      # The flank stays a flank: the arms that hang beside it have holes or sleeves of their own.
      for v in bm.verts:
        if v.co.z > hip and abs(v.co.x) > w0 + 0.004:
          v.co.x = math.copysign(w0 + 0.004, v.co.x)
    if turn < 2:
      bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
  if pleats:
    for v in bm.verts:
      t = _smooth((hip - v.co.z) / max(0.04, hip - hem)) if not b.sits else 0
      if t > 0:
        a = math.atan2(v.co.y, v.co.x)
        v.co.x += math.cos(a) * 0.0075 * t * math.sin(a * pleats)
        v.co.y += math.sin(a) * 0.0075 * t * math.sin(a * pleats)
  bm.normal_update()
  nx, ny = b.a['neck_r'] / b.u * neck[0], b.a['neck_r'] / b.u * neck[1]

  def out(p, n=None):
    for c, way, reach in ends:
      d = p - c
      far = d.dot(way)
      if far > 0 and (reach > 1 or far < 0.09 and (d - way * far).length < reach):
        return True
    if top and not sleeves and any(abs(p.x) > sw * 0.84 and (p - q[0]).length < 0.058 * th for q in b.arms):
      return True
    if top and p.z > sh - 0.05 and (p.x / nx) ** 2 + ((p.y - 0.002) / ny) ** 2 < 1:
      return True
    if not top and p.z > hip + 0.022:
      return True
    return bool(gone and gone(p))
  bad = [f for f, yes in cut_along(bm, out, fine=1) if yes]
  bmesh.ops.delete(bm, geom=bad, context='FACES')
  lines = _loops(bm)
  bm.to_mesh(o.data)
  bm.free()
  b.outer = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
  s = o.modifiers.new('Thick', 'SOLIDIFY')
  s.thickness, s.offset = thick, 1
  base.apply(o)
  base.smooth(o, 60)
  out_ = [_mat(o, mat)]
  b.thick_ = thick
  if top and sleeves:
    out_ += _sleeves(b, mat, gap, thick)
  for pts in lines:
    out_.append(tube(pts, rim or thick * 0.72, curve=False, closed=True, sides=10, mat=mat))
    _follow(out_[-1], b, thick * 0.5)
  return out_


def _sleeves(b, mat, gap, thick):
  """Sleeves are pieces of their own, set in at the shoulder: melted to the flank they would hang on it like wings when an arm goes up."""
  th, out, under = b.thick, [], b.tree(('Shirt', 'Arm'))
  r0, r1 = 0.036 * th + gap + thick + 0.002, 0.025 * th * 1.18 + gap + thick
  for p, q, r in b.arms:
    end = q.lerp(r, 0.90)
    inside = end - (r - q).normalized() * 0.012
    o = tube([p, p.lerp(q, 0.55), q, q.lerp(end, 0.55), end], [r0, r0 * 0.97, r0 * 0.90, r1 * 1.04, r1], steps=7, sides=32, mat=mat)
    way = (end - q).normalized()
    bm = bmesh.new()
    bm.from_mesh(o.data)
    # The end is turned in, not closed: what was the round cap goes back up into the sleeve.
    for v in bm.verts:
      over = (v.co - end).dot(way)
      if over > 1e-5:
        on = v.co - way * over - end
        v.co = inside + way * (0.012 - over * 0.4) + on.normalized() * max(on.length, r1 * 0.80) if on.length > r1 * 0.55 else inside + on
      elif (v.co - p).length > (q - p).length * 0.4 and v.co.z < p.z - 0.03 or v.co.z > p.z + r0:
        hit, n, _, d = under.find_nearest(v.co)
        if hit and d < 0.03 and (v.co - hit).dot(n) < gap and abs(hit.x) > abs(p.x) + 0.01:
          v.co = hit + n * (gap + thick)
    bm.to_mesh(o.data)
    bm.free()
    out.append(_sleeve(base.smooth(o, 60)))
  b.sleeves = BVHTree.FromPolygons([v.co.copy() for o in out for v in o.data.vertices], [tuple(i + n for i in f.vertices) for o, n in zip(out, (0, len(out[0].data.vertices))) for f in o.data.polygons])
  return out


def _sleeve(o):
  """Marks what goes with the arm, for the skeleton."""
  o.data.attributes.new('bob_sleeve', 'FLOAT', 'POINT').data.foreach_set('value', [1.0] * len(o.data.vertices))
  return o


def _mat(o, m):
  o.data.materials.clear()
  o.data.materials.append(m)
  return o


def _follow(o, b, by):
  """A rim sits in the middle of the cloth, which is thicker to the outside only."""
  for v in o.data.vertices:
    n = b.outer.find_nearest(v.co)[1]
    if n:
      v.co += n * by


def _loops(bm):
  """The open borders as smooth closed lines."""
  edges, out = {e for e in bm.edges if len(e.link_faces) == 1}, []
  while edges:
    e = edges.pop()
    a, b = e.verts
    line = [a, b]
    while line[-1] is not line[0]:
      nxt = next((x for x in line[-1].link_edges if x in edges), None)
      if nxt is None:
        break
      edges.discard(nxt)
      line.append(nxt.other_vert(line[-1]))
    pts = [v.co.copy() for v in line[:-1]]
    if len(pts) < 12:
      continue
    # Even steps, then two rounds of smoothing: the cut follows the squares of the mesh a little.
    for _ in range(2):
      pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 for i in range(len(pts))]
    keep = [pts[0]]
    for p in pts[1:]:
      if (p - keep[-1]).length > 0.005:
        keep.append(p)
    if len(keep) > 3 and (keep[-1] - keep[0]).length < 0.003:
      keep.pop()
    out.append(keep)
  return out


def _front(b, x, z, tree=None, way=-1):
  """The place on the cloth in front (or behind) at x, z."""
  for by in (0, 0.004, 0.009, 0.015):
    # Through the open front one would reach the back from within: then the cloth beside the opening counts.
    p, n = (tree or b.outer).ray_cast(V((x + math.copysign(by, x), way * 0.6, z)), V((0, -way, 0)))[:2]
    if p is not None and p.y * way > 0:
      return V((x, p.y, z)), n
  return None, None


def _patch(b, at, mat, lift=0.006, tree=None, n=14, m=18, way=-1, round_=0.18, name='Patch'):
  """A piece of cloth that lies on the front: at(s, t) with s, t from 0 to 1 gives its x, z. Its rim goes down into what is under it."""
  verts, faces, last = [], [], 0.0
  thick = getattr(b, 'thick_', 0.004) if tree is None else 0.0
  for j in range(m + 1):
    for i in range(n + 1):
      s, t = i / n, j / m
      x, z = at(s, t)
      p, nor = _front(b, x, z, tree, way)
      e = min(s, 1 - s, t, 1 - t)
      h = thick + lift * min(1, e / round_) ** 0.5 - (0.003 if e == 0 else 0)
      if p is None:
        p, nor = V((x, last, z)), V((0, way, 0))
      last = p.y
      nor = V((nor.x * 0.5, nor.y, nor.z * 0.5)).normalized()
      verts.append(p + nor * h)
  for j in range(m):
    for i in range(n):
      q = j * (n + 1) + i
      faces.append((q, q + 1, q + n + 2, q + n + 1))
  o = base.solid(name, verts, faces, fix=False)
  if sum(p.normal.y * p.area for p in o.data.polygons) * way < 0:
    o.data.flip_normals()
  base.smooth(o, 180)
  return _mat(o, mat)


def _button(b, x, z, r, mat):
  p, n = _front(b, x, z)
  if p is None:
    return []
  o = cylinder(r, r * 0.55, bevel=r * 0.2, sides=24, mat=mat)
  base.apply(o)
  o.data.transform(n.to_track_quat('Z', 'Y').to_matrix().to_4x4())
  o.data.transform(__import__('mathutils').Matrix.Translation(p + n * (b.thick_ + r * 0.35)))
  return [o]


def _collar(b, mat, start, high=0.020, leaf=0.030, point=0.018, spread=0.010, thick=0.0045):
  """A turned-down collar: up from the neck hole, over, and down on the shoulders. start: how far from the middle in front it begins."""
  nx, ny = b.a['neck_r'] / b.u * 1.12, b.a['neck_r'] / b.u * 1.04
  a0 = math.asin(clamp(start / nx, 0, 0.95))
  chin = b.a['head'].z / b.u - b.a['head_r'] / b.u / 0.95
  high = min(high, max(0.010, (chin - b.sh) * 0.60))
  n, rows, last = 64, [], None
  for i in range(n + 1):
    a = a0 + (2 * math.pi - 2 * a0) * i / n  # 0 is in front, and round by the left side
    way = V((math.sin(a), -math.cos(a), 0))
    front = _smooth((math.cos(a) + 0.15) / 1.0)
    at = lambda k, more=0.0: V((way.x * (nx * k + more), 0.002 + way.y * (ny * k + more), 0))
    def ground(p):
      hit = b.outer.ray_cast(V((p.x, p.y, 2)), V((0, 0, -1)))
      return hit[0].z if hit[0] else None
    p0 = at(1.0, 0.003)
    z0 = ground(p0)
    if z0 is None or z0 < b.sh - 0.075:
      z0 = last if last is not None else b.sh - 0.02
    last = z0
    length = leaf + point * front ** 2
    top_z = max(z0, b.sh - 0.028) + high
    row = [V((p0.x, p0.y, z0 - 0.002)), at(0.97, 0.002) + V((0, 0, (z0 + top_z) / 2)), at(0.97, 0.002) + V((0, 0, top_z - 0.003)), at(0.97, 0.005) + V((0, 0, top_z)), at(0.97, 0.009) + V((0, 0, top_z - 0.002))]
    for t in (0.35, 0.7, 1.0):
      q = at(1.0, 0.009 + (length * 0.8 + spread) * t)
      g = ground(q)
      drop = top_z - 0.002 - (high + length * 0.35) * t
      floor_ = (g if g is not None else drop) + b.thick_ + 0.004
      row.append(V((q.x, q.y, max(drop, floor_) if g is not None and g > b.sh - 0.13 else drop)))
    rows.append([tuple(p) for p in base.spline(row, 3)])
  m = len(rows[0])
  verts = [p for r in rows for p in r]
  o = base.solid('Collar', verts, [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n) for j in range(m - 1)], fix=False)
  s = o.modifiers.new('Soft', 'SMOOTH')
  s.factor, s.iterations = 0.5, 3
  s = o.modifiers.new('Thick', 'SOLIDIFY')
  s.thickness, s.offset = thick, 0
  s = o.modifiers.new('Round', 'BEVEL')
  s.width, s.segments, s.angle_limit = thick * 0.42, 2, 1.0
  base.apply(o)
  base.outward(o.data)
  base.smooth(o, 60)
  return [_mat(o, mat)]


def _cuffs(b, mat, wide=0.022, more=0.0045):
  """A band round the end of each sleeve."""
  out = []
  for p, q, r in b.arms:
    way, end = (r - q).normalized(), q.lerp(r, 0.90)
    rad = []
    side = way.orthogonal().normalized()
    for i in range(12):
      a = 2 * math.pi * i / 12
      d = side * math.cos(a) + way.cross(side) * math.sin(a)
      c = end - way * wide * 0.7
      hit = b.sleeves.ray_cast(c, d, 0.08)
      if hit[0]:
        rad.append((hit[0] - c).length)
    if not rad:
      continue
    k = max(rad) + more * 0.4
    out.append(tube([end - way * wide, end - way * wide * 0.85, end - way * wide * 0.5, end + way * 0.0005, end + way * 0.003], [k - 0.004, k + more * 0.5, k + more * 0.7, k + more * 0.45, k - 0.004], curve=False, caps='flat', sides=36, mat=mat))
    base.smooth(out[-1], 60)
    _hollow(out[-1])
    _sleeve(out[-1])
  return out


def _hollow(o):
  """The flat end towards the hand is not a lid."""
  bm = bmesh.new()
  bm.from_mesh(o.data)
  bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 8], context='FACES')
  bm.to_mesh(o.data)
  bm.free()


def _band(b, mat, low, high, gone=None, more=0.004):
  """The knitted band at the hem: the cloth once more, a little wider."""
  def g(p):
    return p.z > high or p.z < low
  verts, faces, n = [], [], 120
  for t in (0, 0.12, 0.5, 0.88, 1):
    z = low + (high - low) * t
    for i in range(n):
      a = 2 * math.pi * i / n
      d = V((math.sin(a), -math.cos(a), 0))
      hit = b.outer.ray_cast(V((0, 0, z)), d)  # from within, or it would go round the arms too
      p = hit[0] if hit[0] else d * 0.1 + V((0, 0, z))
      verts.append(p + d * (b.thick_ - 0.002 + (more if 0 < t < 1 else 0)))
      verts[-1].z = z
  open_ = lambda i: gone and gone(verts[2 * n + i])
  for j in range(4):
    for i in range(n):
      k = (i + 1) % n
      if not open_(i) and not open_(k):
        faces.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
  o = base.solid('Band', verts, faces, fix=False)
  bm = bmesh.new()
  bm.from_mesh(o.data)
  bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
  bm.to_mesh(o.data)
  bm.free()
  s = o.modifiers.new('Thick', 'SOLIDIFY')
  s.thickness, s.offset = 0.003, -1
  base.apply(o)
  base.outward(o.data)
  base.smooth(o, 60)
  return [_mat(o, mat)]


def _edge(b, half, z0, z1, r, mat, inward=0.0, steps=26):
  """A line along both edges of the open front: the teeth of a zip, a piping."""
  out = []
  for s in (-1, 1):
    pts = []
    for i in range(steps + 1):
      z = z0 + (z1 - z0) * i / steps
      p, n = _front(b, s * (half(z) + 0.0025), z)
      if p is not None:
        pts.append(p + n * b.thick_ * 0.5 + V((-s * (0.0025 + inward), 0, 0)))
    if len(pts) > 3:
      out.append(tube(pts, r, curve=False, sides=8, mat=mat))
  return out


def dress(being, A, kind, color, mat=None):
  """Makes one piece of clothing for a person and gives back its parts, in the space of the figure."""
  b = _Body(being, A)
  u, hip, sh, th, sw = b.u, b.hip, b.sh, b.thick, b.sw
  dark = shade(color, 0.72)
  out, legs = [], False
  chest = (hip + sh) / 2 + 0.03
  metal = make('steel')
  knee = b.legs[0][1].z if not b.sits else hip * 0.5
  if kind in ('jacket', 'cardigan', 'blazer', 'coat', 'vest'):
    M = make(mat or {'cardigan': 'knit', 'blazer': 'wool', 'coat': 'wool', 'vest': 'wool'}.get(kind, 'fabric'), color)
    D = make(mat or ('knit' if kind in ('jacket', 'cardigan') else 'wool'), dark)
    hem = {'jacket': hip - 0.040, 'cardigan': hip - 0.055, 'blazer': hip - 0.070, 'coat': min(hip - 0.10, knee + (hip - knee) * 0.12), 'vest': hip - 0.042}[kind]
    if b.sits:
      hem = hip - 0.015 if kind != 'coat' else hip - 0.28
    low = max(hem, hip - 0.045)
    deep = {'jacket': hip - 0.02, 'cardigan': chest - 0.045, 'blazer': chest - 0.055, 'coat': chest - 0.035, 'vest': chest - 0.03}[kind]  # down to here the front is open
    wide, foot = {'jacket': (0.040, 0.013), 'cardigan': (0.044, 0.0012), 'blazer': (0.050, 0.0012), 'coat': (0.046, 0.0012), 'vest': (0.046, 0.0012)}[kind]
    if kind == 'jacket':
      half = lambda z: foot + (wide - foot) * _smooth((z - hip) / (sh - 0.02 - hip)) ** 1.0
    else:
      # Closed below by its buttons, a V above, and the skirts part a little under the last button.
      half = lambda z: foot + (wide - foot) * clamp((z - deep) / (sh - 0.02 - deep)) ** 0.85 + (0.035 * _smooth((low + 0.015 - z) / 0.10) if kind != 'cardigan' else 0)
    gone = lambda p: p.y < 0.01 and abs(p.x) < half(p.z)
    out += _shell(b, kind.title(), M, hem, gone, sleeves=None if kind == 'vest' else 'long', gap=0.008 if kind != 'coat' else 0.010, loose=0.003, flare=0.022 if kind == 'coat' else 0, thick=0.006 if kind != 'coat' else 0.007)
    if kind == 'jacket':
      out += _collar(b, M, half(sh - 0.02))
      out += _cuffs(b, D)
      out += _band(b, D, hem - 0.002, hem + 0.024, gone)
      out += _edge(b, half, hem + 0.002, sh - 0.035, 0.0022, metal)
      p, n = _front(b, half(hem + 0.05) + 0.003, hem + 0.05)
      if p is not None:
        out.append(loft([(p.x - 0.004, p.y - 0.010, p.z + 0.004, 0.003, 0.002), (p.x - 0.004, p.y - 0.012, p.z - 0.014, 0.0035, 0.002)], mat=metal))
      for s in (-1, 1):
        # Slanted pockets with a welt, and a flap on the chest.
        c, z = s * sw * 0.52 * th, hip + 0.034
        out.append(_patch(b, lambda i, j, s=s, c=c, z=z: (c + s * ((j - 0.5) * -0.022 + (i - 0.5) * 0.011), z + (j - 0.5) * 0.050 + (i - 0.5) * 0.004), D, 0.004, n=6))
        cx, cz = s * (half(chest + 0.02) + 0.036), chest + 0.014
        out.append(_patch(b, lambda i, j, cx=cx, cz=cz: (cx + (i - 0.5) * 0.040, cz + (j - 0.5) * 0.018 + 0.006 * (abs(i - 0.5) * 2) * (1 - j)), M, 0.0045, n=12, m=8, round_=0.22))
        out += _button(b, cx, cz - 0.001, 0.0032, metal)
    else:
      B = make('glossy plastic', shade(color, 0.42) if kind != 'cardigan' else '#d8c7a4')
      n = {'cardigan': 4, 'blazer': 2, 'coat': 4, 'vest': 4}[kind]
      z0, z1 = low + (0.030 if kind != 'coat' else 0.01), deep - 0.010
      r = 0.0062 if kind != 'coat' else 0.0085
      for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1)
        out += _button(b, 0.013 if kind != 'coat' else 0.016, z, r, B)
        if kind == 'coat':
          out += _button(b, -0.034, z, r, B)
      if kind in ('blazer', 'coat'):
        T = M
        out += _collar(b, T, half(sh - 0.022), high=0.016, leaf=0.020, point=0.004)
        zt, L = sh - 0.030, (0.052 if kind == 'blazer' else 0.060)
        for s in (-1, 1):
          def lapel(i, j, s=s):
            z = deep + 0.004 + (zt - deep - 0.004) * j
            # Widest at two thirds of its height, with the notch above.
            w = L * (min(1, j / 0.72) ** 0.85 if j < 0.72 else 1 - 0.42 * (j - 0.72) / 0.28)
            tip = 0.010 * i * _smooth((j - 0.35) / 0.37) * (1 if j < 0.8 else 0.2)
            return s * (half(z) - 0.002 + max(0.003, w) * i), z + tip
          out.append(_patch(b, lapel, T, 0.0055, n=14, m=26, round_=0.10))
        z = hip + 0.016
        for s in (-1, 1):
          c = s * sw * 0.50 * th
          out.append(_patch(b, lambda i, j, c=c, z=z: (c + (i - 0.5) * 0.052, z + (j - 0.5) * 0.020), M, 0.005, n=14, m=8, round_=0.2))
        if kind == 'blazer':
          c = sw * 0.52
          out.append(_patch(b, lambda i, j: (c + (i - 0.5) * 0.034, chest + 0.006 + (j - 0.5) * 0.008 + i * 0.003), D, 0.003, n=10, m=5))
          out.append(_patch(b, lambda i, j: (c + (i - 0.5) * 0.026, chest + 0.010 + j * (0.010 + 0.006 * math.sin(i * 9)) + i * 0.003), make('satin', '#f4f1ea'), 0.0025, n=12, m=6))
      if kind == 'cardigan':
        out += _cuffs(b, D, 0.026)
        out += _band(b, D, hem - 0.002, hem + 0.026)
      if kind == 'vest':
        for s in (-1, 1):
          c = s * sw * 0.50 * th
          out.append(_patch(b, lambda i, j, c=c, s=s: (c + (i - 0.5) * 0.042, hip + 0.022 + (j - 0.5) * 0.009 + s * i * 0.004), D, 0.003, n=10, m=5))
  elif kind == 'hoodie':
    M, D = make(mat or 'cotton', color), make(mat or 'knit', shade(color, 0.85))
    hem = hip - 0.040 if not b.sits else hip - 0.010
    out += _shell(b, 'Hoodie', M, hem, None, gap=0.009, loose=0.006, thick=0.006, neck=(1.10, 1.06))
    out += _cuffs(b, D)
    out += _band(b, D, hem - 0.002, hem + 0.024)
    out += _hood(b, M)
    z = hip + 0.036
    out.append(_patch(b, lambda i, j: ((i - 0.5) * 2 * (0.066 - 0.022 * _smooth((j - 0.25) / 0.75)) * th * sw / 0.12, z + (j - 0.5) * 0.060), M, 0.007, n=26, m=18, round_=0.10))
    for s in (-1, 1):
      pts = []
      for i in range(9):
        q, n = _front(b, s * (0.020 + 0.002 * math.sin(i * 0.7)), sh - 0.045 - i * 0.0085)
        if q is not None:
          pts.append(q + n * (b.thick_ + 0.002 + (0.008 if i == 0 else 0)))
      if len(pts) > 3:
        out += [tube(pts, 0.0023, sides=8, mat='#eeeae0'), tube([pts[-1], pts[-1] + V((0, -0.0005, -0.010))], 0.0031, curve=False, sides=10, mat=metal)]
  elif kind in ('dress', 'skirt'):
    M = make(mat or 'cotton', color)
    hem = hip * 0.52 if not b.sits else hip - 0.28
    out += _shell(b, kind.title(), M, hem, None, sleeves=None, top=kind == 'dress', gap=0.007, flare=0.052, thick=0.005, pleats=16, neck=(1.35, 1.16))
    z = hip + 0.040 if kind == 'dress' else hip + 0.010
    out += _band(b, make(mat or 'satin', dark), z - 0.009, z + 0.009, more=0.003)
    if kind == 'dress':
      for s in (-1, 1):  # a bow in front
        p = _front(b, 0, z)[0] or V((0, -0.066 * th - 0.012, z))
        o = loft([(s * 0.002, 0, 0, 0.003, 0.004), (s * 0.016, 0, 0.003, 0.005, 0.012), (s * 0.027, 0, 0.004, 0.003, 0.011)], mat=make(mat or 'satin', dark), square=0.4)
        o.location = p + V((0, -0.012, 0))
        out.append(base.apply(o))
      out.append(sphere((0.006, 0.005, 0.007), at=p + V((0, -0.014, 0)), detail=3, mat=make(mat or 'satin', dark)))
  elif kind == 'apron':
    out += _apron(b, make(mat or 'canvas', color), make(mat or 'canvas', dark))
  elif kind == 'tie':
    skin = b.tree(('Shirt',))
    M, top, end = make(mat or 'satin', color), sh - 0.014, max(hip + 0.012, chest - 0.115)
    def at(i, j):
      # From the point below up to the knot: narrow at the top, widest near the end.
      z = end + (top - 0.012 - end) * j
      w = 0.0085 + 0.0105 * (1 - j) ** 0.8
      return (i - 0.5) * 2 * w, z - (0.016 * (1 - abs(i - 0.5) * 2) * (1 - _smooth(j / 0.12)))
    b.thick_ = 0.0
    out.append(_patch(b, at, M, 0.006, tree=skin, n=10, m=30, round_=0.25))
    p, n = _front(b, 0, top - 0.010, skin)
    knot = loft([(0, 0, -0.012, 0.0075, 0.007), (0, 0, 0.0, 0.0115, 0.0095), (0, 0, 0.008, 0.0125, 0.009)], mat=M, square=0.3)
    knot.location = p + V((0, -0.005, 0.002))
    out.append(base.apply(knot))
  elif kind == 'boots':
    out += _boots(b, make(mat or 'leather', color, scale=0.5), make('rubber', shade(color, 0.35)), dark)
    legs = True
    for o in [x for x in base.tree(being) if x.name.startswith(('Shoe', 'Sole'))]:
      combine.remove([o])
  if kind in ('jacket', 'cardigan', 'blazer', 'coat', 'hoodie'):
    _unseen(b)
  elif kind in ('dress', 'vest'):
    _unseen(b, False)
  o = combine.join(out, name=kind.title())
  o['bob_cloth'] = 'legs' if legs else kind
  from mathutils import Matrix
  o.data.transform(o.matrix_basis)
  o.matrix_basis = Matrix.Identity(4)
  o.data.transform(Matrix.Diagonal((u, u, u, 1)))
  o.data.update()
  return o


def _unseen(b, arms=True):
  """Takes away what the sleeves and flanks cover of the shirt: its skin is one with the arms and would come out under a raised one."""
  o = next((x for x in base.meshes(b.being) if x.name.startswith('Shirt')), None)
  if o is None:
    return
  m, u = b.back @ base.world(o), b.u
  bm = bmesh.new()
  bm.from_mesh(o.data)
  def hidden(p):
    if abs(p.x) > 0.075 and b.hip + 0.01 < p.z < (b.sh - 0.03 if arms else b.arms[0][0].z - 0.10) and abs(p.x) < b.arms[0][0].x + 0.03:
      return True
    for a, e, h in b.arms if arms else ():
      if (p.x > 0) == (a.x > 0) and abs(p.x) > abs(a.x) - 0.01 and p.z < a.z + 0.2:
        d = h - e
        if (p - e).dot(d) / d.dot(d) < 0.55:
          return p.z < b.sh - 0.03 or abs(p.x) > abs(a.x) + 0.02
    return False
  bmesh.ops.delete(bm, geom=[f for f in bm.faces if hidden(m @ f.calc_center_median() / u)], context='FACES')
  bm.to_mesh(o.data)
  bm.free()


def _hood(b, mat):
  """A hood that lies on the back: a soft roll around the neck, wide and deep behind."""
  nx, ny = b.a['neck_r'] / b.u * 1.12, b.a['neck_r'] / b.u * 1.06
  chin = b.a['head'].z / b.u - b.a['head_r'] / b.u / 0.95
  room = max(0.012, chin - b.sh)
  pts, rad, n = [], [], 40
  for i in range(n):
    a = 2 * math.pi * i / n
    back = _smooth((1 - math.cos(a)) / 2)
    d = V((math.sin(a), -math.cos(a), 0))
    r = 0.0095 + 0.013 * back
    x = V((d.x * (nx + 0.006 + 0.010 * back), 0.002 + d.y * (ny + 0.004 + 0.016 * back), 0))
    hit = b.outer.ray_cast(V((x.x, x.y, 2)), V((0, 0, -1)))
    z = hit[0].z if hit[0] and hit[0].z > b.sh - 0.09 else b.sh - 0.05
    pts.append(V((x.x, x.y, min(z + r * 0.75, b.sh + room * 0.7))))
    rad.append(r)
  out = [tube(pts, rad, closed=True, curve=False, sides=20, mat=mat)]
  # The bag behind, resting on the back.
  y0 = _front(b, 0, b.sh - 0.07, way=1)[0]
  y0 = y0.y if y0 is not None else 0.08
  bag = loft([(0, y0 - 0.012, b.sh + 0.004, 0.056, 0.020), (0, y0 + 0.006, b.sh - 0.022, 0.066, 0.026), (0, y0 + 0.008, b.sh - 0.060, 0.046, 0.021), (0, y0 + 0.002, b.sh - 0.088, 0.016, 0.010)], mat=mat, sides=36)
  s = bag.modifiers.new('Fold', 'SUBSURF')
  s.levels = 1
  base.apply(bag)
  base.smooth(bag, 180)
  return out + [bag]


def _apron(b, mat, dark):
  """Bib, skirt, ties: the front of a shell that is open behind."""
  hip, sh, sw, th = b.hip, b.sh, b.sw, b.thick
  waist, top = hip + 0.03, sh - 0.075
  hem = hip * 0.55 if not b.sits else hip - 0.15
  def gone(p):
    if p.z > top:
      return True
    if p.z > waist:
      t = (p.z - waist) / (top - waist)
      return p.y > 0 or abs(p.x) > 0.055 * th + (0.03 * (1 - t) ** 3)
    return p.y > 0.018
  out = _shell(b, 'Apron', mat, hem, gone, sleeves=None, gap=0.006, thick=0.004, flare=0.012, rim=0.0035)
  under = b.tree(('Shirt',))
  ring = []
  for i in range(72):  # the string round the waist
    a = 2 * math.pi * i / 72
    d = V((math.sin(a), -math.cos(a), 0))
    hit = under.ray_cast(V((0, 0, waist)), d)
    ring.append((hit[0] or d * 0.1) + d * (0.012 if d.y < 0.1 else 0.004))
    ring[-1].z = waist
  out.append(tube(ring, 0.0045, closed=True, curve=False, sides=10, mat=dark))
  y = max(p.y for p in ring) + 0.004
  for s in (-1, 1):  # the bow behind
    out.append(tube([(0, y, waist), (s * 0.020, y + 0.006, waist + 0.014), (s * 0.036, y + 0.004, waist + 0.002), (s * 0.018, y + 0.006, waist - 0.006), (0, y, waist)], 0.0036, sides=10, mat=dark))
    out.append(tube([(0, y, waist), (s * 0.010, y + 0.006, waist - 0.03), (s * 0.016, y + 0.006, waist - 0.065)], 0.0036, sides=10, mat=dark))
  nr = b.a['neck_r'] / b.u
  shirt = b.tree(('Shirt',))
  for s in (-1, 1):  # up over the shoulders and behind the neck
    pts = []
    for i in range(9):
      t = i / 8
      x, z = s * (0.050 * th + (nr * 1.12 - 0.050 * th) * t), top - 0.004 + (sh - 0.018 - top) * t
      p = _front(b, x, z, shirt)[0]
      if p is not None:
        pts.append(p + V((0, -0.006, 0.003 * t)))
    for a in (110, 140, 180):
      q = V((s * math.sin(math.radians(a)) * nr * 1.16, -math.cos(math.radians(a)) * nr * 1.16, 0))
      hit = shirt.ray_cast(V((q.x, q.y, 2)), V((0, 0, -1)))[0]
      pts.append(V((q.x, q.y, max(hit.z if hit and hit.z < sh + 0.01 else 0, sh - 0.016) + 0.004)))
    out.append(tube(pts, 0.0042, sides=10, mat=dark))
  z = hip - 0.040 if not b.sits else hip + 0.0
  if not b.sits:
    out.append(_patch(b, lambda i, j: ((i - 0.5) * 0.100, z + (j - 0.5) * 0.050), mat, 0.006, n=24, m=14, round_=0.10))
    out.append(_patch(b, lambda i, j: ((i - 0.5) * 0.102, z + 0.021 + j * 0.008), dark, 0.0085, n=24, m=4, round_=0.2))
  return out


def _boots(b, mat, sole, dark):
  out = []
  th = b.thick
  for p, k, f in b.legs:
    y, x, z0 = f.y, f.x, f.z - 0.052
    r = 0.047 * th
    way = (k - f)
    top = f + way * min(0.62, 0.115 / max(way.length, 1e-6))
    c = V((x, y + 0.002, z0 + 0.040))
    out.append(tube([c, c.lerp(top, 0.35), c.lerp(top, 0.8), top], [r * 0.80, r * 0.86, r * 0.98, r * 1.04], sides=36, steps=5, caps='flat', mat=mat))
    out.append(tube([top - way.normalized() * 0.012, top + way.normalized() * 0.002], r * 1.07, curve=False, caps='flat', sides=36, mat=make('leather', dark, scale=0.5)))
    foot = loft([(x, y + 0.036 * th, z0 + 0.034, 0.030 * th, 0.030), (x, y + 0.002, z0 + 0.038, 0.035 * th, 0.034), (x, y - 0.045 * th, z0 + 0.028, 0.038 * th, 0.026), (x, y - 0.084 * th, z0 + 0.023, 0.030 * th, 0.020)], square=0.18, mat=mat)
    for v in foot.data.vertices:
      v.co.z = max(v.co.z, z0 + 0.006)
    out.append(foot)
    out.append(loft([(x, y + 0.040 * th, z0 + 0.0075, 0.034 * th, 0.0085), (x, y - 0.045 * th, z0 + 0.0075, 0.041 * th, 0.0085), (x, y - 0.092 * th, z0 + 0.0075, 0.031 * th, 0.0085)], square=0.5, mat=sole))
    for i in range(4):  # laces over the instep
      t = i / 3
      z, yy = z0 + 0.058 + 0.030 * t, y - r * 0.92 - 0.012 * (1 - t) ** 2
      out.append(tube([(x - 0.013, yy + 0.008, z), (x, yy - 0.002, z + 0.002), (x + 0.013, yy + 0.008, z)], 0.0026, sides=8, mat='#e9e2d0'))
  for i, o in enumerate(out):
    # The left one stays on the left, or it would hang on the other leg when they part.
    side = 1 if i < len(out) / 2 else -1
    for v in o.data.vertices:
      v.co.x = side * max(0.0015, v.co.x * side)
  return out


def _middle(v, arms):
  best = None
  for _, p, q, r in arms:
    for x, y in ((p, q), (q, r)):
      d = y - x
      c = x + d * clamp((v - x).dot(d) / max(d.dot(d), 1e-12))
      if best is None or (c - v).length < best[0]:
        best = ((c - v).length, c)
  return best[1]


def weights(being, m_, vs, names, share, kind):
  """How much each bone pulls at each point of the clothes: as at the place of the body under it, and over the legs softly from one to the other."""
  import numpy as np
  from .beings import ANCHORS
  A = ANCHORS[being.get('bob_key', being.name)]
  a, u, back = A['points'], A['size'], base.world(being).inverted()
  if kind == 'legs':
    return share(vs + np.sign(vs[:, :1]) * np.array((0.03 * u, 0, 0)), True)
  verts, faces, low = [], [], []
  for o in base.meshes(being):
    if o.name.startswith(('Shirt', 'Arm', 'Trousers')) and not o.get('bob_cloth'):
      m, n = back @ base.world(o), len(verts)
      verts += [m @ v.co for v in o.data.vertices]
      faces += [[n + i for i in p.vertices] for p in o.data.polygons]
      low += [o.name.startswith('Trousers')] * len(o.data.polygons)
  tree = BVHTree.FromPolygons(verts, faces)
  at, down = np.array(vs), np.zeros(len(vs), bool)
  for i, v in enumerate(vs):
    hit, _, f, _ = tree.find_nearest(V(v))
    if hit:
      at[i], down[i] = hit, low[f]
  sleeve = np.zeros(len(vs), bool)
  mark = m_.data.attributes.get('bob_sleeve')
  if mark:
    # A sleeve asks the middle of the arm, not the nearest skin, which under the arm is the flank.
    got = np.empty(len(vs), np.float32)
    mark.data.foreach_get('value', got)
    sleeve = got > 0.5
    for i in np.nonzero(sleeve)[0]:
      at[i], down[i] = _middle(V(vs[i]), a['arms']), False
  k = share(at, False)
  # The flank below the armpit belongs to the chest, however close an arm hangs to it.
  mid = at * np.array((0.0, 1.0, 1.0))
  t = np.clip((at[:, 2] - (a['arms'][0][1].z - 0.10 * u)) / (0.07 * u), 0, 1)
  t = np.where(sleeve, 1, t * t * (3 - 2 * t))[:, None]
  k = k * t + share(mid, False) * (1 - t)
  hip = a['hip'].z
  if any(n.startswith('leg') for n in names):
    if kind != 'tie':
      # A skirt is one piece: between the legs it goes half with each.
      t = np.clip((hip + 0.01 * u - vs[:, 2]) / (0.08 * u), 0, 1) if a['legs'][0][2].z < hip * 0.8 else np.clip(-vs[:, 1] / (0.12 * u), 0, 1) * (vs[:, 2] < hip + 0.08 * u)
      t = t * t * (3 - 2 * t)
      s = np.clip(vs[:, 0] / (0.075 * u) * 0.5 + 0.5, 0, 1)
      s = s * s * (3 - 2 * s)
      arm = [i for i, n in enumerate(names) if n.startswith('arm')]
      t = t * (1 - np.minimum(1, k[:, arm].sum(axis=1) * 2))
      k *= (1 - t)[:, None]
      k[:, names.index('leg left upper')] += t * s
      k[:, names.index('leg right upper')] += t * (1 - s)
    elif down.any():
      k[down] = share(at[down], True)
  return k
