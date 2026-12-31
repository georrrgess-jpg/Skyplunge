"""Putting things together: cutting, joining, copies in rows and rings, mirrored halves, laying things on others, scattering."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import base
from .base import bounds, euler, flat, hang, meshes, vec, world


def _bool(o, tools, how):
  """The boolean goes in before the bevel, so that new edges become soft too."""
  tools = [base.apply(t) for t in meshes(tools)]
  if any(t.name.startswith('Text') or t.get('bob_text') for t in tools):  # a bevel would tear the thin bridges between letters
    base.apply(o)
  mods = [(m.width, m.segments, m.angle_limit) for m in o.modifiers if m.type == 'BEVEL']
  o.modifiers.clear()
  before = len(o.data.polygons)
  for t in tools:
    old, m = o.data.copy(), o.modifiers.new('Cut', 'BOOLEAN')
    m.operation, m.solver, m.object, m.use_self = how, 'EXACT', t, True
    if len(t.data.materials) and hasattr(m, 'material_mode'):
      m.material_mode = 'TRANSFER'
    base.apply(o)
    if not len(o.data.polygons):  # it went wrong rather than cutting all away
      o.data = old
  bm = bmesh.new()
  bm.from_mesh(o.data)
  bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(bounds(o).most, 1e-6) * 1e-5)
  bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=max(bounds(o).most, 1e-6) * 1e-6)
  bmesh.ops.dissolve_limit(bm, angle_limit=0.004, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
  loose = [v for v in bm.verts if not v.link_faces]
  if loose:
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
  bm.to_mesh(o.data)
  bm.free()
  base.smooth(o, 35)
  for w, s, a in mods:
    base.bevel(o, w, s, math.degrees(a))
  return o


def cut(thing, *tools, keep=False):
  """Takes the shape of the tools out of the thing. They are gone afterwards unless keep=True."""
  tools = meshes(tools)
  for o in meshes(thing):
    _bool(o, tools, 'DIFFERENCE')
  if not keep:
    remove(tools)
  return thing


def union(*things, name=None):
  """One clean solid out of several that overlap, as a printer needs it."""
  first, *rest = meshes(things)
  base.apply(first)
  _bool(first, rest, 'UNION')
  remove(rest)
  if name:
    first.name = name
  return first


def overlap(a, *others):
  """Only what is in both."""
  _bool(a, others, 'INTERSECT')
  remove(others)
  return a


def remove(things):
  for o in base.tree(things):
    bpy.data.objects.remove(o)


def join(*things, name=None):
  """Several objects become one; each keeps its materials. They are not melted together, see union and fuse."""
  objs = [base.apply(o) for o in meshes(things)]
  bpy.context.view_layer.update()
  base.activate(objs[0])
  for o in objs:
    o.select_set(True)
  bpy.ops.object.join()
  if name:
    objs[0].name = objs[0].data.name = name
  return objs[0]


def group(name, *things, at=(0, 0, 0), rot=None, scale=1, on=None):
  """A handle for several things, so that they move, turn and are copied as one. They are built around (0, 0, 0) first."""
  e = base.link(bpy.data.objects.new(name, None))
  e.empty_display_size = 0.1
  tops = flat(things)
  for o in tops:
    if o.parent is None or o.parent not in base.tree(tops):
      hang(o, e)
  if scale != 1:
    resize(e, scale)
  e.location = vec(at)
  if rot is not None:
    e.rotation_euler = euler(rot)
  if on is not None:
    e.location.z += base.level(on) - bounds(e).bottom
  return e


def resize(things, factor, about=(0, 0, 0)):
  """Makes it bigger or smaller, for real, so that the scale stays 1. factor: a number or (x, y, z)."""
  f = Matrix.Diagonal((*((factor,) * 3 if isinstance(factor, (int, float)) else factor), 1))
  for t in flat(things):
    for o in base.tree(t):
      if o is t:
        o.data and o.data.users > 1 and setattr(o, 'data', o.data.copy())
      else:
        o.data and o.data.users > 1 and setattr(o, 'data', o.data.copy())
        m = f @ o.matrix_parent_inverse @ o.matrix_basis
        if f.determinant() < 0:  # a rotation cannot hold a reflection: that goes into the mesh
          g = Matrix.Diagonal([math.copysign(1, f[i][i]) for i in range(3)] + [1])
          m = m @ g
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.location, o.rotation_euler = m.translation, m.to_euler()
      if o.type in ('MESH', 'CURVE', 'ARMATURE'):
        r = o.matrix_basis.to_3x3().to_4x4() if o is not t else Matrix.Identity(4)
        o.data.transform(r.inverted() @ f @ (r if f.determinant() > 0 or o is t else g @ r @ g))
        if f.determinant() < 0 and o.type == 'MESH':
          o.data.flip_normals()
      for m in o.modifiers:
        if m.type == 'BEVEL':
          m.width *= abs(f.determinant()) ** (1 / 3)
  return things


def move(things, by=None, to=None):
  """by: how far; to: the place, as at= was when it was made; for several at once where their middle goes. Two numbers keep the height."""
  objs = flat(things)
  if by is not None:
    d = vec(by)
  else:
    c = world(objs[0]).translation if len(objs) == 1 else bounds(objs).centre
    d = Vector((*to, c.z)) - c if len(to) == 2 else vec(to) - c
  for o in objs:
    m = Matrix.Translation(d) @ world(o)
    _put(o, m)
  return things


def _put(o, m):
  o.matrix_basis = (world(o.parent) @ o.matrix_parent_inverse).inverted() @ m if o.parent else m


def turn(things, rot, about=None):
  """Turns by degrees (x, y, z) about a point, else about its own middle."""
  objs = flat(things)
  c = vec(about) if about is not None else bounds(objs).centre
  r = Matrix.Translation(c) @ euler(rot).to_matrix().to_4x4() @ Matrix.Translation(-c)
  for o in objs:
    _put(o, r @ world(o))
  return things


def copy(thing, at=None, by=None, rot=None, mat=None):
  """Another one of it, with all that hangs on it. at: where its origin goes; by: how far from the first; rot: turned by."""
  def one(o, parent):
    n = o.copy()
    base.link(n)
    n.animation_data_clear()
    if parent:
      n.parent, n.matrix_parent_inverse = parent, o.matrix_parent_inverse.copy()
    for c in o.children:
      one(c, n)
    return n
  out = [one(o, o.parent) for o in flat(thing)]
  for n in out:
    if at is not None:
      n.location = vec(at)
    if by is not None:
      n.location += vec(by)
    if rot is not None:
      n.rotation_euler = (euler(rot).to_matrix() @ n.rotation_euler.to_matrix()).to_euler()
    if mat is not None:
      from .materials import paint
      for m in meshes(n):
        m.data = m.data.copy()
      paint(n, mat)
  return out[0] if isinstance(thing, bpy.types.Object) else out


def row(thing, n, step):
  """n of them in a line, step = (x, y, z) from one to the next. Gives back all, the first included."""
  return [thing] + [copy(thing, by=vec(step) * i) for i in range(1, n)]


def ring(thing, n, axis='z', about=(0, 0, 0), sweep=360, face=True):
  """n of them around a point, the first where it is. face=False: they keep looking the same way."""
  out, c = [thing], vec(about)
  step = sweep / n if sweep % 360 == 0 else sweep / max(1, n - 1)
  for i in range(1, n):
    r = Matrix.Rotation(math.radians(step * i), 4, axis.upper())
    o = copy(thing)
    for x, y in zip(flat(o), flat(thing)):
      m = world(y)
      _put(x, Matrix.Translation(c) @ r @ Matrix.Translation(-c) @ m if face else Matrix.Translation(r @ (m.translation - c) + c - m.translation) @ m)
    out.append(o)
  return out


def mirror(things, axis='x', at=0.0):
  """The other half: copies on the far side of the middle. Gives back only the new ones."""
  i = 'xyz'.index(axis)
  s = Matrix.Diagonal([-1 if k == i else 1 for k in range(3)] + [1])
  s.translation[i] = 2 * at
  out = []
  for o in [x for t in flat(things) for x in base.tree(t)]:
    if o.type != 'MESH':
      continue
    n = o.copy()
    n.data = o.data.copy()
    base.link(n)
    n.animation_data_clear()
    n.parent = None
    m = s @ world(o)
    place = Matrix.Translation(m.translation)
    n.data.transform(place.inverted() @ m)
    n.data.flip_normals()
    n.matrix_basis = place
    out.append(n)
  return out[0] if len(out) == 1 else out


def _tree_of(things):
  """All faces of it, to be asked where a line meets them."""
  if len(meshes(things)) == 1 and len(meshes(things)[0].data.vertices) > 4000:
    return _big_tree(meshes(things)[0])
  verts, faces = [], []
  for o in meshes(things):
    m, n = world(o), len(verts)
    verts += [m @ v.co for v in o.data.vertices]
    faces += [[n + i for i in p.vertices] for p in o.data.polygons]
  return BVHTree.FromPolygons(verts, faces) if faces else None


BIG = {}


def _big_tree(o):
  """Land is asked again and again, so its faces are looked through only once."""
  m = world(o)
  key = (o.name, o.data.name, len(o.data.vertices), len(o.modifiers), tuple(round(x, 6) for r in m for x in r), round(sum(v.co.z for v in list(o.data.vertices)[::97]), 6))
  if key not in BIG:
    BIG.clear()
    BIG[key] = BVHTree.FromPolygons([m @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
  return BIG[key]


def _sit(things, on):
  """What was made in the middle of a sofa, or on its back, goes to the front of the seat. What stands to the left stays left."""
  s = base.seat(on)
  if s is None:
    return False
  b, m = bounds(things), base.world(on[0] if isinstance(on, (list, tuple)) else on)
  c = m.inverted() @ b.centre
  half = bounds(on).most / 2 - 0.2
  if abs(c.x) > half or abs(c.y) > 0.6:
    return False
  q = m @ Vector((c.x, -0.17, 0))
  move(things, (q.x - b.centre.x, q.y - b.centre.y, s.z - b.bottom))
  return True


def rest(things, on=0.0, at=None):
  """Lets it down until it lies on something: a height or another thing, also a hilly one. at: (x, y) of its middle."""
  objs = flat(things)
  if at is not None:
    c = bounds(objs).centre
    move(objs, (at[0] - c.x, at[1] - c.y, 0))
  b = bounds(objs)
  if isinstance(on, (int, float)):
    move(objs, (0, 0, on - b.bottom))
    return things
  if at is None and _sit(objs, on):
    return things
  ground, best = _tree_of(on), None
  high = bounds(on).top + 1 + b.size.z
  pts = base.corners(objs, 300)
  low = [p for p in pts if p.z < b.bottom + b.size.z * 0.25] or pts
  for p in low:
    hit = ground.ray_cast(Vector((p.x, p.y, high)), Vector((0, 0, -1)))
    if hit[0]:
      best = max(best, hit[0].z - p.z) if best is not None else hit[0].z - p.z
  move(objs, (0, 0, best if best is not None else bounds(on).top - b.bottom))
  return things


def stick(things, onto, way=(0, 0, -1), sink=0.0):
  """Moves it along `way` until it touches the other, and `sink` deeper: buttons, handles, eyes that must not float."""
  d, other = vec(way).normalized(), _tree_of(onto)
  if d.z < -0.99 and _sit(things, onto):
    return things
  best, far = None, d * bounds(onto).most * 4
  for p in base.corners(things, 300):
    hit = other.ray_cast(p - far, d)
    if hit[0]:
      s = (hit[0] - p).dot(d)
      best = s if best is None else min(best, s)
  if best is not None:
    move(things, d * (best + sink))
  return things


SIDES = {'front': ('x', 'z', (0, 1, 0)), 'back': ('x', 'z', (0, -1, 0)), 'left': ('y', 'z', (1, 0, 0)), 'right': ('y', 'z', (-1, 0, 0)), 'top': ('x', 'y', (0, 0, -1)), 'bottom': ('x', 'y', (0, 0, 1))}


def inlay(body, w, h, at=(0, 0), side='front', mat='tinted glass', r=None, frame='rubber', thick=None, name='Window'):
  """A window, door, panel or screen that lies in the skin of a body and follows its bend, instead of standing off it as a flat box does.
  at: the middle on that side, (x, z) for front and back, (y, z) for left and right, (x, y) for top; side: front, back, left, right, top,
  or 'both' for left and right. r: round corners; frame: the material of the seal round it, None for none."""
  from .solids import rounded, tube
  if side in ('both', 'sides'):
    return [inlay(body, w, h, at, s, mat, r, frame, thick, name) for s in ('left', 'right')]
  if side not in SIDES:
    raise ValueError(f'side is one of {", ".join(SIDES)}, both')
  across, up, way = SIDES[side]
  way, whole = Vector(way), bounds(body)
  if len(at) == 3:  # written as a point in space: only two of the numbers count
    at = tuple(at['xyz'.index(c)] for c in (across, up))
  size = max(whole.size)
  hit = _skin(body)
  if not hit:
    raise ValueError('inlay needs a body to lie in')
  thick = thick or min(w, h) * 0.05
  lift = max(min(w, h) * 0.012, size * 0.0008)
  def on(a, b):
    p = Vector((0, 0, 0))
    p['xyz'.index(across)], p['xyz'.index(up)] = at[0] + a, at[1] + b
    k = [i for i in range(3) if way[i]][0]
    p[k] = whole.centre[k] - way[k] * size
    q, n, _, _ = hit.ray_cast(p, way)
    if q is None:  # past the edge of the body: the nearest place on it
      q, n, _, _ = hit.find_nearest(p + way * size)
    return q, n if n.dot(way) < 0 else -n
  corners, edge, long = rounded(w, h, min(w, h) * 0.18 if r is None else r), [], min(w, h) / 10
  for (x0, y0), (x1, y1) in zip(corners, corners[1:] + corners[:1]):  # straight edges in small steps, or they would cut through the bend
    n = max(1, math.ceil(math.hypot(x1 - x0, y1 - y0) / long))
    edge += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
  rings, inner = [], 12
  for j in range(inner, 0, -1):
    rings.append([on(x * j / inner, y * j / inner) for x, y in edge])
  mid, n, m = on(0, 0), len(edge), len(rings)
  verts = [q - d * thick for q, d in rings[0]] + [q + d * lift for ring_ in rings for q, d in ring_] + [mid[0] + mid[1] * lift, mid[0] - mid[1] * thick]
  faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)]
  faces += [(m * n + i, m * n + (i + 1) % n, len(verts) - 2) for i in range(n)] + [((i + 1) % n, i, len(verts) - 1) for i in range(n)]
  pane = base.finish(base.solid(name, verts, faces), name=name, mat=mat, edge=0, angle=50)
  out = [pane]
  if frame:
    line = [q + d * lift * 0.5 for q, d in rings[0]]
    out.append(tube(line, min(w, h) * 0.022, closed=True, curve=False, sides=10, mat=frame, name=f'{name} seal'))
  owner = meshes(body)
  if len(owner) == 1:
    for o in out:
      base.hang(o, owner[0])
  return out if len(out) > 1 else pane


def _skin(things):
  """The faces as they are seen, with bevels and all that still hangs on them as a modifier."""
  bpy.context.view_layer.update()
  dg, verts, faces = bpy.context.evaluated_depsgraph_get(), [], []
  for o in meshes(things):
    e, m, n = o.evaluated_get(dg), world(o), len(verts)
    me = e.to_mesh()
    verts += [m @ v.co for v in me.vertices]
    faces += [[n + i for i in p.vertices] for p in me.polygons]
    e.to_mesh_clear()
  return BVHTree.FromPolygons(verts, faces) if faces else None


def scatter(surface, things, n=100, seed=1, size=(0.8, 1.2), align=0.0, where=None, gap=0.0, sink=0.0, flat_only=0.0, name='Scattered'):
  """Spreads copies of the things over a surface at random: trees on a hill, sprinkles on a doughnut, grass. align 1 follows the
  slope, 0 stands upright; where(x, y, z) says if a place is fine; gap: least distance; flat_only: 0.8 leaves out steep places.
  Done with geometry nodes, so that thousands cost next to nothing. The first things are hidden, only their copies are seen."""
  rnd, pts = random.Random(seed), []
  tris = []
  for o in meshes(surface):
    m, me = world(o), o.data
    me.calc_loop_triangles()
    for t in me.loop_triangles:
      a, b, c = (m @ me.vertices[i].co for i in t.vertices)
      q = (b - a).cross(c - a)
      if q.length > 0:
        tris.append((q.length / 2, a, b, c, q.normalized()))
  tris = [t for t in tris if t[4].z >= flat_only] if flat_only else tris
  if not tris:
    return None
  total, sums = 0.0, []
  for t in tris:
    total += t[0]
    sums.append(total)
  import bisect
  cells, tries = {}, 0
  while len(pts) < n and tries < n * 12:
    tries += 1
    _, a, b, c, normal = tris[min(len(tris) - 1, bisect.bisect_left(sums, rnd.random() * total))]
    u, v = rnd.random(), rnd.random()
    if u + v > 1:
      u, v = 1 - u, 1 - v
    p = a + (b - a) * u + (c - a) * v
    if where and not where(p.x, p.y, p.z):
      continue
    if gap:
      key = tuple(int(x // gap) for x in p)
      near = [q for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) for q in cells.get((key[0] + i, key[1] + j, key[2] + k), ())]
      if any((q - p).length < gap for q in near):
        continue
      cells.setdefault(key, []).append(p)
    pts.append((p, normal))
  kinds = []
  for t in flat(things):  # a group becomes one mesh, as the nodes take single objects
    if t.type == 'MESH' and not t.children:
      kinds.append(t)
      continue
    one = join(t)
    m = world(t).inverted() @ world(one)
    one.parent = None
    one.data.transform(m)
    one.matrix_basis = Matrix.Identity(4)
    remove(t)
    kinds.append(one)
  return _instances(name, kinds, pts, rnd, size, align, sink)


def _instances(name, kinds, pts, rnd, size, align, sink):
  me = bpy.data.meshes.new(name)
  up, rots, scales, picks, at = Vector((0, 0, 1)), [], [], [], []
  for p, normal in pts:
    way = up.lerp(normal, align).normalized() if align else up
    q = up.rotation_difference(way) @ Matrix.Rotation(rnd.random() * 2 * math.pi, 3, 'Z').to_quaternion()
    rots += list(q.to_euler())
    scales.append(rnd.uniform(*size) if isinstance(size, (tuple, list)) else size)
    picks.append(rnd.randrange(len(kinds)))
    at.append(p - way * sink)
  me.from_pydata([tuple(p) for p in at], [], [])
  for key, kind, values, field in (('turn', 'FLOAT_VECTOR', rots, 'vector'), ('size', 'FLOAT', scales, 'value'), ('pick', 'INT', picks, 'value')):
    me.attributes.new(key, kind, 'POINT').data.foreach_set(field, values)
  o = base.link(bpy.data.objects.new(name, me))
  col = bpy.data.collections.new(f'{name} parts')
  for i, k in enumerate(kinds):
    k.name = f'{i:02d} {k.name}'  # the nodes take them in the order of their names
    k.location, k.rotation_euler = (0, 0, 0), (0, 0, 0)
    for x in base.tree(k):
      for c in list(x.users_collection):
        c.objects.unlink(x)
      col.objects.link(x)
      x['bob_part'] = True
  ng = bpy.data.node_groups.new(name, 'GeometryNodeTree')
  ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
  ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
  N, L = ng.nodes, ng.links
  i, out, inst, info, real = N.new('NodeGroupInput'), N.new('NodeGroupOutput'), N.new('GeometryNodeInstanceOnPoints'), N.new('GeometryNodeCollectionInfo'), N.new('GeometryNodeRealizeInstances')
  points = N.new('GeometryNodeMeshToPoints')
  info.inputs['Collection'].default_value = col
  info.inputs['Separate Children'].default_value = True
  info.inputs['Reset Children'].default_value = False
  inst.inputs['Pick Instance'].default_value = True
  def attr(key, kind):
    a = N.new('GeometryNodeInputNamedAttribute')
    a.data_type = kind
    a.inputs['Name'].default_value = key
    return a.outputs['Attribute']
  L.new(i.outputs[0], points.inputs[0])
  L.new(points.outputs[0], inst.inputs['Points'])
  L.new(info.outputs[0], inst.inputs['Instance'])
  L.new(attr('pick', 'INT'), inst.inputs['Instance Index'])
  L.new(attr('turn', 'FLOAT_VECTOR'), inst.inputs['Rotation'])
  L.new(attr('size', 'FLOAT'), inst.inputs['Scale'])
  L.new(inst.outputs[0], real.inputs[0])
  L.new(real.outputs[0], out.inputs[0])
  if len(pts) * sum(len(m.data.polygons) for k in kinds for m in meshes(k)) / max(1, len(kinds)) > 400000:
    L.new(inst.outputs[0], out.inputs[0])  # so many stay copies, they would fill the memory
  o.modifiers.new('Scatter', 'NODES').node_group = ng
  for x, _n, _p in ((o, 0, 0),):
    for k in kinds:
      for m in meshes(k):
        for mat in m.data.materials:
          if mat and mat.name not in o.data.materials:
            o.data.materials.append(mat)
  o['bob_scatter'] = True
  return o


array = row


def solidify(things, thick=0.02):
  """Gives a thin skin a thickness."""
  for o in meshes(things):
    m = o.modifiers.new('Thickness', 'SOLIDIFY')
    m.thickness = thick
    base.apply(o)
  return things


def _triangles(o):
  return sum(len(p.vertices) - 2 for p in o.data.polygons)


def at_most(counts, limit):
  """How many each may keep, so that all together stay within the limit: eyes and buttons stay whole, what is dense gives."""
  left, rest = limit, sorted(counts)
  while rest and rest[0] <= left / len(rest):
    left -= rest.pop(0)
  return max(20, left / len(rest)) if rest else max(counts, default=0)


def decimate(things, faces):
  """Fewer faces, for games: about so many for all of it together."""
  objs = [base.apply(o) for o in meshes(things)]
  most = at_most([_triangles(o) for o in objs], faces)
  for o in objs:
    n = _triangles(o)
    if n > most:
      m = o.modifiers.new('Fewer', 'DECIMATE')
      m.ratio = max(0.01, most / n)
      base.apply(o)
  return things
