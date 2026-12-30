import bob
g = bob.terrain(16, 1.2, 'hills', seed=3, flat=(0, 0, 3))
for i,(k,l,x,y) in enumerate([('round','summer',-5,2),('birch','yellow',-2.3,3),('real','summer',0.6,3.4),('wide','blossom',4.6,3)]):
    bob.rest(bob.tree(4, kind=k, leaves=l, seed=i+1), g, at=(x,y))
bob.rest(bob.pine(4.6, seed=2), g, at=(-4.8,-1.5))
bob.rest(bob.pine(4, seed=5, snow=True), g, at=(-2.8,-0.5))
bob.rest(bob.palm(4, seed=3), g, at=(3.2,-0.4))
bob.rest(bob.rock(1.1, seed=4), g, at=(0.4,-0.6))
bob.rest(bob.rock(0.7, seed=9, mat='granite'), g, at=(1.3,-1.4))
bob.rest(bob.bush(1.3, seed=2, berries='#c01020'), g, at=(-1,-1.8))
bob.rest(bob.mushroom(0.8), g, at=(0.4,-2.6))
for i,k in enumerate(['daisy','tulip','sunflower','rose']):
    bob.rest(bob.flower(1.0, kind=k, color=['#ffffff','#e84a6f','#f2b41f','#c0182c'][i]), g, at=(1.6+i*0.6,-3))
bob.outdoor('morning')
bob.camera((10, 14), lens=50)
