import bob

d = bob.animal('dragon', 1.4, colors=('#2f8f5b', '#e9d79a', '#c8432e'), cute=0.55)
bob.rig(d)
bob.pose(d, {'head': (0, 0, 22)})
land = bob.terrain(16, 1.2, kind='hills', seed=4, flat=(0, 0, 2.6))
bob.scenery(land)
bob.rest(d, on=land)
bob.scatter(land, [bob.rock(0.35, seed=1), bob.rock(0.5, seed=5)], 26, seed=3, where=lambda x, y, z: abs(x) + abs(y) > 2.8)
bob.outdoor('sunset')
bob.camera('three quarter', focus=[d], fill=0.7, blur=0.15)
