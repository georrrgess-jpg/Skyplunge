import bob, math, random
random.seed(4)
r1, h1, r2, h2, plate_h = 0.13, 0.085, 0.085, 0.07, 0.10
cream, choc, pink = bob.mat('cream', '#fff3e2'), bob.mat('chocolate'), bob.mat('cream', '#f29bb2')
bob.lathe([(0, 0), (0.075, 0), (0.078, 0.006), (0.03, 0.02), (0.014, 0.045), (0.018, plate_h - 0.014), (0.165, plate_h - 0.008), (0.172, plate_h + 0.006), (0.166, plate_h + 0.006), (0.158, plate_h), (0, plate_h)], mat='ceramic', name='Stand')
def tier(r, h, z, m, name):
    return bob.lathe([(0, 0), (r - 0.004, 0), (r, 0.004), (r, h - 0.010), (r - 0.003, h - 0.003), (r - 0.010, h), (0, h)], at=(0, 0, z), mat=m, name=name)
low = tier(r1, h1, plate_h - 0.001, pink, 'Lower tier')
z1 = plate_h + h1 - 0.001
up = tier(r2, h2, z1 - 0.001, cream, 'Upper tier')
z2 = z1 + h2 - 0.001
# chocolate that runs down
def drip(r, z, n, name):
    parts = [bob.lathe([(0, -0.004), (r + 0.002, -0.006), (r + 0.004, 0), (r, 0.005), (0, 0.006)], at=(0, 0, z), mat=choc)]
    for i in range(n):
        a = 2 * math.pi * i / n
        l = random.uniform(0.015, 0.042)
        x, y = math.cos(a) * (r + 0.001), math.sin(a) * (r + 0.001)
        parts.append(bob.capsule((x, y, z), (x, y, z - l), 0.0055, 0.007, mat=choc))
    return bob.join(*parts)
drip(r2, z2, 20, 'Icing')
def pearls(r, z, n, size, m):
    p = bob.sphere(size, at=(r, 0, z), mat=m, name='Pearl')
    bob.ring(p, n)
pearls(r1 + 0.004, plate_h + 0.008, 48, 0.010, cream)
pearls(r2 + 0.004, z1 + 0.007, 34, 0.009, pink)
# cream rosettes with strawberries on the lower edge
for i in range(10):
    a = 2 * math.pi * i / 10
    x, y = math.cos(a) * 0.112, math.sin(a) * 0.112
    bob.lathe([(0, 0), (0.013, 0), (0.014, 0.004), (0.010, 0.009), (0.005, 0.014), (0, 0.016)], at=(x, y, z1 - 0.001), mat=cream, name='Rosette')
    bob.sphere((0.008, 0.008, 0.009), at=(x, y, z1 + 0.018), mat='#c8202f', name='Cherry')
top = z2 + 0.006
cols = ['#e2574c', '#3c8fd0', '#f0b429', '#58a869', '#9b6bc4']
for i in range(5):
    a = 2 * math.pi * (i + 0.25) / 5
    x, y = math.cos(a) * 0.05, math.sin(a) * 0.05
    bob.cylinder(0.0045, 0.06, at=(x, y, 0), on=top - 0.002, mat=bob.mat('wax', cols[i]), name='Candle')
    for k in range(3):
        bob.torus(0.0045, 0.0009, at=(x, y, top + 0.012 + k * 0.016), mat='#ffffff', name='Stripe')
    bob.cylinder(0.0007, 0.008, at=(x, y, top + 0.061), mat='#222222', name='Wick')
    bob.flame((x, y, top + 0.062), 0.022)
up_b = bob.sphere(0.0022, mat='#3c8fd0', name='Sprinkle a')
sp = [up_b, bob.sphere(0.0022, mat='#f0b429', name='Sprinkle b'), bob.sphere(0.0022, mat='#ffffff', name='Sprinkle c')]
bob.scatter(up, sp, 60, seed=3, where=lambda x, y, z: z > z2 - 0.002, gap=0.005)
bob.studio('warm', floor='#7a4a5e')
bob.camera((25, 18), blur=0.15)
