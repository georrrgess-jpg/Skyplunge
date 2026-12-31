"""The kit that a source uses as `bob`: short words for what experts do in Blender. What is public is listed in KIT; only that,
and nothing of Blender's own files or settings, can be reached from a source."""
from . import base, beings, combine, creatures, materials, motion, nature, organic, ready, solids, stage, things, vehicles
from .base import bounds, flat_shaded, hang, shade, spline, vec
from .beings import act, animal, anchor, person, pose, rig, wear
from .combine import array, copy, cut, decimate, group, inlay, join, mirror, move, overlap, remove, resize, rest, ring, row, scatter, solidify, stick, turn, union
from .creatures import monster, robot
from .fruit import fruit
from .materials import paint
from .motion import animate, fall, glow_pulse, grow, hover, settle, spin, travel
from .nature import bush, cloud, flower, grass, island, mushroom, palm, pine, rock, terrain, tree, water
from .organic import bend, blob, drape, fuse, refine, rough, shape, skin, taper, twist
from .ready import balloon, boat, building, burger, campfire, desk, donut, finger_ring, fries, guitar, house, ice_cream, rain, shoe, skateboard, sneakers, snowman, spaceship, street_lamp, sword, tent, treehouse
from .solids import box, capsule, circle, cone, cushion, cylinder, gear, lathe, loft, plate, polygon, rounded, sheet, sphere, star, text, torus, tube
from .stage import camera, exposure, floor, fly, ground, interior, light, outdoor, room, studio, turntable
from .things import books, curtain, flame, lamp, plant, sofa, steam, wheel
from .vehicles import bike, car
from .workshop import birdhouse, espresso_machine, grand_piano, lighthouse, photo_camera, submarine, telescope, wishing_well


def mat(kind='plastic', color=None, **k):
  return materials.make(kind, color, **k)


def materials_list():
  return materials.names()


def units(name='m'):
  """What one unit is: 'm', 'cm' or 'mm'. For 3D printing write in mm."""
  import bpy
  f = {'m': 1.0, 'cm': 0.01, 'mm': 0.001}[name]
  u = bpy.context.scene.unit_settings
  u.system, u.scale_length = 'METRIC', f
  u.length_unit = {'m': 'METERS', 'cm': 'CENTIMETERS', 'mm': 'MILLIMETERS'}[name]


def air(things):
  """These may hang in the air: birds, stars, planets, drops."""
  return base.tag(things, 'bob_air')


def scenery(things):
  """These are only surroundings: the camera and the measurements leave them out."""
  return base.tag(things, 'bob_set')


def got(name):
  """An object of a file that was opened or brought in, by its name; without the exact name the nearest."""
  import difflib
  import bpy
  if name in bpy.data.objects:
    return bpy.data.objects[name]
  near = difflib.get_close_matches(name, [o.name for o in bpy.data.objects], 1, 0.3)
  if not near:
    raise ValueError(f'there is no object “{name}”; there are {", ".join(o.name for o in list(bpy.data.objects)[:40])}')
  return bpy.data.objects[near[0]]


def all_objects(kind='MESH'):
  import bpy
  return [o for o in bpy.context.scene.objects if o.type == kind]


def mend(things):
  """Puts a broken model right: doubles, holes, faces that look inwards."""
  from .output import mend as one
  for o in base.meshes(things):
    base.apply(o)
    one(o)
  return things


def size_to(things, size, axis=None):
  """Makes it exactly so big: the longest side, or the one along axis."""
  b = base.bounds(things)
  now = b.most if axis is None else b.size['xyz'.index(axis)]
  return resize(things, size / max(now, 1e-9), about=b.centre)


NAMES = '''box cylinder cone sphere torus lathe tube capsule loft plate circle rounded star polygon gear text sheet cushion
blob fuse skin shape rough refine bend twist taper drape
cut inlay union overlap join group copy mirror row ring array scatter move turn resize size_to rest stick hang remove solidify decimate mend
mat paint shade flat_shaded materials_list bounds spline units air scenery got all_objects
tree pine palm bush rock terrain island grass flower mushroom fruit cloud water
person animal robot monster wear anchor pose act rig
car bike wheel plant books sofa lamp curtain steam flame
balloon boat building burger campfire desk donut finger_ring fries guitar house ice_cream rain shoe skateboard sneakers snowman spaceship street_lamp sword tent treehouse
birdhouse espresso_machine grand_piano lighthouse photo_camera submarine telescope wishing_well
studio outdoor interior camera turntable fly light exposure ground floor room
animate spin travel hover fall settle grow glow_pulse'''.split()


def _kindly(make):
  """Ready things also take what every plain solid takes: a source should not fail over a name."""
  import functools
  import inspect
  had = inspect.signature(make).parameters

  @functools.wraps(make)
  def one(*a, **k):
    more = {x: k.pop(x) for x in ('name', 'rot', 'on', 'parent') if x in k and x not in had}
    o = make(*a, **k)
    if more.get('name') and hasattr(o, 'name'):
      o.name = str(more['name'])
    if more.get('rot') is not None:
      turn(o, more['rot'], about=o.matrix_world.translation if hasattr(o, 'matrix_world') else None)
    if more.get('on') is not None:
      move(o, by=(0, 0, base.level(more['on']) - bounds(o).bottom))
    if more.get('parent') is not None:
      for x in base.flat(o):
        hang(x, more['parent'])
    for x in base.flat(o):
      if hasattr(x, 'get'):
        x['bob_ready'] = make.__name__
    return o
  return one


READY = 'tree pine palm bush terrain island flower mushroom fruit cloud water person animal robot monster car bike wheel plant books sofa lamp curtain steam flame balloon boat building burger campfire desk donut finger_ring fries guitar house ice_cream shoe skateboard sneakers snowman spaceship street_lamp sword tent treehouse birdhouse espresso_machine grand_piano lighthouse photo_camera submarine telescope wishing_well'.split()

# Other words for the same thing, as those who know Blender itself or another kit write them.
SAME = {'radius': 'r', 'height': 'h', 'depth': 'h', 'width': 'w', 'thickness': 'thick', 'color': 'mat', 'colour': 'color', 'material': 'mat', 'location': 'at', 'loc': 'at', 'position': 'at', 'pos': 'at', 'center': 'at',
        'rotation': 'rot', 'rotate': 'rot', 'h': 'height', 'segments': 'sides', 'vertices': 'sides', 'text': 'body', 'strength': 'power', 'energy': 'power', 'mode': 'kind', 'type': 'kind', 'smoothness': 'soft', 'count': 'n', 'number': 'n'}
# What only refines a thing may be missing where a thing does not know it. Anything else that is unknown is told.
EXTRA = {'lowpoly', 'seed', 'name', 'bevel', 'sides', 'detail', 'smooth', 'soft', 'cute', 'shadow', 'segments'}


def forgiving(f, more=()):
  """Takes other names for what a word of the kit knows, and does without what does not matter."""
  import functools
  import inspect
  p = inspect.signature(f).parameters
  if not inspect.isfunction(f) or any(x.kind == x.VAR_POSITIONAL for x in p.values()):
    return f
  every = set(p) | set(more)
  if any(x.kind == x.VAR_KEYWORD for x in p.values()):  # what it only hands on
    on = {'cone': solids.cylinder, 'torus': solids.lathe, 'capsule': solids.tube, 'gear': solids.plate, 'island': nature.terrain, 'mat': materials.make}.get(f.__name__)
    every |= set(inspect.signature(on).parameters) if on else set()
    every |= set() if f.__name__ in ('mat', 'island') else set(inspect.signature(base.finish).parameters)

  @functools.wraps(f)
  def g(*a, **k):
    out = {}
    given = set(list(p)[:len(a)])
    for key, v in k.items():
      if key not in every:
        as_ = SAME.get(key)
        if as_ in every and as_ not in k and as_ not in given:
          key = as_
        elif key in EXTRA:
          continue
      out[key] = v
    return f(*a, **out)
  return g


KIT = {n: forgiving(_kindly(globals()[n]), ('name', 'rot', 'on', 'parent')) if n in READY else forgiving(globals()[n]) for n in NAMES}
globals().update(KIT)
