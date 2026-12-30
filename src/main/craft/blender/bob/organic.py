"""Soft and grown shapes: melting parts into one skin, blobs, shaping by a rule, bending, twisting, noise."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise as mnoise
from mathutils.bvhtree import BVHTree

from . import base, combine
from .base import bounds, finish, flat, meshes, vec, world


def blob(balls, at=(0, 0, 0), detail=40, **k):
  """Melted balls, [(x, y, z, r), …], a negative r takes away: clouds, dough, puddles, slime."""
  mb = bpy.data.metaballs.new('Blob')
  size = max(max(abs(c) + abs(b[3]) for c in b[:3]) for b in balls)
  mb.resolution = mb.render_resolution = size * 2 / detail
  mb.threshold = 0.5
  for x, y, z, r in balls:
    e = mb.elements.new()
    e.co, e.radius, e.use_negative = (x, y, z), abs(r) * 1.55, r < 0
  o = base.apply(base.link(bpy.data.objects.new('Blob', mb)))
  base.outward(o.data)
  return finish(o, at=at, edge=0, angle=180, **k)


def fuse(*things, detail=140, soft=6, blend=0.5, name='Body', mat=None, keep_colors=True):
  """Melts parts into one skin without a seam, the way to living things. The colours of the parts flow into each other.
  detail: how fine (80 to 220); soft: how much the joints are smoothed; blend 0 keeps the colours sharp, 1 lets them run."""
  from .materials import color_of, make
  parts = [base.apply(o) for o in meshes(things)]
  size = bounds(parts).most
  cell = size / detail
  sources = []
  for o in parts:
    m = world(o)
    verts = [m @ v.co for v in o.data.vertices]
    cols = [color_of(s) for s in o.data.materials] or [color_of(None)]
    sources.append((BVHTree.FromPolygons(verts, [list(p.vertices) for p in o.data.polygons]), [cols[min(p.material_index, len(cols) - 1)] for p in o.data.polygons]))
  verts, faces = [], []
  for o in parts:
    m, n = world(o), len(verts)
    verts += [m @ v.co for v in o.data.vertices]
    faces += [[n + i for i in p.vertices] for p in o.data.polygons]
  o = base.solid(name, verts, faces, fix=False)
  r = o.modifiers.new('Melt', 'REMESH')
  r.mode, r.voxel_size, r.adaptivity = 'VOXEL', cell, 0
  base.apply(o)
  if soft:
    s = o.modifiers.new('Soft', 'SMOOTH')
    s.factor, s.iterations = 0.5, int(soft)
    base.apply(o)
  _biggest(o)
  if keep_colors:
    layer = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    reach, data = cell * (0.35 + 3.0 * blend), []
    import numpy as np
    whole = BVHTree.FromPolygons(verts, faces)
    for v in o.data.vertices:
      low = whole.find_nearest(v.co)[3]
      near, far = [], low * 1.0001 + reach * 3
      for tree, cols in sources:
        hit = tree.find_nearest(v.co, far)
        if hit[0] is not None:
          near.append((hit[3], cols[hit[2]]))
      w = [(math.exp(-((d - low) / reach) ** 2 * 2), c) for d, c in near if d - low < reach * 3]
      t = sum(x for x, _ in w)
      data += [sum(x * c[i] for x, c in w) / t for i in range(3)] + [1.0]
    layer.data.foreach_set('color', np.array(data, np.float32))
  combine.remove(parts)
  base.smooth(o, 180)
  o.data.materials.clear()
  base_mat = make(mat or 'fur', color='attribute' if keep_colors else None)
  o.data.materials.append(base_mat)
  return o


def _biggest(o):
  """Crumbs that the melting left inside or beside it go away."""
  bm = bmesh.new()
  bm.from_mesh(o.data)
  seen, lumps = set(), []
  for f in bm.faces:
    if f in seen:
      continue
    todo, lump = [f], []
    seen.add(f)
    while todo:
      x = todo.pop()
      lump.append(x)
      for e in x.edges:
        for g in e.link_faces:
          if g not in seen:
            seen.add(g)
            todo.append(g)
    lumps.append(lump)
  lumps.sort(key=len, reverse=True)
  bad = [f for l in lumps[1:] if len(l) < len(lumps[0]) * 0.02 for f in l]
  if bad:
    bmesh.ops.delete(bm, geom=bad, context='FACES')
  bm.to_mesh(o.data)
  bm.free()


def shape(things, rule):
  """Moves every point by a rule: rule(p) gives the new place of the point p (x, y, z in the world), like a sculptor's hand."""
  for o in meshes(things):
    base.apply(o)
    m = world(o)
    back = m.inverted()
    for v in o.data.vertices:
      v.co = back @ vec(rule(m @ v.co))
    o.data.update()
  return things


def rough(things, strength=0.05, scale=1.0, seed=0, octaves=4, sharp=False):
  """Uneven like stone, bark or dough. strength and scale are lengths: how high the bumps are and how far apart."""
  off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
  for o in meshes(things):
    base.apply(o)
    m, mr = world(o), world(o).to_3x3().inverted()
    o.data.update()
    new = []
    for v in o.data.vertices:
      p = (m @ v.co) / scale + off
      h = mnoise.multi_fractal(p, 1.0, 2.0, octaves) - 1 if sharp else mnoise.fractal(p, 0.8, 2.0, octaves)
      new.append(v.co + mr @ (m.to_3x3() @ v.normal).normalized() * h * strength)
    for v, c in zip(o.data.vertices, new):
      v.co = c
    o.data.update()
  return things


def refine(things, size=None, times=1):
  """More points, so that shape, bend and rough have something to work with. size: longest edge that may stay."""
  for o in meshes(things):
    base.apply(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    if size is None:
      bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2 ** times - 1, use_grid_fill=True)
    else:
      for _ in range(7):
        long = [e for e in bm.edges if e.calc_length() > size]
        if not long or len(bm.verts) > 200000:
          break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data)
    bm.free()
    base.smooth(o)
  return things


def bend(things, degrees=45, along='z', to='x'):
  """Bends it evenly: along is its long direction, to is where the end goes. Its lower end stays where it is."""
  b, i, j = bounds(things), 'xyz'.index(along), 'xyz'.index(to)
  length, a = max(b.size[i], 1e-9), math.radians(degrees)
  if abs(a) < 1e-5:
    return things
  refine(things, length / 24)
  R, lo, mid = length / a, b.lo[i], b.centre[j]
  def rule(p):
    t, d, q = (p[i] - lo) / R, p[j] - mid, p.copy()
    q[i], q[j] = lo + (R - d) * math.sin(t), mid + R - (R - d) * math.cos(t)
    return q
  return shape(things, rule)


def twist(things, degrees=90, along='z'):
  b, i = bounds(things), 'xyz'.index(along)
  length = max(b.size[i], 1e-9)
  refine(things, length / 32)
  j, k = [x for x in range(3) if x != i]
  def rule(p):
    a, x, y, q = math.radians(degrees) * (p[i] - b.lo[i]) / length, p[j] - b.centre[j], p[k] - b.centre[k], p.copy()
    q[j], q[k] = b.centre[j] + x * math.cos(a) - y * math.sin(a), b.centre[k] + x * math.sin(a) + y * math.cos(a)
    return q
  return shape(things, rule)


def taper(things, top=0.5, along='z', bottom=1.0):
  """Narrower or wider towards the end."""
  b, i = bounds(things), 'xyz'.index(along)
  def rule(p):
    f, q = bottom + (top - bottom) * (p[i] - b.lo[i]) / max(b.size[i], 1e-9), p.copy()
    for x in range(3):
      if x != i:
        q[x] = b.centre[x] + (p[x] - b.centre[x]) * f
    return q
  return shape(things, rule)


def drape(over, size=(2, 2), at=None, thick=0.01, cells=70, seconds=2.0, name='Cloth', mat='cotton'):
  """A cloth that has fallen over things: tablecloths, blankets, a sheet over a ghost. `over`: what it lies on; the floor is at 0."""
  from .solids import sheet
  b = bounds(over)
  c = sheet(size, cells=cells, at=(*(at or (b.centre.x, b.centre.y)), b.top + 0.02 * b.most))
  sc = bpy.context.scene
  hard = []
  for o in meshes(over):
    m = o.modifiers.new('Hard', 'COLLISION')
    o.collision.thickness_outer = b.most * 0.004
    o.collision.cloth_friction = 25
    hard.append((o, m))
  m = c.modifiers.new('Cloth', 'CLOTH')
  s = m.settings
  s.quality, s.mass, s.tension_stiffness, s.compression_stiffness, s.bending_stiffness = 6, 0.3, 15, 15, 0.4
  m.collision_settings.distance_min = b.most * 0.004
  m.collision_settings.use_self_collision = False
  end = max(10, int(24 * seconds))
  m.point_cache.frame_start, m.point_cache.frame_end = 1, end
  was = sc.frame_current
  for f in range(1, end + 1):
    sc.frame_set(f)
  base.apply(c)
  sc.frame_set(was)
  for o, x in hard:
    o.modifiers.remove(x)
  k = c.modifiers.new('Smooth', 'SMOOTH')
  k.factor, k.iterations = 0.5, 4
  base.apply(c)
  low = b.bottom + thick
  for v in c.data.vertices:
    v.co.z = max(v.co.z, low - c.location.z)
  t = c.modifiers.new('Thickness', 'SOLIDIFY')
  t.thickness, t.offset = thick, 1
  base.apply(c)
  base.subdivide(c, 1)
  base.apply(c)
  return finish(c, name=name, at=c.location, edge=0, angle=180, mat=mat)


def skin(points, bones=None, r=0.1, soft=2, **k):
  """A body grown around a stick figure: points {name: (x, y, z, r)} or a list, bones [(a, b), …]: branches, corals, hands."""
  names = list(points) if isinstance(points, dict) else list(range(len(points)))
  P = [tuple(points[n]) for n in names]
  me = bpy.data.meshes.new('Skin')
  me.from_pydata([p[:3] for p in P], [(names.index(a), names.index(b)) for a, b in (bones or list(zip(names, names[1:])))], [])
  o = base.link(bpy.data.objects.new('Skin', me))
  o.modifiers.new('Skin', 'SKIN')
  for d, p in zip(me.skin_vertices[0].data, P):
    q = p[3] if len(p) > 3 else r
    d.radius = (q, q)
  me.skin_vertices[0].data[0].use_root = True
  base.subdivide(o, soft)
  base.apply(o)
  return finish(o, edge=0, angle=180, **k)
