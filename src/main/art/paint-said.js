'use strict';
// Which sentences are for the hand in Paint: "draw a cat in Paint", "open Paint and copy this photo", "draw a boat with
// my mouse", and while Paint is in front also a plain "draw a cat". And what is said to him while he draws there.
const { core, newPicture } = require('./wish');
const { fromReference } = require('./reference');
const { steering } = require('../pen/steer');

const PAINT = '(?:the )?(?:m\\.? ?s\\.? ?|microsoft |windows )?paint(?: (?:app|program))?';
const USE_MOUSE = /^(?:use|take|grab|move) (?:my|the|your) mouse(?: cursor)?(?: and|,)?(?: to)? (?=(?:draw|sketch|paint|doodle|copy|trace|replicate|recreate)\b)/i;
const FIRST = [
  new RegExp(`^(?:open|start|launch|go (?:to|into)|bring up|use)(?: up)? ${PAINT}(?:,? and(?: then)?|,? then|,? to|,)\\s+(?=\\w)`, 'i'),
  new RegExp(`^(?:in|with|using|on) ${PAINT},?\\s+(?=\\w)`, 'i'),
  USE_MOUSE,
];
const WITHIN = new RegExp(`^((?:can you |please )?(?:draw|sketch|paint|doodle|copy|replicate|recreate|redraw|trace)(?: me)?) (?:in|into|on|with|using) ${PAINT},? (.+)$`, 'i');
const LAST = new RegExp(`,? (?:in|into|on|onto|with|using|inside) ${PAINT}$`, 'i');
const MOUSE = /,? (?:(?:with|using|by) (?:my|the|your) (?:own )?mouse(?: cursor)?|stroke by stroke|by hand)$/i;
const FREE = /,? (?:for free|offline|free of charge|keep it free)$/i;
// Decide whether export is allowed before trying to remove the instruction
// from the subject. Even an unfamiliar destination must not opt them in.
const NO_SAVE = /\b(?:(?:don'?t|do not|never|no need to) (?:(?:ever|actually|automatically) )?(?:save|auto[ -]?save|export)|without (?:(?:ever|actually|automatically) )?(?:saving|auto[ -]?saving|exporting)|no (?:saving|save)|(?:leave|keep) (?:it|this|the drawing) unsaved)\b/i;
const NO_FILE = /\b(?:(?:(?:don'?t|do not|never) (?:create|write)|without (?:creating|writing)) (?:to )?(?:(?:a|any|the) )?(?:new )?files?|(?:with )?no files?(?: saved)?)\b/i;
const OBJECT = /(?: (?:it|this one|this|that|anything|(?:a|the|any|this|my) (?:new )?(?:files?|image|picture|drawing|copy|png)))?/;
const PLACE = /(?: (?:locally|anywhere|(?:as|to|on|onto|in) (?:(?:a|the|my|your|any) )?(?:file|disk|hard drive|drive|computer|pc|desktop|folder|png(?: file)?)))?/;
const UNSAVED = new RegExp(`(?:^|[,.;:!?—-]? )(?:(?:and|but) )?(?:please )?(?:${NO_SAVE.source}${OBJECT.source}|${NO_FILE.source})${PLACE.source}(?:[,.;:!?—-]|$|(?= (?:in|on|with|using|quickly|for free|offline)\\b))`, 'i');
const HERE = /,? (?:on|onto|in|into) (?:this|the open|the current|my current|the same) (?:canvas|picture|drawing|(?:ms ?|microsoft )?paint(?: window| canvas)?)$/i;
const FAST = /,? (?:quickly|real(?:ly)? quick(?:ly)?|(?:as )?fast(?: as you can)?|in a (?:few seconds|minute|hurry)|simply|roughly)$/i;
const BEST = /,? (?:(?:and )?take your time|as (?:well|good|detailed|realistic(?:ally)?|closely|exactly|accurately|precisely|faithfully) as (?:you can|possible)|(?:in|with) (?:(?:great|full|high|fine|extreme|a lot of|lots of|as much) )?details?(?: as (?:you can|possible))?|in high quality|(?:and )?(?:make (?:it|sure it's) )(?:look )?(?:as )?(?:very |really |super |extra |so )?(?:good|nice|great|amazing|awesome|cool|pretty|beautiful|detailed|realistic)(?: as (?:you can|possible))?|as (?:close(?:ly)?|near) (?:as you can|as possible|to (?:it|the (?:original|picture|photo)) as (?:you can|possible))|(?:very |really )?(?:detailed|realistic(?:ally)?|properly|carefully|accurately|precisely))$/i;
const ELSEWHERE = /\b(?:board|whiteboard|screen|desktop|image model|open ?ai|widget|for free by)\b/i;
const LONG = 420, SHORT = 60;

/**
 * @param front Paint is in front @param given they have given him a picture a moment ago
 * @returns null, or { wish } or { ref: from reference.js }, each with { seconds?, here?, best?, mouse?, free? }
 */
function forPaint(text, { front = false, given = false } = {}) {
  let t = core(text), named = false, m;
  if (!t || t.length > 400 || /\?$/.test(String(text).trim()) && !/\b(?:can|could|would|will) you\b/i.test(text)) return null;
  const how = {};
  if (NO_SAVE.test(t) || NO_FILE.test(t)) {
    how.mouse = true;
    t = t.replace(UNSAVED, ' ').replace(/\s+/g, ' ').trim();
  }
  const opening = FIRST[0].test(t);
  for (const re of FIRST) if (re.test(t)) {
    if (re === USE_MOUSE) how.mouse = true;
    t = t.replace(re, '');
    named = true;
  }
  if ((m = WITHIN.exec(t))) (t = `${m[1]} ${m[2]}`), (named = true);
  for (let was = ''; was !== t; ) {
    was = t;
    if (LAST.test(t)) (t = t.replace(LAST, '')), (named = true);
    if (MOUSE.test(t)) {
      if (/ by hand$/i.test(t)) how.free = true;
      else if (/mouse(?: cursor)?$/i.test(t)) named = true;
      t = t.replace(MOUSE, '');
      how.mouse = true;
    }
    if (FREE.test(t)) (t = t.replace(FREE, '')), (how.free = true);
    if ((front || named) && / (?:in|on) the canvas$/i.test(t)) (t = t.replace(/ (?:in|on) the canvas$/i, '')), (how.here = true);
    if (HERE.test(t) && (front || /paint|canvas/i.test(HERE.exec(t)[0]))) (t = t.replace(HERE, '')), (how.here = named = true);
    if (FAST.test(t)) (t = t.replace(FAST, '')), (how.seconds = SHORT);
    if (BEST.test(t)) (t = t.replace(BEST, '')), Object.assign(how, { seconds: LONG, best: true });
  }
  if (!named && (!front || ELSEWHERE.test(t))) return null;
  t = t.replace(/^and (?:then )?/i, '').trim();
  if (opening) t = t.replace(/ (?:in|on) it$/i, '');
  // "Copy this" by itself is the clipboard's, unless it can only be a picture that he holds, or Paint was named.
  if (/^(?:copy|draw|redraw|sketch|paint|replicate|recreate|reproduce|trace) (?:this|that|it|this one)$/i.test(t)) {
    if (!named && !(given || !/^copy/i.test(t))) return null;
    return { ref: { way: 'hand', source: { kind: 'pointed' }, medium: 'paint', paint: true, clear: true }, ...how };
  }
  const ref = fromReference(named ? `${t} in paint` : t);
  if (ref?.way === 'hand') return { ref: { ...ref, paint: true }, ...how };
  if (ref) return null;
  // "Draw goku in Paint": with Paint named, a word by itself is the thing, and no piece of a sentence.
  const one = named && /^((?:draw|sketch|paint|doodle)(?: me)?) (?!(?:it|this|that|these|those|them|him|her|something|anything|what|again|more|on|in|with|the|my|your|over|here|there|now)\b)([a-z][\w'-]*(?: [a-z][\w'-]*){0,2})$/.exec(t);
  const wish = newPicture(t) || (one && newPicture(`${one[1]} ${one[2][0].toUpperCase()}${one[2].slice(1)}`));
  return wish && !wish.screen ? { wish: wish.wish, ...how } : null;
}

const WAYS = [
  ['enough', /^(?:(?:that(?:'s| is)|it(?:'s| is)) (?:enough|good enough|fine(?: (?:like that|as it is))?|good like that)|good enough|enough|leave it (?:at that|like that|there)|finish (?:it )?(?:up )?(?:now|there)|you can stop (?:there|drawing))$/],
  ['detail', /^(?:(?:a (?:bit|lot|little) )?(?:more|finer) details?|(?:put|add|draw)(?: in)? (?:a (?:bit|lot|little) )?more details?|(?:make it |a (?:bit|lot) )?more (?:detailed|accurate|precise))$/],
  ['left', /^(?:how (?:long|much longer)(?: (?:is|will|does|do)(?: (?:it|this|you))?(?: still)?(?: (?:take|need|be))?| (?:left|to go))?|are you (?:nearly|almost) (?:done|finished|there)|how far are you|when (?:will|are) you (?:be )?(?:done|finished|ready))$/],
  ['wait', /^(?:(?:wait|stop|pause|hold on)(?: drawing| the drawing| with the (?:mouse|drawing))?(?: for)? a (?:second|sec|moment|minute|bit)|pause (?:the )?drawing|(?:give|let) me (?:have )?(?:the|my) mouse(?: (?:back|for a (?:second|moment|minute)))?|i need (?:the|my) mouse(?: (?:back|for a (?:second|moment|minute)))?)$/],
  ['on', /^(?:(?:go on|carry on|continue|keep on|resume)(?: with)?(?: the)? drawing|(?:you can )?(?:have|take) (?:the|my) mouse(?: (?:again|back))?|i'm done(?: with (?:the|my) mouse)?|draw on)$/],
  ['faster', /^(?:draw )?(?:a (?:bit|lot|little) )?(?:faster|quicker)$/], ['slower', /^(?:draw )?(?:a (?:bit|lot|little) )?(?:slower|more (?:slowly|carefully))$/],
];
/** @returns 'wait', 'on', 'faster', 'slower', 'enough', 'detail', 'left', or '' */
function whileDrawing(text) {
  const t = core(text).toLowerCase().replace(/[’‘]/g, "'").replace(/[,.!?]+/g, '').replace(/^(?:(?:hey|ok|okay|bob|please|now|and) )+/, '').trim(), own = WAYS.find(([, re]) => re.test(t))?.[0];
  if (own) return own;
  const how = steering(text);
  return how === 'rest' ? '' : how;
}

module.exports = { forPaint, whileDrawing, LONG, SHORT };
