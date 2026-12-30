import bob
fox = bob.animal('dog', 0.6, colors=('#b9793f', '#f3e3c8', '#6b4326'))
bob.wear(fox, 'collar', '#2f6fd0')
bob.act(fox, 'walk', 3, to=(0, -1.6, 0))
bob.outdoor('noon', ground='grass')
bob.camera((55, 8), follow=fox)
