"""Light, ground, sky and camera. They are only noted down here and built at the end, by build(), when all things are there: so
light and frame always fit what was made, however big it is and in whatever order it was written."""
import math

import bpy
from mathutils import Matrix, Vector

from . import base
from .base import bounds, clamp, rgb, tag, vec

NOTE = {}


def clear():
  NOTE.clear()
  NOTE.update(light=None, camera=None, extra=[], tied={}, turn=None, fly=None, look=None, place=None)


clear()

STUDIO = {  # key, fill, rim, world light, floor, warmth of key and rim
  'soft': (1.15, 0.26, 0.9, 0.34, '#eceae6', '#fff4e6', '#eaf2ff'),
  'product': (1.1, 0.42, 1.1, 0.45, '#f4f5f6', '#ffffff', '#ffffff'),
  'warm': (1.2, 0.24, 1.0, 0.28, '#efd7b8', '#ffe2ba', '#ffd0a0'),
  'dramatic': (1.25, 0.14, 1.8, 0.11, '#2b2d33', '#ffeedd', '#9fc4ff'),
  'dark': (1.0, 0.34, 2.0, 0.13, '#17181b', '#fff2e2', '#b9d2ff'),
  'cool': (1.1, 0.28, 1.1, 0.32, '#d3e2ee', '#f2f8ff', '#cfe4ff'),
  'colorful': (0.9, 0.3, 1.8, 0.25, '#3b2c5e', '#ffd6c0', '#5fb8ff'),
}
SKIES = {  # sun height, sun strength, sun colour, size of the sun, zenith, horizon, sky strength
  'noon': (52, 4.2, '#fff6e8', 0.6, '#3f86d2', '#cfe6f5', 0.95),
  'morning': (24, 3.6, '#ffe3bd', 1.2, '#6ba4dc', '#fbe7cf', 0.9),
  'sunset': (11, 4.0, '#ffb273', 1.6, '#5a6ca8', '#ffb98a', 0.8),
  'overcast': (60, 0.9, '#ffffff', 25, '#b4c0cb', '#e3e8ec', 1.15),
  'night': (38, 0.55, '#a9c4ff', 1.0, '#070d22', '#1c2c52', 0.55),
  'space': (20, 5.0, '#fff8ee', 0.5, '#020308', '#020308', 1.0),
}


def studio(mood='soft', floor=None, wall=True, ground=None):
  """Light and backdrop of a photo studio. mood: soft, product, warm, cool, dramatic, dark, colorful. floor: a colour or material, False for none."""
  floor = ground if floor is None else floor
  if mood in ('outdoor', 'outside', 'outdoors', 'garden', 'nature'):
    return outdoor(ground=floor or 'grass')
  mood = {'bright': 'soft', 'white': 'product', 'clean': 'product', 'neutral': 'soft', 'colourful': 'colorful', 'cosy': 'warm', 'night': 'dark'}.get(mood, mood)
  if mood in SKIES:  # what somebody means who asks for a studio of that name
    return outdoor(mood, ground=floor)
  if mood not in STUDIO:
    raise ValueError(f'mood is one of {", ".join(STUDIO)}')
  wood = {'oak': '#b98d5c', 'wood': '#b98d5c', 'walnut': '#6b4630', 'pine': '#d9b37c', 'birch': '#dcc096', 'cherry': '#94532f', 'teak': '#9a673c', 'mahogany': '#6d3323'}.get(floor) if isinstance(floor, str) else None
  if wood:  # the grain of one board would be as wide as the room
    from .materials import make as made
    floor = made('planks', wood)
  NOTE['light'] = ('studio', mood, floor, wall)


def outdoor(time='noon', sun=None, ground=None, clouds=0.35, place=None):
  """Sun and sky. time: noon, morning, sunset, overcast, night, space. sun: the side it comes from in degrees, 0 is behind the viewer, 90 right.
  ground: a material for a wide plain, such as 'grass'; leave it out when there is a terrain.
  place: 'beach', 'meadow', 'street', 'mountains', 'desert' bring ground, horizon and what stands around."""
  from . import places
  if place is None and isinstance(time, str) and (time in places.PLACES or time in places.ALSO):
    time, place = 'noon', time
  time = {'day': 'noon', 'midday': 'noon', 'sunny': 'noon', 'sunrise': 'morning', 'dawn': 'morning', 'evening': 'sunset', 'dusk': 'sunset', 'golden hour': 'sunset', 'cloudy': 'overcast', 'rain': 'overcast', 'rainy': 'overcast', 'midnight': 'night'}.get(time, time)
  if time not in SKIES:
    raise ValueError(f'time is one of {", ".join(SKIES)}')
  if place is not None:
    place = places.named(place)
    ground = places.GROUND[place]
  NOTE['light'], NOTE['place'] = ('outdoor', time, sun, ground, clouds), place


def interior(mood='day'):
  """Light for a room that is open towards the viewer: 'day', 'evening', 'night'."""
  NOTE['light'] = ('interior', mood)


VIEWS = {'front': (0, 6), 'three quarter': (35, 16), 'left': (-90, 8), 'side': (90, 8), 'right': (90, 8), 'back': (180, 10), 'top': (0, 88), 'low': (30, 3), 'hero': (28, 9), 'iso': (45, 33), 'high': (35, 38), 'portrait': (24, 6)}


def _things(x):
  """Only the objects in it: a place, as other kits take one to look at, is left out, for the framing finds the middle by itself."""
  if isinstance(x, bpy.types.Object):
    return [x]
  return [o for t in x for o in _things(t)] if isinstance(x, (list, tuple, set)) else []


def camera(view='three quarter', lens=None, fill=None, focus=None, blur=0.0, turn=0, up=0, follow=None):
  """Where it is seen from. The distance is worked out so that all of it is in the picture. view: front, three quarter, side, back, top,
  low, hero, iso, high, portrait, or (degrees around from the front, degrees up). fill: how much of the picture it takes.
  focus: only these things; blur 0 to 1: soft background; follow: goes along with this thing when it moves."""
  view = {'front right': 'three quarter', 'perspective': 'three quarter', '3/4': 'three quarter', 'front left': (-35, 16), 'close': 'portrait', 'close up': 'portrait', 'wide': 'three quarter', 'bird': 'high', 'above': 'high'}.get(view.lower().replace('-', ' ').replace('_', ' '), view) if isinstance(view, str) else view
  if isinstance(view, str) and view.lower().replace('-', ' ').replace('_', ' ') not in VIEWS:
    raise ValueError(f'view is one of {", ".join(VIEWS)}, or two angles')
  a = VIEWS[view.lower().replace('-', ' ').replace('_', ' ')] if isinstance(view, str) else tuple(view)
  NOTE['camera'] = dict(angle=(a[0] + turn, a[1] + up), lens=lens or (110 if view == 'iso' else 65), fill=clamp(0.82 if fill is None else fill, 0.2, 0.97), own=(lens is not None, fill is not None), focus=_things(focus) or None, plain=view == 'three quarter' and not turn, blur=blur, follow=base.flat(follow)[0].name if follow else None)


def turntable(seconds=6):
  """The camera goes once around it."""
  NOTE['turn'] = seconds


def fly(views, seconds=6):
  """The camera goes from one view to the next: fly([(20, 10, 1.4), (60, 25, 1.0)]), each with degrees around, up, and distance (1 = all in the picture)."""
  NOTE['fly'] = ([tuple(v) if len(v) > 2 else (*v, 1.0) for v in views], seconds)


def light(kind='area', at=(0, 0, 2), to=None, power=1.0, size=0.5, color='white'):
  """A light of its own besides the general one. power 1 lights well what is near; kind: area, point, spot. to: where it shines."""
  NOTE['extra'].append((kind, vec(at), vec(to) if to is not None else None, power, size, color))


def carry(thing):
  """The light that was asked for last belongs to this thing and goes where it is moved."""
  NOTE['tied'][len(NOTE['extra']) - 1] = (thing, base.world(thing).inverted())


def _carried(i, at, to):
  if i in NOTE['tied']:
    thing, was = NOTE['tied'][i]
    try:
      m = base.world(thing) @ was
      return m @ at, m @ to if to is not None else None
    except ReferenceError:  # the thing was joined to another or taken away
      pass
  return at, to


def exposure(stops=0.0, contrast=None):
  """Brighter or darker as a whole, in stops; contrast: 'low', 'medium', 'high', 'very high'."""
  NOTE['look'] = (stops, contrast)


# Ground and rooms

def ground(mat='grass', size=None, z=0.0):
  """A wide flat ground that does not count as part of the thing."""
  from .solids import sheet
  o = sheet(size or 200, cells=2, at=(0, 0, z), mat=mat, name='Ground')
  o['bob_ground'] = size is None
  return tag(o, 'bob_set')


def floor(mat='planks', size=6, z=0.0):
  from .solids import box
  s = (size, size) if isinstance(size, (int, float)) else size
  return tag(box((*s, max(s) * 0.01), at=(0, 0, z - max(s) * 0.005), mat=mat, name='Floor'), 'bob_set')


def room(size=(4, 4, 2.6), floor='planks', wall='plaster', thick=0.12, windows=(), skirting='#f3f0ea'):
  """A room cut open towards the viewer: floor, back wall and left wall, the inside from z = 0. Its middle is (0, 0).
  windows: [(wall, along, z, width, height)], wall 'back' or 'left', along from the middle, z of its middle; they get frames and panes."""
  from .solids import box
  from .combine import cut
  w, d, h = size
  f = box((w + thick, d + thick, thick), at=(-thick / 2, thick / 2, -thick / 2), mat=floor, bevel=0, name='Floor')
  back = box((w + thick, thick, h), at=(-thick / 2, d / 2 + thick / 2, h / 2), mat=wall, bevel=0, name='Back wall')
  left = box((thick, d, h), at=(-w / 2 - thick / 2, 0, h / 2), mat=wall, bevel=0, name='Left wall')
  out = [f, back, left]
  if skirting:
    out += [box((w, 0.018, 0.09), at=(0, d / 2 - 0.009, 0.045), mat=skirting, name='Skirting'), box((0.018, d, 0.09), at=(-w / 2 + 0.009, 0, 0.045), mat=skirting, name='Skirting')]
  for side, along, z, ww, hh in windows:
    s = side == 'back'
    at = (along, d / 2 + thick / 2, z) if s else (-w / 2 - thick / 2, along, z)
    dims = lambda a, b, c: (a, b, c) if s else (b, a, c)
    cut(back if s else left, box(dims(ww, thick * 3, hh), at=at, bevel=0))
    e = 0.05
    for a, c, x, y, t in ((ww, e, 0, hh / 2 - e / 2, 0.6), (ww, e, 0, e / 2 - hh / 2, 0.6), (e, hh, ww / 2 - e / 2, 0, 0.56), (e, hh, e / 2 - ww / 2, 0, 0.56), (e * 0.7, hh, 0, 0, 0.5), (ww, e * 0.7, 0, 0, 0.46)):
      out.append(box(dims(a, thick * t, c), at=(at[0] + (x if s else 0), at[1] + (0 if s else x), z + y), mat='#f7f5f0', bevel=0.005, name='Window frame'))
    out.append(box(dims(ww + 0.12, thick * 0.9, 0.03), at=(at[0] + (0 if s else thick * 0.45), at[1] - (thick * 0.45 if s else 0), z - hh / 2 - 0.015), mat='#f7f5f0', name='Sill'))
    NOTE['extra'].append(('window', Vector(at) + Vector((0, 0.35, 0.1) if s else (-0.35, 0, 0.1)), Vector((at[0], 0, 0.3) if s else (0, at[1], 0.3)), 1.0, max(ww, hh), None))
  NOTE['light'] = NOTE['light'] or ('interior', 'day')
  return tag(out, 'bob_room')


# Building it

def _subject(focus=None):
  objs = [o for o in base.meshes(focus)] if focus else base.subjects()
  # Haze and clouds round about do not decide how near the camera goes.
  space = NOTE['light'] and NOTE['light'][1] == 'space'
  near = [o for o in objs if space or not o.get('bob_air') or o.name.startswith('Steam')]
  # A wide land with something small on it: what stands there is meant, and the land goes on beyond the picture.
  land = [o for o in near if o.get('bob_land')]
  wide = NOTE['light'] and NOTE['light'][0] == 'outdoor' and NOTE['light'][3]  # it goes on to the horizon: then the trees on it are only surroundings too
  green = ('Tree', 'Pine', 'Palm', 'Bush', 'Rock', 'Flower', 'Mushroom', 'Cloud', 'Grass') if wide else ()
  rest = [o for o in near if not o.get('bob_land') and not o.get('bob_scatter') and not _root(o).name.startswith(green)]
  if land and rest and not focus:
    a, b = bounds(land).size, bounds(rest).size
    if max(a.x, a.y) > 2.6 * max(b.x, b.y, b.z):
      near = rest
  return near or objs or base.on_floor()


def _root(o):
  while o.parent:
    o = o.parent
  return o


def _points(objs):
  """Points of the things as they really are, modifiers and all, over the whole time if something moves."""
  sc, out = bpy.context.scene, []
  frames = [sc.frame_current]
  if NOTE.get('moves') and not NOTE['turn'] and not (NOTE['camera'] or {}).get('follow'):
    frames = [round(1 + (sc.frame_end - 1) * i / 8) for i in range(9)]
  was = sc.frame_current
  for f in frames:
    if f != sc.frame_current:
      sc.frame_set(f)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
      if o.name not in bpy.context.view_layer.objects:
        continue
      e = o.evaluated_get(dg)
      if o.get('bob_scatter') or o.modifiers and any(m.type == 'ARMATURE' for m in o.modifiers):
        vs = e.data.vertices
        if len(vs):
          import numpy as np
          a = np.empty(len(vs) * 3, np.float32)
          vs.foreach_get('co', a)
          a = a.reshape(-1, 3)
          out += [e.matrix_world @ Vector(p) for p in a[:: max(1, len(a) // 1500)].tolist()]
      else:
        out += base.footed(o, [e.matrix_world @ v.co for v in list(o.data.vertices)[:: max(1, len(o.data.vertices) // 1500)]] + [e.matrix_world @ Vector(c) for c in base._box(o)])
  if sc.frame_current != was:
    sc.frame_set(was)
  return out


def frame(points, angle, lens, fill, ratio):
  """The nearest place for the camera from which all points are inside. Exact: each side of the picture is a plane."""
  az, el = math.radians(angle[0]), math.radians(min(89.5, angle[1]))
  back = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
  right = Vector((math.cos(az), math.sin(az), 0))
  up = back.cross(right)
  tx = 18 / lens * (1 if ratio >= 1 else ratio) * fill
  ty = 18 / lens * (1 / ratio if ratio >= 1 else 1) * fill
  P = [(p.dot(right), p.dot(up), -p.dot(back)) for p in points]
  A, B = max(x - tx * z for x, _, z in P), min(x + tx * z for x, _, z in P)
  C, D = max(y - ty * z for _, y, z in P), min(y + ty * z for _, y, z in P)
  z = min((B - A) / (2 * tx), (D - C) / (2 * ty), min(p[2] for p in P) - 1e-3)
  import numpy as np
  A3 = np.array(P)
  deep = A3[:, 2] - z
  def middle(i, low, high):  # as much room on both sides in the picture, not in space: what is near looks bigger
    for _ in range(30):
      e = (low + high) / 2
      q = (A3[:, i] - e) / deep
      low, high = (e, high) if q.max() + q.min() > 0 else (low, e)
    return (low + high) / 2
  far = max(p[2] for p in P) - z
  eye = right * middle(0, B - tx * far * 3, A + tx * far * 3) + up * middle(1, D - ty * far * 3, C + ty * far * 3) - back * z
  return eye, Matrix((right, up, back)).transposed().to_4x4()


def build(ratio=4 / 3, live=False):
  """Puts up what was noted: called once, when the source has run."""
  sc = bpy.context.scene
  if not NOTE['camera']:
    camera()
  if not NOTE['light']:
    studio()
  c, NOTE['ratio'] = NOTE['camera'], ratio
  objs = _subject([o for o in c['focus'] if o.name in bpy.data.objects] if c['focus'] else None)
  if not objs:
    raise ValueError('nothing was made: there is no solid object in the scene')
  pts = _points(objs)
  b = base.Bounds(pts)
  R = max(b.size.length / 2, 1e-6)
  shift = 0.0
  if NOTE['light'][0] == 'outdoor' and NOTE['light'][3] and c['plain']:
    # Out of doors one stands on the ground and looks along it: from higher up there is no horizon, and neither sky nor evening.
    c['angle'] = (c['angle'][0], 5.5 if NOTE['place'] else 7)
  if NOTE['place'] and c['angle'][1] < 25:  # the place wants room around the thing, and the thing stands a little below the middle
    c['lens'] = c['lens'] if c['own'][0] else 48
    c['fill'] = c['fill'] if c['own'][1] else 0.66
    shift = 0.045
  if c['plain'] and b.size.y > 4 * max(b.size.x, b.size.z) and not any(o.get('bob_ready') or o.parent and o.parent.get('bob_ready') for o in objs):
    c['angle'] = (62, c['angle'][1])  # a boat or a pencil that points at the viewer is seen more from its side
  cam = sc.camera
  if not cam or not cam.get('bob_own'):
    cam = base.link(bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')))
    sc.camera = cam
    eye, turn = frame(pts, c['angle'], c['lens'], c['fill'], ratio)
    if NOTE['turn']:  # the farthest of all sides, or it would run out of the picture halfway
      far = max(((frame(pts, (a, c['angle'][1]), c['lens'], c['fill'], ratio)[0] - b.centre).length for a in range(0, 360, 30)))
      eye = b.centre + (turn @ Vector((0, 0, 1))) * far
    cam.matrix_world = Matrix.Translation(eye) @ turn
    cam.data.lens = c['lens']
    cam.data.sensor_fit = 'AUTO'
    cam.data.shift_y = shift
    _moving(cam, b, eye, turn, c, pts, ratio)
  far = (cam.matrix_world.translation - b.centre).length
  cam.data.clip_start, cam.data.clip_end = max(1e-4, (far - R) * 0.02), (far + R) * 400
  if c['blur']:
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = max(1e-4, far - R * 0.35)
    cam.data.dof.aperture_fstop = max(0.01, c['lens'] / 1000 / (2 * c['blur'] * far * 0.035))
  az = c['angle'][0]
  kind, *how = NOTE['light']
  {'studio': _studio, 'outdoor': _outdoor, 'interior': _interior}[kind](b, R, az, *how)
  for i, (kind, at, to, power, size, color) in enumerate(NOTE['extra']):
    at, to = _carried(i, at, to)
    if kind == 'window':
      evening = NOTE['light'][0] == 'interior' and NOTE['light'][1] != 'day'
      _lamp('Window light', 'AREA', at, to, (90 if not evening else 12) * power, size, '#fff3df' if not evening else '#8fb0ff')
    else:
      # power 1 is as bright as the key light at the distance where it shines
      d = (at - (to if to is not None else b.centre)).length or R
      _lamp('Light', kind.upper(), at, to if to is not None else b.centre, power * 30 * d * d, size, color)
  v = sc.view_settings
  try:
    v.view_transform = 'AgX'
    v.look = f'AgX - {NOTE["look"][1].title()} Contrast' if NOTE['look'] and NOTE['look'][1] else 'AgX - Medium High Contrast'
  except TypeError:
    pass
  v.exposure = NOTE['look'][0] if NOTE['look'] else 0.0
  bpy.context.view_layer.update()
  return b


def _moving(cam, b, eye, turn, c, pts, ratio):
  sc = bpy.context.scene
  if NOTE['turn']:
    sc.frame_end = round(NOTE['turn'] * sc.render.fps)
    hub = base.link(bpy.data.objects.new('Turntable', None))
    hub.location = b.centre
    m = cam.matrix_world.copy()
    cam.parent = hub
    cam.matrix_basis = Matrix.Translation(-b.centre) @ m
    from .motion import curves
    for f, a in ((1, 0), (sc.frame_end + 1, 2 * math.pi)):
      hub.rotation_euler.z = a
      hub.keyframe_insert('rotation_euler', index=2, frame=f)
    for cu in curves(hub):
      for k in cu.keyframe_points:
        k.interpolation = 'LINEAR'
  elif c.get('follow') and NOTE.get('moves') and c['follow'] in bpy.data.objects:
    # Goes along a little behind, as somebody would who holds the camera, so that the speed is felt.
    o, places = bpy.data.objects[c['follow']], []
    for f in range(1, sc.frame_end + 1, 2):
      sc.frame_set(f)
      places.append((f, o.matrix_world.translation.copy()))
    sc.frame_set(1)
    late = places[0][1].copy()
    for f, p in places:
      late = late.lerp(p, 0.55)
      cam.location = eye + (late - places[0][1])
      cam.keyframe_insert('location', frame=f)
  elif NOTE['fly']:
    views, seconds = NOTE['fly']
    sc.frame_end = max(sc.frame_end if NOTE.get('moves') else 1, round(seconds * sc.render.fps))
    path = base.spline([(*v,) for v in views], 24) if len(views) > 2 else [tuple(x + (y - x) * (i / 24) for x, y in zip(*views)) for i in range(25)]
    last = None
    for i, (a, u, k) in enumerate(path):
      s = i / (len(path) - 1)
      s = s * s * (3 - 2 * s)
      e, t = frame(pts, (a, u), c['lens'], c['fill'], ratio)
      e = b.centre + (e - b.centre) * k
      cam.location = e
      q = t.to_euler('XYZ', last) if last else t.to_euler()
      cam.rotation_euler = last = q
      fr = 1 + s * (sc.frame_end - 1)
      cam.keyframe_insert('location', frame=fr)
      cam.keyframe_insert('rotation_euler', frame=fr)


def _lamp(name, kind, at, to, power, size, color):
  l = bpy.data.lights.new(name, kind)
  l.energy, l.color = power, rgb(color or 'white')
  if kind == 'AREA':
    l.shape, l.size = 'DISK', max(size, 1e-4)
  elif kind in ('POINT', 'SPOT'):
    l.shadow_soft_size = size * 0.5
    l.energy = power
  o = base.link(bpy.data.objects.new(name, l))
  o.location = at
  d = to - at
  o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler() if d.length > 1e-9 else (0, 0, 0)
  o['bob_light'] = True
  return o


def _around(b, R, az, el, far):
  a, e = math.radians(az), math.radians(el)
  return b.centre + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * R * far


def _world(color, strength=1.0, top=None):
  w = bpy.data.worlds.new('World')
  bpy.context.scene.world = w
  if bpy.app.version < (5, 0):
    w.use_nodes = True
  t = w.node_tree
  bg = next((n for n in t.nodes if n.type == 'BACKGROUND'), None) or t.nodes.new('ShaderNodeBackground')
  out = next((n for n in t.nodes if n.type == 'OUTPUT_WORLD'), None) or t.nodes.new('ShaderNodeOutputWorld')
  t.links.new(bg.outputs[0], out.inputs['Surface'])
  bg.inputs[0].default_value, bg.inputs[1].default_value = (*rgb(color), 1), strength
  w.color = rgb(color)
  return t, bg


def _studio(b, R, az, mood, floor, wall):
  key, fill, rim, amb, ground, warm, cold = STUDIO[mood]
  from .materials import Net, make
  t, bg = _world('#ffffff', 1.0)
  # A studio that is only seen in reflections: bright above, two soft panels, darker below.
  net = Net(t)
  s = net.split(net.node('ShaderNodeTexCoord').outputs['Generated'])
  g = net.math('ADD', net.math('MULTIPLY', net.ramp(s[2], (0.0, 0.15), (0.55, 0.45), (0.95, 1.0)), 1.0), 0.0)
  # What looks at the viewer mirrors what is behind the viewer: without a wide soft panel there, gold and chrome are black.
  a = math.radians(az)
  front = net.math('ADD', net.math('MULTIPLY', s[0], math.sin(a)), net.math('MULTIPLY', s[1], -math.cos(a)))
  panel = net.math('MULTIPLY', net.ramp(front, (0.45, 0.0), (0.85, 1.0)), net.ramp(net.math('ADD', net.math('MULTIPLY', s[2], 0.5), 0.5), (0.42, 0.25), (0.6, 1.0), (0.78, 0.2)))
  g = net.math('ADD', g, net.math('MULTIPLY', panel, 1.1 if amb > 0.2 else 4.5))
  t.links.new(net.math('MULTIPLY', g, amb * 1.25), bg.inputs[1])
  _lamp('Key', 'AREA', _around(b, R, az - 48, 42, 4.2), b.centre, key * 58 * (R * 4.2) ** 2 / 10, R * 2.4, warm)
  _lamp('Fill', 'AREA', _around(b, R, az + 58, 18, 4.6), b.centre, fill * 40 * (R * 4.6) ** 2 / 10, R * 3.6, '#f4f8ff')
  _lamp('Rim', 'AREA', _around(b, R, az + 152, 38, 4.0), b.centre, rim * 46 * (R * 4) ** 2 / 10, R * 1.8, cold)
  own = base.on_floor()
  if own and not any(o.get('bob_ground') or o.get('bob_land') for o in own) and max(bounds(own).size) < R * 30 and not any(o.get('bob_room') for o in bpy.data.objects):
    # A table or a small floor that was called scenery still stands in the studio.
    b, own = base.Bounds([b.lo, b.hi, Vector((b.centre.x, b.centre.y, min(b.bottom, bounds(own).bottom)))]), []
  if floor is not False and not own and wall is not False:
    _backdrop(b, R, az, make(floor if floor is not None else ground, rough=0.62) if not isinstance(floor, bpy.types.Material) else floor)
  elif floor is not False and not own:
    base.tag(_plane(b, R * 60, make(floor or ground)), 'bob_set')


def _plane(b, size, mat):
  from .solids import sheet
  return sheet(size, cells=2, at=(b.centre.x, b.centre.y, b.bottom - size * 1e-6), mat=mat, name='Floor')


def _backdrop(b, R, az, mat):
  """One sheet that runs from the floor up the wall in a wide bend, so that no line is seen behind the thing."""
  prof = [(-14, 0), (3.2, 0)] + [(3.2 + 4 * math.sin(math.radians(a)), 4 - 4 * math.cos(math.radians(a))) for a in range(6, 91, 6)] + [(7.2, 26)]
  verts, w = [], 34 * R
  for y, z in prof:
    verts += [(-w, y * R, z * R), (w, y * R, z * R)]
  o = base.solid('Backdrop', verts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)], fix=False)
  base.smooth(o, 180)
  o.rotation_euler.z = math.radians(az)
  o.location = (b.centre.x, b.centre.y, b.bottom - R * 1e-4)
  o.data.materials.append(mat)
  o['bob_set'] = o['bob_backdrop'] = True


def _outdoor(b, R, az, time, sun, ground, clouds):
  high, power, color, soft, top, low, strength = SKIES[time]
  from .materials import Net
  t, bg = _world(top, strength)
  net = Net(t)
  s = net.split(net.node('ShaderNodeTexCoord').outputs['Generated'])
  z = s[2]
  # Seen from above, a model on its own stands before a calm, bright ground instead of a second sky.
  under = {'noon': rgb('#b9dcef'), 'morning': rgb('#cbe3ee'), 'sunset': rgb('#ffcfae')}.get(time, rgb(low))
  under = tuple(c * 1.35 for c in under) if time in ('noon', 'morning') else under
  sky = net.ramp(net.math('ADD', net.math('MULTIPLY', z, 0.9), 0.1), (0.0, under), (0.04, under), (0.14, rgb(low)), (0.208, tuple(a * 0.75 + c * 0.25 for a, c in zip(rgb(low), rgb(top)))), (0.595, rgb(top)))
  if clouds and time not in ('overcast', 'space'):
    # Flat clouds that get smaller towards the horizon.
    flat = net.node('ShaderNodeCombineXYZ')
    deep = net.math('ADD', net.math('MAXIMUM', z, 0.0), 0.12)
    net.set(flat, 'X', net.math('DIVIDE', s[0], deep))
    net.set(flat, 'Y', net.math('DIVIDE', s[1], deep))
    n = net.noise(flat.outputs[0], 1.1, 7, 0.58, 0.3)
    f = net.math('MULTIPLY', net.ramp(n, (0.72 - clouds * 0.5, 0.0), (0.95 - clouds * 0.45, 1.0)), net.ramp(z, (0.02, 0.0), (0.2, 0.9)))
    white = {'sunset': '#ffd9c4', 'night': '#27365c'}.get(time, '#ffffff')
    sky = net.mix(f, sky, rgb(white))
  if time in ('night', 'space'):
    d = net.cells(net.node('ShaderNodeTexCoord').outputs['Generated'], 190)
    sky = net.mix(net.math('MULTIPLY', net.ramp(d, (0.02, 1.0), (0.07, 0.0)), net.ramp(z, (0.0, 0.0), (0.2, 1.0)) if time == 'night' else 1.0), sky, (3.0, 3.2, 3.6))
  t.links.new(sky, bg.inputs[0])
  l = bpy.data.lights.new('Sun', 'SUN')
  l.energy, l.color, l.angle = power, rgb(color), math.radians(soft)
  o = base.link(bpy.data.objects.new('Sun', l))
  low_sun = NOTE['place'] and sun is None and time in ('sunset', 'morning')
  a = az - 52 if sun is None else az + sun
  if low_sun:  # it goes down over the sea or behind the hills, and still reaches the side that is seen
    a = az + 118
    d = math.radians(az + 180 - 13)
    way = Vector((math.sin(d) * math.cos(0.075), -math.cos(d) * math.cos(0.075), math.sin(0.075)))
    near = net.math('ADD', net.math('ADD', net.math('MULTIPLY', s[0], way.x), net.math('MULTIPLY', s[1], way.y)), net.math('MULTIPLY', z, way.z))
    # Reckoned, not with a ramp: its 256 steps would make the sun ten times too big.
    halo = net.math('MULTIPLY', net.math('POWER', net.math('MAXIMUM', near, 0.0), 26.0), 0.55)
    disc = net.math('MULTIPLY', net.math('MULTIPLY', net.math('SUBTRACT', near, 0.99930), 5000.0, clamp=True), 7.0)
    glow = net.math('ADD', net.math('ADD', halo, net.math('MULTIPLY', net.math('POWER', net.math('MAXIMUM', near, 0.0), 700.0), 1.2)), disc)
    warm = net.mix(1.0, rgb('#ff9a4d' if time == 'sunset' else '#ffd9a0'), glow, 'MULTIPLY')
    t.links.new(net.mix(1.0, sky, warm, 'ADD'), bg.inputs[0])
  o.location = _around(b, R, a, high, 5)
  o.rotation_euler = (b.centre - o.location).to_track_quat('-Z', 'Y').to_euler()
  o['bob_light'] = True
  if time == 'space':  # there is no sky that brightens the side in shadow, and half of a ship would be black
    l = bpy.data.lights.new('Fill', 'SUN')
    l.energy, l.color, l.angle = 1.5, rgb('#b8ccff'), math.radians(20)
    o = base.link(bpy.data.objects.new('Fill', l))
    o.location = _around(b, R, az + 28, 34, 5)
    o.rotation_euler = (b.centre - o.location).to_track_quat('-Z', 'Y').to_euler()
    o['bob_light'] = True
    # The side towards the viewer is in shadow then; the wide sky behind him lights it.
  if low_sun:
    _soft(b, R, az - 40, 26, 1.1, '#ffd9c0')
  if NOTE['place']:
    from . import places
    import functools
    cam = bpy.context.scene.camera
    away = Vector((-math.sin(math.radians(az)), math.cos(math.radians(az)), 0))
    far = (b.centre - cam.matrix_world.translation).dot(away) if cam else R * 5
    wide = 18 / (cam.data.lens if cam else 48) * min(1, NOTE.get('ratio') or 1)
    land = places.Land(b, R, az, low, lambda m: _hazy(m, max(R, 1.2), low), far, wide)
    places.BUILD[NOTE['place']](land, functools.partial(_plain, b, R, low=low, land=land), time)
    from . import materials
    materials.fit()
  elif ground:
    _plain(b, R, ground, low)


def _soft(b, R, az, high, power, color):
  l = bpy.data.lights.new('Sky light', 'SUN')
  l.energy, l.color, l.angle = power, rgb(color), math.radians(60)
  o = base.link(bpy.data.objects.new('Sky light', l))
  o.location = _around(b, R, az, high, 5)
  o.rotation_euler = (b.centre - o.location).to_track_quat('-Z', 'Y').to_euler()
  o['bob_light'] = True


HARD = ('asphalt', 'concrete', 'tiles', 'planks', 'cobblestone', 'marble', 'brick', 'plaster', 'water', 'sea', 'ice')


def _hazy(m, R, low):
  """The colour of the air lies over what is far away."""
  from .materials import Net
  m = m.copy()
  net = Net(m.node_tree)
  out = next(x for x in m.node_tree.nodes if x.type == 'OUTPUT_MATERIAL')
  air = net.node('ShaderNodeEmission', Color=(*rgb(low), 1), Strength=SKIES[NOTE['light'][1]][6] * 0.9)
  far = net.ramp(net.math('DIVIDE', net.node('ShaderNodeCameraData').outputs['View Distance'], R * 170), *(((0.03, 0.0), (0.3, 0.45), (0.95, 0.97)) if not NOTE['place'] else ((0.03, 0.0), (0.35, 0.22), (1.0, 0.5))))
  mix = net.node('ShaderNodeMixShader')
  m.node_tree.links.new(far, mix.inputs[0])
  m.node_tree.links.new(out.inputs['Surface'].links[0].from_socket, mix.inputs[1])
  m.node_tree.links.new(air.outputs[0], mix.inputs[2])
  m.node_tree.links.new(mix.outputs[0], out.inputs['Surface'])
  return m


def _plain(b, R, ground, low, high=None, land=None, color=None, level=None, name='Ground', waves=None):
  """Open country: flat where the thing stands, gentle hills farther off, and the colour of the air over what is far away.
  high(u, v): a land of its own; level: one height for all of it, as water has."""
  from mathutils import noise
  from .materials import Net, make
  hard = isinstance(ground, str) and ground.lower() in HARD
  fine = high is not None
  verts, faces, n = [(0, 0, 0)], [], 160 if fine else 96
  rings = [1.5 * 1.16 ** i for i in range(33)] if not fine else [0.6 * 1.07 ** i for i in range(84)]  # up to 170 times the size of the thing
  for r in rings:
    for i in range(n):
      a = 2 * math.pi * i / n
      x, y = math.cos(a) * r, math.sin(a) * r
      if fine:
        verts.append((x * R, y * R, high(*land.uv(x * R, y * R))))
        continue
      far = clamp((r - 9) / 40, 0, 1)
      z = 0 if hard or level is not None else far * far * (3 - 2 * far) * (4.5 + 7 * noise.noise(Vector((x / 26, y / 26, 3.1))) + 2.5 * noise.noise(Vector((x / 9, y / 9, 7.7))) * far)
      verts.append((x * R, y * R, z * R * 0.75))
  faces += [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
  for k in range(len(rings) - 1):
    faces += [(1 + k * n + i, 1 + (k + 1) * n + i, 1 + (k + 1) * n + (i + 1) % n, 1 + k * n + (i + 1) % n) for i in range(n)]
  o = base.solid(name, verts, faces, fix=False)
  base.smooth(o, 180)
  o.location = (b.centre.x, b.centre.y, b.bottom - R * 1e-4 + (level or 0))
  m = make(ground, color).copy()
  if land and 'bob_scale' in m:
    from .materials import _set
    _set(m, land.k * {'sea': 3, 'asphalt': 0.5}.get(ground, 1.6), 'z')
    m['bob_fit'] = True
  net = Net(m.node_tree)
  p = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
  if p and level is None:
    # Big, soft patches, as no meadow has one colour.
    s = p.inputs['Base Color']
    where = net.node('ShaderNodeTexCoord').outputs['Object']
    patches = net.ramp(net.noise(where, 0.35 / R, 4, 0.6), (0.3, 0.95), (0.7, 1.55)) if not land else net.ramp(net.noise(where, 0.35 / R, 4, 0.6), (0.3, 0.85), (0.7, 1.2))
    had = s.links[0].from_socket if s.links else tuple(s.default_value)[:3]
    net.set(p, 'Base Color', net.mix(1.0, had, patches, 'MULTIPLY'))
  o.data.materials.append(_hazy(m, R if not land else max(R, 1.2), low))
  o['bob_set'] = True


def _interior(b, R, az, mood):
  day = mood == 'day'
  _world('#dfeaf5' if day else '#1c2540', 0.75 if day else 0.25)
  c = b.centre
  _lamp('Ceiling', 'AREA', Vector((c.x, c.y - b.size.y * 0.1, b.top + R * 0.5)), Vector((c.x, c.y, b.bottom)), (26 if day else 16) * R * R, R * 1.1, '#fff6ea' if day else '#ffd2a0')
  _lamp('Front', 'AREA', _around(b, R, az + 38, 26, 3.4), c, (30 if day else 10) * R * R, R * 1.6, '#fffaf2' if day else '#ffcf9f')
