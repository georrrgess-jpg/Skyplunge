'use strict';
module.exports = {
  title: 'The heart', subject: 'The body', hue: 'red',
  words: 'heart, heartbeat, human heart, how the heart beats, blood pressure, pulse, heart valves, circulation, blood circulation, cardiac cycle',
  idea: 'Two pumps side by side: one sends blood to the lungs, one to all the rest.',
  vars: [
    { id: 'rate', name: 'Heartbeats', unit: 'a minute', min: 45, max: 180, step: 1, start: 70, say: 'About 70 at rest. The picture runs at half speed.', words: 'heart rate, pulse, beats, rate', more: 'faster, quicker', less: 'slower' },
    { id: 'force', name: 'Strength of the muscle', unit: '%', min: 40, max: 200, step: 5, start: 100, say: 'How hard the muscle squeezes. Exercise and adrenaline raise it, a heart attack lowers it.', words: 'strength, squeeze, muscle, contractility', more: 'stronger', less: 'weaker' },
    { id: 'narrow', name: 'Resistance of the vessels', unit: '%', min: 40, max: 220, step: 5, start: 100, say: 'How narrow the small arteries are. Cold and stress tighten them, warmth and exercise open them.', words: 'resistance, vessels, narrowness, arteries', more: 'narrower, tighter', less: 'wider' },
    { id: 'stiff', name: 'Stiffness of the arteries', unit: '%', min: 50, max: 350, step: 10, start: 100, say: 'Young arteries stretch with each beat. With age they stiffen.', words: 'stiffness, age', more: 'stiffer, older', less: 'younger, softer' },
  ],
  out: {
    lv: { name: 'Pressure in the left chamber', short: 'Left chamber', unit: 'mmHg', digits: 0 }, ao: { name: 'Pressure in the aorta', short: 'Aorta', unit: 'mmHg', digits: 0 }, vol: { name: 'Blood in the left chamber', unit: 'ml', digits: 0 }, stroke: { name: 'Pumped in a beat', unit: 'ml', digits: 0 },
    flow: { name: 'Pumped in a minute', unit: 'l/min', digits: 1 }, high: { name: 'Upper blood pressure', unit: 'mmHg', digits: 0 }, low: { name: 'Lower blood pressure', unit: 'mmHg', digits: 0 }, share: { name: 'Pumped out of what is in it', unit: '%', digits: 0 },
  },
  time: { span: 1, unit: '', name: 'One heartbeat', rate: 1, digits: 2, loop: true, marks: [[0, 'Squeezes'], [0.4, 'Relaxes and fills']] },
  layers: [{ id: 'names', name: 'Where it flows', on: true, words: 'flow, directions' }],
  places: [
    { id: 'heart', name: 'The heart', size: 0.3, frame: [800, 470, 1560, 940], parts: [
      { id: 'left', name: 'Left chamber', at: [930, 650], label: [1150, 640], r: 100, out: 'lv', what: 'The strongest of the four, with a wall about a centimetre thick.', does: 'It drives the blood through the whole body.' },
      { id: 'aorta', name: 'Aorta', at: [980, 142], label: [1150, 20], r: 60, out: 'ao', what: 'The main artery, as wide as a thumb.', does: 'It stretches with each push and springs back in the pause. So blood flows on between two beats.' },
      { id: 'right', name: 'Right chamber', at: [700, 640], label: [440, 660], r: 90, what: 'It pumps as much blood as the left one, but only as far as the lungs.', does: 'So a fifth of the pressure is enough, and its wall is thinner.' },
      { id: 'lung', name: 'To the lungs', at: [660, 214], label: [400, 160], r: 50, what: 'The pulmonary artery.', does: 'It carries blood that has given its oxygen away. In the lungs it takes up new oxygen.' },
      { id: 'mitral', name: 'Valve', at: [945, 468], label: [1180, 500], r: 44, what: 'Two thin flaps held by threads, like a parachute.', does: 'No muscle moves them: blood pushes them open, and pushes them shut when it wants to flow back. That is the first sound of the heartbeat.' },
      { id: 'ra', name: 'Right atrium', at: [610, 420], label: [350, 420], r: 70, what: 'Blood comes back here from the body.', does: 'It fills the chamber below and gives a last small push before that one squeezes.' },
      { id: 'la', name: 'Left atrium', at: [970, 400], label: [1200, 400], r: 70, what: 'Bright red blood comes here from the lungs.', does: '' },
      { id: 'wall', name: 'Heart muscle', at: [1052, 700], label: [1330, 610], r: 30, lens: 112, glass: [1320, 730], inside: 'muscle', what: 'It never rests longer than half a second.', does: 'All its cells squeeze together, since the signal runs from cell to cell.' },
      { id: 'body', name: 'In the finest vessels', at: [600, 850], label: [280, 640], r: 30, lens: 112, glass: [290, 730], inside: 'fine', what: 'Between the arteries and the veins lie the capillaries.', does: 'Here the blood does what it is there for.' },
    ] },
    { id: 'muscle', name: 'In the muscle', size: 6e-6, parts: [
      { id: 'thick', name: 'Thick threads', at: [800, 450], label: [800, 130], r: 80, what: 'Myosin, with hundreds of small heads.', does: 'The heads grab the thin threads, tip over, let go and grab again.' },
      { id: 'thin', name: 'Thin threads', at: [520, 350], label: [250, 160], r: 70, what: 'Actin, fastened at both ends.', does: 'They are pulled past the thick ones. Nothing gets shorter by itself, the threads only slide into each other.' },
      { id: 'end', name: 'End plate', at: [300, 600], label: [220, 800], r: 60, what: 'Here one unit ends and the next begins.', does: 'Millions of them in a row, each shorter by a little, squeeze the whole chamber.' },
    ] },
    { id: 'fine', name: 'In a capillary', size: 5e-5, parts: [
      { id: 'red', name: 'Red blood cell', at: [560, 450], label: [420, 170], r: 90, what: 'A soft, hollowed disc, eight thousandths of a millimetre wide.', does: 'The vessel is so narrow that it has to squeeze through, one behind the other.' },
      { id: 'ox', name: 'Oxygen', at: [820, 250], label: [900, 120], r: 60, what: 'It leaves the blood by itself.', does: 'It drifts from where there is much of it to where there is little.' },
      { id: 'tissue', name: 'Cells of the body', at: [1150, 760], label: [1330, 830], r: 90, what: 'No cell is farther than a hair’s width from such a vessel.', does: 'They burn sugar with the oxygen and give back carbon dioxide.' },
    ] },
  ],
  charts: [{ name: 'Pressure in one beat', of: 'time', lines: [['lv', 'red'], ['ao', 'blue']], n: 200, y: { unit: 'mmHg', digits: 0 } }, { name: 'Blood in the left chamber', of: 'time', lines: [['vol', 'violet']], fill: true, n: 120 }],
  tries: [
    { do: 'Pump at least 7 litres a minute, as for a brisk run.', hint: 'Faster beats alone are not enough. What does exercise do to the muscle and to the vessels?', when: 'flow >= 7', so: 'All three work together: the heart beats faster and harder, and the vessels in the muscles open wide. A trained heart reaches 25 litres and more.' },
    { do: 'Make the upper blood pressure go over 150.', hint: 'There are two ways that doctors see most: narrow vessels and stiff ones.', when: 'high > 150', so: 'Narrow vessels raise both numbers. Stiff arteries raise mostly the upper one, because they cannot stretch to take in the push. That is typical of older people.' },
    { do: 'Beat as fast as you can. Is more and more pumped in each beat?', hint: 'Raise only the heartbeats and look at the blood in the left chamber.', when: '(rate >= 165) * (stroke < 60)', so: 'Less and less, because the pause in which the chamber fills gets shorter first. That is why a racing heart can make one feel faint.' },
  ],
  notice: [{ ask: 'Compare the two lines of pressure. When exactly do the valves open and shut?', answer: 'Where the lines cross. When the chamber’s pressure rises above that in the aorta, the outlet valve opens. When it falls below, the valve shuts. Pressure moves them, nothing else.' }, { ask: 'The chamber’s pressure falls almost to zero in every beat. Why does that in the aorta not?', answer: 'The aorta was stretched by the push and now squeezes the blood on by itself, while the valve behind it is shut. The muscle works in beats, the blood flows all the time.' }],
  tour: [
    { say: 'This is your heart, seen from the front, so the left side is on your right. Blue is blood that comes back from the body, red has fresh oxygen from the lungs.', part: null },
    { say: 'The right chamber sends the blue blood to the lungs.', part: 'right', t: 0.15 },
    { say: 'At the same moment the left chamber sends the red blood into the aorta, with five times the pressure.', part: 'left', t: 0.2 },
    { say: 'Then both relax. The upper valves open, and the chambers fill again.', part: 'mitral', t: 0.6 },
    { say: 'Why does the muscle squeeze? Inside, threads slide into each other, pulled by thousands of tiny heads.', in: 'muscle', play: true },
    { say: 'And this is what it is all for: in the finest vessels the oxygen drifts over to the cells.', in: 'fine' },
    { say: 'Now you. Make it work as in a run, and see what happens to the pressure.', home: true },
  ],
  near: [['cell', 'Its cells are built after the same plan as all others'], ['engine', 'Valves and strokes, but no crank'], ['leaf', 'Leaves make the oxygen that blood carries'], ['sound', 'Valves that shut make the lub-dub'], ['The lungs', 'Where blood takes up oxygen']],
  simple: 'Pressures are worked out for the left half alone, with one resistance for the whole body. In life the body steers all four handles together.',
};
