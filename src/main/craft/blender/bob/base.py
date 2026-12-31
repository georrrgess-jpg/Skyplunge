"""What all of the kit stands on: colours, names, placing, measuring. Objects keep a scale of 1, so that bevels, textures and
exports are true; `at` is the middle, `on` puts the lowest point at a height or onto a thing."""
import colorsys
import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

NAMED = {
  'white': '#f4f4f2', 'black': '#141416', 'grey': '#808488', 'gray': '#808488', 'light grey': '#c4c7ca', 'dark grey': '#3a3d42', 'charcoal': '#2a2c30', 'silver': '#c8ccd0',
  'red': '#c9281f', 'dark red': '#7d1414', 'orange': '#ea7317', 'yellow': '#f5c518', 'gold': '#d9a441', 'green': '#3d9a46', 'dark green': '#1f5a33', 'lime': '#9ccc3c', 'olive': '#77803a', 'mint': '#a8e0c8',
  'teal': '#16847f', 'turquoise': '#2fb8b0', 'cyan': '#27b6d8', 'sky blue': '#7ec4ea', 'light blue': '#9fd0f0', 'blue': '#2563c4', 'navy': '#1b2a4e', 'purple': '#7540a8', 'violet': '#8557c9', 'lavender': '#bcaee6',
  'pink': '#f092b0', 'magenta': '#cf2b82', 'coral': '#f4785e', 'peach': '#fac5a0', 'brown': '#6f4326', 'dark brown': '#3f2616', 'light brown': '#a97548', 'tan': '#cda97a', 'beige': '#e4d5b7', 'cream': '#f6ecd5', 'ivory': '#f3ecdc',
  'maroon': '#6b1c2b', 'sand': '#dcc290', 'skin': '#e8b48f',
}


def rgb(color, default='#b0b0b0'):
  """Any colour as linear r, g, b: '#e07020', 'dark green', (0.9, 0.4, 0.1) as seen on a screen."""
  color = default if color is None else color
  if isinstance(color, str):
    c = NAMED.get(color.strip().lower().replace('-', ' '), color.strip())
    c = c.lstrip('#')
    if len(c) == 3:
      c = ''.join(x * 2 for x in c)
    try:
      v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    except ValueError:
      raise ValueError(f'“{color}” is not a colour I know; write it as "#rrggbb"') from None
  else:
    v = [min(1, max(0, float(x))) for x in list(color)[:3]]
  return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v)


def shade(color, light=1.0, sat=1.0):
  """The same colour lighter or darker, as a tuple again: shade('oak', 0.8)."""
  c = rgb(color)
  s = [12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055 for x in c]
  h, l, q = colorsys.rgb_to_hls(*s)
  return colorsys.hls_to_rgb(h, min(1, l * light), min(1, q * sat))


def vec(p, z=0.0):
  if isinstance(p, bpy.types.Object):  # “about=shaft” means where the shaft is
    return bounds(p).centre
  p = tuple(p)
  return Vector((*p, z)) if len(p) == 2 else Vector(p)


def flat(things):
  """One list of objects, whatever was given: an object, a list of lists, None."""
  if things is None:
    return []
  if isinstance(things, bpy.types.Object):
    return [things]
  return [o for t in things for o in flat(t)]


def tree(things):
  """These and all that hangs on them."""
  out, todo = [], flat(things)
  while todo:
    o = todo.pop(0)
    if o not in out:
      out.append(o)
      todo += list(o.children)
  return out


def meshes(things):
  return [o for o in tree(things) if o.type == 'MESH']


def world(o):
  """Where it is, without waiting for Blender to work it out."""
  m = o.matrix_basis.copy()
  if o.parent:
    m = world(o.parent) @ o.matrix_parent_inverse @ m
  return m


def corners(things, most=4000):
  """Points of all meshes in the world, thinned out when there are very many."""
  out = []
  for o in meshes(things):
    m, vs = world(o), o.data.vertices
    step = max(1, len(vs) // most)
    out += [m @ vs[i].co for i in range(0, len(vs), step)]
    if step > 1:
      out += [m @ Vector(c) for c in _box(o)]
  return out


def _box(o):
  import numpy as np
  n = len(o.data.vertices)
  if not n:
    return []
  a = np.empty(n * 3, np.float32)
  o.data.vertices.foreach_get('co', a)
  a = a.reshape(-1, 3)
  # The real points at the six ends, not the corners of the box, which nothing may reach.
  return [tuple(a[i]) for k in range(3) for i in (a[:, k].argmin(), a[:, k].argmax())]


def footed(o, points):
  """Points of a thing without what is under its foot: the roots of a tree."""
  if not o.get('bob_roots') or not o.parent:
    return points
  z = world(o.parent).translation.z
  return [p if p.z >= z else Vector((p.x, p.y, z)) for p in points]


class Bounds:
  """lo, hi, size, centre of something; .top, .bottom, .left, .right, .front, .back as numbers."""
  def __init__(self, points):
    ps = points or [Vector((0, 0, 0))]
    self.lo = Vector([min(p[i] for p in ps) for i in range(3)])
    self.hi = Vector([max(p[i] for p in ps) for i in range(3)])
    self.size = self.hi - self.lo
    self.centre = self.center = (self.lo + self.hi) / 2
    self.left, self.front, self.bottom = self.lo
    self.right, self.back, self.top = self.hi
    self.most = max(self.size)

  def __repr__(self):
    return f'Bounds(size={tuple(round(x, 4) for x in self.size)}, centre={tuple(round(x, 4) for x in self.centre)})'


def bounds(things):
  import numpy as np
  lo, hi = [], []
  for o in meshes(things):
    n = len(o.data.vertices)
    if n:
      a, m = np.empty(n * 3, np.float32), np.array(world(o))
      o.data.vertices.foreach_get('co', a)
      a = a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
      lo.append(a.min(axis=0))
      hi.append(a.max(axis=0))
  return Bounds([Vector(np.min(lo, axis=0).tolist()), Vector(np.max(hi, axis=0).tolist())] if lo else [])


def euler(rot):
  return Euler([math.radians(a) for a in rot], 'XYZ')


def seat(on):
  """Where one sits on it, in the world, if it is made for that."""
  o = on[0] if isinstance(on, (list, tuple)) and len(on) == 1 else on
  s = o.get('bob_seat') if isinstance(o, bpy.types.Object) else None
  return world(o) @ Vector(s) if s is not None else None


def level(on):
  if isinstance(on, (int, float)):
    return float(on)
  s = seat(on)
  return s.z if s is not None else bounds(on).top


def link(o):
  bpy.context.scene.collection.objects.link(o)
  return o


def activate(o):
  for x in bpy.context.view_layer.objects:
    if x.select_get():
      x.select_set(False)
  o.select_set(True)
  bpy.context.view_layer.objects.active = o


def sharp(me, angle):
  """Edges steeper than this stay edges. Blender 4.0 and older have another word for it."""
  if hasattr(me, 'set_sharp_from_angle'):
    me.set_sharp_from_angle(angle=angle)
  else:
    me.use_auto_smooth, me.auto_smooth_angle = True, angle


def smooth(o, angle=35):
  """Smooth where it is round, sharp where there is an edge."""
  me = o.data
  if len(me.polygons):
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if angle < 179:
      sharp(me, math.radians(angle))
    me.update()
  return o


def flat_shaded(o):
  o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons))
  o.data.update()
  return o


def outward(me):
  """All faces look outwards."""
  bm = bmesh.new()
  bm.from_mesh(me)
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  bm.to_mesh(me)
  bm.free()


def solid(name, verts, faces, fix=True):
  me = bpy.data.meshes.new(name)
  me.from_pydata([tuple(v) for v in verts], [], faces)
  me.validate()
  if fix:
    outward(me)
  me.update()
  return link(bpy.data.objects.new(name, me))


def from_bm(name, bm, fix=True):
  if fix:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  me = bpy.data.meshes.new(name)
  bm.to_mesh(me)
  bm.free()
  return link(bpy.data.objects.new(name, me))


def apply(o):
  """Everything that hangs on it as a modifier becomes real mesh."""
  if o.type != 'MESH' or o.modifiers:
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if o.type == 'MESH':
      old = o.data
      o.modifiers.clear()
      o.data = me
      if not old.users:
        bpy.data.meshes.remove(old)
    else:
      n = bpy.data.objects.new(o.name, me)
      n.matrix_basis, n.parent, n.matrix_parent_inverse = o.matrix_basis.copy(), o.parent, o.matrix_parent_inverse.copy()
      link(n)
      bpy.data.objects.remove(o)
      return n
  return o


def bevel(o, width=None, segments=3, angle=40):
  """Soft edges that catch the light. Without a width it is chosen by the size of the thing."""
  s = sorted(max(x, 1e-9) for x in Bounds([Vector(c) for c in _box(o)]).size)
  w = min(s[1] * 0.02, s[0] * 0.2) if width is None or width is True else min(float(width), s[0] * 0.499)
  if w > 1e-7:
    m = o.modifiers.new('Bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit, m.harden_normals, m.use_clamp_overlap = w, segments, 'ANGLE', math.radians(angle), True, True
    m.miter_outer = 'MITER_ARC'
  return o


def subdivide(o, levels=2):
  m = o.modifiers.new('Subdivision', 'SUBSURF')
  m.levels = m.render_levels = levels
  return o


def finish(o, name=None, at=(0, 0, 0), rot=None, on=None, mat=None, edge=None, soft=0, angle=35, parent=None, seg=3):
  """The last steps that every new thing has in common."""
  from .materials import paint
  if name:
    o.name = name
    if o.data:
      o.data.name = name
  if o.type == 'MESH':
    if soft:
      subdivide(o, soft)
      smooth(o, 180)
      apply(o)
    else:
      smooth(o, angle)
      if edge or edge is None:
        bevel(o, edge, seg)
  at = vec(at)
  o.location = at
  if rot is not None:
    o.rotation_euler = euler(rot)
  if on is not None:
    o.location.z += level(on) - bounds(o).bottom
  if mat is not None:
    paint(o, mat)
  if parent is not None:
    hang(o, parent)
  return o


def hang(o, parent):
  """Ties it to another thing where it is; it moves along from then on."""
  m = world(o)
  o.parent = parent
  o.matrix_parent_inverse = world(parent).inverted()
  o.matrix_basis = m
  return o


def tag(things, key, value=True):
  for o in tree(things):
    o[key] = value
  return things


def subjects():
  """What the picture is about: all meshes that are not floor, backdrop or sky."""
  return [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.get('bob_set') and not o.hide_render]


def on_floor():
  return [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.get('bob_set')]


def clamp(x, a=0.0, b=1.0):
  return min(b, max(a, x))


def spline(points, steps=8, closed=False):
  """A smooth line through all points (centripetal, so that it does not overshoot). Points may have any number of values."""
  P = [tuple(map(float, p)) for p in points]
  if len(P) < 3 and not closed:
    return P
  n = len(P)
  out = []
  def get(i):
    if closed:
      return P[i % n]
    if i < 0:
      return tuple(2 * a - b for a, b in zip(P[0], P[1]))
    if i >= n:
      return tuple(2 * a - b for a, b in zip(P[-1], P[-2]))
    return P[i]
  for i in range(n if closed else n - 1):
    p = [get(i - 1), get(i), get(i + 1), get(i + 2)]
    t = [0.0]
    for a, b in zip(p, p[1:]):
      t.append(t[-1] + max(1e-6, math.dist(a, b)) ** 0.5)
    for s in range(steps):
      u = t[1] + (t[2] - t[1]) * s / steps
      mix = lambda a, b, ta, tb: tuple((tb - u) / (tb - ta) * x + (u - ta) / (tb - ta) * y for x, y in zip(a, b))
      a1, a2, a3 = mix(p[0], p[1], t[0], t[1]), mix(p[1], p[2], t[1], t[2]), mix(p[2], p[3], t[2], t[3])
      b1, b2 = mix(a1, a2, t[0], t[2]), mix(a2, a3, t[1], t[3])
      out.append(mix(b1, b2, t[1], t[2]))
  if not closed:
    out.append(P[-1])
  return out
