'use strict';
module.exports = {
  title: 'Lenses and light', subject: 'Light and sound', hue: 'gold',
  words: 'lens, lenses, light, refraction, optics, magnifying glass, glasses, how glasses work, how a lens works, focal length, camera lens, how a camera lens works, bending of light',
  idea: 'Glass slows light down, and that is enough to make a picture.',
  vars: [
    { id: 'power', name: 'Curve of the lens', unit: '', min: -10, max: 10, step: 0.5, start: 5, digits: 1, say: 'How strong it is, in dioptres, as on glasses. Below zero it is thinner in the middle.', words: 'curve, strength, dioptres, power, bulge', more: 'rounder, thicker, stronger, fatter', less: 'flatter, thinner, weaker', zero: 0 },
    { id: 'far', name: 'Distance of the candle', unit: 'cm', min: 5, max: 100, step: 1, start: 45, say: 'From the candle to the middle of the lens.', words: 'distance, candle, how far', more: 'further away, farther, further', less: 'closer, nearer' },
    { id: 'screen', name: 'Distance of the screen', unit: 'cm', min: 10, max: 100, step: 1, start: 50, say: 'From the lens to the white card that catches the picture.', words: 'screen, card', more: 'screen further', less: 'screen closer' },
    { id: 'n', name: 'Refractive index of the glass', unit: '', min: 1, max: 2.4, step: 0.01, start: 1.52, digits: 2, say: 'How many times slower light is in it. Air 1, water 1.33, glass 1.5, diamond 2.4.', words: 'index, refractive index, glass, material', zero: 1 },
  ],
  out: {
    f: { name: 'Focal length', unit: 'cm', digits: 1 }, image: { name: 'Distance of the picture', unit: 'cm', digits: 1 }, size: { name: 'Size of the picture', unit: '×', digits: 2 }, blur: { name: 'Blur on the screen', unit: 'cm', digits: 2 }, real: { name: 'Can be caught on a screen', digits: 0 },
    bend: { name: 'Bend at the glass', unit: '°', digits: 1 }, speed: { name: 'Speed of light in it', unit: 'km/s', digits: 0 },
  },
  time: null,
  layers: [{ id: 'rays', name: 'The three special rays', on: true, words: 'rays, special rays' }, { id: 'bundle', name: 'All the light of the tip', on: true, words: 'bundle, all the light, light cone' }],
  places: [
    { id: 'bench', name: 'Candle, lens and screen', size: 2.1, frame: [800, 450, 1600, 880], parts: [
      { id: 'candle', name: 'Candle', at: [440, 400], label: [330, 160], r: 70, what: 'Every point of the flame sends light in all directions.', does: 'Drag it to and fro.' },
      { id: 'glass', name: 'Lens', at: [800, 330], label: [860, 90], r: 100, lens: 104, glass: [960, 130], inside: 'edge', out: 'f', what: 'Thick in the middle, thin at the rim.', does: 'Each ray is bent once going in and once coming out, the outer ones more.' },
      { id: 'focus', name: 'Focus', at: [960, 450], label: [1010, 600], r: 40, out: 'f', what: 'Here meet all rays that came in side by side.', does: 'Sunlight makes a hot spot here.' },
      { id: 'image', name: 'Picture', at: [1100, 520], label: [1290, 620], r: 70, out: 'size', what: 'Where all the light of one point comes together again, there is a sharp picture.', does: 'It is upside down, because the rays cross in the middle.' },
      { id: 'screen', name: 'Screen', at: [1200, 300], label: [1400, 300], r: 60, what: 'A white card.', does: 'If it does not stand just where the picture is, each point becomes a round spot. That is blur.' },
    ] },
    { id: 'edge', name: 'At the face of the glass', parts: [
      { id: 'in', name: 'Light in air', at: [420, 290], label: [260, 130], r: 80, what: 'It comes as waves, a few ten-thousandths of a millimetre from crest to crest.', does: '' },
      { id: 'slow', name: 'Light in glass', at: [1080, 620], label: [1300, 780], r: 90, out: 'speed', what: 'Slower, and so the crests stand closer.', does: '' },
      { id: 'turn', name: 'The bend', at: [800, 450], label: [900, 170], r: 80, out: 'bend', what: 'The side of the wave that arrives first is slowed down first.', does: 'So the whole wave swings round, like a cart with one wheel in the sand.' },
    ] },
  ],
  charts: [{ name: 'Where the picture lies', of: 'far', lines: [['image', 'gold']], y: { unit: 'cm', digits: 0, from: -100, to: 200 }, n: 120 }, { name: 'Blur on the screen', of: 'screen', lines: [['blur', 'coral']], fill: true, y: { unit: 'cm', digits: 1, from: 0 }, n: 90 }],
  tries: [
    { do: 'Make a sharp picture on the screen.', hint: 'Move the screen to where the rays meet.', when: '(real = 1) * (blur < 0.12)', so: 'Sharp means that all light from one point meets in one point again. A camera moves its lens for this. Your eye does better: it changes the curve of its lens.' },
    { do: 'Turn the lens into a magnifying glass: the picture large and upright.', hint: 'Bring the candle closer than the focus.', when: '(real = 0) * (size > 1.8) * (power > 0)', so: 'Now the rays leave the lens as if they came from a larger candle farther back. No screen can catch that picture, but your eye can.' },
    { do: 'Keep the lens as it is, and make it do nothing at all.', hint: 'Not the shape is what counts. What does glass do with light?', when: '(abs(n - 1) < 0.02) * (abs(power) > 1)', so: 'A lens whose light is as fast as in air bends nothing, whatever its shape. For the same reason glass almost vanishes in oil.' },
  ],
  notice: [{ ask: 'Cover the upper half of the lens in your mind. Is half of the picture missing?', answer: 'No. Every point of the lens carries light from the whole candle. The picture stays whole, it only gets darker.' }, { ask: 'Move the candle far away. Where does the picture go?', answer: 'It settles at the focus. That is why the focal length matters so much: for everything far away, that is where the film, the chip or your retina has to be.' }],
  tour: [
    { say: 'A candle, a lens and a white card. Each point of the flame shines in all directions.', part: 'candle' },
    { say: 'The part of the light that hits the lens is gathered again, in one point behind it. There a picture of the flame appears, upside down.', part: 'image' },
    { say: 'Why does the glass bend it? Let’s go to where the light goes in. In glass it is slower. The side that arrives first is slowed first, and so the wave turns.', in: 'edge' },
    { say: 'Now you. Bring the screen to where the picture is sharp.', home: true, part: null },
  ],
  near: [['sound', 'Waves too, but of air'], ['solar', 'What telescopes have shown'], ['leaf', 'What becomes of the light in a leaf'], ['The human eye', 'A lens that changes its own curve'], ['Rainbow', 'Each colour is bent by a different amount']],
  simple: 'A thin lens, so its thickness does not count. The curves are drawn stronger than they are. One colour of light only.',
};
