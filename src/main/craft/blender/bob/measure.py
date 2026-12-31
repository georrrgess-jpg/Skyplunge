"""What can be measured on a scene: sizes, faces, holes, faces that look inwards, parts that float, and how the picture is filled."""
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import base, stage

LUMPS = 260  # so many separate pieces are looked at one by one


def _lumps(o, bm):
  seen, out = set(), []
  for f in bm.faces:
    if f.index in seen:
      continue
    todo, faces = [f], []
    seen.add(f.index)
    while todo:
      x = todo.pop()
      faces.append(x)
      for v in x.verts:
        for g in v.link_faces:
          if g.index not in seen:
            seen.add(g.index)
            todo.append(g)
    out.append(faces)
  return out


def _plain(m):
  """A material without a colour of its own: no pattern, no tint, and neither metal nor glass nor light."""
  p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
  if not p or p.inputs['Base Color'].is_linked:
    return not p and not m.node_tree
  read = lambda *names: next((p.inputs[n].default_value for n in names if n in p.inputs), 0)
  if read('Metallic') > 0.5 or read('Transmission Weight', 'Transmission') > 0.3 or m.get('bob_glow') or m.get('bob_volume'):
    return False
  c = p.inputs['Base Color'].default_value[:3]
  return max(c) - min(c) < 0.08 * max(max(c), 1e-6)


def scene(picture=None, printing=False):
  sc = bpy.context.scene
  bpy.context.view_layer.update()
  dg = bpy.context.evaluated_depsgraph_get()
  objs = [o for o in base.subjects() if not o.get('bob_part')]
  out = dict(objects=len(objs), faces=0, holes=0, flipped=[], bare=[], floating=[], stretched=[], empty=[], twins=[], size=[0, 0, 0], unit=sc.unit_settings.scale_length)
  lumps, points = [], []
  for o in objs:
    e = o.evaluated_get(dg)
    me = e.data
    out['faces'] += sum(len(p.vertices) - 2 for p in me.polygons) if len(me.polygons) < 300000 else len(me.polygons) * 2
    if not len(me.polygons):
      out['empty'].append(o.name)
      continue
    if not any(s.material for s in o.material_slots):
      out['bare'].append(o.name)
    s = [abs(x) for x in o.matrix_world.to_scale()]
    if max(s) > min(s) * 1.02 and not (o.animation_data and o.animation_data.action):
      out['stretched'].append(o.name)
    if o.get('bob_scatter') or len(me.polygons) > 250000:
      points += [o.matrix_world @ v.co for v in list(me.vertices)[:: max(1, len(me.vertices) // 500)]]
      continue
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(e.matrix_world)
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    holes = sum(1 for x in bm.edges if not x.is_manifold)
    clear = any(s.material and s.material.get('bob_clear') for s in o.material_slots)
    if holes and not o.get('bob_air') and (printing or clear or holes < min(60, len(bm.edges) * 0.02)):
      out['holes'] += holes
    if not holes and bm.calc_volume(signed=True) < 0:
      out['flipped'].append(o.name)
    points += base.footed(o, [v.co.copy() for v in list(bm.verts)[:: max(1, len(bm.verts) // 400)]])
    air = o.get('bob_air') or o.get('bob_flies') or o.get('bob_room')
    parts = _lumps(o, bm) if len(bm.faces) < 60000 else [bm.faces[:]]
    for faces in parts[:60] if len(parts) < 60 else [bm.faces[:]]:
      index, verts, polys = {}, [], []
      for f in faces:
        p = []
        for v in f.verts:
          if v.index not in index:
            index[v.index] = len(verts)
            verts.append(v.co.copy())
          p.append(index[v.index])
        polys.append(p)
      b = base.Bounds(base.footed(o, verts))
      lumps.append(dict(name=o.name, b=b, verts=verts, polys=polys, air=bool(air), tree=None, moves=bool(_moves(o)), flat=any(f.normal.z > 0.999 and f.calc_center_median().z > b.top - 1e-6 * max(b.size) for f in faces)))
    bm.free()
  b = base.Bounds(points)
  out['size'] = [round(x, 5) for x in b.size]
  R = b.size.length or 1
  out['bottom'] = b.bottom
  if 1 < len(lumps) <= LUMPS:
    out['floating'] = [] if stage.NOTE['light'] and stage.NOTE['light'][1] == 'space' else _floating(lumps, R, b)
  out['twins'] = _twins(lumps, R)
  out['materials'] = len({s.material.name for o in objs for s in o.material_slots if s.material})
  worn = {s.material for o in objs for s in o.material_slots if s.material}
  out['plain'] = bool(worn) and all(_plain(m) for m in worn)
  out['frames'] = sc.frame_end if stage.NOTE.get('moves') or stage.NOTE['turn'] or stage.NOTE['fly'] else 1
  if sc.camera:
    only = (stage.NOTE.get('camera') or {}).get('focus')
    out['view'] = _view(sc, stage._points([o for o in base.meshes([o for o in only if o.name in bpy.data.objects])]) if only else points)
  light = stage.NOTE['light']
  out['outside'], out['place'], out['time'] = bool(light) and light[0] == 'outdoor' or any(o.get('bob_land') for o in bpy.data.objects), stage.NOTE.get('place'), light[1] if light and light[0] == 'outdoor' else None
  if sc.camera and sc.camera.data.type == 'PERSP':
    out['horizon'] = _horizon(sc)
  if picture:
    out['picture'] = look(picture)
  return out


def _horizon(sc):
  """Where the horizon runs in the picture: 0 is the lower edge, 1 the upper one; outside of that only ground or only sky is seen."""
  cam = sc.camera
  way = cam.matrix_world.to_quaternion() @ Vector((0, 0, -1))
  if abs(way.z) > 0.995:
    return -9.0 if way.z > 0 else 9.0
  from bpy_extras.object_utils import world_to_camera_view
  c = world_to_camera_view(sc, cam, cam.matrix_world.translation + Vector((way.x, way.y, 0)).normalized() * 1000)
  return round(c.y, 3)


def _moves(o):
  while o:
    if o.animation_data and o.animation_data.action or any(m.type == 'ARMATURE' for m in o.modifiers):
      return True
    o = o.parent
  return False


def _alive(o):
  """Part of an animal or a person, whose pieces are where they belong."""
  while o:
    if o.get('bob_being') or o.get('bob_key'):
      return True
    o = o.parent
  return False


def _touch(a, b, near):
  for i in range(3):
    if a['b'].lo[i] - near > b['b'].hi[i] or b['b'].lo[i] - near > a['b'].hi[i]:
      return False
  for x in (a, b):
    x['tree'] = x['tree'] or BVHTree.FromPolygons(x['verts'], x['polys'])
  if a['tree'].overlap(b['tree']):
    return True
  for x, y in ((a, b), (b, a)):
    step = max(1, len(x['verts']) // 250)
    for v in x['verts'][::step]:
      hit = y['tree'].find_nearest(v, near)
      if hit[0] is not None:
        return True
    # wholly inside the other, as a core in a shell
    hit = y['tree'].find_nearest(x['b'].centre)
    if hit[0] is not None and (x['b'].centre - hit[0]).dot(hit[1]) < 0 and all(y['b'].lo[i] <= x['b'].lo[i] and y['b'].hi[i] >= x['b'].hi[i] for i in range(3)):
      return True
  return False


def _floating(lumps, R, b, whole=False):
  """Pieces that touch neither the ground nor anything that stands on it."""
  near = R * 0.004
  n = len(lumps)
  link = list(range(n))
  def root(i):
    while link[i] != i:
      link[i] = link[link[i]]
      i = link[i]
    return i
  for i in range(n):
    for j in range(i + 1, n):
      if root(i) != root(j) and _touch(lumps[i], lumps[j], near):
        link[root(i)] = root(j)
  ground = [base.bounds(o).top for o in base.on_floor() if not o.get('bob_backdrop')]
  low = max([g for g in ground if g <= b.bottom + R * 0.05], default=b.bottom)
  groups = {}
  for i in range(n):
    groups.setdefault(root(i), []).append(lumps[i])
  if len(groups) < 2:
    return []
  most = max(groups.values(), key=lambda g: sum(x['b'].size.length for x in g))
  land = []
  for o in base.on_floor():
    if not o.get('bob_backdrop') and len(o.data.polygons) < 200000:
      vs = [base.world(o) @ v.co for v in o.data.vertices]
      land.append(dict(b=base.Bounds(vs), verts=vs, polys=[tuple(p.vertices) for p in o.data.polygons], tree=None))
  out = []
  for g in groups.values():
    if any(_touch(x, l, near) for x in g for l in land):
      continue
    # The biggest piece is what the rest belongs to; when gaps are closed, it too is let down onto the legs it hovers over.
    if g is most and not whole or any(x['air'] or x['moves'] for x in g) or min(x['b'].bottom for x in g) <= low + near * 2:
      continue
    if whole:
      out.append(g)
      continue
    out.append(dict(name=g[0]['name'], pieces=len(g), above=round(min(x['b'].bottom for x in g) - b.bottom, 4), size=round(max(x['b'].size.length for x in g), 4)))
  return out if whole else sorted(out, key=lambda x: -x['size'])[:8]


def close_gaps():
  """Pieces that hang a little off what they belong to are put against it: a leg below its body, sprinkles above their icing. What hangs
  far away or was meant to (bob.air) stays, and is told to the maker as before. @returns what was moved, in words"""
  if stage.NOTE['light'] and stage.NOTE['light'][1] == 'space':
    return []
  told = {}
  for _ in range(3):
    bpy.context.view_layer.update()
    dg, lumps, points = bpy.context.evaluated_depsgraph_get(), [], []
    objs = [o for o in base.subjects() if not o.get('bob_part')]
    if not 1 < len(objs) <= LUMPS:
      return []
    for o in objs:
      if o.get('bob_scatter') or len(o.data.polygons) > 60000:
        continue
      e = o.evaluated_get(dg)
      vs = [e.matrix_world @ v.co for v in e.data.vertices]
      if not vs or not len(e.data.polygons):
        continue
      points += vs[:: max(1, len(vs) // 200)]
      still = o.get('bob_air') or o.get('bob_flies') or o.get('bob_room') or _moves(o) or _alive(o)
      lumps.append(dict(name=o.name, o=o, b=base.Bounds(vs), verts=vs, polys=[tuple(p.vertices) for p in e.data.polygons], air=bool(still), tree=None, moves=False, flat=False))
    if len(lumps) < 2:
      return []
    b = base.Bounds(points)
    R = b.size.length or 1
    loose = _floating(lumps, R, b, whole=True)
    if not loose:
      break
    hanging, done = {id(x) for g in loose for x in g}, 0
    fixed = [x for x in lumps if id(x) not in hanging and not x['moves']]
    for g in loose:
      best = None
      for y in fixed:
        y['tree'] = y['tree'] or BVHTree.FromPolygons(y['verts'], y['polys'])
        for x in g:
          for v in x['verts'][:: max(1, len(x['verts']) // 120)]:
            hit = y['tree'].find_nearest(v)
            if hit[0] is not None and (best is None or hit[3] < best[0]):
              best = (hit[3], hit[0] - v, y['name'])
          # A large flat piece has its corners far away: the small one below it is asked as well.
          x['tree'] = x['tree'] or BVHTree.FromPolygons(x['verts'], x['polys'])
          for v in y['verts'][:: max(1, len(y['verts']) // 120)]:
            hit = x['tree'].find_nearest(v)
            if hit[0] is not None and (best is None or hit[3] < best[0]):
              best = (hit[3], v - hit[0], y['name'])
      size = max(x['b'].size.length for x in g)
      if not best or best[0] > min(R * 0.06, max(size * 0.3, R * 0.02)):
        continue
      way = best[1] * (1 + min(0.5, size * 0.03 / max(best[0], 1e-9)))  # a little into it, as things are that are joined
      from . import combine
      for x in g:
        combine.move(x['o'], by=tuple(way))
      done += 1
      told.setdefault((g[0]['name'].split('.')[0], best[2].split('.')[0]), []).append(best[0])
    if not done:
      break
  return [f'{a} did not touch {c} (up to {max(d):.3g} away): {len(d)} of them put against it' if len(d) > 1 else f'{a} did not touch {c} ({d[0]:.3g} away): put against it' for (a, c), d in list(told.items())[:6]]


def _twins(lumps, R):
  """Two flat faces in the same place, which flicker in the picture."""
  out = []
  # Rotated rows of keys, boards and slats overlap in their axis-aligned
  # bounds. Only flag faces whose actual top footprints can intersect.
  from mathutils.geometry import convex_hull_2d
  hulls = {}

  def top(index):
    if index not in hulls:
      _, b, verts = tops[index]
      points = [v.to_2d() for v in verts if b.top - v.z < R * 1e-6]
      hulls[index] = [points[k] for k in convex_hull_2d(points)] if len(points) >= 3 else []
    return hulls[index]

  def separate(left, right):
    for k, end in enumerate(left):
      axis = (end - left[k - 1]).orthogonal().normalized()
      if axis.length_squared:
        a = [axis.dot(v) for v in left]
        b = [axis.dot(v) for v in right]
        if min(max(a), max(b)) - max(min(a), min(b)) <= R * 1e-6:
          return True
    return False

  tops = [(x['name'], x['b'], x['verts']) for x in lumps if x['flat'] and len(x['polys']) < 400 and not x['name'].startswith('Window frame')]
  for i, (a, p, _) in enumerate(tops):
    for j, (c, q, _) in enumerate(tops[i + 1:], i + 1):
      if a != c and abs(p.top - q.top) < R * 1e-6 and p.size.z > R * 1e-5 and q.size.z > R * 1e-5:
        w, d = min(p.right, q.right) - max(p.left, q.left), min(p.back, q.back) - max(p.front, q.front)
        small = min(p.size.x * p.size.y, q.size.x * q.size.y)
        if w > 0 and d > 0 and small > 0 and w * d > small * 0.6:
          u, v = top(i), top(j)
          if len(u) < 3 or len(v) < 3 or separate(u, v) or separate(v, u):
            continue
          out.append([a, c])
          if len(out) > 4:
            return out
  return out


def _view(sc, points):
  """How much of the picture it fills and how much of it is outside."""
  cam = sc.camera
  inv = cam.matrix_world.inverted()
  ratio = sc.render.resolution_x / sc.render.resolution_y
  tx = cam.data.sensor_width / 2 / cam.data.lens * min(1, ratio)
  ty = cam.data.sensor_width / 2 / cam.data.lens * (1 / ratio if ratio >= 1 else 1)
  xs, ys, out = [], [], 0
  for p in points[:: max(1, len(points) // 6000)]:
    q = inv @ p
    if q.z >= 0:
      out += 1
      continue
    x, y = -q.x / q.z / tx, -q.y / q.z / ty
    xs.append(x)
    ys.append(y)
    out += abs(x) > 1.02 or abs(y) > 1.02
  if not xs:
    return dict(fill=0, cut=1)
  c = lambda v: max(-1, min(1, v))
  return dict(fill=round(max(c(max(xs)) - c(min(xs)), c(max(ys)) - c(min(ys))) / 2, 3), cut=round(out / max(1, len(xs)), 3))


def look(path):
  """Light and dark of a finished picture, 0 to 1 as it is seen."""
  import numpy as np
  from .output import _pixels
  a = _pixels(path)[..., :3]
  g = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
  return dict(mean=round(float(g.mean()), 3), spread=round(float(g.std()), 3), dark=round(float((g < 0.03).mean()), 3), burnt=round(float((g > 0.985).mean()), 3), edges=round(float(np.abs(np.diff(g, axis=0)).mean() + np.abs(np.diff(g, axis=1)).mean()), 4))
