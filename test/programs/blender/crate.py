import bob
body = bob.box((1.2, 0.8, 0.7), at=(0, 0, 0.42), bevel=0.03, mat=bob.mat('worn paint', '#4a5a4f'), name='Crate')
for s in (-1, 1):
    bob.cut(body, bob.box((0.8, 0.06, 0.36), at=(0, s * 0.4, 0.42), bevel=0))
    bob.box((0.74, 0.03, 0.30), at=(0, s * 0.372, 0.42), bevel=0.012, mat=bob.mat('worn paint', '#d9822b'))
    for i in range(5):
        bob.box((0.03, 0.02, 0.22), at=(-0.2 + i * 0.1, s * 0.392, 0.42), bevel=0.006, mat='gunmetal')
    bob.box((0.16, 0.01, 0.03), at=(0.28, s * 0.39, 0.52), bevel=0.003, mat=bob.mat('glow', '#35d0ff', glow=5))
frame = bob.mat('gunmetal')
for x in (-1, 1):
    for y in (-1, 1):
        bob.box((0.14, 0.14, 0.80), at=(x * 0.56, y * 0.36, 0.42), bevel=0.025, mat=frame)
        bob.cylinder(0.022, 0.02, at=(x * 0.56, y * 0.435, 0.72), axis='y', sides=6, mat='steel')
        bob.cylinder(0.022, 0.02, at=(x * 0.56, y * 0.435, 0.12), axis='y', sides=6, mat='steel')
    for z in (0.07, 0.77):
        bob.box((0.09, 0.62, 0.09), at=(x * 0.585, 0, z), bevel=0.02, mat=frame)
    bob.tube([(x * 0.60, -0.14, 0.46), (x * 0.68, -0.13, 0.46), (x * 0.68, 0.13, 0.46), (x * 0.60, 0.14, 0.46)], 0.018, curve=False, mat='steel')
bob.box((0.9, 0.5, 0.05), at=(0, 0, 0.785), bevel=0.02, mat=frame)
bob.cylinder(0.12, 0.05, at=(0, 0, 0.82), mat='steel', bevel=0.012)
bob.torus(0.085, 0.01, at=(0, 0, 0.846), mat=bob.mat('glow', '#35d0ff', glow=5))
bob.studio('dramatic')
bob.camera((32, 20))
