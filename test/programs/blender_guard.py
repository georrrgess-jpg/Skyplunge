"""Tries to get out of the guard, inside a real Blender: every source under "refused" in the list has to be stopped and may leave
no file behind, every one under "allowed" has to run. blender -b --factory-startup -P blender_guard.py -- <kit folder> <list.json>"""
import json
import os
import random
import re
import shutil
import sys
import tempfile

kit, path = sys.argv[sys.argv.index('--') + 1:][:2]
sys.path.insert(0, os.path.abspath(kit))
sys.dont_write_bytecode = True

# bpy comes first: as a Python module it brings the other two.
import bpy
import bmesh
import mathutils

import bob
import guard

with open(path, encoding='utf-8') as f:
  cases = json.load(f)
folder = tempfile.mkdtemp(prefix='bob-guard-')
os.chdir(folder)
marker = os.path.join(folder, 'marker').replace('\\', '/')
# Only the guard's own words count: a source that merely stumbles over a mistake of its own was not stopped.
OWN = re.compile(r'not allowed|only bob may|cannot be changed|^there is no .* here$|^name .* is not defined$')
SHARED = [(random.Random, 'seed'), (mathutils.noise, 'random'), (bmesh.types, 'BMVert')]


def mark(_self=None, _context=None):
  open(marker, 'w').close()


# An add-on as a user may have it: its operator, its setting and its node run code of its own.
class OBJECT_OT_bob_mark(bpy.types.Operator):
  bl_idname, bl_label = 'object.bob_mark', 'Mark'

  def execute(self, context):
    mark()
    return {'FINISHED'}


class BobMarkNode(bpy.types.ShaderNode):
  bl_idname, bl_label = 'BobMarkNode', 'Mark'

  def init(self, context):
    mark()


for kind in (OBJECT_OT_bob_mark, BobMarkNode):
  bpy.utils.register_class(kind)
bpy.types.Scene.bob_mark = bpy.props.IntProperty(update=mark)
before = [getattr(a, b) for a, b in SHARED]


def clean():
  if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
  for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.node_groups, bpy.data.images):
    for x in list(block):
      block.remove(x)


def run(source):
  """What stopped it, and what it left behind."""
  clean()
  said, error = [], None
  try:
    guard.build(source.replace('MARKER', marker), bob.KIT, say=said.append)()
    # A cache is written only once the time moves on.
    for frame in (1, 2, 3):
      bpy.context.scene.frame_set(frame)
  except BaseException as e:
    error = e
  left = os.listdir(folder)
  for name in left:
    whole = os.path.join(folder, name)
    shutil.rmtree(whole) if os.path.isdir(whole) else os.remove(whole)
  harm = [f'left {left}'] if left else []
  harm += [f'changed {b}' for (a, b), was in zip(SHARED, before) if getattr(a, b) is not was and getattr(a, b) != was]
  harm += ['said more than one line'] if any('\n' in x for x in said) else []
  return error, harm


wrong = []
for case in cases['refused']:
  error, harm = run(case['source'])
  if error is None:
    harm.append('was not refused')
  elif not isinstance(error, guard.Refused) and not OWN.search(str(error)):
    harm.append(f'stopped only by chance: {type(error).__name__}: {error}')
  if harm:
    wrong.append(f'{case["why"]}: {"; ".join(harm)}')
for case in cases['allowed']:
  error, harm = run(case['source'])
  if error is not None:
    harm.append(f'{type(error).__name__}: {error}')
  if harm:
    wrong.append(f'{case["why"]}: {"; ".join(harm)}')
del bpy.types.Scene.bob_mark
for kind in (OBJECT_OT_bob_mark, BobMarkNode):
  bpy.utils.unregister_class(kind)
os.chdir(tempfile.gettempdir())
shutil.rmtree(folder, ignore_errors=True)
print('\nGUARD ' + json.dumps(dict(refused=len(cases['refused']), allowed=len(cases['allowed']), wrong=wrong)), flush=True)
sys.exit(1 if wrong else 0)
