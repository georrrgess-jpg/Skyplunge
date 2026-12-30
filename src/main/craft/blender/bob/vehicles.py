"""Vehicles: cars from the mini to the bus, bicycles, a motorbike. A body is a skin drawn through sections; lamps, windows and gaps are laid
onto it with rays, since that is quicker and cleaner than cutting each of them out."""
import math

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import base, combine
from .base import finish, solid
from .materials import make
from .solids import box, capsule, cylinder, lathe, loft, sphere, text, torus, tube
from .things import wheel

# All in metres, y counted from the nose. lines: shoulder = where the side turns into the bonnet, top = the middle of bonnet and boot,
# wide = share of the full width. cabin: foot and upper edge of the windscreen, upper edge and foot of the rear window.
# glass: half width of the cabin at its foot and at the edge of the roof. posts: where a pillar parts the side windows.
CARS = {
  'sedan': dict(size=(4.75, 1.84, 1.43), base=2.84, r=0.345, low=0.165, axle=0.88, belt=0.90, cabin=(1.50, 2.30, 3.52, 4.32), glass=(0.82, 0.60), posts=(2.62,), arch=0.372,
                shoulder=[(0, 0.70), (0.5, 0.80), (0.9, 0.845), (1.6, 0.885), (2.7, 0.91), (3.7, 0.94), (4.4, 0.945), (4.75, 0.92)], top=[(0, 0.73), (0.5, 0.86), (1.0, 0.92), (1.6, 0.965), (4.0, 0.99), (4.45, 1.0), (4.75, 0.97)],
                wide=[(0, 0.90), (0.5, 0.97), (0.9, 1.0), (2.4, 0.985), (3.7, 1.0), (4.3, 0.97), (4.75, 0.90)]),
  'sport': dict(size=(4.46, 1.98, 1.22), base=2.62, r=0.355, low=0.115, axle=0.93, belt=0.76, cabin=(1.55, 2.40, 3.02, 4.30), glass=(0.785, 0.55), sleek=True, posts=(2.86,), arch=0.375,
                shoulder=[(0, 0.56), (0.45, 0.72), (0.93, 0.80), (1.6, 0.765), (2.4, 0.765), (3.1, 0.84), (3.55, 0.88), (4.1, 0.86), (4.46, 0.82)], top=[(0, 0.57), (0.45, 0.67), (1.0, 0.75), (1.7, 0.83), (3.0, 0.86), (4.1, 0.89), (4.46, 0.86)],
                wide=[(0, 0.90), (0.5, 0.955), (0.93, 0.965), (1.7, 0.90), (2.3, 0.89), (2.9, 0.955), (3.55, 1.0), (4.1, 0.975), (4.46, 0.91)]),
  'hatchback': dict(size=(4.1, 1.78, 1.47), base=2.6, r=0.335, low=0.165, axle=0.80, belt=0.91, cabin=(1.16, 2.0, 3.50, 3.98), glass=(0.80, 0.62), posts=(2.28, 3.10), arch=0.362,
                    shoulder=[(0, 0.72), (0.45, 0.82), (0.8, 0.865), (1.5, 0.90), (3.0, 0.945), (4.1, 0.96)], top=[(0, 0.75), (0.45, 0.89), (0.9, 0.955), (1.4, 0.99), (4.1, 0.99)],
                    wide=[(0, 0.90), (0.45, 0.97), (0.8, 1.0), (2.1, 0.985), (3.4, 1.0), (4.1, 0.93)]),
  'suv': dict(size=(4.66, 1.92, 1.69), base=2.76, r=0.395, low=0.235, axle=0.87, belt=1.07, cabin=(1.28, 2.05, 4.10, 4.56), glass=(0.86, 0.69), posts=(2.42, 3.42), arch=0.43, clad=True,
              shoulder=[(0, 0.90), (0.45, 0.99), (0.87, 1.025), (1.6, 1.06), (3.0, 1.09), (4.66, 1.10)], top=[(0, 0.93), (0.45, 1.06), (0.9, 1.11), (1.5, 1.14), (4.66, 1.13)],
              wide=[(0, 0.92), (0.45, 0.98), (0.87, 1.0), (2.3, 0.985), (3.6, 1.0), (4.66, 0.94)]),
  'mini': dict(size=(3.42, 1.62, 1.41), base=2.3, r=0.30, low=0.155, axle=0.60, belt=0.87, cabin=(0.92, 1.42, 2.88, 3.30), glass=(0.735, 0.585), posts=(1.98,), arch=0.325, retro=True,
               shoulder=[(0, 0.74), (0.35, 0.805), (0.7, 0.835), (1.5, 0.87), (3.42, 0.88)], top=[(0, 0.79), (0.35, 0.89), (0.8, 0.935), (3.42, 0.92)],
               wide=[(0, 0.92), (0.35, 0.98), (0.65, 1.0), (1.7, 0.985), (2.9, 1.0), (3.42, 0.93)]),
  'van': dict(size=(5.0, 1.95, 1.97), base=3.05, r=0.35, low=0.185, axle=0.90, belt=1.04, cabin=(0.76, 1.62, 4.80, 4.94), glass=(0.905, 0.80), posts=(2.02, 3.40), arch=0.38,
              shoulder=[(0, 0.80), (0.4, 0.92), (0.9, 1.01), (1.6, 1.05), (5.0, 1.05)], top=[(0, 0.83), (0.4, 1.0), (0.8, 1.09), (1.6, 1.1), (5.0, 1.1)],
              wide=[(0, 0.91), (0.4, 0.97), (0.9, 1.0), (4.0, 1.0), (5.0, 0.965)]),
  'pickup': dict(size=(5.35, 1.94, 1.82), base=3.3, r=0.40, low=0.26, axle=0.92, belt=1.12, cabin=(1.42, 2.12, 3.18, 3.36), glass=(0.86, 0.70), posts=(2.52,), arch=0.44, clad=True, bed=(3.52, 5.26),
                 shoulder=[(0, 0.96), (0.45, 1.05), (0.92, 1.08), (1.6, 1.12), (5.35, 1.14)], top=[(0, 0.99), (0.45, 1.12), (0.9, 1.165), (1.5, 1.19), (3.2, 1.16), (5.35, 1.155)],
                 wide=[(0, 0.93), (0.45, 0.985), (0.92, 1.0), (4.2, 1.0), (5.35, 0.97)]),
  'bus': dict(size=(10.8, 2.5, 3.05), base=5.7, r=0.48, low=0.30, axle=2.55, belt=1.18, cabin=(0.10, 0.42, 10.55, 10.70), glass=(1.215, 1.13), posts=(1.75, 3.2, 4.65, 6.1, 7.55, 9.0), arch=0.53,
              shoulder=[(0, 1.16), (0.5, 1.19), (10.8, 1.19)], top=[(0, 1.18), (0.5, 1.22), (10.8, 1.22)], wide=[(0, 0.97), (0.5, 1.0), (10.3, 1.0), (10.8, 0.975)]),
}
RAYS = {'front': (1, 1), 'back': (1, -1), 'right': (0, -1), 'left': (0, 1), 'top': (2, -1)}


def _line(points, steps=10):
  """A smooth curve y → value through a few points."""
  p = np.array(base.spline(points, steps))
  return lambda y: np.interp(y, p[:, 0], p[:, 1])


def _soft(poly, r=0.03, step=0.05):
  """An outline with round corners and points close enough to follow a bent skin. r: one radius or one per corner."""
  n, out = len(poly), []
  P = [Vector(p) for p in poly]
  for i, p in enumerate(P):
    a, b = P[i - 1] - p, P[(i + 1) % n] - p
    q = r[i] if isinstance(r, (list, tuple)) else r
    u, v = p + a.normalized() * min(q, a.length * 0.48), p + b.normalized() * min(q, b.length * 0.48)
    out += [u * (1 - t) ** 2 + p * 2 * t * (1 - t) + v * t * t for t in (0, 0.25, 0.5, 0.75, 1)] if q else [p]
  full, step = [], max(step, sum((b - a).length for a, b in zip(out, out[1:] + out[:1])) / 70)
  for a, b in zip(out, out[1:] + out[:1]):
    k = max(1, math.ceil((b - a).length / step))
    full += [a.lerp(b, i / k) for i in range(k)]
  return full


def _between(poly, a, b):
  """What of a convex outline lies between two values of its first number."""
  for lim, sign in ((a, 1), (b, -1)):
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
      dp, dq = (p[0] - lim) * sign, (q[0] - lim) * sign
      if dp >= 0:
        out.append(p)
      if dp * dq < 0:
        t = dp / (dp - dq)
        out.append((lim, p[1] + (q[1] - p[1]) * t))
    poly = out
  return poly


class Skin:
  """Collects the many small pieces of a vehicle in one mesh; an object for each would take far longer."""
  def __init__(self, tree=None):
    self.tree, self.v, self.f, self.m, self.mats = tree, [], [], [], []

  def add(self, verts, faces, mat):
    n = len(self.v)
    if mat not in self.mats:
      self.mats.append(mat)
    self.v += verts
    self.f += [tuple(n + i for i in f) for f in faces]
    self.m += [self.mats.index(mat)] * len(faces)

  def at(self, way, a, b, lift=0.0):
    """The point of the skin that is seen from that side at (a, b), and its normal."""
    axis, sign = RAYS[way]
    o = [a, b]
    o.insert(axis, -sign * 20.0)
    d = Vector([sign if i == axis else 0 for i in range(3)])
    p, n, *_ = self.tree.ray_cast(Vector(o), d)
    if p is None:
      # Beside the body: the nearest place on it, seen from just before its end.
      o[axis] = -sign * (abs(self.reach[axis]))
      p, n, *_ = self.tree.find_nearest(Vector(o))
    if n.dot(d) > 0:
      n = -n
    return p + n * lift, n

  def patch(self, way, outline, mat, lift=0.003, sink=0.012, rings=None, dome=0.0):
    """A piece with this outline laid onto the skin, its edge let into it. dome: how much further its middle stands out."""
    c = sum((Vector(p) for p in outline), Vector((0, 0))) / len(outline)
    rings = rings or round(base.clamp(min(max(p[i] for p in outline) - min(p[i] for p in outline) for i in (0, 1)) / 0.10, 2, 6))
    n, vs, fs = len(outline), [], []
    hits = [self.at(way, *p) for p in outline]
    vs += [p - q * sink for p, q in hits] + [p + q * lift * 0.4 for p, q in hits]
    for k in range(rings):
      s = 0.985 if k == 0 else 1 - k / rings
      for p in outline:
        q = c + (Vector(p) - c) * s
        vs.append(self.at(way, *q, lift + dome * (1 - s * s))[0])
    vs.append(self.at(way, *c, lift + dome)[0])
    for k in range(rings + 1):
      fs += [(k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j) for j in range(n)]
    last = (rings + 1) * n
    fs += [(last + j, last + (j + 1) % n, len(vs) - 1) for j in range(n)] + [tuple(range(n))]
    self.add(vs, fs, mat)

  def seam(self, way, path, mat, width=0.006, lift=0.0012, sink=0.008, closed=False, step=0.05):
    """A strip along a path on the skin: gaps between panels, trim, wiper blades."""
    P = [Vector(p) for p in path]
    if step:
      full = []
      for a, b in zip(P, P[1:] + (P[:1] if closed else [])):
        k = max(1, math.ceil((b - a).length / step))
        full += [a.lerp(b, i / k) for i in range(k)]
      P = full + ([] if closed else [P[-1]])
    hits = [self.at(way, *p) for p in P]
    n, vs = len(P), []
    for i, (p, q) in enumerate(hits):
      a, b = (hits[i - 1][0], hits[(i + 1) % n][0]) if closed else (hits[max(0, i - 1)][0], hits[min(n - 1, i + 1)][0])
      side = (b - a).cross(q)
      side = (side.normalized() if side.length > 1e-9 else Vector((0, 0, 1))) * width / 2
      vs += [p - side - q * sink, p - side * 0.8 + q * lift, p + side * 0.8 + q * lift, p + side - q * sink]
    fs = [(i * 4 + j, i * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + j) for i in range(n if closed else n - 1) for j in range(4)]
    if not closed:
      fs += [(0, 1, 2, 3), tuple((n - 1) * 4 + j for j in range(4))]
    self.add(vs, fs, mat)

  def rod(self, a, b, r, mat, sides=6, r2=None):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
    w = d.cross(u)
    ring = [(u * math.cos(2 * math.pi * i / sides) + w * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
    self.add([a + p * r for p in ring] + [b + p * (r2 or r) for p in ring], [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)] + [tuple(range(sides)), tuple(range(sides, 2 * sides))], mat)

  def done(self, name, angle=40):
    o = solid(name, self.v, self.f)
    for m in self.mats:
      o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', self.m)
    return finish(o, edge=0, angle=angle)


def _carve(o, tool):
  """Takes the pockets out of the body. The quick way does for clean skins like these; the slow one only if it leaves a hole."""
  import bmesh
  import bpy
  whole = o.data.copy()
  quick = 'FLOAT' if bpy.app.version >= (5, 0) else 'FAST'
  for solver in (quick, 'EXACT'):
    o.data = whole.copy()
    m = o.modifiers.new('Cut', 'BOOLEAN')
    m.operation, m.solver, m.object = 'DIFFERENCE', solver, tool
    if solver == 'EXACT':
      m.material_mode = 'TRANSFER'
    base.apply(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    good = len(bm.faces) > 100 and all(e.is_manifold for e in bm.edges)
    bm.free()
    if good:
      break
  combine.remove(tool)


def _hull(K):
  """The lower body as rings of points from nose to tail, how many points a ring has, and which of them belong to the sill."""
  (L, W, _), low = K['size'], K['low']
  hw, retro, bus = W / 2, K.get('retro'), L > 8
  shoulder, top, wide = _line(K['shoulder']), _line(K['top']), _line(K['wide'])
  front, rear, a_r = K['axle'], K['axle'] + K['base'], K['arch']
  under = _line([(0, low + 0.06), (0.35, low), (L * 0.5, low), (L - 0.5, low + 0.02), (L, low + 0.12)])
  def section(y):
    w, b, s, t = hw * wide(y), under(y), shoulder(y), top(y)
    h = s - b
    half = [(0, b), (0.72 * w, b), (0.925 * w, b + 0.012), (0.955 * w, b + 0.10 * h), (0.972 * w, b + 0.17 * h), (0.982 * w, b + 0.42 * h), (0.986 * w, b + 0.64 * h), (1.0 * w, b + 0.735 * h), (0.988 * w, b + 0.83 * h), (0.955 * w, b + 0.945 * h), (0.89 * w, s), (0.70 * w, s + (t - s) * 0.52), (0.36 * w, s + (t - s) * 0.90), (0, t)]
    if bus:
      half = [(x if i < 4 or i > 9 else w * (0.985 + 0.015 * (i > 5)), z) for i, (x, z) in enumerate(half)]
    r = base.spline(half, 3)
    return [(x, z) for x, z in r] + [(-x, z) for x, z in r[-2:0:-1]]
  rf, rr = (0.10, 0.10) if not bus else (0.12, 0.12)
  rows = []
  def cap(y, sign, r):
    ring = section(y)
    w, zs = max(p[0] for p in ring), [p[1] for p in ring]
    c, h = (max(zs) + min(zs)) / 2, (max(zs) - min(zs)) / 2
    out = []
    for a in (18, 36, 54, 72, 86):
      d = r * (1 - math.cos(math.radians(a)))
      out.append([(x * (1 - d / w), y + sign * r * math.sin(math.radians(a)), c + (z - c) * (1 - d / h)) for x, z in ring])
    for k in (0.94, 0.87, 0.79, 0.70, 0.60, 0.50, 0.38, 0.25, 0.12):
      out.append([(x * k, y + sign * r, c + (z - c) * k) for x, _, z in out[4]])
    return out
  rows += cap(rf, -1, rf)[::-1]
  for y in np.linspace(rf, L - rr, 42 if not bus else 50):
    rows.append([(x, float(y), z) for x, z in section(y)])
  rows += cap(L - rr, 1, rr)
  n = len(rows[0])
  plan, lean, zn = (0.30, 0.55, 0.42) if not bus else (0.10, 0.0, 0.5)
  if L < 3.6 or K.get('clad') or K['size'][2] > 1.9 and not bus:
    plan, lean, zn = 0.20, 0.28, 0.55
  out = []
  for row in rows:
    for x, y, z in row:
      f, g, side = max(0, 1 - y / 1.1) ** 2, max(0, 1 - (L - y) / 0.8) ** 2, abs(x) / hw
      # The nose is round seen from above and leans back above the bumper; the tail likewise, but less.
      y2 = y + f * (plan * side ** 2.6 + lean * max(0, z - zn) ** 1.6 + 0.10 * max(0, 0.32 - z)) - g * (plan * 0.42 * side ** 2.6 + (0.16 if not bus else 0) * max(0, z - 0.62) ** 1.3 + 0.35 * max(0, low + 0.22 - z))
      for ax in (front, rear):  # the wings swell around the wheels
        d = math.hypot(y - ax, z - K['r']) - a_r
        x += math.copysign((0.016 if not bus else 0) * math.exp(-(d / 0.085) ** 2) * side ** 8, x) if abs(x) > 1e-6 else 0
      out.append((x, y2 - L / 2, z))
  return out, len(rows), n


def _cabin(K):
  """Glass house and roof in one skin: rings that rise from the waistline and close in the middle of the roof. Also gives back the
  curves that front, back and side follow, for the windows."""
  L, W, H = K['size']
  f0, f1, r1, r0 = [y - L / 2 for y in K['cabin']]
  w0, w1 = K['glass']
  z0, h, bus = K['belt'] - 0.05, H - K['belt'] + 0.05, L > 8
  tall = H > 1.9
  mid = (f1 + r1) / 2 + (0.12 if not tall else 0)
  lv = (0, 0.30, 0.60, 0.80, 0.90, 0.962, 0.9895, 0.9974, 0.9996, 1.0) if not tall else (0, 0.30, 0.62, 0.84, 0.925, 0.973, 0.9925, 0.9981, 0.9997, 1.0)
  go = (0, 0.33, 0.68, 0.915, 1.04)
  fy = [f0 + (f1 - f0) * g for g in go] + [f1 + (mid - f1) * k for k in (0.26, 0.60, 0.80, 0.92, 1)]
  # A rear window that sinks into the boot flattens out at its foot, a hatch bulges.
  steep = r0 - r1 < 0.7
  back = (0, 0.12, 0.42, 0.80, 1.04) if steep else (0, 0.38, 0.72, 0.93, 1.06)
  if K.get('sleek'):
    back = (0, 0.24, 0.55, 0.82, 1.02)
  ry = [r0 + (r1 - r0) * g for g in back] + [r1 + (mid - r1) * k for k in (0.26, 0.60, 0.80, 0.92, 1)]
  sx = [w0 + (w1 - w0) * g for g in (0, 0.20, 0.56, 0.86, 1.10)] + [w1 * k for k in (0.76, 0.40, 0.20, 0.08, 0.0)]
  rows = base.spline([(z0 + h * l, a, b, s) for l, a, b, s in zip(lv, fy, ry, sx)], 3)
  sag0, sag1 = (0.018, 0.045 if steep else 0.07) if not tall else (0.03, 0.01)
  vs, ns = [], 0
  for i, (z, a, b, s) in enumerate(rows[:-1]):
    l = (z - z0) / h
    a, b, s = min(a, mid - 0.004), max(b, mid + 0.004), max(s, 0.004)
    cy, hl = (a + b) / 2, (b - a) / 2
    rc = min(0.13 if not bus else 0.16, s * 0.6, hl * 0.6)
    quarter = [((s - rc) * k / 7, hl) for k in range(7)] + [(s - rc + rc * math.sin(math.radians(9 * k)), hl - rc + rc * math.cos(math.radians(9 * k))) for k in range(11)] + [(s, (hl - rc) * (1 - k / 7)) for k in range(1, 7)]
    ring = [(x, y) for x, y in quarter] + [(s, 0)] + [(x, -y) for x, y in quarter[::-1]] + [(-x, -y) for x, y in quarter[1:]] + [(-s, 0)] + [(-x, y) for x, y in quarter[:0:-1]]
    ns = len(ring)
    for x, y in ring:
      p = y / hl
      # Screens are bowed and the sides draw in a little to front and back.
      bow = (0.10 if not bus else 0.03) * (x / w0) ** 2 * abs(p) ** 3
      vs.append((x * (1 - (0.055 if not tall else 0.012) * abs(p) ** 2.2 - (0.05 if not tall else 0) * max(0, p) ** 3), cy + y - math.copysign(bow, y), z - (sag0 if y < 0 else sag1) * min(1, abs(cy + y - mid) / abs((f1 if y < 0 else r1) - mid)) ** 2 * p * p * base.clamp((l - 0.45) / 0.5)))
  m = len(rows) - 1
  fs = [(i * ns + j, i * ns + (j + 1) % ns, (i + 1) * ns + (j + 1) % ns, (i + 1) * ns + j) for i in range(m - 1) for j in range(ns)] + [tuple(range(ns))]
  vs.append((0, mid, H))
  fs += [((m - 1) * ns + j, (m - 1) * ns + (j + 1) % ns, len(vs) - 1) for j in range(ns)]
  R = np.array(rows)
  return vs, fs, (lambda z: float(np.interp(z, R[:, 0], R[:, 1]))), (lambda z: float(np.interp(z, R[:, 0], R[:, 2]))), (lambda z: float(np.interp(z, R[:, 0], R[:, 3])))


def car(kind='sedan', color='#b3141c', at=(0, 0, 0), rot=None, trim='gunmetal', on=0.0, spokes=5):
  """A whole car, its nose towards -y. kind: sedan, sport, hatchback, suv, mini, van, pickup, bus."""
  if kind not in CARS:
    raise ValueError(f'kind is one of {", ".join(CARS)}')
  K = CARS[kind]
  L, W, H = K['size']
  hw, r, low, retro, clad, bus, tall = W / 2, K['r'], K['low'], K.get('retro'), K.get('clad'), kind == 'bus', H > 1.9
  Y = lambda y: y - L / 2
  body, black, gloss = make('car paint', color), make('matte plastic', '#121314', rough=0.55), make('glossy black', '#07080a', rough=0.12)
  pane, chrome, dark = make('glossy black', '#0b1014', rough=0.03), make('chrome'), make(trim)
  white, red, glowred, amber = make('lamp', '#f4f8ff', glow=3.5), make('glossy plastic', '#8c0a10', glow=0.12), make('lamp', '#ff1a1a', glow=2.2), make('glossy plastic', '#e8780c')
  verts, m, n = _hull(K)
  faces, slot = [], []
  sill = 12 if not clad else 14
  for i in range(m - 1):
    for j in range(n):
      faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
      z = sum(verts[q][2] for q in faces[-1]) / 4
      slot.append(1 if min(j, n - 1 - j) < sill - 1 and (13 <= i < m - 14 or z < low + 0.13) else 0)
  faces += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
  slot += [0, 0]
  hull = solid('Body', verts, faces)
  hull.data.materials.append(body)
  hull.data.materials.append(black)
  hull.data.polygons.foreach_set('material_index', slot)
  s = Skin(BVHTree.FromPolygons([Vector(v) for v in verts], faces))
  s.reach = (hw, L / 2, H)
  # Wheels stand in pockets, not in a tunnel through the whole car: a low bonnet would be cut open.
  axles, a_r, wide = (Y(K['axle']), Y(K['axle'] + K['base'])), K['arch'], (0.225 if not bus else 0.30) + (0.05 if kind == 'sport' else 0)
  deep = wide + 0.09
  tools = [cylinder(a_r, deep + 0.3, at=(d * (hw - deep / 2 + 0.15), y, r), axis='x', bevel=0, sides=64, mat=black) for y in axles for d in (-1, 1)]
  if K.get('bed'):
    b0, b1 = K['bed']
    tools.append(box((W - 0.26, b1 - b0, 0.9), at=(0, Y((b0 + b1) / 2), 0.70 + 0.45), mat=black, bevel=0))
  _carve(hull, combine.join(tools))
  finish(hull, edge=0, angle=38)
  cv, cf, fy, ry, sx = _cabin(K)
  cab = finish(solid('Cabin', cv, cf), edge=0, angle=60, mat=body)
  g = Skin(BVHTree.FromPolygons([Vector(v) for v in cv], cf))
  g.reach = s.reach
  belt = K['belt']
  z0, z1 = belt + (0.035 if not bus else 0.02), belt + (H - belt) * (0.85 if not tall else 0.86)
  parts = [hull, cab]

  # Windows: a black band first, then the panes on it, so that the pillars between them are dark as on real cars.
  q0, q1 = z0 + 0.012, z1 + (0.012 if not tall else 0.03)
  wf, wb = (lambda z: sx(z) * (0.875 if not tall else 0.91)), (lambda z: sx(z) * (0.77 if not tall else 0.88))
  if bus:
    q0 = belt + 0.10
  screen = [(-wf(q0), q0), (wf(q0), q0), (wf(q1), q1), (-wf(q1), q1)]
  g.patch('front', _soft(screen, 0.07), gloss, 0.002)
  small = [(x * 0.965, q0 + 0.035 + (z - q0) * ((q1 - q0 - 0.06) / (q1 - q0))) for x, z in screen]
  g.patch('front', _soft(small, 0.06), pane, 0.005)
  e0, e1 = z0 + (0.05 if not tall else 0.08), q1 - 0.01
  if ry(z0) - ry(z1) > 0.7:
    e0 += 0.03
  if kind != 'van':
    back = [(-wb(e0), e0), (wb(e0), e0), (wb(e1), e1), (-wb(e1), e1)]
    g.patch('back', _soft(back, 0.07), gloss, 0.008, rings=6)
    g.patch('back', _soft([(x * 0.955, e0 + 0.03 + (z - e0) * ((e1 - e0 - 0.055) / (e1 - e0))) for x, z in back], 0.055), pane, 0.012, rings=6)
  if kind == 'van':  # two doors at the back, each with a window
    for d in (-1, 1):
      door = [(d * 0.07, e0), (d * wb(e0) * 0.92, e0), (d * wb(e1) * 0.92, e1 - 0.08), (d * 0.07, e1 - 0.08)]
      g.patch('back', _soft(door, 0.05), gloss, 0.002)
      g.patch('back', _soft([(p[0] + d * (0.02 if i in (0, 3) else -0.02), p[1] + (0.02 if i < 2 else -0.02)) for i, p in enumerate(door)], 0.04), pane, 0.005)
      g.seam('back', [(d * wb(e0) * 1.02, belt), (d * wb(e1) * 1.02, e1)], black, 0.007)
    g.seam('back', [(0, belt), (0, e1)], black, 0.008)
    s.seam('back', [(0, belt), (0, 0.46)], black, 0.008)
    s.patch('back', _soft([(0.05, 0.86), (0.20, 0.86), (0.20, 0.90), (0.05, 0.90)], 0.015, 0.03), black, 0.02)
  zm = (z0 + z1) / 2
  pf, pb = (0.09, 0.17) if not bus else (0.16, 0.2)
  tail = {'sport': 0.50, 'sedan': 0.24, 'suv': 0.20, 'mini': 0.18, 'hatchback': 0.20, 'pickup': 0.14}.get(kind, pb)
  lift = 0.05 if not tall else 0
  side = [(fy(z0) + pf + 0.05, z0), (ry(zm) - tail, z0 + lift), (ry(zm) - tail + (0.02 if kind != 'sport' else 0.06), z0 + lift + (0.05 if kind != 'sport' else 0.03)), (ry(z1) - tail * (0.75 if kind != 'sport' else 0.15), z1 - 0.012), (fy(z1) + pf * 0.72, z1), (fy(zm) + pf * 0.92, zm + 0.004)]
  if kind == 'van':
    side = _between(side, -9, Y(3.40))
  rad = [0.05, 0.05, 0.05, 0.09, 0.07, 0.3]
  posts = [Y(p) for p in K['posts']]
  for way in ('left', 'right'):
    g.patch(way, _soft(side, 0.05), gloss, 0.002, rings=3 if bus else None)
    ys = [p[0] for p in side]
    marks = [min(ys) - 1] + [p for p in posts if min(ys) + 0.1 < p < max(ys) - 0.1] + [max(ys) + 1]
    c = (sum(ys) / len(ys), zm)
    inner = [(y + (0.024 if y < c[0] else -0.024), z + (0.020 if z < zm else -0.020)) for y, z in side]
    for a, b in zip(marks, marks[1:]):
      one = _between(inner, a + 0.028, b - 0.028)
      if len(one) > 2 and max(p[0] for p in one) - min(p[0] for p in one) > 0.09:
        g.patch(way, _soft(one, 0.035), pane, 0.005, rings=2 if bus else None)
    if kind in ('sedan', 'suv', 'mini', 'hatchback'):
      g.seam(way, _soft(side, 0.05), chrome if kind != 'hatchback' else black, 0.013, 0.006, closed=True, step=0)
  if not bus:  # wipers
    for a, b in ((-0.62, 0.02), (0.06, 0.66)):
      za = q0 + 0.045
      g.seam('front', [(a * wf(za), za + 0.02), ((a * 0.4 + b * 0.6) * wf(za), za + 0.035), (b * wf(za), za + 0.05)], black, 0.014, 0.016)
  elif bus:
    g.patch('front', _soft([(-0.72, z1 - 0.27), (0.72, z1 - 0.27), (0.72, z1 - 0.06), (-0.72, z1 - 0.06)], 0.03), gloss, 0.009)

  if kind == 'suv':  # rails on the roof
    for d in (-1, 1):
      ys = np.linspace(fy(z1) + 0.32, ry(z1) - 0.30, 12)
      pts = [g.at('top', d * K['glass'][1] * 0.83, y, 0.034 if 0 < i < 11 else -0.01)[0] for i, y in enumerate(ys)]
      parts.append(tube(pts, 0.014, sides=10, steps=3, mat=chrome))

  # Gaps around doors, bonnet and boot.
  zs = _line(K['shoulder'])
  gap = make('matte plastic', '#050506', rough=0.9)
  bottom = low + (0.15 if not clad else 0.24)
  if not bus:
    door0 = fy(z0) + (0.16 if not kind == 'van' else 0.30)
    cuts = [door0, *posts]
    if kind in ('sedan',):
      cuts.append(Y(3.52))
    if kind == 'pickup':
      cuts.append(Y(3.36))
    cuts = [c for c in cuts if c < Y(4.6)]
    if kind == 'sport':
      cuts[-1] = Y(2.92)
    if kind == 'mini':
      cuts = [door0, posts[0] + 0.10]
    for way in ('left', 'right'):
      last = axles[1] - a_r - 0.03
      for i, y in enumerate(cuts):
        # The rear door gives way to the wheel arch.
        turn = y > last
        pts = [(y, float(zs(y + L / 2)) + 0.012), (y, bottom + 0.25), (y + (0.03 if i == 0 else 0), bottom)] if not turn else [(y, float(zs(y + L / 2)) + 0.012), (y - 0.01, r + a_r * 0.92), (last - 0.02, r + a_r * 0.55), (last - 0.02, bottom)]
        s.seam(way, base.spline(pts, 5) if turn else pts, gap)
      s.seam(way, [(cuts[0] + 0.03, bottom), (min(cuts[-1], last - 0.02), bottom)], gap)
      for a, b in zip(cuts, cuts[1:]):  # handles
        y, z = b - 0.19, float(zs(b + L / 2)) - 0.095
        s.patch(way, _soft([(y - 0.115, z - 0.018), (y + 0.115, z - 0.018), (y + 0.115, z + 0.018), (y - 0.115, z + 0.018)], 0.017, 0.03), body if kind not in ('mini', 'sedan') else chrome, 0.022, rings=3)
      if kind == 'van':
        s.seam(way, [(posts[1] + 0.08, belt - 0.10), (Y(L) - 0.35, belt - 0.10)], black, 0.022, 0.003)
    # Bonnet: along the wings, across above the grille.
    xb, yb = hw * 0.80, fy(z0) + 0.02
    yn = Y(0.20 if not tall else 0.16)
    if not retro:
      s.seam('top', base.spline([(-xb, yb + 0.10), (-xb * 1.0, yn + 0.5), (-xb * 0.88, yn + 0.17), (-xb * 0.5, yn + 0.045), (0, yn + 0.02), (xb * 0.5, yn + 0.045), (xb * 0.88, yn + 0.17), (xb, yn + 0.5), (xb, yb + 0.10)], 8), gap)
    else:
      for d in (-1, 1):
        s.seam('top', [(d * xb * 0.86, yb), (d * xb * 0.74, yn + 0.08)], gap)
    if kind in ('sport', 'suv', 'pickup'):  # two folds that make the bonnet look pressed
      for d in (-1, 1):
        s.seam('top', base.spline([(d * hw * 0.52, yb - 0.12), (d * hw * 0.46, yn + 0.55), (d * hw * 0.36, yn + 0.20)], 8), body, 0.05, 0.007)

  for y in axles:  # an axle holds the wheels to the body
    parts.append(cylinder(0.04 if not bus else 0.07, 2 * (float(_line(K['wide'])(y + L / 2)) * hw - wide / 2), at=(0, y, r), axis='x', sides=16, bevel=0, mat=black))

  # Arches with a lip.
  for way in ('left', 'right'):
    for y in axles:
      lipw = 0.022 if not clad else 0.085
      lo = math.asin(base.clamp((low + 0.13 - r) / a_r, -1, 1))
      s.seam(way, [(y + math.cos(a) * (a_r + lipw * 0.42), r + math.sin(a) * (a_r + lipw * 0.42)) for a in np.linspace(lo, math.pi - lo, 40)], body if not clad else black, lipw, 0.012, 0.03, step=0)

  _face(K, kind, s, dict(body=body, black=black, gloss=gloss, pane=pane, chrome=chrome, dark=dark, white=white, red=red, glowred=glowred, amber=amber, gap=gap), parts)
  if bus:
    _bus(K, s, g, dict(gloss=gloss, pane=pane, black=black, body=body, gap=gap, rail=make('glossy plastic', '#f0c020')), parts)
  # Mirrors stand on the door, right behind the pillar.
  for d in (-1, 1):
    way, ym, zf = ('left', 'right')[d > 0], fy(z0) + 0.24, z0 + 0.09
    if bus:
      ym, zf = fy(1.9) - 0.16, 2.05
      tip = Vector((d * (hw + 0.10), ym, zf + 0.12))
      parts.append(tube([(d * (hw - 0.17), fy(2.7) + 0.06, 2.72), (d * (hw + 0.06), ym - 0.03, 2.62), tip], 0.016, sides=8, mat=black))
      parts.append(box((0.20, 0.07, 0.36), at=(tip.x, tip.y, zf), bevel=0.03, mat=black))
      parts.append(box((0.165, 0.01, 0.31), at=(tip.x, tip.y + 0.034, zf), bevel=0.004, mat=chrome))
      continue
    foot, _ = s.at(way, ym, belt - 0.055)
    out = 0.115 if not clad and not tall else 0.13
    c = Vector((foot.x + d * out, ym - 0.01, belt + 0.075))
    parts.append(tube([foot - Vector((d * 0.03, 0, 0)), foot + Vector((d * 0.03, 0, 0.03)), c - Vector((d * 0.03, 0, 0.03))], [0.026, 0.022, 0.018], sides=8, steps=3, mat=black))
    parts.append(loft([(c.x, c.y - 0.075, c.z, 0.055, 0.032), (c.x, c.y - 0.03, c.z, 0.098, 0.062), (c.x, c.y + 0.045, c.z, 0.105, 0.070)], sides=24, steps=4, caps='flat', square=0.35, mat=body if not retro else chrome))
    parts.append(loft([(c.x, c.y + 0.040, c.z, 0.094, 0.060), (c.x, c.y + 0.049, c.z, 0.094, 0.060)], sides=24, caps='flat', square=0.35, mat=chrome))
  parts += [s.done('Details'), g.done('Glazing')]
  shell = combine.join([p for p in parts if p], name='Car body')
  style = 'retro' if retro else 'truck' if bus else 'sport'
  first = wheel(r, wide, spokes=spokes, style=style)
  if style == 'sport':  # a brake behind the spokes
    first = combine.join(first, cylinder(r * 0.50, 0.03, axis='x', sides=48, bevel=0, mat='steel'), name='Wheel')
  wheels = []
  for y in axles:
    half = float(_line(K['wide'])(y + L / 2)) * hw
    for d in (-1, 1):
      w = first if not wheels else combine.copy(first)
      w.location = (d * (half - wide / 2 - 0.012), y, r)
      wheels.append(w)
  return combine.group('Car', shell, wheels, at=at, rot=rot, on=on)


def _face(K, kind, s, M, parts):
  """What makes a car look at you: lamps, grille, intakes, plate and badge; and the same at the back."""
  L, W, H = K['size']
  hw, low, belt = W / 2, K['low'], K['belt']
  top = float(_line(K['shoulder'])(0.12))
  two = lambda pts, d: [(x * d, z) for x, z in pts]
  P = lambda way, pts, mat, soft=0.03, **k: s.patch(way, _soft(pts, soft, 0.04), M[mat], **k)
  zl = top - 0.055  # upper edge of the lamps
  shape = dict(
    sedan=[(0.50, zl - 0.125), (0.80, zl - 0.115), (0.975, zl - 0.03), (0.985, zl + 0.045), (0.80, zl + 0.015), (0.49, zl - 0.035)],
    sport=[(0.52, zl - 0.095), (0.76, zl - 0.09), (0.95, zl + 0.03), (0.955, zl + 0.085), (0.80, zl + 0.05), (0.50, zl - 0.045)],
    hatchback=[(0.52, zl - 0.14), (0.82, zl - 0.14), (0.97, zl - 0.02), (0.98, zl + 0.05), (0.80, zl + 0.02), (0.50, zl - 0.03)],
    suv=[(0.52, zl - 0.13), (0.88, zl - 0.13), (0.985, zl - 0.06), (0.985, zl + 0.02), (0.84, zl + 0.012), (0.52, zl - 0.005)],
    van=[(0.60, zl - 0.17), (0.88, zl - 0.16), (0.98, zl + 0.03), (0.975, zl + 0.13), (0.84, zl + 0.06), (0.58, zl - 0.02)],
    pickup=[(0.62, zl - 0.20), (0.93, zl - 0.20), (0.985, zl - 0.16), (0.985, zl + 0.01), (0.88, zl + 0.01), (0.62, zl + 0.01)],
    bus=[(0.60, 0.70), (0.90, 0.70), (0.97, 0.76), (0.97, 0.90), (0.88, 0.92), (0.60, 0.88)]).get(kind)
  for d in (-1, 1):
    way = 'front'
    if shape:
      pts = [(x * hw, z) for x, z in shape]
      cx, cz = sum(p[0] for p in pts) / 6, sum(p[1] for p in pts) / 6
      P(way, two(pts, d), 'dark', 0.022, lift=0.004)
      P(way, two([(cx + (x - cx) * 0.965, cz + (z - cz) * 0.90) for x, z in pts], d), 'gloss', 0.02, lift=0.007)
      # Two lenses in chrome cups, and a line of light along the lower edge.
      zz = lambda x, up: np.interp(x, [pts[0][0], pts[1][0], pts[2][0]], [pts[0][1], pts[1][1], pts[2][1]]) * (1 - up) + np.interp(x, [pts[5][0], pts[4][0], pts[3][0]], [pts[5][1], pts[4][1], pts[3][1]]) * up
      size = min(0.040, 0.36 * min(zz(k * hw, 1) - zz(k * hw, 0) for k in (0.62, 0.78)))
      for x in ((0.62, 0.78) if kind not in ('van', 'pickup', 'bus') else (0.70, 0.85)):
        x *= hw
        z = float(zz(x, 0.60))
        c, nn = s.at(way, d * x, z, 0.006)
        q = Vector((0, -1, 0)).rotation_difference((nn + Vector((0, -1.2, 0))).normalized()).to_matrix().to_4x4()
        cup = lathe([(size * 0.55, 0.0), (size * 1.08, 0.004), (size * 1.10, -0.02), (size * 0.5, -0.02), (size * 0.55, 0.0)], sides=28, axis='y', mat=M['chrome'])
        cup.data.transform(Matrix.Translation(c) @ q @ Matrix.Rotation(math.pi, 4, 'Z'))
        eye = sphere((size * 0.68, size * 0.42, size * 0.68), detail=2, mat=M['white'])
        eye.data.transform(Matrix.Translation(c) @ q)
        parts += [cup, eye]
      xs = np.linspace(pts[0][0] + 0.02, pts[2][0] - 0.012, 14)
      run = [(d * x, float(zz(x, 0.15))) for x in xs] + [(d * (pts[2][0] - 0.004), float(zz(pts[2][0], 0.72)))]
      s.seam(way, run, M['white'], 0.013, 0.011, step=0)
    else:  # round eyes
      c, _ = s.at(way, d * hw * 0.70, top - 0.13)
      R = 0.098
      parts.append(lathe([(R * 0.86, -0.10), (R * 1.12, -0.10), (R * 1.14, 0.012), (R * 1.04, 0.030), (R * 0.93, 0.022), (R * 0.86, -0.012), (R * 0.86, -0.10)], sides=48, axis='y', mat=M['chrome']))
      parts[-1].data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.pi, 4, 'Z'))
      bowl = lathe([(0, -0.06), (R * 0.5, -0.045), (R * 0.90, 0.0), (R * 0.90, -0.09), (0, -0.09)], sides=48, axis='y', mat=M['chrome'])
      bowl.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.pi, 4, 'Z'))
      parts += [bowl, sphere((0.036, 0.03, 0.036), at=c + Vector((0, 0.045, 0)), detail=2, mat=M['white'])]
      parts.append(torus(R * 0.80, 0.007, at=c + Vector((0, -0.012, 0)), axis='y', sides=48, mat=M['white']))
      s.patch(way, _soft([(d * (hw * 0.72 + a * 0.036), top - 0.30 + b * 0.022) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 0.02, 0.02), M['amber'], 0.012)

  # Grille and intakes: outline, frame, bars.
  up = dict(sedan=(0.40, zl - 0.045, 0.34, zl - 0.255), hatchback=(0.44, zl - 0.04, 0.42, zl - 0.115), suv=(0.45, zl - 0.005, 0.36, zl - 0.27), van=(0.50, zl - 0.03, 0.46, zl - 0.17), pickup=(0.56, zl + 0.005, 0.52, zl - 0.31), mini=(0.42, top - 0.06, 0.36, top - 0.25)).get(kind)
  if up:
    a, za, b, zb = up
    out = [(-b * hw, zb), (b * hw, zb), (a * hw, za), (-a * hw, za)]
    P('front', out, 'black', 0.05, lift=0.007, rings=6)
    bars = max(3, round((za - zb) / 0.036))
    if kind == 'pickup':
      bars = 4
    for i in range(1, bars):
      t = i / bars
      z, x = zb + (za - zb) * t, (b + (a - b) * t) * hw - 0.03
      s.seam('front', [(-x, z), (x, z)], M['chrome' if kind in ('mini', 'pickup') else 'dark'], 0.010 if kind != 'pickup' else 0.03, 0.010)
    s.seam('front', _soft(out, 0.05, 0.03), M['chrome' if kind != 'hatchback' else 'dark'], 0.020 if kind != 'pickup' else 0.034, 0.014, closed=True, step=0)
  # The number plate and what is below it.
  zi = low + (0.10 if kind != 'sport' else 0.075)
  ih = {'sport': 0.215, 'suv': 0.16, 'pickup': 0.13, 'bus': 0.16, 'mini': 0.09}.get(kind, 0.135)
  iw = {'sport': 0.50, 'hatchback': 0.62, 'mini': 0.50, 'bus': 0.52}.get(kind, 0.56)
  mouth = [(-iw * hw, zi), (iw * hw, zi), (iw * hw * 0.90, zi + ih), (-iw * hw * 0.90, zi + ih)]
  P('front', mouth, 'black', 0.035, lift=0.006, rings=5)
  for i in range(1, 4):
    z = zi + ih * i / 4
    s.seam('front', [(-iw * hw * 0.88, z), (iw * hw * 0.88, z)], M['dark' if kind == 'sport' else 'gloss'], 0.008, 0.009)
  if kind == 'sport':
    s.seam('front', _soft(mouth, 0.035, 0.03), M['gloss'], 0.016, 0.012, closed=True, step=0)
  if kind != 'mini':
    for d in (-1, 1):
      a0, a1 = (iw + 0.09), float(_line(K['wide'])(0.10)) * 0.985
      hole = [(a0 * hw, zi + 0.01), (a1 * hw * 0.97, zi + 0.03), (a1 * hw, zi + ih * 0.95), ((a0 + 0.08 if kind == 'sport' else a0) * hw, zi + ih * (0.90 if kind == 'sport' else 0.75))]
      P('front', two(hole, d), 'black', 0.025, lift=0.003)
      if kind == 'sport':
        for t in (0.36, 0.68):
          s.seam('front', [(d * (a0 + 0.05) * hw, zi + ih * t), (d * a1 * hw * 0.96, zi + ih * t + 0.01)], M['dark'], 0.010, 0.012)
      elif kind != 'bus':
        c, _ = s.at('front', d * (a0 + 0.12) * hw, zi + ih * 0.45)
        parts.append(lathe([(0.020, -0.01), (0.036, 0.008), (0.038, -0.02), (0.02, -0.02), (0.020, -0.01)], sides=24, axis='y', at=(0, 0, 0), mat=M['chrome']))
        parts[-1].data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.pi, 4, 'Z'))
        parts.append(sphere((0.024, 0.012, 0.024), at=c, detail=2, mat=M['white']))
    s.seam('front', [(-hw * (0.90 if kind != 'bus' else 0.8), low + 0.055), (hw * (0.90 if kind != 'bus' else 0.8), low + 0.055)], M['gloss' if kind == 'sport' else 'dark'], 0.030, 0.022)
  else:  # chrome bumpers, as they used to be
    for way, end in (('front', -1), ('back', 1)):
      pts = [s.at(way, x, 0.36, 0.028)[0] for x in np.linspace(-hw * 0.93, hw * 0.93, 15)]
      parts.append(tube(pts, 0.036, curve=False, sides=12, mat=M['chrome']))
  zp = {'sport': zi + ih * 0.55, 'bus': 0.55, 'mini': 0.36}.get(kind, zi + ih + 0.055)
  if up and kind in ('suv', 'pickup', 'sedan'):
    zp = zi + ih * 0.62
  zr = {'sport': 0.50, 'sedan': 0.70, 'hatchback': 0.60, 'suv': 0.80, 'mini': 0.60, 'van': 0.60, 'pickup': 0.52, 'bus': 0.62}[kind]
  _plate(s, 'front', zp, 0.028 if kind != 'mini' else 0.07, parts)
  # A plain round badge.
  if kind != 'bus':
    zb = (up[1] + 0.035 if kind in ('van', 'mini') else up[1] - 0.05 if kind == 'hatchback' else (up[1] + up[3]) / 2 if kind in ('suv', 'pickup') else up[1] + 0.045) if up else top - 0.03
    if kind == 'hatchback':
      zb = up[1] - 0.035
    c, nn = s.at('front', 0, zb, 0.012)
    q = Vector((0, -1, 0)).rotation_difference(nn).to_matrix().to_4x4()
    R = 0.040 if kind != 'pickup' else 0.075
    for o in (torus(R, R * 0.14, axis='y', sides=36, mat=M['chrome']), cylinder(R * 0.95, 0.024, axis='y', sides=36, bevel=0, mat=M['gloss']), cylinder(R * 0.42, 0.030, axis='y', sides=36, bevel=0, mat=M['chrome'])):
      o.data.transform(Matrix.Translation(c) @ q)
      parts.append(o)

  # The back.
  zt = float(_line(K['shoulder'])(L - 0.1)) - 0.075
  tail = dict(
    sedan=[(0.46, zt - 0.085), (0.80, zt - 0.115), (0.97, zt - 0.10), (0.97, zt + 0.02), (0.80, zt + 0.02), (0.46, zt + 0.005)],
    sport=[(0.50, zt - 0.055), (0.80, zt - 0.075), (0.96, zt - 0.05), (0.96, zt + 0.02), (0.80, zt + 0.015), (0.50, zt)],
    hatchback=[(0.56, zt - 0.11), (0.82, zt - 0.17), (0.97, zt - 0.15), (0.97, zt + 0.02), (0.82, zt + 0.03), (0.56, zt + 0.01)],
    suv=[(0.52, zt - 0.09), (0.82, zt - 0.15), (0.97, zt - 0.14), (0.97, zt + 0.02), (0.82, zt + 0.02), (0.52, zt)],
    mini=[(0.74, zt - 0.20), (0.87, zt - 0.20), (0.90, zt - 0.10), (0.90, zt - 0.02), (0.82, zt - 0.0), (0.74, zt - 0.02)],
    van=[(0.82, zt - 0.34), (0.94, zt - 0.34), (0.95, zt - 0.2), (0.95, zt + 0.0), (0.88, zt + 0.01), (0.82, zt)],
    pickup=[(0.84, zt - 0.32), (0.96, zt - 0.32), (0.97, zt - 0.2), (0.97, zt + 0.0), (0.90, zt + 0.01), (0.84, zt)],
    bus=[(0.78, 0.72), (0.92, 0.72), (0.93, 0.8), (0.93, 1.02), (0.85, 1.03), (0.78, 1.02)])[kind]
  out = float(_line(K['wide'])(L - 0.10)) * 0.975  # no farther out than the tail is wide, or the lamp would run along the side
  for d in (-1, 1):
    pts = [(min(x, out + (x - 0.97) * 0.3 if x > 0.93 else 9) * hw, z) for x, z in tail]
    cx, cz = sum(p[0] for p in pts) / 6, sum(p[1] for p in pts) / 6
    P('back', two(pts, d), 'gloss', 0.022, lift=0.004)
    P('back', two([(cx + (x - cx) * 0.94, cz + (z - cz) * 0.86) for x, z in pts], d), 'red', 0.02, lift=0.008)
    upright = pts[2][1] - pts[0][1] < 0.02 and cz - pts[0][1] > 0.09 and pts[2][0] - pts[0][0] < 0.3 * hw
    inner = [(cx + (x - cx) * 0.80, cz + (z - cz) * 0.62) for x, z in pts]
    if upright:
      s.seam('back', _soft(two(inner, d), 0.02, 0.03), M['glowred'], 0.012, 0.012, closed=True, step=0)
    else:
      low_, high = [inner[0], inner[1], inner[2]], [inner[5], inner[4], inner[3]]
      s.seam('back', two(low_, d), M['glowred'], 0.013, 0.012)
      s.seam('back', two([*high, inner[2]], d), M['glowred'], 0.013, 0.012)
  if kind == 'sport':
    P('back', [(-0.52 * hw, zt - 0.05), (0.52 * hw, zt - 0.05), (0.52 * hw, zt - 0.005), (-0.52 * hw, zt - 0.005)], 'gloss', 0.008, lift=0.0035)
    s.seam('back', [(-0.52 * hw, zt - 0.027), (0.52 * hw, zt - 0.027)], M['glowred'], 0.012, 0.012)
  elif kind in ('sedan', 'hatchback', 'suv'):
    s.seam('back', [(-0.46 * hw, zt - 0.075), (0.46 * hw, zt - 0.075)], M['chrome'], 0.018, 0.010)
  zb = low + (0.10 if not K.get('clad') else 0.12)
  P('back', [(-0.88 * hw, zb), (0.88 * hw, zb), (0.90 * hw, zb + (0.17 if kind in ('sport', 'suv', 'pickup') else 0.14)), (-0.90 * hw, zb + (0.17 if kind in ('sport', 'suv', 'pickup') else 0.14))], 'black', 0.03, lift=0.016, rings=6)
  if kind == 'sport':
    for x in (-0.36, -0.18, 0, 0.18, 0.36):
      s.seam('back', [(x * hw, zb + 0.01), (x * hw, zb + 0.12)], M['gloss'], 0.014, 0.035)
  if kind not in ('bus', 'van', 'pickup'):
    xs = (0.44, 0.58) if kind == 'sport' else (0.56,)
    for d in (-1, 1):
      for x in xs:
        c, _ = s.at('back', d * x * hw, zb + 0.075, 0.018)
        R = 0.045 if kind == 'sport' else 0.034
        parts.append(lathe([(R * 0.80, -0.10), (R, -0.10), (R, 0.028), (R * 0.93, 0.034), (R * 0.82, 0.026), (R * 0.80, -0.10)], sides=28, axis='y', at=c, mat=M['chrome']))
        parts.append(cylinder(R * 0.84, 0.04, axis='y', at=c - Vector((0, 0.01, 0)), sides=24, bevel=0, mat=M['gap']))
  _plate(s, 'back', zr, 0.008 if kind != 'mini' else 0.05, parts)
  # The lid of the boot.
  zd = {'sedan': 0.58, 'sport': 0.60, 'hatchback': 0.50, 'suv': 0.62, 'mini': 0.46, 'van': 0.44, 'pickup': 0.66, 'bus': 0.5}[kind]
  xd = {'sedan': 0.72, 'van': 0.78, 'pickup': 0.80, 'mini': 0.62, 'sport': 0.66}.get(kind, 0.78)
  if kind != 'bus':
    high = zt + 0.035
    s.seam('back', base.spline([(-xd * hw, high), (-xd * hw, zd + 0.10), (-xd * hw * 0.94, zd), (0, zd - 0.004), (xd * hw * 0.94, zd), (xd * hw, zd + 0.10), (xd * hw, high)], 6), M['gap'])
  if kind == 'sport':  # a lip at the end of the tail
    pts = [s.at('top', x, L / 2 - 0.13 - 0.12 * (x / hw) ** 2, 0.012)[0] for x in np.linspace(-hw * 0.80, hw * 0.80, 15)]
    parts.append(tube(pts, 0.022, sides=10, curve=False, mat=M['body']))


def _plate(s, way, z, lift, parts):
  """A number plate as a stiff flat piece on the body."""
  d = -1 if way == 'front' else 1
  c, n = s.at(way, 0, z, lift)
  n = Vector((0, n.y, n.z)).normalized()
  a = box((0.50, 0.014, 0.112), bevel=0, mat='#17181a')
  b = box((0.485, 0.014, 0.098), at=(0, d * 0.003, 0), bevel=0, mat='#eceeea')
  t = text('BOB 1', 0.082, 0.004, bevel=0, font='bold', mat='#17181a')
  t = base.apply(t)
  k = base.bounds(t)
  t.data.transform(Matrix.Rotation(0 if d < 0 else math.pi, 4, 'Z') @ Matrix.Translation(-k.centre + Vector((0, -0.0105, 0))))
  t.location = (0, 0, 0)
  q = Matrix.Translation(c) @ Vector((0, d, 0)).rotation_difference(n).to_matrix().to_4x4()
  for o in (a, b, t):
    o.data.transform(q @ o.matrix_basis)
    o.matrix_basis = Matrix.Identity(4)
    parts.append(o)
  parts.append(box((0.30, 0.03 + lift, 0.06), at=c - Vector((0, d * (0.015 + lift / 2), 0)), bevel=0, mat='#17181a'))


def _bus(K, s, g, M, parts):
  """What only a bus has: doors, a sign that tells the way, flaps below the windows."""
  L, W, H = K['size']
  Y = lambda y: y - L / 2
  parts.append(text('CITY 12', 0.15, 0.006, bevel=0, font='bold', mat=make('lamp', '#ffa21f', glow=3.0)))
  t = parts[-1] = base.apply(parts[-1])
  k = base.bounds(t)
  c, n = g.at('front', 0, K['belt'] + (H - K['belt']) * 0.86 - 0.165, 0.010)
  t.data.transform(Matrix.Translation(c) @ Vector((0, -1, 0)).rotation_difference(n).to_matrix().to_4x4() @ Matrix.Translation(-k.centre))
  t.location = (0, 0, 0)
  for a in (0.62, 4.85):  # two double doors on the right hand of the driver
    for b in (0, 0.60):
      y0, y1 = Y(a + b), Y(a + b + 0.585)
      s.patch('left', _soft([(y0, 0.40), (y1, 0.40), (y1, 1.14), (y0, 1.14)], 0.03), M['gloss'], 0.007)
      s.patch('left', _soft([(y0 + 0.05, 0.47), (y1 - 0.05, 0.47), (y1 - 0.05, 1.10), (y0 + 0.05, 1.10)], 0.03), M['pane'], 0.011)
  for a in (0.62, 4.85):
    for b in (0, 0.60):
      y0, y1 = Y(a + b), Y(a + b + 0.585)
      g.patch('left', _soft([(max(y0, Y(0.70)), 1.24), (y1, 1.24), (y1, 2.62), (max(y0, Y(0.70)), 2.62)], 0.03), M['gloss'], 0.010, rings=2)
      g.patch('left', _soft([(max(y0, Y(0.70)) + 0.05, 1.28), (y1 - 0.05, 1.28), (y1 - 0.05, 2.56), (max(y0, Y(0.70)) + 0.05, 2.56)], 0.03), M['pane'], 0.014, rings=2)
      g.seam('left', [(y1 - 0.085, 1.30), (y1 - 0.085, 1.75)], M['rail'], 0.028, 0.03)
  for way in ('left', 'right'):
    for y in (2.0, 3.35, 4.75, 6.2, 7.5, 9.0, 9.9):
      if abs(y - K['axle']) > 0.6 and abs(y - K['axle'] - K['base']) > 0.6 and not (way == 'left' and 4.7 < y < 6.1):
        s.seam(way, [(Y(y), 0.42), (Y(y), 1.12)], M['gap'])
  parts.append(box((1.5, 2.4, 0.22), at=(0, Y(8.3), H + 0.07), bevel=0.06, mat=M['body']))


BIKES = {  # wheel radius, tyre, wheelbase, bottom bracket behind the front axle and its height, height of the saddle, top tube at the seat post
  'city': dict(r=0.35, tyre=0.020, base=1.10, crank=(0.65, 0.285), saddle=0.97, joint=0.62, head=(0.74, 0.92), bar=1.08),
  'race': dict(r=0.338, tyre=0.0135, base=0.99, crank=(0.58, 0.27), saddle=0.985, joint=0.80, head=(0.715, 0.85), bar=0.90),
  'mountain': dict(r=0.355, tyre=0.030, base=1.14, crank=(0.70, 0.32), saddle=0.96, joint=0.70, head=(0.80, 0.91), bar=1.0),
}


def _spoked(s, at, r, tyre, rim, steel, hub, spokes=28, thick=0.0011, wide=0.034):
  """Rim, hub and crossed spokes of a wheel that rolls along y; gives back the tyre and the rim, the thin things go into the skin."""
  c, R = Vector(at), r - tyre * 1.75
  out = [torus(r - tyre, tyre, at=c, axis='x', sides=72, mat='rubber'),
         lathe([(R + tyre * 0.35, -tyre * 0.75), (R + tyre * 0.45, tyre * 0.75), (R - 0.006, tyre * 0.62), (R - 0.016, tyre * 0.3), (R - 0.016, -tyre * 0.3), (R - 0.006, -tyre * 0.62), (R + tyre * 0.35, -tyre * 0.75)], sides=72, axis='x', at=c, mat=rim),
         lathe([(0, -wide - 0.012), (0.007, -wide - 0.012), (0.009, -wide), (hub, -wide), (hub, -wide + 0.004), (hub * 0.6, -wide * 0.6), (hub * 0.6, wide * 0.6), (hub, wide - 0.004), (hub, wide), (0.009, wide), (0.007, wide + 0.012), (0, wide + 0.012)], sides=24, axis='x', at=c, mat=steel)]
  for i in range(spokes):
    a, side = 2 * math.pi * i / spokes, 1 if i % 2 else -1
    b = a + (1.15 if i % 4 < 2 else -1.15)
    s.rod(c + Vector((side * (wide - 0.002), math.cos(b) * hub * 0.88, math.sin(b) * hub * 0.88)), c + Vector((0, math.cos(a) * (R - 0.010), math.sin(a) * (R - 0.010))), thick, steel, 5)
  return out


def _chain(s, a, b, ra, rb, x, mat, pitch=0.0127, thick=0.0045):
  """A closed chain around two sprockets, link by link."""
  a, b = Vector(a), Vector(b)
  d = b - a
  th, off = math.atan2(d.y, d.x), math.acos((ra - rb) / d.length)
  pts = [a + Vector((math.cos(t), math.sin(t))) * ra for t in np.linspace(th + off, th + 2 * math.pi - off, 40)]
  pts += [b + Vector((math.cos(t), math.sin(t))) * rb for t in np.linspace(th - off, th + off, 16)]
  even, left = [], 0.0
  for p, q in zip(pts, pts[1:] + pts[:1]):
    k = (q - p).length
    while left < k:
      even.append(p.lerp(q, left / k))
      left += pitch
    left -= k
  for i, (p, q) in enumerate(zip(even, even[1:] + even[:1])):
    e = (q - p) * 0.12
    s.rod((x, *(p - e)), (x, *(q + e)), thick * (1 if i % 2 else 0.72), mat, 6)


def bike(kind='city', color='#1f6f8b', at=(0, 0, 0), rot=None, on=0.0):
  """A bicycle or a motorbike, its front towards -y. kind: city, race, mountain, motorbike."""
  if kind == 'motorbike':
    return _motorbike(color, at, rot, on)
  if kind not in BIKES:
    raise ValueError(f'kind is one of {", ".join(BIKES)}, motorbike')
  K = BIKES[kind]
  r, base_, (bx, bz) = K['r'], K['base'], K['crank']
  city, race, rough = kind == 'city', kind == 'race', kind == 'mountain'
  paint, steel, black, rubber = make('car paint', color), make('chrome') if city else make('aluminium'), make('matte plastic', '#15161a', rough=0.45), make('rubber')
  rim, seat = (steel if city else black), make('leather', '#7a4526', bump=0.25) if city else make('black leather', bump=0.25)
  s, parts = Skin(), []
  f, h, bb = Vector((0, -base_ / 2, r)), Vector((0, base_ / 2, r)), Vector((0, -base_ / 2 + bx, bz))
  for c in (f, h):
    parts += _spoked(s, c, r, K['tyre'], rim, steel, 0.022, 32 if not race else 24)
  # Steering axis 71 to 73 degrees, seat tube 73: what makes the drawing of a bicycle look right.
  lean = math.radians(71 if not race else 73)
  up = Vector((0, math.cos(lean), math.sin(lean)))
  low = lambda z: Vector((0, f.y + 0.045 + (z - r) / math.tan(lean), z))
  h0, h1, top = low(K['head'][0]), low(K['head'][1]), low(K['bar'])
  st = Vector((0, math.cos(math.radians(73)), math.sin(math.radians(73))))
  on_seat = lambda z: bb + st * ((z - bb.z) / st.z)
  j, clamp_ = on_seat(K['joint'] + (0.06 if city else 0)), on_seat(K['joint'] + (0.14 if city else 0.05))
  t0, t1 = (0.017, 0.020) if not rough else (0.020, 0.025)
  tubes = [(h0 + up * 0.03, bb, t1), (bb, clamp_, t0), (h0 - up * 0.012, h1 + up * 0.012, t0 * 1.35)]
  parts += [capsule(a, b, q, mat=paint, sides=16) for a, b, q in tubes]
  if city:  # stepped low, so that one can get on in a skirt
    parts.append(tube([h1 - up * 0.05, h1.lerp(j, 0.40) - Vector((0, 0, 0.13)), j.lerp(bb, 0.12)], 0.015, sides=16, mat=paint))
  else:
    parts.append(capsule(h1 - up * 0.025, j, t0 * 0.95, mat=paint, sides=16))
  for d in (-1, 1):
    x = d * 0.058
    parts.append(tube([bb + Vector((d * 0.022, 0.01, 0)), bb.lerp(h, 0.35) + Vector((d * 0.047, 0, 0)), h + Vector((x, 0, 0))], [0.011, 0.010, 0.008], sides=12, steps=5, mat=paint))
    parts.append(tube([j + Vector((d * 0.012, 0, -0.01)), j.lerp(h, 0.40) + Vector((d * 0.048, 0, 0)), h + Vector((x, 0, 0))], [0.009, 0.008, 0.007], sides=12, steps=5, mat=paint))
    parts.append(cylinder(0.014, 0.010, at=h + Vector((x, 0, 0)), axis='x', sides=20, bevel=0, mat=steel))
    parts.append(cylinder(0.012, 0.026, at=f + Vector((d * 0.053, 0, 0)), axis='x', sides=20, bevel=0, mat=steel))
    crown = h0 - up * 0.045
    if rough:  # a sprung fork: thin legs above, thick ones below
      parts.append(capsule(crown + Vector((d * 0.060, -0.01, 0)), f + Vector((d * 0.060, 0.0, 0.20)), 0.015, sides=14, mat=steel))
      parts.append(capsule(f + Vector((d * 0.060, 0.0, 0.26)), f + Vector((d * 0.060, 0, 0)), 0.021, sides=14, mat=black))
    else:
      parts.append(tube([crown + Vector((d * 0.012, 0, 0)), crown + Vector((d * 0.046, -0.004, -0.03)), f.lerp(crown, 0.35) + Vector((d * 0.052, 0.022, 0)), f + Vector((d * 0.052, 0, 0))], [0.012, 0.012, 0.010, 0.007], sides=12, steps=5, mat=paint))
  crown = h0 - up * 0.045
  parts.append(capsule(h0, crown + up * 0.004, 0.017, mat=paint if not rough else black, sides=14))
  if rough:
    parts.append(capsule(crown + Vector((-0.060, -0.01, 0)), crown + Vector((0.060, -0.01, 0)), 0.018, mat=black, sides=12))
  # Saddle on its post.
  sz = K['saddle']
  seat_at = on_seat(sz - 0.05)
  parts.append(capsule(j, seat_at, 0.0135, mat=steel if not race else black, sides=14))
  fat = 1.25 if city else 1.0
  parts.append(loft([(0, seat_at.y - 0.145, sz - 0.004, 0.014, 0.012), (0, seat_at.y - 0.08, sz, 0.020, 0.018), (0, seat_at.y + 0.02, sz - 0.002, 0.034 * fat, 0.022), (0, seat_at.y + 0.09, sz + 0.004, 0.068 * fat, 0.026), (0, seat_at.y + 0.13, sz + 0.010, 0.066 * fat, 0.022)], sides=28, mat=seat))
  for d in (-1, 1):
    s.rod((d * 0.018, seat_at.y - 0.09, sz - 0.014), (d * 0.022, seat_at.y + 0.09, sz - 0.018), 0.0035, steel, 8)
    s.rod((d * 0.020, seat_at.y, sz - 0.018), (0, seat_at.y, sz - 0.05), 0.008, black, 8)
  # Cranks, sprockets, chain, pedals.
  ra, rb, xc = (0.082 if not race else 0.100), (0.036 if not race else 0.030), 0.043
  parts.append(cylinder(0.021, 0.07, at=bb, axis='x', sides=24, bevel=0, mat=paint))
  parts.append(lathe([(ra - 0.014, -0.0015), (ra - 0.002, -0.0015), (ra - 0.002, 0.0015), (ra - 0.014, 0.0015), (ra - 0.014, -0.0015)], sides=48, axis='x', at=bb + Vector((xc, 0, 0)), mat=steel if not race else black))
  parts.append(cylinder(0.024, 0.012, at=bb + Vector((xc + 0.002, 0, 0)), axis='x', sides=24, bevel=0, mat=steel))
  for i in range(5):
    a = 2 * math.pi * i / 5 + 0.3
    s.rod(bb + Vector((xc, 0, 0)), bb + Vector((xc, math.cos(a) * (ra - 0.008), math.sin(a) * (ra - 0.008))), 0.0065, steel, 6)
  for i in range(1 if city else 6):
    parts.append(cylinder(rb + i * 0.0035, 0.002, at=h + Vector((xc - i * 0.0034, 0, 0)), axis='x', sides=32, bevel=0, mat=steel))
  _chain(s, bb.yz, h.yz, ra, rb + 0.001, xc, make('gunmetal'))
  turn = math.radians(-28)
  for d in (-1, 1):
    e = bb + Vector((d * (xc + 0.022), d * math.cos(turn) * 0.17, d * math.sin(turn) * 0.17))
    parts.append(capsule(bb + Vector((d * (xc + 0.008), 0, 0)), e, 0.011, 0.009, mat=steel if not race else black, sides=12))
    s.rod(e, e + Vector((d * 0.10, 0, 0)), 0.005, steel, 8)
    parts.append(box((0.078, 0.082 if not race else 0.06, 0.018), at=e + Vector((d * 0.062, 0, 0)), bevel=0.004, mat=black))
  s.rod(bb - Vector((0.07, 0, 0)), bb + Vector((0.07, 0, 0)), 0.009, steel, 12)
  if not city:  # derailleur, brakes
    p1, p2 = h + Vector((xc - 0.006, 0.012, -0.066)), h + Vector((xc - 0.006, -0.022, -0.120 if not race else -0.105))
    for p in (p1, p2):
      parts.append(cylinder(0.017, 0.006, at=p, axis='x', sides=16, bevel=0, mat=black))
    s.rod(p1 + Vector((0.005, 0, 0)), p2 + Vector((0.005, 0, 0)), 0.006, black, 8)
    s.rod(h + Vector((0.055, 0, -0.005)), p1 + Vector((0.006, 0, 0)), 0.009, black, 8)
  # Handlebar and its stem.
  z = K['bar']
  parts.append(capsule(h1, top, 0.0135, mat=steel if city else black, sides=14))
  bar = top + Vector((0, -0.075 if not city else -0.035, 0.0))
  parts.append(capsule(top, bar, 0.015, mat=steel if city else black, sides=14))
  if race:
    for d in (-1, 1):
      parts.append(tube([bar, bar + Vector((d * 0.10, 0, 0.0)), bar + Vector((d * 0.185, -0.005, 0)), bar + Vector((d * 0.205, -0.07, -0.004)), bar + Vector((d * 0.208, -0.105, -0.05)), bar + Vector((d * 0.21, -0.075, -0.112)), bar + Vector((d * 0.212, 0.02, -0.128))], 0.0125, sides=12, steps=6, mat=black))
      parts.append(tube([bar + Vector((d * 0.205, -0.06, 0.0)), bar + Vector((d * 0.205, -0.115, 0.022)), bar + Vector((d * 0.205, -0.135, 0.055))], [0.016, 0.017, 0.012], sides=12, steps=5, mat=rubber))
      parts.append(tube([bar + Vector((d * 0.205, -0.125, 0.015)), bar + Vector((d * 0.206, -0.150, -0.04)), bar + Vector((d * 0.207, -0.135, -0.10))], [0.007, 0.006, 0.005], sides=8, steps=5, mat=steel))
  else:
    wide, back, rise = (0.29, 0.17, 0.045) if city else (0.37, 0.05, 0.02)
    grips = []
    for d in (-1, 1):
      end = bar + Vector((d * wide, back, rise * 0.6))
      pts = [bar, bar + Vector((d * 0.09, -0.012 if city else 0, rise * 0.6)), bar + Vector((d * wide * 0.74, back * 0.28, rise)), end - Vector((d * 0.02, back * 0.10, 0)), end] if city else [bar, bar + Vector((d * 0.10, 0, 0.004)), bar + Vector((d * 0.17, 0.01, rise)), end]
      parts.append(tube(pts, 0.011, sides=12, steps=5, mat=steel if city else black))
      a = (pts[-1] - pts[-2 if not city else -3]).normalized()
      parts.append(capsule(end - a * 0.10, end + a * 0.012, 0.0165, mat=seat if city else rubber, sides=14))
      s.rod(end - a * 0.14 + Vector((0, -0.012, -0.01)), end - a * 0.03 + Vector((0, -0.05, -0.014)), 0.0055, steel, 8)
      s.rod(end - a * 0.14 + Vector((0, 0, 0)), end - a * 0.14 + Vector((0, -0.014, -0.012)), 0.009, black, 8)
  if rough:  # brake discs
    for c in (f, h):
      parts.append(lathe([(0.062, -0.001), (0.082, -0.001), (0.082, 0.001), (0.062, 0.001), (0.062, -0.001)], sides=40, axis='x', at=c - Vector((0.040, 0, 0)), mat='steel'))
      for i in range(6):
        a = math.pi * i / 3
        s.rod(c - Vector((0.040, 0, 0)), c + Vector((-0.040, math.cos(a) * 0.066, math.sin(a) * 0.066)), 0.004, steel, 6)
    parts.append(box((0.022, 0.05, 0.05), at=f + Vector((-0.045, 0.055, 0.055)), bevel=0.006, mat=black))
    parts.append(box((0.022, 0.05, 0.05), at=h + Vector((-0.045, -0.055, 0.050)), bevel=0.006, mat=black))
    # Knobs of the tyres.
    for c in (f, h):
      for i in range(60):
        a = 2 * math.pi * i / 60
        n = Vector((0, math.cos(a), math.sin(a)))
        for x in ((-0.013, 0.013) if i % 2 else (0.0, 0.024, -0.024)):
          o = r - 0.0035 - (0.008 if abs(x) > 0.02 else 0)
          s.rod(c + n * (o - 0.004) + Vector((x, 0, 0)), c + n * (o + 0.0035) + Vector((x, 0, 0)), 0.006, rubber, 4)
  elif race:
    for c, y in ((crown, -0.022), (j.lerp(h, 0.16), 0.02)):
      parts.append(box((0.060, 0.022, 0.026), at=c + Vector((0, y, -0.004)), bevel=0.006, mat=black))
      for d in (-1, 1):
        s.rod(c + Vector((d * 0.026, y, 0)), c + Vector((d * 0.022, y, -0.045)), 0.006, black, 6)
  if city:
    # Mudguards on their stays, a rack, lamps, a guard over the chain, a stand.
    for c, a0, a1 in ((f, 25, 188), (h, -12, 158)):
      arc = [c + Vector((0, math.cos(math.radians(a)), math.sin(math.radians(a)))) * (r + 0.016) for a in np.linspace(a0, a1, 26)]
      prof = [(-0.030, -0.004), (-0.022, 0.005), (0, 0.009), (0.022, 0.005), (0.030, -0.004), (0.022, 0.002), (0, 0.006), (-0.022, 0.002)]
      parts.append(tube(arc, 1, curve=False, profile=[(x, -y) for x, y in prof], caps='flat', mat=paint))
      e = arc[-3] if c is f else arc[2]
      e2 = e if c is h else arc[2]
      for d in (-1, 1):
        s.rod(c + Vector((d * 0.055, 0, 0)), e2 + Vector((d * 0.027, 0, 0)), 0.0022, steel, 6)
        if c is f:
          s.rod(c + Vector((d * 0.055, 0, 0)), arc[-3] + Vector((d * 0.027, 0, 0)), 0.0022, steel, 6)
    zr = 2 * r + 0.055
    for d in (-1, 1):
      parts.append(tube([on_seat(zr) + Vector((d * 0.008, 0, 0)), (d * 0.055, h.y - 0.10, zr), (d * 0.055, h.y + 0.20, zr), (d * 0.02, h.y + 0.23, zr)], 0.0055, sides=8, steps=4, mat=steel))
      s.rod(h + Vector((d * 0.060, 0, 0)), (d * 0.055, h.y + 0.06, zr), 0.005, steel, 8)
    for y in np.linspace(h.y - 0.05, h.y + 0.17, 5):
      s.rod((-0.060, y, zr), (0.060, y, zr), 0.004, steel, 8)
    parts.append(box((0.07, 0.02, 0.035), at=(0, h.y + 0.235, zr - 0.012), bevel=0.006, mat=make('lamp', '#ff2a20', glow=1.5)))
    lamp = h0 + Vector((0, -0.085, 0.02))
    parts.append(lathe([(0, -0.045), (0.022, -0.036), (0.036, -0.008), (0.040, 0.025), (0.036, 0.028), (0.0, 0.020)], sides=28, axis='y', mat=steel))
    parts[-1].data.transform(Matrix.Translation(lamp) @ Matrix.Rotation(math.pi, 4, 'Z'))
    parts.append(sphere((0.034, 0.010, 0.034), at=lamp - Vector((0, 0.022, 0)), detail=3, mat=make('lamp', '#fff3d8', glow=3)))
    s.rod(lamp + Vector((0, 0.03, 0)), h0, 0.006, steel, 8)
    guard = [Vector((xc + 0.012, *(bb.yz + Vector((math.cos(a), math.sin(a))) * (ra + 0.014)))) for a in np.linspace(math.pi * 0.95, math.pi * 0.5, 12)] + [Vector((xc + 0.012, h.y + 0.01, h.z + rb + 0.014))]
    parts.append(tube(guard, 1, curve=False, caps='flat', profile=[(-0.010, -0.012), (0.004, -0.014), (0.004, 0.014), (-0.010, 0.012)], mat=paint))
    s.rod(guard[-1] - Vector((0.004, 0.02, 0)), h + Vector((0.05, -0.02, 0)), 0.004, steel, 6)
    s.rod(guard[4] - Vector((0.004, 0, 0)), bb.lerp(clamp_, 0.22), 0.004, steel, 6)
    foot = bb + Vector((-0.10, 0.10, -bz + 0.006))
    parts.append(capsule(bb + Vector((-0.025, 0.055, 0)), foot, 0.0075, mat=steel, sides=10))
    parts.append(sphere(0.022, at=bar + Vector((-0.13, 0.0, 0.055)), detail=3, mat=steel))
  parts.append(s.done('Thin parts'))
  body = combine.join(parts, name='Bicycle')
  return combine.group('Bike', body, at=at, rot=rot, on=on)


def _motorbike(color, at, rot, on):
  """A roadster with an air-cooled twin: everything hangs on a frame, as on the real one."""
  paint, steel, black, rubber = make('car paint', color), make('chrome'), make('matte plastic', '#141518', rough=0.45), make('rubber')
  alu, dark, seat = make('aluminium', rough=0.3), make('gunmetal'), make('black leather', bump=0.25)
  s, parts = Skin(), []
  V = lambda *p: Vector(p)
  rf, rb = 0.315, 0.315
  f, h = V(0, -0.72, rf), V(0, 0.72, rb)
  for c, w in ((f, 0.058), (h, 0.082)):
    r = c.z
    parts.append(lathe([(r - 0.105, -w * 0.72), (r - 0.07, -w * 0.98), (r - 0.035, -w), (r - 0.012, -w * 0.72), (r, 0), (r - 0.012, w * 0.72), (r - 0.035, w), (r - 0.07, w * 0.98), (r - 0.105, w * 0.72), (r - 0.105, -w * 0.72)], curve=False, axis='x', at=c, sides=72, mat=rubber, angle=60))
    R = r - 0.098
    parts.append(lathe([(R + 0.008, -w * 0.80), (R + 0.006, w * 0.80), (R - 0.014, w * 0.72), (R - 0.026, w * 0.25), (R - 0.026, -w * 0.25), (R - 0.014, -w * 0.72), (R + 0.008, -w * 0.80)], axis='x', at=c, sides=72, mat=black))
    for i in range(7):
      a = 2 * math.pi * i / 7
      for g in (-0.16, 0.16):
        s.rod(c + V(0, math.cos(a) * 0.035, math.sin(a) * 0.035), c + V(0, math.cos(a + g) * (R - 0.02), math.sin(a + g) * (R - 0.02)), 0.013, black, 8, 0.009)
    parts.append(cylinder(0.048, 0.13, at=c, axis='x', sides=32, bevel=0.004, mat=black))
    parts.append(cylinder(0.012, 0.24 if c is f else 0.30, at=c, axis='x', sides=20, bevel=0, mat=steel))
    for d in ((-1, 1) if c is f else (-1,)):
      x = d * (w + 0.012 if c is f else 0.068)
      q = 0.15 if c is f else 0.115
      parts.append(lathe([(q * 0.66, -0.0025), (q, -0.0025), (q, 0.0025), (q * 0.66, 0.0025), (q * 0.66, -0.0025)], sides=56, axis='x', at=c + V(x, 0, 0), mat='steel'))
      for i in range(6):
        a = math.pi * i / 3 + 0.2
        s.rod(c + V(x, 0, 0), c + V(x, math.cos(a) * q * 0.70, math.sin(a) * q * 0.70), 0.007, dark, 6)
      parts.append(box((0.042, 0.055, 0.10), at=c + V(x, q * 0.80 * (1 if c is f else -0.75), q * 0.42), bevel=0.012, mat=make('glossy plastic', '#c89b3c') if c is f else dark))
  # Fork: 65 degrees, two legs, two bridges.
  up = V(0, math.cos(math.radians(65)), math.sin(math.radians(65)))
  leg = lambda t, d: f + V(d * 0.098, 0.0, 0) + up * t
  for d in (-1, 1):
    parts.append(capsule(leg(-0.02, d), leg(0.34, d), 0.027, mat=black, sides=18))
    parts.append(capsule(leg(0.30, d), leg(0.73, d), 0.020, mat=steel, sides=18))
  for t in (0.46, 0.68):
    c = f + up * t
    parts.append(box((0.27, 0.085, 0.032), at=c + V(0, 0.02, 0), bevel=0.010, mat=black, rot=(-25, 0, 0)))
  neck = f + up * 0.57 + V(0, 0.055, 0)
  parts.append(capsule(neck - up * 0.10, neck + up * 0.10, 0.034, mat=black, sides=18))
  # Front mudguard, on the fork.
  arc = [f + V(0, math.cos(a), math.sin(a)) * (rf + 0.022) for a in np.linspace(math.radians(40), math.radians(150), 20)]
  prof = [(-0.070, 0.022), (-0.055, 0.0), (0, -0.012), (0.055, 0.0), (0.070, 0.022), (0.052, 0.005), (0, -0.007), (-0.052, 0.005)]
  parts.append(tube(arc, 1, curve=False, caps='flat', profile=prof, mat=paint))
  for d in (-1, 1):
    s.rod(arc[9] + V(d * 0.050, 0, 0.010), leg(0.27, d), 0.010, black, 8)
  # Frame: a cradle around the engine, a tail under the seat, a swing arm.
  pivot = V(0, 0.20, 0.42)
  for d in (-1, 1):
    parts.append(tube([neck - up * 0.05, V(d * 0.10, -0.30, 0.62), V(d * 0.13, -0.24, 0.32), V(d * 0.13, -0.10, 0.225), V(d * 0.13, 0.12, 0.235), V(d * 0.125, 0.22, 0.42), V(d * 0.12, 0.27, 0.66)], 0.017, sides=12, mat=black))
    parts.append(tube([neck + up * 0.02, V(d * 0.075, -0.10, 0.74), V(d * 0.12, 0.24, 0.68), V(d * 0.10, 0.60, 0.74), V(d * 0.05, 0.80, 0.80)], 0.016, sides=12, mat=black))
    parts.append(capsule(pivot + V(d * 0.105, 0, 0), h + V(d * 0.118, 0, 0), 0.028, 0.020, mat=alu, sides=16))
    a, b = h + V(d * 0.130, -0.08, 0.02), V(d * 0.120, 0.50, 0.715)  # spring legs
    s.rod(a, b, 0.011, steel, 12)
    n = 80
    parts.append(tube([a.lerp(b, 0.18 + 0.74 * i / n) + V(math.cos(i * 0.62) * 0.022, math.sin(i * 0.62) * 0.020, math.sin(i * 0.62) * 0.010) for i in range(n + 1)], 0.0045, curve=False, sides=6, mat=steel))
    parts.append(cylinder(0.026, 0.03, at=pivot + V(d * 0.125, 0, 0), axis='x', sides=24, bevel=0.003, mat=steel))
  parts.append(cylinder(0.030, 0.22, at=pivot, axis='x', sides=20, bevel=0, mat=alu))
  # Engine: crankcase, two finned cylinders side by side, covers.
  parts.append(box((0.27, 0.44, 0.20), at=(0, 0.0, 0.345), bevel=0.045, mat=alu))
  parts.append(cylinder(0.105, 0.33, at=(0, -0.075, 0.345), axis='x', sides=40, bevel=0.018, mat=alu))
  parts.append(cylinder(0.085, 0.35, at=(0, 0.115, 0.355), axis='x', sides=40, bevel=0.018, mat=dark))
  tilt = V(0, -0.16, 0.987)
  for i in range(9):
    c = V(0, -0.045, 0.445) + tilt * (0.0195 * i)
    parts.append(box((0.30, 0.205 if i % 9 < 7 else 0.19, 0.008), at=c, bevel=0.0025, rot=(9, 0, 0), mat=alu if i < 7 else dark))
  parts.append(box((0.26, 0.15, 0.20), at=V(0, -0.045, 0.52), bevel=0, rot=(9, 0, 0), mat=dark))
  parts.append(box((0.29, 0.17, 0.055), at=V(0, -0.075, 0.635), bevel=0.018, rot=(9, 0, 0), mat=alu))
  for d in (-1, 1):  # pipes run down in front and back along the side
    p = [V(d * 0.075, -0.135, 0.57), V(d * 0.085, -0.225, 0.545), V(d * 0.11, -0.275, 0.44), V(d * 0.15, -0.235, 0.27), V(d * 0.175, -0.05, 0.215), V(d * 0.180, 0.20, 0.225), V(d * 0.185, 0.36, 0.265)]
    parts.append(tube(p, 0.021, sides=16, mat=steel))
    parts.append(tube([p[-1] - V(0, 0.03, 0.008), p[-1] + V(d * 0.004, 0.05, 0.016), V(d * 0.19, 0.78, 0.35), V(d * 0.19, 0.84, 0.362)], [0.022, 0.042, 0.046, 0.032], sides=24, curve=False, caps='flat', mat=steel))
    parts.append(cylinder(0.027, 0.012, at=V(d * 0.19, 0.842, 0.362), axis='y', sides=20, bevel=0, mat=black))
    s.rod(V(d * 0.185, 0.55, 0.315), V(d * 0.12, 0.50, 0.70), 0.007, black, 8)
    parts.append(capsule(V(d * 0.10, 0.12, 0.30), V(d * 0.29, 0.12, 0.30), 0.013, mat=rubber, sides=12))
    parts.append(box((0.055, 0.20, 0.15), at=V(d * 0.115, 0.215, 0.56), bevel=0.022, mat=paint))
  _chain(s, (0.17, 0.375), h.yz, 0.036, 0.095, 0.092, dark, pitch=0.022, thick=0.008)
  parts.append(cylinder(0.092, 0.008, at=h + V(0.092, 0, 0), axis='x', sides=40, bevel=0, mat=dark))
  parts.append(cylinder(0.036, 0.10, at=V(0.06, 0.17, 0.375), axis='x', sides=24, bevel=0, mat=dark))
  # Tank, seat, tail.
  parts.append(loft([(0, -0.37, 0.835, 0.075, 0.060, 0.2), (0, -0.30, 0.845, 0.125, 0.095, 0.25), (0, -0.16, 0.845, 0.150, 0.110, 0.3), (0, 0.0, 0.822, 0.130, 0.095, 0.3), (0, 0.11, 0.79, 0.085, 0.062, 0.3)], sides=40, mat=paint))
  parts.append(cylinder(0.034, 0.02, at=(0, -0.20, 0.957), sides=28, bevel=0.004, mat=steel))
  parts.append(loft([(0, 0.07, 0.785, 0.085, 0.032, 0.5), (0, 0.22, 0.775, 0.128, 0.042, 0.5), (0, 0.42, 0.785, 0.135, 0.045, 0.5), (0, 0.62, 0.818, 0.115, 0.042, 0.5), (0, 0.74, 0.838, 0.085, 0.030, 0.5)], sides=36, mat=seat))
  arc = [h + V(0, math.cos(a), math.sin(a)) * (rb + 0.055) for a in np.linspace(math.radians(15), math.radians(118), 18)]
  parts.append(tube(arc, 1, curve=False, caps='flat', profile=[(x * 1.35, y) for x, y in prof], mat=paint))
  s.rod(arc[8] - V(0, 0, 0.03), V(0, 0.79, 0.80), 0.014, black, 8)
  s.rod(V(-0.055, 0.79, 0.80), V(0.055, 0.79, 0.80), 0.014, black, 8)
  parts.append(box((0.10, 0.045, 0.055), at=arc[4] + V(0, 0.008, 0.008), bevel=0.012, mat=make('lamp', '#ff2018', glow=1.6)))
  parts.append(box((0.19, 0.008, 0.13), at=arc[1] + V(0, 0.022, 0.0), bevel=0, rot=(12, 0, 0), mat='#e9ebe7'))
  # Lamp, clocks, handlebar, mirrors, blinkers.
  lamp = f + up * 0.60 + V(0, -0.115, -0.01)
  bowl = lathe([(0, -0.10), (0.05, -0.088), (0.085, -0.045), (0.096, 0.015), (0.100, 0.022), (0.094, 0.032), (0.086, 0.024), (0, 0.018)], sides=44, axis='y', mat=black)
  bowl.data.transform(Matrix.Translation(lamp) @ Matrix.Rotation(math.pi, 4, 'Z'))
  parts += [bowl, torus(0.093, 0.0075, at=lamp - V(0, 0.026, 0), axis='y', sides=48, mat=steel), sphere((0.086, 0.020, 0.086), at=lamp - V(0, 0.018, 0), detail=3, mat=make('lamp', '#fff6e4', glow=2.2))]
  head = f + up * 0.74
  for d in (-1, 1):
    s.rod(lamp + V(d * 0.085, 0.02, 0), leg(0.60, d), 0.012, black, 8)
    c = f + up * 0.76 + V(d * 0.055, -0.075, 0.005)
    parts.append(cylinder(0.042, 0.045, at=c, axis='y', sides=32, bevel=0.005, mat=steel))
    parts.append(cylinder(0.037, 0.004, at=c + V(0, 0.024, 0), axis='y', sides=32, bevel=0, mat=black))
    s.rod(c, f + up * 0.68, 0.010, black, 8)
    s.rod(V(d * 0.05, *(f + up * 0.68).yz), V(d * 0.05, *head.yz) + V(0, 0.02, 0.01), 0.014, black, 10)
    g = head + V(d * 0.37, 0.12, 0.075)
    parts.append(tube([head + V(0, 0.02, 0.01), head + V(d * 0.08, 0.02, 0.012), head + V(d * 0.19, 0.045, 0.080), g - V(d * 0.12, 0.035, 0.0), g], 0.0125, sides=12, mat=steel))
    a = V(d * 0.12, 0.035, 0).normalized()
    parts.append(capsule(g - a * 0.115, g + a * 0.01, 0.019, mat=rubber, sides=16))
    s.rod(g - a * 0.15, g - a * 0.15 + V(0, -0.03, 0), 0.012, black, 8)
    s.rod(g - a * 0.15 + V(0, -0.028, 0), g - a * 0.0 + V(0, -0.075, -0.005), 0.006, steel, 8)
    m = g - a * 0.15 + V(d * 0.04, -0.03, 0.20)
    parts.append(tube([g - a * 0.15, g - a * 0.15 + V(0, -0.02, 0.10), m], 0.006, sides=8, mat=black))
    parts.append(sphere((0.066, 0.016, 0.042), at=m, detail=3, mat=black))
    parts.append(sphere((0.058, 0.006, 0.035), at=m + V(0, 0.013, 0), detail=3, mat=steel))
    for p, q in ((leg(0.56, d), leg(0.56, d) + V(d * 0.09, -0.02, 0)), (V(d * 0.05, 0.79, 0.80), V(d * 0.15, 0.80, 0.80))):
      s.rod(p, q, 0.007, black, 8)
      parts.append(sphere((0.026, 0.032, 0.022), at=q, detail=2, mat=make('glossy plastic', '#ee8a12')))
  # Side stand.
  parts.append(capsule(V(-0.13, 0.06, 0.24), V(-0.24, 0.14, 0.012), 0.011, mat=black, sides=10))
  parts.append(s.done('Thin parts'))
  body = combine.join(parts, name='Motorbike')
  return combine.group('Bike', body, at=at, rot=rot, on=on)
