import bob
white, black = bob.mat('ivory'), bob.mat('ebony')
base = [(0, 0), (0.36, 0), (0.38, 0.05), (0.36, 0.12), (0.30, 0.17), (0.31, 0.22), (0.24, 0.28)]
def piece(kind, mat):
    if kind == 'pawn':
        return bob.lathe(base + [(0.12, 0.5), (0.11, 0.62), (0.20, 0.66), (0.20, 0.70), (0.10, 0.74), (0.17, 0.84), (0.175, 0.92), (0.11, 1.02), (0, 1.05)], angle=50, mat=mat)
    if kind == 'rook':
        o = bob.lathe(base + [(0.19, 0.55), (0.18, 0.9), (0.27, 0.98), (0.27, 1.22), (0.19, 1.22), (0.19, 1.12), (0, 1.12)], mat=mat)
        for i in range(3):
            bob.cut(o, bob.box((0.7, 0.08, 0.14), at=(0, 0, 1.20), rot=(0, 0, 60 * i), bevel=0))
        return o
    if kind == 'bishop':
        o = bob.lathe(base + [(0.13, 0.6), (0.11, 0.95), (0.21, 1.0), (0.21, 1.04), (0.12, 1.08), (0.19, 1.22), (0.17, 1.36), (0.06, 1.50), (0.06, 1.53), (0, 1.58)], angle=50, mat=mat)
        return bob.cut(o, bob.box((0.6, 0.04, 0.26), at=(0.14, 0, 1.38), rot=(0, 35, 0), bevel=0))
    if kind == 'queen':
        o = bob.lathe(base + [(0.15, 0.6), (0.12, 1.1), (0.23, 1.16), (0.23, 1.20), (0.13, 1.25), (0.26, 1.58), (0.21, 1.58), (0.14, 1.50), (0, 1.50)], angle=45, mat=mat)
        balls = bob.ring(bob.sphere(0.045, at=(0.235, 0, 1.60), mat=mat), 8)
        return bob.group('Queen', o, balls, bob.sphere(0.10, at=(0, 0, 1.60), mat=mat))
    if kind == 'king':
        o = bob.lathe(base + [(0.16, 0.6), (0.13, 1.15), (0.24, 1.22), (0.24, 1.26), (0.14, 1.31), (0.24, 1.62), (0.12, 1.70), (0, 1.72)], angle=45, mat=mat)
        return bob.group('King', o, bob.box((0.07, 0.07, 0.30), at=(0, 0, 1.85), mat=mat), bob.box((0.22, 0.07, 0.07), at=(0, 0, 1.88), mat=mat))
    foot = bob.lathe(base + [(0.24, 0.32), (0, 0.34)], mat=mat)
    side = [(-0.20, 0.0), (0.22, 0.0), (0.23, 0.30), (0.15, 0.62), (0.0, 0.92), (-0.04, 1.02), (-0.09, 0.88), (-0.28, 0.72), (-0.42, 0.52), (-0.38, 0.42), (-0.28, 0.42), (-0.16, 0.50), (-0.08, 0.46), (-0.18, 0.24)]
    head = bob.plate(side, 0.22, curve=True, stand=True, bevel=0.05, at=(0, 0, 0.30), rot=(0, 0, 90), mat=mat)
    return bob.group('Knight', foot, head, rot=(0, 0, 50))
for x in range(8):
    for y in range(8):
        bob.box((1, 1, 0.1), at=(x - 3.5, y - 3.5, -0.05), bevel=0.004, mat=bob.mat('walnut') if (x + y) % 2 == 0 else bob.mat('maple'))
bob.box((9, 9, 0.24), at=(0, 0, -0.17), bevel=0.05, mat='cherry', name='Frame')
order = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']
for mat, y, s in ((white, -3.5, 1), (black, 3.5, -1)):
    made = {k: piece(k, mat) for k in set(order)}
    for i, k in enumerate(order):
        bob.copy(made[k], at=(i - 3.5, y, 0), rot=(0, 0, 180 if s > 0 else 0))
    p = piece('pawn', mat)
    for i in range(8):
        z = 2 if s > 0 and i == 4 else 0
        bob.copy(p, at=(i - 3.5, y + s * (1 + z), 0))
    bob.remove([p, list(made.values())])
bob.studio('warm')
bob.camera((24, 26))
