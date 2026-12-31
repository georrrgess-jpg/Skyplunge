"""What a source that a model has written may do in Blender. It is an allow-list: every kind of syntax, every name, every
attribute and every operator has to be known as harmless, all else is refused before a line of it runs. The source then runs
with a handful of builtins and with views of the modules that hold only what is listed here. Files are the kit's business."""
import ast
import builtins
import colorsys
import functools
import itertools
import math
import random
import re
import types

import bmesh
import bpy
import mathutils

OPS = {'mesh', 'object', 'curve', 'curves', 'surface', 'armature', 'pose', 'transform', 'uv', 'material', 'rigidbody', 'mball', 'lattice', 'constraint', 'collection', 'geometry', 'anim', 'nla', 'particle', 'ptcache'}
DATA = {'objects', 'meshes', 'curves', 'hair_curves', 'materials', 'node_groups', 'lights', 'cameras', 'worlds', 'collections', 'armatures', 'actions', 'metaballs', 'lattices', 'textures', 'shape_keys', 'images', 'particles', 'scenes', 'pointclouds'}
CONTEXT = {'scene', 'view_layer', 'object', 'active_object', 'selected_objects', 'collection', 'evaluated_depsgraph_get', 'temp_override', 'mode', 'edit_object', 'layer_collection'}
# Whatever has to do with files, code or Blender itself, however it is called in this or a later version.
NEVER = re.compile(r'(?:^|_)(?:file|files|filepath|filepaths|filename|directory|dir|folder|url|script|scripts|expression|driver|drivers|handler|handlers|library|libraries|text|texts|module|modules|import|export|open|save|load|reload|pack|unpack|external|disk|cache|python|register|unregister|app|preferences|wm|window|windows|window_manager|system|run|exec|execute|eval|call|callback|pointer|path_resolve|path_from_id|path_from_module|bl_rna|rna_type|bytecode|command|addon|addons|link_drop|sequencer|sequence_editor|asset|online|render_history|user_map|batch_remove|temp_data|libraries_load|debug|script_directory|format|format_map|exporter|exporters|custom_shader|auth_token|clipboard|fluid_type|domain_settings|fix_paths_rename_all)(?:_|$)|filepath|base_path|blend_data')
FINE = {'use_path', 'data_path', 'follow_path', 'path_duration', 'path_deform', 'use_path_follow', 'lru_cache'}
TYPES_OUT = re.compile(r'^(?:Text|Space|Region|Window|Screen|WorkSpace|Preferences|AddonPref|KeyMap|KeyConfig|Key(?:Item|ing)|Operator|Panel|Menu|UI|Theme|Script|Library|Driver|Sound|Sequence|Strip|MovieClip|Movie|CacheFile|Volume|Font|VectorFont|BlendData|Blender|WindowManager|File|Asset|Addon|Extension|Render(?:Engine|Settings|Result)|Macro|Header|Gizmo|XR|Xr|wmOwner|UserSolid|PathCompare|Studio|Property|Function|Struct|Enum|.*(?:_[A-Z][A-Z]_|AssetLibrary|OutputFile|NodeScript|TexIES|ImportNode|NodeImport))')
METHODS = {
  # str, list, dict, set and what Blender's own lists can do
  'append', 'extend', 'insert', 'remove', 'pop', 'clear', 'index', 'count', 'sort', 'reverse', 'copy', 'items', 'keys', 'values', 'get', 'update', 'setdefault', 'add', 'discard', 'union', 'intersection', 'difference',
  'join', 'split', 'upper', 'lower', 'title', 'strip', 'replace', 'startswith', 'endswith', 'zfill', 'capitalize', 'isdigit', 'find', 'foreach_get', 'foreach_set', 'new', 'move', 'link', 'unlink', 'active', 'real', 'imag',
}
BUILTINS = ('abs all any bool dict divmod enumerate filter float frozenset int isinstance iter len list map max min next pow range reversed round set slice sorted str sum tuple zip '
  'True False None Exception ValueError TypeError IndexError KeyError ZeroDivisionError RuntimeError StopIteration AttributeError ArithmeticError').split()
MODULES = {
  'math': [n for n in dir(math) if n[0] != '_'],
  'random': 'random uniform randint choice choices shuffle sample seed gauss triangular randrange betavariate expovariate normalvariate Random'.split(),
  'colorsys': 'rgb_to_hsv hsv_to_rgb rgb_to_hls hls_to_rgb rgb_to_yiq yiq_to_rgb'.split(),
  'itertools': [n for n in dir(itertools) if n[0] != '_'],
  'functools': 'reduce partial lru_cache cache cmp_to_key'.split(),
  'mathutils': 'Vector Matrix Euler Quaternion Color noise geometry kdtree bvhtree'.split(),
  'bmesh': 'new from_edit_mesh update_edit_mesh ops utils geometry types'.split(),
}
REAL = {'math': math, 'random': random, 'colorsys': colorsys, 'itertools': itertools, 'functools': functools, 'mathutils': mathutils, 'bmesh': bmesh}
SUBS = {'mathutils.noise', 'mathutils.geometry', 'mathutils.kdtree', 'mathutils.bvhtree', 'bmesh.ops', 'bmesh.utils', 'bmesh.geometry', 'bmesh.types'}
SYNTAX = tuple(getattr(ast, n) for n in '''Module Expr Expression Assign AugAssign AnnAssign For While If Break Continue Pass Return FunctionDef Lambda arguments arg keyword Call Name Load Store Del Delete Attribute Subscript Slice
  Starred Constant List Tuple Dict Set ListComp SetComp DictComp GeneratorExp comprehension BinOp UnaryOp BoolOp Compare IfExp JoinedStr FormattedValue NamedExpr Import ImportFrom alias Try ExceptHandler Raise Assert With withitem Global Nonlocal Yield
  operator unaryop boolop cmpop expr_context'''.split())
BAD_NODE = re.compile(r'script|import|outputfile|output_file|texies|tex_ies|movie|sequence', re.I)
# Modifiers and constraints that keep files of their own: a fluid writes its cache, and runs a script, as soon as the frame changes.
BAD_KIND = {'FLUID', 'OCEAN', 'MESH_CACHE', 'MESH_SEQUENCE_CACHE', 'TRANSFORM_CACHE'}
# Operators that write a cache or a file in the temporary folder, take something from there, or use the clipboard of the user.
OPS_OUT = re.compile(r'^(?:object\.(?:ocean_bake|geometry_nodes?_bake\w*|bake\w*|quick_smoke|quick_liquid|copy_global_transform|copy_relative_transform|paste_transform|modifier_add_node_group|camera_custom_update|drop_\w+)'
  r'|material\.(?:copy|paste)|pose\.(?:copy|paste|selection_set_copy|selection_set_paste)|anim\.world_space_\w+|collection\.(?:exporter|importer)_\w+|particle\.\w*preset\w*|\w+\.(?:bake_image|\w*simulation_nodes\w*|convert_proxy\w*|\w*volume\w*|\w*_image_\w*))$')
# The only words that an operator may be given: names of things in the scene. One that asks for another word is refused.
OP_WORDS = {'name', 'type', 'new_collection_name', 'bone_name', 'search', 'replace', 'constraint', 'modifier', 'modifier_name', 'input_name', 'shaderfx', 'pattern', 'collection', 'weight_group', 'data_path', 'group', 'layer', 'attribute', 'attribute_name', 'vertex_group', 'uv_map',
  'stroke', 'path', 'selection', 'rna_type'}
# What takes the name of a property as text, and at which place: the name has to be as harmless there as after a dot.
TOLD = {'foreach_set': 0, 'foreach_get': 0, 'keyframe_insert': 0, 'keyframe_delete': 0, 'ensure': 0, 'key_insert': 1, 'fcurve_ensure_for_datablock': 1, 'new_from_fcurve': 1, 'add': 1}


class Refused(Exception):
  """Something in the source is not allowed. `line` is where."""
  def __init__(self, text, line=0):
    super().__init__(text)
    self.line = line


def _harmless(name):
  return name[0] != '_' and (name in FINE or not NEVER.search(name))


def _own(kind):
  """Whether a type is part of Blender. What an add-on of the user has registered may run the add-on's code, whatever it is called."""
  return getattr(kind, '__module__', '').split('.')[0] in ('bpy', 'bpy_types', '_bpy_types', 'bl_operators', 'bl_ui', 'cycles')


def _takes_files(props):
  return any(getattr(p, 'subtype', '') in ('FILE_PATH', 'DIR_PATH', 'FILE_NAME') or NEVER.search(p.identifier) and p.identifier not in FINE for p in props)


@functools.lru_cache(maxsize=1)
def attributes():
  """Every attribute name that may stand after a dot: what Blender itself says there is, without all that touches files or code."""
  out = set(METHODS)
  for name in dir(bpy.types):
    kind = getattr(bpy.types, name, None)
    rna = getattr(kind, 'bl_rna', None)
    if TYPES_OUT.match(name) or not rna or not _own(kind):
      continue
    for p in rna.properties:
      # Add-ons hang their own on Blender's types; of those only the ones of Cycles are known.
      if p.is_runtime and not p.identifier.startswith('cycles') and kind.__module__.split('.')[0] != 'cycles':
        continue
      if getattr(p, 'subtype', '') not in ('FILE_PATH', 'DIR_PATH', 'FILE_NAME'):
        out.add(p.identifier)
    for f in rna.functions:
      if not _takes_files(f.parameters):
        out.add(f.identifier)
  # The picture's size and look may be set, where it is written may not.
  out |= {'render', 'resolution_x', 'resolution_y', 'resolution_percentage', 'film_transparent', 'fps', 'use_motion_blur', 'image_settings'} - {'image_settings'}
  for module in (mathutils, bmesh.types, mathutils.noise, mathutils.geometry, mathutils.kdtree, mathutils.bvhtree, bmesh.ops, bmesh.utils, bmesh.geometry):
    for name in dir(module):
      if name[0] == '_':
        continue
      out.add(name)
      thing = getattr(module, name)
      if isinstance(thing, type):
        out.update(n for n in dir(thing) if n[0] != '_')
  for name, names in MODULES.items():
    out.update(names)
  out.update(dir(random.Random()))
  out |= DATA | CONTEXT | {'keyframe_insert', 'keyframe_delete', 'is_property_set', 'id_data', 'depsgraph', 'evaluated_get', 'evaluated_depsgraph_get', 'to_mesh', 'to_mesh_clear', 'matrix_world', 'data', 'context', 'ops', 'temp_override', 'from_pydata', 'materials', 'closest_point_on_mesh', 'ray_cast', 'bl_idname', 'set_sharp_from_angle', 'transform', 'new_from_object', 'calc_loop_triangles', 'type'}
  out |= {'lo', 'hi', 'size', 'centre', 'center', 'left', 'right', 'front', 'back', 'top', 'bottom', 'most'}  # what bob.bounds() gives
  return frozenset(n for n in out if _harmless(n))


def operator(module, name):
  """An operator of Blender if it is one of the harmless ones, or what is wrong with it."""
  if module not in OPS:
    return f'bpy.ops.{module} is not allowed; use bob or bpy.data'
  if not _harmless(name) or OPS_OUT.match(f'{module}.{name}'):
    return f'bpy.ops.{module}.{name} is not allowed'
  # An add-on of the user may have put anything into bpy.ops; only what Blender itself brings is known.
  made = getattr(bpy.types, f'{module.upper()}_OT_{name}', None)
  if made and not _own(made):
    return f'bpy.ops.{module}.{name} belongs to an add-on and is not allowed'
  op = getattr(getattr(bpy.ops, module), name)
  try:
    props = op.get_rna_type().properties
  except Exception:
    return f'there is no bpy.ops.{module}.{name} in this Blender'
  if any(getattr(p, 'subtype', '') in ('FILE_PATH', 'DIR_PATH', 'FILE_NAME') or re.search(r'filepath|directory|^files?$|filename|expression', p.identifier) for p in props):
    return f'bpy.ops.{module}.{name} works with files, which only bob may do'
  odd = [p.identifier for p in props if p.type in ('STRING', 'COLLECTION', 'POINTER') and p.identifier not in OP_WORDS and '_OT_' not in p.identifier]
  if odd:
    return f'bpy.ops.{module}.{name} is not allowed, as it asks for {", ".join(odd)}'
  return op


def _brought(tree):
  """What bob, bpy and their parts are called in this source: {'b': ['bob'], 'ops': ['bpy', 'ops']}"""
  out = {'bob': ['bob'], 'bpy': ['bpy']}
  for node in ast.walk(tree):
    if isinstance(node, ast.Import):
      out.update((a.asname, [a.name]) for a in node.names if a.asname and a.name in ('bob', 'bpy'))
    if isinstance(node, ast.ImportFrom) and node.module == 'bpy':
      out.update((a.asname or a.name, ['bpy', a.name]) for a in node.names)
  return out


def _chain(node, brought):
  out = []
  while isinstance(node, ast.Attribute):
    out.append(node.attr)
    node = node.value
  return (brought.get(node.id, [node.id]) + out[::-1]) if isinstance(node, ast.Name) else []


def _asks(node, kit):
  """`hasattr(bob, 'rot')`: answered here, by the list of the kit alone. @returns True, False or None when it is something else"""
  if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == 'hasattr' and len(node.args) == 2 and not node.keywords \
      and isinstance(node.args[0], ast.Name) and node.args[0].id == 'bob' and isinstance(node.args[1], ast.Constant) and isinstance(node.args[1].value, str):
    return node.args[1].value in kit
  return None


class _Settle(ast.NodeTransformer):
  """Takes the way that such a question leaves open, so that the other one, with words that do not exist, is not there any more."""
  def __init__(self, kit):
    self.kit = kit

  def visit_IfExp(self, node):
    self.generic_visit(node)
    yes = _asks(node.test, self.kit)
    return node if yes is None else node.body if yes else node.orelse

  def visit_If(self, node):
    self.generic_visit(node)
    yes = _asks(node.test, self.kit)
    return node if yes is None else (node.body if yes else node.orelse) or ast.copy_location(ast.Pass(), node)


def _parsed(source, kit):
  return _Settle(set(kit)).visit(ast.parse(source, 'source.py'))


def check(source, kit=()):
  """All that is wrong with a source, as (line, text). @param kit the names in bob"""
  if len(source) > 200000:
    return [(0, 'the source is too long')]
  try:
    tree = _parsed(source, kit)
  except SyntaxError as e:
    return [(e.lineno or 0, f'syntax: {e.msg}')]
  except (ValueError, RecursionError, MemoryError) as e:
    return [(0, f'cannot be read: {e}')]
  wrong, kit, known = [], set(kit), None
  brought = _brought(tree)
  no = lambda node, text: wrong.append((getattr(node, 'lineno', 0), text))
  for node in ast.walk(tree):
    if not isinstance(node, SYNTAX):
      no(node, f'{type(node).__name__} is not allowed here; use plain functions and values')
      continue
    names = [node.id] if isinstance(node, ast.Name) else [node.name] if isinstance(node, ast.FunctionDef) else [node.arg] if isinstance(node, (ast.arg, ast.keyword)) and node.arg else node.names if isinstance(node, (ast.Global, ast.Nonlocal)) \
      else [node.name] if isinstance(node, ast.ExceptHandler) and node.name else [node.asname] if isinstance(node, ast.alias) and node.asname else []
    for name in names:
      if name[0] == '_' and name.strip('_'):
        no(node, f'the name “{name}” is not allowed: names must not begin with an underscore')
      # What stands after bob. and bpy. is judged by that name, so nothing else may bear it.
      if name in brought and not (isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load)) and not isinstance(node, (ast.keyword, ast.alias)):
        no(node, f'“{name}” is a module here; choose another name for yours')
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load) and hasattr(builtins, node.id) and node.id not in BUILTINS and node.id != 'print':
      if not _defined(tree, node.id):
        no(node, f'“{node.id}” is not allowed here')
    if isinstance(node, ast.Import):
      for a in node.names:
        if a.asname in ('bob', 'bpy') and a.asname != a.name:
          no(node, f'{a.name} cannot be called {a.asname}')
        if a.name not in REAL and a.name not in SUBS and a.name not in ('bpy', 'bob'):
          no(node, f'import {a.name} is not allowed; there are bpy, bmesh, mathutils, math, random, colorsys, itertools, functools and bob')
    if isinstance(node, ast.ImportFrom):
      top = node.module or ''
      if node.level or (top not in REAL and top not in SUBS and top not in ('bpy', 'bob')):
        no(node, f'from {top} import … is not allowed')
      for a in node.names:
        if a.asname in ('bob', 'bpy'):
          no(node, f'{a.name} cannot be called {a.asname}')
        if a.name == '*' and top not in ('bob', 'math'):
          no(node, f'from {top} import * is not allowed')
        if a.name != '*' and (a.name[0] == '_' or top == 'bpy' and a.name not in ('data', 'context', 'ops') or top == 'bob' and kit and a.name not in kit or top in MODULES and a.name not in MODULES[top]):
          no(node, f'there is no {a.name} in {top} here')
    if isinstance(node, ast.Attribute):
      if node.attr[0] == '_':
        no(node, f'“.{node.attr}” is not allowed')
        continue
      if node.attr == 'data_path' and not isinstance(node.ctx, ast.Load):
        no(node, 'data_path cannot be changed; make a new curve or use keyframe_insert')
      # A node that is given another bl_idname is that other node once the file is opened again.
      if node.attr[:3] == 'bl_' and not isinstance(node.ctx, ast.Load):
        no(node, f'“.{node.attr}” cannot be changed')
      chain = _chain(node, brought)
      if chain[:2] == ['bpy', 'ops'] and len(chain) > 2:
        if len(chain) == 3 and chain[2] not in OPS:
          no(node, f'bpy.ops.{chain[2]} is not allowed; use bob or bpy.data')
        elif len(chain) == 4 and chain[2] in OPS:
          op = operator(chain[2], chain[3])
          if isinstance(op, str):
            no(node, op)
        continue
      if chain[:1] == ['bob'] and len(chain) == 2:
        if kit and chain[1] not in kit:
          no(node, f'there is no bob.{chain[1]}{_near(chain[1], kit)}')
        continue
      if chain[:1] == ['bpy'] and len(chain) >= 2 and chain[1] not in ('data', 'context', 'ops'):
        no(node, f'bpy.{chain[1]} is not allowed; there are bpy.data, bpy.context and bpy.ops')
        continue
      known = known or attributes()
      if node.attr not in known:
        no(node, f'“.{node.attr}” is unknown in this Blender ({bpy.app.version_string}) or not allowed{_near(node.attr, known)}')
  return sorted(set(wrong))[:12]


def _near(name, names):
  import difflib
  found = difflib.get_close_matches(name, names, 2, 0.7)
  return f'; did you mean {" or ".join(found)}?' if found else ''


def _defined(tree, name):
  return any(isinstance(n, ast.Name) and n.id == name and isinstance(n.ctx, ast.Store) or isinstance(n, ast.FunctionDef) and n.name == name or isinstance(n, ast.arg) and n.arg == name for n in ast.walk(tree))


class View:
  """Only the listed things of something else. Nothing can be put into it."""
  __slots__ = ('_get', '_name')

  def __init__(self, name, get):
    object.__setattr__(self, '_get', get)
    object.__setattr__(self, '_name', name)

  def __getattr__(self, name):
    if name[0] == '_':
      raise AttributeError(name)
    return self._get(name)

  def __setattr__(self, name, value):
    raise AttributeError(f'{self._name}.{name} cannot be changed')

  def __repr__(self):
    return f'<{self._name}>'


def _listed(name, thing, names):
  names, own = frozenset(names), type('Random', (random.Random,), {})
  def get(key):
    if key not in names:
      raise AttributeError(f'there is no {name}.{key} here')
    found = getattr(thing, key)
    # A real module could be changed for the kit too, and so could the one class here that is written in Python.
    if isinstance(found, types.ModuleType):
      return _listed(f'{name}.{key}', found, [n for n in dir(found) if n[0] != '_'])
    return own if found is random.Random else found
  return View(name, get)


def _ops():
  def module(m):
    if m not in OPS:
      raise AttributeError(f'bpy.ops.{m} is not allowed')
    def get(name):
      op = operator(m, name)
      if isinstance(op, str):
        raise AttributeError(op)
      def go(*a, **k):
        if name in ('modifier_add', 'constraint_add', 'constraint_add_with_targets') and BAD_KIND & {v for v in (*a, *k.values()) if isinstance(v, str)}:
          raise AttributeError('this kind keeps files of its own and is not allowed')
        return op(*a, **k)
      return go
    return View(f'bpy.ops.{m}', get)
  return View('bpy.ops', module)


def _new_of(thing):
  """`x.new`: nodes and modifiers that read or write files or run code cannot be made, however their name was put together."""
  make = thing.new
  kind = getattr(getattr(thing, 'bl_rna', None), 'identifier', '') if isinstance(thing, bpy.types.bpy_prop_collection) else ''
  if kind in ('ActionFCurves', 'ActionChannelbagFCurves'):
    return _by_name(make, 0)
  if kind not in ('Nodes', 'ObjectModifiers', 'ObjectConstraints', 'PoseBoneConstraints'):
    return make
  def new(*a, **k):
    for v in (*a, *k.values()):
      if isinstance(v, str) and (BAD_NODE.search(v) if kind == 'Nodes' else v in BAD_KIND):
        raise AttributeError(f'“{v}” is not allowed')
      if kind == 'Nodes' and isinstance(v, str) and not _own(getattr(bpy.types, v, None)):
        raise AttributeError(f'“{v}” is no node of this Blender or belongs to an add-on, which is not allowed')
    made = make(*a, **k)
    # A later Blender may have more of them: a node with a place for a file, or for a text that is run, goes again.
    if kind == 'Nodes' and (any(getattr(p, 'subtype', '') in ('FILE_PATH', 'DIR_PATH', 'FILE_NAME') or p.type == 'POINTER' and p.fixed_type.identifier == 'Text' for p in made.bl_rna.properties) or any('FilePath' in type(s).__name__ for s in made.inputs)):
      text = made.bl_idname
      thing.remove(made)
      raise AttributeError(f'“{text}” works with files, which only bob may do')
    return made
  return new


def _by_name(call, place):
  """A function that is given the name of a property: 'pose.bones["a"].location' is looked at word by word."""
  def told(*a, **k):
    path = k.get('data_path', k.get('attr', a[place] if len(a) > place else None))
    if isinstance(path, str):
      for word in re.sub(r'\[(?:"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|\d+)\]', '', path).split('.'):
        if word and word not in attributes():
          raise AttributeError(f'“{path}” is unknown or not allowed')
    return call(*a, **k)
  return told


def _told(thing, name):
  call = getattr(thing, name)
  return _by_name(call, TOLD[name]) if isinstance(thing, (bpy.types.bpy_struct, bpy.types.bpy_prop_collection, bpy.types.bpy_prop_array)) else call


class _Look(ast.NodeTransformer):
  """Puts the functions above in place of the attributes they watch over."""
  def visit_Attribute(self, node):
    self.generic_visit(node)
    if not isinstance(node.ctx, ast.Load) or node.attr != 'new' and node.attr not in TOLD:
      return node
    if node.attr == 'new':
      return ast.copy_location(ast.Call(func=ast.copy_location(ast.Name('.new', ast.Load()), node), args=[node.value], keywords=[]), node)
    return ast.copy_location(ast.Call(func=ast.copy_location(ast.Name('.told', ast.Load()), node), args=[node.value, ast.copy_location(ast.Constant(node.attr), node)], keywords=[]), node)


def build(source, kit, say=print):
  """Checks a source and gives back what runs it. @param kit { name: thing } for bob"""
  wrong = check(source, kit)
  if wrong:
    raise Refused('\n'.join(f'line {line}: {text}' for line, text in wrong), wrong[0][0])
  code = compile(ast.fix_missing_locations(_Look().visit(_parsed(source, kit))), 'source.py', 'exec')
  views = {name: _listed(name, thing, MODULES[name]) for name, thing in REAL.items()}
  views['bpy'] = View('bpy', lambda k: {'data': _listed('bpy.data', bpy.data, DATA), 'context': _listed('bpy.context', bpy.context, CONTEXT), 'ops': _ops()}[k] if k in ('data', 'context', 'ops') else (_ for _ in ()).throw(AttributeError(f'bpy.{k} is not allowed')))
  views['bob'] = types.SimpleNamespace(**kit)
  for sub in SUBS:
    top, name = sub.split('.')
    views[sub] = _listed(sub, getattr(REAL[top], name), [n for n in dir(getattr(REAL[top], name)) if n[0] != '_'])

  def bring(name, _g=None, _l=None, names=(), level=0):
    if level or name not in views:
      raise ImportError(f'{name} is not allowed')
    if '*' in (names or ()):
      ns = types.SimpleNamespace(**(kit if name == 'bob' else {n: getattr(REAL[name], n) for n in MODULES[name]}))
      ns.__all__ = list(vars(ns))
      return ns
    return views[name] if names or '.' not in name else views[name.split('.')[0]]

  safe = {n: getattr(builtins, n) for n in BUILTINS}
  safe.update(print=lambda *a, **_k: say(' '.join(' '.join(str(x)[:300].split()) for x in a)), __import__=bring)
  # A word of the kit without its `bob.` in front is the same word; what the source calls so itself takes its place.
  space = {**{n: f for n, f in kit.items() if n not in safe}, '__builtins__': safe, '__name__': 'source', '.new': _new_of, '.told': _told, 'bob': views['bob'], 'bpy': views['bpy'], 'math': views['math'], 'random': views['random'], 'Vector': mathutils.Vector}
  return lambda: exec(code, space)
