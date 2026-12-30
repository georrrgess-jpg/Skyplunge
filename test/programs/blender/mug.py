import bob
glaze = bob.mat('stoneware', '#3f6f86')
mug = bob.lathe([(0, 0), (0.036, 0), (0.040, 0.004), (0.041, 0.09), (0.0405, 0.095), (0.038, 0.095), (0.0372, 0.09), (0.036, 0.012), (0, 0.009)], bevel=0.0012, mat=glaze, name='Mug')
bob.tube([(0.038, 0, 0.078), (0.060, 0, 0.080), (0.070, 0, 0.055), (0.058, 0, 0.026), (0.038, 0, 0.022)], 0.0058, mat=glaze, name='Handle')
bob.lathe([(0, 0.080), (0.0369, 0.080), (0.0369, 0.082), (0, 0.082)], mat=bob.mat('chocolate', '#3a1f10', rough=0.06), name='Coffee')
bob.lathe([(0.0, 0.0), (0.05, 0.0), (0.072, 0.009), (0.075, 0.012), (0.070, 0.0125), (0.048, 0.004), (0, 0.003)], at=(0, 0, -0.0032), mat=glaze, name='Saucer')
for i in range(3):
    bob.sphere((0.006, 0.0042, 0.003), at=(0.088 + i * 0.011, -0.03 - (i % 2) * 0.012, 0.0), rot=(0, 0, 40 * i), mat=bob.mat('chocolate', '#4a2715'), name='Bean', on=-0.0125)
top = bob.box((0.34, 0.26, 0.018), at=(0.01, 0, -0.0125), mat='walnut', bevel=0.003, name='Board')
bob.move(top, to=(0.01, 0, -0.0215)) 
bob.steam(at=(0, 0, 0.083), height=0.10, width=0.05)
bob.studio('dramatic', floor='#2f2a28')
bob.camera((28, 22), blur=0.25)
