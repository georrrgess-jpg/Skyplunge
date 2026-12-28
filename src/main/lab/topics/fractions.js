'use strict';
module.exports = {
  title: 'Fractions', subject: 'Numbers', hue: 'orange',
  words: 'fraction, fractions, half, quarter, parts of a whole, equivalent fractions, numerator, denominator, common denominator, adding fractions, comparing fractions, multiplying fractions, percent',
  idea: 'The lower number says how finely it is cut, the upper one how many pieces you have.',
  vars: [
    { id: 'take', name: 'Pieces you have', min: 0, max: 12, step: 1, start: 3, digits: 0, say: 'The upper number. More than all of them cannot be had from one.', words: 'pieces, slices, upper number, numerator', zero: 0 },
    { id: 'cut', name: 'Cut into', min: 1, max: 12, step: 1, start: 4, digits: 0, say: 'The lower number. The more pieces, the smaller each one is.', words: 'cut, parts, lower number, denominator' },
    { id: 'take2', name: 'Pieces of the second', min: 0, max: 12, step: 1, start: 2, digits: 0, words: 'second pieces, others pieces', zero: 0 },
    { id: 'cut2', name: 'The second is cut into', min: 1, max: 12, step: 1, start: 3, digits: 0, words: 'second cut, other cut' },
  ],
  out: {
    one: { name: 'First share', unit: '%', digits: 1 }, two: { name: 'Second share', unit: '%', digits: 1 }, piece: { name: 'One piece of the first', short: 'One piece', unit: '%', digits: 1 }, sum: { name: 'Both together', unit: '%', digits: 1 }, times: { name: 'The one of the other', unit: '%', digits: 1 }, same: { name: 'Pieces that fit both', digits: 0 }, apart: { name: 'Difference', unit: '%', digits: 1 },
  },
  layers: [{ id: 'names', name: 'In percent', words: 'percent, percentage, decimals' }],
  places: [
    { id: 'table', name: 'On the table', size: 1.6, parts: [
      { id: 'first', name: 'First pizza', at: [430, 440], label: [180, 130], r: 210, out: 'one', what: 'All of it is one whole, however it is cut.', does: 'Cut it into more pieces, and each gets smaller.' },
      { id: 'second', name: 'Second pizza', at: [1170, 440], label: [1420, 130], r: 210, out: 'two', what: 'Just as large, but cut in another way.', does: 'Which is more? With different pieces that is hard to see.' },
      { id: 'fit', name: 'Cut so that they fit', at: [800, 700], label: [800, 860], r: 60, lens: 100, glass: [800, 724], inside: 'bars', out: 'same', what: 'To compare or add them, the pieces have to be of the same size.', does: 'Go in and see how both are cut anew.' },
      { id: 'every', name: 'All fractions in a row', at: [800, 210], label: [800, 60], r: 60, lens: 92, glass: [800, 190], inside: 'line', out: 'apart', what: 'Each fraction has its place on a line.', does: '' },
    ] },
    { id: 'bars', name: 'Pieces that fit', parts: [
      { id: 'anew', name: 'Cut anew', at: [1090, 380], label: [1420, 280], r: 80, out: 'same', what: 'Both are now in pieces of the same size.', does: 'The share has not changed, only the names: more pieces, each smaller by as much.' },
      { id: 'both', name: 'Both together', at: [800, 760], label: [230, 800], r: 80, out: 'sum', what: 'Pieces of one size can simply be counted.', does: 'That is why the lower numbers are never added.' },
      { id: 'square', name: 'A part of a part', at: [1400, 600], label: [1400, 850], r: 60, lens: 104, glass: [1400, 690], inside: 'block', out: 'times', what: 'Half of a third, two thirds of three quarters: “of” means times.', does: '' },
    ] },
    { id: 'block', name: 'A part of a part', parts: [
      { id: 'over', name: 'Where both meet', at: [640, 340], label: [1290, 330], r: 120, out: 'times', what: 'First a share of the columns, then of the rows. What has both is the part of the part.', does: 'All squares: lower number times lower number. The ones you get: upper times upper.' },
    ] },
    { id: 'line', name: 'All in a row', parts: [
      { id: 'mark', name: 'Marks', at: [800, 520], label: [330, 250], r: 90, what: 'All fractions with a lower number up to 12. The taller a mark, the fewer pieces it needs.', does: 'A half is the tallest.' },
      { id: 'mid', name: 'One in between', at: [800, 640], label: [1290, 700], r: 60, out: 'apart', what: 'Between two fractions there is always another one: add the upper numbers, and add the lower ones.', does: 'And between those again. There is no next fraction.' },
    ] },
  ],
  charts: [{ name: 'The more pieces, the smaller each', of: 'cut', lines: [['piece', 'coral']], fill: true, y: { digits: 0, from: 0 }, n: 44 }, { name: 'The two shares, by pieces of the first', of: 'take', lines: [['one', 'coral'], ['two', 'blue', [6, 4]]], y: { digits: 0, from: 0 }, n: 48 }],
  tries: [
    { do: 'Make both shares the same size, but cut differently.', hint: 'Two of four is as much as one of two.', when: '(abs(one - two) < 0.01) * (abs(cut - cut2) > 0.5) * (one > 0) * (one < 100)', so: 'Cut each piece in two, and you have twice as many pieces, each half as large. So 1 of 2, 2 of 4 and 6 of 12 are the same share.' },
    { do: 'Let both together be exactly one whole.', hint: 'What is missing from the first pizza?', when: '(abs(sum - 100) < 0.01) * (one > 0) * (two > 0)', so: 'What is missing from three quarters is one quarter, or two of eight, or three of twelve.' },
    { do: 'Take a half of a third.', hint: 'Set one pizza to 1 of 2 and the other to 1 of 3.', when: '(abs(times - 100 / 6) < 0.01) * (abs(one - two) > 0.01)', so: 'It is a sixth. A part of a part is smaller than both, though one multiplies.' },
  ],
  notice: [
    { ask: 'Turn “Cut into” from 4 to 8. Do you have more now?', answer: 'You still have three pieces, but each is only half as large. So it is half as much. A larger lower number means smaller pieces.' },
    { ask: 'Why is a half and a third not two fifths?', answer: 'Two fifths is 40 percent, and that is less than the half alone. Before one counts, the pieces must be the same: three sixths and two sixths are five sixths.' },
  ],
  tour: [
    { say: 'Two pizzas of the same size. The left one is cut into four, and you have three of the pieces: three quarters.', set: { take: 3, cut: 4, take2: 2, cut2: 3 }, part: 'first' },
    { say: 'The right one is cut into three, and you have two: two thirds. Which is more?', part: 'second' },
    { say: 'So that one can tell, both are cut anew, into twelve pieces each. Nine of them against eight.', in: 'bars' },
    { say: 'Pieces of the same size can also be added: seventeen twelfths, more than one whole.', part: 'both' },
    { say: 'And every fraction has its place on one line. Between two there is always another.', in: 'line' },
    { say: 'Now cut them as you like, and make both shares equal.', home: true, part: null },
  ],
  near: [['chance', 'Three of four is also a chance'], ['slope', 'Two up for three across is a fraction too'], ['chords', 'Strings in halves and thirds sound well together'], ['interest', 'Percent is a fraction of a hundred'], ['Decimals', 'The same, cut into tens']],
  simple: 'Only pieces of one whole, so nothing above twelve twelfths for each. The rules are the same for all other fractions.',
};
