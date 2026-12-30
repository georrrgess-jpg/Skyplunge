'use strict';
// Small changes: "a bit bigger", "make it blue", "20 BPM faster". Where in the source that stands is easy to find, so the
// small model writes them at a tenth of the price, and nobody looks at a picture for it. Whatever is more than that, and whatever
// did not work out at the first try, is for the large one, with everything that it usually gets.
const HOW = '(?:bigger|larger|smaller|taller|shorter|longer|wider|narrower|thicker|thinner|higher|lower|faster|slower|louder|quieter|softer|brighter|darker|lighter|warmer|cooler|closer|bolder|heavier)';
const COLOURS = '(?:red|orange|yellow|green|blue|purple|violet|pink|brown|black|white|gr[ae]y|gold(?:en)?|silver|turquoise|teal|cyan|magenta|beige|navy|cream)';
const LEAD = /^(?:(?:ok(?:ay)?|and|now|so|please|bob|then|also|just|can you|could you)[, ]+)+/i;
const THING = "(?:it|this|that|them|(?:the|its|his|her|their) (?:[\\w'-]+ ){0,3}?[\\w'-]+)";
const MUCH = '(?:(?:(?:a )?(?:bit|little|tiny bit|touch|lot|much|slightly|even|way|far|twice|three times|\\d+ ?(?:%|percent|bpm|px|pixels|seconds?|bars?|beats?|cm|mm|degrees)) )*)';
const PLAIN = [
  new RegExp(`^(?:make |turn )?${THING} (?:be )?${MUCH}(?:more )?(?:${HOW}|(?:in )?${COLOURS}|(?:dark|light|bright) ${COLOURS})(?: (?:and|then) (?:${HOW}|${COLOURS}))?$`, 'i'),
  new RegExp(`^${MUCH}${HOW}$`, 'i'),
  new RegExp(`^(?:change|set) ${THING} to (?:["“][^"”]{1,60}["”]|${COLOURS}|\\d+(?:[.,]\\d+)? ?\\w{0,8})$`, 'i'),
  new RegExp(`^(?:rename|call) ${THING} (?:to )?["“]?[^"”]{1,40}["”]?$`, 'i'),
  new RegExp(`^(?:move|turn|rotate) ${THING} (?:${MUCH})(?:up|down|(?:to the )?(?:left|right)|around)(?: by \\d+ ?\\w{0,8}| ${MUCH.replace(/ \)/g, ')')})?$`, 'i'),
];

/** Whether the words ask for one thing that can be read off them, about something that exists. */
function isSmall(text, tool = null) {
  const t = String(text).trim().replace(/[.!?\s]+$/, '').replace(LEAD, '');
  if (t.split(/\s+/).length > 14 || /\n/.test(t)) return false;
  return PLAIN.some((p) => p.test(t)) || !!tool?.small?.(t);
}

module.exports = { isSmall };
