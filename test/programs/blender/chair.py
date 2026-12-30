import bob
oak = bob.mat('oak')
seat = bob.box((0.46, 0.44, 0.035), at=(0, 0, 0.45), bevel=0.012, mat=oak, name='Seat')
for x in (-0.19, 0.19):
    bob.capsule((x, -0.18, 0.44), (x * 1.12, -0.21, 0.01), 0.018, 0.013, mat=oak, name='Front leg')
    bob.tube([(x * 1.1, 0.24, 0.0), (x, 0.19, 0.45), (x, 0.25, 0.92)], [0.014, 0.019, 0.013], mat=oak, name='Back leg')
    bob.capsule((x * 1.05, -0.19, 0.2), (x * 1.05, 0.2, 0.2), 0.009, mat=oak, name='Side rail')
bob.box((0.40, 0.02, 0.09), at=(0, 0.243, 0.85), rot=(-7, 0, 0), bevel=0.008, mat=oak, name='Top rail')
for i in range(5):
    x = -0.13 + i * 0.065
    bob.tube([(x, 0.19, 0.46), (x, 0.205, 0.65), (x, 0.24, 0.83)], 0.007, mat=oak, name='Spindle')
bob.studio('soft')
bob.camera((35, 14))
