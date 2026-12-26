'use strict';
module.exports = {
  title: 'Orbits', subject: 'Space', hue: 'blue',
  words: 'orbit, satellites, satellite, how satellites stay up, gravity, newtons cannon, space station, escape velocity, keplers laws, kepler, planets orbits, moon orbit',
  idea: 'To be in orbit is to fall all the time, and to miss the ground.',
  vars: [
    { id: 'speed', name: 'Speed at the start', unit: 'km/s', min: 0, max: 14, step: 0.05, start: 6.4, digits: 2, restart: true, say: 'Sideways, from the top of the tower. A rifle bullet flies about 1 km/s.', words: 'speed, velocity, start speed', more: 'faster', less: 'slower' },
    { id: 'high', name: 'Height of the start', unit: 'km', min: 200, max: 20000, step: 50, start: 600, log: true, digits: 0, restart: true, say: 'The space station flies at 400 km, the satellites for your navigation at 20,000.', words: 'height, altitude, high', more: 'higher', less: 'lower' },
    { id: 'world', name: 'Round', options: ['Earth', 'Mars', 'Moon'], start: 0, restart: true, words: 'world, planet, body' },
    { id: 'grav', name: 'Gravity', on: true, restart: true, say: 'Switch it off and see what is left.', words: 'gravity' },
  ],
  out: {
    v: { name: 'Speed now', unit: 'km/s', digits: 2 }, h: { name: 'Height now', unit: 'km', digits: 0 }, pull: { name: 'Pull of gravity', unit: 'm/s²', digits: 2 }, circ: { name: 'Speed for a circle', unit: 'km/s', digits: 2 }, esc: { name: 'Speed to get away', unit: 'km/s', digits: 2 },
    far: { name: 'Farthest height', unit: 'km', digits: 0 }, period: { name: 'Time for one round', unit: 'h', digits: 2 }, state: { name: 'What becomes of it', digits: 0 }, e: { name: 'How long-drawn', digits: 3 },
  },
  time: { span: 1, unit: '', name: 'Time', rate: 0.09, digits: 2 },
  layers: [{ id: 'arrows', name: 'Speed and pull', on: true, words: 'arrows, forces, force, speed arrow, gravity arrow' }, { id: 'areas', name: 'Equal times', words: 'areas, equal areas, equal times' }],
  places: [
    { id: 'world', name: 'Seen from space', frame: [800, 450, 1600, 900], parts: [
      { id: 'sat', name: 'Satellite', at: [800, 120], label: [1090, 90], r: 50, lens: 112, glass: [1380, 250], inside: 'sat', out: 'v', what: 'No engine is running. Only its speed carries it on.', does: 'Gravity bends its way, all the time.' },
      { id: 'tower', name: 'Starting point', at: [800, 210], label: [560, 90], r: 50, what: 'A tower far above the air, as Isaac Newton thought it up in 1687.', does: 'Without air nothing slows the shot down.' },
      { id: 'body', name: 'Globe', at: [800, 450], label: [420, 620], r: 200, out: 'pull', what: 'Its pull gets weaker with distance: at twice the distance from the centre it is a quarter.', does: 'It never ends.' },
    ] },
    { id: 'sat', name: 'At the satellite', size: 30, parts: [
      { id: 'cabin', name: 'Astronaut', at: [1080, 560], label: [1330, 700], r: 90, what: 'She floats, but not for lack of gravity: up here it is still nine tenths as strong as on the ground.', does: 'She, the station and everything in it fall together, so nothing presses on anything.' },
      { id: 'panel', name: 'Solar panels', at: [400, 300], label: [300, 110], r: 90, what: 'They make electricity for the devices.', does: 'It is not needed for flying.' },
      { id: 'down', name: 'The ground below', at: [800, 860], label: [420, 700], r: 100, out: 'h', what: 'It curves away just as fast as one falls towards it.', does: '' },
    ] },
  ],
  charts: [{ name: 'Speed on its way', of: 'time', lines: [['v', 'gold']], y: { unit: 'km/s', digits: 1 }, fill: true, n: 160 }, { name: 'Height on its way', of: 'time', lines: [['h', 'blue']], y: { unit: 'km', digits: 0 }, n: 160 }],
  tries: [
    { do: 'Throw it so fast that it no longer falls down.', hint: 'Turn up the speed little by little. Does it come down farther away each time?', when: 'state >= 1', so: 'It is still falling. But it flies so fast that the ground curves away under it. That is all an orbit is.' },
    { do: 'Make the orbit a circle.', hint: 'Look for “Speed for a circle” in the picture, and set just that.', when: '(state = 1) * (e < 0.02)', so: 'At this height one speed alone gives a circle. A little more, and it swings out farther on the other side. A little less, and it dips down.' },
    { do: 'Send it away for ever.', hint: 'There is a second special speed. It is about 1.4 times that of the circle.', when: 'state = 2', so: 'From this speed on it still gets slower all the time, but never slow enough to turn back. It is the root of two times the speed for a circle, on every planet.' },
  ],
  notice: [{ ask: 'Make a long-drawn orbit and switch on “Equal times”. What about the coloured fields?', answer: 'They all have the same area. Near the planet it is fast, far away it is slow. Johannes Kepler found this in 1609 from years of watching Mars, long before anyone knew why.' }, { ask: 'Switch gravity off. Which way does it go now?', answer: 'Straight ahead, at the same speed, for ever. Going straight needs no force. Only the bend needs one.' }],
  tour: [
    { say: 'On a very high tower stands a cannon. It shoots, and the ball falls down in a curve.', set: { speed: 5.5 }, part: 'tower', play: true },
    { say: 'Faster, and it comes down farther away.', set: { speed: 7 }, part: null, play: true },
    { say: 'Now so fast that the ground curves away under it as it falls. It falls and falls, and never arrives. This is an orbit.', set: { speed: 7.56 }, play: true },
    { say: 'Let’s see what it is like up there. Everything floats, because everything falls together.', in: 'sat' },
    { say: 'A little faster still, and it swings far out, gets slower, and comes back.', home: true, set: { speed: 9 }, play: true },
    { say: 'Now you: find the speed at which it never comes back.', part: null },
  ],
  near: [['solar', 'The planets fall round the sun in the same way'], ['ramp', 'The same gravity, but the ground is in the way'], ['plates', 'What goes on inside the globe'], ['Black holes', 'Where even light is not fast enough to get away'], ['Tides', 'The Moon pulls too']],
  simple: 'No air, no mountains, and a perfectly round globe. The satellite is drawn some hundred thousand times too large.',
};
