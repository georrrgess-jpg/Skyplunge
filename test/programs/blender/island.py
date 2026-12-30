import bob, random
land, sea = bob.island(10, 2.6, seed=4)
trees = [bob.pine(1.2, seed=1, lowpoly=True), bob.pine(0.95, seed=2, lowpoly=True), bob.tree(1.1, seed=3, lowpoly=True)]
bob.scatter(land, trees, n=38, seed=2, where=lambda x, y, z: 0.65 < z < 1.7, gap=0.45, flat_only=0.72)
bob.scatter(land, [bob.rock(0.3, seed=i, lowpoly=True) for i in (1, 2)], n=22, seed=5, where=lambda x, y, z: z > 0.1, gap=0.5)
for i in range(4):
    bob.rest(bob.palm(1.3, seed=i), land, at=[(2.6, -2.2), (3.0, -1.4), (-2.9, -2.0), (-3.3, 0.6)][i])
hut = bob.group('Hut', bob.box((0.6, 0.5, 0.4), on=0, mat='planks', bevel=0.01),
    bob.plate([(-0.42, 0), (0.42, 0), (0, 0.34)], 0.66, stand=True, at=(0, 0, 0.39), mat='#b5523a'),
    bob.box((0.14, 0.02, 0.26), at=(0, -0.255, 0.13), mat='dark wood'))
bob.rest(hut, land, at=(1.0, -2.3))
bob.air(bob.cloud(1.8, at=(-2.4, 0.8, 3.9), seed=1)); bob.air(bob.cloud(1.3, at=(2.6, 1.5, 3.5), seed=2))
bob.outdoor('morning', clouds=0)
bob.camera((32, 27), lens=60)
