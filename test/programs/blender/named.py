import bob
a = bob.person(1.7, name='Mia', rot=(0, 0, 25))
bob.wear(a, 'scarf', '#c0392b')
b = bob.animal('dog', 0.7, at=(1.1, 0, 0), name='Rex')
bob.wear(b, 'collar', '#2266cc')
b.name = 'Rexy'
bob.act(a, 'wave', 2)
bob.act(b, 'walk', 2)
bob.studio('bright')
