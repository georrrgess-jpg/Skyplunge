'use strict';
// Which tool makes one part of a larger wish. A tool's own `wants` is careful, as a yes begins work without a question: "make a
// logo" alone may be meant in many ways. Between an essay and a beat "a logo for the band" is plainly a thing to be made, so
// there the name of the thing is enough. A name stands for itself only at the end of what is wished: "a poster of a drum kit"
// is a poster, and "a game poster" is one, too.
const NAMES = {
  slides: /\b(?:slides?|slide ?shows?|(?:slide |pitch )?decks?|presentations?|power ?points?)$/,
  picture: /\b(?:posters?|flyers?|logos?|banners?|(?:(?:book|album|front|title) )?covers?|cover (?:pictures?|images?|art)|thumbnails?|invitations?|business cards?|letterheads?|labels?|infographics?)$/,
  music: /\b(?:beats?|songs?|tracks?|melod(?:y|ies)|jingles?|loops?|soundtracks?|tunes?|bass ?lines?|theme songs?|background music)$/,
  blender: /\b(?:3-?d (?:models?|scenes?|renders?|animations?|characters?|figures?))$/,
  circuit: /\b(?:circuits?|breadboards?(?: layouts?)?|wiring diagrams?)$/,
  program: /\b(?:web ?sites?|web ?pages?|landing pages?|web apps?|browser games?|(?:python|bash|node|power ?shell) scripts?)$/,
};
const WHOLE = [
  ['blender', /\bin blender\b/], ['circuit', /^(?:make|build|design|wire(?: up)?|create) .*\b(?:arduino|esp32|raspberry pi pico)\b/], ['shape', /^3-?d[- ]?print (?:an?|the|some|two)\b/],
  ['music', /^set (?:it|them|that|this|the [\w-]+) to music\b/], ['audio', /^(?:cut|clean up|edit|master|trim) (?:my|the|our|this) (?:[\w-]+ ){0,2}(?:recording|podcast|voice memo|interview|episode)\b/],
  // A chart is drawn from rows that are there; without any it would be made up.
  ['notebook', /^(?:make|create|draw|plot)(?: me)? (?:an? |the )?(?:[\w-]+ )?(?:charts?|graphs?|plots?) (?:of|from|with|about) (?:it|them|their|that|this|those|the (?:data|numbers|results?|prices|findings|figures))\b/],
];
const MAKE = /^(?:please )?(?:make|create|build|design|write|draft|compose|produce|develop|generate|prepare|come up with|put together|render|animate|draw|record|code|model|do)(?: me| us)? (?:(?:an?|the|some|one|two|three|my|our|another) )?/;
// Everything of one place that is named in a row is one thing: a tree, a rock and a campfire are a scene.
const SCENES = new Set(['blender', 'shape', 'circuit']);

/** @returns the key of the tool, or '' */
function partOf(text) {
  const t = String(text).trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, ''), whole = WHOLE.find(([, re]) => re.test(t));
  if (whole) return whole[0];
  if (!MAKE.test(t)) return '';
  const head = t.replace(MAKE, '').split(/ (?:about|on|of|for|with|in|from|that|which|to|at|under|as|using|based|like|where|showing|called|named)\b|[,:(]/)[0].trim();
  return Object.keys(NAMES).find((k) => NAMES[k].test(head)) || '';
}

module.exports = { partOf, SCENES };
