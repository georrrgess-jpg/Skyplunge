'use strict';
// Notes about photosynthesis, and a study guide as the model might write it from them: with one thing that is not in the notes.
const NOTES = `Biology, chapter 4: Photosynthesis

Photosynthesis is the process by which plants turn light energy into chemical energy stored in sugar. It takes place in the chloroplasts of the leaf cells. The green pigment chlorophyll absorbs mostly red and blue light and reflects green light.

The light reactions happen in the thylakoid membranes. Light splits water, oxygen is released, and the energy is stored in ATP and NADPH.

The Calvin cycle happens in the stroma. It uses ATP and NADPH to build sugar from carbon dioxide. The enzyme RuBisCO captures the carbon dioxide. Six carbon dioxide molecules are needed for one glucose.

The overall equation is 6 CO2 + 6 H2O -> C6H12O6 + 6 O2.

The rate depends on light, carbon dioxide and temperature. Above about 40 degrees the enzymes stop working and the rate falls. The factor that is in shortest supply is the limiting factor.`;

const GUIDE = {
  title: 'Photosynthesis', idea: 'Plants catch light and use its energy to build sugar out of air and water.',
  parts: [
    {
      title: 'What it is for',
      say: [
        { t: '**Photosynthesis** turns light into food. A plant takes in light, water and carbon dioxide and makes sugar, in which the energy of the light is stored.', from: 'Photosynthesis is the process by which plants turn light energy into chemical energy stored in sugar.' },
        { t: 'It happens in the **chloroplasts**, tiny green bodies inside the cells of the leaf. They are green because their pigment, chlorophyll, takes up red and blue light and throws the green back.', from: 'The green pigment chlorophyll absorbs mostly red and blue light and reflects green light.' },
        { t: 'Almost all the food on Earth begins here. When you eat bread, you eat sunlight that a plant caught last summer.', from: '' },
      ],
      points: ['Plants turn light energy into chemical energy in sugar', 'They take in water and carbon dioxide', 'It happens in the chloroplasts', 'Chlorophyll absorbs red and blue light and reflects green'],
      figure: { kind: 'flow', title: 'What goes in and what comes out', lines: ['Light -> Chloroplast', 'Water -> Chloroplast', 'Carbon dioxide -> Chloroplast', 'Chloroplast -> Sugar', 'Chloroplast -> Oxygen'] },
      formulas: [{ f: '6 CO_2 + 6 H_2O \\to C_6H_{12}O_6 + 6 O_2', where: [['CO_2', 'carbon dioxide from the air'], ['H_2O', 'water from the roots'], ['C_6H_{12}O_6', 'glucose, a sugar'], ['O_2', 'oxygen, which is released']] }],
      example: { title: 'One glucose, counted', t: 'For one molecule of glucose the plant needs 6 molecules of carbon dioxide and 6 of water. It gives off 6 molecules of oxygen, so $6 + 6 = 12$ molecules go in and 7 come out.' },
      terms: [{ w: 'Chloroplast', m: 'The part of a leaf cell in which photosynthesis takes place.', from: 'It takes place in the chloroplasts of the leaf cells.' }, { w: 'Chlorophyll', m: 'The green pigment that absorbs red and blue light.', from: 'The green pigment chlorophyll absorbs mostly red and blue light and reflects green light.' }],
      mistakes: [{ think: 'Plants take their food from the soil', but: 'The soil gives water and minerals. The sugar is built from carbon dioxide and water, with the energy of light.' }],
      hook: { t: 'Light in, sugar out.', for: [] },
      check: [{ q: 'Why does a leaf look green?', a: 'Chlorophyll absorbs red and blue light and reflects the green, which reaches our eyes.', from: 'The green pigment chlorophyll absorbs mostly red and blue light and reflects green light.' }, { q: 'Where does the energy in sugar come from?', a: 'From light: photosynthesis stores its energy in the sugar.', from: 'Photosynthesis is the process by which plants turn light energy into chemical energy stored in sugar.' }],
      short: ['Light + water + CO2 make sugar + oxygen', 'Place: chloroplasts of the leaf cells', 'Chlorophyll absorbs red and blue, reflects green'],
    },
    {
      title: 'Two stages',
      say: [
        { t: 'The work is done in two stages. The **light reactions** collect energy, the **Calvin cycle** spends it to build sugar.', from: 'The light reactions happen in the thylakoid membranes.' },
        { t: 'In the thylakoid membranes, light splits water. Oxygen is released, and the energy is kept in two carriers, ATP and NADPH. In the stroma, the Calvin cycle uses both to turn carbon dioxide into sugar. The enzyme RuBisCO catches the carbon dioxide.', from: 'Light splits water, oxygen is released, and the energy is stored in ATP and NADPH.' },
      ],
      points: ['The light reactions happen in the thylakoid membranes', 'Light splits water and oxygen is released', 'Energy is carried by ATP and NADPH', 'The Calvin cycle builds sugar from carbon dioxide in the stroma'],
      figure: { kind: 'table', title: 'The two stages side by side', lines: ['Stage: Light reactions, Calvin cycle', 'Place: thylakoids, stroma', 'Needs: light and water, CO2 and ATP', 'Makes: ATP and oxygen, sugar'] },
      formulas: [], example: null,
      terms: [{ w: 'Light reactions', m: 'The first stage: light splits water, and its energy goes into ATP and NADPH.', from: 'Light splits water, oxygen is released, and the energy is stored in ATP and NADPH.' }, { w: 'Calvin cycle', m: 'The second stage: it builds sugar from carbon dioxide.', from: 'It uses ATP and NADPH to build sugar from carbon dioxide.' }, { w: 'RuBisCO', m: 'The enzyme that captures carbon dioxide.', from: 'The enzyme RuBisCO captures the carbon dioxide.' }],
      mistakes: [{ think: 'The Calvin cycle only runs at night', but: 'It needs no light itself, but it needs the ATP and NADPH that light makes. So it mostly runs by day.' }],
      hook: null,
      check: [{ q: 'What happens to the Calvin cycle soon after the light goes out?', a: 'It stops, because the ATP and NADPH from the light reactions run out.', from: 'It uses ATP and NADPH to build sugar from carbon dioxide.' }, { q: 'Which stage releases the oxygen?', a: 'The light reactions, when light splits water.', from: 'Light splits water, oxygen is released' }],
      short: ['1. Light reactions, thylakoids: ATP, NADPH, oxygen', '2. Calvin cycle, stroma: sugar from CO2', 'RuBisCO captures CO2'],
    },
    {
      title: 'What sets the pace',
      say: [
        { t: 'The rate depends on three things: **light**, **carbon dioxide** and **temperature**. The one in shortest supply decides, however much there is of the others. It is called the limiting factor.', from: 'The factor that is in shortest supply is the limiting factor.' },
        { t: 'More warmth speeds the enzymes up, but only so far. Above about 40 degrees they stop working, and the rate falls.', from: 'Above about 40 degrees the enzymes stop working and the rate falls.' },
      ],
      points: ['Light, carbon dioxide and temperature set the rate', 'The scarcest one is the limiting factor', 'Above about 40 degrees the enzymes stop working'],
      figure: { kind: 'mind', title: 'Three factors', lines: ['Rate: light, carbon dioxide, temperature', 'light: brightness', 'carbon dioxide: air', 'temperature: enzymes, 40 degrees'] },
      formulas: [], example: { title: 'A greenhouse in winter', t: 'It is bright and warm inside, and still the tomatoes grow slowly. The windows are shut, so the carbon dioxide runs low: that is the limiting factor. Opening a window helps more than another lamp.' },
      terms: [{ w: 'Limiting factor', m: 'What is in shortest supply and so decides the rate.', from: 'The factor that is in shortest supply is the limiting factor.' }],
      mistakes: [], hook: { t: 'A chain is as strong as its weakest link: so is a leaf.', for: [] },
      check: [{ q: 'It is 25 degrees with plenty of carbon dioxide, and evening is falling. What limits the rate?', a: 'The light, as it is what is running short.', from: 'The rate depends on light, carbon dioxide and temperature.' }],
      short: ['Rate: light, CO2, temperature', 'The scarcest one limits', 'Above about 40 °C enzymes fail'],
    },
  ],
};
const WAY = { title: 'Like a kitchen', say: [{ t: 'Think of the leaf as a kitchen. Light is the stove, water and air are the ingredients, and sugar is the meal.', from: '' }, { t: 'Without the stove nothing gets cooked, however full the shelves are.', from: '' }], figure: null, formula: null };
const HEARD = {
  points: [{ n: 1, state: 'right', said: 'turn light into sugar' }, { n: 2, state: 'partly', said: 'they need water' }, { n: 3, state: 'missing', said: '' }, { n: 4, state: 'missing', said: '' }],
  wrong: [{ said: 'the food comes from the soil', true: 'The sugar is built from carbon dioxide and water, not taken from the soil.' }, { said: 'plants eat stones', true: 'They do not.' }],
  good: 'You said clearly that light becomes sugar.', ask: 'Where in the leaf does this happen?', answer: 'In the chloroplasts.',
};
const TOLD = 'Plants turn light into sugar and they need water. I think the food comes from the soil.';

module.exports = { NOTES, GUIDE, WAY, HEARD, TOLD };
