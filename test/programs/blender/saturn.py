import bob, math
r = 1.0
saturn = bob.lathe([(r * math.sin(a * math.pi / 90), -r * math.cos(a * math.pi / 90)) for a in range(91)], sides=128, angle=180, mat=bob.mat('matte plastic', '#e3c08c'), name='Saturn')
for lo, hi, c in ((-.75, -.5, '#c99b62'), (-.32, -.18, '#b98850'), (-.05, .12, '#f0dcb4'), (.25, .42, '#c7935a'), (.62, .74, '#a97b4c')):
    bob.paint(saturn, bob.mat('matte plastic', c), where=lambda p, n, lo=lo, hi=hi: lo < p.z < hi)
rings = [bob.lathe([(a, -.004), (b, -.004), (b, .004), (a, .004), (a, -.004)], sides=160, mat=bob.mat('sandstone', c), name='Ring') for a, b, c in ((1.28, 1.52, '#a58a66'), (1.55, 1.95, '#e6cfa3'), (2.02, 2.25, '#b59a74'))]
bob.group('Planet', saturn, *rings, rot=(18, 14, 0))
moon = bob.rock(0.24, seed=4, mat=bob.mat('stone', '#b8b4ac'))
bob.move(moon, to=(-1.7, -1.6, .75))
bob.air(moon)
bob.outdoor('space', sun=-60)
bob.camera((20, 12), fill=.8)
