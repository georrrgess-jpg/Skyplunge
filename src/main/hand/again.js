'use strict';
// "And hotels there", "the same for Madrid", "only Chrome", "one more", "20 percent": half a sentence, whose other half
// is what they said just before. Written out in full, it is a wish that Bob already knows how to do. Nothing is done
// here, and whoever asks makes sure that the full sentence is understood.
const { plain, ordered } = require('./words');

const WHERE = /^(.*?)\s+(to|in|near|at|for|from|around|about|of|with)\s+((?:the |my )?[^\s].*)$/i;
const SITE = { google: 'google', youtube: 'youtube', amazon: 'amazon', maps: 'maps' };
// "Guitar lessons", "pasta recipes": what is looked for stands before the sort of thing it is.
const KIND = /^(?!.*\b(?:in|at|to|from|near)\b)[^\s].* (tutorials?|recipes?|reviews?|lessons?|songs?|music|trailers?|courses?|tips|ideas|instructions|prices?|jobs|images|videos)$/i;
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** "twenty five" → 25, and 0 when it is no number. */
const numbers = (said) => {
  const [a, b] = said.toLowerCase().split(/[ -]/), one = ONES.indexOf(a);
  return b === undefined ? TENS[a] || Math.max(0, one) : TENS[a] && ONES.indexOf(b) > 0 && ONES.indexOf(b) < 10 ? TENS[a] + ONES.indexOf(b) : 0;
};
const name = (s) => s.trim().replace(/^(?:the same |same )?(?:for|to|in|near) /i, '');

/**
 * @param last what is on hand from the sentence just before: { kind: 'search', query, where } | { kind: 'volume', level, up } | { kind: 'window', name, side } |
 *   { kind: 'picture' } | { kind: 'file', asked } | { kind: 'event', name } | { kind: 'switch', what, on }, or null
 *   { kind: 'open', from: the program that was in front }; { kind: 'timer', ms } a timer that was just set
 * @param answered { kind, text } the question he has just answered himself, or null
 * @param set the reminder or alarm that was made or moved just before: { title, hour: 0-23, minute }, or null
 * @param program (name) → whether that is a program or a site: "and Word" opens it
 * @returns sentences to try, best first
 */
function again(text, { last = null, answered = null, set = null, program = () => false } = {}) {
  const t = plain(text), s = t.replace(/^(?:(?:no|nope|oh|wait|actually|sorry)[\s,.]+)+/i, ''), out = [];
  if (!t || t.length > 90) return out;
  let m, total, part;
  if (answered?.kind === 'sum') {
    // The question once more with another number in it, never the answer taken further: "20 percent" after "15 percent of 240".
    const was = answered.text.replace(/[.!?]+$/, ''), sum = /(\d[\d,.]*) ?(?:%|percent) (of|off) (\D{0,2}\d[\d,.]*)/i.exec(was);
    if (sum) {
      m = /^(?:and |what about |make (?:it|that) |i meant? )*(\d[\d.]*) ?(?:%|percent)(?: instead)?$/i.exec(s);
      if (m) out.push(`what is ${m[1]} percent ${sum[2]} ${sum[3]}`);
      m = /^(?:and |what about |make (?:it|that) )*(?:of|off|from) (\D{0,2}\d[\d,.]*)$/i.exec(s);
      if (m) out.push(`what is ${sum[1]} percent ${sum[2]} ${m[1]}`);
    }
    // "And twenty?", after so many percent of something: as many of the same. Of any other sum it would be a guess.
    m = sum && /^(?:and|what about|how about|or) ([a-z]+(?:[ -][a-z]+)?|\d[\d.]*)$/i.exec(s);
    const n = m && (/^\d/.test(m[1]) ? Number(m[1]) : numbers(m[1]));
    if (n > 0) out.push(`what is ${n} percent ${sum[2]} ${sum[3]}`);
    // "Add that to it": what came out, and what it was taken from
    m = sum && /^(add|subtract|take) (?:that|it|this) (?:to|from|off|away from) (?:it|that|the (?:total|bill|price|amount|whole))$/i.exec(s), total = sum?.[3].replace(/[^\d.]/g, ''), part = String(answered.answer || '').match(/-?\d[\d,]*(?:\.\d+)?/)?.[0].replace(/,/g, '');
    if (m && total && part && sum[2].toLowerCase() === 'of') out.push(`what is ${total} ${/^add/i.test(m[1]) ? 'plus' : 'minus'} ${part}`);
    return out;
  }
  // "Skip that, I'm sleeping in", "cancel it, we're eating out": the reason is for him to hear, and not part of the wish.
  m = /^((?:[\p{L}']+ ){1,3}(?:it|that|this|them|one)(?: (?:again|now|off|one))?)[,;.] ?(?:i'm|i am|i've|i have|i'll|i don't|i won't|we're|we've|we'll|we don't|because|since|it's (?:too|not|been)|there's) .+$/iu.exec(s);
  if (m) out.push(m[1].replace(/^skip (?:it|that|this)$/i, 'cancel that'));
  if (/^what (?:did|have) i (?:ask|tell|asked|told)(?: you)?(?: you)? to remind me (?:of|about)$|^what (?:are you|will you|should you be) (?:reminding|remind) me (?:of|about)$/i.test(s)) out.push('what are my reminders', 'show my reminders');
  if (set) {
    // "Push that to half past", with the hour that it has. By itself "half past" would be of the hour that it is now.
    m = /^(.{2,40}? (?:to|at|for)|make (?:it|that)|at|for|better|rather|no) (half|quarter|a quarter|five|ten|twenty) (past|to)(?: instead| then| please| actually| rather)*$/i.exec(s);
    const bare = !m && /^(half|quarter|a quarter|five|ten|twenty) (past|to)(?:,? (?:instead|then|please|actually|rather|sorry|i mean|i meant))*$/i.exec(s); // "half past, actually"
    if (bare) m = [bare[0], 'make it', bare[1], bare[2]];
    const less = m && /to/i.test(m[3]), many = m && { half: 30, five: 5, ten: 10, twenty: 20 }[m[2].toLowerCase()] || 15;
    // The one next to what it was: from ten to five, "twenty to" is twenty to five. As far from both, "to" comes before the hour and "past" behind it.
    const was = set.hour * 60 + (set.minute || 0), past = less ? 60 - many : many, far = (h) => Math.abs(h * 60 + past - was) + (less ? h : -h) / 100;
    const at = [set.hour - 1, set.hour, set.hour + 1].sort((x, y) => far(x) - far(y))[0], hour = (at + 24) % 24;
    if (m && !(less && many === 30)) out.push(`${/^(?:at|for|better|rather|no|make (?:it|that))$/i.test(m[1]) ? 'make it' : m[1].replace(/ (?:at|for)$/i, ' to')} ${hour % 12 || 12}:${String(past).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`);
    // "And on Monday too": one more of the same
    m = /^(?:and |also |plus )+(?:add )?((?:on |at |next |every )?.{2,30}?) (?:too|as well|also)$/i.exec(t);
    if (/^(?:and |oh )?(?:every|each) .{3,30}$|^(?:daily|weekly|every ?day)$/i.test(s)) out.push(`make it ${s.replace(/^(?:and|oh) /i, '').replace(/ (?:please|then|instead)$/i, '')}`);
    if (m && when(m[1])) out.push(`remind me ${m[1]}${/\bat \d/.test(m[1]) ? '' : ` at ${set.hour % 12 || 12}:${String(set.minute || 0).padStart(2, '0')} ${set.hour < 12 ? 'am' : 'pm'}`} to ${set.title}`);
  }
  if (!last) return out;
  if (last.kind === 'search') {
    const q = last.query, w = WHERE.exec(q), at = SITE[last.where] || 'google', go = (what) => (at === 'google' || at === 'maps' ? `google ${what}` : `search ${at} for ${what}`);
    m = /^(?:and |also |now )*(?:what about |how about )?(?:some |any )?(.{3,40}?) (?:there|around there|nearby|near there|for (?:it|that))(?: too| as well)?$/i.exec(s);
    if (m && w && !/^(?:is|are|do|put|go|look|open|click|stay|get|over|what|how|who|why)\b/i.test(m[1]) && !ordered(m[1])) out.push(go(`${m[1]} in ${w[3]}`));
    // "What about hotels", after flights to somewhere: one or two plain words, which are no place of their own
    const what = !m && w && /^(?:and |ok(?:ay)? )?(?:what|how) about (\p{Ll}[\p{L}-]*s|\p{Ll}[\p{L}-]+ \p{Ll}[\p{L}-]*s)$/u.exec(s);
    if (what && !/^(?:the|this|these|those|his|her|its|yours|ours|us|others)\b/i.test(what[1])) out.push(go(`${what[1]} in ${w[3]}`));
    m = /^(?:and |now |do |then )*(?:the same|same(?: thing| search)?|that)(?: again)?(?:,? but)? (?:for|with|in|to) (.{2,40})$/i.exec(s) || (w && /^(?:and |what about |how about )+(?:for |to |in )?(\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?)$/u.exec(s));
    // "Now for rye bread", "try rye bread instead": another thing of the same sort takes its place, as far as that sort can be told
    const other = !m && (/^(?:and |now |then |ok(?:ay)? )*(?:for|try|look (?:for|up)|find|search(?: for)?) (.{2,40}?)(?: instead| now| too| as well)?$/i.exec(s) || /^(.{2,40}?) instead$/i.exec(s));
    if (other && (/^\W*(?:and|now|then|ok(?:ay)?)\b/i.test(text) || /(?:instead|too|as well)$/i.test(s)) && !/\b(?:pictures?|images?|photos?|videos?|clips?|show|open|it|that|them|this|here)\b/i.test(other[1])) {
      const kind = KIND.exec(q), what = other[1].replace(/^(?:some |the )/i, '');
      out.push(go(kind && !new RegExp(`\\b${kind[1]}\\b`, 'i').test(what) ? `${what} ${kind[1]}` : what));
    }
    const place = m && !w && /^\p{Lu}/u.test(name(m[1])) && /^(.*\S) \p{Lu}[\p{L}'-]+$/u.exec(q); // "weather radar Ottawa", and then Montreal
    if (m && !program(name(m[1]))) out.push(go(place ? `${place[1]} ${name(m[1])}` : w ? `${w[1]} ${w[2]} ${name(m[1])}` : KIND.test(q) ? `${name(m[1])} ${KIND.exec(q)[1]}` : `${q} ${name(m[1])}`));
    if (/^(?:and |just |now )*(?:show me |i want |give me |only |as |the )*(?:pictures?|images?|photos?)(?: (?:of (?:it|that|them)|instead|only|please|then))*$/i.test(s)) out.push(`search for pictures of ${q}`);
    if (/^(?:and |just |now )*(?:show me |i want |give me |only |as |the )*(?:videos?|clips?)(?: (?:of (?:it|that|them)|instead|only|about (?:it|that)))*$/i.test(s)) out.push(`search youtube for ${q}`);
  }
  if (last.kind === 'volume') {
    m = /^(?:just |only )?(?:a (?:tiny |little )?(?:touch|tad|bit|little|hair|smidge|notch)|slightly|even|some|a (?:tiny|wee) bit) ?(more|louder|higher|up|less|softer|quieter|lower|down)$/i.exec(s) || /^(?:even )?(more|louder|less|softer|quieter)(?: still| please| than (?:that|this))?$/i.exec(s);
    if (m) out.push(/^(?:less|softer|quieter|lower|down)$/i.test(m[1]) !== (/^(?:more|less)$/i.test(m[1]) && last.up === false) ? 'volume down' : 'volume up');
    m = /^(?:only|just) (?:for |in |on )?([\p{L}\d][\p{L}\d .+-]{1,24})$/iu.exec(s) || /^(?:only|just) (?:the )?([\p{L}\d .+-]{2,24}?)(?:'s)? (?:volume|sound)$/iu.exec(s);
    if (m && Number.isFinite(last.level)) out.push(`set the volume of ${m[1]} to ${last.level}`);
    if (last.before >= 0 && /^(?:like|as|back to (?:what|how)|the way) (?:it was )?(?:before|it was)$|^(?:put|turn|set) it back(?: (?:to )?(?:how|where|what) it was)?$/i.test(s)) out.push(`set the volume to ${last.before}`);
  }
  if (last.kind === 'timer') {
    // "Double it" is the time that was just set, before it is the size of its card.
    const by = { double: 2, triple: 3, halve: 0.5 }[/^(double|halve|triple)(?: (?:it|that|the time|the timer))$/i.exec(s)?.[1].toLowerCase()], secs = by && last.ms && Math.round((last.ms * by) / 1000);
    if (secs) out.push(`set the timer to ${[[Math.floor(secs / 3600), 'hour'], [Math.floor(secs / 60) % 60, 'minute'], [secs % 60, 'second']].filter(([n]) => n).map(([n, unit]) => `${n} ${unit}${n > 1 ? 's' : ''}`).join(' and ')}`);
    // "And one for the eggs, six minutes", "another one for the rice, ten minutes"
    m = /^(?:(?:and|also|plus|then) )*(?:(?:start|set|make|add|give me|i need) )?(?:(?:another|a second|one more|a new) (?:one|timer)|another(?= for)|one) (.+)$/i.exec(s);
    const long = m && /(?:^|[\s,])((?:for )?(?:(?:an?|half an|[a-z]+(?:[ -][a-z]+)?(?: and a half)?|\d+(?:\.\d+)?) )(?:seconds?|secs?|minutes?|mins?|hours?))\b/i.exec(m[1]), what = long && `${m[1].slice(0, long.index)} ${m[1].slice(long.index + long[0].length)}`.replace(/[\s,]+/g, ' ').trim().replace(/^for /i, '');
    if (long && what) out.push(`set another timer for ${long[1].trim().replace(/^for /i, '')} for ${what}`);
    // "And one for the soup, 25": a bare number is minutes, as they are with timers
    const count = m && !long && /^(?:for )?((?!\d).{2,30}?)(?:[,:]| -|,? (?:for|at|of|is|needs|takes)) ?(?:about |say )?(\d{1,3}|[a-z]+(?:[ -][a-z]+)?)$/i.exec(m[1]), min = count && (/^\d/.test(count[2]) ? Number(count[2]) : numbers(count[2]));
    if (min > 0) out.push(`set another timer for ${min} minute${min === 1 ? '' : 's'} for ${count[1].replace(/^for /i, '')}`);
  }
  if (last.kind === 'open' && last.from && /^(?:(?:take|bring) me |go |switch |get )?back(?: again| there|(?: to)? (?:where|what) i was(?: (?:at|doing|on|before))*)?$/i.test(s)) out.push(`switch to ${last.from}`);
  if (last.kind === 'window') {
    const other = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[last.side];
    m = other && (/^(?:and |now |then |put |with )*(.{2,30}?) (?:on|to|next to) (?:the other (?:side|half)|it|that)$/i.exec(s) || /^(?:and |now |then )*(.{2,30}?) (?:beside|next to) (?:it|that)$/i.exec(s));
    if (m) out.push(`put ${m[1].replace(/^(?:put|move|have) /i, '')} on the ${other}`);
  }
  if (last.kind === 'picture' && /^(?:and |just )*(?:one more|another(?: one)?|again|once more|do (?:it|that) again|one more time|take another(?: one)?)$/i.test(s)) out.push('take a screenshot');
  if (last.kind === 'file') {
    // "Open that file", "show me the document", of the one just found
    if (/^(?:please )?(?:open|show me|show|bring up|pull up|let me see) (?:that|this|the)(?: (?:file|one|document|pdf|picture|photo|sheet|spreadsheet|presentation))(?: (?:then|now|please|up))*$/i.test(s)) out.push('open it');
    m = /^(?:the |my )?([\p{L}\d][\p{L}\d' -]{1,40}?) (?:one|file|document|pdf)(?: instead)?$/iu.exec(s) || /^(?:i meant?|i mean|not that one,?)(?: the| my)? ([\p{L}\d' -]{2,40}?)(?: one)?$/iu.exec(s);
    if (m && !/^(?:first|second|third|fourth|last|other|new|newer|newest|old|older|oldest|latest|right|wrong|next|previous|same|that|this|which)$/i.test(m[1]) && !ordered(m[1])) out.push(`${last.asked === 'open' ? 'open' : 'find'} my ${m[1]}`, `${last.asked === 'open' ? 'open' : 'find'} my ${m[1]} document`);
  }
  if (last.kind === 'event') {
    m = /^remind me (?:about (?:it|that) )?((?:.{1,24}?) (?:before|after))(?: (?:it|that|then|it starts))?$/i.exec(s);
    if (m) out.push(`remind me ${m[1]} the ${last.name}`);
  }
  if (last.kind === 'switch') {
    m = /^(?:turn (?:it|that) |switch (?:it|that) |put (?:it|that) |and |now )*(?:back )?(on|off)(?: again| then| back)*$/i.exec(s);
    if (m) out.push(`turn ${m[1].toLowerCase()} the ${last.what}`);
    if (/^(?:turn|switch|put) (?:it|that) back$/i.test(s)) out.push(`turn ${last.on ? 'off' : 'on'} the ${last.what}`);
    m = /^is (?:it|that) (?:really )?(on|off)(?: now| again| already| yet)*$/i.exec(s);
    if (m) out.push(`is the ${last.what} on`);
  }
  return out;
}

/** Whether this is a day or a time and nothing else. */
const when = (s) => /^(?:on |next |every )?(?:mon|tues|wednes|thurs|fri|satur|sun)days?(?: (?:morning|afternoon|evening|night))?(?: at \d[\d:]*(?: ?[ap]m)?)?$|^at \d[\d:]*(?: ?[ap]m)?$|^(?:tomorrow|tonight)$/i.test(s.trim());

/** What a thing done at once leaves on hand. @param steps from the session's 'instant' @returns { kind, name, … } or null */
function instantly(steps, before = null) {
  const search = steps.find((x) => x.query), volume = steps.find((x) => x.kind === 'volume' || /^volume(?:up|down)$/.test(x.combo || '')), at = steps.find((x) => /^win\+(?:left|right|up|down)$/.test(x.combo || '')), shot = steps.find((x) => x.kind === 'screenshot');
  if (search) return { kind: 'search', name: search.query, query: search.query, where: search.where || 'google' };
  if (volume) return { kind: 'volume', name: 'volume', level: volume.kind === 'volume' ? volume.level : NaN, up: volume.combo ? volume.combo === 'volumeup' : (volume.was ?? before?.level) >= 0 && volume.level < (volume.was ?? before?.level) ? false : true, before: volume.was ?? (before?.level >= 0 ? before.level : -1) };
  if (at) return { kind: 'window', name: steps.find((x) => x.kind === 'focus')?.name || 'window', side: at.combo.slice(4).replace('up', 'top').replace('down', 'bottom') };
  if (shot) return { kind: 'picture', name: 'screenshot', file: shot.file };
  return null;
}

/** "Turn off the wifi": what was switched, and which way. */
function switched(text) {
  const m = /^(?:please |can you |could you )*(?:turn|switch) (on|off) (?:the |my )?(wi-?fi|bluetooth|night light|dark mode|airplane mode|hotspot|touchpad|do not disturb)\b/i.exec(plain(text)) || /^(?:please )?(?:turn|switch) (?:the |my )?(wi-?fi|bluetooth|night light|dark mode|airplane mode|hotspot|touchpad|do not disturb) (on|off)\b/i.exec(plain(text));
  if (!m) return null;
  const on = /^on$/i.test(m[1]) || /^on$/i.test(m[2]), what = /^o(?:n|ff)$/i.test(m[1]) ? m[2] : m[1];
  return { kind: 'switch', name: what, what: what.toLowerCase(), on };
}

module.exports = { again, instantly, switched };
