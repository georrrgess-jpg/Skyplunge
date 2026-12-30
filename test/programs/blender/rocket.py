import bob
white, red = bob.mat('car paint', '#eef0f2'), bob.mat('car paint', '#d63a2f')
body = bob.lathe([(0, 0.55), (0.30, 0.55), (0.42, 0.95), (0.50, 1.7), (0.47, 2.5), (0.33, 3.1), (0, 3.1)], curve=False, mat=white, name='Body', soft=1)
nose = bob.lathe([(0.335, 3.08), (0.24, 3.42), (0.11, 3.70), (0, 3.80)], curve=True, mat=red, name='Nose')
band = bob.torus(0.505, 0.022, at=(0, 0, 1.72), mat=red, name='Band')
port = bob.torus(0.17, 0.035, axis='y', at=(0, -0.475, 2.25), mat='brass', name='Window rim')
glass = bob.sphere((0.16, 0.05, 0.16), at=(0, -0.46, 2.25), mat=bob.mat('glossy plastic', '#1c3e63'), name='Window')
nozzle = bob.lathe([(0.16, 0.56), (0.25, 0.30), (0.235, 0.30), (0.145, 0.56)], mat='gunmetal', name='Nozzle')
fin = bob.plate([(0.36, 1.35), (0.62, 1.0), (0.86, 0.30), (0.80, 0.12), (0.62, 0.42), (0.34, 0.72)], 0.055, stand=True, bevel=0.015, mat=red, name='Fin')
fins = bob.ring(fin, 4)
fire = bob.flame((0, 0, 0.36), 1.3, down=True)
rocket = bob.group('Rocket', body, nose, band, port, glass, nozzle, *fins, fire, on=None)
pad = bob.cylinder(1.5, 0.16, at=(0, 0, -0.08), mat='concrete', bevel=0.03, name='Pad')
for i in range(9):
    a = i * 40
    import math
    c = bob.cloud(0.75 + 0.25 * (i % 3))
    bob.move(c, to=(math.cos(math.radians(a)) * 1.5, math.sin(math.radians(a)) * 1.5, 0.12))
    bob.animate(c, {0: {'size': 0.05}, 0.5: {'size': 0.2}, 2.2: {'size': 1.0}, 4: {'size': 1.25}})
bob.animate(rocket, {0: {'at': (0, 0, 0)}, 0.6: {'at': (0, 0, 0.02)}, 4: {'at': (0, 0, 9)}}, ease='accelerate')
bob.outdoor('morning', ground='grass')
bob.camera((25, 2), focus=[pad, rocket], follow=rocket, lens=40)
