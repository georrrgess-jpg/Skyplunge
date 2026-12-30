import bob, random, math
random.seed(7)
W, D, H = 6.0, 5.0, 3.2
wall, trim, accent = '#f1dfc0', '#3d5a5a', '#d9573f'
bob.box((14, 12, 0.3), at=(0, 0, -0.15), mat='#8c9196', name='Road')
pave = bob.box((10, 8, 0.15), at=(-1.5, 1.6, 0), on=0, mat='#cfc8ba', name='Pavement')
P = 0.15
bob.box((W, D, H), at=(-1, 2.4, 0), on=P - 0.01, mat=wall, name='Ground floor')
bob.box((W + 0.3, D + 0.3, 0.2), at=(-1, 2.4, 0), on=P + H - 0.03, mat=trim, name='Cornice')
bob.box((W - 0.1, D - 0.1, 2.6), at=(-1, 2.4, 0), on=P + H + 0.15, mat='#c98b6b', name='Upper floor')
bob.box((W + 0.4, D + 0.4, 0.25), at=(-1, 2.4, 0), on=P + H + 2.72, mat=trim, name='Roof edge')
front, side, top = 2.4 - D / 2, -1 + W / 2, P + H
glass = bob.mat('screen', '#ffd98a')
def window(x, z, w, h, right=False):
    f = bob.box((w + 0.2, 0.14, h + 0.2), mat='#ffffff', name='Frame')
    g = bob.box((w, 0.18, h), mat=bob.mat('glow', '#ffcf80', glow=0.6), name='Pane')
    b1 = bob.box((0.06, 0.22, h), mat='#ffffff', name='Bar')
    sill = bob.box((w + 0.35, 0.3, 0.08), at=(0, -0.05, -h / 2 - 0.12), mat=trim, name='Sill')
    at = (side, x, z) if right else (x, front, z)
    return bob.group('Window', f, g, b1, sill, at=at, rot=(0, 0, 90 if right else 0))
window(-2.4, 1.75, 2.0, 1.6); window(0.9, 1.75, 1.4, 1.6)
window(1.5, 1.75, 1.6, 1.6, True); window(3.6, 1.75, 1.2, 1.6, True)
for x in (-3, -1, 1):
    window(x, top + 1.5, 0.9, 1.3)
for y in (1.3, 3.4):
    window(y, top + 1.5, 0.9, 1.3, True)
door = bob.box((1.0, 0.16, 2.2), at=(-0.6, front, 0), on=P, mat=accent, name='Door')
bob.box((0.6, 0.2, 1.1), at=(-0.6, front, 1.65), mat=bob.mat('glow', '#ffcf80', glow=0.6), name='Door pane')
bob.sphere(0.05, at=(-0.22, front - 0.12, 1.15), mat='brass', name='Knob')
bob.box((1.3, 0.5, 0.1), at=(-0.6, front - 0.25, 0), on=P - 0.01, mat='#9d968a', name='Step')
def awning(x, w):
    n = int(w / 0.3)
    s = [bob.box((w / n, 1.1, 0.06), at=(-w / 2 + (i + .5) * w / n, -0.5, 0), mat=accent if i % 2 else '#ffffff', name='Stripe') for i in range(n)]
    return bob.group('Awning', *s, at=(x, front, 2.95), rot=(22, 0, 0))
awning(-2.4, 2.7); awning(0.9, 2.1)
sign = bob.box((2.4, 0.12, 0.55), at=(-0.9, front - 0.06, top + 0.42), mat=trim, name='Sign')
bob.text('CAFE', size=0.42, thick=0.08, font='bold', at=(-0.9, front - 0.14, top + 0.42), mat='#ffe9b8', name='Letters')
def table(x, y, turn):
    parts = [bob.cylinder(0.4, 0.05, at=(0, 0, 0.72), sides=10, mat='#ffffff'), bob.cylinder(0.04, 0.72, at=(0, 0, 0.36), sides=6, mat=trim), bob.cylinder(0.22, 0.04, at=(0, 0, 0.02), sides=8, mat=trim),
             bob.cylinder(0.05, 0.08, at=(0.12, -0.1, 0.78), sides=8, mat=accent)]
    for s in (-1, 1):
        parts += [bob.box((0.36, 0.36, 0.05), at=(s * 0.65, 0, 0.45), mat='#c98b4b'), bob.box((0.05, 0.36, 0.45), at=(s * 0.82, 0, 0.68), mat='#c98b4b')]
        parts += [bob.box((0.04, 0.04, 0.44), at=(s * 0.65 + a * 0.15, b * 0.15, 0.22), mat=trim) for a in (-1, 1) for b in (-1, 1)]
    bob.group('Table', *parts, at=(x, y, 0), rot=(0, 0, turn), on=P)
table(-2.9, -1.4, 10); table(-0.6, -1.7, -15); table(1.9, -1.2, 20)
pole = bob.cylinder(0.03, 2.3, at=(-2.9, -1.4, 0), on=P, sides=6, mat='#ffffff', name='Pole')
bob.cone(1.1, 0.5, at=(-2.9, -1.4, 2.5), sides=8, mat=accent, name='Parasol')
bob.tree(3.4, lowpoly=True, seed=3, at=(3.0, 0.4, 0), on=P)
for x in (-1.6, 0.35):
    pot = bob.cylinder(0.2, 0.35, at=(x, front - 0.4, 0), r2=0.26, on=P, sides=8, mat='terracotta', name='Pot')
    bob.bush(0.6, at=(x, front - 0.4, 0), on=P + 0.3)
lampp = [bob.cylinder(0.05, 3.0, at=(0, 0, 1.5), sides=8, mat=trim), bob.sphere(0.2, at=(0, 0, 3.1), mat='lamp'), bob.cylinder(0.14, 0.2, at=(0, 0, 0.1), sides=8, mat=trim)]
bob.group('Street lamp', *lampp, at=(3.1, -2.0, 0), on=P)
for i in range(6):
    bob.box((0.45, 1.6, 0.02), at=(-4 + i * 0.9, -3.4, 0), on=0, bevel=0, mat='#f2f2f2', name='Crossing')
bob.car('mini', '#3f8fb0', at=(5.3, 1.5, 0), on=0)
bob.outdoor('sunset', ground='#8fae72')
bob.camera((35, 24), fill=0.95)
