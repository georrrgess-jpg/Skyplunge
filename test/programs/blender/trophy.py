import bob, math
gold = bob.mat('gold', rough=0.14)
base_h = 0.07
base = bob.lathe([(0, 0), (0.075, 0), (0.078, 0.004), (0.078, 0.014), (0.068, 0.020), (0.066, base_h - 0.008), (0.070, base_h - 0.004), (0.068, base_h), (0, base_h)], mat='black marble', name='Base')
z = base_h - 0.001
cup = bob.lathe([(0, 0), (0.050, 0), (0.052, 0.005), (0.044, 0.012), (0.022, 0.022), (0.012, 0.036), (0.010, 0.052), (0.019, 0.060), (0.019, 0.066), (0.011, 0.074), (0.014, 0.084), (0.040, 0.100), (0.060, 0.130), (0.068, 0.170), (0.070, 0.205), (0.076, 0.222), (0.079, 0.225), (0.077, 0.228), (0.073, 0.226), (0.066, 0.205), (0.064, 0.170), (0.056, 0.133), (0.036, 0.106), (0, 0.098)], at=(0, 0, z), mat=gold, name='Cup')
bob.torus(0.0695, 0.0022, at=(0, 0, z + 0.196), mat=gold, name='Band')
for s in (-1, 1):
    bob.tube([(s * 0.066, 0, z + 0.200), (s * 0.095, 0, z + 0.212), (s * 0.118, 0, z + 0.190), (s * 0.110, 0, z + 0.150), (s * 0.080, 0, z + 0.128), (s * 0.056, 0, z + 0.128)], [0.005, 0.006, 0.007, 0.006, 0.005, 0.005], mat=gold, name='Handle')
    bob.sphere(0.008, at=(s * 0.100, 0, z + 0.216), mat=gold, name='Knob')
star = bob.plate(bob.star(5, 0.022), 0.006, stand=True, at=(0, -0.070, z + 0.165), mat=bob.mat('gold', '#fff0b0', rough=0.3), name='Star')
flute = bob.sphere((0.004, 0.003, 0.016), at=(0.047, 0, z + 0.112), rot=(0, 42, 0), mat=gold, name='Leaf')
bob.ring(flute, 18)
plaque = bob.box((0.080, 0.012, 0.030), at=(0, -0.066, 0.042), mat=bob.mat('brushed steel', '#e8c35a'), name='Plaque')
front = bob.bounds(plaque).front
name = bob.text('EMMA', size=0.013, thick=0.004, font='serif', at=(0, front, 0.046), mat='#2a1c08', name='Name')
line = bob.text('CHAMPION 2026', size=0.0055, thick=0.004, font='bold', at=(0, front, 0.0345), mat='#2a1c08', name='Line')
bob.cut(plaque, name, line)
bob.studio('dark')
bob.camera((18, 10), blur=0.1)
