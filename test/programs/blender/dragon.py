import bob, math
main, belly, horn = '#3fae8a', '#f6e3a8', '#f2c14e'
skin = bob.mat('scales', main, scale=1.5)
body = bob.sphere((0.17, 0.16, 0.21), at=(0, 0, 0.24), mat=skin, name='Torso')
tummy = bob.sphere((0.125, 0.10, 0.165), at=(0, -0.085, 0.225), mat=belly, name='Tummy')
neck = bob.capsule((0, 0, 0.36), (0, -0.03, 0.50), 0.10, 0.09, mat=skin)
head = bob.sphere((0.175, 0.16, 0.15), at=(0, -0.05, 0.58), mat=skin, name='Skull')
snout = bob.sphere((0.105, 0.09, 0.07), at=(0, -0.19, 0.545), mat=skin, name='Snout')
tail = bob.tube([(0, 0.10, 0.15), (0.04, 0.26, 0.08), (0.18, 0.36, 0.06), (0.32, 0.30, 0.09), (0.37, 0.20, 0.16)], [0.10, 0.075, 0.05, 0.035, 0.018], mat=skin, name='Tail')
parts = [body, tummy, neck, head, snout, tail]
for s in (-1, 1):
    parts.append(bob.sphere((0.075, 0.10, 0.085), at=(s * 0.13, -0.03, 0.10), mat=skin))
    parts.append(bob.sphere((0.055, 0.085, 0.04), at=(s * 0.13, -0.12, 0.04), mat=skin))
    parts.append(bob.capsule((s * 0.13, -0.05, 0.34), (s * 0.17, -0.17, 0.27), 0.042, 0.034, mat=skin))
dragon = bob.fuse(*parts, detail=170, soft=5, blend=0.5)
extras = []
for s in (-1, 1):
    eye = bob.sphere((0.040, 0.022, 0.050), at=(s * 0.078, -0.35, 0.615), mat='eye', name='Eye')
    bob.stick(eye, dragon, way=(0, 1, 0), sink=0.012)
    b = bob.bounds(eye)
    glint = bob.sphere(0.010, at=(b.centre[0] + 0.012, b.front - 0.0, b.centre[2] + 0.018), mat='#ffffff', name='Glint')
    nos = bob.sphere((0.009, 0.006, 0.007), at=(s * 0.035, -0.35, 0.565), mat='#1f5c49', name='Nostril')
    bob.stick(nos, dragon, way=(0, 1, 0), sink=0.003)
    cheek = bob.sphere((0.024, 0.008, 0.016), at=(s * 0.115, -0.35, 0.55), mat='#f08a8a', name='Cheek')
    bob.stick(cheek, dragon, way=(0, 1, 0), sink=0.005)
    bob.tube([(s * 0.08, -0.01, 0.69), (s * 0.11, 0.02, 0.76), (s * 0.12, 0.06, 0.82)], [0.028, 0.02, 0.005], mat=horn, name='Horn')
    ear = bob.plate([(0, 0), (0.09, 0.05), (0.12, 0.0), (0.09, -0.02), (0.05, -0.05)], 0.02, stand=True, curve=True, mat='#e8846b', name='Ear')
    ear2 = bob.group('Ear' + str(s), ear, at=(s * 0.15, -0.03, 0.60), rot=(0, 0, 0), scale=(s, 1, 1))
    # wings: bones and membrane
    root, wrist = (s * 0.08, 0.12, 0.36), (s * 0.27, 0.20, 0.62)
    tips = [(s * 0.56, 0.22, 0.60), (s * 0.50, 0.22, 0.42), (s * 0.34, 0.20, 0.30)]
    bob.tube([root, (s * 0.15, 0.17, 0.52), wrist], [0.024, 0.02, 0.016], mat=skin, name='Wing arm')
    for t in tips:
        bob.tube([wrist, ((wrist[0] + t[0]) / 2 + s * 0.02, 0.21, (wrist[2] + t[2]) / 2 + 0.02), t], [0.013, 0.01, 0.004], mat=skin, name='Wing finger')
    outline = [(0.08, 0.36), (0.15, 0.52), (0.27, 0.62), (0.42, 0.63), (0.56, 0.60), (0.50, 0.52), (0.50, 0.42), (0.41, 0.39), (0.34, 0.30), (0.24, 0.32), (0.12, 0.28)]
    bob.plate([(s * x, z) for x, z in outline], 0.012, stand=True, at=(0, 0.205, 0), mat='#e8846b', name='Membrane')
    for i in range(3):
        cl = bob.cone(0.012, 0.03, at=(s * 0.13 + (i - 1) * 0.032, -0.205, 0.03), rot=(90, 0, 0), mat=horn, name='Claw')
for i, (y, z, r) in enumerate([(0.02, 0.73, .035), (0.09, 0.66, .04), (0.11, 0.56, .04), (0.12, 0.46, .045), (0.17, 0.33, .05), (0.20, 0.23, .045)]):
    bob.cone(r, r * 2, at=(0, y, z), rot=(-10 - i * 14, 0, 0), sides=8, mat=horn, name='Spike')
bob.cone(0.05, 0.10, at=(0.385, 0.17, 0.21), rot=(20, 10, 0), sides=6, mat='#e8846b', name='Tail tip')
bob.tube([(-0.05, -0.262, 0.525), (0, -0.276, 0.512), (0.05, -0.262, 0.525)], 0.005, mat='#1f5c49', name='Smile')
bob.studio('soft', floor='#cfe6f2')
bob.camera((25, 14), blur=0.1)
