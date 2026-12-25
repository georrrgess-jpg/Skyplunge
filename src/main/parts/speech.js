'use strict';
// How fast he speaks, at a word: "speak slower", "a bit faster", "talk at your normal speed".
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const { PACES } = require('../voice');

const STEPS = Object.keys(PACES);
const HOW = '(?: (?:just )?(?:a (?:bit|little)(?: bit)?|much|way|even|slightly))?';
const DOWN = new RegExp(`^(?:(?:speak|talk|read|go)${HOW} (?:more )?(?:slower|slowly)|(?:you (?:talk|speak|read)|you're (?:talking|speaking|reading)|you're|that's|your voice is)(?: way| much| a (?:bit|little))? too (?:fast|quick|quickly)(?: for me)?|slow down(?:${HOW})? when you (?:talk|speak)|slow(?: down)? your (?:voice|speech)(?: down)?)$`, 'i');
const UP = new RegExp(`^(?:(?:speak|talk|read|go)${HOW} (?:more )?(?:faster|quicker|quickly)|(?:you (?:talk|speak|read)|you're (?:talking|speaking|reading)|your voice is)(?: way| much| a (?:bit|little))? too (?:slow|slowly)(?: for me)?|speed up your (?:voice|speech)|speed your (?:voice|speech) up)$`, 'i');
const USUAL = /^(?:(?:speak|talk|read)(?: again)? (?:normally|at (?:your|the|a) (?:normal|usual|regular) (?:speed|pace)|(?:in|with) your (?:normal|usual) (?:speed|pace))(?: again)?|(?:go )?back to your (?:normal|usual) (?:speed|pace)|reset your (?:speaking )?(?:speed|pace))$/i;
const THAT = /^(?:say|repeat|read) (?:that|it)(?: (?:again|once more))?(?: (?:but|and))?(?: (?:just )?(?:a (?:bit|little)|much))? (?:more )?(?:slower|slowly)$/i;

module.exports = (ctx) => {
  const { settings, talk, speaker } = ctx;
  const now = () => (STEPS.includes(settings.get('voicePace')) ? settings.get('voicePace') : 'normal');
  if (speaker) speaker.pace = now;

  function to(pace, said) {
    if (settings.get('voice') === 'off') return { answer: 'My voice is off at the moment. Say “unmute yourself” to hear me.' };
    if (pace === now()) return { answer: said };
    talk.emit('prefer', { voicePace: pace });
    return { answer: said };
  }
  function by(n) {
    const at = STEPS.indexOf(now()), next = STEPS[at + n];
    if (!next) return to(now(), n < 0 ? 'This is as slow as I can speak.' : 'This is as fast as I can speak.');
    return to(next, n < 0 ? 'Okay, I’ll speak slower from now on.' : 'Okay, I’ll speak faster from now on.');
  }
  talk.use?.({
    order: 6, // before the volume and the voice itself, see pc.js
    match(text, { wasAsked } = {}) {
      const t = unwrapped(straight(text));
      if (wasAsked || !t || t.length > 60) return null;
      if (THAT.test(t) && talk.lastLine) return { care: 'soon', run: async () => {
        const line = talk.lastVoice || talk.lastLine;
        if (now() !== STEPS[0]) talk.emit('prefer', { voicePace: STEPS[STEPS.indexOf(now()) - 1] });
        return { answer: talk.lastLine, voice: line };
      } };
      if (DOWN.test(t)) return { care: 'soon', run: async () => by(-1) };
      if (UP.test(t)) return { care: 'soon', run: async () => by(1) };
      if (USUAL.test(t)) return { care: 'soon', run: async () => to('normal', 'Okay, back to my usual pace.') };
      return null;
    },
  });
  return { pace: now, by };
};
