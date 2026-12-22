'use strict';
// Colours and text sizes, as the model writes them and as people say them.

const COLOURS = {
  red: '#FF4D5E', orange: '#FF8A1F', yellow: '#FFD43B', gold: '#FFC21A', amber: '#FFB020', green: '#2BD576', lime: '#A6E22E', mint: '#5FE3B0',
  teal: '#17C9B8', cyan: '#22D3EE', blue: '#3D8BFF', 'light blue': '#7CC4FF', sky: '#4FC3FF', navy: '#2B4C9B', 'dark blue': '#2B4C9B', purple: '#9B5CFF', violet: '#9B5CFF', lilac: '#B79CFF',
  pink: '#FF5CA8', magenta: '#F13CC8', coral: '#FF7A59', brown: '#A8683A', white: '#FFFFFF', black: '#1B1626', grey: '#9AA3B2', gray: '#9AA3B2',
};
const SIZES = { tiny: 14, small: 16, little: 16, medium: 21, normal: 21, regular: 21, big: 32, large: 32, huge: 52, massive: 76, giant: 76, enormous: 76 };
const MIN_SIZE = 10, MAX_SIZE = 200;

const clampSize = (n) => Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(n)));

/** "red", "#ff0000", "size:40", "huge", "fill" and so on. Returns false for anything else. */
function readOption(word, style) {
  const w = word.toLowerCase();
  if (Object.hasOwn(COLOURS, w)) style.color = COLOURS[w];
  else if (/^#[0-9a-f]{6}$/.test(w)) style.color = w;
  else if (/^#[0-9a-f]{3}$/.test(w)) style.color = `#${[...w.slice(1)].map((c) => c + c).join('')}`;
  else if (Object.hasOwn(SIZES, w)) style.size = SIZES[w];
  else if (/^size[:=]?\d{1,3}(?:px|pt)?$/.test(w)) style.size = clampSize(Number(w.match(/\d+/)[0]));
  else if (w === 'bigger' || w === 'larger') style.scale = 1.4;
  else if (w === 'smaller') style.scale = 1 / 1.4;
  else if (w === 'fill' || w === 'filled') style.fill = true;
  else if (w === 'thick' || w === 'bold') style.thick = 1.8;
  else if (w === 'thin') style.thick = 0.55;
  else return false;
  return true;
}

/** Takes "+red +big" off the front of a label. Unknown options are left out rather than drawn. */
function pullStyle(tail) {
  const style = {};
  let text = tail.trim();
  for (let m; (m = /^\+(#[0-9a-f]{3,6}\b|[a-z][\w:=-]*)\s*/i.exec(text)); text = text.slice(m[0].length)) readOption(m[1], style);
  return { style, text: text.replace(/^["“]([^]*)["”]$/, '$1') };
}

const SPOKEN = Object.keys({ ...COLOURS, ...SIZES }).sort((a, b) => b.length - a.length).join('|');

/** "in big red letters" to { size, color }, or null when it says something else as well. */
function spokenStyle(phrase) {
  const style = {};
  let rest = phrase.toLowerCase();
  rest = rest.replace(new RegExp(`\\b(${SPOKEN}|bigger|larger|smaller|bold)\\b`, 'g'), (w) => (readOption(w, style), ''));
  rest = rest.replace(/\b(?:in|with|and|a|an|the|very|really|super|bright|text|letters?|writing|font|colou?r|size|bubbles?|to|ink|much|bit|little bit|even|please)\b|[,.]/g, '').trim();
  return rest || !Object.keys(style).length ? null : style;
}

module.exports = { COLOURS, SIZES, pullStyle, spokenStyle, clampSize };
