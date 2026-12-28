'use strict';
module.exports = {
  title: 'Ice, water, steam', subject: 'Physics', hue: 'teal',
  words: 'states of matter, matter, solid liquid gas, solids liquids and gases, phases of matter, melting, boiling, freezing, ice, steam, phase change, latent heat, evaporating, melting point, boiling point, heating curve',
  idea: 'It is always the same water. Only how much its molecules jostle makes it ice, water or steam.',
  vars: [
    { id: 'power', name: 'Flame', unit: 'kW', min: 0.2, max: 3, step: 0.1, start: 1, digits: 1, say: 'How much heat goes into the pot. A kitchen stove gives 1 to 2.', more: 'hotter, stronger', less: 'gentler, weaker', words: 'flame, heat, fire, stove, power', restart: true },
    { id: 'mass', name: 'How much', unit: 'kg', min: 0.1, max: 2, step: 0.1, start: 0.5, digits: 1, say: 'Twice as much takes twice as long.', words: 'mass, amount, water, ice', restart: true },
    { id: 'cold', name: 'Ice at the start', unit: '°C', min: -60, max: 0, step: 5, start: -20, say: 'Out of a freezer it has about 18 below zero.', words: 'start, beginning, ice temperature', restart: true },
    { id: 'high', name: 'How high up', unit: 'm', min: 0, max: 8800, step: 100, start: 0, say: 'Up a mountain less air presses on the water. The top of Everest is at 8,849.', more: 'higher', less: 'lower', words: 'height, altitude, mountain, pressure', zero: 'sea level, at the sea', restart: true },
  ],
  out: {
    temp: { name: 'Temperature', unit: '°C', digits: 0 }, ice: { name: 'Ice', unit: '%', digits: 0 }, fluid: { name: 'Water', unit: '%', digits: 0 }, gas: { name: 'Steam', unit: '%', digits: 0 }, boil: { name: 'Boils at', unit: '°C', digits: 1 }, used: { name: 'Heat that went in', short: 'Heat', unit: 'kJ', digits: 0 }, fast: { name: 'Speed of the molecules', short: 'Molecules', unit: 'm/s', digits: 0 },
  },
  time: { span: 40, unit: 'min', name: 'On the flame', rate: 1.6, digits: 1, loop: false, start: 0 },
  layers: [{ id: 'heat', name: 'Where the heat goes', on: true, say: 'Into speed, or into breaking the hold.', words: 'heat, energy' }],
  places: [
    { id: 'stove', name: 'On the flame', size: 0.6, parts: [
      { id: 'solid', name: 'Ice', at: [800, 420], label: [470, 130], r: 90, lens: 104, glass: [300, 230], inside: 'crystal', out: 'ice', what: 'Solid: each molecule has its place, and only trembles.', does: 'Ice floats, because its molecules stand farther apart than in water. Hardly any other thing does that.' },
      { id: 'wet', name: 'Water', at: [760, 560], label: [280, 800], r: 90, lens: 104, glass: [300, 640], inside: 'swarm', out: 'fluid', what: 'Liquid: they still hold on to each other, but anybody may change places.', does: 'So water flows and takes the shape of its pot.' },
      { id: 'steam', name: 'Steam', at: [860, 220], label: [1340, 130], r: 90, lens: 104, glass: [1290, 260], inside: 'flight', out: 'gas', what: 'A gas: they have let go and fly on their own.', does: 'Steam takes up 1,700 times as much room as the water it came from. It cannot be seen: the white mist is drops again.' },
      { id: 'meter', name: 'Thermometer', at: [1080, 460], label: [1330, 470], r: 60, out: 'temp', what: 'It shows how much the molecules jostle on average.', does: 'While ice melts or water boils it stands still, however large the flame is.' },
      { id: 'fire', name: 'Flame', at: [800, 800], label: [1130, 810], r: 70, out: 'used', what: 'It pushes the molecules, by way of the pot.', does: 'First that makes them faster. At the melting and the boiling point it breaks their hold instead.' },
    ] },
    { id: 'crystal', name: 'In the ice', size: 3e-9, parts: [
      { id: 'ring', name: 'Rings of six', at: [800, 450], label: [1160, 250], r: 130, what: 'In ice each molecule holds four others. That makes rings of six, with a hole in the middle.', does: 'So snow has six arms, and ice needs more room than water.' },
      { id: 'shake', name: 'They tremble', at: [470, 560], label: [300, 760], r: 70, out: 'fast', what: 'The warmer it is, the more.', does: 'At zero degrees they shake so hard that the ring breaks: it melts.' },
    ] },
    { id: 'swarm', name: 'In the water', size: 3e-9, parts: [
      { id: 'slip', name: 'They change places', at: [800, 450], label: [1130, 240], r: 100, out: 'fast', what: 'Each one holds a few others, for a billionth of a second, then the next.', does: 'Close together as in ice, even closer, but without order.' },
    ] },
    { id: 'flight', name: 'In the steam', size: 3e-8, parts: [
      { id: 'free', name: 'On its own', at: [800, 450], label: [1080, 280], r: 80, out: 'fast', what: 'Faster than a jet plane, until it bumps into another.', does: 'All these little bumps together are the pressure that lifts the lid.' },
    ] },
  ],
  charts: [{ name: 'Temperature on the way', of: 'time', lines: [['temp', 'coral']], y: { digits: 0 }, n: 200 }, { name: 'Where water boils, by height', of: 'high', lines: [['boil', 'teal']], y: { digits: 0 }, n: 40 }],
  tries: [
    { do: 'Stop when half of the ice has melted. What does the thermometer say?', hint: 'Go slowly with the time, or use a small flame.', when: 'abs(ice - 50) < 4', so: 'Zero degrees, from the first drop to the last bit of ice. All the heat goes into breaking the hold. That is why ice keeps drinks cold.' },
    { do: 'Make water boil below 90 degrees.', hint: 'Go where the air is thin.', when: 'boil < 90', so: 'Above 3,000 meters it boils below 90 degrees, and potatoes take much longer. A pressure cooker does the opposite: it boils at 120.' },
    { do: 'Turn all of it into steam within 15 minutes.', hint: 'A larger flame, or less in the pot.', when: '(gas > 99) * (t < 15)', so: 'Boiling away takes more than five times as much heat as warming from zero to a hundred. So steam burns so badly: it gives all of that back.' },
  ],
  notice: [
    { ask: 'Look at the curve. Why does it have two steps?', answer: 'On the steps the ice melts and the water boils. The heat goes into letting go and not into moving faster, so the thermometer stands still.' },
    { ask: 'Turn the flame up while it boils. Does the water get hotter?', answer: 'No. It only boils away faster. Once the potatoes boil, you can turn the stove down and they are done just as soon.' },
  ],
  tour: [
    { say: 'A block of ice in a pot. In ice each molecule has its place, in rings of six.', in: 'crystal', t: 0, play: false },
    { say: 'Now the flame. They tremble more and more, and at zero degrees the rings break: the ice melts.', home: true, part: 'solid', t: 0, play: true },
    { say: 'In water they still hold on to each other, but anybody may change places.', in: 'swarm' },
    { say: 'At a hundred degrees they tear loose altogether, and fly off as steam.', home: true, t: 14, part: 'steam', play: true },
    { say: 'In steam each one is on its own, as fast as a bullet.', in: 'flight' },
    { say: 'Now cook on a mountain, and see at which temperature it boils there.', home: true, part: null },
  ],
  near: [['water', 'The same, as large as the weather'], ['engine', 'Hot gas that pushes'], ['power', 'Steam that turns a turbine'], ['sound', 'How molecules pass on a push'], ['Pressure cookers', 'Boiling at 120 degrees'], ['Plasma', 'What comes after gas']],
  simple: 'All the heat goes into the water, and the ice is as warm inside as outside. In a real kitchen a third or more is lost beside the pot.',
};
