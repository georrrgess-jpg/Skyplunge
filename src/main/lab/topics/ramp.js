'use strict';
module.exports = {
  title: 'Forces on a slope', subject: 'Physics', hue: 'orange',
  words: 'ramp, inclined plane, incline, slope, friction, sliding, gravity on a slope, newton’s laws, forces, block on a ramp, sliding friction',
  idea: 'Why a block stays put on a gentle slope, and slides off a steep one.',
  vars: [
    { id: 'angle', name: 'Steepness', unit: '°', min: 0, max: 60, step: 1, start: 24, say: 'How far the slope is tilted. You can also drag its upper end.', more: 'steeper', less: 'flatter, gentler, less steep', words: 'slope, angle, tilt, ramp', restart: true },
    { id: 'rough', name: 'Friction', min: 0, max: 1, step: 0.05, start: 0.3, digits: 2, say: 'How strongly the two surfaces hold on to each other: ice about 0.05, wood on wood 0.3, rubber on dry road 0.8.', more: 'rougher', less: 'smoother, slippier, more slippery', words: 'friction, roughness, grip', zero: 'no friction, frictionless, ice, without friction', restart: true },
    { id: 'mass', name: 'Mass', unit: 'kg', min: 1, max: 50, step: 1, start: 10, say: 'How much there is of the block.', more: 'heavier', less: 'lighter', words: 'mass, weight, block', restart: true },
    { id: 'world', name: 'Where', options: ['Earth', 'Moon', 'Mars'], start: 0, say: 'Gravity pulls with 9.81 m/s² on Earth, 1.62 on the Moon and 3.71 on Mars.', words: 'gravity, planet', restart: true },
  ],
  out: {
    pull: { name: 'Pull along the slope', short: 'Pull', unit: 'N', digits: 1 }, hold: { name: 'Friction', short: 'Friction', unit: 'N', digits: 1 }, press: { name: 'Push of the surface', unit: 'N', digits: 1 }, weight: { name: 'Weight', unit: 'N', digits: 1 },
    acc: { name: 'Acceleration', unit: 'm/s²', digits: 2 }, speed: { name: 'Speed', unit: 'm/s', digits: 2 }, way: { name: 'Distance', unit: 'm', digits: 2 }, hot: { name: 'Lost as heat', unit: 'J', digits: 0 }, slips: { name: 'Slips', digits: 0 },
  },
  time: { span: 6, unit: 's', name: 'Time', rate: 1, digits: 2, loop: false },
  layers: [{ id: 'forces', name: 'Forces', on: true, words: 'forces, arrows' }, { id: 'split', name: 'Weight split in two', say: 'The part of the weight that pulls along the slope, and the part that presses on it.', words: 'components, split, parts of the weight' }],
  places: [
    { id: 'slope', name: 'The slope', size: 8, parts: [
      { id: 'block', name: 'Block', at: [800, 400], label: [900, 130], r: 90, out: 'speed', what: 'A crate that is let go at the top.', does: 'Only the forces that are left over make it faster. When pull and friction are equal, nothing changes.' },
      { id: 'touch', name: 'Where they touch', at: [800, 470], label: [1500, 770], r: 40, lens: 105, glass: [1500, 610], inside: 'grain', out: 'hold', what: 'Even smooth surfaces are mountains when one looks closely.', does: 'Here friction comes from.' },
      { id: 'tilt', name: 'Angle of the slope', at: [330, 720], label: [560, 850], r: 90, what: 'The angle between slope and ground.', does: 'The steeper it is, the more of the weight pulls along the slope and the less presses on it.' },
      { id: 'top', name: 'Upper end', at: [1280, 320], label: [1420, 210], r: 50, what: 'Drag it up or down.', does: '' },
    ] },
    { id: 'grain', name: 'The surfaces, up close', size: 0.0002, parts: [
      { id: 'peak', name: 'Peaks that touch', at: [800, 470], label: [1080, 300], r: 90, lens: 84, inside: 'atoms', what: 'Only the highest peaks meet: often less than a thousandth of the surface.', does: 'Under the load they are pressed flat and stick to each other. Friction is what it takes to shear them off, again and again.' },
      { id: 'gap', name: 'Air between', at: [500, 455], label: [330, 300], r: 60, what: 'Nearly everywhere there is a gap.', does: 'Oil or ice fills it, and the peaks hardly meet: then things slip.' },
    ] },
    { id: 'atoms', name: 'The atoms of a peak', size: 6e-9, parts: [
      { id: 'bond', name: 'Atoms that hold on', at: [800, 450], label: [1130, 400], r: 110, out: 'hold', what: 'Where the peaks are pressed together, atoms of both sides attract each other as within one piece.', does: 'The upper ones drag the lower ones along, until they let go with a jerk.' },
      { id: 'warm', name: 'Shaking is heat', at: [640, 600], label: [330, 640], r: 90, out: 'hot', what: 'Each time they let go, the atoms swing to and fro.', does: 'This shaking is heat. It is the energy that friction takes from the block.' },
    ] },
  ],
  charts: [{ name: 'Speed of the block', of: 'time', lines: [['speed', 'coral']], fill: true }, { name: 'Pull and friction at every angle', of: 'angle', lines: [['pull', 'coral'], ['hold', 'blue']], y: { unit: 'N', digits: 0 } }],
  tries: [
    { do: 'Find the angle at which the block just begins to slip.', hint: 'Make the slope steeper one degree at a time and watch pull and friction in the chart below.', when: '(slips = 1) * (tan((angle - 2.5) * pi / 180) <= rough)', so: 'Up to there friction grows with the pull and holds. The angle depends on the friction alone: its tangent is the friction number. The mass does not come into it.' },
    { do: 'Make the block heavier. Does it slide faster?', hint: 'Let it slide first, then change only the mass and compare with the dotted line.', when: '(mass >= 30) * (speed > 1)', so: 'It does not. A heavier block is pulled harder, but there is more to be set in motion, and its friction grows as well. All three cancel out.' },
    { do: 'Let it slide on a slope as flat as 5° or less.', hint: 'What holds it back? Take that away.', when: '(angle > 0) * (angle <= 5) * (speed > 0.2)', so: 'Without friction the smallest tilt is enough. That is why a road with black ice is dangerous even where it looks level.' },
  ],
  notice: [{ ask: 'Take the block to the Moon. Does the angle at which it slips change?', answer: 'No. The Moon pulls six times less, but both the pull along the slope and the friction shrink by the same share. It slips at the same angle, only much more slowly.' }, { ask: 'Switch on “Weight split in two”. What happens to the two parts when it gets steeper?', answer: 'The part along the slope grows with the sine of the angle, the part that presses on it shrinks with the cosine. At 45° they are equal. Together they are always the whole weight.' }],
  tour: [
    { say: 'Here is a crate on a slope. The Earth pulls it straight down. That is its weight.', set: { angle: 24, rough: 0.6 }, show: { forces: true, split: false }, part: 'block' },
    { say: 'The slope is in the way, so the weight works in two directions: a part presses on the slope, and a part pulls along it.', show: { split: true }, part: null },
    { say: 'Friction holds against that pull. As long as it can hold as much as is pulled, nothing moves.', part: 'touch' },
    { say: 'Now I make it steeper. The pull grows, and at thirty one degrees friction has given all it has.', set: { angle: 36 }, part: null, show: { split: false } },
    { say: 'Look at where friction comes from. Up close, the smooth surfaces are mountains, and only their peaks touch.', in: 'grain' },
    { say: 'Your turn. Take the friction away, and find out how flat the slope can be.', home: true },
  ],
  near: [['orbits', 'The same pull keeps the Moon on its way'], ['engine', 'Friction warms what moves, also in a motor'], ['plates', 'Plates stick by friction, then slip: an earthquake'], ['interest', 'Steady change that adds up, second by second']],
  simple: 'Holding and sliding friction count as equally strong, though a thing at rest usually holds a little more. Air is left out.',
};
