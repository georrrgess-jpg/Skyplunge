'use strict';
// "Teach me": three steps, an example with real numbers and a question, on the picture of a topic of Discover. What a step
// does to the picture is written as in the tour of the topic (../lab/topics); a number is the step of that tour. Nothing of
// this goes to the model. The numbers are those that the picture itself reckons: test/lab-teach.test.js compares them.
const { plain } = require('.');

const q = (ask, options, right, hint, why, more = {}) => ({ ask, options, right, hint, why, ...more });
const LESSONS = {
  engine: {
    steps: [{ say: 'A piston goes down and draws in air and a little gasoline. Then it comes up and squeezes them to a tenth.', t: 290, part: 'piston' }, 2, 3],
    example: { say: 'At 2,400 turns a minute there are 20 power strokes a second in this cylinder. Each does 382 joules of work. That makes 7.6 kilowatts.', sum: '20 × 382 J = 7.6 kW', set: { rpm: 2400, gas: 70, squeeze: 10, spark: 10 }, t: 400, part: 'crank' },
    quiz: [q('In which stroke does the gas push the piston?', ['When it is drawn in', 'When it is squeezed', 'When it has burnt'], 2, 'Something has to be hot.', 'Only the third stroke gives work. The other three live on the swing of the crankshaft.', { t: 400, part: 'gas' })],
  },
  power: {
    steps: [{ say: 'A fire boils water, and the steam goes to a turbine. It is the steam that turns it.', in: 'plant', part: 'boiler' }, 3, { say: 'The wires tremble with it, all the way to your lamp. Make too little, and everything swings more slowly.', home: true, part: 'town' }],
    example: { say: 'At 380 thousand volts, 2 of 300 megawatts are lost on the way. At 110 thousand volts it takes almost four times the current, and 24 are lost.', sum: '3.7 × the current, 13 × the loss', set: { kv: 110, use: 300, wind: 0 }, part: 'line' },
    quiz: [q('What turns the generator in a coal power station?', ['The electricity', 'Steam', 'The coal'], 1, 'It comes out of the boiler.', 'The fire only makes steam. In a nuclear station it is the same: hot steam and a turbine.', { in: 'plant', part: 'turbine' })],
  },
  heart: {
    steps: [{ say: 'Blue blood comes back from the body, with little oxygen in it. The right chamber sends it to the lungs next door.', part: 'right', t: 0.15 }, { say: 'It comes back red, full of oxygen, and the left chamber pushes it out to the whole body.', part: 'left', t: 0.2 }, 3],
    example: { say: 'Seventy beats a minute, and 81 milliliters with each of them. So this heart pumps 5.6 liters in a minute, which is about all the blood you have.', sum: '70 × 81 ml = 5.6 l', set: { rate: 70, force: 100, narrow: 100, stiff: 100 }, part: 'aorta', t: 0.2 },
    quiz: [q('Which chamber has to push harder?', ['The right one', 'The left one', 'Both the same'], 1, 'One sends blood to the lungs next door, the other all the way to the toes.', 'The left one needs about five times the pressure, so its wall is much thicker.', { part: 'wall' })],
  },
  leaf: {
    steps: [1, 2, { say: 'Light splits water there. The oxygen goes out, and what is left turns carbon dioxide into sugar.', in: 'skin' }],
    example: { say: 'In full sun a square meter of leaves makes 1.7 grams of sugar in an hour. A tree with 100 square meters of leaves makes 170 grams.', sum: '100 m² × 1.7 g = 170 g an hour', set: { light: 100, co2: 425, temp: 25, open: 80 }, part: 'leaf' },
    quiz: [q('Where does the carbon in sugar come from?', ['Water', 'Carbon dioxide', 'Sunlight'], 1, 'It is a gas that comes in through the pores.', 'Carbon dioxide gives the carbon, water the hydrogen, and sunlight only the energy.', { in: 'section', part: 'pore' }), q('What is split so that oxygen goes free?', ['Water', 'Carbon dioxide', 'Sugar'], 0, 'It comes up through the stem.', 'All the oxygen we breathe was once in water.', { in: 'skin' })],
  },
  cell: {
    steps: [0, 1, 2],
    example: { say: 'Here letter 20 is changed from A to T. The word GAG becomes GTG, one block out of 146 is another one, and the red cells bend like sickles.', sum: 'GAG → GTG', set: { kind: 1, at: 20, to: 3 }, t: 100, part: 'red' },
    quiz: [q('How many letters make one word, for one building block?', ['One', 'Two', 'Three'], 2, 'There are 4 letters and 20 blocks. Two letters give only 16 words.', 'Three letters give 64 words. That is more than enough, so most blocks have several.', { in: 'ribo' })],
  },
  water: {
    steps: [0, 2, { say: 'It rains on this side of the mountains. Rivers bring a part back to the sea, and a part seeps into the ground.', part: 'river', t: 11 }],
    example: { say: 'There are 11.5 grams of water in each cubic meter of this air. A room of 50 cubic meters holds 575 grams of it, more than half a liter that nobody sees.', sum: '50 m³ × 11.5 g = 575 g', set: { warm: 18, damp: 75 }, part: 'sea' },
    quiz: [q('What is it that you see as a cloud?', ['Steam', 'Tiny drops', 'Smoke'], 1, 'Water as a gas cannot be seen.', 'When damp air cools, the water it can no longer hold becomes drops, about a hundred in each cubic centimeter.', { in: 'drops' }), q('A wet towel dries on the line. What has the water done?', ['Evaporated', 'Condensed', 'Rained'], 0, 'It was liquid, and now it is a gas.', 'The fastest molecules fly off, one after the other. Sun and wind help.', { in: 'skin', part: 'fast' })],
  },
  matter: {
    steps: [0, 2, 3],
    example: { say: 'To melt half a kilo of ice takes 167 kilojoules. The same heat would bring that water from 0 to 80 degrees.', sum: '0.5 kg × 334 kJ = 167 kJ', set: { power: 1, mass: 0.5, cold: 0, high: 0 }, t: 1.4, part: 'solid' },
    quiz: [q('What changes when ice melts?', ['The molecules get larger', 'It becomes something else', 'The molecules can change places'], 2, 'It is still water.', 'The rings break, and every molecule may move past the others. The molecules stay as they are.', { in: 'swarm' }), q('The water boils, and you turn up the flame. What happens?', ['It gets hotter', 'It boils away faster', 'Nothing'], 1, 'Look at the thermometer while it boils.', 'All the heat goes into tearing molecules loose. It stays at 100 degrees until the last drop.', { set: { cold: 0 }, t: 10, part: 'meter' })],
  },
  orbits: {
    steps: [0, 2, { say: 'Faster still, and it swings far out. From about 11 kilometers a second it never comes back.', home: true, set: { speed: 9 }, play: true, part: null }],
    example: { say: 'The space station flies 400 kilometers up, at 7.67 kilometers a second. Once round takes 1.54 hours, so it goes round almost 16 times a day.', sum: '24 h ÷ 1.54 h = 15.6', set: { high: 400, speed: 7.67, world: 0, grav: 1 }, play: true, part: 'sat' },
    quiz: [q('Why do people float in a space station?', ['There is no gravity up there', 'They fall together with it', 'The air holds them up'], 1, 'Up there the Earth still pulls with 8.7 of the 9.8 down here.', 'Station and people fall round the Earth side by side, so nothing presses them to the floor.', { in: 'sat' })],
  },
  solar: {
    steps: [0, 1, 2],
    example: { say: 'The sun is 149.6 million kilometers away, and light does 299,792 in a second. So it takes 499 seconds, which is 8 minutes and 19 seconds.', sum: '149.6 million ÷ 299,792 = 499 s', set: { mass: 1 }, in: 'inner', part: 'home' },
    quiz: [q('If the sun were a ball of 24 centimeters, how far away would the next star be?', ['7 kilometers', '700 kilometers', '7,000 kilometers'], 2, 'The Earth would be 26 meters away, Neptune 775.', 'It would be on another continent. Space is mostly empty.', { set: { ball: 24 }, home: true, part: 'gap' })],
  },
  plates: {
    steps: [0, 1, { say: 'Where it dives it catches on the other plate. The rock bends for a hundred years, and then it gives way in seconds: a quake.', in: 'fault' }],
    example: { say: 'In the Atlantic each plate goes 2.5 centimeters a year. On both sides together, in 60 million years, that makes 3,000 kilometers of new sea floor.', sum: '2 × 2.5 cm × 60 million = 3,000 km', set: { speed: 2.5 }, t: 60, play: false, in: 'edge', part: 'ridge' },
    quiz: [q('How fast do the continents move?', ['About as fast as fingernails grow', 'A meter a year', 'As fast as a snail'], 0, 'The Atlantic took 180 million years to get so wide.', 'A few centimeters a year. In a lifetime that is about the length of a small car.', { in: 'edge', part: 'floor' })],
  },
  ramp: {
    steps: [{ say: 'The Earth pulls the crate straight down. A part of that presses on the slope, and a part pulls along it.', set: { angle: 24, rough: 0.6 }, show: { forces: true, split: true }, part: 'block' }, { say: 'Friction holds against the pull. As long as it can hold as much, nothing moves.', show: { split: false }, part: 'touch' }, 3],
    example: { say: 'Ten kilos on a slope of 30 degrees. The slope pulls with 49 newtons, friction holds 25. The 24 that are left make it 2.4 meters a second faster, every second.', sum: '(49 − 25) N ÷ 10 kg = 2.4 m/s²', set: { angle: 30, rough: 0.3, mass: 10, world: 0 }, show: { split: false }, part: 'block' },
    quiz: [q('You put a heavier crate on it. Does it begin to slip sooner?', ['Yes', 'No, at the same angle', 'No, later'], 1, 'It is pulled harder. But what else grows?', 'Friction grows by the same share, so the weight drops out. Only angle and surface count.', { part: 'tilt' })],
  },
  lens: {
    steps: [0, 1, 2],
    example: { say: 'This lens gathers light in 20 centimeters, and the candle is 45 away. So the picture is 36 centimeters behind it.', sum: '1/20 − 1/45 = 1/36', set: { power: 5, far: 45, n: 1.52, screen: 36 }, part: 'image' },
    quiz: [q('You cover the upper half of the lens. What happens to the picture?', ['Half of it is missing', 'It gets darker', 'It turns over'], 1, 'Each point of the lens gets light from the whole candle.', 'The lower half still makes the whole picture, with half of the light.', { part: 'glass' })],
  },
  sound: {
    steps: [{ say: 'The speaker shakes, and squeezes the air in front of it. Each dense spot pushes the air next to it.', part: 'cone', play: true }, 2, 3],
    example: { say: 'Sound does 343 meters in a second. If you count three seconds from the flash to the thunder, the storm is one kilometer away.', sum: '3 s × 343 m/s ≈ 1 km', set: { temp: 20, where: 0 }, part: 'dense', play: true },
    quiz: [q('What travels from the speaker to your ear?', ['The air', 'Only the push', 'A light wind'], 1, 'Watch a single molecule.', 'Each molecule only swings to and fro. The push is handed on, as in a crowd.', { in: 'air', part: 'mol' })],
  },
  chords: {
    steps: [0, 1, 2],
    example: { say: 'The lowest string swings 220 times a second. A fifth above it is three halves of that: 330 times. So their overtones meet again and again.', sum: '220 × 3 ÷ 2 = 330', set: { low: 220, top: 7.02 }, part: 'ladder' },
    quiz: [q('A string is made half as long. How does it sound?', ['Lower', 'Just the same', 'An octave higher'], 2, 'Half as long means that it swings twice as fast.', 'Twice as many swings are exactly an octave. That holds at any pitch.', { part: 'low' })],
  },
  circuit: {
    steps: [0, 1, 2],
    example: { say: 'Two lamps in a row, 12 ohms each, make 24. Six volts divided by 24 ohms: a quarter of an ampere flows.', sum: '6 V ÷ 24 Ω = 0.25 A', set: { volt: 6, ohm1: 12, ohm2: 12, way: 0, shut: 1 }, part: 'cell' },
    quiz: [q('Two lamps one after the other. Through which one flows more current?', ['The first', 'The second', 'Both the same'], 2, 'Count the balls that go in and the ones that come out.', 'A lamp uses up no current. It takes some of the height, which is the energy.', { set: { way: 0, shut: 1 }, part: 'b' })],
  },
  market: {
    steps: [{ say: 'On the left the buyers, on the right the growers. Higher means: would pay more, or needs more.', part: 'buyers' }, 2, 3],
    example: { say: 'Without a tax a kilo costs 2.52. With a tax of 1 on each kilo it costs 3.12. So the buyers bear 60 hundredths of it, and the growers the other 40.', sum: '2.52 → 3.12', set: { tax: 1, purse: 100, toil: 100, cap: 7 }, t: 20, play: false, part: 'price' },
    quiz: [q('Frost destroys a part of the apples. What happens?', ['The price rises, and fewer are sold', 'The price falls', 'Nothing'], 0, 'There are fewer to be had, and as many people want one.', 'It rises until as many want to buy as there are apples left.', { set: { toil: 150, tax: 0 }, t: 0, play: true, part: 'price' })],
  },
  interest: {
    steps: [0, { say: 'In the first years there is hardly any interest. But interest earns interest as well.', t: 12, part: 'more' }, { say: 'So the green part grows faster every year, and in the end it is most of it.', t: 12, play: true, part: null }],
    example: { say: '100 a month at 7 percent, for 30 years. You pay in 36,000, and there are 117,000. The other 81,000 are interest.', sum: '360 × 100 = 36,000 → 117,000', set: { start: 0, month: 100, rate: 7, costs: 0 }, t: 30, play: false, part: 'now' },
    quiz: [q('1,000 at 10 percent a year. How much is it after two years?', ['1,100', '1,200', '1,210'], 2, 'In the second year the first hundred earn something too.', '1,100 after the first year, and 10 percent of that is 110 more.', { in: 'year' })],
  },
  chance: {
    steps: [0, 1, 2],
    example: { say: 'Ten rows of pegs make 1,024 ways down. 252 of them end in the middle, so about every fourth ball does.', sum: '252 ÷ 1,024 = 25 %', set: { rows: 10, lean: 50 }, in: 'peg', part: 'ways' },
    quiz: [q('Heads five times in a row. What comes next?', ['Tails is due', 'Still half and half', 'Heads again'], 1, 'Does the coin know what came before?', 'A coin has no memory. Among a thousand throws five hardly count, and so it evens out.', { part: 'pegs' })],
  },
  fractions: {
    steps: [0, { say: 'A quarter and a third are pieces of different sizes. So both are cut anew, into twelve pieces each: nine against eight.', set: { take: 3, cut: 4, take2: 2, cut2: 3 }, in: 'bars', part: 'anew' }, { say: 'Pieces of the same size can be added. Nine and eight are seventeen twelfths, more than one whole.', in: 'bars', part: 'both' }],
    example: { say: 'A half and a third. Cut both into sixths: three and two. Together they are five sixths.', sum: '3/6 + 2/6 = 5/6', set: { take: 1, cut: 2, take2: 1, cut2: 3 }, in: 'bars', part: 'both' },
    quiz: [q('Which one is half of a bar?', ['3/8', '2/6', '3/6'], 2, 'Twice the upper number has to be the lower one.', 'Three of six is a half. Two of six is only a third.', { in: 'line', set: { take: 3, cut: 8, take2: 3, cut2: 6 } }), q('Which is more: 3/8 or 1/2?', ['3/8', '1/2', 'Both the same'], 1, 'How many eighths are a half?', 'A half is four eighths, and that is one more.', { set: { take: 3, cut: 8, take2: 1, cut2: 2 } })],
  },
  slope: {
    steps: [0, 1, 3],
    example: { say: 'The track goes through the points 2 across, 1 up, and 6 across, 3 up. That is 2 up on 4 across: one half.', sum: '(3 − 1) ÷ (6 − 2) = 0.5', set: { m: 0.5, b: 0, at: 2, run: 4 }, part: 'up' },
    quiz: [q('A path goes up 3 meters on 6 meters to the side. What is its slope?', ['One half', 'Two', 'Three'], 0, 'Up goes on top, across below.', '3 divided by 6 is one half. A road sign would say 50 percent.', { set: { m: 0.5, b: 0, at: 1, run: 4 } }), q('To the right a line falls 4 on a run of 2. What is its slope?', ['Two', 'One half', 'Minus two'], 2, 'When it falls, there is something in front of the number.', 'Minus 4 divided by 2 is minus 2.', { set: { m: -2, b: 5, at: 0.5, run: 2 } })],
  },
  neural: {
    steps: [0, 1, 2],
    example: { say: 'Each of the 4 neurons has 3 dials, and the last one has 5. So 17 numbers are turned here, again and again. Large networks have hundreds of billions.', sum: '4 × 3 + 5 = 17', set: { cells: 4 }, part: 'lines' },
    quiz: [q('How does such a network learn?', ['Somebody writes rules into it', 'After each mistake it turns its dials a little', 'It looks the answer up'], 1, 'What changes between one round and the next?', 'It is shown examples, and every dial goes a little to where the error gets smaller.', { t: 0, play: true, part: 'lines' })],
  },
};

/** The steps of one topic, in order. One that was made for them has its tour, and the first question it asks. */
function lessonOf(topic) {
  const l = LESSONS[topic.id], tour = topic.tour || [];
  const steps = l ? l.steps.map((x) => (typeof x === 'number' ? tour[x] : x)) : tour.slice(0, 3);
  if (!steps.length) return null;
  const all = steps.map((x) => ({ kind: 'step', ...x }));
  if (l?.example) all.push({ kind: 'example', ...l.example });
  for (const x of l?.quiz || []) all.push({ kind: 'quiz', ...x });
  if (!l && topic.notice?.[0]) all.push({ kind: 'quiz', ask: topic.notice[0].ask, why: topic.notice[0].answer, options: null });
  return all;
}

const NTH = ['a', 'b', 'c', 'd'], COUNT = ['first', 'second', 'third', 'fourth'], NUM = ['one', 'two', 'three', 'four'];
const COMMANDS = [
  ['next', /^(?:next(?: step| one| page| question)?|go on|continue|carry on|and then|got it|i see|understood|ok(?:ay)?(?: next)?)$/],
  ['back', /^(?:previous(?: step| one)?|go back(?: a step| one step)?|back|one (?:step )?back|step back)$/],
  ['again', /^(?:again|once more|repeat(?: (?:it|that|this|the step))?|say (?:it|that) again|read (?:it|this|that)(?: (?:aloud|out|to me))?|play (?:it|that) again)$/],
  ['example', /^(?:(?:give|show)(?: me)? )?(?:(?:a|an|the) )?(?:worked )?example$/],
  ['quiz', /^(?:quiz me|test me|ask me(?: (?:a|the) question| something)?|(?:the )?question|quiz|start the quiz)(?: on (?:this|it))?$/],
  ['hint', /^(?:(?:give|show) me )?(?:a |another )?(?:hint|clue)$|^i dont know$|^no idea$/],
  ['reveal', /^(?:(?:show|tell)(?: me)? (?:the )?answer|(?:whats|what is) the answer|reveal(?: it| the answer)?|give up|i give up)$/],
  ['over', /^(?:start (?:the lesson |it )?(?:over|again|from the beginning)|restart(?: the lesson)?|from the (?:start|beginning))$/],
  ['stop', /^(?:stop|end|close|leave|finish|quit)(?: (?:the|this))?(?: lesson| teaching(?: me)?)?$|^(?:im |i am )?done$|^(?:thats )?enough$/],
];
/** What is said while a lesson is open. @param step the one in front, with `solved` @returns { do, pick } or null */
function command(text, step) {
  const s = plain(text).replace(/^(?:ok|okay|so|well|and|please|bob|um|uh) (?=.)/, '').replace(/ (?:please|bob)$/, '');
  if (step.kind === 'quiz' && step.options && !step.solved) {
    const t = s.replace(/^(?:its|it is|is it|i think|i say|i choose|i take|id say|maybe|probably|the answer is|answer|option|letter|number) (?=.)/, '').replace(/^(?:its|it is|option|answer|number) (?=.)/, '').replace(/^the (?=.)/, '').replace(/ (?:one|answer|option)$/, (m) => (COUNT.some((w) => s.includes(w)) ? '' : m));
    const said = step.options.map((o) => plain(o).replace(/^the /, '')), at = [said.indexOf(t), NTH.indexOf(t), COUNT.indexOf(t), t.length < 6 ? NUM.indexOf(t) : -1].find((i) => i >= 0 && i < step.options.length) ?? (t.length > 3 && !/^(?:why|what|how|who|where|when|is|are|does|do|can|show|open|make|tell|set|find) /.test(s) ? said.findIndex((o) => o.length > 3 && (` ${t} `.includes(` ${o} `) || ` ${o} `.includes(` ${t} `))) : -1);
    if (at >= 0) return { do: 'pick', pick: at };
  }
  const act = COMMANDS.find(([, re]) => re.test(s))?.[0];
  if (!act || ((act === 'hint' || act === 'reveal') && (step.kind !== 'quiz' || step.solved))) return null;
  return { do: act };
}

module.exports = { lessonOf, command, LESSONS };
