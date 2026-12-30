import bob
ring = bob.torus(0.62, 0.085, axis='y', at=(0, 0, 0.75), mat='gold', name='Ring')
wing = bob.plate([(-0.36, 0.60), (0.36, 0.98), (0.10, 0.44), (0.02, 0.62), (-0.10, 0.50), (-0.09, 0.70)], 0.13, stand=True, bevel=0.018, mat=bob.mat('glossy plastic', '#f04e3e'), name='Bird')
name = bob.text('NORTHWIND', size=0.36, thick=0.09, font='bold', mat='gold', name='Name')
bob.move(name, to=(0, 0, -0.18))
line = bob.box((2.9, 0.05, 0.03), at=(0, 0, -0.32), mat='brushed steel', name='Line')
bob.air(ring); bob.air(wing); bob.air(name); bob.air(line)
bob.studio('dark')
bob.camera((-14, 5), lens=60)
