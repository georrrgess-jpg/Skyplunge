"""blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python test/blender-workshop.py"""
import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src/main/craft/blender'))
import bpy
import bob
import guard

for name in 'birdhouse espresso_machine grand_piano lighthouse photo_camera submarine telescope wishing_well'.split():
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bob.stage.clear()
  guard.build(f'import bob\nbob.{name}(size=0.65, color="#296795", at=(2,0,0), rot=(0,0,23), on=0.5)', bob.KIT)()
  root, = [o for o in bpy.context.scene.objects if o.get('bob_ready') == name]
  meshes = list(bob.base.meshes(root))
  assert len(meshes) >= 8, name
  assert len({o.active_material.name for o in meshes}) >= 3, name
  assert all(o.data.polygons and all(math.isfinite(x) for v in o.data.vertices for x in v.co) for o in meshes)
  b = bob.bounds(root)
  assert abs(b.bottom - .5) < .001 and b.left < 2 < b.right and 1 < b.most < 4, (name, b.lo, b.size)
  if name == 'grand_piano':
    assert sum(o.name.startswith('White key') for o in meshes) == 52
    assert sum(o.name.startswith('Black key') for o in meshes) == 36
  print(name, len(meshes), 'parts', flush=True)

from bob import measure
bpy.ops.wm.read_factory_settings(use_empty=True)
bob.stage.clear()
bob.grand_piano(rot=(0,0,25))
assert not measure.scene()['twins'], 'adjacent keys mistaken for overlapping geometry'
for name in ('First', 'Duplicate'):
  bob.box((2,2,.1), at=(5,0,.05), name=name)
assert measure.scene()['twins'], 'genuine coplanar duplicates were missed'

# A fruit is no ball in one colour: skin in tones of its own, a stalk, a leaf, and it stands where it was put.
for kind in ('apple', 'pear', 'orange', 'lemon', 'cherries', 'strawberry', 'banana'):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bob.stage.clear()
  guard.build(f'import bob\nbob.fruit("{kind}", at=(1,0,0), on=0.5)', bob.KIT)()
  whole = [o for o in bpy.context.scene.objects if o.type == 'MESH']
  assert len(whole) >= 3 and len({o.active_material.name for o in whole}) >= 2, kind
  b = bob.bounds(whole)
  assert abs(b.bottom - .5) < .002 and .02 < b.most < .3, (kind, b.lo, b.size)
  seen = measure.scene()
  assert not seen['plain'] and not seen['bare'] and not seen['floating'] and not seen['flipped'], (kind, seen)
  print(kind, len(whole), 'parts', flush=True)

for mat, plain in (('"#808080"', True), ('"#c8502a"', False), ('"oak"', False), ('"chrome"', False)):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bob.stage.clear()
  guard.build(f'import bob\nbob.box((1,1,1), mat={mat})', bob.KIT)()
  assert measure.scene()['plain'] is plain, mat
