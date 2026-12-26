'use strict';
module.exports = {
  title: 'Chords and harmony', subject: 'Light and sound', hue: 'violet',
  words: 'chords, chord, harmony, music, musical notes, intervals, consonance, dissonance, overtones, harmonics, octave, major chord, minor chord, why chords sound good, music theory, strings, tuning',
  idea: 'Notes fit together when their overtones meet.',
  vars: [
    { id: 'low', name: 'Lowest string', unit: 'Hz', min: 110, max: 440, step: 1, start: 220, digits: 0, say: '220 is an A. The whole chord moves along.', words: 'lowest, lowest note, base, root, pitch', more: 'higher', less: 'lower' },
    { id: 'mid', name: 'Middle string', unit: 'steps', min: 0, max: 12, step: 0.02, start: 4.6, digits: 2, say: 'Steps above the lowest, as on a piano: 12 make an octave. Between them there is everything a piano cannot play.', words: 'middle, middle string, second note, third' },
    { id: 'top', name: 'Upper string', unit: 'steps', min: 0, max: 12, step: 0.02, start: 7.4, digits: 2, say: 'Drag the coloured bridge, or turn it here.', words: 'upper, top, top string, fifth, highest' },
    { id: 'rich', name: 'Overtones', min: 1, max: 8, step: 1, start: 6, digits: 0, say: 'With one alone it is a bare hum, as from a flute. With many it is a string or a voice.', words: 'overtones, harmonics, richness', more: 'richer', less: 'plainer' },
  ],
  out: {
    f2: { name: 'Middle string', unit: 'Hz', digits: 1 }, f3: { name: 'Upper string', unit: 'Hz', digits: 1 }, rough: { name: 'Roughness', digits: 0, unit: '%' }, pair: { name: 'Roughness of the two lower strings', short: 'Roughness', unit: '%', digits: 0 }, beat: { name: 'Beats of the closest overtones', unit: 'a second', digits: 1 }, meet: { name: 'Overtones that meet', digits: 0 },
    sum: { name: 'All together', digits: 2 },
  },
  time: { span: 40, unit: 'ms', name: 'Time, much slowed down', rate: 4, digits: 1, loop: true },
  layers: [{ id: 'names', name: 'Pure steps', on: true, say: 'Where the pure steps lie: 5 to 4, 3 to 2 and so on.', words: 'pure steps, steps, ratios, frets' }],
  places: [
    { id: 'harp', name: 'Three strings', frame: [800, 450, 1600, 900], parts: [
      { id: 'low', name: 'Lowest string', at: [420, 190], label: [250, 70], r: 60, what: 'It swings as a whole, and in halves, thirds and quarters all at once.', does: '', lens: 104, glass: [1450, 210], inside: 'string' },
      { id: 'bridge', name: 'Bridges', at: [1000, 290], label: [1130, 90], r: 40, what: 'They cut off a part of the string. Half as long means twice as fast.', does: 'Drag them.' },
      { id: 'ladder', name: 'Ladder of overtones', at: [800, 660], label: [1330, 850], r: 120, out: 'meet', what: 'Each string brings its own: once, twice, three times its own pitch and so on.', does: 'Where two of them meet, they become one. Where they lie close together without meeting, it is rough.' },
      { id: 'close', name: 'Two that nearly meet', at: [900, 640], label: [330, 850], r: 40, lens: 104, glass: [150, 690], inside: 'beats', out: 'beat', what: '', does: 'Go in and see what two tones do that are almost, but not quite, the same.' },
    ] },
    { id: 'string', name: 'One string, many tones', parts: [
      { id: 'whole', name: 'The whole string', at: [600, 130], label: [330, 60], r: 60, what: 'The tone you call its pitch.', does: '' },
      { id: 'knot', name: 'Knots', at: [800, 290], label: [1000, 350], r: 40, what: 'Points that keep still.', does: 'Touch the string there, and only the tones with a knot at this point go on.' },
      { id: 'sum', name: 'What it really does', at: [900, 810], label: [1300, 880], r: 90, what: 'All of these at the same time.', does: 'How strong each one is makes the difference between a guitar and a violin.' },
    ] },
    { id: 'beats', name: 'Where two tones nearly meet', parts: [
      { id: 'two', name: 'Two tones', at: [560, 230], label: [380, 90], r: 80, what: 'One is a little faster than the other.', does: 'So it keeps catching up.' },
      { id: 'loud', name: 'In step', at: [800, 640], label: [800, 470], r: 80, what: 'Both push at once: loud.', does: 'A moment later one pushes while the other pulls: quiet. This throbbing is a beat.' },
    ] },
  ],
  charts: [{ name: 'Roughness of the two lower strings', of: 'mid', lines: [['pair', 'coral']], fill: true, y: { unit: '%', digits: 0, from: 0 }, x: { unit: '', name: 'Steps', digits: 1 }, n: 300 }, { name: 'All three together', of: 'time', lines: [['sum', 'violet']], y: { digits: 1 }, n: 400 }],
  tries: [
    { do: 'Tune the three strings to a major chord.', hint: 'The middle one to 5 to 4, just under four steps. The upper one to 3 to 2, just over seven.', when: '(abs(mid - 3.86) < 0.06) * (abs(top - 7.02) < 0.06)', so: 'Four, five and six swings in the same time. The wave in the second chart now repeats exactly, and the overtones meet again and again. People all over the world hear that as pure.' },
    { do: 'Change one string only, and make the chord sad.', hint: 'The upper string stays. Lower the middle one a little: 6 to 5.', when: '(abs(mid - 3.16) < 0.07) * (abs(top - 7.02) < 0.08)', so: 'A minor chord. Its overtones meet more rarely, so it sounds a little clouded. That it sounds sad has much to do with what we are used to.' },
    { do: 'Make it as rough as you can.', hint: 'What happens when two strings are almost the same, or one step apart?', when: 'rough > 70', so: 'Close tones beat so fast that the ear can neither follow them nor tell them apart. Film music uses just that for fear.' },
  ],
  notice: [{ ask: 'The curve of roughness has sharp dips. Where do they lie?', answer: 'At the simple ratios: 6 to 5, 5 to 4, 4 to 3, 3 to 2, 5 to 3 and 2 to 1. These are the steps of our scales. Nobody made them up at a desk, they lie in the overtones.' }, { ask: 'Set the overtones to one. What becomes of the dips?', answer: 'Nearly all of them vanish. Without overtones there is nothing that could meet. The instrument and its scale belong together.' }],
  tour: [
    { say: 'Three strings. The shorter one is, the faster it swings, and the higher it sounds.', part: 'bridge', play: true },
    { say: 'No string swings in one way only. It swings as a whole, in halves, in thirds, all at once. These are its overtones.', in: 'string' },
    { say: 'Down here you see the overtones of all three. Where they meet, the chord is smooth. Where they lie close beside each other, it is rough.', home: true, part: 'ladder' },
    { say: 'Now the pure chord: four to five to six. See how they meet.', set: { mid: 3.86, top: 7.02 }, part: null },
    { say: 'Try it yourself: make it sad, by moving only the middle string. And press Listen to hear it.' },
  ],
  near: [['sound', 'What a tone is, on its way to the ear'], ['chance', 'Order in what looks like disorder'], ['interest', 'Equal steps that multiply: twelve make a doubling'], ['Musical scales', 'Why a piano is always a little out of tune'], ['The violin', 'How a bow keeps a string going']],
  simple: 'The roughness is worked out after measurements by Plomp and Levelt from 1965. How a chord feels also depends on custom, the music around it, and you.',
};
