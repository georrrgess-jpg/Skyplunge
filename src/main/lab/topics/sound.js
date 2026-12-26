'use strict';
module.exports = {
  title: 'Waves and sound', subject: 'Light and sound', hue: 'teal',
  words: 'sound, sound waves, wave, waves, how sound works, how sound travels, speaker, loudspeaker, hearing, ear, pitch, frequency, loudness, noise',
  idea: 'Air is pushed together and pulled apart, and the push travels to your ear.',
  vars: [
    { id: 'freq', name: 'Pitch', unit: 'Hz', min: 40, max: 4000, step: 1, start: 262, log: true, digits: 0, say: 'Swings in a second. A piano goes from 28 to 4186, a child hears up to 20,000.', words: 'pitch, frequency, tone, note', more: 'higher', less: 'lower, deeper' },
    { id: 'level', name: 'Loudness', unit: 'dB', min: 0, max: 120, step: 1, start: 74, say: '30 is a whisper, 60 a talk, 100 a jackhammer. From 85 on it harms the ear in the long run.', words: 'loudness, volume, level, loud', more: 'louder', less: 'quieter, softer' },
    { id: 'temp', name: 'Temperature', unit: '°C', min: -40, max: 40, step: 1, start: 20, say: 'In warm air the molecules are faster and pass the push on more quickly.', words: 'temperature, warmth', more: 'warmer, hotter', less: 'colder, cooler' },
    { id: 'where', name: 'It travels in', options: ['Air', 'Helium', 'Water', 'Empty space'], start: 0, words: 'medium, material' },
  ],
  out: {
    speed: { name: 'Speed of sound', unit: 'm/s', digits: 0 }, long: { name: 'From crest to crest', unit: 'm', digits: 2 }, press: { name: 'Pressure at the ear', short: 'At the ear', unit: 'Pa', digits: 3 }, amp: { name: 'Strongest pressure', unit: 'Pa', digits: 4 }, wide: { name: 'How far the air swings', unit: 'µm', digits: 3 }, late: { name: 'Three metres take', unit: 'ms', digits: 1 }, hear: { name: 'Something is heard', digits: 0 },
  },
  time: { span: 12, unit: 'ms', name: 'Time, much slowed down', rate: 1.1, digits: 1, loop: true },
  layers: [{ id: 'curve', name: 'Pressure as a curve', on: true, words: 'curve, wave, graph' }, { id: 'one', name: 'Follow single molecules', words: 'molecules, single molecules' }],
  places: [
    { id: 'room', name: 'From the speaker to the ear', size: 3.6, frame: [800, 450, 1600, 880], parts: [
      { id: 'cone', name: 'Speaker', at: [180, 440], label: [190, 130], r: 120, what: 'A coil in a magnet shakes a cone of paper.', does: 'Forward it squeezes the air in front of it, backward it leaves it thin.' },
      { id: 'dense', name: 'Dense air', at: [640, 430], label: [640, 120], r: 70, lens: 118, glass: [640, 740], inside: 'air', out: 'long', what: 'Here the molecules are pushed together.', does: 'They push the next ones and swing back. The push goes on, the air stays.' },
      { id: 'ear', name: 'Ear', at: [1508, 480], label: [1380, 130], r: 120, lens: 118, glass: [1180, 740], inside: 'ear', out: 'press', what: 'It catches the push.', does: 'It can feel swings smaller than an atom.' },
    ] },
    { id: 'air', name: 'The molecules', parts: [
      { id: 'mol', name: 'One molecule', at: [800, 450], label: [1000, 200], r: 60, out: 'wide', what: 'It flies about wildly, at about 500 metres a second.', does: 'Sound is only a tiny common swing on top of that. Here it is drawn a million times too large.' },
      { id: 'thick', name: 'Dense', at: [560, 640], label: [420, 800], r: 90, what: 'A crest of the wave.', does: 'It moves on to the right, though each molecule only swings to and fro.' },
    ] },
    { id: 'ear', name: 'In the ear', size: 0.05, parts: [
      { id: 'drum', name: 'Eardrum', at: [560, 450], label: [470, 170], r: 70, what: 'A skin thinner than paper, about a centimetre wide.', does: 'It swings with the air.' },
      { id: 'bones', name: 'Three small bones', at: [740, 370], label: [800, 130], r: 90, what: 'Hammer, anvil and stirrup, the smallest bones you have.', does: 'They pass the swing on and make it about twenty times stronger.' },
      { id: 'snail', name: 'Cochlea', at: [1130, 470], label: [1330, 210], r: 150, what: 'A coiled tube filled with fluid, with some 15,000 fine hair cells.', does: 'High notes shake it at the entrance, low ones deep inside. So the brain can tell them apart. Hair cells broken by noise never grow back.' },
    ] },
  ],
  charts: [{ name: 'Pressure at the ear', of: 'time', lines: [['press', 'teal']], y: { unit: 'Pa', digits: 2 }, n: 260 }, { name: 'From crest to crest', of: 'freq', lines: [['long', 'gold']], y: { unit: 'm', digits: 1, from: 0 }, n: 90 }],
  tries: [
    { do: 'Make a wave that is as long as a tall person.', hint: 'A deep note has a long wave. Look at the scale in the picture.', when: '(long > 1.7) * (long < 2)', so: 'About 185 swings a second, the voice of a man or a woman speaking low. Bass is several metres long, so it goes round corners, and walls hardly stop it.' },
    { do: 'Switch off the sound without touching the speaker.', hint: 'What does sound need to travel?', when: 'where = 3', so: 'Where there is nothing, nothing can push. On the Moon you could not hear a rocket start beside you.' },
    { do: 'Let the sound arrive in less than 4 thousandths of a second.', hint: 'In some things the push is passed on much faster than in air.', when: '(late < 4) * (where < 3)', so: 'Helium is light and water is stiff, both pass the push on faster. A whale is heard hundreds of kilometres away.' },
  ],
  notice: [{ ask: 'Switch on “Follow single molecules”. Do they travel to the ear?', answer: 'No. Each swings to and fro and stays where it was. What travels is the pattern, like a wave of people in a stadium.' }, { ask: 'Make it 20 dB louder. How does the swing in the chart change?', answer: 'It becomes ten times as high. The ear covers so vast a range, from 1 to more than a million, that we count in powers of ten. That is all a decibel is.' }],
  tour: [
    { say: 'The cone of a speaker shakes to and fro. It squeezes the air in front of it, and lets it go again.', part: 'cone', play: true },
    { say: 'Each dense spot pushes the air next to it. So the push runs along, about a kilometre in three seconds.', part: 'dense' },
    { say: 'From close up: the molecules only swing. The dense spots move on.', in: 'air' },
    { say: 'In the ear the push meets the eardrum. Three small bones carry it on into a coil full of fluid, where it is sorted by pitch.', in: 'ear' },
    { say: 'Now try it: make a wave as long as you are tall.', home: true, part: null },
  ],
  near: [['chords', 'Why some notes fit together'], ['lens', 'Light is a wave as well, but needs no air'], ['heart', 'Listening to it tells doctors much'], ['engine', 'Every exhaust stroke is a push'], ['Echo and sonar', 'How bats and ships see by sound'], ['Doppler effect', 'Why a siren drops as it goes by']],
  simple: 'The time is slowed down several hundred times, and the swings are drawn far too large. In water a sound is measured against another zero, which is left out here.',
};
