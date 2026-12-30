import bob, random, math
random.seed(4)
stone = bob.mat('plaster', '#b9ab95')
dark = bob.mat('plaster', '#94856f')
roof = bob.mat('matte plastic', '#b5432f')
wood = bob.mat('matte plastic', '#6b4428')
W, TR, TH, WH, T = 14.0, 1.9, 7.5, 4.8, 0.9   # wall length, tower radius, tower height, wall height, wall thickness
top = 6.0
def hill(x, y):
    d = math.hypot(x, y)
    k = max(0, min(1, (d - 12.5) / 15))
    s = 1 - k * k * (3 - 2 * k)
    return top * s + (0.7 * math.sin(x * .31) * math.cos(y * .27) if d > 13 else 0)
land = bob.sheet((70, 70), height=hill, mat='#6f9a4a', name='Hill')
bob.paint(land, '#8a7a62', where=lambda c, n: n.z < .86)

def tower(name, x, y, r=TR, h=TH, cone_h=3.4):
    parts = [bob.cylinder(r * 1.12, h, r2=r, sides=10, at=(0, 0, h / 2 - .5), mat=stone, name='Shaft'),
             bob.cylinder(r * 1.22, .7, sides=10, at=(0, 0, h - .6), mat=dark, name='Collar'),
             bob.cone(r * 1.45, cone_h, at=(0, 0, h - .3 + cone_h / 2), mat=roof, sides=10, name='Roof')]
    for i in range(3):
        a = math.radians(-90 + (i - 1) * 72)
        parts.append(bob.box((.32, .3, .95), at=(math.cos(a) * r * 1.0, math.sin(a) * r * 1.0, h * (.45 + .12 * i)), rot=(0, 0, math.degrees(a) + 90), mat='#2d2620', name='Slit'))
    parts.append(bob.cylinder(.05, 1.6, at=(0, 0, h + cone_h + .3), mat=wood, name='Pole'))
    parts.append(bob.plate([(0, 0), (1.3, .3), (0, .7)], .05, stand=True, at=(.03, 0, h + cone_h + .35), mat='#e8b93a', name='Pennant'))
    return bob.group(name, *parts, at=(x, y, top))

H = W / 2
for i, (x, y) in enumerate([(-H, -H), (H, -H), (H, H), (-H, H)]):
    tower('Tower %d' % (i + 1), x, y, h=TH + (0, .6, 1.2, .4)[i])

def wall(name, a, b):
    ax, ay = a; bx, by = b
    L = math.hypot(bx - ax, by - ay)
    body = bob.box((L, T, WH + .5), at=(0, 0, WH / 2 - .25), mat=stone, name='Wall')
    n = int(L / 1.1)
    m = bob.box((.55, T * 1.1, .7), at=(-L / 2 + .55, 0, WH + .3), mat=dark, name='Merlon')
    r = bob.row(m, n, (1.1, 0, 0))
    return bob.group(name, body, r, at=((ax + bx) / 2, (ay + by) / 2, top), rot=(0, 0, math.degrees(math.atan2(by - ay, bx - ax))))
wall('Wall left', (-H, -H), (-H, H))
wall('Wall right', (H, -H), (H, H))
wall('Wall back', (-H, H), (H, H))
wall('Wall front left', (-H, -H), (-2.0, -H))
wall('Wall front right', (2.0, -H), (H, -H))

# gatehouse
gate = bob.box((4.6, 2.6, 6.4), at=(0, 0, 2.9), mat=stone, name='Gatehouse')
arch = bob.plate([(-1.2, -1), (1.2, -1), (1.2, 2.2), (.85, 3.0), (0, 3.4), (-.85, 3.0), (-1.2, 2.2)], 4, stand=True, mat=stone, name='Arch')
bob.cut(gate, arch)
bars = [bob.box((.12, .12, 3.6), at=(-1 + i * .4, .3, 1.7), mat='#3a332d', name='Bar') for i in range(6)]
bars += [bob.box((2.4, .1, .12), at=(0, .3, .8 + j * .8), mat='#3a332d', name='Cross bar') for j in range(3)]
tops = bob.row(bob.box((.6, 2.8, .7), at=(-1.95, 0, 6.35), mat=dark, name='Merlon'), 4, (1.3, 0, 0))
shield = bob.plate([(-.5, .6), (.5, .6), (.5, 0), (0, -.6), (-.5, 0)], .15, stand=True, at=(0, -1.35, 4.6), mat='#b5432f', name='Shield')
bob.group('Gate', gate, tops, shield, *bars, at=(0, -H - .2, top))

# keep
keep = [bob.box((6, 5, 9.5), at=(0, 0, 4.4), mat=stone, name='Keep body'),
        bob.box((6.5, 5.5, .6), at=(0, 0, 9.2), mat=dark, name='Keep rim'),
        bob.cylinder(4.4, 3.6, r2=.25, sides=4, at=(0, 0, 11.2), rot=(0, 0, 45), mat=roof, name='Keep roof')]
for x in (-1.7, 0, 1.7):
    for z in (5.4, 7.6):
        keep.append(bob.box((.6, .25, 1.0), at=(x, -2.45, z), mat='#f2c35a', name='Window'))
bob.group('Keep', *keep, at=(0, 2.2, top))
tower('High tower', 3.6, 3.4, r=1.5, h=13, cone_h=3.8)

# path
pts = []
for i in range(14):
    y = -H - 1 - i * 1.5
    x = 2.6 * math.sin(i * .45)
    pts.append((x, y, hill(x, y)))
for i in range(13):
    x, y, z = pts[i]
    s = bob.cylinder(random.uniform(.8, 1.05), .3, sides=7, mat='#d8c79c', name='Path stone', rot=(0, 0, random.uniform(0, 90)))
    bob.stick(s, land, sink=.18) if False else bob.rest(s, on=land, at=(x, y))
trees = [bob.pine(3.6, lowpoly=True), bob.tree(3.2, lowpoly=True), bob.pine(2.6, lowpoly=True)]
bob.scatter(land, trees, 60, seed=3, where=lambda x, y, z: math.hypot(x, y) > 14 and not (abs(x) < 5 and y < 0), gap=1.6)
bob.scatter(land, [bob.rock(.9, seed=2, lowpoly=True)], 18, seed=8, where=lambda x, y, z: math.hypot(x, y) > 13 and abs(x) > 4, gap=1)
for x, y, z, s in [(-13, 6, 21, 5), (12, 12, 23, 6), (3, 18, 26, 4)]:
    bob.move(bob.cloud(s), to=(x, y, z))
bob.scenery(land)
bob.scenery([o for o in bob.all_objects() if o.name.startswith('Scattered')])
bob.outdoor('morning', ground='#7fa656')
bob.camera((28, 18), fill=.9, lens=55)
