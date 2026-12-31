"""Materials that need no pictures. Each is a recipe: the values of the surface and a pattern made of nodes. The size of the
patterns is set at the end by the size of the thing, see fit(), so that a mug and a house both look right."""
import math

import bmesh
import bpy
from mathutils import Vector

from . import base
from .base import rgb

# color, rough, metal, more; the pattern is (kind, …)
R = {}


def _add(names, color, rough=0.5, metal=0.0, pattern=None, **more):
  for n in names.split('|'):
    R[n] = dict(color=color, rough=rough, metal=metal, pattern=pattern, **more)


# Metals
_add('steel|metal', '#b4b8bc', 0.28, 1, ('smudge', 0.12))
_add('brushed steel|stainless steel|brushed metal', '#b9bcbf', 0.32, 1, ('brushed', 0.18))
_add('chrome|mirror', '#e8eaec', 0.04, 1)
_add('aluminium|aluminum', '#cfd2d5', 0.36, 1, ('brushed', 0.08))
_add('gold|brass gold', '#f0b23e', 0.18, 1, ('smudge', 0.08))
_add('brass', '#d2a645', 0.26, 1, ('smudge', 0.14))
_add('bronze', '#a56a3a', 0.34, 1, ('smudge', 0.18))
_add('copper', '#d9805a', 0.24, 1, ('smudge', 0.12))
_add('aged copper|verdigris', '#5fa890', 0.6, 0.3, ('patches', '#a45f3c', 0.45, 3))
_add('iron|cast iron|wrought iron', '#3c3d40', 0.55, 0.9, ('bumps', 0.12, 40))
_add('gunmetal|dark metal', '#4a4e54', 0.36, 1, ('smudge', 0.12))
_add('titanium', '#9a9690', 0.35, 1, ('smudge', 0.1))
_add('rusty metal|rust|rusted iron', '#6d6a66', 0.5, 0.7, ('rust', '#8a4320'))
_add('worn paint', '#d08a2a', 0.45, 0.0, ('worn', '#8f9499'))
_add('painted metal', '#d08a2a', 0.38, 0.0)
# Woods: light, dark
_add('oak|wood', '#b98a56', 0.45, 0, ('wood', '#8d6137', 1.0))
_add('walnut|dark wood', '#6d4a32', 0.42, 0, ('wood', '#3f2819', 1.0))
_add('pine|light wood', '#dcb880', 0.5, 0, ('wood', '#b98a50', 0.8))
_add('birch|maple|beech', '#e3c9a2', 0.45, 0, ('wood', '#c9a677', 0.7))
_add('cherry|mahogany', '#8c4a2c', 0.36, 0, ('wood', '#5b2a18', 1.0), coat=0.3)
_add('ebony', '#2f2622', 0.35, 0, ('wood', '#171210', 0.9))
_add('bamboo', '#d2b66f', 0.42, 0, ('wood', '#a98c45', 0.5))
_add('teak', '#a8713f', 0.45, 0, ('wood', '#74461f', 1.0))
_add('old wood|weathered wood|driftwood', '#94877a', 0.75, 0, ('wood', '#5f544a', 1.5))
_add('painted wood', '#6fa3a8', 0.5, 0, ('grain', 0.1))
_add('planks|wooden floor|floorboards|parquet', '#b3834f', 0.4, 0, ('planks', '#8a5c33'), coat=0.15)
_add('bark', '#5f4632', 0.9, 0, ('bark', '#33241a'))
# Cloth and leather
_add('cotton|fabric|cloth', '#d9d4ca', 0.9, 0, ('weave', 0.22, 170), sheen=0.3)
_add('linen|canvas', '#cbbd9f', 0.92, 0, ('weave', 0.4, 110), sheen=0.2)
_add('denim|jeans', '#33507c', 0.88, 0, ('weave', 0.4, 170, '#5b7bab'), sheen=0.2)
_add('wool|felt', '#8b8f96', 0.95, 0, ('fuzz', 0.35), sheen=0.6)
_add('knit|knitted', '#c96f4a', 0.95, 0, ('knit', 0.7), sheen=0.5)
_add('velvet', '#7a1f36', 0.75, 0, ('fuzz', 0.05), sheen=1.0)
_add('silk|satin', '#c9a3b4', 0.3, 0, ('weave', 0.04, 160), sheen=0.5, aniso=0.5)
_add('leather', '#6b3f26', 0.42, 0, ('leather', 0.3))
_add('black leather', '#1d1b1a', 0.38, 0, ('leather', 0.3))
_add('carpet|rug', '#9a4038', 1.0, 0, ('fuzz', 0.6), sheen=0.5)
# Glass and other clear things
_add('glass', '#ffffff', 0.0, 0, glass=1, ior=1.45)
_add('frosted glass', '#f4fafa', 0.35, 0, glass=1, ior=1.45)
_add('tinted glass|dark glass|window glass', '#5a6a70', 0.02, 0, glass=0.75, ior=1.45)
_add('green glass|bottle glass', '#4f9a62', 0.02, 0, glass=1, ior=1.5)
_add('crystal|diamond|gem', '#ffffff', 0.0, 0, glass=1, ior=2.0)
_add('ice', '#d4ecf5', 0.12, 0, ('cracks', 0.12), glass=0.8, ior=1.31)
_add('water', '#bfe4ea', 0.02, 0, ('waves', 0.12), glass=1, ior=1.33)
_add('sea|ocean|lake|river', '#0f6f86', 0.08, 0, ('waves', 0.18), coat=0.6)
_add('jelly|gummy', '#d8324a', 0.12, 0, glass=0.5, ior=1.4, sss=0.4)
# Made things
_add('plastic', '#d8dade', 0.32, 0)
_add('glossy plastic|toy plastic', '#e0453a', 0.14, 0, coat=0.4)
_add('matte plastic|matte', '#c8cacd', 0.65, 0)
_add('rubber|tyre|tire', '#1e1f21', 0.75, 0, ('bumps', 0.03, 60))
_add('clay|plasticine', '#cf8a63', 0.78, 0, ('bumps', 0.1, 5), sss=0.05)
_add('ceramic|porcelain|enamel', '#f3f1ec', 0.12, 0, coat=0.6)
_add('glazed ceramic|stoneware', '#5d87a0', 0.18, 0, ('speckle', '#2f4a5c', 0.5), coat=0.7)
_add('terracotta', '#c06a43', 0.8, 0, ('patches', '#d58a63', 0.35, 4))
_add('paper|cardboard', '#e9e2d2', 0.9, 0, ('bumps', 0.03, 80))
_add('car paint', '#b3141c', 0.32, 0.55, ('flakes', 0.05), coat=1.0)
_add('carbon fibre|carbon fiber|carbon', '#191b1e', 0.35, 0.4, ('carbon', '#33373c'), coat=0.9)
_add('paint|lacquer', '#e8e6e1', 0.35, 0)
# Stone and building
_add('marble|white marble', '#eceae6', 0.14, 0, ('marble', '#8d9096'), coat=0.3)
_add('black marble', '#1c1d20', 0.12, 0, ('marble', '#b9b3a6'), coat=0.4)
_add('granite', '#8d8985', 0.3, 0, ('speckle', '#2c2b2b', 1.0))
_add('stone|rock', '#87837c', 0.85, 0, ('rock', '#5a564f'))
_add('sandstone', '#cfa872', 0.88, 0, ('layers', '#b08150'))
_add('slate', '#4c545c', 0.6, 0, ('rock', '#343a41'))
_add('concrete|cement', '#a2a09b', 0.82, 0, ('patches', '#8a8883', 0.5, 3, 0.12))
_add('plaster|wall|stucco', '#efeae0', 0.9, 0, ('bumps', 0.06, 30))
_add('brick|bricks|brick wall', '#9c4b36', 0.85, 0, ('brick', '#c9c2b6'))
_add('tiles|bathroom tiles', '#e9eef0', 0.16, 0, ('tile', '#a9adb0'), coat=0.4)
_add('asphalt|road', '#3a3b3d', 0.9, 0, ('speckle', '#6a6a6a', 1.2))
_add('wet asphalt|wet road|wet street', '#1b1d21', 0.24, 0, ('speckle', '#2c2e33', 1.2))
_add('cobblestone|cobbles', '#7c7870', 0.8, 0, ('cobble', '#3b3935'))
_add('gravel', '#918b82', 0.9, 0, ('cobble', '#4a463f'))
# Nature
_add('grass|lawn', '#5f9a3c', 0.9, 0, ('patches', '#3f7a2c', 0.5, 5, 0.3), sheen=0.2)
_add('leaf|leaves|foliage', '#4c8f3a', 0.55, 0, ('patches', '#2f6d2c', 0.5, 5), sss=0.1)
_add('moss', '#6a7f35', 0.95, 0, ('fuzz', 0.6), sheen=0.5)
_add('soil|dirt|mud|earth', '#5b4230', 0.95, 0, ('rock', '#38271b'))
_add('sand', '#dcc08c', 0.92, 0, ('ripples', '#c9a86f'))
_add('snow', '#f2f6fb', 0.6, 0, ('bumps', 0.12, 6), sss=0.2)
_add('lava|magma', '#1f1512', 0.85, 0, ('lava', '#ff5a10'))
_add('cloud', '#ffffff', 1.0, 0, sss=0.6)
# Living things and food
_add('skin', '#e8b48f', 0.48, 0, ('bumps', 0.02, 60), sss=0.18)
_add('fur', '#c9742c', 0.85, 0, ('fuzz', 0.12), sheen=0.5)
_add('feathers', '#e8e4dc', 0.75, 0, ('fuzz', 0.1), sheen=0.4)
_add('scales', '#4f8a5b', 0.4, 0, ('scales', '#2f5e3b'), coat=0.3)
_add('bone|ivory|tooth', '#efe4cc', 0.42, 0, ('bumps', 0.03, 12), sss=0.1)
_add('hair', '#3a2519', 0.5, 0, ('grain', 0.35), aniso=0.6)
_add('eye|glossy black', '#0c0b0d', 0.06, 0, coat=1.0)
_add('wax|candle', '#f3e6c8', 0.45, 0, sss=0.5)
_add('soap', '#e6c7d8', 0.35, 0, sss=0.3)
_add('chocolate', '#4a2a19', 0.3, 0, ('bumps', 0.02, 10), sss=0.05)
_add('bread|crust|dough', '#c98b4a', 0.75, 0, ('patches', '#8f5526', 0.5, 3, 0.08), sss=0.1)
_add('cream|icing|frosting', '#fbeee6', 0.4, 0, sss=0.35)
_add('cheese', '#f0b93c', 0.45, 0, sss=0.3)
# Light
_add('glow|neon|emission', '#4fd8ff', 0.5, 0, glow=6.0)
_add('screen|display', '#9fd0f0', 0.2, 0, glow=1.2)
_add('lamp|light|bulb|warm light', '#ffd9a0', 0.5, 0, glow=8.0)
_add('hologram', '#35c8ff', 0.3, 0, glow=1.5, alpha=0.35)
_add('steam|smoke', '#ffffff', 1.0, 0, volume=1.0)


class Net:
  """A few short words for building shader nodes."""
  def __init__(self, tree):
    self.t, self.x = tree, -300

  def node(self, kind, put=None, **ins):
    n = self.t.nodes.new(kind)
    self.x -= 40
    n.location = (self.x, -len(self.t.nodes) * 60)
    for k, v in (put or {}).items():
      setattr(n, k, v)
    for k, v in ins.items():
      self.set(n, k.replace('_', ' '), v)
    return n

  def set(self, n, key, v):
    s = n.inputs[key]
    if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket):
      self.t.links.new(v, s)
    else:
      s.default_value = v

  def noise(self, at, scale, detail=4, rough=0.55, distort=0.0):
    n = self.node('ShaderNodeTexNoise', Vector=at, Scale=scale, Detail=detail, Roughness=rough, Distortion=distort)
    return n.outputs[0]

  def cells(self, at, scale, feature='F1', out=0, random=1.0):
    n = self.node('ShaderNodeTexVoronoi', {'feature': feature}, Vector=at, Scale=scale)
    if 'Randomness' in n.inputs:
      n.inputs['Randomness'].default_value = random
    return n.outputs[out]

  def ramp(self, fac, *stops):
    n = self.node('ShaderNodeValToRGB', Fac=fac)
    e = n.color_ramp.elements
    while len(e) < len(stops):
      e.new(0.5)
    for x, (at, c) in zip(e, stops):
      x.position = at
      x.color = (*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
    return n.outputs[0]

  def mix(self, fac, a, b, how='MIX'):
    n = self.node('ShaderNodeMix', {'data_type': 'RGBA', 'blend_type': how})
    for i, v in ((0, fac), (6, a), (7, b)):
      s = n.inputs[i]
      if isinstance(v, bpy.types.NodeSocket):
        self.t.links.new(v, s)
      else:
        s.default_value = v if i == 0 else (*v, 1) if len(v) == 3 else v
    return n.outputs[2]

  def math(self, how, a, b=0.0, c=None, clamp=False):
    n = self.node('ShaderNodeMath', {'operation': how, 'use_clamp': clamp})
    for i, v in enumerate((a, b) if c is None else (a, b, c)):
      if isinstance(v, bpy.types.NodeSocket):
        self.t.links.new(v, n.inputs[i])
      else:
        n.inputs[i].default_value = v
    return n.outputs[0]

  def stretch(self, at, sx=1, sy=1, sz=1, turn=(0, 0, 0)):
    return self.node('ShaderNodeMapping', Vector=at, Scale=(sx, sy, sz), Rotation=tuple(math.radians(a) for a in turn)).outputs[0]

  def split(self, at):
    n = self.node('ShaderNodeSeparateXYZ', Vector=at)
    return n.outputs


def _pattern(net, spec, col, at, rough):
  """Colour, roughness and height of a pattern. The longest side of the thing is 1 long here; wood grain runs along z."""
  kind, *a = spec
  P = {}
  second = rgb(a[0]) if a and isinstance(a[0], str) else None
  if kind == 'smudge':
    P['rough'] = net.math('MULTIPLY_ADD', net.noise(at, 5, 6), a[0] * 2, rough - a[0])
  elif kind == 'brushed':
    n = net.noise(net.stretch(at, 160, 160, 2), 1, 3)
    P['rough'], P['height'], P['strength'] = net.math('MULTIPLY_ADD', n, a[0] * 2, rough - a[0]), n, 0.04
  elif kind == 'bumps':
    P['height'], P['strength'] = net.noise(at, a[1], 3), min(1.0, a[0] * 2)
  elif kind == 'patches':
    n = net.noise(at, a[2], 8, 0.65)
    P['color'] = net.mix(net.ramp(n, (0.5 - a[1] * 0.35, 0.0), (0.5 + a[1] * 0.35, 1.0)), col, second)
    P['height'], P['strength'] = net.noise(at, a[2] * 12, 6), a[3] if len(a) > 3 else 0.1
  elif kind == 'rust':
    n = net.noise(at, 3.5, 10, 0.7)
    f = net.ramp(n, (0.44, 0.0), (0.56, 1.0))
    P['color'] = net.mix(f, col, net.mix(net.noise(at, 22, 5), second, rgb('#4d2212')))
    P['rough'], P['metal'] = net.math('MULTIPLY_ADD', f, 0.45, 0.4), net.math('MULTIPLY_ADD', f, -0.8, 0.85)
    P['height'], P['strength'] = net.math('MULTIPLY', f, net.noise(at, 40, 5)), 0.35
  elif kind == 'worn':
    edge = net.node('ShaderNodeNewGeometry').outputs['Pointiness']
    f = net.math('MULTIPLY', net.ramp(edge, (0.525, 0.0), (0.58, 1.0)), net.ramp(net.noise(at, 14, 8, 0.7), (0.42, 0.0), (0.60, 1.0)))
    scratch = net.ramp(net.noise(net.stretch(at, 3, 30, 5, (20, 35, 10)), 2.5, 8, 0.7), (0.72, 0.0), (0.755, 1.0))
    f = net.math('MAXIMUM', f, scratch)
    P['color'] = net.mix(f, net.mix(net.noise(at, 3, 5), col, tuple(c * 0.72 for c in col)), second)
    P['rough'], P['metal'] = net.math('MULTIPLY_ADD', net.noise(at, 6, 5), 0.3, rough - 0.1), f
    P['height'], P['strength'] = net.math('MULTIPLY', f, -1.0), 0.15
  elif kind == 'wood':
    big = net.stretch(at, 1, 1, 0.13)
    rings = net.node('ShaderNodeTexWave', {'wave_type': 'RINGS', 'rings_direction': 'Z', 'wave_profile': 'SAW'}, Vector=big, Scale=2.6, Distortion=5.5, Detail=3, Detail_Scale=1.6, Detail_Roughness=0.6).outputs[0]
    fine = net.noise(net.stretch(at, 60, 60, 1.6), 1, 4, 0.6)
    g = net.math('ADD', net.math('MULTIPLY', rings, 0.55 * a[1]), net.math('MULTIPLY', fine, 0.6), clamp=True)
    P['color'] = net.mix(net.math('MULTIPLY', net.noise(at, 1.5, 2), 0.35), net.mix(net.ramp(g, (0.15, 0.0), (0.95, 1.0)), col, second), second)
    P['rough'] = net.math('MULTIPLY_ADD', fine, 0.25, rough - 0.1)
    P['height'], P['strength'] = net.math('MULTIPLY', fine, -1.0), 0.08 * a[1]
  elif kind == 'grain':
    n = net.noise(net.stretch(at, 70, 70, 2), 1, 4)
    P['color'] = net.mix(net.math('MULTIPLY', n, a[0]), col, tuple(c * 0.5 for c in col))
    P['height'], P['strength'] = n, a[0]
  elif kind in ('planks', 'brick', 'tile'):
    w, h, m, off = {'planks': (0.9, 0.12, 0.0025, 0.37), 'brick': (0.12, 0.042, 0.006, 0.5), 'tile': (0.11, 0.11, 0.0035, 0.0)}[kind]
    # Upright walls: x and y together run along and z goes up; floors take x and y.
    s = net.split(at)
    c = net.node('ShaderNodeCombineXYZ')
    up = net.math('GREATER_THAN', net.math('ABSOLUTE', net.split(net.node('ShaderNodeNewGeometry').outputs['Normal'])[2]), 0.7)
    net.set(c, 'X', net.mix_value(up, net.math('ADD', s[0], s[1]), s[0]))
    net.set(c, 'Y', net.mix_value(up, s[2], s[1]))
    flat_at = c.outputs[0]
    b = net.node('ShaderNodeTexBrick', {'offset': off, 'squash': 1.0}, Vector=flat_at, Scale=1.0, Brick_Width=w, Row_Height=h, Mortar_Size=m, Mortar_Smooth=0.2, Bias=0.0)
    one, two = (col, second) if kind == 'planks' else (col, tuple(c * 0.62 for c in col)) if kind == 'brick' else (col, tuple(c * 0.96 for c in col))
    net.set(b, 'Color1', (*one, 1))
    net.set(b, 'Color2', (*two, 1))
    net.set(b, 'Mortar', (*(tuple(c * 0.25 for c in second) if kind == 'planks' else second), 1))
    c = b.outputs['Color']
    if kind == 'planks':
      c = net.mix(net.math('MULTIPLY', net.noise(net.stretch(flat_at, 3, 60, 1), 1.5, 5, 0.65, 0.6), 0.55), c, tuple(x * 0.45 for x in second), 'MIX')
    if kind == 'brick':
      c = net.mix(net.math('MULTIPLY', net.noise(at, 40, 6), 0.4), c, tuple(x * 0.5 for x in col))
      P['rough'] = 0.85
    P['color'], P['height'], P['strength'] = c, net.math('MULTIPLY', b.outputs['Fac'], -1.0), 0.5 if kind == 'brick' else 0.25
    if kind == 'tile':
      P['rough'] = net.math('MULTIPLY_ADD', b.outputs['Fac'], 0.6, rough)
  elif kind == 'bark':
    n = net.noise(net.stretch(at, 22, 22, 4), 1, 8, 0.65, 0.8)
    P['color'], P['height'], P['strength'] = net.mix(net.ramp(n, (0.35, 0.0), (0.65, 1.0)), second, col), n, 0.8
  elif kind in ('weave', 'carbon'):
    n = a[1] * 1.0 if kind == 'weave' else 42
    s = net.split(net.stretch(at, n, n, n))
    u, v = net.math('ADD', s[0], s[1]), net.math('ADD', s[2], net.math('MULTIPLY', s[1], 0.5))
    wave = lambda x: net.math('ABSOLUTE', net.math('SINE', net.math('MULTIPLY', x, math.pi)))
    check = net.math('GREATER_THAN', net.math('MODULO', net.math('ADD', net.math('FLOOR', u), net.math('FLOOR', v)), 2.0), 0.5)
    check = net.math('ABSOLUTE', check)
    h = net.mix_value(check, wave(u), wave(v))
    other = rgb(a[2]) if kind == 'weave' and len(a) > 2 else second if kind == 'carbon' else tuple(c * 0.78 for c in col)
    P['color'], P['height'], P['strength'] = net.mix(net.math('MULTIPLY', check, 0.75) if kind == 'weave' else check, col, other), h, a[0] if kind == 'weave' else 0.15
  elif kind == 'knit':
    s = net.split(net.stretch(at, 34, 34, 30))
    u, v = net.math('ADD', s[0], s[1]), s[2]
    x = net.math('PINGPONG', u, 0.5)
    h = net.math('ABSOLUTE', net.math('SINE', net.math('MULTIPLY', net.math('ADD', v, net.math('MULTIPLY', x, 1.4)), math.pi)))
    h = net.math('MULTIPLY', h, net.math('SINE', net.math('MULTIPLY', x, 2 * math.pi)))
    P['color'], P['height'], P['strength'] = net.mix(net.ramp(h, (0.0, 0.0), (0.5, 1.0)), tuple(c * 0.45 for c in col), col), h, a[0]
  elif kind == 'fuzz':
    n = net.noise(at, 90, 6, 0.8)
    P['color'], P['height'], P['strength'] = net.mix(net.math('MULTIPLY', n, 0.5), col, tuple(c * 0.55 for c in col)) if isinstance(col, tuple) else None, n, a[0]
  elif kind == 'leather':
    d = net.cells(net.stretch(at, 1, 1, 1), 48, 'DISTANCE_TO_EDGE')
    h = net.math('ADD', net.ramp(d, (0.0, 0.0), (0.25, 1.0)), net.math('MULTIPLY', net.noise(at, 4, 4), 0.8))
    P['color'], P['height'], P['strength'] = net.mix(net.noise(at, 3, 5), col, tuple(c * 0.6 for c in col)), h, a[0]
  elif kind == 'speckle':
    d = net.cells(at, 75 / max(0.3, a[1]))
    big = net.noise(at, 55, 6, 0.7)
    P['color'] = net.mix(net.ramp(big, (0.52, 0.0), (0.62, 1.0)), col, second) if a[1] >= 1 else net.mix(net.ramp(d, (0.10, 1.0), (0.22, 0.0)), col, second)
    P['height'], P['strength'] = big, 0.04 * a[1]
  elif kind == 'flakes':
    d = net.cells(at, 1400, out=1)
    P['color'] = net.mix(net.math('MULTIPLY', d, a[0]), col, tuple(min(1, c * 3 + 0.25) for c in col))
  elif kind == 'marble':
    n = net.noise(at, 2.2, 9, 0.62, 0.9)
    v = net.math('ABSOLUTE', net.math('SUBTRACT', n, 0.5))
    fade = net.noise(at, 1.6, 3)
    f = net.math('MULTIPLY', net.ramp(v, (0.0, 1.0), (0.035, 0.12), (0.12, 0.0)), net.ramp(fade, (0.35, 0.15), (0.65, 1.0)))
    P['color'] = net.mix(f, net.mix(net.math('MULTIPLY', fade, 0.25), col, second), second)
  elif kind == 'rock':
    n, d = net.noise(at, 4, 12, 0.68), net.cells(at, 7, 'DISTANCE_TO_EDGE')
    P['color'] = net.mix(net.ramp(n, (0.3, 0.0), (0.7, 1.0)), second, col)
    P['height'], P['strength'] = net.math('ADD', n, net.math('MULTIPLY', net.ramp(d, (0.0, 0.0), (0.06, 1.0)), 0.25)), 0.7
  elif kind == 'layers':
    n = net.noise(net.stretch(at, 1.5, 1.5, 14), 1, 8, 0.6, 0.5)
    P['color'], P['height'], P['strength'] = net.mix(net.ramp(n, (0.35, 0.0), (0.65, 1.0)), second, col), net.noise(net.stretch(at, 6, 6, 40), 1, 8), 0.5
  elif kind in ('cobble', 'scales'):
    big = 16 if kind == 'cobble' else 26
    d, c = net.cells(at, big, 'DISTANCE_TO_EDGE'), net.cells(at, big, out=1)
    f = net.ramp(d, (0.02, 0.0), (0.1, 1.0))
    P['color'] = net.mix(f, second, net.mix(net.math('MULTIPLY', c, 0.45), col, tuple(x * 0.5 for x in col)))
    P['height'], P['strength'] = net.ramp(d, (0.0, 0.0), (0.22, 1.0)), 0.9 if kind == 'cobble' else 0.4
  elif kind == 'ripples':
    w = net.node('ShaderNodeTexWave', {'bands_direction': 'DIAGONAL'}, Vector=net.stretch(at, 1, 1, 0), Scale=9.0, Distortion=5.0, Detail=2.0, Detail_Scale=0.8).outputs[0]
    P['color'], P['height'], P['strength'] = net.mix(net.noise(at, 5, 6), col, second), net.math('ADD', net.math('MULTIPLY', w, 0.5), net.math('MULTIPLY', net.noise(at, 160, 2), 0.3)), 0.35
  elif kind == 'waves':
    P['height'], P['strength'] = net.noise(net.stretch(at, 1, 1.6, 1), 11, 3, 0.45, 0.4), a[0]
  elif kind == 'cracks':
    P['height'], P['strength'] = net.ramp(net.cells(at, 4, 'DISTANCE_TO_EDGE'), (0.0, 0.0), (0.03, 1.0)), a[0]
  elif kind == 'lava':
    d = net.math('ADD', net.cells(at, 5, 'DISTANCE_TO_EDGE'), net.math('MULTIPLY', net.noise(at, 9, 6), 0.12))
    f = net.ramp(d, (0.06, 1.0), (0.17, 0.0))
    P['glow'], P['glow_strength'] = net.mix(net.ramp(f, (0.6, 0.0), (1.0, 1.0)), second, rgb('#ffd070')), net.math('MULTIPLY', f, 7.0)
    P['height'], P['strength'] = net.math('MULTIPLY', f, -1.0), 0.8
  return {k: v for k, v in P.items() if v is not None}


def _mix_value(self, fac, a, b):
  n = self.node('ShaderNodeMix', {'data_type': 'FLOAT'})
  for i, v in ((0, fac), (2, a), (3, b)):
    if isinstance(v, bpy.types.NodeSocket):
      self.t.links.new(v, n.inputs[i])
    else:
      n.inputs[i].default_value = v
  return n.outputs[0]


Net.mix_value = _mix_value


def names():
  return sorted(R)


# What others call it. A name is no reason to lose a whole answer.
LIKE = {'stainless': 'stainless steel', 'inox': 'stainless steel', 'metal': 'steel', 'rope': '#b89a67', 'hemp': '#b89a67', 'jute': '#b89a67', 'twine': '#b89a67', 'string': '#d9cdb2', 'wicker': '#b48a55', 'straw': '#d8bc72', 'thatch': '#b99b58',
        'shingles': 'slate', 'shingle': 'slate', 'wood': 'oak', 'dark wood': 'walnut', 'light wood': 'birch', 'cardboard': '#b78d5f', 'rose': '#d9707f', 'crimson': '#a81c30', 'scarlet': '#d1281f', 'burgundy': '#6b1c2b', 'khaki': '#b3a36f', 'amber': '#e39a24',
        'cloth': 'cotton', 'fabric': 'linen', 'canvas': 'linen', 'felt': 'wool', 'foam': 'matte plastic', 'enamel': 'glossy plastic', 'lacquer': 'glossy plastic', 'porcelain': 'ceramic', 'cement': 'concrete', 'dirt': 'soil', 'mirror': 'chrome'}
GUESSED = []


def recipe(kind, coloured=False):
  key = str(kind).strip().lower().replace('_', ' ').replace('-', ' ')
  key = key if key in R else LIKE.get(key, key)
  if key in R:
    return key, R[key], None
  # "red car paint", "dark oak": the words in front are a colour or are left out
  words = key.split()
  for i in range(1, len(words)):
    rest = ' '.join(words[i:])
    if rest in R:
      front = ' '.join(words[:i])
      return rest, R[rest], front if front in base.NAMED or front.startswith('#') else None
  if key in base.NAMED or key.startswith('#'):
    return 'matte plastic', {**R['matte plastic'], 'rough': 0.5}, key
  # "painted steel", "wing skin": what stands last says what it is made of
  for w in reversed(words):
    if w in R:
      return w, R[w], next((c for c in words if c in base.NAMED), None)
  # A name of their own, such as "dragon wing", with a colour beside it: that says enough
  if coloured:
    return 'matte plastic', {**R['matte plastic'], 'rough': 0.5}, None
  import difflib
  near = difflib.get_close_matches(key, R, 1, 0.8)
  if near:
    return near[0], R[near[0]], None
  told = f'There is no material “{kind}”, so it is plain grey: write a name of the list or a colour such as "#cc8844"'
  if told not in GUESSED:
    GUESSED.append(told)
  return 'matte plastic', {**R['matte plastic'], 'rough': 0.5}, '#9a958c'


def make(kind='plastic', color=None, rough=None, metal=None, bump=None, glow=None, scale=1.0, clear=None, coat=None, name=None, color2=None):
  """A material: make('oak'), make('car paint', '#0a5'), make('plastic', 'red', rough=0.1). scale: size of the pattern, 2 is twice as coarse."""
  if isinstance(kind, bpy.types.Material):
    return kind
  if not isinstance(kind, str):
    kind, color = 'matte plastic', kind
  key, r, front = recipe(kind, color is not None)
  color = front if color is None else color
  full = f'{key} {color or ""} {rough} {metal} {bump} {glow} {scale} {clear} {coat} {color2} {name or ""}'
  for m in bpy.data.materials:
    if m.get('bob_key') == full:
      return m
  m = bpy.data.materials.new(name or (f'{key} {color}' if isinstance(color, str) and color != 'attribute' else key).title())
  if bpy.app.version < (5, 0):
    m.use_nodes = True
  m['bob_key'] = full
  t = m.node_tree
  net = Net(t)
  p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None) or t.nodes.new('ShaderNodeBsdfPrincipled')
  out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None) or t.nodes.new('ShaderNodeOutputMaterial')
  t.links.new(p.outputs[0], out.inputs['Surface'])
  own = color == 'attribute'
  col = rgb(r['color'] if color is None or own else color)
  m.diffuse_color, m.metallic = (*col, 1), r['metal']
  if r.get('volume'):
    return _steam(m, t, p, out, net, col)
  ro, me = r['rough'] if rough is None else rough, r['metal'] if metal is None else metal
  m.roughness = ro
  put = lambda key, v: net.set(p, key, v)
  put('Base Color', (*col, 1))
  put('Roughness', ro)
  put('Metallic', me)
  gl = r.get('glass', 0) if clear is None else clear
  if gl:
    put('Transmission Weight', gl)
    put('IOR', r.get('ior', 1.45))
    m['bob_clear'] = True
  put('Coat Weight', r.get('coat', 0) if coat is None else coat)
  put('Coat Roughness', 0.04)
  if r.get('sheen'):
    put('Sheen Weight', r['sheen'] * 0.6)
    put('Sheen Roughness', 0.45)
    put('Sheen Tint', (*[min(1, c * 1.4 + 0.1) for c in col], 1))
  if r.get('aniso'):
    put('Anisotropic', r['aniso'])
  if r.get('sss'):
    put('Subsurface Weight', min(1, r['sss']))
    put('Subsurface Radius', (1.0, 0.45, 0.3))
    m['bob_sss'] = r['sss']
  if r.get('alpha'):
    put('Alpha', r['alpha'])
  strong = glow if glow is not None else r.get('glow', 0)
  if strong:
    put('Emission Color', (*col, 1))
    put('Emission Strength', strong)
    m['bob_glow'] = strong
  if own:
    a = net.node('ShaderNodeAttribute', {'attribute_name': 'Col'})
    put('Base Color', a.outputs['Color'])
  if r['pattern'] and r['pattern'][0] == 'lava':
    m['bob_glow'] = 4.0
  if r['pattern']:
    spec = list(r['pattern'])
    if color is not None and not own:  # the second colour goes along with the first
      was, new = rgb(r['color']), col
      spec = [spec[0]] + [('#' + ''.join(f'{round(255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055)):02x}' for x in (min(1, max(0, s * n / max(w, 0.02))) for s, w, n in zip(rgb(x), was, new)))) if isinstance(x, str) and spec[0] not in ('brick', 'tile', 'worn', 'rust', 'marble', 'lava') else x for x in spec[1:]]
    if color2 is not None:
      spec = [spec[0]] + [color2 if isinstance(x, str) else x for x in spec[1:]]
    where = net.node('ShaderNodeTexCoord')
    fit = net.node('ShaderNodeMapping')
    fit.name = 'bob fit'
    t.links.new(where.outputs['Object'], fit.inputs['Vector'])
    m['bob_scale'] = 1.0 / max(1e-6, scale)
    m['bob_way'] = spec[0] in ('wood', 'grain', 'brushed', 'bark')
    P = _pattern(net, spec, col, fit.outputs[0], ro)
    if 'color' in P and not own:
      put('Base Color', P['color'])
    if 'rough' in P and rough is None:
      put('Roughness', P['rough'])
    if 'metal' in P:
      put('Metallic', P['metal'])
    if 'glow' in P:
      put('Emission Color', P['glow'])
      put('Emission Strength', P['glow_strength'])
    if 'height' in P and bump != 0:
      b = net.node('ShaderNodeBump', Strength=min(1.0, P['strength'] * (1 if bump is None else bump)), Distance=0.01, Height=P['height'])
      b.name = 'bob bump'
      put('Normal', b.outputs[0])
  return m


def _steam(m, t, p, out, net, col):
  t.nodes.remove(p)
  v = net.node('ShaderNodeVolumePrincipled', Color=(*col, 1), Anisotropy=0.2)
  at = net.node('ShaderNodeTexCoord').outputs['Generated']
  n = net.noise(net.stretch(at, 3, 3, 2.2), 2.0, 5, 0.6, 1.4)
  s = net.split(at)
  d = net.math('MULTIPLY', net.ramp(n, (0.42, 0.0), (0.75, 1.0)), 1.0)
  # Nothing of it reaches the walls of its box: it is densest in the middle and fades to the top.
  dx, dy = net.math('SUBTRACT', s[0], 0.5), net.math('SUBTRACT', s[1], 0.5)
  rr = net.math('SQRT', net.math('ADD', net.math('MULTIPLY', dx, dx), net.math('MULTIPLY', dy, dy)))
  d = net.math('MULTIPLY', d, net.ramp(rr, (0.12, 1.0), (0.46, 0.0)))
  d = net.math('MULTIPLY', d, net.ramp(s[2], (0.0, 0.2), (0.12, 1.0), (1.0, 0.0)))
  density = net.math('MULTIPLY', d, 1.0)
  density.node.name = 'bob density'
  net.set(v, 'Density', density)
  t.links.new(v.outputs[0], out.inputs['Volume'])
  m['bob_volume'] = True
  return m


def color_of(m):
  """The main colour of a material as r, g, b (linear)."""
  return tuple(m.diffuse_color[:3]) if m else rgb('#b0b0b0')


def paint(things, mat, where=None, clean=True, **k):
  """Gives things a material: a name ('oak'), a colour or one from mat(). where(place, normal) picks only a part, in the world: on round
  things the faces are cut along the border, so that it is a clean line; clean=False takes whole faces."""
  m = make(mat, **k)
  for o in base.meshes(things):
    if where is None:
      if o.data.users > 1:
        o.data = o.data.copy()
      o.data.materials.clear()
      o.data.materials.append(m)
      o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    else:
      w = base.world(o)
      r = w.to_3x3()
      if not len(o.data.materials):
        o.data.materials.append(make('plastic'))
      i = o.data.materials.find(m.name)
      if i < 0:
        o.data.materials.append(m)
        i = len(o.data.materials) - 1
      picked = [bool(where(w @ f.center, (r @ f.normal).normalized())) for f in o.data.polygons]
      if not any(picked) and not len(picked):
        continue
      if clean and _can_cut(o, picked):
        test = lambda p, n: bool(where(w @ p, (r @ n).normalized()))
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for f, yes in cut_along(bm, test, picked):
          if yes:
            f.material_index = i
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
      else:
        for f, yes in zip(o.data.polygons, picked):
          if yes:
            f.material_index = i
  return things


def _can_cut(o, picked):
  """Only what is one of a kind, smooth and not bent by something else can get new points without a surprise."""
  me = o.data
  if me.shape_keys or me.users > 1 or any(x.type != 'BEVEL' for x in o.modifiers) or len(picked) > 300000 or not any(picked) or all(picked):
    return False
  if getattr(me, 'has_custom_normals', False):
    return False
  flat_ = sum(1 for f in me.polygons if not f.use_smooth)
  return flat_ * 2 < len(picked)


STEEP = math.cos(math.radians(40))


def cut_along(bm, test, picked=None, most=40000, fine=100):
  """Cuts the faces where test(place, normal) changes from yes to no, on round parts only. Gives back all faces with their answer.
  An edge between two faces of the same rounding is where a border would look like stairs; flat sides and hard edges stay whole."""
  bm.normal_update()
  bm.faces.ensure_lookup_table()
  if picked is None:
    picked = [test(f.calc_center_median(), f.normal) for f in bm.faces]
  answer = dict(zip(bm.faces, picked))
  if not len(bm.verts):
    return []
  size = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
  goal, long_, room = size / fine, size * 0.3, min(most, max(0, 200000 - len(bm.faces)))
  normals = {}

  def normal(f, v):
    """The smooth direction at a corner: only faces that go on round from this one count."""
    n = normals.get(v)
    if n is None:
      n = v.normal.copy()
      n = normals[v] = n if n.length > 0.5 and all(g.normal.dot(n) > STEEP for g in v.link_faces) else False
    if n:
      return n
    n = Vector()
    for g in v.link_faces:
      if g.normal.dot(f.normal) > STEEP:
        n += g.normal
    return n.normalized() if n.length > 1e-9 else f.normal

  def soft(e):
    fs = e.link_faces
    return len(fs) == 2 and e.smooth and fs[0].normal.dot(fs[1].normal) > STEEP

  def may(f):
    return f.smooth and max(e.calc_length() for e in f.edges) < long_

  signs = {}

  def sign(f, v):
    n = normal(f, v)
    if normals[v]:
      if v not in signs:
        signs[v] = test(v.co, n)
      return signs[v]
    return test(v.co, n)

  def border(seeds):
    """The faces that the line runs through, followed from face to face."""
    todo, seen, out = list(seeds), set(seeds), []
    while todo:
      f = todo.pop()
      if not f.is_valid or not may(f):
        continue
      at = {v: sign(f, v) for v in f.verts}
      if len(set(at.values())) < 2:
        continue
      out.append(f)
      for e in f.edges:
        if at[e.verts[0]] != at[e.verts[1]] and soft(e):
          for g in e.link_faces:
            if g not in seen:
              seen.add(g)
              todo.append(g)
    return out

  def bow(a, b, na, nb, t):
    """A place on the round line from a to b, not on the straight one, so that light does not show the new points."""
    d = b - a
    return a + d * t + (nb * d.dot(nb) - na * d.dot(na)) * (0.5 * t * (1 - t))

  def split(e, t, a, f):
    b = e.other_vert(a)
    na, nb = normal(f, a), normal(f, b)
    round_ = soft(e)
    p = bow(a.co, b.co, na, nb, t) if round_ else a.co.lerp(b.co, t)
    v = bmesh.utils.edge_split(e, a, t)[1]
    v.co = p
    if round_:
      normals[v] = (na * (1 - t) + nb * t).normalized()
    return v

  seeds = set()
  for e in bm.edges:
    if soft(e) and answer[e.link_faces[0]] != answer[e.link_faces[1]]:
      seeds.update(e.link_faces)
  if not seeds:
    return list(answer.items())
  touched = set()

  def inherit(old, new):
    for f in new:
      answer[f] = answer.get(old, False)
      touched.add(f)

  def ear(vs, i):
    """How good the triangle at corner i is: 0 is a line, and so is one that leaves only a line behind."""
    def good(a, b, c):
      return (b.co - a.co).cross(c.co - a.co).length / max((b.co - a.co).length_squared, (c.co - b.co).length_squared, (a.co - c.co).length_squared, 1e-20)
    n = len(vs)
    q = good(vs[i - 1], vs[i], vs[(i + 1) % n])
    return min(q, good(vs[(i + 1) % n], vs[(i + 2) % n], vs[i - 1])) if n == 4 else q

  def triangles(faces):
    # By hand: the ready-made operation looks at the whole mesh each time and does not say what came from which face.
    for f in faces:
      if not f.is_valid:
        continue
      while len(f.verts) > 3:
        vs = f.verts[:]
        i = max(range(len(vs)), key=lambda j: ear(vs, j) if bm.edges.get((vs[j - 1], vs[(j + 1) % len(vs)])) is None else -1)
        made = bmesh.utils.face_split(f, vs[i - 1], vs[(i + 1) % len(vs)])
        if not made or made[0] is None:
          break
        g = made[0]
        inherit(f, [g])
        touched.add(f)
        if len(g.verts) > len(f.verts):
          f = g

  for level in range(5):
    line = border(seeds)
    if not line:
      break
    around = {g for f in line for v in f.verts for g in v.link_faces}
    big = [f for f in line if max(e.calc_length() for e in f.edges) > goal]
    if level == 4 or len(big) * 20 < len(line) or len(big) * 6 > room:
      break
    count = len(bm.faces)
    corners = {v for f in line for v in f.verts}
    triangles(line)
    inner = {f for v in corners if v.is_valid for f in v.link_faces if len(f.verts) == 3 and may(f)}
    work = [f for f in inner if len({sign(f, v) for v in f.verts}) > 1]
    edges = {}
    for f in work:
      for e in f.edges:
        edges.setdefault(e, f)
    # The places are worked out from the old points before any edge is cut.
    beside = {g for e in edges for g in e.link_faces}
    mids = {split(e, 0.5, e.verts[0], f) for e, f in list(edges.items())}
    for f in beside:
      if not f.is_valid:
        continue
      new = [v for v in f.verts if v in mids]
      if len(new) == 3 and len(f.verts) == 6:
        face = f
        for a, b in ((0, 1), (1, 2), (2, 0)):
          if new[a] in face.verts and new[b] in face.verts and bm.edges.get((new[a], new[b])) is None:
            g = bmesh.utils.face_split(face, new[a], new[b])[0]
            inherit(face, [g])
            touched.add(face)
            # The middle one goes on being split: it holds all three.
            if all(v in g.verts for v in new):
              face = g
      else:
        touched.add(f)
        triangles([f])
    for v in mids:
      around.update(v.link_faces)
    bm.normal_update()
    room -= len(bm.faces) - count
    seeds = {f for f in around if f.is_valid} | {f for v in mids for f in v.link_faces}
  line = border(seeds)
  if len(line) * 3 < room:
    corners = {v for f in line for v in f.verts}
    triangles(line)
    work = [f for f in {f for v in corners for f in v.link_faces} if len(f.verts) == 3 and may(f)]
    cuts, zero = {}, set()
    for f in work:
      at = {v: sign(f, v) for v in f.verts}
      for e in f.edges:
        a, b = e.verts
        if at[a] == at[b] or e in cuts:
          continue
        na, nb, lo, hi = normal(f, a), normal(f, b), 0.0, 1.0
        for _ in range(12):
          t = (lo + hi) / 2
          if test(bow(a.co, b.co, na, nb, t) if soft(e) else a.co.lerp(b.co, t), (na * (1 - t) + nb * t).normalized()) == at[a]:
            lo = t
          else:
            hi = t
        t = (lo + hi) / 2
        if t < 0.04 or t > 0.96:
          zero.add(a if t < 0.5 else b)
        else:
          cuts[e] = (t, a, f)
    beside = {g for e in cuts for g in e.link_faces}
    for e, (t, a, f) in cuts.items():
      zero.add(split(e, t, a, f))
    for f in beside:
      on = [l.vert for l in f.loops if l.vert in zero]
      touched.add(f)
      for a, b in [(a, b) for i, a in enumerate(on) for b in on[i + 1:]]:
        if bm.edges.get((a, b)) is None:
          inherit(f, [bmesh.utils.face_split(f, a, b)[0]])
          break
    bm.normal_update()
  for f in touched | set(line):
    if f.is_valid:
      f.smooth = True
      n = Vector()
      for v in f.verts:
        n += normals.get(v) or f.normal
      answer[f] = test(f.calc_center_median(), n.normalized() if n.length > 1e-9 else f.normal)
  return [(f, yes) for f, yes in answer.items() if f.is_valid]


def fit():
  """At the end: patterns get the right size, grain runs along the long side, bumps and glass know how big the things are."""
  import statistics
  uses = {}
  for o in bpy.context.scene.objects:
    if o.type != 'MESH':
      continue
    b = base.Bounds([Vector(c) for c in base._box(o)])
    for i, s in enumerate(o.material_slots):
      if s.material and 'bob_key' in s.material:
        uses.setdefault(s.material.name, []).append((o, i, b))
  for name, all_ in uses.items():
    m = bpy.data.materials[name]
    size = statistics.median([b.most for _, _, b in all_]) or 1.0
    big = max(b.most for _, _, b in all_)
    if m['bob_key'].startswith(('planks', 'brick', 'tile', 'cobble', 'gravel')):
      size = big * (0.6 if big > 3 else 1)
    p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p and 'bob_sss' in m:
      p.inputs['Subsurface Scale'].default_value = size * 0.06
    if 'bob_volume' in m:
      m.node_tree.nodes['bob density'].inputs[1].default_value = 9.0 / size
    if 'bob_scale' not in m or 'bob_fit' in m:
      continue
    _set(m, size, 'z')
    m['bob_fit'] = True
    if not m['bob_way']:
      continue
    others = {}
    for o, i, b in all_:
      way = max('xyz', key=lambda c: b.size['xyz'.index(c)])
      if way == 'z' or b.size['xyz'.index(way)] < b.size.z * 1.05:
        continue
      if way not in others:
        n = m.copy()
        n.name = f'{m.name} {way}'
        _set(n, size, way)
        others[way] = n
      if o.data.users > 1:
        o.data = o.data.copy()
      o.data.materials[i] = others[way]


def _set(m, size, way):
  n = m.node_tree.nodes['bob fit']
  s = m['bob_scale'] / size
  n.inputs['Scale'].default_value = (s, s, s)
  # Mapping turns after it scales: the long side of the thing becomes z of the pattern.
  n.inputs['Rotation'].default_value = {'z': (0, 0, 0), 'x': (0, -math.pi / 2, 0), 'y': (math.pi / 2, 0, 0)}[way]
  b = m.node_tree.nodes.get('bob bump')
  if b:
    b.inputs['Distance'].default_value = size * 0.012
