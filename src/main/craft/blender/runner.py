"""Runs inside Blender, out of sight: reads a job that Bob has written, checks and runs the source, and writes the files.
Everything it finds out goes into result.json beside them; lines that begin with @@ say how far it is."""
import json
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import bpy

OLDEST = (4, 0)  # so far back all of it was tried; what is older has other nodes, colours and exporters
if bpy.app.version < OLDEST and '--' in sys.argv:
  # Said before the kit is read, which an old Blender may not even be able to do.
  _job = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8'))
  with open(os.path.join(_job['out'], 'result.json'), 'w', encoding='utf-8') as _f:
    json.dump(dict(old='.'.join(str(x) for x in bpy.app.version[:2])), _f)
  sys.exit(0)

import guard
import bob
from bob import base, materials, measure, output, stage


def say(text):
  print(f'@@{text}', flush=True)


class Wrong(Exception):
  """The source is at fault, not the PC."""


def clean():
  """An empty scene in metres."""
  for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.worlds, bpy.data.curves, bpy.data.node_groups, bpy.data.images, bpy.data.armatures, bpy.data.metaballs, bpy.data.actions):
    for x in list(block):
      block.remove(x)
  sc = bpy.context.scene
  for c in list(bpy.data.collections):
    bpy.data.collections.remove(c)
  sc.name = 'Scene'
  sc.render.fps, sc.frame_start, sc.frame_end = 24, 1, 1
  sc.frame_set(1)
  bob.units('m')


def bring(path):
  """A file of the user: a .blend is opened as a copy, others are brought in."""
  end = os.path.splitext(path)[1].lower()
  if end == '.blend':
    bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
    return
  clean()
  if end in ('.glb', '.gltf'):
    bpy.ops.import_scene.gltf(filepath=path)
  elif end == '.fbx':
    (bpy.ops.wm.fbx_import if hasattr(bpy.types, 'WM_OT_fbx_import') else bpy.ops.import_scene.fbx)(filepath=path)
  elif end == '.obj':
    bpy.ops.wm.obj_import(filepath=path)
  elif end == '.stl':
    bpy.ops.wm.stl_import(filepath=path)
  elif end == '.ply':
    bpy.ops.wm.ply_import(filepath=path)
  elif end in ('.usd', '.usdz', '.usdc', '.usda'):
    bpy.ops.wm.usd_import(filepath=path)
  else:
    raise Wrong(f'I cannot open {end}')


def describe():
  """What is in a file, for whoever goes on with it: names, places, sizes, and what is wrong with each."""
  import bmesh
  out = []
  for o in list(bpy.context.scene.objects)[:60]:
    line = dict(name=o.name, kind=o.type.lower(), at=[round(x, 3) for x in o.matrix_world.translation])
    if o.parent:
      line['on'] = o.parent.name
    if o.type == 'MESH':
      b = base.bounds(o)
      bm = bmesh.new()
      bm.from_mesh(o.data)
      holes = sum(1 for e in bm.edges if e.is_boundary)
      bad = sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary)
      line.update(size=[round(x, 3) for x in b.size], faces=len(o.data.polygons), materials=[s.material.name for s in o.material_slots if s.material][:6], modifiers=[m.type.lower() for m in o.modifiers][:6])
      wrong = []
      if holes:
        wrong.append(f'{holes} open edges')
      if bad:
        wrong.append(f'{bad} edges with too many faces')
      if not holes and not bad and bm.calc_volume(signed=True) < 0:
        wrong.append('faces look inwards')
      if any(abs(s - 1) > 1e-3 for s in o.scale):
        wrong.append(f'scale {tuple(round(s, 3) for s in o.scale)} is not applied')
      if len(o.data.polygons) > 200000:
        wrong.append('very many faces')
      if wrong:
        line['wrong'] = wrong
      bm.free()
    out.append(line)
  return out


def tidy(scenes=None):
  """Nothing in the scene may write files of its own when it is rendered or opened later."""
  for g in list(bpy.data.node_groups) + [t for m in bpy.data.materials for t in [m.node_tree] if t]:
    for n in list(g.nodes):
      if guard.BAD_NODE.search(n.bl_idname):
        g.nodes.remove(n)
  for s in scenes or bpy.data.scenes:
    if bpy.app.version < (5, 0):
      s.use_nodes = False
    else:
      s.compositing_node_group = None


def where(e, source):
  """The line of the source that failed, with what stands there."""
  line = 0
  if isinstance(e, SyntaxError):
    line = e.lineno or 0
  else:
    for f in traceback.extract_tb(e.__traceback__):
      if f.filename == 'source.py':
        line = f.lineno
  lines = source.split('\n')
  return line, lines[line - 1].strip()[:200] if 0 < line <= len(lines) else ''


def run_source(source):
  stage.clear()
  try:
    go = guard.build(source, bob.KIT, say=lambda t: say(f'note {t}'))
    go()
  except guard.Refused as e:
    raise Wrong(f'Not allowed or unknown:\n{e}') from None
  except (KeyboardInterrupt, SystemExit):
    raise
  except BaseException as e:
    line, text = where(e, source)
    raise Wrong(f'line {line}: {type(e).__name__}: {str(e).strip()[:500]}\n  {text}{hint(e, text)}') from e


def hint(e, text):
  import re
  m = re.search(r'bob\.(\w+)\(', text)
  if isinstance(e, TypeError) and m and m.group(1) in bob.KIT:
    import inspect
    try:
      how = inspect.signature(bob.KIT[m.group(1)])
      return f'\n  It is written bob.{m.group(1)}{how}' + ('; it also takes on, rot, mat, name, soft, parent.' if '**' in str(how) else '.')
    except (TypeError, ValueError):
      pass
  return ''


def main(job):
  out, name = job['out'], job['name']
  result = dict(files=[], pictures=[], notes=[], version=bpy.app.version_string)
  t0 = time.time()
  if job.get('file'):
    bring(job['file'])
  else:
    clean()
  if job.get('mode') == 'film':
    return film_only(job, result)
  if job.get('mode') == 'look':
    result['objects'] = describe()
    stage.clear()
    return result
  sc = bpy.context.scene
  sc['bob_gpu'] = bool(job.get('gpu'))
  say('Building it')
  run_source(job['source'])
  if not base.subjects() and not base.on_floor():
    raise Wrong('Nothing solid was made. Make things with bob.box, bob.loft and so on.')
  tidy()
  result['notes'] += [f'{t}.' for t in [*measure.close_gaps(), *bob.materials.GUESSED]]
  materials.fit()
  size = job['size']
  try:
    b = stage.build(size[0] / size[1])
  except ValueError as e:
    raise Wrong(str(e)) from None
  if job.get('clear'):
    sc.render.film_transparent = True
    for o in base.on_floor():
      o.hide_render = True
  moves = sc.frame_end > 1 and bool(stage.NOTE.get('moves') or stage.NOTE['turn'] or stage.NOTE['fly'])
  sc.frame_set(1)
  sc.render.resolution_x, sc.render.resolution_y = size
  use = job.get('for', '')
  result['facts'] = facts = measure.scene(None, use == 'print')
  result['built'] = round(time.time() - t0, 1)
  title = name
  blend = output.save_blend(os.path.join(out, f'{title}.blend'))
  # A picture first: when the critic sends it back, nothing else was worth its time.
  say('Taking a picture')
  still = os.path.join(out, f'{title}.png')
  if moves:
    sc.frame_set(max(1, round(sc.frame_end * 0.55)) if not stage.NOTE['turn'] else 1)
    bpy.context.view_layer.update()
  output.picture(still, size, job['samples'], job['seconds'] * 0.35)
  facts['picture'] = measure.look(still)
  result['pictures'].append(still)
  if job.get('sheet', True):
    if moves:
      result['pictures'].append(strip(os.path.join(out, 'look.png'), size))
    else:
      result['pictures'].append(output.sheet(os.path.join(out, 'look.png'), b))
  result['files'].append(dict(path=blend, what='the scene for Blender'))
  files(job, result, title, moves, t0)
  result['ms'] = round((time.time() - t0) * 1000)
  return result


def film_only(job, result):
  """Builds it again and films it. The quick engine needs a graphics card: without one it draws nothing, or takes Blender down."""
  sc = bpy.context.scene
  sc['bob_gpu'] = bool(job.get('gpu'))
  say('Getting ready to film')
  run_source(job['source'])
  tidy()
  materials.fit()
  w, h = job['film_size']
  stage.build(w / h)
  if job.get('engine') == 'eevee':
    output.eevee(job['samples'])
    test = os.path.join(job['out'], 'test.png')
    output.quick_shot(test, (320, round(320 * h / w)))
    seen = measure.look(test)
    os.remove(test)
    if seen['mean'] < 0.02 or seen['spread'] < 0.004:
      raise RuntimeError('the quick engine draws nothing here')
  output.brightness(job['out'], (w, h))
  path, n, short = output.film(job['out'], job['name'], (w, h), job['samples'], job['seconds'], say)
  result['files'].append(dict(path=path, what=f'the film, {round(n / sc.render.fps, 1)} seconds' if not short else 'the film'))
  if short:
    result['notes'].append('The film was cut short, as this PC needs too long for it.')
  return result


def strip(path, size):
  """Four moments of an animation in one picture."""
  import numpy as np
  sc = bpy.context.scene
  w = 400
  h = round(w * size[1] / size[0])
  output.setup((w, h), 10, sc.get('bob_gpu', False))
  full = np.ones((h * 2 + 6, w * 2 + 6, 4), np.float32)
  for i in range(4):
    sc.frame_set(1 + round((sc.frame_end - 1) * i / 3 * (0.75 if stage.NOTE['turn'] else 1)))
    f = f'{path}.{i}.png'
    bpy.ops.render.render()
    output._fmt('PNG')
    bpy.data.images['Render Result'].save_render(f)
    y, x = (h + 6 if i < 2 else 0), (w + 6 if i % 2 else 0)
    full[y:y + h, x:x + w, :3] = output._pixels(f)[..., :3]
    os.remove(f)
  img = bpy.data.images.new('bob sheet', full.shape[1], full.shape[0])
  img.pixels.foreach_set(full.ravel())
  img.filepath_raw, img.file_format = path, 'PNG'
  img.save()
  bpy.data.images.remove(img)
  sc.frame_set(1)
  return path


GAME = 40000  # triangles that a game bears well for one thing, if nothing else is said


def lighter(objs, limit):
  """Fewer faces for what moves with bones: before the bones act, so that it still bends."""
  from bob import combine
  rest = [o for o in objs if o.type == 'MESH']
  most = combine.at_most([combine._triangles(o) for o in rest], limit)
  for o in rest:
    n = combine._triangles(o)
    if n <= most:
      continue
    if o.data.users > 1:
      o.data = o.data.copy()
    m = o.modifiers.new('Lighter', 'DECIMATE')
    m.ratio = most / n
    base.activate(o)
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)


WHAT = {'glb': 'for games, the web and 3D viewers', 'fbx': 'for Unity, Unreal and other 3D programs', 'obj': 'for nearly every 3D program', 'ply': 'the bare shape with colours', 'usd': 'for USD scenes', 'stl': 'for the slicer, in millimetres', '3mf': 'for the slicer, in millimetres'}


def files(job, result, title, moves, t0):
  out, formats, sc = job['out'], list(job.get('formats') or []), bpy.context.scene
  if moves and job.get('film', True):
    say('Filming')
    left = max(20, job['seconds'] - (time.time() - t0))
    film, n, short = output.film(out, title, job['film_size'], max(8, job['samples'] // 3), left * 0.85, say)
    result['files'].append(dict(path=film, what='the animation'))
    if short:
      result['notes'].append('The film was cut short, as rendering took too long.')
  result['files'].append(dict(path=result['pictures'][0], what='the picture'))
  if not formats:
    return
  objs = [o for o in base.subjects() if not o.get('bob_part') and not o.get('bob_volume')]
  objs = [o for o in objs if not any(s.material and s.material.get('bob_volume') for s in o.material_slots)]
  solid = [f for f in formats if f in ('stl', '3mf')]
  other = [f for f in formats if f not in solid]
  alive = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'] or moves
  if other:
    folder = os.path.join(out, 'work')
    os.makedirs(folder, exist_ok=True)
    say('Getting it ready for other programs')
    limit = job.get('faces')
    if not limit and job.get('for') == 'game' and result['facts']['faces'] > GAME:
      limit = GAME
      result['notes'].append(f'For the game it was made lighter, with about {GAME} triangles.')
    if alive:
      if limit:
        lighter(objs, limit)  # the .blend is saved already and keeps all of it
      parts = objs + [o for o in sc.objects if o.type in ('ARMATURE', 'EMPTY') and not o.get('bob_own')]
      undo = output.plain_colors(objs)
    elif output.patterned(objs) and job.get('bake', True):
      one = output.bake(objs, folder, title, job.get('texture', 1024), say) if not limit else None
      if limit:
        src = output._copies(objs)
        base_count = sum(len(o.data.polygons) for o in src)
        bob.decimate(src, limit)
        one = output.bake(src, folder, title, job.get('texture', 1024), say)
        for o in src:
          if o is not one and o.name in bpy.data.objects:
            bpy.data.objects.remove(o)
      parts, undo = [one], lambda: None
    else:
      parts = output._copies(objs)
      if limit:
        bob.decimate(parts, limit)
      undo = output.plain_colors(parts)
    result['facts']['export_faces'] = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts if o.type == 'MESH')
    for f in other:
      path = os.path.join(out, f'{title}.{"usdc" if f == "usd" else f}')
      try:
        output.export(f, parts, path, bool(alive))
        result['files'].append(dict(path=path, what=WHAT.get(f, '')))
        if f == 'obj' and os.path.exists(path[:-3] + 'mtl'):
          result['files'].append(dict(path=path[:-3] + 'mtl', what='the materials of the .obj'))
      except Exception as e:
        result['notes'].append(f'The .{f} did not work: {str(e).strip()[:160]}')
    if not alive and job.get('for') == 'game' and output.patterned(objs):
      for f in sorted(os.listdir(folder)):
        result['files'].append(dict(path=os.path.join(folder, f), what='texture'))
    undo()
  if solid:
    say('Making it one solid piece')
    o = output.printable(objs, title)
    b = base.bounds(o)
    whole = base.bounds(objs)
    if max(b.size[i] / 1000 / max(whole.size[i] * sc.unit_settings.scale_length, 1e-9) for i in range(3)) < 0.97 or min(b.size[i] / 1000 / max(whole.size[i] * sc.unit_settings.scale_length, 1e-9) for i in range(3)) < 0.9:
      result['notes'].append(f'The printed solid is smaller ({[round(x, 1) for x in b.size]} mm) than what was built: a part does not touch the rest or is not closed.')
    result['facts']['print'] = dict(mm=[round(x, 2) for x in b.size], open=output._open(o), faces=len(o.data.polygons), volume=round(volume(o) / 1000, 2), overhang=overhang(o))
    for f in solid:
      path = os.path.join(out, f'{title}.{f}')
      output.stl(o, path) if f == 'stl' else output.threemf(o, path, title)
      result['files'].append(dict(path=path, what=WHAT[f]))


def volume(o):
  import bmesh
  bm = bmesh.new()
  bm.from_mesh(o.data)
  v = bm.calc_volume(signed=False)
  bm.free()
  return v


def overhang(o):
  """The share of the surface that would need support: steeper than 45 degrees and not on the plate."""
  total = bad = 0.0
  for p in o.data.polygons:
    total += p.area
    if p.normal.z < -0.75 and p.center.z > 0.3:
      bad += p.area
  return round(bad / max(total, 1e-9), 3)


if __name__ == '__main__':
  job = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8'))
  try:
    result = main(job)
  except Wrong as e:
    result = dict(error=str(e), mend=True)
  except MemoryError:
    result = dict(error='It became too big for the memory. Use fewer copies or less detail.', mend=True)
  except Exception as e:
    result = dict(error=f'{type(e).__name__}: {str(e).strip()[:400]}', trace=traceback.format_exc()[-1500:])
  with open(os.path.join(job['out'], 'result.json'), 'w', encoding='utf-8') as f:
    json.dump(result, f)
  sys.stdout.flush()
