'use strict';
module.exports = {
  title: 'How a neural network learns', subject: 'Computers', hue: 'violet',
  words: 'neural network, neural networks, machine learning, ai, artificial intelligence, deep learning, how ai works, how ai learns, training, neuron, neurons, gradient descent, perceptron',
  idea: 'It guesses, sees how wrong it was, and turns every dial a little. Thousands of times.',
  vars: [
    { id: 'task', name: 'What it has to tell apart', options: ['two sides', 'four corners', 'a ring'], start: 1, restart: true, say: 'Circles from triangles, by where they lie.', words: 'task, pattern, problem' },
    { id: 'cells', name: 'Neurons in the middle', unit: '', min: 1, max: 8, step: 1, start: 4, digits: 0, restart: true, say: 'Each one can draw a single line across the field.', words: 'neurons, hidden neurons, cells', },
    { id: 'step', name: 'How far a dial is turned', unit: '', min: 0.01, max: 10, step: 0.01, start: 0.4, log: true, digits: 2, restart: true, say: 'The learning rate.', words: 'learning rate, step, rate' },
    { id: 'noise', name: 'Wrong examples', unit: '%', min: 0, max: 40, step: 2, start: 0, restart: true, say: 'So many of them carry the wrong name.', words: 'noise, wrong examples, mistakes', zero: 0 },
    { id: 'seed', name: 'Another beginning', unit: '', min: 1, max: 20, step: 1, start: 3, digits: 0, restart: true, say: 'At first all dials stand somewhere by chance.', words: 'seed, beginning, start, luck' },
  ],
  out: {
    err: { name: 'Error', digits: 3 }, fresh: { name: 'Error with new examples', short: 'New ones', digits: 3 }, right: { name: 'Right on what it has seen', short: 'Seen', unit: '%', digits: 0 }, new: { name: 'Right on new ones', short: 'New', unit: '%', digits: 0 }, dials: { name: 'Dials in all', digits: 0 }, end: { name: 'Right in the end', unit: '%', digits: 0 }, rounds: { name: 'Rounds', digits: 0 },
  },
  time: { span: 600, unit: 'rounds', name: 'Rounds of learning', rate: 55, digits: 0 },
  layers: [{ id: 'dials', name: 'Numbers on the dials', words: 'numbers, weights, dials' }],
  places: [
    { id: 'net', name: 'The network', frame: [800, 450, 1600, 900], parts: [
      { id: 'field', name: 'What it believes', at: [1300, 380], label: [1300, 60], r: 200, out: 'new', what: 'Each spot is coloured by what the network would say there.', does: 'At first the colours lie anywhere. Watch how they find the shapes.' },
      { id: 'in', name: 'What goes in', at: [150, 450], label: [170, 130], r: 80, what: 'Two numbers for each example: how far to the right it lies, and how far up.', does: 'With a photo it would be millions of numbers, one for every dot.' },
      { id: 'mid', name: 'Neurons', at: [520, 300], label: [640, 90], r: 50, lens: 100, glass: [850, 730], inside: 'cell', what: 'Each has learnt to look for something else. The small picture shows what.', does: '' },
      { id: 'lines', name: 'Dials', at: [330, 380], label: [260, 780], r: 60, out: 'dials', what: 'A line for each. The thicker, the more it counts. Whole lines are for, dashed ones against.', does: 'All that a network knows is in these numbers. Large ones have hundreds of billions.' },
    ] },
    { id: 'cell', name: 'One neuron', parts: [
      { id: 'sum', name: 'Adds up', at: [640, 536], label: [640, 800], r: 100, what: 'It takes each number times its dial, and adds them.', does: 'That is all. It is a small sum.' },
      { id: 'bend', name: 'Bends', at: [1040, 450], label: [1040, 800], r: 110, what: 'Then the sum is squeezed between minus one and one.', does: 'Without this bend a hundred layers would be no better than one.' },
    ] },
  ],
  charts: [{ name: 'Error, round by round', of: 'time', lines: [['err', 'coral'], ['fresh', 'blue', [6, 4]]], y: { digits: 2, from: 0 }, n: 150 }, { name: 'Right answers', of: 'time', lines: [['right', 'coral'], ['new', 'blue', [6, 4]]], y: { unit: '%', digits: 0, from: 40, to: 100 }, n: 150 }],
  tries: [
    { do: 'The ring: how few neurons are enough to get nine out of ten right?', hint: 'Each one draws one line. With how many lines can you fence in a ring? If it gets stuck, give it another beginning.', when: '(task = 2) * (cells <= 4) * (end >= 90) * (t > 300)', so: 'Three straight lines make a triangle around it, and the bends make it round. More neurons draw finer borders, and that is how a network gets from edges to faces.' },
    { do: 'Spoil the learning by turning the dials too far.', hint: 'Turn the learning rate all the way up, and look at the error.', when: '(step >= 8) * (t > 200) * (err > 0.05)', so: 'It jumps over the goal again and again. Too small a step takes for ever. Finding the right one costs those who build such networks the most nerves.' },
    { do: 'Give it wrong examples, and see it learn them by heart.', hint: '20 percent wrong, 8 neurons. Compare the two lines in the first chart.', when: '(noise >= 16) * (cells >= 7) * (t > 400) * (fresh > err * 1.15)', so: 'It gets better and better on what it has seen, and not on what is new. This is called overfitting. A pupil who learns the answers instead of the sums does the same.' },
  ],
  notice: [{ ask: 'Try “four corners” with a single neuron. Why does it never learn it?', answer: 'One neuron can only draw one straight line, and no straight line separates four corners. When this was shown in 1969, research into networks nearly stopped for ten years. The answer is more neurons in between.' }, { ask: 'Does the network know what a circle is?', answer: 'No. It only knows on which side of its borders a point lies. What it says is a good guess from examples. That is also why it can be quite sure and quite wrong.' }],
  tour: [
    { say: 'This network is to tell circles from triangles. At first it knows nothing, and its colours lie anywhere.', part: 'field', t: 0, play: false },
    { say: 'It is shown the examples again and again. Each time every dial is turned a little, to where the error gets smaller.', part: 'lines', t: 0, play: true },
    { say: 'One neuron does no more than add up and bend. Together they can draw any border.', in: 'cell' },
    { say: 'Now give it the ring, and find out with how few neurons it still works.', home: true, part: null },
  ],
  near: [['cell', 'How living things pass on what works'], ['chance', 'Why it needs many examples'], ['circuit', 'What it all runs on'], ['ramp', 'Learning is rolling downhill on the error'], ['The brain', '86 billion real neurons'], ['Chatbots', 'The same idea, with words']],
  simple: 'A real little network, trained here on your PC with 120 examples each time you move a handle. The great ones work by the same rule.',
};
