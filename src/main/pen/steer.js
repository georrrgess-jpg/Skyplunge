'use strict';
// What people say to somebody who is typing for them.
const tidy = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|you can|and)\s+)+/;
const TAIL = /\s+(?:please|now|bob|a (?:bit|little)(?: more)?|for me|thanks|thank you)$/;

const WAYS = [
  ['faster', /^(?:(?:type|go|write)(?: it)?(?: a (?:bit|little))? )?(?:faster|quicker)$|^(?:speed|hurry)(?: it)? up$|^too slow$/],
  ['slower', /^(?:(?:type|go|write)(?: it)?(?: a (?:bit|little))? )?(?:slower|more slowly)$|^slow(?: it)? down$|^too fast$/],
  ['wait', /^(?:pause|wait|hold on|hang on|one (?:moment|second|sec)|pause (?:it|that|the typing|typing)|stop for a (?:moment|second|minute))$/],
  ['on', /^(?:go on|carry on|continue|resume|keep (?:going|typing|on)|go ahead|(?:continue|resume|go on with|carry on with) (?:the )?typing)$/],
  ['rest', /^(?:(?:put|paste|drop|add|write|fill)(?: in)? (?:the rest|the remainder|it all)(?: in)?(?: at once| all at once| straight away| in one go)?|finish (?:it|the rest)(?: (?:off|up))?(?: (?:at once|right away|instantly|quickly))?|skip (?:the typing|to the end)|(?:all )?at once|finish typing)$/],
];

/** @returns 'faster', 'slower', 'wait', 'on', 'rest', or '' when it is about something else */
function steering(text) {
  let t = tidy(text).replace(LEAD, '');
  for (let was = ''; was !== t; ) t = (was = t).replace(TAIL, '');
  return WAYS.find(([, re]) => re.test(t))?.[0] || '';
}

module.exports = { steering };
