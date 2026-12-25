'use strict';
// A deck to try before there are notes of one's own, and before there is a key: everything that cards can have is in it.
const c = (topic, q, a, from, wrong, more = {}) => ({ topic, q, a, from, wrong, general: true, ...more });

module.exports = {
  name: 'The solar system', source: 'An example from me', example: true,
  cards: [
    c('Planets', 'Which planet is closest to the Sun?', 'Mercury', 'Mercury is the planet closest to the Sun.', ['Venus', 'Mars', 'Earth'], {
      hint: 'It is also the smallest of them.',
      why: { why: 'Mercury circles the Sun at about 58 million kilometres, less than half of our own distance. The closer a planet is, the stronger the Sun pulls on it and the faster it has to move. That is why its year is over after only 88 days.', example: 'While we wait for one birthday, somebody on Mercury would have had four.', hook: 'Mercury was the messenger of the Roman gods: the fastest of them has the shortest way.', figure: { kind: 'steps', title: 'From the Sun outwards', lines: ['Mercury', 'Venus', 'Earth', 'Mars'] } },
    }),
    c('Planets', 'Which planet is the largest?', 'Jupiter', 'Jupiter is the largest planet, more than eleven times as wide as Earth.', ['Saturn', 'Neptune', 'Uranus'], {
      hint: 'It has a red spot that is a storm.',
      why: { why: 'Jupiter formed early and far enough from the Sun for ice to be solid, so it could gather a great deal of matter. It was heavy enough to hold on to hydrogen and helium, the two most common gases. So it grew until most of what was left had gone into it.', example: 'If Earth were a grape, Jupiter would be about as large as a basketball.', hook: 'Jupiter was the king of the Roman gods, and the king is the biggest.', figure: { kind: 'bar', title: 'Width in thousands of kilometres', lines: ['Jupiter: 143', 'Saturn: 121', 'Uranus: 51', 'Neptune: 50', 'Earth: 13'] } },
    }),
    c('Planets', 'Which planet is the hottest?', 'Venus', 'Venus is the hottest planet, because its thick air holds the heat.', ['Mercury', 'Mars', 'Jupiter'], {
      hint: 'It is not the one closest to the Sun.',
      why: { why: 'Venus has very thick air, nearly all of it carbon dioxide. Sunlight gets in and warms the ground, but the heat cannot get out again. This is called the greenhouse effect, and on Venus it keeps the ground at about 465 degrees Celsius by day and by night.', example: 'It is what happens in a car with closed windows on a sunny day, only far stronger.', hook: 'Mercury sits closer to the fire, but Venus wears the thicker coat.', figure: { kind: 'flow', title: 'Why the heat stays', lines: ['Sunlight -> Ground: warms it', 'Ground -> Thick air: heat', 'Thick air -> Ground: sends it back'] } },
    }),
    c('Planets', 'How many planets does the solar system have?', '8', 'Since Pluto counts as a dwarf planet, the solar system has 8 planets.', [], { also: ['eight'], hint: 'Pluto is no longer one of them.' }),
    c('Movement', 'What holds the planets on their way round the Sun?', 'Gravity', 'Gravity holds the planets on their way round the Sun.', ['Magnetism', 'Friction', 'Sunlight'], { also: ['the gravity of the Sun', 'gravitation'], hint: 'The same thing lets an apple fall.' }),
    c('Movement', 'How long does Earth take to go round the Sun once?', 'One year', 'Earth goes round the Sun once in one year, a little more than 365 days.', ['One day', 'One month', 'Ten years'], { also: ['365 days', 'a year', '365 and a quarter days'], hint: 'You celebrate it with a cake.' }),
    c('Movement', 'What causes day and night?', 'Earth turns on its own axis', 'Day and night come about because Earth turns on its own axis once in 24 hours.', ['Earth moves round the Sun', 'The Moon covers the Sun', 'The Sun moves round Earth'], { also: ['the rotation of the Earth', 'Earth spins', 'Earth’s rotation'], hint: 'Think of a ball that spins under a lamp.' }),
    c('Movement', 'What causes the seasons?', 'The tilt of Earth’s axis', 'The seasons come from the tilt of Earth’s axis, about 23 degrees.', ['The distance to the Sun', 'The heat of the Moon', 'The speed of the wind'], {
      also: ['the axis is tilted', 'Earth is tilted', 'the tilt of the Earth'], hint: 'A globe never stands quite upright.',
      why: { why: 'Earth’s axis leans to one side and keeps leaning the same way all year. So for half of the year the north is turned to the Sun, and for the other half the south is. The side that is turned to it gets steeper light and longer days, and that is summer.', example: 'In December it is winter in Canada and summer in Australia, though both are on the same planet, at the same distance from the Sun.', hook: 'No tilt, no summer holidays.', figure: { kind: 'cycle', title: 'One year in the north', lines: ['Spring', 'Summer', 'Autumn', 'Winter'] } },
    }),
    c('Moons and more', 'How many moons does Earth have?', '1', 'Earth has 1 moon, which goes round it in about 27 days.', [], { also: ['one'], hint: 'You can see it tonight, clouds permitting.' }),
    c('Moons and more', 'What are Saturn’s rings mostly made of?', 'Ice', 'Saturn’s rings are mostly made of ice, in pieces from grains to blocks as large as a house.', ['Fire', 'Iron', 'Gas'], { also: ['water ice', 'ice and rock', 'pieces of ice'], hint: 'It is cold out there.' }),
    c('Moons and more', 'Between which two planets does the asteroid belt lie?', 'Mars and Jupiter', 'The asteroid belt lies between Mars and Jupiter.', ['Earth and Mars', 'Jupiter and Saturn', 'Venus and Earth'], { hint: 'Between the last small planet and the first large one.' }),
    c('Moons and more', 'About how long does sunlight take to reach Earth?', '8 minutes', 'Sunlight takes about 8 minutes to reach Earth.', [], { also: ['about 8 minutes', '8 minutes and 20 seconds'], hint: 'About as long as it takes to boil an egg.' }),
  ],
};
