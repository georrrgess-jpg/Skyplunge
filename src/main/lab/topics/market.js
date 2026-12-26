'use strict';
module.exports = {
  title: 'Supply and demand', subject: 'Money', hue: 'coral',
  words: 'supply and demand, market, markets, prices, price, economics, how prices are made, equilibrium, shortage, inflation of prices, taxes, price cap, rent control',
  idea: 'Nobody sets the price. It moves until as many want to buy as want to sell.',
  vars: [
    { id: 'purse', name: 'What buyers can spend', unit: '%', min: 40, max: 180, step: 5, start: 100, say: 'More money in the purse, a heat wave, a new fashion: all of it raises what people would pay.', words: 'income, money, demand, buyers', more: 'richer', less: 'poorer' },
    { id: 'toil', name: 'What growing apples costs', unit: '%', min: 40, max: 220, step: 5, start: 100, say: 'Frost, dear fuel or a good harvest change it.', words: 'cost, costs, production, supply, growers' },
    { id: 'tax', name: 'Tax on each kilo', unit: '', min: 0, max: 3, step: 0.1, start: 0, digits: 2, words: 'tax, taxes', zero: 0 },
    { id: 'cap', name: 'Highest price allowed', unit: '', min: 0.5, max: 7, step: 0.1, start: 7, digits: 2, say: 'All the way to the right it plays no part.', words: 'cap, limit, price cap, maximum price, ceiling' },
  ],
  out: {
    price: { name: 'Price of a kilo', unit: '', digits: 2 }, want: { name: 'Want to buy', digits: 0 }, offer: { name: 'Want to sell', digits: 0 }, sold: { name: 'Kilos sold', digits: 0 }, short: { name: 'Go home without apples', digits: 0 }, left: { name: 'Keep their apples', digits: 0 }, take: { name: 'Tax taken in', unit: '', digits: 1 }, glad: { name: 'Saved by the buyers', unit: '', digits: 1 }, gain: { name: 'Earned by the growers', unit: '', digits: 1 },
  },
  time: { span: 20, unit: 'weeks', name: 'Weeks', rate: 2.4, digits: 0 },
  layers: [{ id: 'gain', name: 'Who gains how much', words: 'gain, gains, benefit, surplus' }],
  places: [
    { id: 'square', name: 'The market', frame: [800, 450, 1600, 900], parts: [
      { id: 'buyers', name: 'Buyers', at: [420, 560], label: [330, 860], r: 120, out: 'want', what: 'Each column shows how much one of them would pay at most. The keenest stand in the middle.', does: 'Whoever stands above the price buys.' },
      { id: 'growers', name: 'Growers', at: [1180, 640], label: [1270, 860], r: 120, out: 'offer', what: 'Each column shows what a kilo costs one of them to grow. The cheapest stand in the middle.', does: 'Whoever stands below the price sells.' },
      { id: 'price', name: 'Price', at: [800, 400], label: [1000, 130], r: 60, lens: 104, glass: [800, 170], inside: 'deal', out: 'price', what: 'If more want to buy than to sell, sellers can ask for more. If apples are left over, they have to ask for less.', does: 'So it finds its place.' },
    ] },
    { id: 'deal', name: 'One purchase', parts: [
      { id: 'buyer', name: 'What the buyer gains', at: [330, 420], label: [150, 200], r: 90, what: 'The apples are worth more to her than she pays.', does: 'The difference is hers.' },
      { id: 'grower', name: 'What the grower gains', at: [1260, 600], label: [1440, 330], r: 90, what: 'He gets more than the apples have cost him.', does: 'Both are better off, or they would not trade.' },
    ] },
  ],
  charts: [{ name: 'How the price finds its place', of: 'time', lines: [['price', 'coral']], y: { digits: 2, from: 0, to: 7 }, n: 60 }, { name: 'Buyers and growers at each price', of: 'own', id: 'cross', x: { name: 'Price', digits: 1 }, y: { digits: 0 } }],
  tries: [
    { do: 'Frost: growing apples costs half as much again. What happens to the price?', hint: 'Set the cost to 150 and wait some weeks.', when: '(toil >= 150) * (t > 12)', so: 'It goes up, but by less than the cost. Some growers give up, some buyers do without, and the rest share the burden.' },
    { do: 'Protect the buyers: allow no price above 1.50. Does it help them?', hint: 'Look at how many go home without apples.', when: '(cap <= 1.5) * (short >= 5) * (t > 3)', so: 'Whoever gets apples gets them cheaper. But fewer are grown, and many go home with none. This is what happens with rents too, only more slowly.' },
    { do: 'Put on a tax of 1. Who pays it?', hint: 'Compare the price before and after. Does it rise by the whole tax?', when: '(tax >= 1) * (t > 12)', so: 'Both do. The price rises by about 60 hundredths, and the growers bear the rest. The one who can do without more easily pays less of it, whatever the law says.' },
  ],
  notice: [{ ask: 'The first buyer would have paid 5. Why does he pay no more than the others?', answer: 'Because nobody knows, and because the next stall would sell to him for less. Airlines try to find out: that is why the seat beside yours had another price.' }, { ask: 'Air is worth more to us than diamonds. Why does it cost nothing?', answer: 'The price does not show how useful a thing is, but how useful one more of it is, and how hard it is to get. There is air enough for all.' }],
  tour: [
    { say: 'On the left the buyers. The higher the column, the more somebody would pay for a kilo of apples.', part: 'buyers' },
    { say: 'On the right the growers. The higher the column, the more it costs them.', part: 'growers' },
    { say: 'The line is the price. At first too many want to buy, so it rises, until both sides are equally many.', part: 'price', t: 0, play: true },
    { say: 'In one single purchase both gain something.', in: 'deal' },
    { say: 'Now you make the weather and the laws. See what the price does.', home: true, part: null },
  ],
  near: [['interest', 'What becomes of money over time'], ['chance', 'Why shares go up and down'], ['orbits', 'Another thing that settles by itself'], ['Inflation', 'When all prices rise at once'], ['Monopoly', 'When there is only one seller']],
  simple: '32 buyers and 32 growers, one kind of apple, and everyone knows the price. Real markets are slower and less fair.',
};
