'use strict';
module.exports = {
  title: 'Four-stroke engine', subject: 'Machines', hue: 'orange',
  words: 'engine, car engine, petrol engine, gasoline engine, motor, combustion engine, internal combustion engine, piston, pistons, cylinder, otto engine, 4 stroke engine, four stroke, how a car engine works',
  idea: 'Small fires push a piston, and a crank turns the push into a turn.',
  vars: [
    { id: 'gas', name: 'Accelerator', unit: '%', min: 15, max: 100, step: 5, start: 70, say: 'How far the air flap is open: more air and fuel in every stroke.', words: 'accelerator, gas pedal, throttle, load', more: 'more gas', less: 'less gas' },
    { id: 'squeeze', name: 'Compression', unit: ': 1', min: 6, max: 14, step: 0.5, start: 10, digits: 1, say: 'How many times smaller the space is with the piston at the top.', words: 'compression, compression ratio, squeeze' },
    { id: 'spark', name: 'Spark before the top', unit: '°', min: 0, max: 50, step: 1, start: 10, say: 'How many degrees of the crank before the top the spark comes.', words: 'spark, ignition, timing, ignition timing', more: 'earlier', less: 'later' },
    { id: 'rpm', name: 'Engine speed', unit: 'rpm', min: 800, max: 6000, step: 100, start: 2400, say: 'Turns in a minute. The picture runs far slower than the real thing.', words: 'engine speed, revs, rpm, turns' },
  ],
  out: {
    press: { name: 'Pressure', unit: 'bar', digits: 1 }, temp: { name: 'Temperature', unit: '°C', digits: 0 }, work: { name: 'Work of one round', unit: 'J', digits: 0 }, turn: { name: 'Turning force', unit: 'Nm', digits: 0 }, power: { name: 'Power', unit: 'kW', digits: 1 },
    eff: { name: 'Of the fuel’s energy', unit: '%', digits: 1 }, knock: { name: 'Knocking', digits: 0 }, top: { name: 'Highest pressure', unit: 'bar', digits: 0 },
  },
  time: { span: 720, unit: '°', name: 'Turn of the crank', rate: 110, digits: 0, loop: true, marks: [[0, 'Intake'], [180, 'Compression'], [360, 'Power'], [540, 'Exhaust']] },
  layers: [{ id: 'forces', name: 'Forces', words: 'forces, push, arrows' }],
  places: [
    { id: 'whole', name: 'The engine', size: 0.72, frame: [800, 415, 1500, 960], parts: [
      { id: 'gas', name: 'Cylinder', at: [800, 300], label: [1080, 440], r: 60, lens: 118, glass: [1210, 330], inside: 'mix', out: 'press', what: 'The room in which the mixture burns.', does: 'Hot gas needs room. It presses on everything, but only the piston can give way.' },
      { id: 'piston', name: 'Piston', at: [800, 430], label: [540, 470], r: 105, what: 'A light metal plunger with rings that keep it tight.', does: 'It draws the mixture in, squeezes it, is pushed down by the hot gas and drives the smoke out. One stroke of four does the work.' },
      { id: 'in', name: 'Intake valve', at: [728, 190], label: [430, 100], r: 60, what: 'A disc on a stem, opened by a cam.', does: 'It lets in air and fuel during the first stroke, and is shut for the other three.' },
      { id: 'out', name: 'Exhaust valve', at: [872, 190], label: [1140, 100], r: 60, what: 'The other door.', does: 'It opens as the piston comes up again and lets the burnt gas out. It glows dark red at full power.' },
      { id: 'plug', name: 'Spark plug', at: [800, 170], label: [800, -30], r: 44, what: 'A gap of less than a millimeter with some 20,000 volts across it.', does: 'Its spark starts the fire, a little before the top, since the flame needs a moment to grow.' },
      { id: 'rod', name: 'Connecting rod', at: [800, 560], label: [1040, 560], r: 80, what: 'It joins the piston to the crank.', does: 'Its lower end goes round while its upper end goes up and down.' },
      { id: 'crank', name: 'Crankshaft', at: [800, 720], label: [1130, 740], r: 130, out: 'turn', what: 'A bent shaft with counterweights.', does: 'It turns twice for one round of four strokes, and its swing carries the piston through the three strokes that do no work.' },
      { id: 'water', name: 'Cooling water', at: [668, 380], label: [420, 330], r: 50, what: 'It flows in channels round the cylinder.', does: 'About a third of the fuel’s energy leaves this way.' },
    ] },
    { id: 'mix', name: 'Inside the cylinder', parts: [
      { id: 'fuel', name: 'Fuel', at: [560, 330], label: [330, 230], r: 60, what: 'Petrol: chains of about eight carbon atoms with hydrogen round them.', does: 'Each needs about a dozen oxygen molecules to burn up completely.' },
      { id: 'air', name: 'Oxygen and nitrogen', at: [980, 300], label: [1260, 210], r: 60, what: 'A fifth of air is oxygen. Most of it is nitrogen, which is only heated along.', does: '' },
      { id: 'hits', name: 'Hits on the piston', at: [800, 700], label: [1180, 690], r: 90, out: 'temp', what: 'Each molecule that bounces off gives a tiny push.', does: 'Pressure is all these hits together. When it gets hotter, they fly faster and hit harder.' },
    ] },
  ],
  charts: [{ name: 'Pressure and volume in one round', of: 'own', id: 'loop', x: { name: 'Volume', unit: 'cm³', digits: 0 }, y: { unit: 'bar', digits: 1 } }, { name: 'Pressure in the cylinder', of: 'time', lines: [['press', 'coral']], fill: true, marks: true, n: 240 }],
  tries: [
    { do: 'Set the spark so that the engine turns hardest. When must it come?', hint: 'Move “Spark before the top” and watch the turning force at the crankshaft.', when: '(spark >= 20) * (spark <= 36)', so: 'Well before the top. The flame takes a few milliseconds to cross the cylinder, so it is lit early, and the pressure is highest just after the top, when the crank can use it.' },
    { do: 'Get more work out of the same fuel: over 35 % of its energy.', hint: 'Squeeze harder before it is lit, and set the spark right.', when: 'eff > 35', so: 'The harder it is squeezed first, the further the hot gas can expand afterwards, and the more of its heat becomes motion. This is why diesel engines, with 16 to 1 and more, need less fuel.' },
    { do: 'Now go too far: make it knock.', hint: 'Full gas, high compression, an early spark, and few turns.', when: 'knock > 0', so: 'The last of the mixture lights by itself before the flame arrives, and it bangs like a hammer. Petrol with a higher octane number stands more squeezing. That sets the limit for the engine.' },
  ],
  notice: [{ ask: 'Follow the loop in the chart. What does the area inside it stand for?', answer: 'The work of one round. On the way down the gas pushes with high pressure, on the way up it is squeezed with less. What lies between the two is what the crank gets.' }, { ask: 'In which of the four strokes is the engine driven, and who moves it in the others?', answer: 'Only in the third. In the other three the swing of the crankshaft and its flywheel carries it on, and in a car with four cylinders one of the others is always having its power stroke.' }],
  tour: [
    { say: 'This is one cylinder of a car engine, cut open. First stroke: the piston goes down and draws in air and fuel.', t: 60, part: 'in' },
    { say: 'Second stroke: both valves are shut, and the piston squeezes the mixture to a tenth of its size.', t: 290, part: 'piston' },
    { say: 'Now the spark. The mixture burns, the gas gets as hot as two thousand degrees and pushes the piston down. This is the only stroke that gives power.', t: 400, part: 'gas', show: { forces: true } },
    { say: 'Let’s go inside. Pressure is nothing but molecules hitting the walls, faster and faster as it gets hotter.', in: 'mix', t: 330 },
    { say: 'Fourth stroke: the piston comes up again and drives out the burnt gas. Then it all begins anew, twenty times a second.', home: true, t: 600, part: 'out', show: { forces: false } },
    { say: 'Try it: move the spark, and find out when it has to come for the engine to pull best.', part: null, play: true },
  ],
  near: [['power', 'Heat becomes motion here too, with steam'], ['ramp', 'Friction eats a part of what the piston gives'], ['Diesel engine', 'Squeezes so hard that it needs no spark'], ['sound', 'Each exhaust stroke is a push on the air'], ['leaf', 'The fuel’s energy once came from sunlight']],
  simple: 'One cylinder of half a liter, with gasoline. Heat lost to the walls is a fixed share, the valves open and close at the ends of the strokes, and rubbing parts cost nothing.',
};
