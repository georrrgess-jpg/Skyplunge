'use strict';
// What makes Bob easier to see, hear and use. The choices stand in the settings like all others; here they become the few
// words that every window goes by (src/renderer/ease.js puts them on). They are sent on their own channel, so that a window
// needs no line of its own for them, and a new window has them before its first frame.

/** As they are for somebody who has never chosen. A setting that says "auto" goes by what Windows is set to. */
const EASE = {
  textSize: 0, // percent, 100 to 200; 0 as in Windows
  contrast: 'auto', // auto | high
  motion: 'auto', // auto | less
  glass: 'auto', // auto | solid: nothing shines through
  typeface: 'usual', // usual | easy: made to be read with little sight, and set wider
  roomy: false, // everything that can be pressed is at least 44 pixels
  captions: 'off', // off | his | both: what he says, or what was heard as well, in a strip of its own
  captionSize: 26, // 18 to 48
  captionPlace: 'bottom', // bottom | top
  captionLook: 'dark', // dark | light | yellow
  captionLines: 2, // 2 | 3
  stay: 1, // how long words stay: 1 as long as it takes, 2 twice that, 0 until they are closed
  flash: false, // a frame of light round the screen for what has a sound
  signalSounds: false, // and a sound for what is only to be seen
  voiceSpeed: 1.1, // 0.7 to 1.5
  voiceVolume: 1, // 0.3 to 1.5
  patience: 'quick', // quick | relaxed | patient | endless: how long a pause may be before a sentence is over
  readerSays: 'all', // all | answers | questions: what a screen reader is told
  describe: false, // "what's on my screen" is told in words, from top to bottom, for somebody who can't see it; see easier/tell.js
  seen: false, // Windows Magnifier, remote help and recordings may see his windows. Then he sees them in his own pictures too
  readerMet: false, // a screen reader was running once, and he has asked how the two of them share the talking
  keys: { bar: 'Control+Alt+B', stop: '', mute: '', again: '', where: '', numbers: '', captions: '' }, // more keys that work everywhere; see parts/easier.js
};
const between = (v, low, high) => Math.min(high, Math.max(low, Number(v) || low));

/** How large words are, from 1 to 2. @param system { textScale } percent, as Windows has it */
const textFactor = (values, system = {}) => between(values.textSize || system.textScale || 100, 100, 200) / 100;

/** @param own a window that is enlarged as a whole (his own): there the words need not grow a second time */
function easeOf(values, system = {}, { zoomed = false } = {}) {
  const PAUSE = { quick: 0, relaxed: 1500, patient: 3000, endless: 1800 }; // ms of quiet before a sentence is over, for the microphone
  const v = { ...EASE, ...Object.fromEntries(Object.keys(EASE).filter((k) => values[k] !== undefined).map((k) => [k, values[k]])) }, factor = textFactor(v, system);
  return {
    text: zoomed ? 1 : factor, factor, contrast: v.contrast, motion: v.motion, glass: v.glass, typeface: v.typeface, roomy: v.roomy || factor >= 1.5,
    stay: v.stay, flash: v.flash, readerSays: v.readerSays, pause: PAUSE[v.patience] || 0, loud: between(v.voiceVolume, 0.3, 1.5),
    captions: { who: v.captions, size: v.captionSize, place: v.captionPlace, look: v.captionLook, lines: v.captionLines },
  };
}

/** A window that holds words grows with them, as far as the screen goes. @param area where it is to fit in, if that is known */
const grown = ({ width, height }, factor = 1, area = { width: Infinity, height: Infinity }) => ({ width: Math.min(Math.round(width * factor), Math.max(width, area.width - 48)), height: Math.min(Math.round(height * factor), Math.max(height, area.height - 48)) });

module.exports = { EASE, easeOf, textFactor, grown };
