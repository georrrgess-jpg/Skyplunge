'use strict';
// "Bigger text", "captions on", "speak slower", "wait longer for me": every choice that makes him easier to see, hear and
// use, by voice as well. Says what is to change and what he answers; ../parts/easier.js puts it on.
const { remembered } = require('../later');
const { Opened } = require('../opening');
const { flat, count } = require('./numbers');
const { quieting } = require('../talk/quiet');

const SIZES = [100, 115, 130, 150, 175, 200], PATIENCE = ['quick', 'relaxed', 'patient', 'endless'];
const near = (list, v, by) => {
  const at = list.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(list[best] - v) ? i : best), 0);
  return list[Math.max(0, Math.min(list.length - 1, at + by))];
};
const round = (n) => Math.round(n * 100) / 100, clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const ON = '(?:turn on|switch on|enable|use|show(?: me)?|start|give me|put on|i (?:want|need|would like)|set)', OFF = '(?:turn off|switch off|disable|hide|stop|close|remove|no(?: more)?|get rid of|without)';
const re = (s) => new Opened(`^(?:${s})$`, 'i');

/** Something that is on or off. @param name how it is called, as a pattern */
const toggles = (name) => {
  const on = re(`${ON} (?:the |your |some )?(?:${name})|(?:the |your )?(?:${name}) on(?: please)?|(?:turn|switch) (?:the |your )?(?:${name}) on|(?:${name})`);
  const off = re(`${OFF} (?:the |your |showing )?(?:${name})|(?:the |your )?(?:${name}) off|(?:turn|switch) (?:the |your )?(?:${name}) off`);
  return remembered((t) => (off.test(t) ? false : on.test(t) ? true : null));
};
const T = {
  contrast: toggles('high contrast(?: mode| look| colou?rs)?|more contrast|(?:a )?higher contrast'),
  motion: toggles('(?:less|reduced?|fewer) (?:motion|movement|animations?)|motion reduction|calm(?:er)? (?:mode|windows)'),
  moves: toggles('(?:your |the |all )?(?:animations?|motion|movement)'),
  solid: toggles('(?:solid|opaque) (?:windows?|panels?|background)|less (?:transparent|see[- ]through|transparency)|reduced? transparency'),
  clear: toggles('transparency|(?:see[- ]through|transparent) (?:windows?|panels?)'),
  easy: toggles('(?:an? )?(?:easier|easy|dyslexi[ac]|readable|hyperlegible|clearer)(?:[- ]friendly)?(?: to read)? (?:font|typeface|letters|lettering|text)|(?:a )?(?:font|typeface) (?:that(?:\'s| is) )?easier to read'),
  roomy: toggles('(?:bigger|larger|big|large) (?:buttons?|targets?|things to (?:press|click))'),
  captions: toggles('(?:live |closed )?(?:captions?|captioning|subtitles?)'),
  flash: toggles('(?:flash(?:es|ing)?|light|lights|visual|screen) (?:for|with|instead of) (?:sounds?|alerts?|timers?|notifications?)|(?:visual|flashing) (?:alerts?|signals?|notifications?)|flash(?:es|ing)? (?:the |my )?screen(?: for sounds?)?|sounds? (?:as|by) light'),
  signals: toggles('(?:sounds? (?:for|as|with) signals?|signal sounds?|audio cues?|sound cues?|sounds? for (?:what you do|everything))'),
  describe: toggles('(?:describe|description|descriptions) mode|blind mode|screen descriptions?'),
};
const OWN = '(?:the |your |bob\'s |all )?'; // "make the text bigger" may be about their letter: only what cannot be is taken
const HIS = '(?:text|writing|letters|font|words) (?:in|on) (?:your (?:windows?|bar|panels?|interface)|bob(?:\'s (?:windows?|bar))?)|your (?:interface|windows?|bar|menus?|panels?)(?: text| font| writing)?';
const BIGGER = re(`(?:(?:much |even |a bit |a little )?(?:bigger|larger) (?:text|letters|writing|words)|(?:make|set|turn) (?:the )?(?:${HIS}) (?:much |even |a bit |a little )?(?:bigger|larger|up)|(?:increase|enlarge|zoom in) (?:the )?(?:size of )?(?:${HIS}|your text size|text size))`);
const SMALLER = re(`(?:(?:much |even |a bit |a little )?smaller (?:text|letters|writing|words)|(?:make|set|turn) (?:the )?(?:${HIS}) (?:much |even |a bit |a little )?(?:smaller|down)|(?:decrease|reduce|shrink) (?:the )?(?:size of )?(?:${HIS}|your text size|text size))`);
const PERCENT = /^(?:(?:set|make|change|put) )?(?:the |your )?(?:text|font|interface|window)(?: size)? (?:at |to |on )?(\d{2,3}) ?(?:%|percent)$/i, USUAL = re(`(?:normal|usual|default|regular|standard)(?: size)? (?:text|font|letters)|(?:normal|usual|default) text size|${OWN}text(?: size)? (?:back )?(?:to )?(?:normal|usual|the normal size)`);
const MUCH = /\bmuch\b|\ba lot\b/i;

const SLOWER = re('(?:please )?(?:speak|talk|read|say it) (?:(?:a )?(?:bit|little|lot|much|way) )?(?:more )?(?:slower|slowly)|(?:you(?:\'re| are) )?(?:speaking|talking) (?:way |much |a bit )?too (?:fast|quickly|quick)|you (?:speak|talk) (?:way |much |a bit )?too (?:fast|quickly|quick)|slow down (?:when|while) you(?:\'re)? (?:talk|speak|talking|speaking)|slow your (?:voice|speech)(?: down)?|slower voice');
const FASTER = re('(?:please )?(?:speak|talk|read) (?:(?:a )?(?:bit|little|lot|much|way) )?(?:more )?(?:faster|quicker|quickly)|(?:you(?:\'re| are) )?(?:speaking|talking) (?:way |much |a bit )?too (?:slow|slowly)|you (?:speak|talk) (?:way |much |a bit )?too (?:slow|slowly)|faster voice');
const PACE = re('(?:speak|talk|read)(?: again)? (?:normally|at (?:your|the|a) (?:normal|usual|regular) (?:speed|pace))(?: again)?');
const LOUDER = re('(?:make|turn) your voice (?:(?:a )?(?:bit|little|lot|much) )?(?:louder|up)|(?:a )?louder voice|(?:speak|talk) (?:(?:a )?(?:bit|little|lot|much) )?louder|speak up(?: a (?:bit|little))?|raise your voice'), QUIETER = re('(?:make|turn) your voice (?:(?:a )?(?:bit|little|lot|much) )?(?:quieter|softer|down)|(?:a )?(?:quieter|softer) voice|(?:speak|talk) (?:(?:a )?(?:bit|little|lot|much) )?(?:more )?(?:quieter|softer|quietly|softly)|lower your voice');

const WAITS = re('(?:please )?(?:wait|give me) (?:(?:a )?(?:bit|little|lot|much) )?(?:longer|more time|more patience)(?: (?:for me|before you (?:answer|reply|start)|when i (?:talk|speak|pause)|to (?:finish|speak|talk)))?|be more patient(?: with me)?|(?:don\'t|do not|stop|you keep) (?:cut|cutting|interrupt|interrupting)(?: me)?(?: off)?|let me finish(?: (?:talking|speaking|my sentences?))?|i (?:stutter|stammer|(?:speak|talk) slowly|need more time to (?:speak|talk))|you cut me off');
const SOONER = re('(?:don\'t |do not )(?:wait|take) (?:so|that|this|as) long(?: (?:for me|before you (?:answer|reply|start)))?|wait less(?: (?:for me|long))?|(?:answer|reply|react) (?:quicker|faster|sooner)');
const AS_LONG = re('(?:wait (?:for me )?)?(?:for )?as long as (?:i (?:like|want|need)|it takes)|wait (?:until|till) i(?:\'m| am) (?:done|finished)|wait (?:until|till) i (?:say|tell you)(?: (?:so|i\'m done|that\'s all))?');
const STAYS = re('(?:keep|leave) (?:your |the )?(?:messages|answers|notices|notifications) (?:up |on |there )?(?:until i close them|for ever|forever)|(?:messages|answers) (?:should )?stay (?:until i close them|up)'), LONGER = re('(?:keep|show|leave) (?:your |the )?(?:messages|answers|notices|notifications) (?:up |on |there )?(?:for )?longer|(?:your )?(?:messages|answers) (?:go|disappear|vanish)(?: away)? too (?:fast|quickly|soon)');
const BLIND = re('i(?:\'m| am) (?:blind|(?:visually impaired|partially sighted)|almost blind)|i (?:can\'t|cannot|can not) see (?:(?:the|my) screen|(?:very )?well|anything on (?:the|my) screen)|describe (?:things|everything|the screen|what(?:\'s| is) on (?:the|my) screen) (?:for|to) me (?:from now on|always)|describe (?:things|everything|the screen) from now on');
const DEAF = re('i(?:\'m| am) (?:deaf|(?:a bit |a little |very |quite )?hard of hearing|hearing impaired|almost deaf)|i (?:can\'t|cannot|can not) hear (?:very )?well');
const PLACES = /^(?:(?:put|move|show) )?(?:the )?captions? (?:at|to|on) (?:the )?(top|bottom)$/i, LOOKS = /^(?:(yellow|white on black|black on white|dark|light) captions?|(?:make )?(?:the )?captions? (yellow|white on black|black on white|dark|light))$/i, CAPTION_SIZE = /^(?:(?:make )?(?:the )?captions? (?:much |a bit )?(bigger|larger|smaller)|(bigger|larger|smaller) captions?)$/i;
const BOTH = re('(?:(?:show|write|put) (?:down )?)?captions? (?:for|of) (?:both(?: of us)?|me too|what i say(?: too)?|everything)|caption me too'), HERS = re('captions? (?:only )?(?:for|of) (?:you|bob|what you say)(?: only)?|only caption (?:you|yourself)');
const OPENS = re('(?:open|show(?: me)?|go to|where are) (?:the |your )?(?:accessibility|ease of access)(?: (?:settings|options|page|features))?|(?:accessibility|ease of access)(?: (?:settings|options|features))?|make (?:me|yourself|bob|you|things) easier to (?:see|hear|use)(?:,? (?:hear )?or use)?');
const LENS = /^(?:show yourself (?:in|to|on) (?:the )?magnifier|(?:let|make) (?:the )?magnifier (?:show|see) (?:you|your windows)|i (?:can't|cannot|can’t) see you (?:in|with) (?:the )?magnifier)$/i, NO_LENS = /^(?:hide yourself (?:from|in) (?:the )?(?:magnifier|recordings|shared screens?))$/i;
const KEYS = re('(?:what are|show(?: me)?|open|list) (?:the |your |all )?(?:(?:keyboard )?shortcuts|keys)|(?:keyboard )?shortcuts');

const SAYS = { quick: 'I answer as soon as you pause.', relaxed: 'I wait a second and a half for you now.', patient: 'I wait three seconds for you now. Say “as long as I like” for more.', endless: 'Take all the time you want. I start when you say “that’s all”.' };

/**
 * @param v the settings as they are
 * @returns { patch, says, voice } | { act: 'open' | 'keys' } or null
 */
function wish(text, v = {}) {
  const t = flat(text);
  if (!t || t.length > 90) return null;
  if (/\b(?:in|for|of) (?:windows(?: itself)?|word|excel|chrome|edge|youtube|netflix|zoom|teams|the (?:video|film|movie|document|page|browser|game|call|meeting))\b/i.test(t)) return null; // not his own
  let m, on;
  const same = (k, x, patch, says, already) => (v[k] === x ? { says: already } : { patch, says });

  if (OPENS.test(t)) return { act: 'open' };
  if (KEYS.test(t)) return { act: 'keys' };
  // --- to see ---
  const size = v.textSize || v.asWindows || 100, sized = (n) => ({ patch: { textSize: n }, says: `My text is at ${n} percent now.` });
  if (BIGGER.test(t)) return size >= 200 ? { says: 'My text is as large as it gets, 200 percent. Windows Magnifier goes further: Windows key and plus.' } : sized(near(SIZES, size, MUCH.test(t) ? 2 : 1));
  if (SMALLER.test(t)) return size <= 100 ? { says: 'My text is at its smallest already.' } : sized(near(SIZES, size, MUCH.test(t) ? -2 : -1));
  if ((m = PERCENT.exec(t))) return sized(clamp(Number(m[1]), 100, 200));
  if (USUAL.test(t)) return { patch: { textSize: 0 }, says: 'My text is as large as Windows has it.' };
  if ((on = T.contrast(t)) !== null) return on ? same('contrast', 'high', { contrast: 'high' }, 'High contrast is on in all my windows.', 'High contrast is on already.') : { patch: { contrast: 'auto' }, says: 'High contrast is off.' };
  if ((on = T.motion(t)) !== null) return { patch: { motion: on ? 'less' : 'auto' }, says: on ? 'I keep still now. Nothing slides or grows.' : 'I move as before.' };
  if ((on = T.moves(t)) !== null && t.includes(' ')) return { patch: { motion: on ? 'auto' : 'less' }, says: on ? 'I move as before.' : 'I keep still now. Nothing slides or grows.' };
  if ((on = T.solid(t)) !== null) return { patch: { glass: on ? 'solid' : 'auto' }, says: on ? 'Nothing shines through my windows now.' : 'My windows are glass again.' };
  if (t.includes(' ') && (on = T.clear(t)) !== null) return { patch: { glass: on ? 'auto' : 'solid' }, says: on ? 'My windows are glass again.' : 'Nothing shines through my windows now.' };
  if ((on = T.easy(t)) !== null) return { patch: { typeface: on ? 'easy' : 'usual' }, says: on ? 'I write in letters that are easier to tell apart now.' : 'I write in my usual letters again.' };
  if ((on = T.roomy(t)) !== null) return { patch: { roomy: on }, says: on ? 'Everything you can press is bigger now.' : 'My buttons are their usual size again.' };
  if (LENS.test(t)) return same('seen', true, { seen: true }, 'You can see me in Magnifier now, and in recordings and shared screens too.', 'Magnifier shows me already.');
  if (NO_LENS.test(t)) return same('seen', false, { seen: false }, 'Magnifier, recordings and shared screens leave me out now.', 'They leave me out already.');
  // --- to hear ---
  if (BOTH.test(t)) return { patch: { captions: 'both' }, says: 'Captions are on, for you and for me.' };
  if (HERS.test(t)) return { patch: { captions: 'his' }, says: 'Captions are on, for what I say.' };
  if ((m = PLACES.exec(t))) return { patch: { captionPlace: m[1].toLowerCase(), ...(v.captions === 'off' && { captions: 'his' }) }, says: `The captions are at the ${m[1].toLowerCase()} now.` };
  // "Increase caption size" is the same wish in the words of the settings.
  const sizes = t.replace(/^(?:(increase|enlarge)|decrease|reduce|shrink) (?:the )?(?:size of (?:the )?captions?|captions?(?: text)? size)$/i, (all, up) => `${up ? 'bigger' : 'smaller'} captions`);
  if ((m = CAPTION_SIZE.exec(sizes))) return { patch: { captionSize: clamp((v.captionSize || 26) + (/small/i.test(m[1] || m[2]) ? -6 : 6), 18, 48), ...(v.captions === 'off' && { captions: 'his' }) }, says: `The captions are ${(m[1] || m[2]).toLowerCase()} now.` };
  if ((m = LOOKS.exec(t))) return { patch: { captionLook: { yellow: 'yellow', 'white on black': 'dark', dark: 'dark', light: 'light', 'black on white': 'light' }[(m[1] || m[2]).toLowerCase()], ...(v.captions === 'off' && { captions: 'his' }) }, says: 'Done. This is how captions look now.' };
  if ((on = T.captions(t)) !== null) return on ? { patch: { captions: v.captions === 'both' ? 'both' : 'his' }, says: 'Captions are on. Say “captions for both” to see your own words too.' } : { patch: { captions: 'off' }, says: 'Captions are off.' };
  // "I am deaf": one sentence turns on what is read and seen instead of heard.
  if (DEAF.test(t)) return { patch: { captions: v.captions === 'both' ? 'both' : 'his', flash: true }, says: 'Okay. Captions are on, and the edge of the screen lights up for sounds.' };
  if ((on = T.flash(t)) !== null) return { patch: { flash: on }, says: on ? 'The edge of the screen lights up now when a timer rings, when I ask, and when something goes wrong.' : 'No more light for sounds.' };
  if ((on = T.signals(t)) !== null) return { patch: { signalSounds: on }, says: on ? 'You hear now when I have understood, ask, finish or fail.' : 'No more sounds for signals.' };
  // Rounded to tenths, and never past the ends: "slower" five times is not silence.
  const speed = v.voiceSpeed || 1.1;
  if (SLOWER.test(t)) return speed <= 0.7 ? { says: 'This is as slow as I can speak.' } : { patch: { voiceSpeed: round(clamp(speed - (MUCH.test(t) ? 0.3 : 0.15), 0.7, 1.5)) }, says: 'Okay. This is how fast I speak now.' };
  if (FASTER.test(t)) return speed >= 1.5 ? { says: 'This is as fast as I can speak.' } : { patch: { voiceSpeed: round(clamp(speed + (MUCH.test(t) ? 0.3 : 0.15), 0.7, 1.5)) }, says: 'Okay. This is how fast I speak now.' };
  if (PACE.test(t)) return { patch: { voiceSpeed: 1.1 }, says: 'Okay, back to my usual pace.' };
  const loud = v.voiceVolume || 1;
  if (LOUDER.test(t)) return loud >= 1.5 ? { says: 'My voice is at its loudest. “Turn it up” makes the whole PC louder.' } : { patch: { voiceVolume: round(clamp(loud + 0.25, 0.3, 1.5)) }, says: 'Okay. Is this better?' };
  if (QUIETER.test(t) || quieting(t)?.softer) return loud <= 0.3 ? { says: 'My voice is at its quietest.' } : { patch: { voiceVolume: round(clamp(loud - 0.25, 0.3, 1.5)) }, says: 'Okay, softer from now on.' };
  // --- time ---
  const patience = PATIENCE.indexOf(v.patience || 'quick'), waits = (p) => ({ patch: { patience: p }, says: SAYS[p] });
  if (AS_LONG.test(t)) return waits('endless');
  if (WAITS.test(t)) return patience > 2 ? { says: 'I wait as long as you like already. Say “that’s all” when you’re done.' } : waits(PATIENCE[patience + 1]);
  if (SOONER.test(t)) return patience < 1 ? { says: 'I answer as soon as I hear you stop. I can’t be sooner.' } : waits(PATIENCE[patience - 1]);
  if (STAYS.test(t)) return { patch: { stay: 0 }, says: 'What I write stays until you close it.' };
  if (LONGER.test(t)) return { patch: { stay: v.stay === 2 ? 0 : 2 }, says: v.stay === 2 ? 'What I write stays until you close it.' : 'What I write stays twice as long now.' };
  // --- without looking ---
  if (BLIND.test(t) || (on = T.describe(t))) return { patch: { describe: true, readAll: true }, says: 'Okay. From now on I tell you what is on the screen, from top to bottom, and read answers to the end. Ask “where am I”, “what’s on my screen”, or “what can I press here”.' };
  if (on === false) return { patch: { describe: false }, says: 'Okay, I describe the screen only when you ask.' };
  return null;
}

/** "Spell that": the word it is about, letter by letter. @param last what he said last */
function spells(text, last = '') {
  const t = flat(text), m = /^(?:how do you spell|spell(?: out)?(?: for me)?|can you spell) (?:the (?:word|name) )?(.+?)(?: (?:for me|again|out))?$/i.exec(t);
  if (!m) return null;
  let word = m[1].replace(/^["“'](.*)["”']$/, '$1');
  if (/^(?:that|it|this|him|her|them|the (?:word|name|last word|address))$/i.test(word)) {
    const quoted = [...last.replace(/\b(?:say|ask)\b.*$/i, '').matchAll(/“([^”]{2,60})”/g)].at(-1)?.[1], names = last.replace(/^\s*\S+/, '').match(/\b\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)*/gu), address = /[\w.+-]+@[\w.-]+\w/.exec(last)?.[0];
    word = address || quoted || names?.at(-1) || (last.trim().split(/\s+/).length <= 4 ? last.replace(/[.!?]+$/, '') : '');
    if (!word) return { none: true };
  }
  if (word.length > 60) return null;
  const NAMED = { '@': 'at', '.': 'dot', '-': 'dash', _: 'underscore', '/': 'slash', "'": 'apostrophe', '’': 'apostrophe', ' ': 'space' };
  const letters = [...word].map((c) => NAMED[c] || (/\p{Lu}/u.test(c) && /\p{Ll}/u.test(word) ? `capital ${c}` : c.toUpperCase()));
  return { word, says: [...word].map((c) => (c === ' ' ? ' ' : c)).join(' ').replace(/ {3}/g, '   '), voice: letters.join(', ') };
}

module.exports = { wish, spells, SIZES, PATIENCE, count };
