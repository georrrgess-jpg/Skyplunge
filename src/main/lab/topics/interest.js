'use strict';
module.exports = {
  title: 'Compound interest', subject: 'Money', hue: 'green',
  words: 'compound interest, interest, saving, savings, investing, exponential growth, interest rate, how money grows, inflation, retirement savings, investment',
  idea: 'Interest earns interest, and after a while that is most of it.',
  vars: [
    { id: 'start', name: 'At the start', unit: '', min: 0, max: 20000, step: 100, start: 1000, say: 'What lies there on the first day.', words: 'start, initial, starting amount', zero: 0 },
    { id: 'month', name: 'Added each month', unit: '', min: 0, max: 1000, step: 10, start: 100, words: 'monthly, each month, saving, contribution', zero: 0 },
    { id: 'rate', name: 'Interest in a year', unit: '%', min: 0, max: 12, step: 0.1, start: 5, digits: 1, say: 'A savings account gives 1 to 4. Shares all over the world have given about 7 on the long average, with bad years in between.', words: 'interest, rate, interest rate', zero: 0 },
    { id: 'costs', name: 'Yearly costs', unit: '%', min: 0, max: 3, step: 0.05, start: 0.2, digits: 2, say: 'What a bank or a fund keeps, of all there is, every year.', words: 'costs, fees, fee', zero: 0 },
    { id: 'prices', name: 'Prices rise by', unit: '%', min: 0, max: 8, step: 0.1, start: 2, digits: 1, say: 'Inflation. It eats from the other end.', words: 'inflation, prices', zero: 0 },
  ],
  out: {
    total: { name: 'All of it', unit: '', digits: 0 }, paid: { name: 'Paid in', unit: '', digits: 0 }, grown: { name: 'Interest', unit: '', digits: 0 }, simple: { name: 'Without interest on interest', short: 'Simple interest', unit: '', digits: 0 }, worth: { name: 'Worth in today’s money', short: 'Today’s money', unit: '', digits: 0 }, share: { name: 'Share that is interest', unit: '%', digits: 0 }, twice: { name: 'It doubles in', unit: 'years', digits: 1 }, end: { name: 'After 50 years', unit: '', digits: 0 },
  },
  time: { span: 50, unit: 'years', name: 'Years', rate: 5, digits: 0, start: 30 },
  layers: [{ id: 'real', name: 'In today’s money', words: 'real value, todays money, worth' }],
  places: [
    { id: 'years', name: 'Year by year', frame: [800, 450, 1600, 900], parts: [
      { id: 'own', name: 'Paid in', at: [500, 700], label: [250, 470], r: 60, out: 'paid', what: 'What you put there yourself.', does: 'It grows in a straight line.' },
      { id: 'more', name: 'Interest', at: [900, 500], label: [520, 250], r: 60, out: 'grown', what: 'What the money has earned.', does: 'At first it is next to nothing. That is why so many give up too early.' },
      { id: 'now', name: 'This year', at: [900, 400], label: [900, 80], r: 50, lens: 120, glass: [330, 200], inside: 'year', out: 'total', what: 'Go in and see what happens within one year.', does: '' },
    ] },
    { id: 'year', name: 'Within one year', parts: [
      { id: 'was', name: 'What was there', at: [400, 690], label: [400, 850], r: 120, what: 'All of last year, your own money and its interest together.', does: 'The bank does not ask which coin is which.' },
      { id: 'new', name: 'New interest', at: [1330, 690], label: [1330, 850], r: 120, what: 'The green coins were earned by your own money. The golden ones by earlier interest.', does: 'Every year there are more golden ones.' },
    ] },
  ],
  charts: [{ name: 'How it grows', of: 'time', lines: [['total', 'green'], ['simple', 'blue', [6, 4]], ['paid', 'gold']], y: { digits: 0, from: 0 }, n: 50 }, { name: 'After 50 years, by interest rate', of: 'rate', lines: [['end', 'coral']], fill: true, y: { digits: 0, from: 0 }, n: 48 }],
  tries: [
    { do: 'Let more than half of it be interest.', hint: 'You need no more money for this. Turn the time.', when: 'share > 50', so: 'Time does more than money. Whoever begins at 20 with 100 a month has more at 65 than somebody who begins at 40 with 200.' },
    { do: 'Find a rate at which it doubles every ten years.', hint: 'There is a rule of thumb: divide 72 by the rate.', when: 'abs(twice - 10) < 0.35', so: 'About 7 percent after costs. 72 divided by the rate gives the years, good enough to do in your head. It works for debts too, and those often cost 15.' },
    { do: 'Keep the rate, and lose a third of the end by costs alone.', hint: 'One or two percent sound harmless. Set the time to 50 years.', when: '(costs >= 1.4) * (t >= 45)', so: 'Costs are taken from all of it, every year, and they are missed by compound interest too. Over 50 years 1.5 percent a year take a good third. It is worth looking at the small print.' },
  ],
  notice: [{ ask: 'Switch on “In today’s money”. When does saving bring nothing at all?', answer: 'When prices rise as fast as the interest. The number on paper grows, but it buys no more than before.' }, { ask: 'Look at the first ten years and at the last ten. What is the difference?', answer: 'It is the same rule each year, but each time on a larger heap. The last ten years bring more than the first thirty. Bacteria, nuclear chain reactions and rumours grow in this way too.' }],
  tour: [
    { say: 'Each column is a year. Gold is what you have paid in, green is the interest.', part: 'own', t: 10 },
    { say: 'In the first years there is hardly any green. This is where most people stop.', t: 12, part: 'more' },
    { say: 'But interest earns interest. Watch what the later years do.', t: 12, play: true, part: null },
    { say: 'Within one year: the green coins come from your own money, the golden ones from earlier interest.', in: 'year' },
    { say: 'Now try it out: at which rate does it double in ten years?', home: true },
  ],
  near: [['market', 'Where prices come from'], ['chance', 'Why good and bad years even out, but not at once'], ['chords', 'Equal steps that multiply'], ['Epidemics', 'Grow by the same rule'], ['Loans', 'The same, against you']],
  simple: 'A steady rate, as no real investment has, and no taxes. This shows how the rule works. It is no advice.',
};
