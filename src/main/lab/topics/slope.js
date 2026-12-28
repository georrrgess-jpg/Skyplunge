'use strict';
module.exports = {
  title: 'Slope of a line', subject: 'Numbers', hue: 'violet',
  words: 'slope, slopes, gradient, steepness, rise over run, rise and run, straight line, linear function, linear equation, y mx b, derivative, derivatives, tangent, rate of change',
  idea: 'Slope says how far it goes up for each step to the side. On a straight line it is the same everywhere.',
  vars: [
    { id: 'm', name: 'Slope', min: -2, max: 2, step: 0.05, start: 0.5, digits: 2, say: 'So much up for 1 across. Below zero it goes down.', more: 'steeper', less: 'flatter, less steep', words: 'slope, gradient, steepness', zero: 'flat, level' },
    { id: 'b', name: 'Height at the start', min: -1, max: 5, step: 0.1, start: 1, digits: 1, say: 'It moves the whole line up or down. The slope stays.', words: 'start, height, intercept' },
    { id: 'run', name: 'Step to the side', min: 0.1, max: 4, step: 0.1, start: 2, digits: 1, say: 'Take a large one or a small one, and compare.', more: 'wider', less: 'narrower', words: 'run, step, side, across' },
    { id: 'at', name: 'Where the car is', min: 0, max: 10, step: 0.05, start: 3, digits: 1, say: 'You can also drag the car.', words: 'car, position, place' },
  ],
  out: {
    rise: { name: 'So far up', unit: '', digits: 2 }, grade: { name: 'On a road sign', unit: '%', digits: 0 }, tilt: { name: 'As an angle', unit: '°', digits: 1 }, y: { name: 'Height of the car', digits: 2 },
    steep: { name: 'Slope of the hill there', short: 'Slope here', digits: 2 }, step: { name: 'Slope from here to one step on', short: 'Over the step', digits: 2 }, off: { name: 'Off by', digits: 2 },
  },
  layers: [{ id: 'grid', name: 'Squares', on: true, words: 'grid, squares, lines' }],
  places: [
    { id: 'line', name: 'A straight track', size: 1450, parts: [
      { id: 'over', name: 'Across', at: [700, 560], label: [560, 830], r: 60, out: 'grade', what: 'The step to the side. It is what the height is compared with.', does: 'Take it twice as long, and it goes up twice as far.' },
      { id: 'up', name: 'Up', at: [800, 460], label: [1130, 640], r: 60, out: 'rise', what: 'How far it goes up on that step.', does: 'Up divided by across is the slope, wherever you take the step.' },
      { id: 'car', name: 'The car', at: [580, 440], label: [400, 250], r: 70, out: 'y', what: 'Its height is the slope times the way across, and the height at the start on top.', does: 'That is y = m · x + b. Drag it along the track.' },
      { id: 'bend', name: 'When it is not straight', at: [1230, 250], label: [1400, 80], r: 60, lens: 100, glass: [1400, 220], inside: 'curve', out: 'steep', what: 'On a hill the slope is another one at each place.', does: '' },
    ] },
    { id: 'curve', name: 'A hill', size: 1450, parts: [
      { id: 'touch', name: 'The line that touches', at: [580, 400], label: [300, 150], r: 80, out: 'steep', what: 'It has just the slope that the hill has at this one place.', does: 'Where it lies flat, there is a top or a bottom.' },
      { id: 'cross', name: 'One step on', at: [800, 330], label: [980, 130], r: 60, out: 'step', what: 'The line to a point one step farther on.', does: 'Make the step smaller, and it turns into the line that touches. That is all of calculus in one move.' },
      { id: 'lens', name: 'Closer', at: [580, 400], label: [1400, 850], r: 40, lens: 100, glass: [1400, 690], inside: 'close', out: 'off', what: 'Look at a very small piece of the hill.', does: '' },
    ] },
    { id: 'close', name: 'From very close', size: 36, parts: [
      { id: 'flat', name: 'Nearly straight', at: [800, 450], label: [1130, 640], r: 90, out: 'steep', what: 'From close enough every smooth curve is a straight line.', does: 'So a curve has a slope too: that of this little piece. In the same way the round Earth looks flat to us.' },
    ] },
  ],
  charts: [{ name: 'The slope of the hill, place by place', of: 'at', lines: [['steep', 'violet'], ['step', 'gold', [6, 4]]], y: { digits: 1 }, n: 100 }, { name: 'Slope and angle', of: 'm', lines: [['tilt', 'teal']], y: { digits: 0 }, n: 40 }],
  tries: [
    { do: 'Build a track that goes up 3 for every 4 across.', hint: 'Divide 3 by 4.', when: 'abs(m - 0.75) < 0.01', so: 'A slope of 0.75. On a road sign that would be 75 percent. The steepest streets for cars have about 35, and the steepest rack railway, on Pilatus, has 48.' },
    { do: 'Find a slope of 100 percent. How many degrees is it?', hint: 'It goes up as far as it goes across.', when: 'abs(grade - 100) < 1', so: '45 degrees and not 90. Straight up would be more than any percent.' },
    { do: 'On the hill: drive to where the slope is zero.', hint: 'Go into the hill first. Zero means that the touching line lies flat.', when: 'abs(steep) < 0.04', in: 'curve', so: 'That is a top or the bottom between two tops. In this way one finds the best price, the fastest way or the thinnest tin: look for where the slope is zero.' },
  ],
  notice: [
    { ask: 'Make the step to the side longer and shorter. What stays the same?', answer: 'Up divided by across. A longer step also goes up farther, by just as much. On the hill it does not stay the same: there it matters how long the step is.' },
    { ask: 'Set the slope below zero. What does the car do?', answer: 'It goes down as it goes to the right. A slope of zero is flat, and the track is level.' },
  ],
  tour: [
    { say: 'A straight track. Two across, one up: so its slope is one half.', set: { m: 0.5, b: 1, run: 2, at: 3 }, part: 'up' },
    { say: 'Four across, two up: still one half. On a straight line it does not matter where one measures, nor how far.', set: { run: 4, at: 1 }, part: 'over' },
    { say: 'Steeper: now it goes up as far as it goes across. That is a slope of one, or 45 degrees.', set: { m: 1, b: 0, run: 2 }, part: null },
    { say: 'On a hill the slope changes from place to place. The violet line shows it for the spot where the car is.', in: 'curve', set: { m: 0.5, b: 1, at: 2.6, run: 2 } },
    { say: 'And from very close the hill is straight as well. That is why it has a slope at each point.', in: 'close' },
    { say: 'Now you: drive to the top, and see what the slope does there.', in: 'curve', part: null },
  ],
  near: [['fractions', 'Up over across is a fraction'], ['ramp', 'What a slope does to a crate'], ['interest', 'A line that gets steeper by itself'], ['neural', 'It learns by going down a slope'], ['Integrals', 'The other way round']],
  simple: 'The squares are as wide as they are high, so that the angle is true. The hill is made up.',
};
