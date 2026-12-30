"""Runs inside a visible Blender that Bob has started: builds each new version while the user looks on. It takes jobs only from the
folder that it was started with, only with the word that lies there, and every source goes through the same allow-list."""
import array
import hmac
import json
import os
import sys
import time

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy

import runner
from bob import materials, stage

ROOT = os.path.realpath(sys.argv[sys.argv.index('--') + 1])
JOBS = os.path.join(ROOT, 'jobs')
S = dict(next=1, mine=None)
WORD = open(os.path.join(ROOT, 'word'), encoding='utf-8').read().strip()


class Theirs(Exception):
  """The user has changed something in this window."""


def alive():
  with open(os.path.join(ROOT, 'alive'), 'w') as f:
    f.write(str(time.time()))


def shape_of(o):
  """What the numbers in print_of do not tell: points that were moved, a lamp or a camera that was turned to something else."""
  d = o.data
  if o.type == 'MESH':
    co = array.array('f', bytes(12 * len(d.vertices)))
    d.vertices.foreach_get('co', co)
    return hash(co.tobytes())
  return tuple(str(getattr(d, k, '')) if k == 'type' else tuple(round(x, 4) for x in getattr(d, k)) if k == 'color' and hasattr(d, k) else round(getattr(d, k, 0) or 0, 4) for k in ('type', 'energy', 'color', 'lens')) if o.type in ('LIGHT', 'CAMERA') else 0


def paint_of(m):
  """The values that are typed into a material."""
  nodes = m.node_tree.nodes if m.node_tree else ()
  return m.name, len(nodes), tuple(round(x, 4) for n in nodes for i in n.inputs if hasattr(i, 'default_value') and not isinstance(i.default_value, str) for x in (i.default_value if hasattr(i.default_value, '__len__') else (i.default_value,)) if isinstance(x, (int, float)))


def print_of():
  """How the scene looks, so that a change by the user is noticed."""
  out = [paint_of(m) for m in sorted(bpy.data.materials, key=lambda m: m.name)]
  for o in sorted(bpy.data.objects, key=lambda o: o.name):
    out.append((o.name, tuple(round(x, 4) for r in o.matrix_world for x in r), len(o.data.vertices) if o.type == 'MESH' else 0, len(o.modifiers), tuple(s.material.name if s.material else '' for s in o.material_slots), shape_of(o)))
  return hash(tuple(out))


def untouched():
  """The file is as Blender opens it, or as Bob left it: nothing of the user's is in it."""
  if len(bpy.data.scenes) > 1 or bpy.data.filepath:
    return False
  if S['mine'] is not None:
    return S['mine'] == print_of()
  names = {o.name for o in bpy.data.objects}
  if not names <= {'Cube', 'Camera', 'Light'} or print_of() != S['start']:
    return False
  return S['dirty'] or not bpy.data.is_dirty  # older versions call the file changed from the very beginning


def begin():
  """How the window was when Bob opened it."""
  bpy.context.view_layer.update()
  S.update(start=print_of(), dirty=bpy.data.is_dirty)


def show():
  for w in bpy.context.window_manager.windows:
    for a in w.screen.areas:
      if a.type == 'VIEW_3D':
        s = a.spaces.active
        s.shading.type = 'MATERIAL'
        s.clip_end = 10000
        s.region_3d.view_perspective = 'CAMERA'
        s.overlay.show_overlays = False


def build(job):
  if bpy.context.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
  if job.get('file'):
    raise runner.Wrong('their own file is not opened here')
  if not untouched():  # what the user has made here is theirs: Bob opens another window
    raise Theirs()
  runner.guard.build(job['source'], runner.bob.KIT)  # what may not run does not take away what they see now
  runner.clean()
  try:
    fill(job)
  finally:
    S['mine'] = print_of()
  bpy.ops.ed.undo_push(message='Bob')


def fill(job):
  runner.run_source(job['source'])
  runner.tidy()
  materials.fit()
  stage.build(4 / 3)
  show()
  bpy.context.view_layer.update()


def one():
  """The next job, if there is one."""
  at = os.path.join(JOBS, f'{S["next"]}.json')
  if not os.path.isfile(at) or os.path.dirname(os.path.realpath(at)) != os.path.realpath(JOBS) or os.path.getsize(at) > 1000000:
    return False
  n, S['next'] = S['next'], S['next'] + 1
  try:
    job = json.load(open(at, encoding='utf-8'))
    if not hmac.compare_digest(str(job.get('word', '')), WORD):
      raise runner.Wrong('that job is not from Bob')
    wins = bpy.context.window_manager.windows if bpy.context.window_manager else []
    if len(wins):
      with bpy.context.temp_override(window=wins[0], screen=wins[0].screen):
        build(job)
    else:
      build(job)
    r = dict(ok=True)
  except Theirs:
    r = dict(theirs=True)
  except Exception as e:
    r = dict(error=f'{type(e).__name__}: {e}'[:600])
  part = os.path.join(JOBS, f'{n}.part')
  with open(part, 'w', encoding='utf-8') as f:
    json.dump(r, f)
  os.replace(part, os.path.join(JOBS, f'{n}.done'))
  return True


def tick():
  if not os.path.isdir(JOBS):
    return None  # Bob is gone and has tidied up: the window is theirs alone now
  one()
  alive()
  return 0.7


if __name__ == '__main__':
  begin()
  alive()
  if bpy.app.background:  # for tests: all that is there, then the end
    while one():
      pass
  else:
    bpy.app.timers.register(tick, first_interval=0.5, persistent=True)
