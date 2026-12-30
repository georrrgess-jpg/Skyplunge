import bob, random, math
random.seed(3)
W, D, H = 3.6, 3.2, 2.5
CH, CD = .90, .60        # worktop height and depth
yb, xl = D / 2, -W / 2
green = bob.mat('painted wood', '#6f8f7a')
cream, brass, oak = '#f3e9d7', 'brass', 'oak'
bob.room((W, D, H), floor='planks', wall='#f2e4cb', windows=[('back', .25, 1.05, 1.2, 1.05)])
def cabinet(x, w, y=yb - CD / 2, z=.10, h=CH - .14, d=CD - .02, doors=1):
    ps = [bob.box((w - .004, d, h), at=(0, 0, h / 2), bevel=.003, mat=green, name='Carcass')]
    dw = w / doors
    for i in range(doors):
        cx = -w / 2 + dw * (i + .5)
        ps.append(bob.box((dw - .012, .02, h - .012), at=(cx, -d / 2 - .009, h / 2), bevel=.003, mat=green, name='Door'))
        ps.append(bob.box((dw - .13, .008, h - .14), at=(cx, -d / 2 - .021, h / 2), bevel=.003, mat=bob.mat('painted wood', '#7c9c87'), name='Panel'))
        ps.append(bob.sphere(.014, at=(cx + (dw / 2 - .045) * (1 if i % 2 == 0 else -1), -d / 2 - .032, h * (.85 if z < 1 else .15)), mat=brass, name='Knob'))
    return bob.group('Cabinet', *ps, at=(x, y, z))
x0 = xl + .02
cabinet(x0 + .3, .6); cabinet(x0 + 1.0, .8, doors=2)
cabinet(x0 + 1.8 + .6, .4); cabinet(x0 + 2.6 + .48, .96, doors=2)
bob.box((W - .04, CD - .08, .10), at=(0, yb - CD / 2 + .04, .05), mat='#3b4a41', name='Plinth')
# stove between them
sx = x0 + 1.8
stove = [bob.box((.60 * 1.32, CD, .80), at=(0, 0, .40), bevel=.01, mat=bob.mat('glossy plastic', cream), name='Stove body'),
         bob.box((.56, .02, .36), at=(0, -CD / 2 - .008, .36), bevel=.01, mat='black marble', name='Oven window'),
         bob.capsule((-.27, -CD / 2 - .045, .60), (.27, -CD / 2 - .045, .60), .012, mat=brass, name='Oven handle')]
for s in (-1, 1): stove.append(bob.cylinder(.008, .05, axis='y', at=(s * .24, -CD / 2 - .022, .60), mat=brass, name='Handle foot'))
for i in range(4): stove.append(bob.cylinder(.02, .03, axis='y', at=(-.24 + i * .16, -CD / 2 - .012, .71), mat=brass, name='Oven knob'))
bob.group('Stove', *stove, at=(sx, yb - CD / 2, .08))
wt = bob.box((W - .02, CD + .03, .04), at=(0, yb - CD / 2 - .015, CH - .02), bevel=.005, mat=oak, name='Worktop')
hob = bob.box((.58, .5, .008), on=wt, at=(sx, yb - CD / 2, 0), mat=bob.mat('glossy plastic', '#141414'), name='Hob')
tiles = bob.box((W - .02, .015, .14), at=(0, yb - .007, CH + .07), mat='tiles', name='Splashback')
# kettle on the hob
k = [bob.lathe([(0, 0), (.095, 0), (.105, .02), (.09, .10), (.055, .145), (0, .155)], curve=False, mat=bob.mat('glossy plastic', '#c9472f'), name='Kettle body'),
     bob.sphere(.014, at=(0, 0, .165), mat='ebony', name='Lid knob'),
     bob.tube([(.085, 0, .06), (.13, 0, .09), (.15, 0, .135)], [.02, .015, .011], mat=bob.mat('glossy plastic', '#c9472f'), name='Spout'),
     bob.tube([(-.07, 0, .11), (-.06, 0, .2), (.0, 0, .235), (.06, 0, .2), (.07, 0, .11)], .008, mat='ebony', name='Kettle handle')]
bob.group('Kettle', *k, at=(sx - .12, yb - .24, 0), on=hob)
bob.steam((sx + .035, yb - .24, 1.06), .3, .08)
# sink tap, plant and jars
tap = [bob.cylinder(.022, .03, at=(0, 0, .015), mat=brass, name='Tap foot'), bob.tube([(0, 0, .02), (0, 0, .25), (0, -.06, .31), (0, -.14, .29), (0, -.15, .22)], .011, mat=brass, name='Tap')]
bob.group('Kitchen tap', *tap, at=(1.05, yb - .12, 0), on=wt)
pl = bob.plant(.28, kind='fern'); bob.rest(pl, on=wt, at=(1.55, yb - .22))
for i, c in enumerate(('#e0b04c', '#b5653a', '#7b5a3c')):
    h = .13 + .03 * i
    j = bob.group('Jar %d' % (i + 1), bob.cylinder(.045, h, at=(0, 0, h / 2), mat='ceramic', name='Jar'), bob.cylinder(.047, .02, at=(0, 0, h + .008), mat='bamboo', name='Lid'), bob.cylinder(.0455, .04, at=(0, 0, h / 2), mat=c, name='Label'))
    bob.rest(j, on=wt, at=(xl + .14 + i * .12, yb - .16))
bob.rest(bob.group('Board', bob.box((.28, .2, .02), mat='walnut', name='Chopping board'), at=(0, 0, 0)), on=wt, at=(-1.05, yb - .4))
loaf = bob.loft([(-.09, 0, .04, .035, .03), (-.05, 0, .045, .05, .045), (.05, 0, .045, .05, .045), (.09, 0, .04, .035, .03)], mat='bread', name='Loaf')
bob.rest(loaf, on=bob.got('Board'), at=(-1.05, yb - .4))
# shelf left of the window
sh = bob.box((.8, .2, .03), at=(-1.2, yb - .10, 1.62), mat=oak, name='Shelf')
for i in range(4):
    m = bob.lathe([(0, 0), (.03, 0), (.038, .01), (.04, .09), (.036, .09), (.033, .012), (0, .01)], mat=bob.mat('ceramic', ('#c9472f', '#f3e9d7', '#e0b04c', '#6f8f7a')[i]), name='Cup')
    bob.rest(m, on=sh, at=(-1.5 + i * .19, yb - .1))
sh2 = bob.box((.8, .2, .03), at=(-1.2, yb - .10, 1.98), mat=oak, name='Upper shelf')
for i in range(5): bob.rest(bob.cylinder(.075, .012, mat='ceramic', name='Plate'), on=sh2 if i == 0 else bob.got('Plate'), at=(-1.4, yb - .1))
bob.rest(bob.books(5), on=sh2, at=(-1.05, yb - .1))
bob.move(bob.curtain((1.6, 1.3)), to=(.25, yb - .09, 1.0))
# table with chairs
tx, ty, th = .35, -.25, .75
bob.cylinder(.48, .035, at=(tx, ty, th - .0175), mat=oak, name='Table top')
bob.lathe([(.2, 0), (.2, .03), (.05, .08), (.04, .3), (.06, .45), (.04, .6), (.12, .73), (0, .73), (0, 0)], at=(tx, ty, 0), mat=bob.mat('painted wood', cream), name='Table leg')
def chair(x, y, a):
    ps = [bob.box((.40, .40, .03), at=(0, 0, .45), mat=oak, bevel=.012, name='Seat'), bob.cushion((.37, .37, .05), at=(0, 0, .485), mat=bob.mat('linen', '#c9472f'), name='Seat cushion')]
    for sx2 in (-1, 1):
        ps.append(bob.capsule((sx2 * .17, -.17, .012), (sx2 * .16, -.16, .44), .014, .018, mat=oak, name='Front leg'))
        ps.append(bob.capsule((sx2 * .18, .2, .012), (sx2 * .17, .18, .9), .014, .017, mat=oak, name='Back post'))
    for z in (.62, .74, .86): ps.append(bob.box((.35, .018, .05), at=(0, .187, z), mat=oak, name='Slat'))
    bob.group('Chair', *ps, at=(x, y, 0), rot=(0, 0, a))
chair(tx - .68, ty + .05, 80); chair(tx + .66, ty + .15, -75)
bowl = bob.lathe([(0, 0), (.06, 0), (.13, .07), (.125, .07), (.055, .008), (0, .008)], mat='stoneware', name='Bowl')
bob.rest(bowl, on=bob.got('Table top'), at=(tx, ty))
fr = [bob.sphere(.036, at=(tx + .035 * math.cos(i * 2.1), ty + .035 * math.sin(i * 2.1), th + .1 + i * .06), mat=bob.mat('wax', ('#d5392c', '#e7a02b', '#7fae3c')[i % 3]), name='Fruit') for i in range(6)]
bob.settle(fr, on=bowl)
lp = bob.lamp(.5, kind='hanging'); bob.move(lp, to=(tx, ty, H - .5))
bob.plate(bob.circle(.8), .012, at=(tx, ty, .007), mat=bob.mat('wool', '#d8a15e'), name='Rug')
bob.interior('day')
bob.camera((18, 14), fill=.95, lens=35)
