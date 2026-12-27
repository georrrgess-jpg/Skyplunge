'use strict';
// A picture has three stages and one worked example. The extra explanation
// stays beside its stage, so a second reading can take a different approach.
const step = (title, text, help) => ({ title, text, help });
const check = (question, choices, correct, hint, why) => ({ question, choices, correct, hint, why });
const topics = [
  {
    id: 'photosynthesis', title: 'Photosynthesis', subject: 'Biology', goal: 'How does a leaf make sugar?',
    steps: [
      step('Catch the light', 'Chlorophyll, a green pigment inside chloroplasts, absorbs light. That energy powers the reactions that make sugar.', 'A leaf works a little like a solar panel. It captures energy from light. The plant can store that energy in chemical bonds.'),
      step('Bring in the ingredients', 'Roots take up water. Tiny pores in the leaf let carbon dioxide in from the air. The carbon in that gas will become part of the sugar.', 'Follow the blue path up the stem and the other arrow into the leaf. Water comes from below, carbon dioxide from the air.'),
      step('Build sugar and release oxygen', 'Light powers the splitting of water, releasing oxygen. The plant uses energy from the light reactions to turn carbon dioxide into the building blocks of sugars.', 'The plant can use sugar for growth or store some as starch. The oxygen that escapes comes from the water molecules that split.'),
      step('Trace a sugar molecule', 'One glucose molecule contains six carbon atoms. Each carbon dioxide molecule supplies one carbon atom. It takes six carbon dioxide molecules to supply all six.', 'Count the six dots inside the sugar ring. Each stands for one carbon atom. This picture tracks carbon only. Water and light are still needed.'),
    ],
    quiz: [
      check('Where does the carbon in plant sugar come from?', ['Water', 'Carbon dioxide', 'Sunlight'], 1, 'Look for a gas that enters through pores.', 'Carbon dioxide supplies carbon. Sunlight provides energy and water supplies hydrogen.'),
      check('Which part of photosynthesis releases oxygen gas?', ['Splitting water', 'Absorbing carbon dioxide', 'Storing starch'], 0, 'Think of the molecule that travels up the stem.', 'The light reactions split water and release oxygen gas.'),
    ],
  },
  {
    id: 'water', title: 'Water cycle', subject: 'Earth science', goal: 'Where does rain go next?',
    steps: [
      step('Water evaporates', 'Sunlight warms the lake. Some water molecules escape from the surface into the air as invisible water vapor.', 'Wet clothes can dry without boiling. Molecules at the surface with enough energy can leave the liquid.'),
      step('Cloud droplets form', 'As moist air rises and cools, water vapor can condense onto tiny particles. Many small droplets together make a visible cloud.', 'A cold glass on a warm day gets wet on the outside. Water vapor in the surrounding air cools and forms liquid droplets.'),
      step('Rain returns to the ground', 'Droplets can collide and grow. When they fall as rain, some water flows downhill into streams and lakes. Some soaks into the ground.', 'Rain and snow are forms of precipitation. Water can take many paths back to a lake, even through rock and soil.'),
      step('Follow a puddle', 'A puddle shrinks on a sunny afternoon. Some water evaporates. Later, that vapor cools into cloud droplets. Imagine a drop falling as rain and flowing back to the lake.', 'Start at the lake and follow the arrows. Changing between vapor and liquid moves water around without creating new water.'),
    ],
    quiz: [
      check('What makes a cloud of tiny liquid droplets appear?', ['Runoff', 'Evaporation', 'Condensation'], 2, 'Water vapor cools and becomes liquid.', 'Condensation turns invisible vapor into the tiny droplets we can see together as a cloud.'),
      check('A wet towel dries on a line. Which process moved water into the air?', ['Evaporation', 'Precipitation', 'Condensation'], 0, 'The water started as a liquid and ended as a gas.', 'During evaporation, molecules leave the liquid surface as vapor.'),
    ],
  },
  {
    id: 'fractions', title: 'Fractions', subject: 'Math', goal: 'Why is one half the same as two quarters?',
    steps: [
      step('Divide a whole equally', 'Split one bar into four equal parts. The denominator is the bottom number in a fraction. It tells us how many equal parts make up the whole.', 'Each piece has to be the same size. If four friends share this bar equally, each gets one quarter.'),
      step('Count the shaded parts', 'Shade two of the four parts. The numerator, the top number, counts the shaded parts. We have two fourths.', 'Count all four pieces first. Now count the two shaded ones. Read the fraction as “two out of four”.'),
      step('Compare the same length', 'The shaded parts cover exactly as much of the bar as one half. Two fourths and one half name the same amount.', 'Group the quarters in pairs. Now the bar has two equal groups. One of those groups is shaded.'),
      step('Share a tray of brownies', 'Cut a tray into eight equal pieces. Four pieces cover half the tray. Divide both numbers in four eighths by four and you get one half.', 'Group four pieces together. You get two groups the same size. One group contains all the shaded pieces.'),
    ],
    quiz: [
      check('Which fraction covers half of a bar?', ['3/8', '2/6', '3/6'], 2, 'Double the top number. Does it equal the bottom number?', 'Three of six equal pieces cover half the bar. Divide both numbers by three to get one half.'),
      check('Three of eight equal slices are left. What is the denominator?', ['3', '8', '5'], 1, 'How many equal slices made up the whole?', 'The denominator counts all eight equal slices. The numerator counts the three that are left.'),
    ],
  },
  {
    id: 'slope', title: 'Slope', subject: 'Math', goal: 'How steep is a line?',
    steps: [
      step('Start with the run', 'Move from the point at (1, 1) toward the point at (5, 3). The horizontal change, called the run, is 5 minus 1. That is 4 units to the right.', 'The first number in each pair is the horizontal position. Count the grid spaces between those positions.'),
      step('Measure the rise', 'Now count the vertical change. From a height of 1 to a height of 3, the rise is 2 units.', 'The second number in each pair gives its height. Subtract the starting height from the ending height.'),
      step('Divide rise by run', 'Slope is rise divided by run. Here, 2 divided by 4 is one half. For every unit to the right, the line rises half a unit.', 'Take a smaller step along the same line. Moving 2 units to the right takes you up 1 unit. The ratio stays the same.'),
      step('Try a downhill ramp', 'Move from (1, 3) to (5, 1). The run is 4, but the rise is now negative 2. Negative 2 divided by 4 gives a slope of negative one half.', 'The line slopes down as you move right. The ending height is lower than the starting height, so the rise has a minus sign.'),
    ],
    quiz: [
      check('A path rises 3 meters in 6 horizontal meters. What is the slope?', ['One half', 'Two', 'Three'], 0, 'Put the vertical change on top.', 'Divide the rise of 3 by the run of 6 to get one half.'),
      check('Moving to the right, a line drops 4 units over a run of 2. What is its slope?', ['Two', 'One half', 'Negative two'], 2, 'A drop makes the rise negative.', 'The rise is negative 4. Divide it by 2 to get negative 2.'),
    ],
  },
  {
    id: 'matter', title: 'States of matter', subject: 'Physics', goal: 'What changes when ice melts?',
    steps: [
      step('Solid particles vibrate', 'In a solid, particles vibrate around fixed positions. The solid holds its own shape.', 'Think of people in assigned seats. They can move a little while staying in the same place.'),
      step('Liquid particles slip past one another', 'During melting, particles gain enough energy to move past their neighbors. A liquid takes the shape of its container and keeps roughly the same volume.', 'The particles are still close together. Pour water from a cup into a bowl and its shape changes.'),
      step('A gas spreads out', 'In a gas the particles move freely, traveling much farther between collisions. A gas spreads to fill the space available.', 'There is a lot of space between gas particles. The particles themselves do not need to grow.'),
      step('Cool water vapor', 'Water vapor touches a cold mirror. It loses energy and condenses into liquid droplets. Each particle is still a water molecule.', 'Compare the dots before and after. The molecules come closer together. No new substance has formed.'),
    ],
    quiz: [
      check('Which state has a fixed shape and particles that vibrate in place?', ['Liquid', 'Solid', 'Gas'], 1, 'Imagine the particles in assigned seats.', 'In a solid the particles stay near fixed positions, even as they vibrate.'),
      check('What changes when ice melts?', ['Water molecules get larger', 'Water becomes a new substance', 'Molecules can slide past one another'], 2, 'Think about how ice and liquid water fit in a glass.', 'The molecules are still water. Melting lets them move past their neighbors.'),
    ],
  },
];

module.exports = { topics };
