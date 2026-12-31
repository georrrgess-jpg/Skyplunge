import bob

bob.tent()
bob.campfire(at=(1.9, -1.8, 0))
bob.pine(5, at=(-2.6, 2.6, 0))
bob.pine(6, at=(1.5, 4, 0))
bob.person(1.7, pose='sit', at=(3.1, -1.2, 0), rot=(0, 0, -60))
bob.guitar(1.0, at=(-1.5, -0.9, 0), rot=(-14, 0, 20))
bob.outdoor('night', ground='grass')
bob.camera('three quarter')
