'use strict';
// A worksheet to try everything on, there from the start and without a key: all of it can be marked here.
const { sound } = require('./check');

const QUESTIONS = [
  { type: 'choice', q: 'A pizza is cut into 8 equal pieces, and you eat 2 of them. Which part of the pizza is **left**?', choices: ['$\\frac{3}{4}$', '$\\frac{1}{4}$', '$\\frac{2}{8}$', '$\\frac{6}{2}$'], right: [0], topic: 'Fractions', points: 1, level: 1,
    hints: ['Read the last word of the question again: which pieces are meant?', 'Count the pieces that are left, and put them over all the pieces there were.', 'It begins as six out of eight. Can both numbers be divided by the same one?'],
    steps: [{ do: '$8 - 2 = 6$ pieces are left.', why: 'The question is about what is left, not about what you ate.' }, { do: 'That is $\\frac{6}{8}$ of the pizza.', why: 'The part goes on top, the whole below.' }, { do: '$\\frac{6}{8} = \\frac{3}{4}$', why: 'Both can be divided by 2, and the amount stays the same.' }], mistake: 'Taking the part that was eaten instead of the part that is left.' },
  { type: 'solve', q: 'Solve for $x$. Write your working down as you go.\n\n$$2x + 3 = 11$$', answer: 'x = 4', test: '2*x + 3 = 11', topic: 'Equations', points: 3, level: 2,
    hints: ['You want $x$ alone on one side. What stands in its way?', 'Whatever you do on one side, do on the other as well.', 'First take the 3 away on both sides.'],
    steps: [{ do: '$2x + 3 - 3 = 11 - 3$', why: 'Taking 3 away on both sides keeps them equal and frees the term with $x$.' }, { do: '$2x = 8$', why: 'On the left the 3 is gone, on the right $11 - 3 = 8$.' }, { do: '$x = 8/2 = 4$', why: 'Two of them are 8, so one is half of it.' }], mistake: 'Taking the 3 away on one side only.' },
  { type: 'number', q: 'A cyclist rides 100 m in 8 s. How fast is she on average?', value: 12.5, unit: 'm/s', formula: 'd / t', values: { d: 100, t: 8 }, topic: 'Motion', points: 2, level: 2,
    figure: { kind: 'bar', title: 'Distance after each two seconds, in metres', lines: ['2 s: 22', '4 s: 47', '6 s: 74', '8 s: 100'] },
    hints: ['Speed says how far one gets in one second.', 'Divide the distance by the time.', 'It is 100 m shared out over 8 seconds.'],
    steps: [{ do: '$v = \\frac{d}{t}$', why: 'Speed is distance for each unit of time.' }, { do: '$v = \\frac{100}{8} = 12.5$', why: 'In metres and seconds, so the result is in metres per second.' }], mistake: 'Dividing the time by the distance.' },
  { type: 'label', q: 'Two stages of the water cycle have lost their names. What are they called?', figure: { kind: 'cycle', title: 'The water cycle', lines: ['[[Evaporation|evaporate|evaporating]]: the sun warms the sea', 'Condensation: vapour becomes clouds', '[[Precipitation|rain|rainfall|snow]]: it falls on the land', 'Collection: rivers run back'] }, topic: 'Water', points: 2, level: 2,
    hints: ['Look at what stands below each number.', 'The first turns water into vapour, the other brings it down again.', 'The first begins with E, the other with P, or say what falls from a cloud.'],
    steps: [{ do: 'At 1 the water rises as vapour: evaporation.', why: 'Warm water turns into a gas and leaves the sea.' }, { do: 'At 2 it falls from the clouds: precipitation.', why: 'That is the word for rain, snow and hail together.' }], mistake: 'Mixing up evaporation and condensation.' },
  { type: 'order', q: 'Put the steps of an experiment in the order in which they are done.', items: ['Ask a question', 'Make a guess that can be tested', 'Plan and do the test', 'Look at the results', 'Say whether the guess was right'], topic: 'Science', points: 2, level: 1,
    hints: ['Which step can stand there before anything else has happened?', 'A guess comes before the test, or it would be no guess.', 'It ends with an answer to the question.'],
    steps: [{ do: 'A question comes first, then a guess.', why: 'Without them nobody knows what to test.' }, { do: 'Then the test, and what it shows.', why: 'Results can only be looked at once they are there.' }, { do: 'At the end the guess is held against the results.', why: 'That is the point of all of it.' }], mistake: 'Making the guess after the results are known.' },
  { type: 'gaps', q: 'Plants make their own food. With the energy of [[light|sunlight|the sun]] they turn water and [[carbon dioxide|CO2]] into sugar, and set [[oxygen|O2]] free.', extra: ['nitrogen', 'soil'], topic: 'Plants', points: 3, level: 1,
    hints: ['The whole thing is called photosynthesis. What does “photo” mean?', 'One of the gases is what we breathe out, the other what we breathe in.', 'The first gap shines, the last one keeps us alive.'],
    steps: [{ do: 'Light gives the energy.', why: '“Photo” is the Greek word for light.' }, { do: 'Carbon dioxide goes in, and oxygen comes out.', why: 'The carbon becomes part of the sugar.' }], mistake: 'Swapping the two gases.' },
  { type: 'true', q: 'A heavy stone falls much faster than a light one of the same shape.', truth: false, because: 'Everything falls equally fast when the air hardly matters; the heavier stone is pulled harder, but it is also harder to get moving.', topic: 'Motion', points: 2, level: 3,
    hints: ['Try it in your mind: two stones, one hand each, let go together.', 'A heavier stone is pulled harder. What else is it?', 'Galileo is said to have tried this from a tower.'],
    steps: [{ do: 'The heavy stone is pulled down harder.', why: 'Its weight is larger.' }, { do: 'It is also harder to get moving, by just as much.', why: 'Its mass is larger too, and the two cancel out.' }, { do: 'So both land together: the sentence is false.', why: 'Only the air can make a difference, as with a feather.' }], mistake: 'Thinking only of the pull and not of the mass that has to be moved.' },
];

/** @returns what store.add() wants. The questions go through the same checks as all others. */
const example = () => ({ title: 'A first worksheet', subject: 'Science', intro: 'Seven short questions, one of each kind. Say “hint”, “check my answer” or “show me the next step” whenever you like.', kind: 'practice', level: 'mixed', minutes: 10, from: 'example', source: 'Made by Bob for a try', questions: QUESTIONS.map((c) => sound(c)).filter((x) => x.q).map((x) => x.q) });

module.exports = { example, QUESTIONS };
