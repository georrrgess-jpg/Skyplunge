'use strict';
// Which sentences are for the hand in Paint: "draw a cat in Paint", "open Paint and copy this photo", "draw a boat with
// my mouse", and while Paint is in front also a plain "draw a cat". And what is said to him while he draws there.
const { core, newPicture } = require('./wish');
const { fromReference } = require('./reference');
const { steering } = require('../pen/steer');
const { simpleSubject } = require('./paint-subject');

const PAINT = '(?:the )?(?:m\\.? ?s\\.? ?|microsoft |windows )?paint(?: (?:app|program))?';
const USE_MOUSE = /^(?:use|take|grab|move) (?:my|the|your) mouse(?: cursor)?(?: and|,)?(?: to)? (?=(?:draw|sketch|paint|doodle|copy|trace|replicate|recreate)\b)/i;
const FIRST = [
  new RegExp(`^(?:open|start|launch|go (?:to|into)|bring up|use)(?: up)? ${PAINT}(?:,? and(?: then)?|,? then|,? to|,)\\s+(?=\\w)`, 'i'),
  new RegExp(`^(?:in|with|using|on) ${PAINT},?\\s+(?=\\w)`, 'i'),
  USE_MOUSE,
];
const WITHIN = new RegExp(`^((?:can you |please )?(?:draw|sketch|paint|doodle|copy|replicate|recreate|redraw|trace)(?: me)?) (?:in|into|on|with|using) ${PAINT},? (.+)$`, 'i');
const LAST = new RegExp(`,? (?:in|into|on|onto|with|using|inside) ${PAINT}$`, 'i');
const MOUSE = /,? (?:(?:with|using|by) (?:my|the|your) (?:own )?(?:mouse(?: cursor)?|cursor)|stroke[ -]by[ -]stroke|by hand)$/i;
const NO_MOUSE = /\b(?:(?:without (?:touching|using|moving|taking over|taking control of)|(?:don'?t|do not|never) (?:touch|use|move|take over|take control of)) (?:my|the|your) |(?:with )?no )(?:mouse|cursor)\b/i;
// Local-only is a constraint even if we can't remove the whole clause cleanly.
const LOCAL = /\b(?:for free|free of charge|keep it free|(?:stay |fully |strictly |entirely |completely |only )?(?:offline|locally)(?: only)?|local[ -]only|(?:keep|do|make|draw) (?:it|this|everything) (?:local|on (?:this|my) (?:pc|computer|device)))\b/i;
const NO_MODEL = /\b(?:without (?:using )?|(?:with )?no |(?:don'?t|do not|never) use )(?:any |the |an? )?(?:ai|open ?ai|chat ?gpt|cloud|(?:image )?model(?: calls?)?|(?:online|paid) tools?|internet|api(?: calls?)?)\b/i;
const PRIVATE = /\b(?:(?:don'?t|do not|never) (?:send|upload|share)|without (?:sending|uploading|sharing)|no (?:uploads?|uploading|sharing))(?: (?:it|this|anything|the picture|the drawing))?(?: (?:online|anywhere|to (?:open ?ai|the cloud)))?\b/i;
const MODIFIER = (re) => new RegExp(`(?:^|[,.;:!?—-]? )(?:(?:and|but) )?(?:please )?${re.source}(?:[,.;:!?—-]|$|(?= ))`, 'i');
const CONSTRAINTS = [LOCAL, NO_MODEL, PRIVATE], FREE = CONSTRAINTS.map(MODIFIER), HANDS_OFF = MODIFIER(NO_MOUSE);
// Decide whether export is allowed before trying to remove the instruction
// from the subject. Even an unfamiliar destination must not opt them in.
const NO_SAVE = /\b(?:(?:don'?t|do not|never|no need to) (?:(?:ever|actually|automatically) )?(?:save|auto[ -]?save|export)|without (?:(?:ever|actually|automatically) )?(?:saving|auto[ -]?saving|exporting)|no[ -](?:saving|save|auto[ -]?save|exports?|exporting)|(?:leave|keep) (?:it|this|the drawing) (?:open )?unsaved|unsaved)\b/i;
const NO_FILE = /\b(?:(?:(?:don'?t|do not|never) (?:create|make|write)|without (?:creating|making|writing)) (?:to )?(?:(?:a|any|the) )?(?:new )?(?:pngs?|files?)|(?:with )?no (?:(?:new|saved) )?(?:pngs?|files?)(?: saved)?)\b/i;
const OBJECT = /(?: (?:it|this one|this|that|anything|(?:a|the|any|this|my) (?:new )?(?:files?|image|picture|drawing|copy|png)))?/;
const PLACE = /(?: (?:locally|anywhere|(?:as|to|on|onto|in) (?:(?:a|the|my|your|any) )?(?:file|disk|hard drive|drive|computer|pc|desktop|(?:pictures? |downloads? )?folder|pictures|downloads|png(?: file)?)))?/;
const UNSAVED = new RegExp(`(?:^|[,.;:!?—-]? )(?:(?:and|but) )?(?:please )?(?:${NO_SAVE.source}${OBJECT.source}|${NO_FILE.source})${PLACE.source}(?:[,.;:!?—-]|$|(?= (?:in|on|with|using|quickly|for free|offline)\\b))`, 'i');
const HERE = /,? (?:on|onto|in|into) (?:(?:this|my|the|an?) (?:already )?(?:open |current |same |existing )?|(?:existing|current) )(?:canvas|picture|drawing|(?:m\.? ?s\.? ?|microsoft |windows )?paint (?:window|canvas|document))(?: (?:that )?(?:i (?:already )?have |that(?:'s| is) (?:already )?)open)?$/i;
const SAME_PAINT = /,? (?:in|on) (?:this|the open|the current|my current|the same|the existing) (?:(?:ms ?|microsoft )?paint)$/i;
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
  // "Don't save it or use AI" puts two constraints under one negative.
  t = t.replace(/\b((?:don'?t|do not|never) (?:save|export|use|touch|move|take|send|upload)\b[^,.;]{0,60}?) or (?=(?:save|export|use|touch|move|take|send|upload)\b)/gi, '$1 and do not ')
    .replace(/\b(without (?:saving|exporting|using|touching|moving|taking|sending|uploading)\b[^,.;]{0,60}?) or (?=(?:saving|exporting|using|touching|moving|taking|sending|uploading)\b)/gi, '$1 and without ')
    .replace(/\b(no (?:mouse|saving|ai|api)) or (?=(?:mouse|saving|ai|api)\b)/gi, '$1 and no ');
  const noMouse = NO_MOUSE.test(t);
  if (NO_SAVE.test(t) || NO_FILE.test(t)) how.mouse = true;
  if (CONSTRAINTS.some((re) => re.test(t))) how.free = true;
  for (let was = ''; was !== t; ) {
    was = t;
    for (const re of FREE) t = t.replace(re, ' ');
    t = t.replace(HANDS_OFF, ' ').replace(UNSAVED, ' ').replace(/\s+/g, ' ').trim();
    if (how.mouse) t = t.replace(/,? (?:(?:and|but) )?(?:just )?leave it open$/i, '');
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
    const here = HERE.exec(t) || SAME_PAINT.exec(t);
    if (here && (front || named || LAST.test(t.slice(0, here.index)) || /\b(?:ms)?paint\b| (?:this|the current|my current|the same) canvas$/i.test(here[0]))) {
      t = t.slice(0, here.index);
      how.here = named = true;
    }
    if (FAST.test(t)) (t = t.replace(FAST, '')), (how.seconds = SHORT);
    if (BEST.test(t)) (t = t.replace(BEST, '')), Object.assign(how, { seconds: LONG, best: true });
  }
  // A constrained drawing should not become an unconstrained model request
  // just because the destination or the rest of the wording is unfamiliar.
  const restricted = (how.free || how.mouse || how.here || noMouse) && (named || front || /\s(?:ms)?paint\b/i.test(t))
    && /^(?:draw|sketch|paint|doodle|illustrate|replicate|recreate|redraw|trace)\b/i.test(t);
  const unclear = restricted ? { clarify: true } : null;
  if (!named && (!front || ELSEWHERE.test(t))) return unclear;
  t = t.replace(/^and (?:then )?/i, '').trim();
  if (opening) t = t.replace(/ (?:in|on) it$/i, '');
  if (noMouse && (how.mouse || how.here || /^(?:copy|replicate|recreate|trace|redraw)\b/i.test(t))) return { blocked: true };
  if (noMouse) how.noMouse = true;
  // "Copy this" by itself is the clipboard's, unless it can only be a picture that he holds, or Paint was named.
  if (/^(?:copy|draw|redraw|sketch|paint|replicate|recreate|reproduce|trace) (?:this|that|it|this one)$/i.test(t)) {
    if (!named && !(given || !/^copy/i.test(t))) return null;
    if (noMouse) return { blocked: true };
    return { ref: { way: 'hand', source: { kind: 'pointed' }, medium: 'paint', paint: true, clear: true }, ...how };
  }
  const ref = fromReference(named ? `${t} in paint` : t);
  if (ref?.way === 'hand') return noMouse ? { blocked: true } : { ref: { ...ref, paint: true }, ...how };
  if (ref) return unclear;
  // The pen normally takes shapes. Only an explicit Paint request with
  // a complete subject belongs here, never a mark around something on screen.
  if (named && simpleSubject(t)) return { wish: t.replace(/^\w+/, (verb) => verb.toLowerCase()), ...how };
  // "Draw goku in Paint": with Paint named, a word by itself is the thing, and no piece of a sentence.
  const one = named && /^((?:draw|sketch|paint|doodle)(?: me)?) (?!(?:it|this|that|these|those|them|him|her|something|anything|what|again|more|on|in|with|the|my|your|over|here|there|now)\b)([a-z][\w'-]*(?: [a-z][\w'-]*){0,2})$/.exec(t);
  const wish = newPicture(t) || (one && newPicture(`${one[1]} ${one[2][0].toUpperCase()}${one[2].slice(1)}`));
  return wish && !wish.screen ? { wish: wish.wish, ...how } : unclear;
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
