'use strict';
module.exports = {
  title: 'Chance', subject: 'Numbers', hue: 'blue',
  words: 'chance, probability, statistics, bell curve, normal distribution, galton board, luck, randomness, random, coin toss, coin flips, law of large numbers, standard deviation, dice',
  idea: 'Nobody can tell where one ball will fall. Where a thousand fall is almost certain.',
  vars: [
    { id: 'balls', name: 'Balls', unit: '', min: 1, max: 3000, step: 1, start: 300, log: true, digits: 0, restart: true, words: 'balls, number of balls, tries' },
    { id: 'rows', name: 'Rows of pegs', unit: '', min: 2, max: 14, step: 1, start: 10, digits: 0, restart: true, say: 'At each row the ball goes left or right, like one toss of a coin.', words: 'rows, pegs, tosses' },
    { id: 'lean', name: 'Goes right', unit: '%', min: 10, max: 90, step: 1, start: 50, restart: true, say: 'At 50 the pegs are fair. Tilt the board, and they are not.', words: 'lean, tilt, chance, fairness, fair' },
    { id: 'luck', name: 'Another try', unit: '', min: 1, max: 40, step: 1, start: 1, digits: 0, restart: true, say: 'The same rules, other luck.', words: 'luck, another try, seed, again' },
  ],
  out: {
    done: { name: 'Balls fallen', digits: 0 }, right: { name: 'Went right', unit: '%', digits: 1 }, off: { name: 'Off from the forecast', unit: '%', digits: 1 }, mean: { name: 'Middle of the heaps', digits: 2 }, wide: { name: 'Usual distance from the middle', unit: 'boxes', digits: 2 }, near: { name: 'Within that distance', unit: '%', digits: 0 }, ways: { name: 'Ways to the middle box', digits: 0 }, edge: { name: 'In the outermost boxes', digits: 0 },
  },
  time: { span: 100, unit: '%', name: 'Balls fallen', rate: 9, digits: 0 },
  layers: [{ id: 'curve', name: 'What was to be expected', on: true, words: 'curve, expected, forecast, bell curve' }],
  places: [
    { id: 'board', name: 'The board', frame: [800, 450, 1600, 900], parts: [
      { id: 'pegs', name: 'Pegs', at: [800, 260], label: [440, 220], r: 90, lens: 116, glass: [1330, 260], inside: 'peg', out: 'right', what: 'Left or right, each time anew.', does: 'A ball does not remember what it did before.' },
      { id: 'heap', name: 'Heaps', at: [800, 700], label: [380, 560], r: 120, out: 'near', what: 'High in the middle, low at the edges.', does: 'To the middle lead many ways, to the edge only one.' },
      { id: 'edge', name: 'Outermost box', at: [420, 820], label: [250, 700], r: 40, out: 'edge', what: 'To get here a ball must go the same way at every single peg.', does: 'It happens. You only have to wait long enough.' },
    ] },
    { id: 'peg', name: 'One peg after another', parts: [
      { id: 'one', name: 'One peg', at: [800, 200], label: [1010, 110], r: 60, what: 'Here chance decides.', does: '' },
      { id: 'ways', name: 'How many ways lead here', at: [800, 680], label: [1240, 520], r: 70, out: 'ways', what: 'Each number is the sum of the two above it. This is Pascal’s triangle.', does: 'Count: to the middle there are far more ways than to the side. That is the whole secret of the bell.' },
    ] },
  ],
  charts: [{ name: 'Balls in each box', of: 'own', id: 'boxes', x: { digits: 0 }, y: { digits: 0 }, live: true }, { name: 'Share that went right, ball after ball', of: 'own', id: 'share', x: { name: 'Balls', digits: 0 }, y: { unit: '%', digits: 0 } }],
  tries: [
    { do: 'Make a heap that does not look like a bell at all.', hint: 'The pegs stay fair. What else can you change?', when: '(balls <= 25) * (lean = 50) * (t > 95)', so: 'With few balls you see little of the rule and much of the luck. This is why ten people in a survey tell you next to nothing.' },
    { do: 'Come within 5 percent of the forecast.', hint: 'Many balls. How many does it take?', when: '(off < 5) * (t > 95)', so: 'To get twice as near you need four times as many. So surveys ask about a thousand people: they are right to about 3 percent, and ten times the money would only make it 1.' },
    { do: 'Tilt it so that two thirds go right, and look where the heaps go.', hint: 'Set “Goes right” to about 67.', when: '(abs(lean - 67) <= 2) * (t > 90)', so: 'The bell wanders, but it stays a bell. Where many small chances add up, one appears again and again: in the height of people, in errors of measuring, in the noise of a radio.' },
  ],
  notice: [{ ask: 'Five balls in a row went left. Is the next one more likely to go right?', answer: 'No. The peg knows nothing of it. The share evens out, not because luck pays back, but because five balls hardly count among a thousand.' }, { ask: 'Try the last handle several times. What changes, and what does not?', answer: 'Each ball falls elsewhere, and the heaps look the same. This is what one can say about chance: nothing about the single case, a great deal about the many.' }],
  tour: [
    { say: 'Balls fall through rows of pegs. At each peg they go left or right, by chance.', part: 'pegs', t: 0, play: true },
    { say: 'And yet a shape appears, always the same one.', part: 'heap', t: 60, play: true },
    { say: 'Why? Count the ways. To the middle there are many, to the edge only one.', in: 'peg' },
    { say: 'Now take only ten balls, and see what is left of the shape.', home: true, part: null },
  ],
  near: [['neural', 'Learns from many examples, for the same reason'], ['interest', 'Good and bad years'], ['chords', 'Order you can hear'], ['market', 'Many small decisions make one price'], ['Games of chance', 'Why the house always wins'], ['Quantum physics', 'Where chance is not lack of knowledge']],
  simple: 'The balls do not touch each other, and each peg decides by itself, with random numbers reckoned from the last handle.',
};
