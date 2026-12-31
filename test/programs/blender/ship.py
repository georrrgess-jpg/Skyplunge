import bob

ship = bob.boat(14, kind='pirate')
bob.move(ship, by=(0, 0, -0.7))
bob.scenery(bob.water(160, z=0))
bob.outdoor('sunset')
bob.camera('three quarter', focus=[ship])
