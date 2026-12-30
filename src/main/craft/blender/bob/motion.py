"""Movement. Times are seconds. Everything ends up as plain keys, so that it also moves in games and other programs."""
import math
import random

import bpy
from mathutils import Matrix, Vector

from . import base, stage
from .base import euler, flat, meshes, vec, world


def curves(o):
  """The curves of an object, however this Blender keeps them."""
  ad = o.animation_data
  a = ad.action if ad else None
  if not a:
    return []
  if hasattr(a, 'fcurves'):
    return list(a.fcurves)
  return [c for l in a.layers for s in l.strips for b in s.channelbags for c in b.fcurves]


def fps():
  return bpy.context.scene.render.fps


def _until(seconds):
  sc = bpy.context.scene
  end = max(2, round(seconds * fps()))
  sc.frame_end = max(sc.frame_end, end) if stage.NOTE.get('moves') else end
  stage.NOTE['moves'] = True


EASE = {'smooth': 'BEZIER', 'steady': 'LINEAR', 'linear': 'LINEAR', 'bounce': 'BOUNCE', 'elastic': 'ELASTIC', 'overshoot': 'BACK', 'step': 'CONSTANT', 'fast': 'EXPO', 'accelerate': 'QUAD'}


def animate(things, keys, ease='smooth', loop=False):
  """keys: {seconds: {'at': (x, y, z), 'rot': (degrees), 'size': 1.0}}. at is the place of its origin. ease: smooth, steady, bounce,
  elastic, overshoot, step, accelerate."""
  if ease not in EASE:
    raise ValueError(f'ease is one of {", ".join(EASE)}')
  for o in flat(things):
    for s, k in sorted(keys.items()):
      f = 1 + s * fps()
      if 'at' in k:
        o.location = vec(k['at'])
        o.keyframe_insert('location', frame=f)
      if 'rot' in k:
        o.rotation_euler = [math.radians(a) for a in k['rot']]
        o.keyframe_insert('rotation_euler', frame=f)
      if 'size' in k:
        z = k['size']
        o.scale = (z,) * 3 if isinstance(z, (int, float)) else z
        o.keyframe_insert('scale', frame=f)
    for c in curves(o):
      for p in c.keyframe_points:
        p.interpolation = EASE[ease]
        if ease in ('bounce', 'elastic', 'overshoot'):
          p.easing = 'EASE_OUT'
        if ease == 'accelerate':
          p.easing = 'EASE_IN'
      if loop:
        c.modifiers.new('CYCLES')
  _until(max(keys))
  return things


def spin(things, seconds=4, axis='z', turns=1):
  """Turns evenly around its own middle, and without a jump when it is repeated."""
  i = 'xyz'.index(axis)
  for o in flat(things):
    if o.data and o.data.users > 1:
      o.data = o.data.copy()
    a = o.rotation_euler[i]
    for f, v in ((1, a), (1 + seconds * fps(), a + 2 * math.pi * turns)):
      o.rotation_euler[i] = v
      o.keyframe_insert('rotation_euler', index=i, frame=f)
    for c in curves(o):
      if c.data_path == 'rotation_euler' and c.array_index == i:
        for p in c.keyframe_points:
          p.interpolation = 'LINEAR'
  _until(seconds)
  return things


def travel(things, path, seconds=4, face=True, ease=True, start=0):
  """Goes along a line [(x, y, z), …] and looks where it goes: its front is -y."""
  pts = [Vector(p) for p in (base.spline(path, 16) if len(path) > 2 else [tuple(vec(path[0]).lerp(vec(path[-1]), i / 16)) for i in range(17)])]
  sums = [0.0]
  for a, b in zip(pts, pts[1:]):
    sums.append(sums[-1] + (b - a).length)
  n = max(2, round(seconds * fps() / 2))
  for o in flat(things):
    last = o.rotation_euler.z
    for i in range(n + 1):
      s = i / n
      s = s * s * (3 - 2 * s) if ease else s
      d = s * sums[-1]
      j = max(1, next((k for k, x in enumerate(sums) if x >= d), len(sums) - 1))
      u = (d - sums[j - 1]) / max(1e-9, sums[j] - sums[j - 1])
      f = 1 + start * fps() + i / n * seconds * fps()
      o.location = pts[j - 1].lerp(pts[j], u)
      o.keyframe_insert('location', frame=f)
      way = pts[j] - pts[j - 1]
      if face and way.xy.length > 1e-6:
        a = math.atan2(way.x, -way.y)
        a += 2 * math.pi * round((last - a) / (2 * math.pi))
        o.rotation_euler.z = last = a
        o.keyframe_insert('rotation_euler', index=2, frame=f)
  _until(start + seconds)
  return things


def bob_up_down(things, height=0.1, seconds=2, turns=2):
  """Floats gently up and down."""
  for o in flat(things):
    z = o.location.z
    for i in range(turns * 8 + 1):
      o.location.z = z + height * math.sin(i / 8 * 2 * math.pi)
      o.keyframe_insert('location', index=2, frame=1 + i / 8 * seconds * fps())
  _until(turns * seconds)
  return things


hover = bob_up_down


def fall(things, on=None, seconds=3, bounce=0.35, friction=0.6, push=None, seed=1, weight=1.0):
  """Lets things fall, tumble and bump into each other with real physics. on: what stands fast; without it there is a floor at 0.
  push: (x, y, z) speed at the start. The movement is then written down as keys."""
  sc = bpy.context.scene
  things = [base.apply(o) for o in meshes(things)]
  if not sc.rigidbody_world:
    bpy.ops.rigidbody.world_add()
  rw = sc.rigidbody_world
  if not rw.collection:
    rw.collection = bpy.data.collections.new('RigidBodyWorld')
  made, end = [], max(2, round(seconds * fps()))
  hard = meshes(on)
  if not hard and not base.on_floor():
    from .solids import box
    s = base.bounds(things).size.length * 8 + 1
    made = [box((s, s, s * 0.1), at=(0, 0, -s * 0.05), bevel=0)]
    hard = made
  hard = hard or base.on_floor()
  if on is not None and hard:  # what misses it lands beside it and does not drop out of the picture for ever
    from .solids import box
    h, s = base.bounds(hard), base.bounds(things + hard).size.length * 8 + 1
    made = [box((s, s, s * 0.1), at=(h.centre.x, h.centre.y, h.bottom - s * 0.05), bevel=0)]
    hard = hard + made
  bpy.context.view_layer.update()
  rnd = random.Random(seed)
  real, things = things, [_light(o) for o in things]
  for o in things + hard:
    rw.collection.objects.link(o)
    r = o.rigid_body
    r.type = 'PASSIVE' if o in hard else 'ACTIVE'
    r.collision_shape = 'MESH' if o in hard else 'SPHERE' if o.get('bob_round') else 'CONVEX_HULL'
    r.restitution, r.friction, r.mass = bounce, friction, weight
    r.use_margin, r.collision_margin = True, base.bounds(o).most * 0.002 if o not in hard else 0.0
  rw.point_cache.frame_start, rw.point_cache.frame_end = 1, end
  if push:
    for o, own in zip(things, real):
      go = push.get(own) if isinstance(push, dict) else push
      if not go:
        continue
      o.rigid_body.kinematic = True
      p = o.location.copy()
      o.keyframe_insert('location', frame=1)
      o.location = p + vec(go) * (2 / fps()) * rnd.uniform(0.8, 1.2)
      o.keyframe_insert('location', frame=3)
      o.keyframe_insert('rigid_body.kinematic', frame=1)
      o.rigid_body.kinematic = False
      o.keyframe_insert('rigid_body.kinematic', frame=3)
  seen = {o: [] for o in things}
  for f in range(1, end + 1):
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    for o in things:
      seen[o].append(o.evaluated_get(dg).matrix_world.copy())
  for o in things + hard:
    rw.collection.objects.unlink(o)
  bpy.ops.rigidbody.world_remove()
  sc.frame_set(1)
  seen = {o: seen[x] for o, x in zip(real, things)}
  combine_remove(things)
  things = real
  for o in things:
    o.animation_data_clear()
    last = None
    for i, m in enumerate(seen[o]):
      if i % 2 and i != end - 1:
        continue
      o.location = m.translation
      last = m.to_euler('XYZ', last) if last else m.to_euler()
      o.rotation_euler = last
      o.keyframe_insert('location', frame=i + 1)
      o.keyframe_insert('rotation_euler', frame=i + 1)
  combine_remove(made)
  _until(seconds)
  return things


def _light(o):
  """A plain stand-in with few corners in the same place: hundreds of round things fall in seconds instead of minutes."""
  import bmesh
  vs = o.data.vertices
  pts = [v.co.copy() for v in list(vs)[:: max(1, len(vs) // 90)]] + [max(vs, key=lambda v: v.co[i] * s).co.copy() for i in range(3) for s in (1, -1)]
  bm = bmesh.new()
  for p in pts:
    bm.verts.new(p)
  got = bmesh.ops.convex_hull(bm, input=bm.verts)
  bmesh.ops.delete(bm, geom=list({g for g in got['geom_interior'] + got['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
  me = bpy.data.meshes.new('Stand-in')
  bm.to_mesh(me)
  bm.free()
  n = base.link(bpy.data.objects.new('Stand-in', me))
  n.matrix_world = o.matrix_world.copy()
  far = [p.length for p in pts]
  if min(far) > max(far) * 0.96:
    n['bob_round'] = True
  bpy.context.view_layer.update()
  return n


def combine_remove(things):
  from .combine import remove
  remove(things)


def settle(things, on=None, seconds=3, bounce=0.05, **k):
  """Lets them fall as above and keeps only where they come to lie: fruit in a bowl, scattered dice, a heap of stones."""
  was = (stage.NOTE.get('moves'), bpy.context.scene.frame_end)
  things = fall(things, on, seconds, bounce=bounce, **k)
  bpy.context.scene.frame_set(bpy.context.scene.frame_end)
  for o in things:
    m = o.matrix_basis.copy()
    o.animation_data_clear()
    o.matrix_basis = m
  stage.NOTE['moves'], bpy.context.scene.frame_end = was
  bpy.context.scene.frame_set(1)
  return things


def grow(things, seconds=1, start=0, ease='overshoot', each=0.0):
  """Pops up from nothing, one after the other when `each` is set."""
  for i, o in enumerate(flat(things)):
    s = start + i * each
    animate(o, {s: {'size': 0.001}, s + seconds: {'size': 1.0}}, ease=ease)
  return things


def glow_pulse(things, seconds=2, low=1.0, high=8.0, turns=2):
  """Its light swells and fades."""
  for o in meshes(things):
    for m in o.data.materials:
      p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m else None
      if p:
        s = p.inputs['Emission Strength']
        for i in range(turns * 2 + 1):
          s.default_value = high if i % 2 else low
          s.keyframe_insert('default_value', frame=1 + i / 2 * seconds * fps())
  _until(turns * seconds)
  return things
