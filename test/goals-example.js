'use strict';
// Three goals as they lie in the file, made by hand after section 3 of DESIGN-goals.md: a draft that waits for its yes, one on
// its way with a step in every state that there is, and one that is done. For tests and pictures; names and places are made up.
//   example.NOW                     Thursday, 18 February 2027, half past nine
//   example.goals, .draft, .going, .done    never change them: structuredClone() first, or put them into a store
//   example.view(id, more)          one goal as the page gets it, from the real src/main/goals/view.js
//   example.list()                  what the handler `view` of the page gives
const { whole, summary } = require('../src/main/goals/view');
const { print } = require('../src/main/goals/change');

const NOW = +new Date(2027, 1, 18, 9, 30), at = (day, hour = 10) => +new Date(2027, 1, day, hour);
const step = (id, title, who, more = {}) => ({ id, title, who, make: who === 'bob' ? 'text' : '', what: '', check: who === 'bob' ? { say: title, count: 0, fields: [], max: '' } : null, uses: [], needs: [], minutes: who === 'you' ? 20 : 10,
  latest: null, earliest: null, day: '', fixed: false, state: 'open', redo: false, tries: 0, why: '', hold: 0, usd: 0, at: 0, look: '', out: null, old: null, base: '', options: [], pick: 0, answer: '', assumed: false, task: '', event: '', ...more });
const out = (line, more = {}) => { const o = { line, text: '', table: null, files: [], sources: [], project: '', checked: true, print: '', ...more }; return { ...o, print: print(o) }; };
const made = (o, more = {}) => ({ state: 'done', tries: 1, out: o, base: o.print, ...more });
const answered = (answer, more = {}) => ({ state: 'done', answer, base: print(answer), ...more });
const table = (head, ...rows) => ({ head, rows: rows.map((cells) => ({ cells })) });
const fact = (key, label, value, type = 'text', from = 'said') => ({ key, label, value, type, from });
const source = (title, path) => ({ title, url: `https://example.com/${path}` });

const HOTELS = 'Compare three hotels in {city} from {due}, for {nights} nights and {people} people, within {budget} for the whole trip. Give price, area and distance to the centre.';
const going = { id: 'lisbonab', title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip', wish: 'Get me ready for my trip to Lisbon in March', done: 'Flight and hotel are booked, the days are planned and the bag is packed.', state: 'on',
  due: { day: '2027-03-09', sure: true, from: 'said', is: 'departure', event: '' },
  facts: [fact('city', 'City', 'Lisbon'), fact('budget', 'Budget', '800 euros', 'money'), fact('nights', 'Nights', '4', 'number', 'calendar'), fact('people', 'People', '2', 'number', 'guess'), fact('likes', 'You like', 'old trams and good food', 'text', 'guess')],
  steps: [
    step('s1', 'Compare flights', 'bob', { what: 'Compare three flights to {city} on {due}, with times, stops and price.', check: { say: 'three flights with times and price', count: 3, fields: ['price', 'stops'], max: 'budget' }, uses: ['city', 'due', 'budget'], day: '2027-02-12', at: at(12), usd: 0.066,
      ...made(out('Three flights leave that morning; the direct one is 40 euros more.', { table: table(['Flight', 'Leaves', 'Stops', 'Price'], ['Morning, direct', '7:40', '0', '164 euros'], ['Noon, one stop', '12:10', '1', '124 euros'], ['Evening, direct', '19:55', '0', '171 euros']), sources: [source('Flights to Lisbon', 'flights')] })) }),
    step('s2', 'Which flight do you take?', 'decide', { needs: ['s1'], day: '2027-02-15', at: at(15), options: [{ label: 'Morning, direct', why: 'You have the first afternoon there.' }, { label: 'Noon, one stop', why: 'It is the cheapest.' }], ...answered('Morning, direct') }),
    step('s3', 'Book the flight', 'you', { what: 'Book {s2} to {city} on {due} for {people} people.', uses: ['city', 'due', 'people'], needs: ['s2'], latest: 14, day: '2027-02-19', task: 'task-1' }),
    step('s4', 'Compare three hotels', 'bob', { what: HOTELS, check: { say: 'three hotels with price and area', count: 3, fields: ['price', 'area'], max: 'budget' }, uses: ['city', 'due', 'nights', 'people', 'budget'], day: '2027-02-18', state: 'going', tries: 1, hold: 0.07 }),
    step('s5', 'Which hotel do you take?', 'decide', { needs: ['s4'], day: '2027-02-22' }),
    step('s6', 'Book the hotel', 'you', { what: 'Book {s5} in {city} from {due} for {nights} nights.', uses: ['city', 'due', 'nights'], needs: ['s5'], latest: 7, day: '2027-02-23' }),
    step('s7', 'Find day trips', 'bob', { what: 'Find three day trips from {city} by train, for people who like {likes}. Give the time on the train and the price.', check: { say: 'three day trips with travel time', count: 3, fields: ['price'], max: '' }, uses: ['city', 'likes'], day: '2027-02-13', at: at(13), usd: 0.071,
      ...made(out('Three places are under an hour away by train.', { text: 'Sintra has the palaces in the hills and is best on a weekday morning. Cascais is by the sea, with a path along the cliffs. Setúbal is for fish and boats.', table: table(['Place', 'By train', 'Price'], ['Sintra', '40 minutes', '5 euros'], ['Cascais', '33 minutes', '5 euros'], ['Setúbal', '55 minutes', '9 euros']), sources: [source('Trains around Lisbon', 'trains'), source('Three day trips', 'trips')] })) }),
    step('s8', 'Where do you go for a day?', 'decide', { needs: ['s7'], day: '2027-02-18', options: [{ label: 'Sintra', why: 'The palaces are what most people come for.' }, { label: 'Cascais', why: 'By the sea, and the shortest way.' }], pick: 0 }),
    step('s9', 'Look up opening times', 'bob', { what: 'Look up the opening times of four museums in {city} in the week of {due}.', check: { say: 'four museums with opening times', count: 4, fields: ['open'], max: '' }, uses: ['city', 'due'], day: '2027-02-14', at: at(14), usd: 0.08, state: 'part', tries: 2, why: 'the times of the tile museum are missing',
      out: out('Three of four museums are open that week.', { table: table(['Museum', 'Open'], ['Design', '10 to 18'], ['Maritime', '10 to 17'], ['Trams', '10 to 18, closed Sundays']), checked: false }) }),
    step('s10', 'Find tickets for the tram', 'bob', { what: 'Find out what a day ticket for the trams of {city} costs and where to get it.', uses: ['city'], day: '2027-02-15', at: at(16), usd: 0.06, state: 'failed', tries: 2, why: 'the page did not open' }),
    step('s11', 'Say what weather to pack for', 'bob', { what: 'Sum up the usual weather in {city} around {due} and what to wear.', uses: ['city', 'due'], day: '2027-02-16', at: at(16), usd: 0.02,
      ...made(out('Mild days and cool evenings; take a jacket for rain.', { text: 'By day about 18 degrees, in the evening 11. It rains on every third day.' })), state: 'stale', why: 'departure',
      old: out('Cool and often wet.', { text: 'By day about 15 degrees.' }) }),
    step('s12', 'Ask for days off', 'you', { uses: ['due'], day: '2027-02-15', at: at(15, 14), state: 'done', look: 'departure' }),
    step('s13', 'Make cards with useful phrases', 'bob', { make: 'cards', what: 'Make 20 cards with useful phrases for a trip to {city}.', check: { say: '20 cards', count: 20, fields: [], max: '' }, uses: ['city'], day: '2027-02-17', state: 'held', why: 'press' }),
    step('s14', 'Check your passport', 'you', { minutes: 5, latest: 10, day: '2027-02-17', fixed: true }),
    step('s15', 'Get travel insurance', 'you', { day: '2027-02-24', state: 'skipped' }),
    step('s16', 'Write the plan for the days', 'bob', { what: 'Write a plan for {nights} days in {city} with {s8} and three museums, on one page.', check: { say: 'one page with every day', count: 4, fields: [], max: '' }, uses: ['nights', 'city'], needs: ['s8', 's9'], day: '2027-02-22' }),
    step('s17', 'Pack', 'you', { minutes: 45, latest: 1, earliest: 2, day: '2027-03-07', fixed: true }),
  ],
  limit: 0.5, guess: 0.31, spent: 0.42, private: false, at: at(12, 9), changed: at(17), begun: at(12, 9) + 60e3,
  log: [{ at: at(12, 9), text: 'Planned' }, { at: at(12, 9) + 60e3, text: 'Begun' }, { at: at(17), text: 'The departure is on 9 March now' }] };

const draft = { id: 'fairabcd', title: 'Science fair project', names: ['fair', 'science', 'project'], kind: 'project', wish: 'Help me with my science fair project about plants and music, it is due on the 14th of March', done: 'The experiment is finished and the poster is handed in.', state: 'draft',
  due: { day: '2027-03-14', sure: true, from: 'said', is: 'hand-in', event: '' }, facts: [fact('topic', 'Topic', 'plants and music'), fact('plants', 'Plants', '6 bean plants', 'text', 'guess')],
  steps: [
    step('s1', 'Research plants and sound', 'bob', { what: 'Research what is known about {topic}, with three studies in simple words.', check: { say: 'three studies with their result', count: 3, fields: ['result'], max: '' }, uses: ['topic'], day: '2027-02-18' }),
    step('s2', 'Write the plan of the experiment', 'bob', { what: 'Write how to test {topic} at home with {plants}: what to measure, how often, and what stays the same.', uses: ['topic', 'plants'], needs: ['s1'], day: '2027-02-18' }),
    step('s3', 'Which music do they hear?', 'decide', { needs: ['s2'], day: '2027-02-21', options: [{ label: 'Classical against silence', why: 'It is the clearest comparison.' }, { label: 'Three kinds of music', why: 'It shows more, and needs more plants.' }] }),
    step('s4', 'Buy seeds and pots', 'you', { needs: ['s2'], minutes: 45, latest: 18, day: '2027-02-20' }),
    step('s5', 'Set up the experiment', 'you', { needs: ['s3', 's4'], minutes: 60, latest: 16, day: '2027-02-22' }),
    step('s6', 'Measure the plants a last time', 'you', { needs: ['s5'], minutes: 30, latest: 4, earliest: 5, day: '2027-03-09' }),
    step('s7', 'Make the charts', 'bob', { make: 'notebook', what: 'Make two charts of how the plants grew from the measurements.', check: { say: 'two charts with names on the axes', count: 2, fields: [], max: '' }, needs: ['s6'], latest: 3, day: '2027-03-10' }),
    step('s8', 'Make the poster', 'bob', { make: 'picture', what: 'Make a poster about {topic}: question, how it was tested, charts, result.', uses: ['topic'], needs: ['s7'], latest: 2, day: '2027-03-10' }),
    step('s9', 'Print and hand in the poster', 'you', { needs: ['s8'], minutes: 30, day: '2027-03-12' }),
  ],
  limit: 0.35, guess: 0.2, spent: 0.008, private: false, at: NOW - 60e3, changed: NOW - 60e3, begun: 0, log: [{ at: NOW - 60e3, text: 'Planned' }] };

const done = { id: 'birthday', title: 'Birthday dinner', names: ['birthday', 'dinner'], kind: 'event', wish: 'Let us plan the birthday dinner for the 14th', done: 'Eight people have eaten well.', state: 'done', due: { day: '2027-02-14', sure: true, from: 'said', is: 'dinner', event: '' },
  facts: [fact('guests', 'Guests', '8', 'number')],
  steps: [
    step('s1', 'Suggest a menu', 'bob', { what: 'Suggest a menu for {guests} people that can be cooked the day before.', uses: ['guests'], day: '2027-02-08', at: at(8), usd: 0.02, ...made(out('Soup, lasagne and a lemon cake, all from the day before.', { text: 'Starter: tomato soup. Main: lasagne, half of it without meat. Dessert: lemon cake.' })) }),
    step('s2', 'Make the invitation', 'bob', { make: 'picture', what: 'Make an invitation for a birthday dinner on {due}.', uses: ['due'], day: '2027-02-08', at: at(8, 11), usd: 0.03, ...made(out('An invitation with lemons around the edge.', { files: ['C:\\Users\\Somebody\\Documents\\Bob\\Invitation.png'], project: 'p1' })) }),
    step('s3', 'Send the invitation', 'you', { needs: ['s2'], minutes: 5, day: '2027-02-09', at: at(9), state: 'done' }),
    step('s4', 'Cook the day before', 'you', { needs: ['s1'], minutes: 120, latest: 1, day: '2027-02-12', at: at(12, 18), state: 'done' }),
  ],
  limit: 0.2, guess: 0.05, spent: 0.058, private: false, at: at(7), changed: at(12, 18), begun: at(7), log: [{ at: at(7), text: 'Begun' }] };

const goals = [draft, going, done];
const view = (id = going.id, more = {}) => whole(goals.find((g) => g.id === id), { now: NOW, doing: id === going.id ? ['s4'] : [], left: null, moved: null, back: id === going.id, ...more });
const list = () => ({ goals: goals.map((g) => summary(g, NOW)), planning: [], kept: true, key: true, awake: true });

module.exports = { NOW, goals, draft, going, done, view, list, step, out, print };
