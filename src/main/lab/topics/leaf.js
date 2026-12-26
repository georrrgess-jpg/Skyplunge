'use strict';
module.exports = {
  title: 'Photosynthesis', subject: 'Living things', hue: 'green',
  words: 'photosynthesis, leaf, leaves, plants, plant, how plants grow, how plants make food, how leaves work, chlorophyll, chloroplast, stomata',
  idea: 'A leaf builds sugar out of air, water and light.',
  vars: [
    { id: 'light', name: 'Sunlight', unit: '% of full sun', min: 0, max: 100, step: 1, start: 25, say: 'A bright office has about 1 %, a cloudy day 20 %.', words: 'light, sun, sunlight, brightness', more: 'brighter, sunnier', less: 'darker', zero: 0 },
    { id: 'co2', name: 'Carbon dioxide in the air', unit: 'ppm', min: 100, max: 1200, step: 10, start: 425, say: 'Of a million molecules of air so many are carbon dioxide. Before the age of coal it was 280.', words: 'carbon dioxide, co2' },
    { id: 'temp', name: 'Temperature', unit: '°C', min: 0, max: 48, step: 1, start: 23, say: 'Warmth speeds up the enzymes, heat destroys them.', words: 'temperature, warmth', more: 'warmer, hotter', less: 'colder, cooler' },
    { id: 'open', name: 'Pores of the leaf', unit: '% open', min: 0, max: 100, step: 5, start: 80, say: 'When water is short, the plant shuts them.', words: 'pores, stomata, water', more: 'open', less: 'shut, closed', zero: 0 },
  ],
  out: {
    rate: { name: 'Carbon dioxide taken in', short: 'Taken in', unit: 'µmol/m² s', digits: 1 }, sugar: { name: 'Sugar made', unit: 'g/m² h', digits: 2 }, oxy: { name: 'Oxygen given off', unit: 'l/m² h', digits: 2 }, water: { name: 'Water lost', unit: 'g/m² h', digits: 0 }, limit: { name: 'What holds it back', digits: 0 },
    lamp: { name: 'What the light would allow', short: 'Light allows', unit: 'µmol/m² s', digits: 1 }, gas: { name: 'What the gas would allow', short: 'Gas allows', unit: 'µmol/m² s', digits: 1 },
  },
  time: null,
  layers: [{ id: 'flow', name: 'What goes in and out', on: true, words: 'flow, arrows, in and out' }],
  places: [
    { id: 'plant', name: 'The plant', size: 1.8, frame: [800, 450, 1600, 900], parts: [
      { id: 'sun', name: 'Sunlight', at: [330, 160], label: [560, 90], r: 80, what: 'The energy for it all.', does: 'It comes from the sun in eight minutes and stays in the sugar, for years or, as coal, for millions of them.' },
      { id: 'leaf', name: 'Leaf', at: [1010, 330], label: [1200, 110], r: 90, lens: 124, glass: [1330, 380], inside: 'section', out: 'sugar', what: 'Thinner than cardboard, and turned to the light.', does: 'All the sugar of the plant is made here.' },
      { id: 'stem', name: 'Stem', at: [806, 560], label: [560, 530], r: 60, what: 'Two sets of pipes.', does: 'Water goes up, sugar goes down.' },
      { id: 'root', name: 'Roots', at: [740, 810], label: [470, 790], r: 90, out: 'water', what: 'They take up water and salts.', does: 'Most of the water only passes through and leaves by the pores. Only a hundredth becomes part of the plant.' },
    ] },
    { id: 'section', name: 'Cut through the leaf', size: 3.4e-4, parts: [
      { id: 'skin', name: 'Skin with wax', at: [260, 122], label: [180, 48], r: 60, what: 'Clear, so that light gets in, and tight, so that water does not get out.', does: '' },
      { id: 'pal', name: 'Upper cells', at: [620, 300], label: [420, 330], r: 90, lens: 70, inside: 'chloro', what: 'They stand side by side like bottles, full of green grains.', does: 'Go into one of the grains.' },
      { id: 'spongy', name: 'Loose cells', at: [540, 600], label: [300, 610], r: 90, what: 'With air between them.', does: 'Here the gas can reach every cell.' },
      { id: 'vein', name: 'Vein', at: [1290, 540], label: [1440, 380], r: 110, what: 'Blue pipes bring water, orange ones take the sugar away.', does: '' },
      { id: 'pore', name: 'Pore', at: [860, 812], label: [1090, 860], r: 80, out: 'water', what: 'Two guard cells around a gap.', does: 'Full of water they bend apart, limp they close. Carbon dioxide comes in here, and water vapour gets lost.' },
    ] },
    { id: 'chloro', name: 'A chloroplast', size: 6e-6, parts: [
      { id: 'stack', name: 'Stacks of membranes', at: [560, 420], label: [340, 170], r: 90, lens: 84, inside: 'skin', what: 'Flat bags full of green pigment.', does: 'Here the light is caught.' },
      { id: 'juice', name: 'The sugar ring', at: [1060, 480], label: [1210, 200], r: 100, out: 'rate', what: 'A ring of reactions, named after Melvin Calvin.', does: 'It fixes carbon dioxide and builds sugar, with the energy that the light has charged up. It needs no light itself.' },
      { id: 'coat', name: 'Double skin', at: [1330, 700], label: [1430, 810], r: 60, what: 'Once these grains were free bacteria.', does: 'More than a billion years ago one of them moved into a cell, and stayed. They still have their own DNA.' },
    ] },
    { id: 'skin', name: 'In the green membrane', size: 6e-8, parts: [
      { id: 'ps2', name: 'First light catcher', at: [330, 450], label: [230, 170], r: 110, what: 'Chlorophyll takes up red and blue light. It has no use for the green, so leaves look green.', does: 'The light lifts an electron. To replace it, water is split, and the oxygen we breathe is what is left over.' },
      { id: 'pump', name: 'Pump', at: [640, 450], label: [650, 200], r: 80, what: 'The electrons drive it.', does: 'It carries protons to the inside, until they are crowded there.' },
      { id: 'ps1', name: 'Second light catcher', at: [930, 450], label: [930, 170], r: 100, what: 'It lifts the electron once more.', does: 'The electron is then loaded onto a carrier, called NADPH.' },
      { id: 'mill', name: 'Mill', at: [1290, 450], label: [1400, 160], r: 100, out: 'oxy', what: 'A true rotor, ten thousandths of a thousandth of a millimetre wide.', does: 'Protons stream out through it and turn it. Each turn makes three ATP, the small change of energy in all living things.' },
    ] },
  ],
  charts: [{ name: 'How fast it goes, by light', of: 'light', lines: [['rate', 'green']], fill: true, y: { unit: 'µmol/m² s', digits: 0 } }, { name: 'How fast it goes, by carbon dioxide', of: 'co2', lines: [['rate', 'blue']], fill: true, y: { unit: 'µmol/m² s', digits: 0 } }],
  tries: [
    { do: 'Full sun, and still it goes no faster. Find out what holds it back.', hint: 'Turn the light all the way up. Then try the other handles one by one.', when: '(light >= 90) * (rate > 24)', so: 'With plenty of light it is the carbon dioxide that is short. What there is least of sets the pace. Growers know this and blow carbon dioxide into their greenhouses.' },
    { do: 'Find the best temperature for this plant.', hint: 'Watch the sugar as you go up slowly from 10 degrees.', when: '(temp >= 24) * (temp <= 33) * (rate > 12)', so: 'Up to about 30 degrees warmth speeds up the enzymes. Above that they lose their shape, and the leaf gains nothing more. Maize and other plants from hot lands are built for more.' },
    { do: 'A drought: lose less than 60 grams of water an hour, and still make some sugar.', hint: 'Shut the pores, but not quite. What happens to the gas?', when: '(water < 60) * (rate > 3)', so: 'This is the plant’s hardest choice: through the same pore comes its food and goes its water. A cactus opens its pores only at night.' },
  ],
  notice: [{ ask: 'A tree weighs tons. Where did all that wood come from?', answer: 'From the air. Nearly all of its dry weight is carbon and oxygen out of carbon dioxide, and hydrogen out of water. The soil gives only about a hundredth.' }, { ask: 'Set the light to zero. Why does the number go below nothing?', answer: 'A plant breathes too, day and night. In the dark it burns some of its sugar and gives off carbon dioxide, just as you do.' }],
  tour: [
    { say: 'A plant stands in the sun. Everything it is made of, it builds itself. Let’s see where.', part: 'leaf' },
    { say: 'Cut through a leaf: on top close-packed cells full of green grains, below them air, and at the bottom a pore.', in: 'section' },
    { say: 'One such green grain. In the stacks light is caught, in the clear space beside them sugar is built.', in: 'chloro' },
    { say: 'And here light becomes chemistry. It knocks electrons loose, water is split to replace them, and oxygen is set free.', in: 'skin' },
    { say: 'Now you be the gardener. Give it full sun, and find out what it needs then.', home: true, part: null },
  ],
  near: [['heart', 'Carries the oxygen that leaves give off'], ['power', 'Coal is old sunlight out of leaves'], ['cell', 'The enzymes are built after this plan'], ['lens', 'Why light bends and splits into colours'], ['Climate change', 'What becomes of all the carbon dioxide'], ['The food chain', 'Everything eaten began in a leaf']],
  simple: 'Numbers for one square metre of leaf of a plant like wheat, after the model by Farquhar. Humidity is set at 60 %.',
};
