import bob
bob.units('mm')
width, wall, lean = 72, 5, 65
# side outline of a one piece stand, lies flat on its side in the printer if wanted; here it stands on its foot
side = [(-46, 0), (44, 0), (44, 5), (20, 5), (6.5, 34), (-1, 50), (24, 104), (19, 107), (-7, 51), (-33, 14), (-41, 24), (-46, 21)]
body = bob.plate(side, width, at=(0, 0, 0), stand=True, bevel=1.2, mat=bob.mat('matte plastic', '#e8743b'), name='Stand')
bob.turn(body, (0, 0, 90))
slot = bob.box((14, 14, 60), at=(0, -34, 10), bevel=3)
bob.cut(body, slot)
bob.rest(body)
bob.studio('product')
bob.camera('three quarter')
