'use strict';
module.exports = {
  title: 'Moving continents', subject: 'Earth', hue: 'orange',
  words: 'plate tectonics, tectonic plates, plates, continental drift, earthquake, earthquakes, volcano, volcanoes, how volcanoes form, how earthquakes happen, inside the earth, earths layers, layers of the earth, mountains, ocean floor',
  idea: 'The ground under you travels, about as fast as your fingernails grow.',
  vars: [
    { id: 'speed', name: 'Speed of the plate', unit: 'cm a year', min: 1, max: 16, step: 0.5, start: 6, digits: 1, say: 'The Atlantic opens by 2.5, parts of the Pacific by 15.', words: 'speed, plate speed' },
    { id: 'hold', name: 'How far it bends before it breaks', unit: 'm', min: 0.5, max: 25, step: 0.5, start: 6, digits: 1, say: 'How much the plates catch on each other. Rough, dry rock holds longer.', words: 'grip, hold, friction, bend' },
    { id: 'long', name: 'Length that breaks', unit: 'km', min: 5, max: 1200, step: 5, start: 120, log: true, digits: 0, say: 'How much of the edge gives way in one go.', words: 'length, rupture, break' },
  ],
  out: {
    ocean: { name: 'New sea floor', unit: 'km', digits: 0 }, deep: { name: 'Depth of the old sea floor', unit: 'km', digits: 1 }, slab: { name: 'Depth the plate has reached', unit: 'km', digits: 0 }, mag: { name: 'Strength of the quake', unit: '', digits: 1 }, every: { name: 'A quake every', unit: 'years', digits: 0 }, energy: { name: 'Hiroshima bombs', digits: 0 },
  },
  time: { span: 60, unit: 'million years', name: 'Millions of years', rate: 5, digits: 0 },
  layers: [{ id: 'flow', name: 'Which way it moves', on: true, words: 'arrows, flow, movement' }, { id: 'warm', name: 'Heat', words: 'heat, temperature' }],
  places: [
    { id: 'globe', name: 'The Earth, cut open', size: 1.6e7, frame: [800, 450, 1600, 900], parts: [
      { id: 'crust', name: 'Edge of two plates', at: [1010, 164], label: [1250, 80], r: 40, lens: 124, glass: [1330, 330], inside: 'edge', out: 'ocean', what: 'The crust is thinner, to the Earth, than its shell is to an egg. It has broken into some fifteen large pieces.', does: '' },
      { id: 'mantle', name: 'Mantle', at: [590, 330], label: [250, 190], r: 100, what: 'Hot rock, 2,900 km thick. It is solid, and yet it flows, like ice in a glacier.', does: 'Hot rock rises, cold rock sinks.' },
      { id: 'outer', name: 'Outer core', at: [690, 560], label: [230, 480], r: 80, what: 'Liquid iron, as hot as the face of the sun.', does: 'Its currents make the magnetic field that turns a compass.' },
      { id: 'inner', name: 'Inner core', at: [800, 450], label: [420, 790], r: 60, what: 'Iron too, and hotter still, but squeezed so hard that it is solid.', does: '' },
    ] },
    { id: 'edge', name: 'Sea floor comes and goes', size: 1.3e6, parts: [
      { id: 'ridge', name: 'Mid-ocean ridge', at: [430, 296], label: [430, 80], r: 90, what: 'Two plates move apart, and molten rock fills the gap.', does: 'It is the longest mountain chain on Earth, 65,000 km, nearly all of it under water.' },
      { id: 'floor', name: 'Old sea floor', at: [800, 330], label: [780, 120], r: 90, out: 'deep', what: 'The farther from the ridge, the older, colder and heavier it is.', does: 'So it sinks deeper, and the sea above it gets deeper too.' },
      { id: 'volcano', name: 'Volcanoes', at: [1250, 190], label: [1330, 40], r: 70, what: 'The sinking plate carries water down. Water makes hot rock melt.', does: 'The melt rises and breaks through. So chains of volcanoes stand along such coasts.' },
      { id: 'slab', name: 'Sinking plate', at: [1240, 620], label: [1330, 800], r: 90, out: 'slab', what: 'Cold and heavy, it pulls the whole plate along behind it.', does: 'This pull is the strongest force that moves the continents.' },
      { id: 'fault', name: 'Where they catch', at: [1080, 390], label: [860, 620], r: 40, lens: 96, glass: [900, 760], inside: 'fault', out: 'every', what: 'The two plates rub on each other, and stick.', does: 'Here the strongest earthquakes come from.' },
    ] },
    { id: 'fault', name: 'How a quake comes about', size: 4e4, parts: [
      { id: 'lock', name: 'Stuck place', at: [800, 470], label: [560, 760], r: 80, out: 'mag', what: 'It holds for decades or centuries while the plate below moves on.', does: 'The rock above is bent like a spring. Then it lets go within a minute.' },
      { id: 'coast', name: 'Coast', at: [1130, 236], label: [1300, 80], r: 70, what: 'It is squeezed and lifted, by a few millimetres a year. Satellites can measure that.', does: 'In the quake it drops at one blow.' },
      { id: 'sea', name: 'Sea', at: [330, 200], label: [250, 70], r: 70, what: 'If the sea floor jumps up, it lifts all the water above it.', does: 'A tsunami runs out, as fast as a plane.' },
    ] },
  ],
  charts: [{ name: 'Depth of the sea floor', of: 'own', id: 'depth', x: { name: 'Distance from the ridge', unit: 'km', digits: 0 }, y: { unit: 'km', digits: 1 } }, { name: 'Strength of the quake', of: 'long', lines: [['mag', 'coral']], y: { digits: 1, from: 5, to: 10 }, n: 60 }],
  tries: [
    { do: 'Open an ocean as wide as the Atlantic: 5,000 kilometres of new sea floor.', hint: 'Both sides grow. Turn up the speed and let the time run.', when: 'ocean >= 5000', so: 'The Atlantic opens at only 2.5 centimetres a year, and still became so wide in 180 million years. Slow things grow large if they have time.' },
    { do: 'Make a quake of strength 9.', hint: 'It takes a long break and a long wait. Both count.', when: 'mag >= 9', so: 'Such quakes only happen where plates dive down: Chile 1960, Sumatra 2004, Japan 2011. One step up on the scale is 32 times the energy, two steps are a thousand times.' },
    { do: 'Have a quake at least every 25 years, but a weak one, below 7.', hint: 'How long until the rock is bent far enough?', when: '(every <= 25) * (mag < 7)', so: 'A fault that gives way often does not save up much. What people fear is the one that has been silent for long.' },
  ],
  notice: [{ ask: 'On the map Africa and South America fit together. Why did hardly anyone believe it before 1960?', answer: 'Alfred Wegener said so in 1912, but he could not name a force. Only when ships found the ridges, and stripes of rock that get older on both sides, was it plain that the sea floor itself moves.' }, { ask: 'New sea floor forms all the time. Why does the Earth not get larger?', answer: 'As much goes down in the trenches as comes up at the ridges. No sea floor is older than about 200 million years, while the continents are up to 4 billion years old: they are too light to sink.' }],
  tour: [
    { say: 'Cut open, the Earth looks like this. The part we live on is the thin line at the edge.', part: 'crust' },
    { say: 'Here a plate is born, travels away from the ridge, gets cold and heavy, and dives down again.', in: 'edge', play: true },
    { say: 'Where it dives it catches on the other plate. The rock is bent more and more, for a hundred years. Then it gives way.', in: 'fault' },
    { say: 'Now try to open a whole ocean.', home: true, part: null },
  ],
  near: [['solar', 'The Earth from outside'], ['ramp', 'Friction that holds, and then lets go'], ['orbits', 'Satellites measure the drift to the millimetre'], ['interest', 'Small steps over long times'], ['Mountains', 'What happens when two continents meet'], ['Tsunami', 'A wave that begins on the sea floor']],
  simple: 'Heights and bends are drawn far too large. How often quakes come is only an average: nobody can foretell the day.',
};
