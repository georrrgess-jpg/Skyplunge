import bob
p = bob.person(1.7,shirt='#f2efe6')
bob.wear(p, 'tie', '#a01c2c')
bob.wear(p, 'blazer', '#2b3550')
q = bob.person(1.7,shirt='#f2c84b',at=(1.1,0,0),hair='bob',pose='walk')
bob.wear(q, 'jacket', '#7a4a2b')
bob.wear(q, 'boots')
bob.studio('soft')
bob.camera('three quarter')
