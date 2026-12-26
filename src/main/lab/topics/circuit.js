'use strict';
module.exports = {
  title: 'Electric circuits', subject: 'Machines', hue: 'gold',
  words: 'circuit, circuits, electric circuit, electrical circuit, current, voltage, resistance, ohms law, series and parallel, parallel circuit, series circuit, light bulb, how a light bulb works, battery, how electricity works',
  idea: 'Voltage is a height, current is what runs down it.',
  vars: [
    { id: 'volt', name: 'Battery', unit: 'V', min: 0, max: 12, step: 0.5, start: 6, digits: 1, say: 'How high the battery lifts the charge.', words: 'battery, voltage, volts', zero: 0 },
    { id: 'ohm1', name: 'Lamp A', unit: 'Ω', min: 1, max: 60, step: 1, start: 12, say: 'How hard it is to get through its thin wire.', words: 'lamp a, first lamp, resistance' },
    { id: 'ohm2', name: 'Lamp B', unit: 'Ω', min: 1, max: 60, step: 1, start: 12, words: 'lamp b, second lamp' },
    { id: 'way', name: 'The lamps stand', options: ['one after the other', 'side by side'], start: 0, words: 'way, wiring, lamps, connection' },
    { id: 'shut', name: 'Switch closed', on: true, words: 'switch' },
  ],
  out: {
    amp: { name: 'Current', unit: 'A', digits: 2 }, ampA: { name: 'Current in lamp A', short: 'Lamp A', unit: 'A', digits: 2 }, ampB: { name: 'Current in lamp B', short: 'Lamp B', unit: 'A', digits: 2 }, wA: { name: 'Power of lamp A', short: 'Lamp A', unit: 'W', digits: 2 }, wB: { name: 'Power of lamp B', short: 'Lamp B', unit: 'W', digits: 2 }, whole: { name: 'Resistance of both', unit: 'Ω', digits: 1 }, life: { name: 'The battery lasts', unit: 'h', digits: 1 }, power: { name: 'Power of both', unit: 'W', digits: 2 },
  },
  time: null,
  layers: [{ id: 'high', name: 'Voltage as height', on: true, words: 'height, voltage as height' }],
  places: [
    { id: 'loop', name: 'The circuit', size: 0.4, frame: [800, 450, 1600, 900], parts: [
      { id: 'cell', name: 'Battery', at: [250, 520], label: [170, 250], r: 90, out: 'amp', what: 'A lift for electric charge.', does: 'It does not make electrons, they are in the wire already. It only drives them round.' },
      { id: 'a', name: 'Lamp A', at: [700, 300], label: [560, 90], r: 80, lens: 118, glass: [1390, 230], inside: 'thread', out: 'wA', what: 'A very thin wire of tungsten.', does: 'The electrons have to squeeze through, and heat it to 2,500 degrees. Then it glows.' },
      { id: 'b', name: 'Lamp B', at: [1050, 300], label: [1080, 90], r: 80, out: 'wB', what: 'The same kind of lamp, with a resistance of its own.', does: '' },
      { id: 'switch', name: 'Switch', at: [620, 760], label: [500, 860], r: 60, what: 'A gap that one can close.', does: 'One gap is enough, and the current stops everywhere at once.' },
    ] },
    { id: 'thread', name: 'In the glowing wire', size: 3e-9, parts: [
      { id: 'at', name: 'Tungsten atoms', at: [560, 560], label: [330, 790], r: 80, what: 'They stay where they are, and tremble.', does: 'Each hit makes them tremble more. That is heat, and when it is enough, light.' },
      { id: 'el', name: 'Electrons', at: [900, 330], label: [1130, 110], r: 80, out: 'ampA', what: 'They dart about at a thousand kilometres a second, but in all directions.', does: 'Under the push of the battery they drift on by less than a millimetre a second.' },
    ] },
  ],
  charts: [{ name: 'Current by voltage', of: 'volt', lines: [['ampA', 'gold'], ['ampB', 'blue']], y: { unit: 'A', digits: 2, from: 0 }, n: 40 }, { name: 'Power of the lamps by resistance of B', of: 'ohm2', lines: [['wA', 'gold'], ['wB', 'blue']], y: { unit: 'W', digits: 1, from: 0 }, n: 60 }],
  tries: [
    { do: 'Make both lamps four times as bright without touching the battery or the lamps.', hint: 'There is more than one way to connect them.', when: '(way = 1) * (shut = 1) * (volt > 0)', so: 'Side by side each lamp gets the whole height for itself, and one goes on glowing when the other fails. This is how every house is wired. The battery pays for it: it is empty in a quarter of the time.' },
    { do: 'One after the other: make lamp B brighter than lamp A.', hint: 'The same current runs through both. Who has to work harder?', when: '(way = 0) * (shut = 1) * (wB > wA * 1.5)', so: 'In a row the one with more resistance takes the larger drop, and so it glows more. Side by side it is just the other way round. Try it.' },
    { do: 'Get more than 3 amperes out of it.', hint: 'High voltage, little resistance, side by side.', when: 'amp > 3', so: 'With too little resistance the current gets so large that wires glow and houses burn. That is a short circuit, and it is what a fuse is for.' },
  ],
  notice: [{ ask: 'One after the other: is there less current behind the first lamp than before it?', answer: 'No, just as much. A lamp does not use up current. What it takes is the height, the energy that each electron carries.' }, { ask: 'What do the balls do at the battery?', answer: 'They are lifted. The battery gives back the height that they have lost in the lamps. When it cannot lift any more, it is empty.' }],
  tour: [
    { say: 'Think of voltage as a height. The battery lifts the charge up, and in the lamps it comes down again.', part: 'cell' },
    { say: 'In a lamp it has to go through a very thin wire. The electrons bump into the atoms, and the wire gets hot.', in: 'thread' },
    { say: 'Now both lamps side by side. Each has the whole height for itself, and glows brighter.', home: true, part: null, set: { way: 1 } },
    { say: 'Your turn: find out which lamp glows more, the one with much or the one with little resistance.' },
  ],
  near: [['power', 'Where the electricity comes from'], ['heart', 'A pump, pipes and resistance: the same rules'], ['neural', 'Millions of tiny switches learn to recognise a cat'], ['ramp', 'Going down a slope, too'], ['Transistor', 'A switch that is moved by electricity'], ['Lightning', 'When the height gets too great for the air']],
  simple: 'The lamps keep the same resistance here. A real one has ten times as much when it glows as when it is cold. The battery is a perfect one of 2.5 ampere hours.',
};
