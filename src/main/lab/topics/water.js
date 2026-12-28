'use strict';
module.exports = {
  title: 'The water cycle', subject: 'Earth', hue: 'blue',
  words: 'water cycle, cycle of water, rain, how rain forms, clouds, evaporation, condensation, rain shadow, hydrologic cycle, precipitation, groundwater, where rain comes from, water',
  idea: 'The same water goes round and round: up from the sea, down over the mountains, and back.',
  vars: [
    { id: 'warm', name: 'Air over the sea', unit: '°C', min: -5, max: 35, step: 1, start: 18, say: 'Warm air can hold more water: about 7 percent more for each degree.', more: 'warmer, hotter', less: 'colder, cooler', words: 'temperature, heat, warmth, air' },
    { id: 'damp', name: 'How damp it is', unit: '%', min: 30, max: 100, step: 1, start: 75, say: 'At 100 percent the air is full, and no more goes in.', more: 'damper, wetter, more humid', less: 'drier, less humid', words: 'humidity, damp, moisture' },
    { id: 'wind', name: 'Wind from the sea', unit: 'm/s', min: 0, max: 20, step: 1, start: 6, say: 'It carries the damp air away, so that the sea can give off more.', more: 'windier', less: 'calmer', words: 'wind, breeze', zero: 'no wind' },
    { id: 'high', name: 'Mountains', unit: 'm', min: 0, max: 3500, step: 100, start: 2000, say: 'They push the air up. You can also drag the peak.', words: 'mountains, mountain, peak, height, hills', zero: 'no mountains, flat land' },
    { id: 'wood', name: 'Forest on the land', unit: '%', min: 0, max: 100, step: 5, start: 50, say: 'Trees lift water out of the ground and give it back to the air.', words: 'forest, trees, wood, woods', zero: 'no trees, no forest' },
  ],
  out: {
    rise: { name: 'Evaporates from the sea', short: 'Evaporates', unit: 'mm a day', digits: 1 }, holds: { name: 'Water in the air', short: 'In the air', unit: 'g/m³', digits: 1 }, full: { name: 'Most it can hold', short: 'Full', unit: 'g/m³', digits: 1 },
    base: { name: 'Clouds begin at', unit: 'm', digits: 0 }, rain: { name: 'Falls on this side', short: 'Falls', unit: 'g of each kg of air', digits: 1 }, snow: { name: 'Snow above', unit: 'm', digits: 0 },
    behind: { name: 'Behind the mountains', unit: '°C', digits: 0 }, dry: { name: 'How damp it is there', unit: '%', digits: 0 }, run: { name: 'Runs back to the sea', unit: '%', digits: 0 },
  },
  time: { span: 25, unit: 'days', name: 'One drop on its way', rate: 1.5, digits: 0, loop: true, start: 4, marks: [[0, 'In the air'], [9, 'Falls'], [10.5, 'In the river'], [24, 'Sea']] },
  layers: [{ id: 'wind', name: 'Wind', on: true, say: 'The way of the air, over the mountains.', words: 'wind, air, arrows' }, { id: 'temps', name: 'Temperatures', words: 'temperature, temperatures, degrees' }],
  places: [
    { id: 'land', name: 'Sea and mountains', size: 40000, parts: [
      { id: 'sea', name: 'The sea', at: [250, 660], label: [330, 720], r: 90, lens: 96, glass: [170, 420], inside: 'skin', out: 'rise', what: 'Nine tenths of all water that rises comes from the sea.', does: 'The sun warms it, and the fastest molecules fly off. The salt stays behind.' },
      { id: 'cloud', name: 'Clouds', at: [800, 400], label: [620, 120], r: 100, lens: 96, glass: [430, 170], inside: 'drops', out: 'base', what: 'Air that rises gets colder, and cold air holds less water.', does: 'What is too much becomes tiny drops: that is a cloud.' },
      { id: 'fall', name: 'Rain and snow', at: [900, 480], label: [1130, 250], r: 80, out: 'rain', what: 'Here the air loses its water.', does: 'The higher the mountains, the more is squeezed out of it.' },
      { id: 'river', name: 'River', at: [720, 610], label: [660, 740], r: 60, out: 'run', what: 'It brings back what fell on the land.', does: 'In a river a drop is on its way for two or three weeks.' },
      { id: 'ground', name: 'Groundwater', at: [1000, 790], label: [840, 870], r: 80, lens: 96, glass: [1190, 780], inside: 'soil', what: 'A part seeps in and creeps between the grains.', does: 'It feeds springs and wells, even when it has not rained for months. Some of it is thousands of years old.' },
      { id: 'lee', name: 'Behind the mountains', at: [1430, 600], label: [1440, 500], r: 90, out: 'dry', what: 'The same air comes down again, without its water.', does: 'On the way down it gets warm and dry. Many deserts lie here.' },
    ] },
    { id: 'skin', name: 'The skin of the sea', size: 6e-9, parts: [
      { id: 'fast', name: 'One that gets away', at: [980, 330], label: [1200, 250], r: 60, out: 'holds', what: 'All molecules jostle, but only the fastest can tear themselves loose.', does: 'They take their energy with them. That is why sweat cools.' },
      { id: 'hold', name: 'Held by the others', at: [560, 700], label: [560, 840], r: 90, what: 'Each molecule is a little magnet, with a plus side and a minus side.', does: 'So they hold on to each other, let go, and hold on again.' },
      { id: 'back', name: 'One that comes back', at: [360, 340], label: [260, 220], r: 60, out: 'full', what: 'When the air is full, as many fall back as fly off.', does: 'Then nothing dries any more, not even the washing.' },
    ] },
    { id: 'drops', name: 'Inside the cloud', size: 0.0004, parts: [
      { id: 'seed', name: 'A grain in the middle', at: [540, 420], label: [380, 250], r: 80, what: 'Salt, dust or soot. Without such a grain hardly any drop would begin.', does: 'The water settles on it. In very clean air there are few clouds.' },
      { id: 'big', name: 'A drop that falls', at: [1010, 480], label: [1290, 370], r: 150, out: 'rain', what: 'A drop of rain is made of about a million cloud drops.', does: 'It falls, bumps into smaller ones and takes them along.' },
    ] },
    { id: 'soil', name: 'In the ground', size: 0.02, parts: [
      { id: 'root', name: 'A root', at: [420, 260], label: [250, 420], r: 70, what: 'Fine hairs drink the water between the grains.', does: 'A large tree lifts some hundred litres on a summer day, and nearly all of it goes into the air.' },
      { id: 'level', name: 'Water table', at: [1150, 580], label: [1330, 500], r: 70, out: 'run', what: 'Below this line every gap is full.', does: 'A well has to reach down to here.' },
    ] },
  ],
  charts: [{ name: 'What the air can hold', of: 'warm', lines: [['full', 'coral', [6, 4]], ['holds', 'blue']], y: { digits: 0, from: 0 }, n: 40 }, { name: 'What falls, by height of the mountains', of: 'high', lines: [['rain', 'teal']], fill: true, y: { digits: 0, from: 0 }, n: 40 }],
  tries: [
    { do: 'Put snow on the peak.', hint: 'It has to be below zero up there. There are two ways to do that.', when: '(snow < high - 100) * (high > 300)', so: 'Air that rises gets about 6 to 10 degrees colder for each kilometre. So there is snow on high mountains even near the equator.' },
    { do: 'Make a desert behind the mountains: air with less than 25 percent damp.', hint: 'What comes down on this side is missing on the other.', when: 'dry < 25', so: 'That is a rain shadow. Death Valley lies behind the Sierra Nevada, and it hardly ever rains there.' },
    { do: 'Let the clouds lie on the sea.', hint: 'A cloud on the ground is called fog. Air that is full does not have to rise first.', when: 'base < 60', so: 'Fog is a cloud that one stands in. In very dry air the clouds hang at 2,000 metres and more instead.' },
  ],
  notice: [
    { ask: 'Take the mountains away. What happens to the rain?', answer: 'Nothing pushes the air up, so it does not cool and keeps its water. In flat country it takes warm ground or a front to make it rise, and rain comes less often.' },
    { ask: 'Take away the forest. Where does the water go?', answer: 'More of it runs off at once, and less goes back into the air. Then it rains less farther inland, and the rivers swell faster.' },
  ],
  tour: [
    { say: 'The sun shines on the sea. All the time some water gets loose and goes up as a gas that nobody can see.', part: 'sea', t: 0, play: true },
    { say: 'This is what it looks like up close: only the fastest molecules get away.', in: 'skin' },
    { say: 'The wind carries the damp air to the mountains. It has to rise and gets cold, and now the water shows: it is a cloud.', home: true, part: 'cloud', t: 4 },
    { say: 'In the cloud a million tiny drops join until one is heavy enough to fall.', in: 'drops' },
    { say: 'A part runs back in rivers, a part seeps into the ground. After some weeks the drop is in the sea again.', home: true, part: 'river', t: 11 },
    { say: 'Now you make the weather. Try to get snow on the peak.', part: null },
  ],
  near: [['matter', 'Why water flies off, and what it costs'], ['leaf', 'How plants lift it out of the ground'], ['plates', 'Where the mountains come from'], ['Oceans', 'Where 97 percent of it is'], ['Climate', 'Warmer air carries more water']],
  simple: 'One wind that always blows from the sea, and the same air all the way. How much runs off is a rough mean: soil, slope and season decide it too.',
};
