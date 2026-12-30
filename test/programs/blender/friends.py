import bob

bob.robot(1.1, pose='wave', at=(-0.95, 0, 0), rot=(0, 0, 10))
bob.monster(0.95, color='#6b4fd0', eyes=1, at=(0.15, 0.1, 0))
bob.robot(1.0, '#e0a92e', '#b03a2e', style='classic', at=(1.15, 0, 0), rot=(0, 0, -12))
bob.studio('colorful')
bob.camera('front', up=6)
