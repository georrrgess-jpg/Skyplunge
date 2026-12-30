import bob, math
L, R = 24.0, 4.2    # envelope length (x) and radius
canvas = bob.mat('leather', '#a8623a', scale=3)
brass, copper, wood, iron = 'brass', 'copper', 'walnut', 'gunmetal'
def rad(t):   # t from -1 (tail) to 1 (nose)
    return R * max(0, 1 - abs(t) ** 2.4) ** .62
secs = [(t * L / 2, 0, 0, max(.12, rad(t)), max(.12, rad(t))) for t in [-1, -.97, -.9, -.78, -.6, -.4, -.2, 0, .2, .4, .6, .78, .9, .97, 1]]
env = [bob.loft(secs, mat=canvas, name='Envelope')]
for t in (-.78, -.52, -.26, 0, .26, .52, .78):
    env.append(bob.torus(rad(t) + .01, .11, axis='x', at=(t * L / 2, 0, 0), mat=brass, name='Rib'))
for k in range(8):
    a = math.radians(k * 45 + 22.5)
    env.append(bob.tube([(t * L / 2, math.cos(a) * (rad(t) + .02), math.sin(a) * (rad(t) + .02)) for t in [-.96, -.8, -.6, -.4, -.2, 0, .2, .4, .6, .8, .96]], .05, mat=copper, name='Stringer'))
env.append(bob.lathe([(0, -.2), (1.25, -.2), (1.1, .3), (.6, .8), (.12, 1.2), (.1, 2.2), (0, 2.3)], at=(L / 2 - .75, 0, 0), rot=(0, 90, 0), mat=brass, name='Nose cap'))
# fins at the tail
fin = [(-3.4, 0), (0, 0), (-1.2, 2.6), (-3.8, 3.2)]
for k in range(4):
    f = bob.plate(fin, .14, stand=True, mat=bob.mat('leather', '#7c3324', scale=3), name='Fin')
    f2 = bob.tube([(x, 0, z) for x, z in fin], .08, curve=False, closed=True, mat=brass, name='Fin frame')
    g = bob.group('Tail fin %d' % (k + 1), f, f2, at=(-L / 2 + 3.2, math.sin(math.radians(k * 90)) * -1.7, math.cos(math.radians(k * 90)) * 1.7), rot=(k * 90, 0, 0))
    env.append(g)
# gondola: a small ship
gz = -7.4
hull = bob.loft([(-5.2, 0, gz + .5, .9, .75), (-4, 0, gz + .1, 1.3, 1.1), (-1, 0, gz, 1.5, 1.25), (2, 0, gz, 1.45, 1.2), (4.4, 0, gz + .3, .85, .9), (6, 0, gz + .9, .12, .3)], square=.45, mat='planks', name='Hull')
hull2 = [bob.box((9.2, 3.1, .16), at=(-.6, 0, gz + 1.15), mat=wood, name='Deck'),
         bob.box((4.2, 2.3, 1.6), at=(-1.8, 0, gz + 1.95), mat=wood, bevel=.08, name='Cabin'),
         bob.box((4.7, 2.7, .18), at=(-1.8, 0, gz + 2.82), mat=copper, name='Cabin roof')]
for i in range(4):
    x = -3.3 + i * 1.0
    hull2.append(bob.cylinder(.32, .12, axis='y', at=(x, -1.17, gz + 2.05), mat='lamp', name='Porthole glass'))
    hull2.append(bob.torus(.34, .06, axis='y', at=(x, -1.2, gz + 2.05), mat=brass, name='Porthole ring'))
for s in (-1, 1):
    hull2.append(bob.tube([(-5, s * 1.45, gz + 1.95), (0, s * 1.5, gz + 1.95), (3.9, s * 1.45, gz + 1.95)], .05, mat=brass, name='Rail'))
    for i in range(10):
        hull2.append(bob.cylinder(.03, .85, at=(-4.9 + i * .97, s * 1.47, gz + 1.58), mat=brass, name='Rail post'))
# funnel
hull2.append(bob.lathe([(.32, 0), (.3, 1.6), (.42, 1.75), (.36, 1.75), (.24, 1.55), (.24, 0)], at=(-3.2, 0, gz + 2.8), mat=copper, name='Funnel'))
# wheel at the bow
hull2 += [bob.torus(.42, .04, axis='x', at=(2.2, 0, gz + 2.05), mat=wood, name='Helm'), bob.box((.14, .14, 1.0), at=(2.3, 0, gz + 1.7), mat=wood, name='Helm post')]
hull2 += [bob.capsule((2.2, 0, gz + 2.05), (2.2, .5 * math.cos(k * 1.047), gz + 2.05 + .5 * math.sin(k * 1.047)), .022, mat=wood, name='Helm spoke') for k in range(6)]
# ropes
for x in (-4.6, -1.5, 1.6, 3.8):
    for s in (-1, 1):
        t = x * 1.35 / (L / 2)
        r = rad(t)
        bob.tube([(x, s * 1.45, gz + 1.2), (x * 1.35, s * r * .72, -r * .7)], .045, curve=False, mat='#3a2a1e', name='Rope')
# engines with propellers
def engine(s):
    y = s * 3.0
    n = bob.group('Engine', bob.lathe([(0, -1.1), (.35, -1.0), (.55, -.5), (.6, .2), (.45, .8), (.2, 1.05), (0, 1.1)], rot=(0, -90, 0), mat=copper, name='Nacelle'),
                  bob.torus(.6, .05, axis='x', at=(-.1, 0, 0), mat=brass, name='Nacelle ring'), bob.gear(.42, 14, .12, at=(.7, 0, 0), rot=(0, 90, 0), mat=brass, name='Gear'),
                  at=(-1.6, y, gz + .6))
    blades = [bob.loft([(0, 0, .1, .1, .06), (0, 0, .7, .22, .04), (0, 0, 1.45, .16, .03)], rot=(0, 0, 60), mat=wood, name='Blade')]
    hub = bob.sphere(.2, mat=brass, name='Hub')
    b = blades[0]
    bs = bob.ring(b, 4, axis='x', about=(0, 0, 0))
    bob.group('Propeller', hub, bs, at=(-2.85, y, gz + .6))
    bob.capsule((-1.6, s * 1.3, gz + .5), (-1.6, s * 2.6, gz + .6), .12, mat=iron, name='Outrigger')
engine(1); engine(-1)
# lantern under the bow, big gears on the side
bob.tube([(5.6, 0, gz + 1.0), (6.5, 0, gz + 1.3), (6.7, 0, gz + .8)], .05, mat=brass, name='Lantern arm')
bob.cylinder(.18, .4, at=(6.7, 0, gz + .6), mat='lamp', name='Lantern')
bob.gear(.8, 18, .14, at=(1.6, -1.52, gz + .25), rot=(90, 0, 0), mat=brass, name='Side gear')
bob.gear(.48, 11, .14, at=(2.8, -1.45, gz + .55), rot=(90, 0, 0), mat=copper, name='Side gear small')
for x, y, z, s in [(-12, 16, -10, 7), (14, 20, 4, 6), (2, 26, -13, 9), (10, 6, -14, 5)]:
    bob.scenery(bob.move(bob.cloud(s), to=(x, y, z)))
bob.air(bob.got('Envelope'))
bob.outdoor('sunset', ground=None)
bob.camera((-32, 2), fill=.86, lens=55)
