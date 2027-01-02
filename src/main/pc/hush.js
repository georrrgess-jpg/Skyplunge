'use strict';
// "Don't disturb me until six", "no notifications for an hour": told apart from "be quiet", which is about this moment, and
// from "turn on do not disturb", which is for good. Here stands what such a sentence wants and until when.

const { readWhen, readSpan, nextAfter } = require('../tasks/when');

const MOST = 16 * 3600e3, LEAST = 60e3;
const ME = '(?:me|us)', THE = '(?:all )?(?:(?:my|the|any) )?', POPS = '(?:notifications?|messages?|pop-?ups?|alerts?|interruptions?|pings?|banners?|sounds?|noises?)(?: (?:and|or) (?:notifications?|messages?|pop-?ups?|alerts?|calls?|interruptions?))?', DND = "(?:do not disturb|don't disturb|dnd|focus assist|quiet hours|quiet mode)";
const WIND = new RegExp(`^(?:${[
  `(?:do not|don't|nobody|no one|please don't) (?:disturb|interrupt|bother) ${ME}`, `(?:i )?(?:do not|don't) (?:want|wish) to be (?:disturbed|interrupted|bothered)`, `(?:do not|don't) let (?:anything|anyone|windows|the (?:pc|computer)) (?:disturb|interrupt|bother) ${ME}`,
  '(?:be|stay|keep|go) (?:quiet|silent|still)', `no (?:more )?${POPS}`, `(?:silence|mute|block|pause|hold|hide|stop|turn off|switch off) ${THE}${POPS}`, `(?:turn|switch) ${THE}${POPS} off`, `i (?:do not|don't) want (?:any |to (?:see|hear|get) (?:any )?)?${POPS}`,
  `(?:(?:turn|switch) on |put on |activate |start |set )?${DND}(?: (?:on|mode))?`, `(?:turn|switch|put) ${DND} on`, `(?:i (?:need|want)|give ${ME}|let's have) (?:some |a bit of |a little |complete |total )?(?:peace(?: and quiet)?|quiet|silence)`, '(?:please )?leave me (?:alone|in peace)', 'focus (?:mode|time)', 'shut up', 'quiet(?: please)?', 'silence', 'peace and quiet',
].join('|')})$`, 'i');
const TALK = /^(?:(?:stop|quit) talking(?: to me)?|(?:do not|don't) (?:talk|speak|say anything)(?: to me)?|mute yourself|just write|not a word|no talking)$/i;
/** Why they want it. It stands before or behind, and changes nothing. */
const WHY = /^(?:(?:hey |ok(?:ay)? )?bob|nothing(?: else)?(?: at all)?|(?:and )?(?:not|nothing) (?:even )?(?:from )?you(?: either)?|(?:that goes for )?you too|okay|so|and|please|now|from now(?: on)?|starting now|i (?:really |have to |need to |want to |must |'ll )?(?:have to |need to |want to )?(?:focus|concentrate|work|study|read|write|sleep|nap|rest|think|finish)(?: (?:now|this|that|it|something|on \w+(?: \w+)?|my \w+))?|i'm (?:in (?:a|the) (?:meeting|call|lesson|exam)|on (?:a|the) (?:call|phone)|working|studying|reading|recording|writing|teaching|presenting|in class))$/i;
const OVER = new RegExp(`^(?:(?:bob|okay|ok|thanks|thank you),? )*(?:(?:turn|switch) (?:off )?${DND}(?: off)?|${DND} off|end (?:the )?(?:quiet(?: time)?|${DND})|(?:you (?:can|may) )?(?:disturb|interrupt) me again|you (?:can|may) (?:talk|speak|disturb me|make noise)(?: to me)? again|(?:quiet (?:time )?is|i'm) (?:over|done|finished)(?: early)?|(?:turn |switch )?(?:the |my )?notifications? (?:back )?on(?: again)?|turn (?:the |my )?notifications? back on|no need to be quiet(?: any ?more)?)$`, 'i');
const LEFT = /^(?:(?:how long|until when|till when) (?:are you|will you be|is it|do i have|have i got) (?:still )?(?:quiet|silent|not disturbing me|undisturbed)|(?:are you|is it) still quiet|is do not disturb (?:still )?on)$/i;

const clean = (s) => String(s || '').trim().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.!?,\s]+$/, '');
const TIME = [
  [/\b(?:until|till?|'til|up to)\s+(?:about |around )?(.{1,70}?)(?=$|[,.;]| please\b| so\b| because\b| and\b)/i, 'at'],
  [/\b(?:(?:for|during|over|within) (?:the next |the coming |about |another )*|the next )(.{2,70}?)(?=$|[,.;]| please\b| so\b| because\b| and\b)/i, 'span'],
];

const trim = (s) => s.trim().replace(/^(?:(?:bob|please|okay|so|and|can you|could you|now)[ ,]+)+|(?:,? (?:please|bob|now|for me))+$/gi, '').trim();
/** What is left without the time: the wishes in it, or null when one of them is about something else. */
function saysOf(rest) {
  const out = [];
  for (const part of rest.split(/[,.;]/).map(trim).filter(Boolean)) {
    for (const s of WIND.test(part) ? [part] : part.split(/ (?:and|so|because) /).map(trim)) {
      if (!s || WHY.test(s)) continue;
      if (!WIND.test(s) && !TALK.test(s)) return null;
      out.push(s);
    }
  }
  return out;
}

/** @returns { until, talk } (talk: only he is to be silent, and with everything he says), { over: true }, { left: true } or null */
function wanted(text, { now = Date.now(), h24 = false, on = false } = {}) {
  const t = clean(text);
  if (!t || t.length > 120) return null;
  if (on && OVER.test(t)) return { over: true };
  if (on && LEFT.test(t)) return { left: true };
  for (const [re, kind] of TIME) {
    const m = re.exec(t);
    if (!m) continue;
    // "Until 5:30 no notifications": the time may end anywhere in what follows.
    for (let words = m[1].trim().split(' '); words.length; words.pop()) {
      const time = words.join(' '), until = kind === 'at' ? at(time, now, h24) : now + ((readSpan(time) || readSpan(`one ${time}`))?.ms || NaN);
      if (!(until - now >= LEAST && until - now <= MOST)) continue;
      const end = m.index + m[0].lastIndexOf(m[1]) + time.length, says = saysOf(`${t.slice(0, m.index)},${t.slice(end)}`);
      if (says?.length) return { until, talk: says.every((s) => TALK.test(s)) };
    }
  }
  return null;
}
function at(said, now, h24) {
  const got = readWhen(said.trim(), { now, h24 });
  return got.when && ['at', 'once'].includes(got.when.type) ? nextAfter(got.when, now) : NaN;
}

module.exports = { wanted };
