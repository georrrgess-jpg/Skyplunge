import bob, math
W, D, H = .138, .034, .078
lea = bob.mat('leather', '#1d1a18', scale=2)
chrome = bob.mat('brushed steel', '#c9c7c0')
body = bob.box((W, D, H * .60), at=(0, 0, .010 + H * .30), bevel=.012, mat=lea, name='Leather body')
base = bob.box((W * 1.005, D * 1.03, .011), at=(0, 0, .0055), bevel=.003, mat=chrome, name='Base plate')
zt = .010 + H * .60
top = bob.box((W * 1.005, D * 1.03, .017), at=(0, 0, zt + .0075), bevel=.004, mat=chrome, name='Top plate')
ztop = zt + .016
# prism hump
hump = bob.loft([(0, 0, ztop - .004, .026, .0168), (0, 0, ztop + .006, .023, .016), (0, .001, ztop + .015, .013, .011)], square=.8, mat=chrome, name='Finder hump')
word = bob.text('BOBAR', size=.0085, thick=.0008, font='serif', at=(0, -.0175, ztop + .001), rot=(82, 0, 0), mat='#161412', name='Lettering')
# lens, turned, looking to -y
lz = .010 + H * .32
fy = -D / 2
def ring(r, y0, y1, mat, name, r2=None):
    return bob.cylinder(r, y1 - y0, axis='y', at=(0, fy - (y0 + y1) / 2, lz), mat=mat, name=name, bevel=.0007)
ring(.0315, -.002, .004, chrome, 'Mount')
ring(.0285, .003, .014, 'gunmetal', 'Aperture ring')
ring(.0305, .013, .026, chrome, 'Focus ring')
rib = bob.box((.0016, .011, .0014), at=(0, fy - .0195, lz + .0306), bevel=.0003, mat='gunmetal', name='Grip rib')
bob.ring(rib, 48, axis='y', about=(0, 0, lz))
barrel = bob.lathe([(.0275, 0), (.0275, .012), (.0265, .0135), (.0235, .0135), (.0215, .004), (.0, .004)], at=(0, fy - .025, lz), rot=(90, 0, 0), mat='gunmetal', name='Front barrel')
bob.torus(.0268, .0009, axis='y', at=(0, fy - .0375, lz), mat=chrome, name='Filter ring')
glass = bob.sphere((.0215, .006, .0215), at=(0, fy - .029, lz), mat=bob.mat('glossy plastic', '#151a3a', rough=.03), name='Front glass')
for i in range(12):
    a = math.radians(i * 30)
    bob.box((.0009, .0004, .0028), at=(math.sin(a) * .0286, fy - .008, lz + math.cos(a) * .0286), rot=(0, i * 30, 0), mat='#f1eee6', bevel=0, name='Aperture mark')
# dials and levers on top
def dial(x, r, h, name):
    d = bob.cylinder(r, h, at=(x, .001, ztop + h / 2 - .0005), bevel=.0006, mat=chrome, name=name)
    k = bob.box((.0007, .0012, h * .8), at=(x + r, .001, ztop + h / 2), bevel=0, mat='gunmetal', name=name + ' knurl')
    bob.ring(k, 36, axis='z', about=(x, .001, 0))
    bob.cylinder(r * .72, .0008, at=(x, .001, ztop + h - .0003), mat='#1b1917', name=name + ' disc')
dial(-.050, .0115, .009, 'Rewind knob')
dial(.036, .0090, .007, 'Shutter dial')
bob.cylinder(.0045, .006, at=(.053, -.006, ztop + .0025), mat='chrome', name='Release collar')
bob.cylinder(.0028, .006, at=(.053, -.006, ztop + .006), mat='#b3261e', name='Shutter release')
bob.tube([(.058, .004, ztop + .002), (.064, .012, ztop + .003), (.0685, .0165, ztop + .003)], .0018, mat=chrome, name='Advance lever')
# viewfinder windows, self timer, strap lugs
bob.box((.015, .003, .009), at=(-.040, fy - .0008, zt + .0075), bevel=.001, mat='#17191f', name='Finder window')
bob.box((.009, .003, .007), at=(.042, fy - .0008, zt + .0075), bevel=.001, mat=bob.mat('glossy plastic', '#39424d'), name='Meter window')
bob.capsule((.047, fy - .002, .043), (.047, fy - .002, .027), .0028, .0020, mat='chrome', name='Self timer')
bob.cylinder(.005, .004, axis='y', at=(.047, fy - .001, .043), mat='chrome', name='Timer pivot')
for s in (-1, 1):
    bob.torus(.0045, .0009, axis='x', at=(s * (W / 2 + .0008), 0, zt + .004), mat='chrome', name='Strap ring')
    bob.cylinder(.0028, .006, axis='x', at=(s * (W / 2), 0, zt + .008), mat='chrome', name='Strap lug')
bob.tube([(W / 2 + .001, 0, zt), (W / 2 + .02, .012, .02), (W / 2 + .02, .05, .0035), (.02, .075, .003), (-.05, .06, .003), (-W / 2 - .025, .045, .0035), (-W / 2 - .02, .01, .02), (-W / 2 - .001, 0, zt)], .0028, mat=bob.mat('leather', '#7a4526'), name='Strap')
bob.studio('product', floor='#c9b79c')
bob.camera((-26, 16), fill=.78, lens=85, blur=.15)
