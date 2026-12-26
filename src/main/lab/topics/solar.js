'use strict';
module.exports = {
  title: 'The solar system to scale', subject: 'Space', hue: 'gold',
  words: 'solar system, planets, the planets, sun, how big is the solar system, distances in space, scale of the solar system, earth and moon, mercury, venus, mars, jupiter, saturn, uranus, neptune, space',
  idea: 'Every picture you know of it is wrong. This one has the true distances.',
  vars: [
    { id: 'big', name: 'Planets drawn larger', unit: 'times', min: 1, max: 6000, step: 1, start: 3000, log: true, digits: 0, say: 'At 1 you see them as they are: far too small to be seen.', words: 'enlarge, larger, size of the planets, magnify, bigger planets', zero: 1 },
    { id: 'ball', name: 'If the sun were so wide', unit: 'cm', min: 1, max: 500, step: 1, start: 24, log: true, digits: 0, say: 'A football is 22 cm, a coin 2.', words: 'ball, model, football, sun' },
    { id: 'mass', name: 'Mass of the sun', unit: 'times', min: 0.2, max: 4, step: 0.05, start: 1, digits: 2, say: 'More mass pulls harder, so everything has to go round faster.', words: 'mass, weight of the sun, heavier sun', more: 'heavier', less: 'lighter' },
    { id: 'tilt', name: 'Seen from', unit: '°', min: 4, max: 90, step: 1, start: 34, say: 'At 90 you look straight down on it, at 4 almost from the side.', words: 'tilt, angle, view, from above' },
  ],
  out: {
    earth: { name: 'Then the Earth is as wide as', unit: 'mm', digits: 2 }, away: { name: 'Then the Earth is away', unit: 'm', digits: 1 }, neptune: { name: 'Then Neptune is away', unit: 'm', digits: 0 }, star: { name: 'Then the next star is away', unit: 'km', digits: 0 }, year: { name: 'One year on Earth', unit: 'days', digits: 0 }, light: { name: 'Light from the sun to Earth', unit: 'min', digits: 1 },
  },
  time: { span: 12, unit: 'years', name: 'Years', rate: 0.4, digits: 1, loop: true },
  layers: [{ id: 'ways', name: 'Orbits', on: true, words: 'orbits, paths, ways' }, { id: 'names', name: 'Names', on: true, words: 'names' }],
  places: [
    { id: 'all', name: 'Out to Neptune', size: 1.52e13, frame: [800, 450, 1600, 900], parts: [
      { id: 'inner', name: 'The inner planets', at: [800, 450], label: [1000, 180], r: 60, lens: 54, inside: 'inner', what: 'Everything from the sun to Mars lies in this small spot.', does: 'Go in.' },
      { id: 'jup', name: 'Jupiter', at: [900, 500], label: [1000, 700], r: 34, what: 'Heavier than all the other planets together. Eleven Earths fit side by side across it.', does: 'One year there lasts nearly twelve of ours.' },
      { id: 'sat', name: 'Saturn', at: [700, 400], label: [430, 250], r: 34, what: 'Its rings are 280,000 km wide, and mostly no thicker than a house is high.', does: '' },
      { id: 'nep', name: 'Neptune', at: [200, 450], label: [260, 700], r: 34, what: 'Thirty times as far from the sun as we are. Light needs four hours to get there.', does: 'It was found in 1846 by reckoning, before anyone had seen it.' },
      { id: 'gap', name: 'The empty space', at: [1130, 330], label: [1330, 220], r: 90, what: 'Between the planets there is almost nothing: some ten atoms in a thimble.', does: 'This is what drawings leave out, since it takes up nearly all of the room.' },
    ] },
    { id: 'inner', name: 'The inner planets', size: 5.1e11, parts: [
      { id: 'sun', name: 'Sun', at: [800, 450], label: [980, 240], r: 40, out: 'light', what: '109 Earths side by side. It holds 99.9 percent of all there is here.', does: 'Even so, it is a speck in its own system.' },
      { id: 'mer', name: 'Mercury', at: [900, 450], label: [1000, 640], r: 30, what: 'The smallest. Its day is longer than its year.', does: '' },
      { id: 'ven', name: 'Venus', at: [600, 450], label: [420, 250], r: 30, what: 'Hotter than Mercury though farther out: 460 degrees under thick clouds.', does: '' },
      { id: 'mar', name: 'Mars', at: [400, 600], label: [300, 720], r: 30, what: 'Half as wide as the Earth. A trip there takes about seven months.', does: '' },
      { id: 'home', name: 'Earth and Moon', at: [1200, 450], label: [1330, 620], r: 30, lens: 34, inside: 'moon', out: 'year', what: 'We are here, eight light minutes from the sun.', does: '' },
    ] },
    { id: 'moon', name: 'Earth and Moon', size: 9e8, parts: [
      { id: 'earth', name: 'Earth', at: [800, 450], label: [640, 250], r: 40, lens: 58, inside: 'earth', what: '12,742 km wide.', does: '' },
      { id: 'luna', name: 'Moon', at: [1480, 450], label: [1340, 280], r: 40, what: 'Thirty Earths fit between us and it, or all the other planets side by side.', does: 'Light needs a little over a second.' },
      { id: 'geo', name: 'TV satellites', at: [875, 450], label: [960, 720], r: 30, what: 'They are 36,000 km up, and go round once a day. So they always stand over the same spot.', does: '' },
    ] },
    { id: 'earth', name: 'Earth', size: 3e7, parts: [
      { id: 'air', name: 'The air', at: [1062, 243], label: [1290, 160], r: 40, what: 'A film. Three quarters of it lie below 11 km, no thicker than the skin on an apple.', does: 'All weather happens in it.' },
      { id: 'iss', name: 'Space station', at: [800, 90], label: [1000, 60], r: 40, what: '400 km up. That is as far as from London to Paris.', does: 'It looks high from below, and close from here.' },
    ] },
  ],
  charts: [{ name: 'The farther out, the longer the year', of: 'own', id: 'kepler', x: { name: 'Distance, Earth is 1', digits: 1 }, y: { unit: 'years', digits: 1 } }, { name: 'How wide the planets are, Earth is 1', of: 'own', id: 'wide', x: { digits: 0 }, y: { digits: 0 } }],
  tries: [
    { do: 'See the planets in their true size.', hint: 'Set the first handle to 1. Then look for the Earth.', when: 'big < 1.5', so: 'They are gone. On a page as wide as this one the Earth would be a ten-thousandth of a millimetre. That is why no book shows sizes and distances together.' },
    { do: 'Build it in your street: make Neptune come to about 1 kilometre away.', hint: 'Turn the size of the sun and watch how far away Neptune is.', when: '(neptune > 900) * (neptune < 1100)', so: 'The sun is then a ball of about 30 centimetres, the Earth a peppercorn 33 metres away. And the next star would be as far off as Australia is from Europe.' },
    { do: 'Shorten the year to about half.', hint: 'What makes a planet go round faster?', when: '(year > 170) * (year < 195)', so: 'Four times the mass, half the year. It goes with the root. In this way astronomers weigh stars: they watch how fast something goes round them.' },
  ],
  notice: [{ ask: 'Look at the first chart. Neptune is 30 times as far out as we are. Why does its year not last 30 years, but 165?', answer: 'Its way is 30 times as long, and out there the sun pulls so weakly that it goes round five times more slowly. Kepler found the rule: the square of the year goes with the cube of the distance.' }],
  tour: [
    { say: 'These are the true distances. The planets are drawn three thousand times too large, or you would not see one of them.', part: null, play: true },
    { say: 'The four inner planets fit into this small spot.', in: 'inner' },
    { say: 'Here we are. This is all the way people have ever travelled: from the Earth to the Moon.', in: 'moon' },
    { say: 'And this is home. The air is thinner than the line around it.', in: 'earth' },
    { say: 'Now go back out, and set the planets to their true size.', home: true, part: null },
  ],
  near: [['orbits', 'Why the planets do not fall into the sun'], ['lens', 'How telescopes gather light'], ['plates', 'What goes on inside the Earth'], ['How stars shine', 'The fire that is no fire'], ['The Milky Way', 'Our sun is one of some hundred billion'], ['Seasons', 'A slant of 23 degrees makes summer and winter']],
  simple: 'The orbits are drawn as circles, all in one plane. In truth they are slightly long-drawn and tilted a little.',
};
