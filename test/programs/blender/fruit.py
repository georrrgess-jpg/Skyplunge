import bob, random
random.seed(2)
bowl = bob.lathe([(0, 0), (0.08, 0), (0.15, 0.05), (0.175, 0.11), (0.168, 0.11), (0.14, 0.055), (0.075, 0.012), (0, 0.012)], curve=True, mat='ceramic', name='Bowl')
fruit = []
for i in range(9):
    c = ['#d8372a', '#7fb23a', '#f0b429'][i % 3]
    f = bob.sphere(0.037, at=(random.uniform(-.05, .05), random.uniform(-.05, .05), 0.12 + i * 0.075), mat=bob.mat('glossy plastic', c), name='Apple')
    fruit.append(f)
bob.settle(fruit, on=[bowl], seconds=3)
t = bob.box((0.9, 0.6, 0.04), at=(0, 0, -0.02), mat='oak', bevel=0.004, name='Table')
cl = bob.drape(t, (1.3, 1.0), thick=0.004, mat=bob.mat('linen', '#dfe8ee'))
bob.move([bowl] + fruit, by=(0, 0, 0.005))
bob.studio('warm')
bob.camera('high', focus=[bowl] + fruit + [t])
