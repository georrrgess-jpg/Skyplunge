"""Animals and people from parts that melt into one skin, looking towards -y, with a skeleton if wanted. Everything about them can
be changed by a number, so that "a longer tail" is one word in the source."""
import math
import random

import bpy
from mathutils import Matrix, Vector

from . import base, combine, stage
from .base import bounds, finish, shade, tag, vec
from .materials import make, paint
from .organic import fuse
from .solids import box, capsule, cone, cushion, cylinder, lathe, loft, solid, sphere, torus, tube

V = Vector

# Numbers are shares of the height to the top of the head. body: length, radius at the chest, at the belly, at the hip; leg: length, radius
# above, below; neck: length, radius, how steep (90 is upright); head: radius; snout: length, radius at the root, at the tip;
# ears: kind, length, width; tail: kind, length, radius. Colours: main, second (belly, muzzle), third (socks, ears, tips).
KINDS = {
  'fox': dict(body=(0.66, 0.150, 0.128, 0.140), leg=(0.36, 0.062, 0.036), neck=(0.17, 0.10, 62), head=0.165, snout=(0.20, 0.090, 0.034), ears=('point', 0.215, 0.085), tail=('bush', 0.78, 0.125), colors=('#e2702a', '#fbf1e4', '#33211c'), nose='#1a1413', tip=1, socks=1, bib=1, eye=0.030),
  'wolf': dict(body=(0.74, 0.17, 0.135, 0.14), leg=(0.42, 0.066, 0.042), neck=(0.18, 0.125, 48), head=0.155, snout=(0.20, 0.092, 0.05), ears=('point', 0.15, 0.07), tail=('bush', 0.50, 0.075), colors=('#7d848c', '#e6e8ea', '#4d535b'), nose='#141416', bib=1, eye=0.022),
  'dog': dict(body=(0.64, 0.155, 0.135, 0.14), leg=(0.34, 0.066, 0.046), neck=(0.17, 0.105, 62), head=0.175, snout=(0.15, 0.098, 0.066), ears=('flop', 0.21, 0.085), tail=('up', 0.36, 0.036), colors=('#c98a4b', '#f6ead8', '#7a4a26'), nose='#17120f', bib=1, eye=0.028),
  'cat': dict(body=(0.62, 0.130, 0.128, 0.130), leg=(0.33, 0.054, 0.038), neck=(0.13, 0.09, 66), head=0.180, snout=(0.055, 0.080, 0.052), ears=('point', 0.135, 0.082), tail=('curl', 0.66, 0.034), colors=('#8c8f97', '#f3f0ea', '#5f626b'), nose='#d88a8a', bib=1, eye=0.034, iris='#9ec04a'),
  'rabbit': dict(body=(0.46, 0.135, 0.150, 0.165), leg=(0.22, 0.056, 0.042), neck=(0.13, 0.095, 60), head=0.175, snout=(0.065, 0.088, 0.056), ears=('long', 0.40, 0.060), tail=('puff', 0.10, 0.075), colors=('#b99a7c', '#f7f0e6', '#a3836a'), nose='#d98c8c', bib=1, eye=0.030),
  'bear': dict(body=(0.70, 0.215, 0.225, 0.215), leg=(0.32, 0.105, 0.080), neck=(0.13, 0.165, 40), head=0.185, snout=(0.13, 0.095, 0.062), ears=('round', 0.075, 0.065), tail=('stub', 0.06, 0.04), colors=('#7a4e30', '#b98b61', '#5d3a23'), nose='#17110e', eye=0.020),
  'pig': dict(body=(0.74, 0.215, 0.235, 0.215), leg=(0.26, 0.068, 0.050), neck=(0.08, 0.17, 25), head=0.195, snout=(0.11, 0.090, 0.075), ears=('flop', 0.12, 0.07), tail=('coil', 0.16, 0.016), colors=('#f0a9a6', '#f6c3bf', '#e08c8c'), nose='#dd8080', eye=0.020, flatnose=1),
  'horse': dict(body=(0.62, 0.130, 0.122, 0.130), leg=(0.47, 0.055, 0.027), neck=(0.33, 0.078, 58), head=0.085, snout=(0.17, 0.066, 0.047), ears=('point', 0.070, 0.030), tail=('hair', 0.42, 0.046), colors=('#8a4f2a', '#8a4f2a', '#26190f'), nose='#3a2418', socks=1, mane=1, eye=0.015, hoof='#1f1915'),
  'cow': dict(body=(0.84, 0.185, 0.205, 0.180), leg=(0.40, 0.068, 0.043), neck=(0.17, 0.115, 32), head=0.120, snout=(0.15, 0.092, 0.080), ears=('side', 0.12, 0.05), tail=('tuft', 0.46, 0.015), colors=('#f4f1ea', '#f4f1ea', '#2b2522'), nose='#e0a7a0', spots=1, horns=1, eye=0.018, hoof='#2b2421', flatnose=0),
  'sheep': dict(body=(0.62, 0.215, 0.225, 0.215), leg=(0.32, 0.045, 0.034), neck=(0.12, 0.10, 45), head=0.125, snout=(0.11, 0.078, 0.052), ears=('side', 0.13, 0.045), tail=('stub', 0.08, 0.05), colors=('#f3ede0', '#3a322e', '#3a322e'), nose='#241d1a', wool=1, eye=0.018, darkhead=1),
  'deer': dict(body=(0.54, 0.115, 0.105, 0.110), leg=(0.44, 0.045, 0.022), neck=(0.25, 0.062, 64), head=0.082, snout=(0.12, 0.054, 0.030), ears=('side', 0.12, 0.042), tail=('stub', 0.08, 0.035), colors=('#a5683a', '#f1e2cc', '#6b4426'), nose='#1c1512', antlers=1, bib=1, eye=0.017, hoof='#241c17'),
  'lion': dict(body=(0.70, 0.165, 0.140, 0.145), leg=(0.38, 0.070, 0.050), neck=(0.17, 0.12, 52), head=0.160, snout=(0.11, 0.095, 0.068), ears=('round', 0.07, 0.06), tail=('tuft', 0.62, 0.022), colors=('#d6a052', '#f1ddb8', '#7e451f'), nose='#3d2419', bigmane=1, eye=0.022),
  'elephant': dict(body=(0.72, 0.245, 0.265, 0.235), leg=(0.34, 0.100, 0.085), neck=(0.12, 0.17, 32), head=0.185, snout=(0.05, 0.11, 0.08), ears=('huge', 0.30, 0.24), tail=('tuft', 0.32, 0.016), colors=('#8f969e', '#a7adb4', '#6d747c'), nose='#8f969e', trunk=1, tusks=1, eye=0.017),
  'giraffe': dict(body=(0.36, 0.100, 0.088, 0.085), leg=(0.40, 0.038, 0.020), neck=(0.46, 0.052, 72), head=0.052, snout=(0.085, 0.040, 0.026), ears=('side', 0.055, 0.020), tail=('tuft', 0.25, 0.010), colors=('#e6b865', '#f4e3c2', '#9a5a28'), nose='#5c3b26', spots=2, eye=0.011, hoof='#3a2a1f', ossicones=1),
  'mouse': dict(body=(0.50, 0.150, 0.180, 0.185), leg=(0.16, 0.045, 0.030), neck=(0.10, 0.11, 45), head=0.185, snout=(0.14, 0.095, 0.030), ears=('round', 0.17, 0.15), tail=('thin', 0.80, 0.017), colors=('#a7a29d', '#efe9e2', '#d9a29a'), nose='#d98c8c', eye=0.028),
}
ALIAS = {'puppy': 'dog', 'kitten': 'cat', 'bunny': 'rabbit', 'hare': 'rabbit', 'pony': 'horse', 'teddy': 'bear', 'panda': 'bear', 'lamb': 'sheep', 'goat': 'deer', 'stag': 'deer', 'reindeer': 'deer', 'moose': 'deer', 'tiger': 'lion', 'bull': 'cow', 'piglet': 'pig', 'polar bear': 'bear', 'unicorn': 'horse', 'zebra': 'horse', 'rat': 'mouse'}


def animal(kind='fox', height=1.0, at=(0, 0, 0), pose='stand', colors=None, tail=1.0, ears=1.0, legs=1.0, snout=1.0, head=1.0, fat=1.0, cute=0.5, eyes=1.0, wings=1.0, detail=170, rot=None, on=0.0, seed=1):
  """An animal, looking towards -y. kind: fox wolf dog cat rabbit bear pig horse cow sheep deer lion elephant giraffe mouse, or bird owl penguin duck fish shark whale,
  or dragon t-rex brontosaurus stegosaurus triceratops, or a breed: corgi dachshund husky labrador dalmatian pug poodle.
  height is to the top of the head in units. pose: stand, sit, walk. tail, ears, legs, snout, head, fat: 1 is normal, 1.5 half as much again.
  colors: (main, belly and muzzle, socks and tips). cute 0 to 1 makes head and eyes bigger."""
  k = ALIAS.get(kind.lower(), kind.lower())
  if k in ('bird', 'owl', 'penguin', 'duck', 'chick', 'chicken', 'parrot', 'eagle'):
    return _bird(k, height, at, colors, cute, eyes, rot, on)
  if k in ('fish', 'shark', 'whale', 'dolphin', 'goldfish'):
    return _fish(k, height, at, colors, rot, eyes)
  from . import creatures
  breed = creatures.BREEDS.get(kind.lower())
  if breed:
    k = breed[0]
  k = creatures.ALIAS.get(k, k)
  if k in ('robot', 'monster'):
    return getattr(creatures, k)(height, at=at, rot=rot, on=on, **({'color': colors[0]} if colors else {}))
  if k not in KINDS and k not in creatures.KINDS:
    raise ValueError(f'animals are {", ".join([*KINDS, *creatures.KINDS, *creatures.BREEDS, "bird", "owl", "penguin", "duck", "fish", "shark", "whale"])}; build others from loft, tube and fuse')
  d = {**(KINDS.get(k) or creatures.KINDS[k]), **(breed[1] if breed else {})}
  biped = d.get('biped')
  c1, c2, c3 = (tuple(colors) + tuple(d['colors'])[len(tuple(colors)):]) if colors else d['colors']
  if kind.lower() == 'panda' and not colors:
    c1, c2, c3 = '#f4f2ee', '#f4f2ee', '#1d1c1e'
    d['socks'] = 1
  if kind.lower() == 'polar bear' and not colors:
    c1, c2, c3 = '#f3f1ea', '#fbfaf6', '#e2ded2'
  if kind.lower() == 'tiger':
    d['bigmane'] = 0
    c1, c2, c3 = colors or ('#e08a35', '#f7efe2', '#1e1916')
    d['stripes'] = 1
  if kind.lower() == 'zebra':
    c1, c2, c3 = colors or ('#f1eee8', '#f1eee8', '#1c1a1a')
    d['stripes'] = 1
  M, B, T = (make('matte plastic', c) for c in (c1, c2, c3))
  big = 1 + 0.45 * (cute - 0.5)
  hr = d['head'] * head * big
  L, rc, rb, rh = d['body'][0], d['body'][1] * fat, d['body'][2] * fat, d['body'][3] * fat
  leg, lr0, lr1 = d['leg'][0] * legs, d['leg'][1], d['leg'][2]
  nl, nr, na = d['neck'][0], d['neck'][1] * (0.5 + 0.5 * fat), math.radians(d['neck'][2])
  parts, extra, J = [], [], {}
  add = lambda o, m: parts.append(paint(o, m)) or o
  sit = pose == 'sit'
  if sit:
    chest, hip = V((0, -0.13, leg + rc * 0.55)), V((0, 0.17, rh * 1.05))
  else:
    chest, hip = V((0, -L / 2 + rc * 0.8, leg + rc * 0.62)), V((0, L / 2 - rh * 0.8, leg + rh * 0.55))
  mid = (chest + hip) / 2 + V((0, 0.0, 0.0 if sit else -0.012))
  spine = (chest - hip).normalized()
  add(loft([(*(hip - spine * rh * 0.55), rh * 0.62, rh * 0.62), (*hip, rh, rh * 1.04), (*mid, rb, rb * 1.02), (*chest, rc * 0.96, rc * 1.08), (*(chest + spine * rc * 0.5), rc * 0.66, rc * 0.74)], sides=36), M)
  neck0 = chest + V((0, -rc * 0.30, rc * 0.35))
  neck1 = neck0 + V((0, -math.cos(na), math.sin(na))) * nl
  if sit:
    neck1 = neck0 + V((0, -math.cos(na) * 0.6, math.sin(na) + 0.1)).normalized() * nl
  hc = neck1 + V((0, -hr * 0.45, hr * 0.42))
  add(capsule(neck0 + V((0, rc * 0.2, -rc * 0.2)), neck1, max(nr * 1.35, 0), nr), M)
  headmat = make('matte plastic', c2) if d.get('darkhead') else M
  add(sphere((hr, hr * 1.02, hr * 0.92), at=hc), headmat)
  sl, s0, s1 = d['snout'][0] * snout, d['snout'][1] * head * big, d['snout'][2] * head * big
  tipz = hc.z - hr * 0.34
  nose = V((0, hc.y - hr * 0.72 - sl, tipz - sl * 0.10))
  muzzle = [(0, hc.y - hr * 0.35, hc.z - hr * 0.18, s0 * 1.12, s0 * 1.0), (0, hc.y - hr * 0.80, hc.z - hr * 0.27, s0 * 0.92, s0 * 0.80), (0, nose.y + s1 * 0.7, nose.z, s1 * 1.05, s1 * 0.95)]
  add(loft(muzzle, sides=28), headmat)
  long = d['snout'][0] > 0.09
  if c2 != c1 and not d.get('darkhead'):  # cheeks and the lower half of the muzzle
    low = 0.24 if long else 0.10
    add(loft([(0, y, z - h * low - 0.002, w * 1.02, h * 0.86) for _, y, z, w, h in muzzle], sides=28), B)
    for s in (-1, 1):
      add(sphere((hr * 0.46, hr * 0.42, hr * 0.38), at=hc + V((s * hr * 0.50, -hr * 0.42, -hr * 0.46))), B)
  # ears
  kind_, el, ew = d['ears'][0], d['ears'][1] * ears * (0.7 + 0.3 * big), d['ears'][2] * (0.6 + 0.4 * ears) * big
  J['ears'] = []
  for s in (-1, 1) if kind_ != 'none' else ():
    if kind_ in ('point', 'long'):
      root = hc + V((s * hr * (0.56 if kind_ == 'point' else 0.36), hr * 0.12, hr * 0.60))
      way = V((s * (0.30 if kind_ == 'point' else 0.16), 0.10 if kind_ == 'point' else 0.22, 1)).normalized()
      tip = root + way * el
      th = ew * 0.34
      if kind_ == 'point':
        sec = [(0.0, 1.0, 1.0), (0.35, 0.84, 0.9), (0.7, 0.48, 0.7), (0.97, 0.14, 0.45)]
      else:
        sec = [(0.0, 0.62, 0.9), (0.35, 1.0, 1.0), (0.75, 0.88, 0.8), (1.0, 0.42, 0.6)]
      add(loft([(*(root + way * el * t), ew * w, th * h) for t, w, h in sec], sides=24), M if not (kind_ == 'point' and d.get('tip')) else M)
      add(loft([(*(root + way * el * (0.08 + t * 0.78) + V((0, -th * 0.62, 0))), ew * w * 0.62, th * h * 0.62) for t, w, h in sec], sides=20), make('matte plastic', '#e9a9a0') if kind_ == 'long' or k == 'cat' else B)
      if kind_ == 'point' and d.get('tip'):
        add(loft([(*(root + way * el * t), ew * w * 1.05, th * h * 1.12) for t, w, h in [(0.68, 0.52, 0.8), (0.85, 0.32, 0.62), (0.99, 0.13, 0.45)]], sides=20), T)
    elif kind_ == 'round':
      p = hc + V((s * hr * 0.70, hr * 0.10, hr * 0.66 + el * 0.2))
      add(sphere((ew, ew * 0.42, el), at=p), T if k in ('bear',) and c3 == '#1d1c1e' else M)
      add(sphere((ew * 0.62, ew * 0.30, el * 0.62), at=p + V((0, -ew * 0.22, -el * 0.04))), make('matte plastic', '#e6a59b') if k == 'mouse' else B)
      tip = p
    elif kind_ == 'huge':
      p = hc + V((s * hr * 0.82, hr * 0.30, hr * 0.15))
      add(loft([(*(p + V((s * el * t, el * 0.22 * t, -el * 0.12 * t))), 0.016 + 0.004 * (1 - t), ew * w) for t, w in ((0, 0.55), (0.35, 0.98), (0.7, 0.92), (1.0, 0.45))], sides=30), M)
      tip = p + V((s * el, 0, 0))
    else:  # hanging or standing out to the sides
      root = hc + V((s * hr * 0.76, hr * 0.12, hr * 0.42))
      down = kind_ == 'flop'
      pts = [root, root + V((s * el * (0.36 if down else 0.5), -el * 0.02, el * (0.02 if down else 0.12))), root + V((s * el * (0.44 if down else 1.0), -el * 0.10, -el * (0.80 if down else -0.02)))]
      line = base.spline([(*pts[0], ew * 0.6, ew * 0.24), (*pts[1], ew * 0.95, ew * 0.26), (*pts[2], ew * 0.5, ew * 0.2)], 6)
      ear = tube([q[:3] for q in line], [q[3] for q in line], curve=False, sides=18)
      for v in ear.data.vertices:  # flat like a leaf
        v.co.x = root.x + (v.co.x - root.x) if not down else v.co.x
      f = Matrix.Diagonal((1, 1, 1, 1))
      add(ear, T if down and k == 'dog' else M)
      tip = pts[-1]
    J['ears'].append(tip)
  # legs
  step = 0.55 if pose == 'walk' else 0
  J['legs'] = []
  for front in (True, False):
    for s in (-1, 1):
      sw = step * (1 if (s > 0) == front else -1) * leg
      top = (chest + V((s * rc * 0.60, 0.012, -rc * 0.15))) if front else (hip + V((s * rh * 0.60, -0.008, -rh * 0.05)))
      foot = V((top.x * 0.98, top.y + (0.0 if front else 0.035) + sw * 0.5, lr1 * 0.95))
      if biped and front:  # two small arms before the chest instead of legs
        a0, a1, a2 = top + V((s * rc * 0.18, -rc * 0.45, 0)), top + V((s * rc * 0.34, -rc * 0.85, -rc * 0.42)), top + V((s * rc * 0.18, -rc * 1.35, -rc * 0.40))
        add(tube([a0, a1, a2], [rc * 0.24, rc * 0.19, rc * 0.15]), M)
        for t in (-1, 1):
          extra.append(cone(rc * 0.07, rc * 0.24, at=a2 + V((t * rc * 0.08, -rc * 0.12, -rc * 0.10)), rot=(125, 0, 0), tip=0.001, sides=10, mat=make('bone', d['claws']), name='Claw'))
        J['legs'].append(('arm' + (' left' if s > 0 else ' right'), a0, a1, a2))
        continue
      if sit and not front:
        knee = V((s * (rh * 0.92 + 0.02), hip.y - 0.13, 0.155))
        foot = V((s * (rh * 0.98 + 0.03), hip.y - 0.245, lr1 * 0.92))
        add(loft([(s * rh * 0.66, hip.y + 0.055, 0.135, lr0 * 1.05, 0.105), (s * (rh * 0.78), hip.y - 0.04, 0.145, lr0 * 1.25, 0.130), (s * rh * 0.90, hip.y - 0.13, 0.12, lr0 * 1.0, 0.095)], sides=24), M)
        add(tube([knee - V((0, -0.05, 0.075)), foot + V((0, 0.05, 0))], [lr1 * 1.1, lr1 * 1.05], curve=False), T if d.get('socks') else M)
        ankle = foot
      else:
        kn = top.lerp(foot, 0.52) + V((0, (-0.012 if front else 0.0) - (0.03 * abs(sw) / max(leg, 1e-6) if sw else 0), 0))
        ankle = top.lerp(foot, 0.86) + V((0, 0.004 if front else 0.030, 0))
        if front:
          line = [(*top, lr0 * 1.05), (*kn, (lr0 + lr1) * 0.52), (*ankle, lr1), (*foot, lr1 * 1.04)]
        else:
          line = [(*(top + V((0, -0.005, 0))), lr0 * 1.5), (*(top.lerp(foot, 0.40) + V((0, -0.025, 0))), lr0 * 0.95), (*(top.lerp(foot, 0.68) + V((0, 0.038, 0))), lr1 * 1.12), (*(foot + V((0, 0.012, lr1 * 0.6))), lr1), (*foot, lr1 * 1.02)]
        add(tube([q[:3] for q in line], [q[3] for q in line]), M)
        if d.get('socks'):
          cut_ = 0.50
          pts = base.spline(line, 8)
          pts = [q for q in pts if q[2] < top.z * cut_]
          if len(pts) > 2:
            add(tube([q[:3] for q in pts], [q[3] * 1.07 for q in pts], curve=False), T)
      hoof = d.get('hoof')
      paw = make('matte plastic', hoof) if hoof else T if d.get('socks') else M
      if hoof:
        add(loft([(foot.x, foot.y - lr1 * 0.3, 0.0, lr1 * 1.35, lr1 * 1.6), (foot.x, foot.y - lr1 * 0.1, lr1 * 1.4, lr1 * 1.05, lr1 * 1.1)], caps='flat', curve=False), paw)
      else:
        add(sphere((lr1 * 1.32, lr1 * 1.75, lr1 * 0.98), at=(foot.x, foot.y - lr1 * 0.75, lr1 * 0.92)), paw)
        for t in (-1, 0, 1):
          add(sphere((lr1 * 0.46, lr1 * 0.6, lr1 * 0.6), at=(foot.x + t * lr1 * 0.74, foot.y - lr1 * 2.05 + abs(t) * lr1 * 0.22, lr1 * 0.62)), paw)
          if d.get('claws'):
            extra.append(cone(lr1 * 0.26, lr1 * 0.95, at=(foot.x + t * lr1 * 0.76, foot.y - lr1 * 2.75 + abs(t) * lr1 * 0.22, lr1 * 0.42), rot=(100, 0, 0), tip=0.001, sides=10, mat=make('bone', d['claws']), name='Claw'))
      J['legs'].append((('front' if front else 'back') + (' left' if s > 0 else ' right'), top.copy(), top.lerp(foot, 0.5), foot.copy()))
  # chest, belly
  if d.get('bib'):
    add(loft([(*(neck1 + V((0, -nr * 0.45, -nr * 0.35))), nr * 0.66, nr * 0.62), (*(neck0 + V((0, -rc * 0.42, -rc * 0.22))), rc * 0.62, rc * 0.52), (*(chest + V((0, -rc * 0.32, -rc * 0.62))), rc * 0.52, rc * 0.46)], sides=26), B)
    if not sit:
      add(loft([(0, chest.y, chest.z - rc * 0.34, rc * 0.60, rc * 0.80), (0, mid.y, mid.z - rb * 0.30, rb * 0.62, rb * 0.78), (0, hip.y - 0.02, hip.z - rh * 0.30, rh * 0.5, rh * 0.78)], sides=26), B)
    else:
      add(loft([(0, chest.y - rc * 0.38, chest.z - rc * 0.5, rc * 0.58, rc * 0.60), (0, mid.y - rb * 0.42, mid.z - 0.03, rb * 0.62, rb * 0.60)], sides=26), B)
  # tail
  tk, tl, tr = d['tail'][0], d['tail'][1] * tail, d['tail'][2]
  root = hip - spine * rh * 0.92 + V((0, 0, rh * (0.42 if not sit else -0.15)))
  J['tail'] = [root]
  def tailed(points, radii, m=M, t_=None, from_=0.72):
    rows = base.spline([(*p, r) for p, r in zip(points, radii)], 10)
    add(tube([q[:3] for q in rows], [q[3] for q in rows], curve=False, sides=26), m)
    if t_:
      end = rows[int(len(rows) * from_):]
      add(tube([q[:3] for q in end], [q[3] * 1.045 + 0.001 for q in end], curve=False, sides=26), t_)
    J['tail'] += [V(p) for p in points[1:]]
  if tk == 'bush':
    if sit:
      z = tr * 0.92
      a = [root + V((0, 0.0, 0)), V((0.10, root.y + 0.13, z)), V((0.10 + tl * 0.26, root.y + 0.02, z)), V((0.09 + tl * 0.34, root.y - tl * 0.26, z)), V((0.03 + tl * 0.28, root.y - tl * 0.52, z * 0.75))]
    else:
      a = [root, root + V((0, tl * 0.24, 0.0)), root + V((0, tl * 0.52, tl * 0.10)), root + V((0, tl * 0.78, tl * 0.28)), root + V((0, tl * 0.92, tl * 0.52))]
    tailed(a, [tr * 0.34, tr * 0.72, tr * 1.0, tr * 0.86, tr * 0.16], t_=B if d.get('tip') else None)
  elif tk == 'thick':  # goes over from the body and thins out all the way
    low = tr * 0.55
    if sit:
      a = [root, V((0.02, root.y + tl * 0.18, tr * 0.8)), V((0.10 * tl, root.y + tl * 0.42, low * 0.8)), V((tl * 0.34, root.y + tl * 0.50, low * 0.5)), V((tl * 0.55, root.y + tl * 0.34, low * 0.35))]
    elif biped:
      a = [root, root + V((0, tl * 0.28, -0.02)), root + V((0.02, tl * 0.58, -0.05)), root + V((0.06, tl * 0.84, -0.02)), root + V((0.12, tl, 0.06))]
    else:
      drop = root.z
      a = [root, root + V((0, tl * 0.26, -drop * 0.22)), root + V((tl * 0.05, tl * 0.54, -drop * 0.60)), root + V((tl * 0.16, tl * 0.80, -drop * 0.78)), root + V((tl * 0.34, tl * 0.96, -drop * 0.72))]
    tailed(a, [rh * 0.66, tr * 0.95, tr * 0.66, tr * 0.40, tr * 0.09])
  elif tk in ('up', 'curl', 'thin'):
    if sit:
      z = tr * 1.05
      a = [root, V((0.05, root.y + 0.11, z)), V((0.12 + tl * 0.15, root.y + 0.04, z)), V((0.12 + tl * 0.22, root.y - tl * 0.28, z)), V((0.08 + tl * 0.16, root.y - tl * 0.48, z))]
    elif tk == 'thin':
      a = [root + V((0, 0, -rh * 0.7)), V((0.02, root.y + tl * 0.25, 0.05)), V((-0.05, root.y + tl * 0.5, 0.03)), V((0.04, root.y + tl * 0.75, 0.03)), V((0.0, root.y + tl, 0.05))]
    elif tk == 'up':
      a = [root, root + V((0, tl * 0.30, tl * 0.30)), root + V((0, tl * 0.36, tl * 0.65)), root + V((0, tl * 0.16, tl * 0.92))]
    else:
      a = [root, root + V((0, tl * 0.24, tl * 0.08)), root + V((0, tl * 0.38, tl * 0.38)), root + V((0, tl * 0.32, tl * 0.68)), root + V((0, tl * 0.44, tl * 0.88))]
    tailed(a, [tr * 1.25, tr * 1.05, tr, tr * 0.9, tr * 0.6][:len(a)])
  elif tk in ('tuft', 'hair'):
    a = [root, root + V((0, 0.055, -0.03)), root + V((0, 0.085, -tl * 0.5)), root + V((0, 0.075, -tl * 0.9))]
    if tk == 'hair':
      tailed(a, [tr * 0.5, tr * 0.8, tr * 1.1, tr * 0.25], m=T)
    else:
      tailed(a, [tr * 1.3, tr, tr * 0.9, tr * 0.9])
      add(loft([(*(a[-1] + V((0, 0, 0.02))), tr * 1.1, tr * 1.1), (*(a[-1] - V((0, 0, 0.03))), tr * 2.3, tr * 2.3), (*(a[-1] - V((0, 0, 0.10))), tr * 0.5, tr * 0.5)]), T)
  elif tk == 'puff':
    add(sphere(tr * (0.6 + 0.4 * tail), at=root + V((0, tr * 0.3, 0))), B)
  elif tk == 'coil':
    a = [root + V((0.02 * math.cos(t * 1.1), 0.012 + tl * t / 12, 0.02 * math.sin(t * 1.1))) for t in range(12)]
    add(tube(a, tr), M)
  else:
    add(sphere((tr, tr * 1.4, tr), at=root), M)
  if d.get('mane'):
    line = [hc + V((0, -hr * 0.35, hr * 0.92)), hc + V((0, hr * 0.7, hr * 0.75)), neck0.lerp(neck1, 0.55) + V((0, nr * 1.05, nr * 0.35)), neck0 + V((0, rc * 0.62, rc * 0.62))]
    for i, q in enumerate(base.spline([tuple(p) for p in line], 5)):
      s = 1 if i % 2 else -1
      add(loft([(q[0], q[1], q[2], 0.018, 0.030), (q[0] + 0.030, q[1] + 0.012, q[2] - 0.045, 0.014, 0.026), (q[0] + 0.052, q[1] + 0.015, q[2] - 0.105, 0.005, 0.010)]), T)
  if d.get('bigmane'):
    for i in range(46):
      a, ring_ = i * 2.4, (i % 3) / 2
      r = hr * (0.92 + 0.26 * ring_)
      p = hc + V((math.cos(a) * r, hr * (0.22 + 0.42 * ring_), math.sin(a) * r * 1.02 - hr * 0.08))
      out_ = V((math.cos(a), 0.62, math.sin(a) - 0.12)).normalized()
      add(loft([(*(p - out_ * hr * 0.2), hr * 0.23, hr * 0.23), (*(p + out_ * hr * 0.14), hr * 0.20, hr * 0.20), (*(p + out_ * hr * 0.46), hr * 0.045, hr * 0.045)], sides=14), T)
  if d.get('wool'):
    rnd = random.Random(seed)
    for i in range(90):
      t, a = (i + 0.5) / 90, i * 2.4
      c = (hip - spine * rh * 0.5).lerp(chest + spine * rc * 0.55, t)
      r = rc * math.sin(math.pi * (0.16 + 0.68 * t)) ** 0.5
      add(sphere(rc * rnd.uniform(0.24, 0.34), at=c + V((math.cos(a) * r * 0.92, 0, math.sin(a) * r * 0.92)), detail=3), M)
    for i in range(9):
      a = i * 0.7
      add(sphere(hr * 0.40, at=hc + V((math.cos(a) * hr * 0.42, hr * 0.25, hr * 0.70 + math.sin(a) * hr * 0.2)), detail=3), M)
  if d.get('trunk'):
    a = [hc + V((0, -hr * 0.80, -hr * 0.20)), hc + V((0, -hr * 1.35, -hr * 0.75)), hc + V((0, -hr * 1.50, -hr * 1.75)), hc + V((0, -hr * 1.75, -hr * 2.5)), hc + V((0, -hr * 2.25, -hr * 2.55))]
    add(tube(a, [hr * 0.46, hr * 0.34, hr * 0.25, hr * 0.19, hr * 0.15]), M)
    nose = None
  body = fuse(parts, detail=detail, soft=5, blend=0.22, name=kind.title(), mat=make('skin' if k in ('pig', 'elephant') or d.get('scales') else 'fur', color='attribute', bump=0.5))
  if d.get('spots') or d.get('stripes'):
    _mark(body, base.rgb(c3), d, leg, seed)
  # what stays apart from the skin: eyes, nose, horns
  er = d['eye'] * eyes * (0.75 + 0.5 * cute) * head
  ex = hr * (0.44 if k not in ('horse', 'cow', 'deer', 'giraffe', 'rabbit', 'elephant', 'sheep') else 0.74)
  for s in (-1, 1):
    p = hc + V((s * ex, -hr * 0.9, hr * (0.14 if not d.get('trunk') else 0.05)))
    e = _eye(er, d.get('iris'))
    way = V((-s * 0.25, 1, 0)) if ex < hr * 0.6 else V((-s * 1.0, 0.75, 0))
    combine.move(e, p - way.normalized() * hr * 1.2)
    _look(e, -way.normalized())
    combine.stick(e, body, way=way, sink=er * 1.05)
    extra.append(e)
  if d.get('scales'):  # nostrils and a mouth instead of a nose
    for s in (-1, 1):
      n = sphere((s1 * 0.16, s1 * 0.10, s1 * 0.13), at=(s * s1 * 0.42, nose.y - s1 * 2.2, nose.z + s1 * 0.42), detail=2, mat=make('matte plastic', shade(c1, 0.35)), name='Nose hole')
      combine.stick(n, body, way=(0, 1, 0), sink=s1 * 0.09)
      extra.append(n)
    extra.append(_grin(body, hc, hr, nose, s1, shade(c1, 0.35)))
  elif nose is not None:
    nr_ = s1 * (0.62 if not d.get('flatnose') else 1.0)
    if d.get('flatnose'):
      n = cylinder(nr_, s1 * 0.4, axis='y', at=nose + V((0, -s1 * 0.8, 0)), mat=make('skin', d['nose']), bevel=nr_ * 0.15)
      holes = [sphere((nr_ * 0.16, nr_ * 0.1, nr_ * 0.26), at=nose + V((s * nr_ * 0.36, -s1 * 1.0, 0)), detail=2, mat='#7a3f3f') for s in (-1, 1)]
      n = combine.join(n, holes)
    else:
      n = sphere((nr_, nr_ * 0.72, nr_ * 0.66), at=nose + V((0, -s1 * 2, s1 * 0.42)), mat=make('ceramic', d['nose'], rough=0.25))
    n.name = 'Nose'
    combine.stick(n, body, way=(0, 1, 0), sink=nr_ * 0.45)
    extra.append(n)
  if d.get('horns'):
    for s in (-1, 1):
      p = hc + V((s * hr * 0.55, hr * 0.1, hr * 0.70))
      extra.append(tube([p, p + V((s * hr * 0.55, 0, hr * 0.22)), p + V((s * hr * 0.75, -hr * 0.1, hr * 0.85))], [hr * 0.15, hr * 0.12, hr * 0.02], mat='bone', name='Horn'))
  if kind.lower() == 'unicorn':
    p = hc + V((0, -hr * 0.6, hr * 0.7))
    extra.append(combine_twist(cone(hr * 0.16, hr * 1.9, sides=5, tip=0.002, mat='gold', name='Horn'), p, (-0.0, -0.45, 1)))
  if d.get('ossicones'):
    for s in (-1, 1):
      p = hc + V((s * hr * 0.35, hr * 0.1, hr * 0.8))
      extra.append(capsule(p, p + V((0, 0, hr * 0.62)), hr * 0.10, hr * 0.17, mat=make('fur', c3)))
  if d.get('antlers'):
    for s in (-1, 1):
      p = hc + V((s * hr * 0.35, hr * 0.1, hr * 0.75))
      a = [p, p + V((s * hr * 0.7, hr * 0.5, hr * 0.9)), p + V((s * hr * 1.3, hr * 0.5, hr * 2.0)), p + V((s * hr * 0.95, hr * 0.1, hr * 3.0))]
      extra.append(tube(a, [hr * 0.13, hr * 0.12, hr * 0.09, hr * 0.03], mat='bone', name='Antler'))
      for q, w in ((a[1], (0.1, -0.9, 0.7)), (a[2], (0.7, 0.3, 0.8)), (a[2], (-0.2, -0.8, 0.8))):
        extra.append(tube([q, V(q) + V((s * w[0] * hr * 0.5, w[1] * hr * 0.4, w[2] * hr * 0.5)), V(q) + V((s * w[0] * hr * 0.6, w[1] * hr * 0.6, w[2] * hr * 1.1))], [hr * 0.09, hr * 0.07, hr * 0.02], mat='bone', name='Antler'))
  if d.get('tusks'):
    for s in (-1, 1):
      p = hc + V((s * hr * 0.42, -hr * 0.72, -hr * 0.52))
      extra.append(tube([p, p + V((s * hr * 0.08, -hr * 0.5, -hr * 0.38)), p + V((s * hr * 0.05, -hr * 1.05, -hr * 0.15))], [hr * 0.10, hr * 0.085, hr * 0.02], mat='bone', name='Tusk'))
  if d.get('scales'):
    line = [hc + V((0, hr * 0.55, hr * 0.72)), neck1 + V((0, nr * 0.95, nr * 0.35)), neck0 + V((0, rc * 0.55, rc * 0.55)), *(V((0, p.y, p.z + r)) for p, r in ((chest, rc), (mid, rb), (hip, rh)))] if not sit else [hc + V((0, hr * 0.55, hr * 0.72)), neck1 + V((0, nr, nr * 0.3)), chest + V((0, rc * 0.95, rc * 0.4)), mid + V((0, rb * 0.95, rb * 0.35)), hip + V((0, rh * 0.95, rh * 0.45))]
    rows = base.spline([tuple(p) for p in line], 6) + ([tuple(p + V((0, 0, tr * (0.75 - 0.6 * i / len(J['tail']))))) for i, p in enumerate(V(q[:3]) for q in base.spline([tuple(p) for p in J['tail'][1:]], 4))] if not sit else [])
    from mathutils.bvhtree import BVHTree
    skin_ = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    back, last_ = [], None
    for i, q in enumerate(rows):
      at_, no_, _, _ = skin_.find_nearest(V(q[:3]))
      if at_ is None or (last_ and (at_ - last_).length < hr * (0.42 if d.get('crest') != 'plates' else 0.72)):
        continue
      t_, last_ = i / max(1, len(rows) - 1), at_
      back.append((at_, no_, (0.55 + 0.45 * math.sin(math.pi * min(1, t_ * 1.25 + 0.12))) if t_ < 0.75 else max(0.15, 1.6 * (1.03 - t_))))
    extra.extend(creatures.trims(d, dict(head=hc, chest=chest, nose=nose or hc), hr, back, (c1, c2, c3), wings))
  J.update(neck=neck0.lerp(neck1, 0.72), neck_r=nr * 1.12, neck_way=(neck1 - neck0).normalized(), head=hc, head_r=hr, hip=hip, chest=chest, neck0=neck0, neck1=neck1, nose=nose or hc)
  return _being(kind.title(), body, extra, J, height, at, rot, on)


def _grin(body, hc, hr, nose, s1, color):
  """A mouth line around the snout, laid onto the skin."""
  from mathutils.bvhtree import BVHTree
  skin = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
  pts, mid = [], V((0, (hc.y - hr * 0.7) * 0.55 + nose.y * 0.45, nose.z - s1 * 0.16))
  for i in range(17):
    a = math.radians(-100 + 200 * i / 16)
    way = V((math.sin(a), -math.cos(a), 0.06 * abs(math.sin(a)) ** 3))
    at = skin.ray_cast(mid + V((0, 0, hr * 0.16 * abs(math.sin(a)) ** 4)) + way * hr * 4, -way)[0]
    if at:
      pts.append(at)
  return tube(pts, hr * 0.022, mat=make('matte plastic', color), name='Mouth')


def combine_twist(o, p, way):
  o.rotation_euler = V(way).to_track_quat('Z', 'Y').to_euler()
  o.location = p + V(way).normalized() * bounds(o).size.length * 0.42
  return o


def _mark(body, dark, d, leg, seed):
  """Spots and stripes, painted into the colours of the skin."""
  from mathutils import noise
  layer = body.data.color_attributes['Col']
  for v in body.data.vertices:
    p = v.co
    if d.get('spots') == 2:
      e = noise.voronoi(p * 13, distance_metric='DISTANCE', exponent=2.5)[0]
      f = base.clamp((e[1] - e[0] - 0.13) * 14) * base.clamp((p.z - leg * 0.55) * 20)
    elif d.get('spots'):
      f = base.clamp((noise.noise(p * 4.2 + V((seed * 3.1, 0, 0))) - 0.10) * 16) * base.clamp((p.z - leg * 0.7) * 16)
    else:
      w = p.y * 34 + noise.noise(p * 6) * 3.4 + abs(p.x) * 5
      f = base.clamp((math.sin(w) - 0.25) * 4) * base.clamp((v.normal.z + 0.75) * 2.5)
    c = layer.data[v.index].color
    layer.data[v.index].color = (*(a + (b - a) * f for a, b in zip(c[:3], dark)), 1)


def _look(o, way):
  o.rotation_euler = V(way).to_track_quat('-Y', 'Z').to_euler()


def _eye(r, iris=None):
  """A dark shining eye with a spark of light; with an iris when a colour is given. It looks towards -y."""
  if iris:
    a = sphere((r, r * 0.8, r), detail=4, mat=make('eye', iris, rough=0.08))
    parts = [a, sphere((r * 0.42, r * 0.3, r * 0.78), at=(0, -r * 0.56, 0), detail=3, mat='eye')]
  else:
    parts = [sphere((r, r * 0.8, r), detail=4, mat='eye')]
  parts.append(sphere((r * 0.27, r * 0.14, r * 0.27), at=(-r * 0.32, -r * 0.70, r * 0.40), detail=2, mat=make('lamp', '#ffffff', glow=1.6, name='Spark')))
  return combine.join(parts, name='Eye')


ANCHORS = {}


def _known(being):
  """What animal, person, robot or monster has given, also by its name or as one of its parts."""
  if isinstance(being, str):
    found = [o for o in bpy.data.objects if o.get('bob_being') and (o.name.lower().startswith(being.lower()) or being.lower() in str(o.get('bob_key', '')).lower())]
    being = found[0] if found else bpy.data.objects.get(being)
  elif isinstance(being, (list, tuple)):
    being = next((_known(b) for b in being if hasattr(b, 'name')), None)
  o = being
  while o is not None and o.get('bob_key', o.name) not in ANCHORS:
    o = o.parent or next((c for c in o.children if c.get('bob_key', c.name) in ANCHORS), None) if not o.get('bob_key') else o.parent
  if o is None:
    raise ValueError(f'only what animal(), person(), robot() or monster() gives back has bones, clothes and hands; {"“" + being.name + "”" if hasattr(being, "name") else "this"} was built from pieces: take one of those four, or group() the arm around its joint and animate() that')
  return o


def _being(name, body, extra, J, height, at, rot, on):
  """Ties all together, brings it to its size and remembers where neck, head and the joints are."""
  g = combine.group(name, body, extra)
  b = bounds(g)
  top = J['head'].z + J['head_r'] * 0.92
  f = height / max(top - b.bottom, 1e-6)
  combine.resize(g, f)
  g.location = vec(at)
  if rot is not None:
    g.rotation_euler = base.euler(rot)
  if on is not None:
    g.location.z += base.level(on) - bounds(g).bottom
  scaled = {}
  for k, v in J.items():
    if k == 'neck_way':
      scaled[k] = v
    elif isinstance(v, (int, float)):
      scaled[k] = v * f
    elif isinstance(v, Vector):
      scaled[k] = v * f
    elif isinstance(v, list):
      scaled[k] = [x * f if isinstance(x, Vector) else (x[0], *(y * f for y in x[1:])) for x in v]
    else:
      scaled[k] = v
  g['bob_key'] = g.name  # it keeps this when somebody gives it another name
  ANCHORS[g.name] = dict(points=scaled, body=body, size=f)
  g['bob_being'] = True
  return g


def anchor(being, name='neck'):
  """Where something is on an animal or a person, in the world: neck, head, nose, chest, hip, left hand, right hand, tail."""
  being = _known(being)
  a = ANCHORS[being.get('bob_key', being.name)]['points']
  p = a.get(name.replace(' ', '_'), a.get(name))
  if isinstance(p, list):
    p = p[-1]
  if p is None:
    raise ValueError(f'there are {", ".join(k for k, v in a.items() if isinstance(v, (Vector, list)))}')
  return base.world(being) @ p


def wear(being, what='scarf', color='#c9281f', mat=None):
  """Dresses an animal or a person: scarf, collar, bow tie, hat, top hat, cap, beanie, party hat, crown, glasses, sunglasses, backpack, cape.
  Clothes for people: jacket, blazer, coat, cardigan, hoodie, vest, dress, skirt, apron, tie, boots."""
  from . import clothes
  being = _known(being)
  A = ANCHORS[being.get('bob_key', being.name)]
  a, body = A['points'], A['body']
  n, r, way, hc, hr = a['neck'], a['neck_r'], a['neck_way'], a['head'], a['head_r']
  person_ = 'left_hand' in a
  hat_r = a.get('hat_r', hr * 0.80)
  crown_z = a.get('hat_z', hr * 0.62)
  out = []
  piece = clothes.find(what)
  if piece:
    if not person_:
      raise ValueError(f'only a person can wear a {piece}; an animal can wear scarf, collar, bow tie, a hat, glasses, backpack, cape')
    o = clothes.dress(being, A, piece, color if color != '#c9281f' else clothes.USUAL.get(piece, color), mat)
    o.parent = being
    if A.get('rig'):
      _bind(being, o, A['rig'])
    return o
  q = way.to_track_quat('Z', 'Y')
  put = lambda o: (setattr(o, 'rotation_euler', q.to_euler()), setattr(o, 'location', n))
  k = what.lower()
  if k == 'scarf':
    m = make(mat or 'knit', color)
    t = lathe([(r * 1.28 + r * 0.30 * math.cos(x), r * 0.40 * math.sin(x)) for x in [2 * math.pi * i / 18 for i in range(19)]], mat=m, angle=180)
    put(t)
    out.append(t)
    front = V((r * 0.55, -r * 1.35, -r * 0.1))
    for dx, l, tw in ((0.0, 2.7, 0.10), (0.42, 2.0, -0.16)):
      w = r * 0.42
      e = loft([(front.x + dx * r, front.y - r * 0.12, front.z + r * 0.15, w * 0.7, r * 0.16), (front.x + dx * r + tw * r, front.y - r * 0.30, front.z - r * 0.7, w, r * 0.12), (front.x + dx * r + tw * r * 2, front.y - r * 0.18, front.z - r * l, w * 1.05, r * 0.11)], square=0.7, mat=m, caps='flat')
      e.location = n
      out.append(e)
    knot = cushion((r * 0.95, r * 0.55, r * 0.72), at=n + front + V((r * 0.2, -r * 0.10, 0)), mat=m, puff=0.6)
    out.append(knot)
  elif k == 'collar':
    t = lathe([(r * 1.10, -r * 0.16), (r * 1.20, -r * 0.16), (r * 1.20, r * 0.16), (r * 1.10, r * 0.16), (r * 1.10, -r * 0.16)], mat=make(mat or 'leather', color), angle=30)
    put(t)
    tag_ = cylinder(r * 0.22, r * 0.06, axis='y', at=n + V((0, -r * 1.28, -r * 0.42)), mat='gold')
    out += [t, tag_, torus(r * 0.09, r * 0.025, at=n + V((0, -r * 1.27, -r * 0.18)), axis='x', mat='gold')]
  elif k == 'bow tie':
    m = make(mat or 'satin', color)
    n = n + V((0, _front_gap(being, n + V((0, -r * 1.25, -r * 0.1)), r), 0))
    for s in (-1, 1):
      b = loft([(s * r * 0.10, 0, 0, r * 0.12, r * 0.16), (s * r * 0.55, 0, 0, r * 0.17, r * 0.42), (s * r * 0.95, 0, 0, r * 0.12, r * 0.46)], mat=m, square=0.4)
      b.location = n + V((0, -r * 1.25, -r * 0.1))
      out.append(b)
    out.append(cushion((r * 0.34, r * 0.34, r * 0.36), at=n + V((0, -r * 1.30, -r * 0.1)), mat=m))
  elif k in ('hat', 'top hat', 'cap', 'beanie', 'party hat', 'crown', 'santa hat', 'wizard hat', 'helmet'):
    p, R, m = hc + V((0, hr * 0.06, crown_z)), hat_r, make(mat or ('knit' if k == 'beanie' else 'gold' if k == 'crown' else 'felt'), None if k == 'crown' and color == '#c9281f' else color)
    if k == 'top hat':
      h = [lathe([(0, 0), (R * 1.35, 0), (R * 1.38, R * 0.05), (R * 0.86, R * 0.10), (R * 0.82, R * 0.7), (R * 0.92, R * 1.35), (R * 0.90, R * 1.40), (0, R * 1.40)], mat=m), cylinder(R * 0.875, R * 0.24, at=(0, 0, R * 0.22), mat='#7d1414' if color != '#7d1414' else '#1a1a1c')]
    elif k == 'hat':
      h = [lathe([(0, 0), (R * 1.55, R * 0.04), (R * 1.58, R * 0.09), (R * 0.92, R * 0.10), (R * 0.88, R * 0.55), (R * 0.66, R * 0.84), (0, R * 0.80)], curve=False, mat=m, soft=1), cylinder(R * 0.93, R * 0.18, at=(0, 0, R * 0.20), mat=shade(color, 0.45))]
    elif k in ('party hat', 'wizard hat', 'santa hat'):
      h = [cone(R * 0.92, R * 2.0, at=(0, 0, R * 1.0), tip=R * 0.02, mat=m), sphere(R * 0.20, at=(0, 0, R * 2.02), mat='white')]
      if k != 'party hat':
        h.append(torus(R * 0.95, R * 0.17, at=(0, 0, R * 0.08), mat=make('wool', '#f5f3ee') if k == 'santa hat' else m))
    elif k == 'crown':
      from .solids import plate
      pts = []
      h = [lathe([(R * 0.80, 0), (R * 0.86, 0), (R * 0.90, R * 0.42), (R * 0.84, R * 0.42), (R * 0.80, 0)], mat=m, angle=30)]
      for i in range(7):
        t = 2 * math.pi * i / 7
        h += [cone(R * 0.22, R * 0.5, at=(math.cos(t) * R * 0.88, math.sin(t) * R * 0.88, R * 0.62), sides=4, tip=0.001, mat=m), sphere(R * 0.085, at=(math.cos(t) * R * 0.88, math.sin(t) * R * 0.88, R * 0.90), mat=m, detail=3), sphere(R * 0.075, at=(math.cos(t) * R * 0.89, math.sin(t) * R * 0.89, R * 0.22), mat=make('glossy plastic', ['#c01030', '#1550c0', '#109050'][i % 3]), detail=3)]
    elif k == 'cap':
      dome = lathe([(R * 1.02, 0), (R * 1.03, R * 0.25), (R * 0.80, R * 0.68), (R * 0.4, R * 0.88), (0, R * 0.92)], curve=True, mat=m)
      brim = loft([(0, -R * 0.55, R * 0.06, R * 0.88, R * 0.05), (0, -R * 1.2, R * 0.05, R * 0.82, R * 0.045), (0, -R * 1.72, -R * 0.03, R * 0.52, R * 0.03)], mat=m)
      h = [dome, brim, sphere(R * 0.08, at=(0, 0, R * 0.92), mat=m, detail=3)]
    else:
      h = [lathe([(R * 1.03, -R * 0.10), (R * 1.06, R * 0.25), (R * 0.88, R * 0.72), (R * 0.45, R * 1.02), (0, R * 1.10)], curve=True, mat=m), torus(R * 1.02, R * 0.13, at=(0, 0, 0), squash=1.4, mat=m), sphere(R * 0.24, at=(0, 0, R * 1.22), mat=make('wool', shade(color, 1.35)))]
    g = combine.join(h, name=k.title())
    g.location = p
    g.rotation_euler.x = math.radians(-6)
    out.append(g)
  elif k in ('glasses', 'sunglasses'):
    m, z, e = make(mat or 'glossy plastic', color if color != '#c9281f' else '#17181a'), a.get('eye_z', hc.z + hr * 0.12), a.get('eye_x', hr * 0.44)
    y = hc.y - (hr * 1.10 if person_ else hr * 1.12)
    R = min(e * 0.86, hr * 0.42)
    for s in (-1, 1):
      out.append(torus(R, R * 0.10, at=(s * e, y, z), axis='y', mat=m))
      out.append(cylinder(R * 0.97, R * 0.05, at=(s * e, y, z), axis='y', bevel=0, mat=make('glossy black') if k == 'sunglasses' else make('glass')))
      out.append(tube([(s * (e + R), y, z), (s * hr * 1.02, y + hr * 0.25, z), (s * hr * 1.04, hc.y + hr * 0.15, z - hr * 0.02)], R * 0.07, sides=10, mat=m))
    out.append(tube([(-e + R, y, z), (0, y - R * 0.12, z + R * 0.18), (e - R, y, z)], R * 0.08, sides=10, mat=m))
  elif k == 'backpack':
    c, s_ = a['chest'], hr
    m = make(mat or 'canvas', color)
    w = a.get('body_w', s_ * 0.8)
    y = c.y + a.get('body_d', s_ * 0.5)
    out += [cushion((w * 1.55, w * 0.85, w * 1.9), at=(0, y + w * 0.38, c.z), puff=0.22, mat=m), cushion((w * 1.15, w * 0.42, w * 0.85), at=(0, y + w * 0.84, c.z - w * 0.4), puff=0.25, mat=make(mat or 'canvas', shade(color, 0.8)))]
    # The straps lie on the body: from behind over the shoulder and under the arm back again.
    from mathutils.bvhtree import BVHTree
    body = next((o for o in base.meshes(being) if o.get('bob_cloth') in ('jacket', 'blazer', 'coat', 'cardigan', 'hoodie', 'vest')), None) or next((o for o in base.meshes(being) if o.name.startswith(('Shirt', 'Body'))), None)
    bm = base.world(body)
    skin = BVHTree.FromPolygons([bm @ v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons]) if body else None
    up = base.world(being)
    for s in (-1, 1):
      pts, mid = [], V((s * w * 0.66, c.y, c.z + w * 0.15))
      for i in range(15):
        g = math.radians(-20 + i * 16.5)  # 0 is behind, 90 above, 180 in front
        d = V((s * 1.5 * max(0, (i - 8) / 6) ** 2, math.cos(g), math.sin(g))).normalized()
        a0, a1 = up @ (mid + d * w * 4), up @ mid
        hit = skin.ray_cast(a0, (a1 - a0).normalized())[0] if skin else None
        pts.append((up.inverted() @ hit if hit else mid + d * w * 0.8) + d * w * 0.03)
      out.append(tube([tuple(q) for q in pts], w * 0.085, mat=make(mat or 'canvas', shade(color, 0.7))))
  elif k == 'cape':
    from .solids import sheet
    h, w = n.z - (a['hip'].z * 0.35), a.get('body_w', hr) * 2.5
    o = sheet((w, h), cells=50, height=lambda x, y_: 0.035 * h * math.sin(x / w * 26) * (0.5 - y_ / h) + 0.16 * h * (0.5 - y_ / h) ** 1.4, thick=0.006 * h)
    for v in o.data.vertices:
      v.co.x *= 0.62 + 0.55 * (0.5 - v.co.y / h)
    o.data.transform(Matrix.Translation((0, a.get('body_d', hr * 0.5) * 1.06 + n.y, n.z - h / 2)) @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    out.append(finish(o, edge=0, angle=180, mat=make(mat or 'velvet', color)))
  else:
    raise ValueError('it can wear scarf, collar, bow tie, hat, top hat, cap, beanie, party hat, santa hat, wizard hat, crown, glasses, sunglasses, backpack, cape, and a person also ' + ', '.join(clothes.NAMES))
  o = combine.join(out, name=what.title())
  m = o.matrix_basis.copy()
  o.parent = being
  o.matrix_basis = m
  if A.get('rig'):
    _bind(being, o, A['rig'])
  return o


def _front_gap(being, p, r):
  """How far back a thing at p has to go to lie on the chest; 0 when it touches already or nothing is behind it."""
  up, gap = base.world(being), None
  a, b = up @ p, up @ (p + Vector((0, 1, 0)))
  for o in base.meshes(being):
    inv = base.world(o).inverted()
    ok, hit, _, _ = o.ray_cast(inv @ a, (inv @ b - inv @ a).normalized())
    if ok:
      y = (up.inverted() @ (base.world(o) @ hit) - p).y
      gap = y if gap is None else min(gap, y)
  return gap - r * 0.06 if gap and r * 0.06 < gap < r * 1.5 else 0


def _bird(k, height, at, colors, cute, eyes, rot, on):
  C = {'bird': ('#3f8fd0', '#f6efe2', '#25527c', '#f0a32e'), 'owl': ('#8a6239', '#ead7b5', '#5c3f23', '#e7a531'), 'penguin': ('#23282f', '#fbfbf8', '#23282f', '#f39a26'), 'duck': ('#f7f4ec', '#fdfcf8', '#e4ded0', '#f39a26'), 'chick': ('#f7cf3c', '#fae37c', '#e6b526', '#f08a24'),
    'chicken': ('#f3efe6', '#ffffff', '#c9b694', '#efae33'), 'parrot': ('#d2322a', '#f0c02f', '#2563c4', '#2b2b2e'), 'eagle': ('#4b3220', '#f7f3ea', '#33210f', '#f2b422')}[k]
  c = tuple(colors or ()) + C[len(tuple(colors or ())):]
  M, B, W, K = (make('matte plastic', x) for x in c[:4])
  up = k in ('owl', 'penguin', 'chick')
  parts, extra = [], []
  add = lambda o, m: parts.append(paint(o, m)) or o
  if up:  # sits upright like an egg
    add(loft([(0, 0.05, 0.05, 0.16, 0.15), (0, 0.03, 0.17, 0.255, 0.225), (0, 0.0, 0.40, 0.255, 0.225), (0, -0.01, 0.62, 0.205, 0.19)], sides=40), M)
    hc, hr = V((0, -0.03, 0.78)), 0.215
    add(sphere((hr * 1.03, hr, hr * 0.97), at=hc), M)
    add(loft([(0, -0.045, 0.11, 0.16, 0.16), (0, -0.075, 0.26, 0.205, 0.185), (0, -0.075, 0.42, 0.195, 0.178), (0, -0.07, 0.56, 0.12, 0.13)], sides=36), B)
    if k == 'penguin':
      for s in (-1, 1):
        add(sphere((0.095, 0.1, 0.105), at=hc + V((s * 0.080, -0.120, -0.01))), B)
    if k == 'owl':
      for s in (-1, 1):
        add(sphere((0.098, 0.045, 0.105), at=hc + V((s * 0.088, -0.172, 0.0))), B)
        add(loft([(s * 0.10, -0.03, hc.z + 0.14, 0.055, 0.05), (s * 0.155, -0.04, hc.z + 0.235, 0.028, 0.026), (s * 0.18, -0.045, hc.z + 0.30, 0.006, 0.006)]), W)
    for s in (-1, 1):
      add(loft([(s * 0.235, 0.02, 0.58, 0.040, 0.085), (s * 0.285, 0.04, 0.38, 0.034, 0.105), (s * 0.275, 0.06, 0.17, 0.014, 0.03)], sides=24), W)
    add(loft([(0, 0.20, 0.13, 0.08, 0.05), (0, 0.33, 0.07, 0.05, 0.022)]), W)
    bz, by, foot = -0.055, hc.y - hr, [(s * 0.105, -0.06) for s in (-1, 1)]
    beak = loft([(0, 0.05, 0, 0.045, 0.040), (0, 0.0, 0.002, 0.040, 0.034), (0, -0.075, -0.018, 0.010, 0.010)], mat=make('ceramic', c[3], rough=0.35), name='Beak')
    legs_ = 0.0
  else:
    legs_ = 0.0 if k == 'duck' else 0.16
    z = 0.20 + legs_
    add(loft([(0, 0.40, z + 0.09, 0.03, 0.02), (0, 0.24, z + 0.03, 0.115, 0.085), (0, 0.02, z, 0.195, 0.175), (0, -0.20, z + 0.045, 0.165, 0.165), (0, -0.31, z + 0.11, 0.09, 0.10)], sides=36), M)
    hc, hr = V((0, -0.30, z + (0.40 if k in ('duck', 'chicken') else 0.30))), 0.135
    add(tube([(0, -0.20, z + 0.09), (0, -0.29, z + 0.20), tuple(hc)], [0.13, 0.088, 0.095]), M)
    add(sphere((hr, hr * 1.05, hr), at=hc), B if k == 'eagle' else M)
    if k == 'eagle':
      add(tube([(0, -0.27, z + 0.17), tuple(hc)], [0.10, 0.10]), B)
    add(loft([(0, 0.08, z - 0.055, 0.12, 0.125), (0, -0.14, z - 0.02, 0.145, 0.145), (0, -0.27, z + 0.06, 0.09, 0.10)], sides=30), B)
    for s in (-1, 1):
      add(loft([(s * 0.150, -0.15, z + 0.045, 0.05, 0.095), (s * 0.195, 0.04, z + 0.045, 0.038, 0.115), (s * 0.150, 0.25, z + 0.075, 0.020, 0.055), (s * 0.095, 0.40, z + 0.10, 0.008, 0.012)], sides=26), W)
    n = 5 if k != 'duck' else 3
    for i in range(n):
      a = (i - (n - 1) / 2) * 0.20
      add(loft([(0, 0.33, z + 0.075, 0.03, 0.018), (math.sin(a) * 0.16, 0.50, z + (0.12 if k != 'chicken' else 0.26), 0.035, 0.014), (math.sin(a) * 0.24, 0.62, z + (0.14 if k != 'chicken' else 0.34), 0.012, 0.006)]), W)
    if k == 'chicken':
      for i in range(4):
        add(sphere((0.018, 0.045, 0.05), at=hc + V((0, -0.07 + i * 0.05, hr * (1.02 - 0.06 * abs(i - 1.5))))), make('matte plastic', '#d02a22'))
      add(sphere((0.022, 0.03, 0.05), at=hc + V((0, -0.125, -0.12))), make('matte plastic', '#d02a22'))
    bz, by, foot = -0.02, hc.y - hr * 1.05, [(s * 0.075, 0.0) for s in (-1, 1)]
    w = {'duck': 0.062, 'eagle': 0.04}.get(k, 0.034)
    beak = loft([(0, 0.05, 0, w * 0.9, 0.042), (0, -0.02, 0, w, 0.034 if k == 'duck' else 0.036), (0, -0.115, -0.012 if k != 'eagle' else -0.045, w * (0.95 if k == 'duck' else 0.15), 0.012)], mat=make('ceramic', c[3], rough=0.35), name='Beak')
  body = fuse(parts, detail=170, soft=5, blend=0.2, name=k.title(), mat=make('feathers', color='attribute'))
  beak.location = (0, by - 0.4, hc.z + bz)
  combine.stick(beak, body, way=(0, 1, 0), sink=0.05)
  extra.append(beak)
  for s in (-1, 1):
    big = k == 'owl'
    e = _eye((0.056 if big else 0.030 if up else 0.022) * eyes * (0.7 + 0.6 * cute), '#f0b030' if big else None)
    way = V((-s * 0.12, 1, 0)) if up else V((-s, 0.55, 0))
    p = hc + V((s * (0.088 if up else hr * 0.55), 0, 0.012 if up else hr * 0.28)) - way.normalized() * 0.5
    combine.move(e, p)
    _look(e, -way.normalized())
    combine.stick(e, body, way=way, sink=0.024 if big else 0.014)
    extra.append(e)
  F = make('matte plastic', c[3])
  for x, y in foot:
    if legs_:
      extra.append(tube([(x, y + 0.02, z - 0.10), (x, y + 0.03, 0.10), (x, y, 0.015)], [0.018, 0.013, 0.013], sides=12, mat=F))
    if k != 'duck' or True:
      for a in (-26, 0, 26):
        t = math.radians(a)
        extra.append(loft([(x, y, 0.014, 0.017, 0.014), (x + math.sin(t) * 0.06, y - 0.06 * math.cos(t), 0.013, 0.018, 0.012), (x + math.sin(t) * 0.115, y - math.cos(t) * 0.115, 0.010, 0.013, 0.009)], mat=F, name='Foot'))
  n0, n1 = V((0, hc.y * 0.6, hc.z - hr * 1.0)), hc
  J = dict(neck=V((0, hc.y * (0.75 if not up else 0.3), hc.z - hr * (0.92 if not up else 0.86))), neck_r=0.088 if not up else 0.185, neck_way=V((0, -0.25 if not up else -0.03, 1)).normalized(), head=hc, head_r=hr, hip=V((0, 0.1, 0.2)), chest=V((0, 0, 0.4)), neck0=n0, neck1=n1, nose=V((0, by, hc.z)), legs=[], tail=[V((0, 0.3, 0.2))], ears=[])
  return _being(k.title(), body, extra, J, height, at, rot, on)


def _fish(k, length, at, colors, rot, eyes):
  """It swims towards -y; `height` is its length here."""
  C = {'fish': ('#f07c22', '#f9e6cf', '#fbfaf5'), 'goldfish': ('#ee8a1e', '#f7c768', '#f39a3a'), 'shark': ('#6f7d8a', '#eef1f2', '#5b6873'), 'whale': ('#34506f', '#e6ecef', '#2b435e'), 'dolphin': ('#6d8aa5', '#e9eef1', '#5a758f')}[k]
  c = tuple(colors or ()) + C[len(tuple(colors or ())):]
  M, B, F = (make('matte plastic', x) for x in c[:3])
  tall, wide = {'fish': (0.24, 0.10), 'goldfish': (0.24, 0.15), 'shark': (0.125, 0.115), 'whale': (0.19, 0.20), 'dolphin': (0.125, 0.115)}[k]
  parts = []
  add = lambda o, m: parts.append(paint(o, m)) or o
  small = k in ('fish', 'goldfish')
  sec = [(-0.47, 0.22, 0.22), (-0.36, 0.72, 0.72), (-0.16, 1.0, 1.0), (0.10, 0.88, 0.86), (0.28, 0.46, 0.50), (0.40, 0.18, 0.26 if small else 0.20)]
  add(loft([(0, y, 0, wide * w, tall * h) for y, w, h in sec], sides=40), M)
  add(loft([(0, y, -tall * h * 0.30, wide * w * 0.90, tall * h * 0.735) for y, w, h in sec[:-1]], sides=36), B)
  fin = lambda pts, m=F, w=0.014: add(loft([(*p, w, h) for *p, h in pts], sides=16), m)
  def blade(root0, root1, tip0, tip1, thick=0.012):
    vs = [V(p) for p in (root0, root1, tip1, tip0)]
    n = (vs[1] - vs[0]).cross(vs[3] - vs[0]).normalized() * thick
    rows, N = [], 8
    P = []
    for s in (-1, 1):
      for i in range(N + 1):
        for j in range(N + 1):
          u, v = i / N, j / N
          p = vs[0].lerp(vs[1], u).lerp(vs[3].lerp(vs[2], u), v)
          P.append(p + n * s * (0.15 + math.sin(math.pi * u) ** 0.6) * (1 - 0.72 * v))
    q, f, m2 = N + 1, [], (N + 1) ** 2
    for i in range(N):
      for j in range(N):
        a = i * q + j
        f += [(a, a + 1, a + q + 1, a + q), (m2 + a, m2 + a + q, m2 + a + q + 1, m2 + a + 1)]
    for i in range(N):
      f += [(i, m2 + i, m2 + i + 1, i + 1), (N * q + i, N * q + i + 1, m2 + N * q + i + 1, m2 + N * q + i), (i * q, (i + 1) * q, m2 + (i + 1) * q, m2 + i * q), (i * q + N, m2 + i * q + N, m2 + (i + 1) * q + N, (i + 1) * q + N)]
    add(solid('Fin', P, f), F)
  if k in ('whale', 'dolphin'):
    for s in (-1, 1):
      blade((0, 0.36, 0.0), (0, 0.45, 0.0), (s * 0.20, 0.52, 0.03), (s * 0.17, 0.58, 0.03))
  else:
    blade((0, 0.34, 0.02), (0, 0.42, 0.0), (0, 0.50, 0.21 if small else 0.23), (0, 0.60, 0.20 if small else 0.27))
    blade((0, 0.34, -0.02), (0, 0.42, 0.0), (0, 0.50, -0.20 if small else -0.13), (0, 0.58, -0.19 if small else -0.16))
  if k != 'whale':
    blade((0, -0.12 if small else -0.06, tall * 0.92), (0, 0.18 if small else 0.10, tall * 0.70), (0, 0.06, tall + (0.12 if small else 0.15)), (0, 0.24 if small else 0.13, tall + (0.05 if small else 0.14)))
  for s in (-1, 1):
    blade((s * wide * 0.85, -0.18, -tall * 0.35), (s * wide * 0.85, -0.07, -tall * 0.35), (s * (wide + (0.10 if small else 0.22)), -0.04 if small else 0.0, -tall * 0.75), (s * (wide + (0.08 if small else 0.20)), 0.04 if small else 0.07, -tall * 0.75))
  body = fuse(parts, detail=190, soft=4, blend=0.18, name=k.title(), mat=make('scales' if small else 'skin', color='attribute', rough=0.35, bump=0.3))
  if k == 'fish':  # white bands with dark edges
    layer = body.data.color_attributes['Col']
    w, b = base.rgb('#fbfaf5'), base.rgb('#1c1715')
    for v in body.data.vertices:
      for y0, hw in ((-0.25, 0.034), (0.02, 0.042), (0.31, 0.024)):
        d = abs(v.co.y - y0 - 0.25 * v.co.z ** 2) - hw
        if d < 0.011:
          layer.data[v.index].color = (*(w if d < 0 else b), 1)
  extra, hr = [], tall
  for s in (-1, 1):
    r = {'fish': 0.032, 'goldfish': 0.036, 'whale': 0.013, 'shark': 0.014}.get(k, 0.014) * eyes
    e = _eye(r, '#f6f4ee' if small else None)
    way = V((-s, 0.25, 0)).normalized()
    combine.move(e, V((0, -0.345, tall * 0.18)) - way * 0.5)
    _look(e, -way)
    combine.stick(e, body, way=way, sink=r * 0.62)
    extra.append(e)
  mouth_z = -tall * 0.22
  J = dict(neck=V((0, -0.2, 0)), neck_r=wide, neck_way=V((0, -1, 0)), head=V((0, -0.35, 0)), head_r=tall * 0.7, hip=V((0, 0.3, 0)), chest=V((0, -0.1, 0)), neck0=V((0, -0.1, 0)), neck1=V((0, -0.3, 0)), nose=V((0, -0.48, 0)), legs=[], tail=[V((0, 0.35, 0)), V((0, 0.55, 0))], ears=[])
  g = combine.group(k.title(), body, extra)
  f = length / bounds(g).size.y
  combine.resize(g, f)
  g.location = vec(at)
  if rot is not None:
    g.rotation_euler = base.euler(rot)
  g['bob_key'] = g.name  # it keeps this when somebody gives it another name
  ANCHORS[g.name] = dict(points={a: (b * f if isinstance(b, (Vector, float)) and a != 'neck_way' else [x * f for x in b] if isinstance(b, list) else b) for a, b in J.items()}, body=body, size=f)
  g['bob_being'] = True
  return g


HAIR = ('short', 'long', 'bun', 'curly', 'spiky', 'ponytail', 'bob', 'bald')


def person(height=1.7, at=(0, 0, 0), style='cartoon', skin='#e8b48f', hair='short', hair_color='#3a2519', shirt='#2f7fb8', trousers='#33415c', shoes='#f2f0ea', pose='stand', sleeves='long', smile=1.0, beard=False, skirt=None, rot=None, on=0.0, eyes=1.0, detail=190):
  """A figure, looking towards -y. style: cartoon (big head), chibi (very big head), normal. hair: short long bun curly spiky ponytail bob bald.
  pose: stand, wave, walk, hips (hands on hips), arms up, point, sit. skirt: a colour; sleeves: long, short."""
  hh = {'cartoon': 0.245, 'chibi': 0.40, 'normal': 0.150}.get(style, 0.245)  # height of the head
  hr = hh / 2
  body_h = 1 - hh * 0.94
  hipz, shz = body_h * (0.50 if style != 'chibi' else 0.40), body_h * 0.905
  sw = {'cartoon': 0.120, 'chibi': 0.118, 'normal': 0.118}.get(style, 0.120)  # half the width of the shoulders
  S, H, P, F = make('skin', skin), make('matte plastic', shirt), make('matte plastic', trousers), make('matte plastic', shoes)
  thick = 1.0 if style == 'normal' else 1.18
  hc = V((0, -0.004, body_h + hr * 0.90))
  extra, J = [], {}
  # face and neck
  headp = [paint(sphere((hr * 0.88, hr * 0.90, hr * 0.98), at=hc + V((0, 0, hr * 0.06))), S), paint(sphere((hr * 0.80, hr * 0.80, hr * 0.62), at=hc + V((0, -hr * 0.06, -hr * 0.42))), S)]
  headp.append(paint(capsule((0, 0.008, shz - 0.015), (0, 0.0, hc.z - hr * 0.5), 0.036 * thick, 0.034 * thick), S))
  for s in (-1, 1):
    headp.append(paint(sphere((hr * 0.13, hr * 0.17, hr * 0.23), at=hc + V((s * hr * 0.90, hr * 0.06, -hr * 0.10))), S))
  headp.append(paint(sphere((hr * 0.105, hr * 0.15, hr * 0.10), at=hc + V((0, -hr * 0.93, -hr * 0.16))), make('skin', shade(skin, 0.94, 1.1))))
  head = fuse(headp, detail=110, soft=5, blend=0.9, name='Head', mat=make('skin', color='attribute'))
  # A breath of red on the cheeks: only colour, as a bump there looks like a swelling.
  red, col = base.rgb(shade(skin, 0.95, 1.5)), head.data.color_attributes['Col'].data
  for i, v in enumerate(head.data.vertices):
    q = v.co - hc
    if q.y < -hr * 0.3:
      k = 0.75 * math.exp(-(((abs(q.x) - hr * 0.47) / (hr * 0.17)) ** 2 + ((q.z + hr * 0.33) / (hr * 0.12)) ** 2))
      if k > 0.02:
        col[i].color = [*(x + (y - x) * k for x, y in zip(col[i].color[:3], red)), 1]
  # torso with sleeves
  top = [paint(loft([(0, 0, hipz - 0.012, sw * 0.80 * thick, 0.066 * thick), (0, 0.002, (hipz + shz) / 2, sw * 0.80 * thick, 0.064 * thick), (0, 0.0, shz - 0.055, sw * 0.96, 0.068 * thick), (0, 0.004, shz - 0.012, sw * 0.66, 0.050 * thick)], sides=40, square=0.15), H)]
  arm = body_h * 0.40
  hands, elbows, shoulders = {}, {}, {}
  want = {'stand': ((0.45, 0, -1), (0.12, -0.18, -1)), 'walk': None, 'hips': ((0.85, 0.12, -0.75), (-0.95, -0.35, -0.55)), 'arms up': ((0.75, 0, 0.75), (0.15, -0.08, 1)), 'sit': ((0.30, -0.25, -0.9), (-0.05, -0.95, -0.25))}
  for s, side in ((1, 'left'), (-1, 'right')):
    d0, d1 = want.get(pose) or want['stand']
    if pose == 'walk':
      f = 0.55 * s
      d0, d1 = (0.28, f, -1), (0.05, f - 0.45, -0.85)
    if pose == 'wave' and side == 'right':
      d0, d1 = (0.95, -0.05, 0.15), (0.30, -0.10, 1)
    if pose == 'point' and side == 'right':
      d0, d1 = (0.75, -0.65, 0.05), (0.55, -0.85, 0.22)
    a = V((s * sw * 0.86, 0.002, shz - 0.045))
    e = a + V((s * d0[0], d0[1], d0[2])).normalized() * arm * 0.47
    h = e + V((s * d1[0], d1[1], d1[2])).normalized() * arm * 0.47
    shoulders[side], elbows[side], hands[side] = a, e, h
    r0, r1 = 0.036 * thick, 0.025 * thick
    end = h if sleeves == 'long' else e.lerp(a, 0.30)
    if sleeves == 'long':
      top.append(paint(tube([a, a.lerp(e, 0.55), e, e.lerp(h, 0.92)], [r0, r0 * 0.93, r0 * 0.80, r1 * 1.18], steps=6), H))
    else:
      top.append(paint(tube([a, end], [r0 * 1.05, r0 * 1.12], curve=False), H))
      extra.append(tube([a.lerp(e, 0.4), e, h], [r0 * 0.74, r0 * 0.70, r1 * 0.95], mat=S, name='Arm'))
    # a mitten hand with a thumb
    w = (h - e).normalized()
    hs = 0.030 * thick * (1.12 if style != 'normal' else 0.95)
    palm_ = [paint(capsule(h - w * hs * 0.4, h + w * hs * 0.95, hs * 0.86, hs * 0.76), S), paint(capsule(h + V((-s * hs * 0.2, -hs * 0.5, 0)), h + w * hs * 0.65 + V((-s * hs * 0.45, -hs * 1.0, hs * 0.1)), hs * 0.34, hs * 0.28), S)]
    extra.append(fuse(palm_, detail=44, soft=4, name=f'Hand {side}', mat=make('skin', skin), keep_colors=False))
  torso = fuse(top, detail=130, soft=6, blend=0.1, name='Shirt', mat=make('cotton', shirt), keep_colors=False)
  # legs
  legs_, L = [], hipz
  J['legs'] = []
  for s, side in ((1, 'left'), (-1, 'right')):
    a = V((s * sw * 0.42, 0, hipz - 0.005))
    f = {'walk': (0.42 * s)}.get(pose, 0)
    k_ = a + V((s * 0.008, -0.10 * L * (1 if f else 0) - f * L * 0.25, -L * 0.47))
    b = V((s * sw * 0.47, f * L * -0.55 if f else 0.004, 0.052 if not (f < 0) else 0.085))
    if pose == 'sit':
      k_, b = a + V((s * 0.02, -L * 0.52, 0.02)), a + V((s * 0.02, -L * 0.54, -L * 0.44))
    r = 0.047 * thick
    legs_.append(paint(tube([a, a.lerp(k_, 0.5), k_, k_.lerp(b, 0.5), b], [r * 1.12, r * 1.02, r * 0.84, r * 0.78, r * 0.74], steps=5), P))
    J['legs'].append((f'leg {side}', a.copy(), k_.copy(), b.copy()))
    y = b.y
    z0 = b.z - 0.052
    sh = loft([(b.x, y + 0.032 * thick, z0 + 0.026, 0.028 * thick, 0.026), (b.x, y - 0.005, z0 + 0.030, 0.031 * thick, 0.030), (b.x, y - 0.045 * thick, z0 + 0.023, 0.034 * thick, 0.023), (b.x, y - 0.078 * thick, z0 + 0.018, 0.027 * thick, 0.018)], mat=F, name=f'Shoe {side}', square=0.15)
    for v in sh.data.vertices:
      v.co.z = max(v.co.z, z0 + 0.003)
    so = loft([(b.x, y + 0.036 * thick, z0 + 0.006, 0.030 * thick, 0.007), (b.x, y - 0.045 * thick, z0 + 0.006, 0.036 * thick, 0.007), (b.x, y - 0.084 * thick, z0 + 0.006, 0.028 * thick, 0.007)], mat=make('rubber', shade(shoes, 0.55) if shoes != '#f2f0ea' else '#c9c5bc'), square=0.5, name='Sole')
    extra += [sh, so]
  legs_.append(paint(loft([(0, 0, hipz - 0.045, sw * 0.62 * thick, 0.055 * thick), (0, 0.001, hipz, sw * 0.80 * thick, 0.064 * thick), (0, 0.002, hipz + 0.024, sw * 0.78 * thick, 0.062 * thick)], sides=36), P))
  pants = fuse(legs_, detail=130, soft=6, name='Trousers', mat=make('denim' if trousers == '#33415c' else 'cotton', trousers), keep_colors=False)
  if skirt:
    sk = lathe([(sw * 0.72 * thick, hipz + 0.03), (sw * 0.95 * thick, hipz - 0.05), (sw * 1.45 * thick, hipz - L * 0.45), (sw * 1.42 * thick, hipz - L * 0.45), (sw * 0.90 * thick, hipz - 0.05), (sw * 0.68 * thick, hipz + 0.03)], mat=make('cotton', skirt), name='Skirt')
    for v in sk.data.vertices:
      a = math.atan2(v.co.y, v.co.x)
      t = base.clamp((hipz - v.co.z) / (L * 0.45))
      v.co.xy *= 1 + 0.055 * t * math.sin(a * 14)
      v.co.y *= 0.82 + 0.1 * t
    extra.append(sk)
  # face
  ez, ex = hc.z + hr * 0.02, hr * 0.355
  for s in (-1, 1):
    r = hr * (0.115 if style != 'normal' else 0.085) * eyes
    if style == 'normal':
      e = combine.join(sphere((r * 1.5, r, r), detail=3, mat='ceramic'), sphere((r * 0.72, r * 0.4, r * 0.72), at=(0, -r * 0.75, 0), detail=3, mat='eye'), name='Eye')
    else:
      e = _eye(r)
      e.data.transform(Matrix.Diagonal((0.86, 0.8, 1.25, 1)))
    combine.move(e, V((s * ex, hc.y - hr * 2, ez)))
    combine.stick(e, head, way=(0, 1, 0), sink=r * 0.55)
    extra.append(e)
    bz = ez + hr * 0.28
    br = tube([(s * ex - hr * 0.13, 0, bz - 0.0 * hr), (s * ex, 0, bz + hr * 0.045), (s * ex + hr * 0.13, 0, bz - hr * 0.01)], [hr * 0.022, hr * 0.032, hr * 0.018], sides=10, mat=make('matte plastic', hair_color if hair != 'bald' else '#4a3020'), name='Brow')
    br.location.y = hc.y - hr * 2
    combine.stick(br, head, way=(0, 1, 0), sink=hr * 0.03)
    extra.append(br)
  mz = hc.z - hr * 0.44
  m = tube([(-hr * 0.19, 0, mz + hr * 0.055 * smile), (0, -hr * 0.03, mz - hr * 0.06 * smile), (hr * 0.19, 0, mz + hr * 0.055 * smile)], [hr * 0.016, hr * 0.030, hr * 0.016], sides=10, mat=make('matte plastic', '#7a2b28'), name='Mouth')
  m.location.y = hc.y - hr * 2
  combine.stick(m, head, way=(0, 1, 0), sink=hr * 0.028)
  extra.append(m)
  extra += _hair(hair, hair_color, hc, hr, shz, head, beard)
  J.update(neck=V((0, 0.002, shz + 0.016)), neck_r=0.050 * thick, neck_way=V((0, 0, 1)), head=hc, head_r=hr * 0.95, hat_r=hr * 0.98, hat_z=hr * 0.42, hip=V((0, 0, hipz)), chest=V((0, 0, (hipz + shz) / 2 + 0.03)), neck0=V((0, 0, shz - 0.02)), neck1=V((0, 0, body_h)), nose=hc + V((0, -hr, 0)),
    left_hand=hands['left'], right_hand=hands['right'], arms=[(f'arm {s}', shoulders[s], elbows[s], hands[s]) for s in ('left', 'right')], tail=[V((0, 0, hipz))], ears=[], eye_z=ez, eye_x=ex, body_w=sw * 0.9, body_d=0.068 * thick)
  g = _being('Person', torso, [head, pants, *extra], J, height, at, rot, on)
  return g


def _hair(kind, color, hc, hr, shz, head, beard):
  """A cap of hair that follows the skull, with a fringe, and what belongs to the cut."""
  out = []
  if kind not in HAIR:
    raise ValueError(f'hair is one of {", ".join(HAIR)}')
  M = make('matte plastic', color)
  c = hc + V((0, hr * 0.07, hr * 0.08))
  if kind != 'bald':
    parts = []
    cap = sphere((hr * 0.99, hr * 0.99, hr * 1.04), at=c, detail=5)
    base.apply(cap)
    # what lies over the face is pushed back into the head
    line = {'bob': -0.50, 'long': -0.45}.get(kind, -0.12)
    for v in cap.data.vertices:
      p = v.co / hr
      front = base.clamp((-p.y - 0.18) * 3.0)
      low = 0.44 + 0.10 * math.sin(p.x * 3.0 + 0.6) if front > 0 else line
      edge = low * front + line * (1 - front)
      if p.z < edge:
        v.co *= max(0.74, 1 - (edge - p.z) * 1.9)
    cap.data.update()
    parts.append(cap)
    if kind in ('short', 'spiky'):
      for i in range(9 if kind == 'short' else 26):
        if kind == 'short':
          a = -0.85 + i * 0.21
          p = c + V((math.sin(a) * hr * 0.70, -hr * 0.70 + abs(a) * hr * 0.12, hr * (0.60 + 0.07 * math.cos(a * 2))))
          parts.append(loft([(*(p + V((0, hr * 0.36, hr * 0.22))), hr * 0.17, hr * 0.14), (*(p + V((0, 0, hr * 0.08))), hr * 0.18, hr * 0.13), (*(p + V((hr * 0.10, -hr * 0.16, -hr * 0.10))), hr * 0.06, hr * 0.05)], sides=14))
        else:
          a, u = i * 2.4, 1 - i / 26 * 0.85
          d = V((math.cos(a) * math.sqrt(1 - u * u * 0.9), math.sin(a) * math.sqrt(1 - u * u * 0.9) + 0.15, u)).normalized()
          if d.y < -0.55 and d.z < 0.55:
            continue
          parts.append(cone(hr * 0.22, hr * 0.62, tip=0.001, sides=14, bevel=0))
          parts[-1].rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
          parts[-1].location = c + d * hr * 1.08
    if kind in ('long', 'ponytail', 'bun', 'bob'):
      for s in (-1, 1):  # parted strands beside the face
        low = {'long': shz - 0.06, 'bob': hc.z - hr * 0.95}.get(kind, hc.z + hr * 0.05)
        parts.append(loft([(s * hr * 0.12, c.y - hr * 0.80, hc.z + hr * 0.86, hr * 0.16, hr * 0.12), (s * hr * 0.58, c.y - hr * 0.72, hc.z + hr * 0.52, hr * 0.17, hr * 0.13), (s * hr * 0.90, c.y - hr * 0.30, hc.z + hr * 0.0, hr * 0.13, hr * 0.22)] + ([(s * hr * 0.94, c.y - hr * 0.10, (hc.z + low) / 2, hr * 0.13, hr * 0.30), (s * hr * 0.80, c.y - hr * 0.02, low, hr * 0.09, hr * 0.22)] if kind in ('long', 'bob') else []), sides=18))
    if kind in ('long', 'bob'):
      low = shz - 0.09 if kind == 'long' else hc.z - hr * 0.98
      parts.append(loft([(0, c.y + hr * 0.30, hc.z + hr * 0.3, hr * 0.90, hr * 0.62), (0, c.y + hr * 0.42, (hc.z + low) / 2, hr * 0.92, hr * 0.46), (0, c.y + hr * 0.46, low, hr * 0.72, hr * 0.24)], sides=28))
    if kind == 'bun':
      parts.append(sphere(hr * 0.42, at=c + V((0, hr * 0.42, hr * 1.08))))
    if kind == 'ponytail':
      parts.append(tube([c + V((0, hr * 0.80, hr * 0.45)), c + V((0, hr * 1.35, hr * 0.42)), c + V((0, hr * 1.50, -hr * 0.4)), c + V((0, hr * 1.30, -hr * 1.35))], [hr * 0.16, hr * 0.30, hr * 0.27, hr * 0.04]))
    if kind == 'curly':
      for i in range(75):
        u, a = 1 - i / 75 * 1.35, i * 2.4
        q = math.sqrt(max(0, 1 - u * u))
        d = V((math.cos(a) * q, math.sin(a) * q, u))
        if d.y < -0.40 and d.z < 0.62:
          continue
        parts.append(sphere(hr * 0.23, at=c + d * hr * 1.03, detail=3))
    out.append(fuse(parts, detail=100, soft=3, name='Hair', mat=make('hair', color, bump=0.6), keep_colors=False))
  if beard:
    b = loft([(0, hc.y - hr * 0.52, hc.z - hr * 0.42, hr * 0.74, hr * 0.32), (0, hc.y - hr * 0.62, hc.z - hr * 0.80, hr * 0.56, hr * 0.30), (0, hc.y - hr * 0.66, hc.z - hr * 1.12, hr * 0.24, hr * 0.18)], sides=26, mat=make('hair', color), name='Beard')
    out.append(b)
  return out


# Skeleton

def rig(being):
  """Gives an animal or a person a skeleton. Every bone can then be turned with pose() and moved with act()."""
  being = _known(being)
  A = ANCHORS[being.get('bob_key', being.name)]
  if A.get('rig'):
    return A['rig']
  a = A['points']
  B = [('root', a['hip'], a['chest'], None), ('chest', a['chest'], a['neck0'], 'root'), ('neck', a['neck0'], a['neck1'], 'chest'), ('head', a['neck1'], a['head'] + V((0, 0, a['head_r'] * 0.9)), 'neck')]
  if (a['chest'] - a['hip']).length < 1e-6:
    B[0] = ('root', a['hip'], a['hip'] + V((0, 0, a['head_r'] * 0.3)), None)
  t = a['tail']
  for i in range(len(t) - 1):
    B.append((f'tail {i + 1}', t[i], t[i + 1], f'tail {i}' if i else 'root'))
  for name, p, q, r in a['legs']:
    up = 'chest' if name.startswith('front') else 'root'
    B += [(f'{name} upper', p, q, up), (f'{name} lower', q, r, f'{name} upper')]
  for name, p, q, r in a.get('arms', []):
    B += [(f'{name} upper', p, q, 'chest'), (f'{name} lower', q, r, f'{name} upper')]
  arm = bpy.data.armatures.new('Skeleton')
  o = base.link(bpy.data.objects.new('Skeleton', arm))
  o.parent = being
  o.show_in_front = True
  arm.display_type = 'STICK'
  bpy.context.view_layer.update()
  base.activate(o)
  bpy.ops.object.mode_set(mode='EDIT')
  for name, p, q, parent in B:
    e = arm.edit_bones.new(name)
    e.head, e.tail = p, q if (V(q) - V(p)).length > 1e-6 else V(p) + V((0, 0, 0.01))
    if parent:
      e.parent = arm.edit_bones[parent]
  bpy.ops.object.mode_set(mode='OBJECT')
  for b in o.pose.bones:
    b.rotation_mode = 'XYZ'
  for m in base.meshes(being):
    base.apply(m)
    _bind(being, m, o)
  A['rig'] = o
  return o


def _bind(being, m, o):
  """Ties one part to the skeleton o. Clothes go with what is under them, so that nothing comes through when it moves."""
  import numpy as np
  A = ANCHORS[being.get('bob_key', being.name)]
  a, size = A['points'], A['points']['head_r']
  segs = [(b.name, np.array(b.head_local), np.array(b.tail_local)) for b in o.data.bones]
  names = [s[0] for s in segs]
  w = base.world(being).inverted() @ base.world(m)
  vs = np.array([w @ v.co for v in m.data.vertices])
  cloth, legs = m.get('bob_cloth'), m.name.startswith(('Trousers', 'Skirt', 'Boots'))

  def weigh(vs):
    dist = np.empty((len(vs), len(segs)))
    for i, (_, p, q) in enumerate(segs):
      d = q - p
      u = np.clip(((vs - p) @ d) / max(d @ d, 1e-12), 0, 1)
      dist[:, i] = np.linalg.norm(vs - (p + u[:, None] * d), axis=1)
    return dist

  def share(vs, legs):
    dist = weigh(vs)
    for i, n in enumerate(names):  # a leg does not pull at the one beside it
      if ' left' in n:
        dist[:, i] += np.where(vs[:, 0] < -size * 0.02, size * 2, 0)
      if ' right' in n:
        dist[:, i] += np.where(vs[:, 0] > size * 0.02, size * 2, 0)
    for name, p, q, r in a.get('arms', []):  # an arm that hangs down does not pull at the flank beside it
      u = np.clip((p[2] - vs[:, 2]) / max(p[2] - q[2], 1e-9), 0, 1) if p[2] > q[2] else np.zeros(len(vs))
      inside = abs(p[0]) + (abs(q[0]) - abs(p[0])) * u - size * 0.30 - np.abs(vs[:, 0])
      far = np.full(len(vs), size * 2) if legs else np.clip(inside * 6, 0, None)
      dist[:, names.index(f'{name} upper')] += far
      dist[:, names.index(f'{name} lower')] += far
    k = np.exp(-((dist - dist.min(axis=1, keepdims=True)) / (size * 0.28)) ** 2)
    k[k < 0.02] = 0
    return k / k.sum(axis=1, keepdims=True)

  if not len(vs):
    return
  if cloth:
    from .clothes import weights
    k = weights(being, m, vs, names, share, cloth)
  elif m is not A['body'] and not legs and not m.name.startswith(('Cape', 'Arm')):  # eyes, hat, shoes follow one bone, or they would be bent
    k = np.zeros((len(vs), len(segs)))
    if m.name.startswith(('Head', 'Eye', 'Nose', 'Hair', 'Brow', 'Mouth', 'Beard', 'Beak', 'Horn', 'Antler', 'Tusk', 'Hat', 'Top Hat', 'Cap', 'Crown', 'Glasses', 'Beanie', 'Party')):
      k[:, names.index('head')] = 1
    else:
      k[:, int(weigh(vs).mean(axis=0).argmin())] = 1
  else:
    k = share(vs, legs)
  for i, n in enumerate(names):
    ids = np.nonzero(k[:, i] > 0)[0]
    if len(ids):
      g = m.vertex_groups.new(name=n)
      for j in ids.tolist():
        g.add([j], float(k[j, i]), 'REPLACE')
  mod = m.modifiers.new('Skeleton', 'ARMATURE')
  mod.object = o
  bw = base.world(m)
  m.parent = o
  m.matrix_parent_inverse = base.world(o).inverted()
  m.matrix_basis = bw


def _turn(o, name, rot, frame=None):
  """Turns a bone by degrees about the axes of the being: x nods, y tilts, z looks to the side."""
  b = o.pose.bones.get(name)
  if not b:
    raise ValueError(f'bones are {", ".join(x.name for x in o.pose.bones)}')
  r = base.euler(rot).to_matrix()
  rest_ = b.bone.matrix_local.to_3x3()
  b.rotation_euler = (rest_.inverted() @ r @ rest_).to_euler('XYZ')
  if frame is not None:
    b.keyframe_insert('rotation_euler', frame=frame)


def pose(being, turns, at=None):
  """Turns bones: pose(fox, {'head': (0, 0, 25), 'front left upper': (-20, 0, 0)}); at: the second, to animate from pose to pose."""
  being = _known(being)
  o = rig(being)
  for name, rot in turns.items():
    _turn(o, name, rot, None if at is None else 1 + at * bpy.context.scene.render.fps)
  if at is not None:
    from .motion import _until
    _until(at)
  return being


def act(being, what='idle', seconds=4, to=None, speed=1.0):
  """Lets it live: idle, walk, run, wave, nod, look around, jump, dance, wag. walk and run go from where it is to `to`, or on the spot."""
  being = _known(being)
  from .motion import _until, travel
  o = rig(being)
  fps, bones = bpy.context.scene.render.fps, set(o.pose.bones.keys())
  n = max(2, round(seconds * fps))
  T = {'walk': 1.0, 'run': 0.55, 'idle': 3.0, 'wave': 0.8, 'nod': 0.9, 'look around': 4.0, 'jump': 1.1, 'dance': 1.0, 'wag': 0.45}
  if what not in T:
    raise ValueError(f'it can {", ".join(T)}')
  T = max(0.2, seconds / max(1, round(seconds / (T[what] / speed))))
  four = any(b.startswith('front') for b in bones)
  a, z0 = ANCHORS[being.get('bob_key', being.name)]['points'], being.location.z
  high = bounds(being).size.z
  for i in range(0, n + 3, 3):
    p, f = 2 * math.pi * i / fps / T, 1 + i
    put = lambda b, *r: b in bones and _turn(o, b, r, f)
    s, c = math.sin(p), math.cos(p)
    for k in [b for b in bones if b.startswith('tail')]:
      j = int(k.split()[1])
      w = {'wag': 16, 'dance': 12, 'walk': 5, 'run': 6}.get(what, 4)
      put(k, 0, 0, w * math.sin(p - j * 0.5))
    if what in ('walk', 'run'):
      g = 24 if what == 'walk' else 36
      if four:
        for b, ph in (('front left', 0), ('back right', 0.25), ('front right', math.pi), ('back left', math.pi + 0.25)):
          q = math.sin(p + ph)
          put(f'{b} upper', -g * q, 0, 0)
          put(f'{b} lower', (g * 0.9 if b.startswith('front') else -g * 0.5) * max(0, math.cos(p + ph)), 0, 0)
      else:
        for side, ph in (('left', 0), ('right', math.pi)):
          q = math.sin(p + ph)
          put(f'leg {side} upper', -g * q, 0, 0)
          put(f'leg {side} lower', g * 1.5 * max(0, math.cos(p + ph)), 0, 0)
          put(f'arm {side} upper', g * 0.9 * q, 0, 0)
          put(f'arm {side} lower', -14 - (30 if what == 'run' else 6), 0, 0)
      put('head', 2.5 * math.sin(2 * p), 0, 0)
      being.location.z = z0 + high * (0.012 if what == 'walk' else 0.035) * abs(c)
      being.keyframe_insert('location', index=2, frame=f)
    elif what == 'idle':
      put('head', 2 * s, 0, 9 * math.sin(p / 2))
      put('chest', 1.0 * s, 0, 0)
    elif what == 'nod':
      put('head', 11 * s, 0, 0)
    elif what == 'look around':
      put('head', 4 * math.sin(2 * p), 0, 34 * s)
    elif what == 'wave':
      b = 'arm right' if 'arm right upper' in bones else 'front right'
      up = (0, 112, 0) if b.startswith('arm') else (-62, 0, 0)
      put(f'{b} upper', *up)
      put(f'{b} lower', *((0, 26 + 24 * s, 0) if b.startswith('arm') else (-20 + 22 * s, 0, 0)))
      put('head', 0, 5 * s, 0)
    elif what == 'jump':
      h = max(0, s)
      being.location.z = z0 + high * 0.30 * h
      being.keyframe_insert('location', index=2, frame=f)
      for b in [x for x in bones if x.endswith('upper') and not x.startswith('arm')]:
        put(b, -16 * max(0, -s), 0, 0)
      for side, k in (('left', -1), ('right', 1)):
        put(f'arm {side} upper', 0, k * 70 * h, 0)
    elif what == 'dance':
      put('chest', 0, 9 * s, 0)
      put('head', 0, -8 * s, 10 * c)
      for side, k in (('left', -1), ('right', 1)):
        put(f'arm {side} upper', 0, k * (62 + 28 * s * k), 0)
        put(f'arm {side} lower', 0, k * 40, 0)
      being.location.z = z0 + high * 0.022 * abs(s)
      being.keyframe_insert('location', index=2, frame=f)
    elif what == 'wag':
      put('root', 0, 0, 1.5 * s)
  if to is not None and what in ('walk', 'run'):
    p0, z = being.location.copy(), {}
    d = vec(to) - p0
    being.rotation_euler.z = math.atan2(d.x, -d.y)
    for f, p in ((1, p0), (1 + n, vec(to))):
      being.location.x, being.location.y = p.x, p.y
      being.keyframe_insert('location', index=0, frame=f)
      being.keyframe_insert('location', index=1, frame=f)
    from .motion import curves
    for cu in curves(being):
      if cu.array_index < 2:
        for k in cu.keyframe_points:
          k.interpolation = 'LINEAR'
    being.location = p0
  _until(seconds)
  return being
