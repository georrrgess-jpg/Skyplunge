"""Pictures, films and files. Everything is written into the job's own folder; the source never sees a path."""
import json
import math
import os
import shutil
import time
import zipfile

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import base, stage


QUICK = []


def eevee(samples=48):
  """From here on Blender's quick engine does the pictures, whatever this version calls it."""
  r = bpy.context.scene.render
  for name in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
      r.engine = name
    except TypeError:
      continue
    QUICK[:] = [name, samples]
    e = bpy.context.scene.eevee
    for k, v in dict(taa_render_samples=samples, use_raytracing=True, use_shadows=True, use_fast_gi=True, shadow_ray_count=2, use_volumetric_shadows=False).items():
      if hasattr(e, k):
        try:
          setattr(e, k, v)
        except (TypeError, AttributeError):
          pass
    return
  raise RuntimeError('there is no quick engine here')


def quick_shot(path, size):
  setup(size, 8)
  bpy.ops.render.render()
  _fmt('PNG')
  bpy.data.images['Render Result'].save_render(path)


def brightness(folder, size):
  """How bright the film should be, found out on a small first picture."""
  f = os.path.join(folder, 'light.png')
  picture(f, (320, max(2, round(320 * size[1] / size[0]))), 12, 20)
  os.remove(f)


def setup(size, samples, gpu=False):
  sc = bpy.context.scene
  r = sc.render
  if QUICK:
    r.engine = QUICK[0]
    r.resolution_x, r.resolution_y, r.resolution_percentage = size[0], size[1], 100
    return 'EEVEE'
  r.engine = 'CYCLES'
  r.resolution_x, r.resolution_y, r.resolution_percentage = size[0], size[1], 100
  c = sc.cycles
  c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.use_denoising = samples, True, 0.02, True
  try:
    c.denoiser = 'OPENIMAGEDENOISE'
  except TypeError:  # some builds of Linux come without one: then only more light paths help against the grain
    c.use_denoising, c.samples = False, samples * 5
  for k, v in dict(max_bounces=8, diffuse_bounces=3, glossy_bounces=4, transmission_bounces=8, transparent_max_bounces=12, volume_bounces=0, sample_clamp_indirect=6.0, caustics_reflective=False, caustics_refractive=False, blur_glossy=0.8).items():
    if hasattr(c, k):
      setattr(c, k, v)
  r.use_persistent_data = True
  c.device = 'CPU'
  if gpu:
    c.device = 'GPU' if _gpu() else 'CPU'
  # One core stays free for the user.
  n = os.cpu_count() or 4
  if c.device == 'CPU' and n > 2:
    r.threads_mode, r.threads = 'FIXED', max(1, n - 1)
  return c.device


def _gpu():
  try:
    p = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
      try:
        p.compute_device_type = kind
      except TypeError:
        continue
      p.refresh_devices() if hasattr(p, 'refresh_devices') else p.get_devices()
      found = [d for d in p.devices if d.type == kind]
      if found:
        for d in p.devices:
          d.use = d.type == kind
        return True
  except Exception:
    pass
  return False


def _pixels(path):
  import numpy as np
  img = bpy.data.images.load(path)
  w, h = img.size
  a = np.empty(w * h * img.channels, np.float32)
  img.pixels.foreach_get(a)
  ch = img.channels
  bpy.data.images.remove(img)
  return a.reshape(h, w, ch)


def _fmt(kind, depth='8'):
  s = bpy.context.scene.render.image_settings
  if hasattr(s, 'media_type'):
    s.media_type = 'IMAGE'
  s.file_format = kind
  s.color_depth = depth
  if kind == 'PNG':
    s.compression = 60
    s.color_mode = 'RGBA' if bpy.context.scene.render.film_transparent else 'RGB'


def _bloom(a, stage_glow):
  """Light that spills over, as a real lens shows it: only what is much brighter than the rest."""
  import numpy as np
  rgb_ = np.minimum(a[..., :3], 12.0)
  lum = rgb_.max(axis=2, keepdims=True)
  hot = rgb_ * np.clip((lum - 1.3) / 1.5, 0, 1)
  out = np.zeros_like(rgb_)
  h = a.shape[0]
  for part, gain in ((0.006, 0.10), (0.02, 0.07), (0.06, 0.05)):
    n = max(1, int(h * part))
    x = hot
    for _ in range(3):
      for axis in (0, 1):
        pad = [(0, 0)] * 3
        pad[axis] = (n + 1, n)
        c = np.cumsum(np.pad(x, pad, mode='edge'), axis=axis)
        lo, hi = [slice(None)] * 3, [slice(None)] * 3
        lo[axis], hi[axis] = slice(0, -2 * n - 1), slice(2 * n + 1, None)
        x = (c[tuple(hi)] - c[tuple(lo)]) / (2 * n + 1)
    out += x * gain
  a = a.copy()
  a[..., :3] += out * stage_glow
  return a


def _covered(path, size):
  """Which points of the picture show a thing and not the sky."""
  import numpy as np
  sc = bpy.context.scene
  was = sc.render.film_transparent
  small = (max(8, size[0] // 4), max(8, size[1] // 4))
  sc.render.film_transparent = True
  setup(small, 2, False)
  bpy.ops.render.render()
  _fmt('PNG')
  bpy.data.images['Render Result'].save_render(path)
  a = _pixels(path)[..., 3] > 0.5
  sc.render.film_transparent = was
  setup(size, sc.cycles.samples, sc.get('bob_gpu', False))
  y = np.minimum(np.arange(size[1]) * small[1] // size[1], small[1] - 1)
  x = np.minimum(np.arange(size[0]) * small[0] // size[0], small[0] - 1)
  seen = a[y][:, x]
  return seen if seen.mean() > 0.02 else None


def picture(path, size, samples, seconds=40, tune=True):
  """One finished picture. Its brightness is put right afterwards, which costs no second rendering."""
  import numpy as np
  sc = bpy.context.scene
  setup(size, samples, sc.get('bob_gpu', False))
  if hasattr(sc.cycles, 'time_limit'):
    sc.cycles.time_limit = seconds
  raw = path + '.exr'
  bpy.ops.render.render()
  _fmt('OPEN_EXR', '32')
  rr = bpy.data.images['Render Result']
  rr.save_render(raw)
  a = _pixels(raw)
  lum = a[..., :3] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
  v, redo = sc.view_settings, False  # redo: what Blender holds as its picture is no longer this one
  if tune and not stage.NOTE['look'] and stage.NOTE['light'][1] != 'space':
    kind = stage.NOTE['light'][:2]
    aim = {'dark': 0.07, 'dramatic': 0.11, 'night': 0.09, 'space': 0.0, 'colorful': 0.16, 'sunset': 0.24, 'evening': 0.18}.get(kind[1], 0.45)
    if kind[0] == 'outdoor' and aim > 0.4 and not base.on_floor():
      # A model before the open sky: only the model counts, or a bright sky would darken it.
      seen, redo = _covered(path, size), True
      if seen is not None:
        lum, aim = lum[seen], 0.42
    mid = float(np.exp(np.mean(np.log(np.clip(lum, 1e-3, 4.0)))))
    v.exposure = float(np.clip(math.log2(aim / max(mid, 1e-4)), -1.6, 1.6)) * 0.75
  glow = any(m.get('bob_glow') and m.users for m in bpy.data.materials)
  _fmt('PNG')
  if glow or redo:
    b = _bloom(a, 1.0) if glow else a
    img = bpy.data.images.new('bob look', a.shape[1], a.shape[0], alpha=True, float_buffer=True)
    if b.shape[2] == 3:
      b = np.concatenate([b, np.ones((*b.shape[:2], 1), np.float32)], 2)
    img.pixels.foreach_set(b.astype(np.float32).ravel())
    img.update()
    img.save_render(path, scene=sc)
    bpy.data.images.remove(img)
  else:
    rr.save_render(path)
  os.remove(raw)
  return path


def sheet(path, b, tile=360, samples=10):
  """Four sides in one picture, for the critic: what floats, stands wrong or was forgotten at the back is seen here."""
  import numpy as np
  sc = bpy.context.scene
  cam, was = sc.camera, (sc.render.film_transparent, sc.view_settings.exposure)
  objs = stage._subject()
  pts = stage._points(objs)
  c = base.link(bpy.data.objects.new('Look', bpy.data.cameras.new('Look')))
  c.data.lens, sc.camera = 90, c
  hidden = [o for o in bpy.context.scene.objects if o.get('bob_backdrop') or (o.get('bob_room') and o.name.startswith(('Back wall', 'Left wall')) and False)]
  for o in hidden:
    o.hide_render = True
  setup((tile, tile), samples, sc.get('bob_gpu', False))
  if hasattr(sc.cycles, 'time_limit'):
    sc.cycles.time_limit = 6
  tiles = []
  for i, a in enumerate(((0, 4), (90, 4), (180, 4), (0, 89))):
    eye, turn = stage.frame(pts, a, 90, 0.86, 1)
    c.matrix_world = Matrix.Translation(eye) @ turn
    far = (eye - b.centre).length
    c.data.clip_start, c.data.clip_end = max(1e-4, far * 0.01), far * 300
    f = f'{path}.{i}.png'
    bpy.ops.render.render()
    _fmt('PNG')
    bpy.data.images['Render Result'].save_render(f)
    tiles.append(_pixels(f)[..., :3])
    os.remove(f)
  for o in hidden:
    o.hide_render = False
  full = np.ones((tile * 2 + 6, tile * 2 + 6, 4), np.float32)
  for i, t in enumerate(tiles):
    y, x = (tile + 6 if i < 2 else 0), (tile + 6 if i % 2 else 0)
    full[y:y + tile, x:x + tile, :3] = t
  img = bpy.data.images.new('bob sheet', full.shape[1], full.shape[0])
  img.pixels.foreach_set(full.ravel())
  img.filepath_raw, img.file_format = path, 'PNG'
  img.save()
  bpy.data.images.remove(img)
  sc.camera = cam
  d = c.data
  bpy.data.objects.remove(c)
  bpy.data.cameras.remove(d)
  sc.render.film_transparent, sc.view_settings.exposure = was
  return path


def film(folder, name, size, samples, seconds, say, frames_too=False):
  """The animation as MP4. How fine it gets depends on how long the first picture takes, so that it ends within the time."""
  sc = bpy.context.scene
  r = sc.render
  n = sc.frame_end - sc.frame_start + 1
  w, h = size
  setup((w, h), samples, sc.get('bob_gpu', False))
  tmp = os.path.join(folder, 'frames')
  os.makedirs(tmp, exist_ok=True)
  _fmt('PNG')
  def one(f):
    sc.frame_set(f)
    r.filepath = os.path.join(tmp, f'{f:04d}.png')
    bpy.ops.render.render(write_still=True)
  t = time.time()
  one(1)
  one(2)
  each = (time.time() - t) / 2
  step = 1
  if each * n > seconds:
    worse = each * n / seconds
    sc.cycles.samples = max(4, int(samples / min(4, worse)))
    if worse > 2.5:
      f = min(1, max(0.5, (2.5 / worse) ** 0.5))
      w, h = (int(x * f) // 2 * 2 for x in (w, h))
      r.resolution_x, r.resolution_y = w, h
      t = time.time()
      one(1)
      if (time.time() - t) * n > seconds * 1.15:
        step = 2
  ends = time.time() + seconds * 1.3
  last = 0
  fr = list(range(1, n + 1, step))
  for i, f in enumerate(fr):
    if f == 2 and sc.cycles.samples == samples and w == size[0]:
      last = f
      continue
    if time.time() > ends:
      break
    one(f)
    last = f
    if i % 5 == 0:
      say(f'Filming, {round(100 * (i + 1) / len(fr))} %')
  files = [os.path.join(tmp, f'{f:04d}.png') for f in fr if f <= last]
  out = os.path.join(folder, f'{name}.mp4')
  _mp4(files, out, (w, h), r.fps / step)
  if not frames_too:
    shutil.rmtree(tmp, ignore_errors=True)
  sc.frame_set(1)
  return out, len(files), last < fr[-1]


def _mp4(files, out, size, fps):
  sc = bpy.data.scenes.new('Film')
  try:
    ed = sc.sequence_editor_create()
    strips = ed.strips if hasattr(ed, 'strips') else ed.sequences
    s = strips.new_image('Film', files[0], 1, 1)
    for f in files[1:]:
      s.elements.append(os.path.basename(f))
    try:
      s.frame_final_duration = len(files)
    except AttributeError:
      s.right_handle = 1 + len(files)
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = *size, 100
    r.fps, r.fps_base = max(1, round(fps)), 1
    sc.frame_start, sc.frame_end = 1, len(files)
    sc.view_settings.view_transform = 'Standard'
    i = r.image_settings
    if hasattr(i, 'media_type'):
      i.media_type = 'VIDEO'
    i.file_format = 'FFMPEG'
    r.ffmpeg.format, r.ffmpeg.codec, r.ffmpeg.constant_rate_factor, r.ffmpeg.ffmpeg_preset = 'MPEG4', 'H264', 'HIGH', 'GOOD'
    r.ffmpeg.gopsize = 12
    r.use_file_extension, r.filepath = False, out
    with bpy.context.temp_override(scene=sc):
      bpy.ops.render.render(animation=True, scene=sc.name)
  finally:
    bpy.data.scenes.remove(sc)


# Files for other programs

def _copies(objs, joined=False, flat_scatter=True):
  """Real meshes as they are seen, apart from the scene, so that the user's .blend keeps its modifiers."""
  bpy.context.view_layer.update()
  dg, out = bpy.context.evaluated_depsgraph_get(), []
  for o in objs:
    e = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
    if not len(me.polygons):
      continue
    n = bpy.data.objects.new(o.name, me)
    n.matrix_world = e.matrix_world.copy()
    if not len(me.materials) or all(x is None for x in me.materials):
      me.materials.clear()
      for s in o.material_slots:
        me.materials.append(s.material)
    out.append(base.link(n))
  bpy.context.view_layer.update()
  if joined and len(out) > 1:
    base.activate(out[0])
    for o in out:
      o.select_set(True)
    bpy.ops.object.join()
    out = out[:1]
  return out


def _select(objs):
  base.activate(objs[0])
  for o in objs:
    o.select_set(True)


def patterned(objs):
  """Whether anything of it has a pattern that another program could not show."""
  return any(s.material and ('bob_scale' in s.material or _uses_attribute(s.material)) for o in objs for s in o.material_slots)


def _uses_attribute(m):
  return any(n.type == 'ATTRIBUTE' for n in m.node_tree.nodes) if m.node_tree else False


def bake(objs, folder, name, px=1024, say=lambda s: None):
  """One object with one picture for each of colour, roughness, metal and normals, as games want it."""
  import numpy as np
  sc = bpy.context.scene
  parts = _copies(objs)
  keep_places(parts)
  _select(parts)
  if len(parts) > 1:
    bpy.ops.object.join()
  o = parts[0]
  o.name = o.data.name = name
  for u in list(o.data.uv_layers):
    o.data.uv_layers.remove(u)
  o.data.uv_layers.new(name='UV')
  base.activate(o)
  bpy.ops.object.mode_set(mode='EDIT')
  bpy.ops.mesh.select_all(action='SELECT')
  bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.004, area_weight=0.0)
  bpy.ops.object.mode_set(mode='OBJECT')
  setup((64, 64), 4)
  sc.cycles.use_denoising = False
  b = sc.render.bake
  b.use_pass_direct = b.use_pass_indirect = False
  b.use_pass_color = True
  b.margin, b.use_clear = max(4, px // 128), True
  mats = [s.material for s in o.material_slots if s.material]
  maps = {}
  spots = []
  for i, m in enumerate(mats):  # copies, as nodes are put into them
    c = m.copy()
    o.material_slots[i].material = c
    n = c.node_tree.nodes.new('ShaderNodeTexImage')
    c.node_tree.nodes.active = n
    spots.append((c, n))
  def values(key):
    """A value of the surface as light, so that it can be baked as it is."""
    back = []
    for c, _ in spots:
      t = c.node_tree
      p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
      out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
      if not p:
        continue
      e = t.nodes.new('ShaderNodeEmission')
      s = p.inputs[key]
      if s.links:
        t.links.new(s.links[0].from_socket, e.inputs[0])
      else:
        v = s.default_value
        e.inputs[0].default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
      if key == 'Emission Color':
        q = p.inputs['Emission Strength']
        f = min(1.0, q.default_value) if not q.links else 1.0
        e.inputs[1].default_value = f
      t.links.new(e.outputs[0], out.inputs['Surface'])
      back.append((t, e, p, out))
    return back
  for key, kind in (('Base Color', 'EMIT'), ('Roughness', 'EMIT'), ('Metallic', 'EMIT'), ('Emission Color', 'EMIT'), ('Normal', 'NORMAL')):
    if key == 'Emission Color' and not any(m.get('bob_glow') for m in mats):
      continue
    say(f'Baking {key.lower()}')
    img = bpy.data.images.new(f'{name} {key}', px, px, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'sRGB' if 'Color' in key else 'Non-Color'
    for _, n in spots:
      n.image = img
    back = values(key) if kind == 'EMIT' else []
    base.activate(o)
    bpy.ops.object.bake(type=kind, use_clear=True, margin=b.margin)
    for t, e, p, out in back:
      t.links.new(p.outputs[0], out.inputs['Surface'])
      t.nodes.remove(e)
    maps[key] = img
  # Games want roughness and metal in one picture: green and blue.
  a = [np.empty(px * px * 4, np.float32) for _ in range(2)]
  maps['Roughness'].pixels.foreach_get(a[0])
  maps['Metallic'].pixels.foreach_get(a[1])
  orm = np.ones(px * px * 4, np.float32)
  orm[1::4], orm[2::4] = a[0][0::4], a[1][0::4]
  pack = bpy.data.images.new(f'{name} ORM', px, px)
  pack.colorspace_settings.name = 'Non-Color'
  pack.pixels.foreach_set(orm)
  m = bpy.data.materials.new(name)
  if bpy.app.version < (5, 0):
    m.use_nodes = True
  t = m.node_tree
  p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
  tex = {}
  for key, img in (('Base Color', maps['Base Color']), ('ORM', pack), ('Normal', maps['Normal']), ('Emission Color', maps.get('Emission Color'))):
    if not img:
      continue
    img.filepath_raw = os.path.join(folder, f'{name} {key}.png')
    img.file_format = 'PNG'
    img.save()
    n = tex[key] = t.nodes.new('ShaderNodeTexImage')
    n.image = img
  t.links.new(tex['Base Color'].outputs[0], p.inputs['Base Color'])
  s = t.nodes.new('ShaderNodeSeparateColor')
  t.links.new(tex['ORM'].outputs[0], s.inputs[0])
  t.links.new(s.outputs[1], p.inputs['Roughness'])
  t.links.new(s.outputs[2], p.inputs['Metallic'])
  nm = t.nodes.new('ShaderNodeNormalMap')
  t.links.new(tex['Normal'].outputs[0], nm.inputs['Color'])
  t.links.new(nm.outputs[0], p.inputs['Normal'])
  if 'Emission Color' in tex:
    t.links.new(tex['Emission Color'].outputs[0], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = max((x.get('bob_glow', 0) for x in mats), default=1)
  o.data.materials.clear()
  o.data.materials.append(m)
  o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
  return o


def keep_places(objs):
  """Before parts are joined, the pattern's place on each part is written into the mesh, or all grain would jump."""
  import numpy as np
  for o in objs:
    me = o.data
    if 'Place' in me.attributes:
      continue
    if me.users > 1:
      me = o.data = me.copy()
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    me.attributes.new('Place', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', a)
  for m in bpy.data.materials:
    if m.node_tree:
      for n in [n for n in m.node_tree.nodes if n.type == 'TEX_COORD']:
        a = m.node_tree.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'Place'
        for l in list(n.outputs['Object'].links):
          to = l.to_socket
          m.node_tree.links.new(a.outputs['Vector'], to)


def plain_colors(objs):
  """What reads no nodes gets the main colour instead of white. Gives back how to undo it."""
  undo = []
  for m in {s.material for o in objs for s in o.material_slots if s.material}:
    p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if not p:
      continue
    for key in ('Base Color', 'Roughness', 'Metallic', 'Normal', 'Emission Color', 'Emission Strength'):
      s = p.inputs[key]
      if s.links and not any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes):
        undo.append((m.node_tree, s.links[0].from_socket, s))
        m.node_tree.links.remove(s.links[0])
        if key == 'Base Color':
          s.default_value = m.diffuse_color
  return lambda: [t.links.new(a, b) for t, a, b in undo]


def unit():
  """How many metres one unit is."""
  return bpy.context.scene.unit_settings.scale_length or 1.0


def save_blend(path):
  sc = bpy.context.scene
  sc.render.filepath = '//render'
  for a in bpy.data.screens:
    for area in a.areas:
      for s in area.spaces:
        if s.type == 'VIEW_3D':
          s.shading.type = 'MATERIAL'
          s.region_3d.view_perspective = 'CAMERA'
          s.clip_end = 10000
  bpy.data.orphans_purge(do_recursive=True)
  bpy.ops.wm.save_as_mainfile(filepath=path, compress=True, check_existing=False, copy=True)
  return path


def export(kind, objs, path, animated=False):
  """One file for another program from these objects."""
  _select(objs)
  k = unit()
  if kind in ('glb', 'gltf', 'fbx') and abs(k - 1) > 1e-9:
    hub = base.link(bpy.data.objects.new('Metres', None))
    for o in objs:
      if not o.parent:
        o.parent = hub
    hub.scale = (k, k, k)
    bpy.context.view_layer.update()
    hub.select_set(True)
  if kind == 'glb':
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=not animated, export_animations=animated, export_yup=True, export_attributes=False)
  elif kind == 'fbx':
    bpy.ops.export_scene.fbx(filepath=path, use_selection=True, apply_scale_options='FBX_SCALE_ALL', object_types={'MESH', 'ARMATURE', 'EMPTY'}, use_mesh_modifiers=True, mesh_smooth_type='FACE', add_leaf_bones=False, bake_anim=animated, path_mode='COPY', embed_textures=True, axis_forward='-Z', axis_up='Y')
  elif kind == 'obj':
    bpy.ops.wm.obj_export(filepath=path, export_selected_objects=True, export_materials=True, path_mode='COPY', apply_modifiers=True)
  elif kind == 'ply':
    bpy.ops.wm.ply_export(filepath=path, export_selected_objects=True)
  elif kind == 'usd':
    bpy.ops.wm.usd_export(filepath=path, selected_objects_only=True)
  else:
    raise ValueError(f'I cannot write {kind}')
  return path


def printable(objs, name):
  """One closed solid in millimetres, standing on the plate. Parts that overlap are melted into one."""
  parts = _copies(objs)
  mm = unit() * 1000
  lumps = []
  for o in parts:
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    lumps.append(o)
  from .combine import _bool, remove
  first = max(lumps, key=lambda o: base.bounds(o).size.length)
  rest = [o for o in lumps if o is not first]
  before = _open(first)
  if rest:
    _bool(first, rest, 'UNION')
    first.modifiers.clear()
    remove(rest)
  if _open(first) or before:
    mend(first)
  if _open(first):  # what cannot be joined cleanly is melted together, fine enough that nobody sees it
    m = first.modifiers.new('Melt', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', base.bounds(first).most / 260
    base.apply(first)
  first.data.transform(Matrix.Scale(mm, 4))
  b = base.bounds(first)
  first.data.transform(Matrix.Translation((-b.centre.x, -b.centre.y, -b.bottom)))
  bm = bmesh.new()
  bm.from_mesh(first.data)
  bmesh.ops.triangulate(bm, faces=bm.faces)
  bm.to_mesh(first.data)
  bm.free()
  first.name = name
  return first


def _open(o):
  bm = bmesh.new()
  bm.from_mesh(o.data)
  n = sum(1 for e in bm.edges if not e.is_manifold)
  bm.free()
  return n


def mend(o, holes=True):
  """Doubles, loose bits, holes and faces that look inwards."""
  size = max(base.bounds(o).most, 1e-9)
  bm = bmesh.new()
  bm.from_mesh(o.data)
  bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 1e-5)
  bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=size * 1e-6)
  bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
  bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
  if holes:
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  bm.to_mesh(o.data)
  bm.free()
  o.data.update()
  return o


def stl(o, path):
  """Binary STL, written here: the same in every version, and always in millimetres."""
  import struct
  me = o.data
  me.calc_loop_triangles()
  with open(path, 'wb') as f:
    f.write(b'Made by Bob, millimetres'.ljust(80, b' ') + struct.pack('<I', len(me.loop_triangles)))
    for t in me.loop_triangles:
      a, b, c = (me.vertices[i].co for i in t.vertices)
      f.write(struct.pack('<12fH', *t.normal, *a, *b, *c, 0))
  return path


def threemf(o, path, title):
  me = o.data
  me.calc_loop_triangles()
  esc = title.replace('&', '&amp;').replace('<', '&lt;').replace('"', '&quot;')
  v = ''.join(f'<vertex x="{x.co.x:.5f}" y="{x.co.y:.5f}" z="{x.co.z:.5f}"/>' for x in me.vertices)
  t = ''.join('<triangle v1="%d" v2="%d" v3="%d"/>' % tuple(x.vertices) for x in me.loop_triangles)
  with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
    z.writestr('3D/3dmodel.model', f'<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">{esc}</metadata><resources><object id="1" type="model"><mesh><vertices>{v}</vertices><triangles>{t}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
  return path
