"""Those that people wish for most and that nobody builds well from single pieces at the first try: dragons and dinosaurs, which grow
on the same frame as the animals in beings.py, and robots and little monsters, made here."""
import math
import random

from mathutils import Matrix, Vector

from . import base, combine
from .materials import make, paint
from .solids import box, capsule, cone, cylinder, plate, solid, sphere, torus, tube

V = Vector

# As in beings.KINDS. wings, crest (what stands along the back), frill, horns2 (long ones to the back), claws; biped stands on two legs.
KINDS = {
  'dragon': dict(body=(0.60, 0.170, 0.180, 0.165), leg=(0.27, 0.078, 0.056), neck=(0.27, 0.098, 64), head=0.135, snout=(0.135, 0.090, 0.066), ears=('side', 0.10, 0.045), tail=('thick', 0.95, 0.115), colors=('#3c9a6e', '#f3dfa2', '#e2795a'), eye=0.030, iris='#f2b632', bib=1, wings=1, crest='spikes', horns2=1, claws='#f1e3c0', scales=1),
  't-rex': dict(body=(0.42, 0.150, 0.165, 0.160), leg=(0.44, 0.105, 0.052), neck=(0.19, 0.115, 58), head=0.150, snout=(0.19, 0.112, 0.086), ears=('none', 0.01, 0.01), tail=('thick', 0.85, 0.135), colors=('#6f8f4a', '#e8dcae', '#465c30'), eye=0.022, iris='#e8a92c', bib=1, crest='bumps', claws='#efe4c8', scales=1, biped=1),
  'brontosaurus': dict(body=(0.56, 0.150, 0.180, 0.155), leg=(0.27, 0.072, 0.056), neck=(0.52, 0.074, 60), head=0.082, snout=(0.065, 0.062, 0.050), ears=('none', 0.01, 0.01), tail=('thick', 1.0, 0.100), colors=('#5f93a8', '#dfe8dc', '#3f6b80'), eye=0.020, bib=1, claws='#efe4c8', scales=1),
  'stegosaurus': dict(body=(0.86, 0.195, 0.260, 0.215), leg=(0.36, 0.088, 0.066), neck=(0.20, 0.110, 20), head=0.120, snout=(0.13, 0.080, 0.052), ears=('none', 0.01, 0.01), tail=('thick', 0.85, 0.125), colors=('#7a9b52', '#ecdfae', '#d9773f'), eye=0.022, bib=1, crest='plates', claws='#efe4c8', scales=1),
  'triceratops': dict(body=(0.80, 0.215, 0.250, 0.215), leg=(0.36, 0.092, 0.070), neck=(0.13, 0.150, 28), head=0.170, snout=(0.17, 0.110, 0.055), ears=('none', 0.01, 0.01), tail=('thick', 0.60, 0.120), colors=('#8a7f9e', '#ece2cf', '#c9684a'), eye=0.022, bib=1, frill=1, claws='#efe4c8', scales=1),
}
ALIAS = {'dinosaur': 't-rex', 'dino': 't-rex', 'trex': 't-rex', 't rex': 't-rex', 'tyrannosaurus': 't-rex', 'raptor': 't-rex', 'velociraptor': 't-rex', 'longneck': 'brontosaurus', 'long neck': 'brontosaurus', 'brachiosaurus': 'brontosaurus', 'diplodocus': 'brontosaurus', 'drake': 'dragon', 'wyvern': 'dragon'}

# Dogs and cats by breed: what differs from the usual one.
BREEDS = {
  'corgi': ('dog', dict(body=(0.82, 0.170, 0.155, 0.165), leg=(0.20, 0.064, 0.050), neck=(0.15, 0.125, 58), head=0.185, snout=(0.16, 0.088, 0.044), ears=('point', 0.185, 0.095), tail=('stub', 0.07, 0.055), colors=('#dd8f45', '#fbf4e8', '#fbf4e8'), socks=1, eye=0.026)),
  'dachshund': ('dog', dict(body=(1.05, 0.140, 0.125, 0.130), leg=(0.16, 0.056, 0.044), snout=(0.20, 0.080, 0.046), tail=('up', 0.40, 0.030), colors=('#7a4526', '#c98a55', '#5a3019'))),
  'husky': ('wolf', dict(colors=('#59636f', '#f7f7f5', '#f7f7f5'), socks=1, iris='#8cc6ea', eye=0.026, tail=('bush', 0.55, 0.095))),
  'labrador': ('dog', dict(colors=('#e4c48c', '#f3e3c2', '#cfa666'), tail=('up', 0.40, 0.042))),
  'dalmatian': ('dog', dict(colors=('#f7f5f0', '#f7f5f0', '#1d1c1d'), spots=1)),
  'pug': ('dog', dict(body=(0.56, 0.185, 0.170, 0.170), leg=(0.24, 0.062, 0.046), head=0.195, snout=(0.045, 0.110, 0.092), ears=('flop', 0.11, 0.062), tail=('coil', 0.12, 0.028), colors=('#dcb98a', '#3a2f29', '#2e2521'), eye=0.036)),
  'poodle': ('sheep', dict(colors=('#f6efe4', '#f0e3d2', '#f0e3d2'), leg=(0.40, 0.045, 0.036), snout=(0.17, 0.066, 0.040), ears=('flop', 0.20, 0.080), darkhead=0, tail=('up', 0.28, 0.034))),
  'golden retriever': ('dog', dict(colors=('#d99b4e', '#f0d3a0', '#c07f38'), tail=('bush', 0.50, 0.070))),
  'black cat': ('cat', dict(colors=('#222226', '#2b2b30', '#1a1a1d'), iris='#e8c13a')),
}


def crest(kind, line, r, color, mat='matte plastic'):
  """Spikes, bumps or plates along a line of (point, how big 0..1)."""
  out, m = [], make(mat, color)
  for i, (p, up, f) in enumerate(line):
    if f < 0.12:
      continue
    if kind == 'plates':
      s = r * 1.9 * f
      o = plate([(-s * 0.5, -s * 0.25), (-s * 0.62, s * 0.35), (0, s * 1.05), (s * 0.62, s * 0.35), (s * 0.5, -s * 0.25)], s * 0.16, curve=True, mat=m, name='Plate')
      way = V(up).normalized()
      side = 1 if i % 2 else -1
      # upright, its flat side to the left and right
      y = V((0, 1, 0)) - way * way.y
      y = y.normalized()
      x = y.cross(way)
      o.matrix_basis = Matrix.Translation(V(p) + x * side * r * 0.22) @ Matrix((y, way, x)).transposed().to_4x4()
      out.append(o)
    else:
      h = r * (1.15 if kind == 'spikes' else 0.5) * f
      o = cone(r * (0.34 if kind == 'spikes' else 0.42) * f, h * 1.3, tip=0.001, sides=10, mat=m, name='Spike')
      way = (V(up).normalized() + V((0, 0.55, 0))).normalized()
      o.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()
      o.location = V(p) + way * h * 0.42
      out.append(o)
  return out


def wings(root, size, skin, membrane, spread=1.0):
  """A pair of leathery wings: an arm, three fingers and the skin between them, lifted a little."""
  out = []
  for s in (-1, 1):
    at = lambda x, y, z: V(root) + V((s * x * size * spread, y * size, z * size))
    a, elbow, wrist = at(0.10, 0.0, 0.0), at(0.34, 0.10, 0.34), at(0.62, 0.16, 0.74)
    tips = [at(1.42, 0.42, 0.66), at(1.22, 0.46, 0.16), at(0.80, 0.40, -0.14)]
    end = at(0.14, 0.22, -0.06)
    out.append(tube([a, elbow, wrist], [size * 0.055, size * 0.042, size * 0.034], mat=skin, name='Wing arm'))
    out.append(cone(size * 0.026, size * 0.13, at=wrist + V((0, 0, size * 0.05)), tip=0.001, sides=8, mat='bone', name='Wing claw'))
    for t in tips:
      out.append(tube([wrist, wrist.lerp(t, 0.5) + V((0, 0, size * 0.07)), t], [size * 0.026, size * 0.018, size * 0.007], mat=skin, name='Wing finger'))
    # the skin: a grid between wrist and tips, with its lower edge drawn in between the fingers
    fan, n, m = [elbow, *tips, end], 8, 9
    lines = [[wrist.lerp(t, k / m) + V((0, 0, size * 0.07 * 4 * (k / m) * (1 - k / m) if j not in (0, len(fan) - 1) else 0)) for k in range(m + 1)] for j, t in enumerate(fan)]
    verts, cols = [], (len(fan) - 1) * n + 1
    for c in range(cols):
      j, u = min(c // n, len(fan) - 2), (c - min(c // n, len(fan) - 2) * n) / n
      sag = 4 * u * (1 - u)
      for k in range(m + 1):
        p = lines[j][k].lerp(lines[j + 1][k], u)
        verts.append(p.lerp(wrist, 0.20 * sag * k / m) + V((0, size * 0.035 * sag * k / m, 0)))
    faces = [(c * (m + 1) + k, c * (m + 1) + k + 1, (c + 1) * (m + 1) + k + 1, (c + 1) * (m + 1) + k) for c in range(cols - 1) for k in range(m)]
    o = base.finish(solid('Membrane', verts, faces), edge=0, mat=membrane, angle=80)
    combine.solidify(o, size * 0.012)
    out.append(base.apply(o))
  return out


def trims(d, J, hr, spine_line, colors, wing):
  """What a dragon or a dinosaur has beyond an animal."""
  c1, c2, c3 = colors
  out, hc = [], J['head']
  if d.get('crest'):
    out += crest(d['crest'], spine_line, hr * (0.55 if d['crest'] != 'plates' else 0.95), c3)
  if d.get('wings'):
    out += wings(J['chest'] + V((0, hr * 0.55, hr * 0.75)), 0.52 * wing, make('scales', c1, scale=3), make('leather', c3))
  if d.get('horns2'):
    for s in (-1, 1):
      p = hc + V((s * hr * 0.45, hr * 0.15, hr * 0.68))
      out.append(tube([p, p + V((s * hr * 0.18, hr * 0.45, hr * 0.50)), p + V((s * hr * 0.30, hr * 0.60, hr * 1.10))], [hr * 0.20, hr * 0.14, hr * 0.02], mat=make('bone', '#f1e3c0'), name='Horn'))
  if d.get('frill'):
    ring = [(math.cos(a) * hr * 1.75 * (1 + 0.05 * math.cos(a * 14)), math.sin(a) * hr * 1.60 * (1 + 0.05 * math.cos(a * 14))) for a in [math.radians(-25 + 230 * i / 64) for i in range(65)]]
    f = plate(ring, hr * 0.16, stand=True, mat=make('matte plastic', c3), name='Horn frill')
    inner = plate([(x * 0.80, y * 0.80) for x, y in ring], hr * 0.18, stand=True, mat=make('matte plastic', c1), name='Horn frill inside')
    for o, dy in ((f, 0.30), (inner, 0.26)):
      o.rotation_euler.x = math.radians(-24)
      o.location = hc + V((0, hr * dy, hr * 0.18))
      out.append(o)
    for s in (-1, 1):
      p = hc + V((s * hr * 0.42, -hr * 0.35, hr * 0.62))
      out.append(tube([p, p + V((s * hr * 0.12, -hr * 0.45, hr * 0.62)), p + V((s * hr * 0.14, -hr * 1.10, hr * 0.98))], [hr * 0.17, hr * 0.12, hr * 0.015], mat=make('bone', '#f1e3c0'), name='Horn'))
    p = J['nose'] + V((0, hr * 0.25, hr * 0.28))
    out.append(cone(hr * 0.13, hr * 0.45, at=p + V((0, -hr * 0.05, hr * 0.16)), rot=(18, 0, 0), tip=0.001, mat=make('bone', '#f1e3c0'), name='Horn'))
  return out


def robot(height=1.2, color='#e9ecef', color2='#ff8a3d', at=(0, 0, 0), pose='stand', style='cute', eyes='#5fe3ff', rot=None, on=0.0):
  """A friendly robot, looking towards -y. style: cute (round, a screen for a face), classic (tin, square). pose: stand, wave, arms up, hips. It can be rigged, dressed and made to wave like a person."""
  from .beings import _being
  tin = style in ('classic', 'retro', 'tin', 'boxy', 'old')
  M, A = make('worn paint' if tin else 'car paint', color), make('worn paint' if tin else 'glossy plastic', color2)
  D, S, G = make('matte plastic', '#25282d'), 'brushed steel', make('glow', eyes, glow=3)
  o, J = [], {}
  hip, sh, hz = 0.25, 0.545, 0.765
  w, dp = 0.155, 0.115  # half of the body
  soft = 0.012 if tin else 0.055
  body = box((w * 2, dp * 2, 0.32), at=(0, 0, 0.42), bevel=soft, mat=M, name='Body')
  o += [box((w * 1.24, 0.02, 0.15), at=(0, -dp + 0.001, 0.45), bevel=0.009, mat=D, name='Panel'), box((w * 1.5, dp * 1.5, 0.05), at=(0, 0, 0.25), bevel=0.012, mat=D, name='Hip')]
  o += [cylinder(0.026, 0.02, axis='y', at=(-0.05, -dp - 0.012, 0.475), mat=A, name='Button'), torus(0.026, 0.004, axis='y', at=(-0.05, -dp - 0.014, 0.475), mat=S, name='Button ring')]
  o += [box((0.075, 0.012, 0.010), at=(0.042, -dp - 0.011, 0.49 - i * 0.022), bevel=0.003, mat=[G, A, S][i], name='Light bar') for i in range(3)]
  o += [cylinder(0.007, 0.012, axis='y', at=(x * w * 0.85, -dp - 0.002, z), sides=12, mat=S, name='Bolt') for x in (-1, 1) for z in (0.31, 0.55)] if tin else [torus(w * 0.62, 0.006, axis='z', at=(0, 0, 0.582), mat=A, name='Collar ring')]
  # neck, in rings like a bellows
  o += [cylinder(0.05, 0.10, at=(0, 0, 0.61), mat=D, name='Neck')] + [torus(0.053, 0.009, at=(0, 0, 0.592 + i * 0.020), mat=S, name='Neck ring') for i in range(3)]
  hw, hd, hh = 0.165, 0.13, 0.125
  o.append(box((hw * 2, hd * 2, hh * 2), at=(0, 0, hz), bevel=0.014 if tin else 0.075, mat=M, name='Head'))
  o.append(box((hw * 1.62, 0.03, hh * 1.36), at=(0, -hd + 0.004, hz), bevel=0.014, mat=make('glossy black', '#0b0e13', rough=0.08), name='Head screen'))
  for s in (-1, 1):
    e = cylinder(0.030, 0.012, axis='y', at=(s * 0.062, -hd - 0.013, hz + 0.018), mat=G, bevel=0.004, name='Eye') if tin else capsule((s * 0.060, -hd - 0.011, hz + 0.002), (s * 0.060, -hd - 0.011, hz + 0.034), 0.0165, mat=G, name='Eye')
    o.append(e)
    o += [cylinder(0.042, 0.035, axis='x', at=(s * (hw + 0.012), 0, hz), mat=A, name='Head ear'), cylinder(0.022, 0.05, axis='x', at=(s * (hw + 0.022), 0, hz), mat=S, name='Head ear bolt')]
  o.append(tube([(-0.034, -hd - 0.013, hz - 0.042), (0, -hd - 0.013, hz - 0.056), (0.034, -hd - 0.013, hz - 0.042)], 0.0055, mat=G, name='Mouth'))
  o += [cylinder(0.006, 0.09, at=(0, 0, hz + hh + 0.035), mat=S, name='Head antenna'), sphere(0.022, at=(0, 0, hz + hh + 0.088), mat=make('glow', color2, glow=2), name='Head antenna light'), cylinder(0.03, 0.016, at=(0, 0, hz + hh + 0.003), mat=D, name='Head antenna foot')]
  J['legs'], J['arms'] = [], []
  for s in (-1, 1):
    side = 'left' if s > 0 else 'right'
    a, k, f = V((s * 0.075, 0, hip)), V((s * 0.078, 0, 0.155)), V((s * 0.080, 0, 0.06))
    o += [capsule(a, k, 0.030, mat=S, name=f'Upper leg {side}'), sphere(0.040, at=k, mat=D, name=f'Knee {side}'), capsule(k, f, 0.036, 0.042, mat=M, name=f'Shin {side}'), box((0.105, 0.165, 0.062), at=(f.x, -0.022, 0.032), bevel=0.012 if tin else 0.026, mat=A, name=f'Foot {side}')]
    J['legs'].append((f'leg {side}', a, k, f))
    p = V((s * (w + 0.030), 0, sh - 0.02))
    el, ha = {'arms up': ((0.10, 0.0, 0.09), (0.045, -0.02, 0.14)), 'hips': ((0.095, 0.02, -0.095), (-0.085, -0.045, -0.085))}.get(pose, ((0.052, 0.0, -0.125), (0.022, -0.045, -0.115)))
    if pose == 'wave' and s < 0:
      el, ha = (0.115, -0.01, 0.035), (0.050, -0.03, 0.145)
    q = p + V((s * el[0], el[1], el[2]))
    h = q + V((s * ha[0], ha[1], ha[2]))
    way = (h - q).normalized()
    o += [sphere(0.050, at=p, mat=A, name=f'Shoulder {side}'), capsule(p, q, 0.025, mat=S, name=f'Upper arm {side}'), sphere(0.036, at=q, mat=D, name=f'Elbow {side}'), capsule(q, h, 0.030, 0.038, mat=M, name=f'Lower arm {side}')]
    across = way.cross(V((0, 1, 0))).normalized()
    o.append(sphere(0.040, at=h + way * 0.012, mat=D, name=f'Hand {side}'))
    for x, y in ((-1, -0.3), (1, -0.3), (0, 0.9)):
      b = h + way * 0.030 + across * x * 0.026 + V((0, y * 0.022, 0))
      t = b + way * 0.052 + across * x * 0.010
      o.append(capsule(b, t, 0.0135, mat=A, name=f'Hand finger {side}'))
    J['arms'].append((f'arm {side}', p, q, h))
  J.update(neck=V((0, 0, 0.605)), neck_r=0.058, neck_way=V((0, 0, 1)), head=V((0, 0, hz)), head_r=0.135, hat_r=0.12, hat_z=0.125, hip=V((0, 0, hip)), chest=V((0, 0, 0.42)), neck0=V((0, 0, 0.58)), neck1=V((0, 0, 0.65)), nose=V((0, -hd, hz)), tail=[], body_w=w, body_d=dp)
  J['left_hand'], J['right_hand'] = J['arms'][1][3].copy(), J['arms'][0][3].copy()
  g = _being('Robot', body, o, J, height * 0.98, at, rot, on)
  return g


def monster(height=0.4, color='#7d5bd0', color2='#f7c948', at=(0, 0, 0), eyes=1, fur=True, horns=True, rot=None, on=0.0, seed=1):
  """A cute little monster: a round shaggy body, one, two or three big eyes, a grin with teeth, horns, short arms and legs. It can be rigged and dressed."""
  from .beings import _being
  from .organic import fuse
  rnd = random.Random(seed)
  M, B = make('matte plastic', color), make('matte plastic', base.shade(color, 1.45))
  hz, R = 0.55, 0.36
  parts, extra, J = [], [], {'legs': [], 'arms': []}
  add = lambda o, m: parts.append(paint(o, m) or o)
  add(sphere((R, R * 0.90, R * 1.08), at=(0, 0, hz)), M)
  add(sphere((R * 0.98, R * 0.88, R * 0.66), at=(0, 0, 0.36)), M)
  add(sphere((R * 0.62, R * 0.40, R * 0.62), at=(0, -R * 0.60, 0.36)), B)
  for s in (-1, 1):
    side = 'left' if s > 0 else 'right'
    a, k, f = V((s * 0.15, 0, 0.22)), V((s * 0.155, -0.005, 0.13)), V((s * 0.16, -0.01, 0.055))
    add(capsule(a, f, 0.085, 0.080), M)
    add(sphere((0.095, 0.125, 0.055), at=(s * 0.16, -0.055, 0.052)), M)
    J['legs'].append((f'leg {side}', a, k, f))
    p, q, h = V((s * R * 0.86, 0, 0.52)), V((s * R * 1.22, -0.05, 0.42)), V((s * R * 1.36, -0.13, 0.36 if s > 0 else 0.52))
    add(tube([p, q, h], [0.068, 0.056, 0.060]), M)
    add(sphere(0.070, at=h), M)
    J['arms'].append((f'arm {side}', p, q, h))
    extra += [cone(0.014, 0.045, at=(s * 0.16 + (i - 1) * 0.05, -0.175, 0.030), rot=(90, 0, 0), tip=0.003, sides=10, mat=make('bone', '#fbf4e2'), name='Claw') for i in range(3)]
  if fur:  # tufts in rows, not single hairs: they stay soft in a small picture and in a print
    for i in range(150):
      z = 1 - 2 * (i + 0.5) / 150
      a = i * 2.39996
      n = V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
      if n.y < -0.42 and -0.75 < n.z < 0.80:
        continue
      if n.z < -0.55:
        continue
      p = V((n.x * R, n.y * R * 0.90, hz + n.z * R * 1.08))
      way = (n + V((0, 0, -0.75))).normalized()
      r = rnd.uniform(0.85, 1.15)
      o = cone(0.045 * r, 0.12 * r, tip=0.006, sides=10)
      o.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()
      o.location = p + way * 0.030
      add(o, make('matte plastic', base.shade(color, rnd.uniform(0.86, 1.10))))
  body = fuse(parts, detail=170, soft=3, blend=0.25, name='Body', mat=make('fur', color='attribute', bump=0.6))
  n = max(1, min(3, int(eyes)))
  er = {1: 0.150, 2: 0.105, 3: 0.082}[n]
  for i in range(n):
    x = (i - (n - 1) / 2) * er * 1.95
    c = V((x, -R * 0.80, hz + 0.075 + (er * 0.5 if n == 3 and i == 1 else 0)))
    e = combine.join([sphere(er, at=(0, 0, 0), mat=make('ceramic', '#fbfbf7', rough=0.12)), sphere((er * 0.60, er * 0.22, er * 0.60), at=(0, -er * 0.86, 0), mat=make('eye', color2, rough=0.08)), sphere((er * 0.34, er * 0.12, er * 0.36), at=(0, -er * 1.05, 0), mat='eye'), sphere((er * 0.12, er * 0.06, er * 0.12), at=(-er * 0.16, -er * 1.13, er * 0.18), mat=make('lamp', '#ffffff', glow=1.6))], name='Eye')
    e.location = c
    combine.stick(e, body, way=(0, 1, 0), sink=er * 1.0)
    extra.append(e)
  mouth = plate([(-0.155, 0.045), (-0.08, 0.012), (0, 0.0), (0.08, 0.012), (0.155, 0.045), (0.11, -0.045), (0, -0.085), (-0.11, -0.045)], 0.05, stand=True, curve=True, mat=make('matte plastic', '#4a1526'), name='Mouth')
  mouth.location = (0, -R * 1.4, hz - 0.135)
  combine.stick(mouth, body, way=(0, 1, 0), sink=0.030)
  extra.append(mouth)
  f = base.bounds(mouth).front
  for x, z in ((-0.085, 0.012), (0.085, 0.012), (-0.028, 0.0), (0.028, 0.0)):
    extra.append(cone(0.020, 0.046, at=(x, f + 0.006, hz - 0.143 + z), rot=(180, 0, 0), tip=0.004, sides=14, mat=make('ceramic', '#fffdf5'), name='Mouth tooth'))
  if horns:
    for s in (-1, 1):
      p = V((s * 0.16, 0, hz + R * 0.88))
      extra.append(tube([p, p + V((s * 0.055, 0, 0.085)), p + V((s * 0.045, -0.01, 0.175))], [0.050, 0.036, 0.006], mat=make('ceramic', color2, rough=0.35), name='Horn'))
  J.update(neck=V((0, 0, 0.33)), neck_r=R * 0.95, neck_way=V((0, 0, 1)), head=V((0, 0, hz)), head_r=R, hat_r=R * 0.42, hat_z=R * 0.98, hip=V((0, 0, 0.24)), chest=V((0, 0, 0.36)), neck0=V((0, 0, 0.42)), neck1=V((0, 0, 0.50)), nose=V((0, -R, hz)), tail=[], body_w=R, body_d=R * 0.9)
  J['left_hand'], J['right_hand'] = J['arms'][1][3].copy(), J['arms'][0][3].copy()
  return _being('Monster', body, extra, J, height, at, rot, on)

