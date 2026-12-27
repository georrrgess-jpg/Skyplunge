'use strict';
// Local disfluencies and self-corrections for clean dictation. A false start by
// itself costs nothing. Only a replacement of something already said is a correction.
const { mended } = require('../mended');

const PAUSE = /(^|[,;:…—]? |[,;:…—])(u+h+|u+m+|e+rm*|h+m+|uhm+)([,.;:!?…—]*)(?=\s|$)/gimu;
const REPEAT = /(?<![\p{L}\p{N}_'’-])((?:i|i['’](?:m|ll|ve|d)|we|we['’](?:re|ll|ve|d)|you|he|she|it|they|there|the|an?|this|these|those|my|your|our|their|to|for|from|with|without|in|on|at|by|of|if|as|so|and|but|or|can|could|would|should|will|do|did|please|let['’]s|what|when|where|why|how)(?: \p{L}+(?:['’]\p{L}+)?){0,5})(?:,? | ?[—–…-] ?|\.{3} )\1(?![\p{L}\p{N}_'’-])/giu;

function pauses(text) {
  return text.replace(PAUSE, (all, gap, word, end, i) => {
    // Initials, a unit like "um", "I like", and "do you know" can all be literal.
    const before = text.slice(Math.max(0, i - 70), i), after = text.slice(i + all.length, i + all.length + 80);
    if (word === word.toUpperCase() || !gap.includes(',') && /\b(?:word|say|type|called|spelled|spell)$/i.test(before)) return all;
    if (word === 'um' && gap === ' ' && !end && /\d$/.test(before) && !/^ (?:no|sorry|actually)\b/i.test(after)) return all;
    if (!before || /[.!?]$/.test(before)) return gap.trim() ? '' : gap;
    if (!after) return /[.!?]$/.test(end) ? end : '';
    if (/[:;]/.test(gap)) return gap.trim();
    // Keep the comma belonging to a greeting, aside, enumeration or next correction.
    if (/(?:^|[.!?] )(?:yes|yeah|(?:no ){0,3}no|well|oh(?: \w+)?|okay|ok|first|second|third|good (?:morning|evening)|(?:hi|hey|dear|hello)(?: [^,.!?]+)?)$/i.test(before)
      && (gap.includes(',') || /^ no\b/i.test(after))) return ',';
    if (gap.includes(',') && /^ (?:no|sorry|actually|wait|make that|i mean|then)\b/i.test(after)) return ',';
    if (gap.includes(',') && !/\b(?:i|i['’]m|we|you|they|he|she|like|know|say|bring|packed|need|want|left|are|is|was|were|have|has|do|did|that|can|could|would|will)$/i.test(before)
      && (/\b(?:sorry|list)$/i.test(before) || /, [^,.!?]+$/.test(before) || /^ (?:\d,[\d,]+|[^,.!?]{1,32})(?:, | (?:or|and) )/i.test(after))) return ',';
    return '';
  }).replace(/(^ *|[.!?] )(?:(?:you know|like|i mean), +){1,4}/gim, '$1')
    .replace(/, (?:like|you know), /gi, ' ');
}

// Preserve hesitation cues until these narrowly delimited false starts have
// been handled. A complete sentence or a name must never disappear here.
function abandoned(text) {
  return text
    .replace(/(?<![\p{L}\p{N}_])(out of|list of|before|after|without|instead of|because of),? (?:um+|uh+|erm+),? \1\b/giu, '$1')
    .replace(/(^|[.!?] )((?:i|we|they|you|he|she)) (?:looked at|thought about|talked about|went to|started to|planned to|wanted to|tried to|were going to|was going to),? (?:um+|uh+|erm+),? (?=\2 \p{L})/giu, '$1')
    .replace(/(^|[.!?] )(?:i|we) (?:was|were) (?:going to|gonna|about to) ask (?:if|whether) (?:you|we|i) (?:can|could|would|should),? (?:actually |wait )?(never mind|forget it) (?=i |we |it |that |they )/gim, '$1$2, ');
}

function starts(text) {
  let t = text
    // Drop an interrupted opening only when the speaker repeats that exact
    // lead in the same clause. Keep the lead if it contains a name or a denial.
    .replace(/(^ *|[.!?] )((?:i|we|they|you) (?:want|need|have|plan|intend|hope|were going|was going) to) *(?:[—–…]|\.{3}) *(?:well|so|um|uh),? +(?=[^.!?\n]{1,96}?\b\2\b)/gimu, '$1')
    .replace(/(?<![\p{L}\p{N}_])(\p{L})-(?=\1\p{L})/giu, '')
    .replace(/(?<![\p{L}\p{N}_])(?!(?:no|not|never)\b)(\p{L}{1,8})[-—–] +(?=\1\p{L})/giu, '');
  // Limit repetitions to short phrases starting with function words. "Had had",
  // "very very", "no no", repeated names and the digits in a code all matter.
  for (let n = 0; n < 3; n++) {
    const next = t.replace(REPEAT, '$1');
    if (next === t) break;
    t = next;
  }
  return t.replace(/(^ *|[.!?] )(?:i|we) (?:was thinking|were thinking|want to|need to|have to|was going to|were going to) *(?:[—–]|\.{3}|…|,? +) *(?=(?:i|we|can|could|would|let['’]s)\b)/gimu, '$1');
}

// First look for two matching ends. In particular, don't replace an unrelated
// earlier number or a person in a previous sentence just because it was capitalized.
const DATE = '\\d{1,2}(?:st|nd|rd|th)?';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const DAYS = '(?:(?:this|next|last) )?(?:' + DAY + '(?: the ' + DATE + ')?|today|tonight|tomorrow|yesterday|weekend|week|month|year|' + MONTH + ' ' + DATE + ')(?: (?:morning|afternoon|evening|night))?';
const DIGIT = '(?:zero|one|two|three|four|five|six|seven|eight|nine)';
const AMOUNT = '(?:[+−-]?[$€£]?\\d+(?:[.,:]\\d+)*(?:%|st|nd|rd|th)?|' + DIGIT + '(?: ' + DIGIT + '){0,14}|ten|eleven|twelve|thirteen|fifteen|eighteen|(?:four|six|seven|nine)teen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -]' + DIGIT + ')?|noon|midnight|(?:half past|quarter (?:past|to)) \\w+)';
const UNIT = '(?: (?:a\\.?m\\.?|p\\.?m\\.?|o[’\']clock|percent|cents?|dollars?|euros?|pounds?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|people|guests?|copies|pages?|miles?|inch(?:es)?|feet|foot|yards?|ounces?|kg|mg|g|mm|cm|km|ml|grams?|lit(?:re|er)s?|cups?))';
const NAME = '(?!(?:I|We|The|He|She|They|You|It|Please|Do|Don|No|Not|But|And|Can|Could|Will|Would)\\b)\\p{Lu}[\\p{L}\\p{M}\'’\\-]*';
function pair(kind, pattern, flags = 'iu') {
  return { kind, end: new RegExp('(?:^|(?<= ))' + pattern + '$', flags), start: new RegExp('^' + pattern + '(?=$|[ ,.!?;])', flags) };
}
const date = pair('date', DAYS + '( at ' + AMOUNT + UNIT + '?)?');
const number = pair('number', AMOUNT + '(' + UNIT + ')?');
// A correction can reverse a trend as well as change the amount. Match
// both complete phrases before trying a replacement of the amount alone.
const trend = pair('trend', '(?:increased|decreased|rose|fell|grew|shrank|dropped|climbed|went up|went down) (?:by|to) ' + AMOUNT + '(' + UNIT + ')?');
const pairs = [
  date, trend, number,
  pair('colour', '(?:black|white|red|orange|yellow|green|blue|purple|pink|brown|gr[ae]y|silver|gold|teal|navy)'),
  pair('direction', '(?:left|right|north|south|east|west)'),
  pair('name', '(?:(?:Dr|Ms|Mr|Mrs|Prof)\\. )?' + NAME + '(?: ' + NAME + '){0,3}', 'u'),
];
const CUE = /([,.…—–;] ?| - | )((?:(?:no|wait|sorry|actually),? ){0,2}(?:i (?:mean|meant)(?: to say)?|make (?:that|it)|or rather|correction|scratch that|strike that|start over|no|sorry|actually|wait))([,.:…—–] ?| - | )(?=\S)/giu;
const RESTART = /^(?:scratch that|strike that|start over)$/i;
const FOLLOW = /^(?:at|on|in|from|to|by|with|for|about|before|after|until|please)\b/i;

function replaceEnd(before, after, match) {
  const [, left, cue, right] = match;
  const breath = left !== ' ', pause = right !== ' ';
  const weak = /^(?:no|sorry|actually|wait|make it)$/i.test(cue);
  const first = (s) => s.toLowerCase().split(/[ '’,.!?]/)[0];
  const same = first(before) === first(after);
  if (RESTART.test(cue)) {
    if (/\b(?:not|never|don['’]t|to|can|will|please|should|would|could)$/i.test(before) && !breath) return null;
    return breath || pause || same ? after : null;
  }
  // Some recognizers omit every comma. A lone "sorry" is usually an
  // apology. Only treat it as an edit with evidence on both sides.
  const sorry = /^sorry$/i.test(cue);
  if (sorry && !pause) {
    const place = /(?:^| )(\p{Lu}[\p{L}’'-]+) \p{Lu}[\p{L}’'-]+$/u.exec(before);
    if (place && after.startsWith(place[1] + ' ') && /^\p{Lu}[\p{L}’'-]+ \p{Lu}[\p{L}’'-]+/u.test(after))
      return before.slice(0, before.lastIndexOf(place[1] + ' ')) + after;
    const direction = /\b(?:north|south|east|west|left|right) (\p{L}+)$/iu.exec(before);
    const change = /^(?:the )?((?:north|south|east|west|left|right) (\p{L}+)\b)/iu.exec(after);
    if (direction && change && first(direction[1]) === first(change[2]))
      return before.slice(0, direction.index) + after.slice(change[0].length - change[1].length);
    if (![date, trend, number].some((slot) => slot.end.test(before) && slot.start.test(after))) return null;
  }
  // "Send the notes to Sam, no sorry, send them to Lee" changes only the
  // recipient. Keep the object, any negation and any later instructions.
  if (/^(?:no,? sorry|no,? i mean|correction|i mean)$/i.test(cue)) {
    const repeat = /^(send|email|forward|give|deliver|mail) (?:it|them|that) to (?=\p{L})/iu.exec(after);
    const to = / to \p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*){0,2}$/u.exec(before);
    if (repeat && to && before.slice(0,to.index).toLowerCase().split(' ').includes(first(repeat[1])))
      return before.slice(0,to.index) + ' to ' + after.slice(repeat[0].length);
  }
  // Without punctuation, "actually" also starts normal sentences. Only
  // treat adjacent full years as a correction, never a standalone date.
  if (/^actually$/i.test(cue) && /\b(?:19|20)\d{2}$/.test(before) && /^(?:19|20)\d{2}(?:[.!?]|$)/.test(after))
    return before.slice(0,-4) + after;
  if (weak && !breath && !sorry && !/^no$/i.test(cue)) return null;
  if (/^actually$/i.test(cue) && left.includes('.') && number.end.test(before)) {
    // "Meet at seven. Actually, eight." is a replacement. Preserve the
    // first fact if the second number belongs to another unit or sentence
    // ("Actually, eight people are coming"). A clock time can gain am/pm.
    const old = number.end.exec(before), next = number.start.exec(after);
    const clock = (unit) => /^ (?:[ap]\.?m\.?|o[’']clock)$/i.test(unit || '');
    const time = clock(old[1]) || /\b(?:at|by|until|from|around|before|after) $/i.test(before.slice(0, old.index));
    if (!next) return null;
    // A final "p.m." can supply the sentence stop itself.
    const tail = after.slice(next[0].length);
    const ended = clock(next[1]) && next[1].endsWith('.') && /^ \p{Lu}/u.test(tail);
    if (!ended && !/^(?:[.!?](?:\s|$)|$)/.test(tail)) return null;
    if (next[1] && next[1].toLowerCase() !== old[1]?.toLowerCase() && !(time && clock(next[1]))) return null;
    if (!pause && !time) return null;
  } else if (weak && left.includes('.') && !pause) return null;
  if (/^no$/i.test(cue) && /^one\b/i.test(after) && !pause) return null;
  if (/^i mean$/i.test(cue) && /^(?:it|what|that|every|something|no)\b/i.test(after)) return null;
  if (/^i mean$/i.test(cue) && /^to /i.test(after) && !/\bto /i.test(before)) return null;
  // Two fragments beginning with "the" need not be whole sentences.
  // Resolve a repeated article/preposition against the last matching slot
  // first. Otherwise "The visit ... the 4th, I mean the 5th" loses the visit.
  const repeated = /^(to|in|on|at|for|from|with|by|the|my|our|your|a|an) /i.exec(after);
  const slot = repeated ? before.toLowerCase().lastIndexOf(' ' + repeated[0].toLowerCase()) : -1;
  if ((breath || !weak) && same && slot < 0 && /^[^ ]+ /.test(after)) {
    if (repeated && !/^([a-z]+) \S+(?: (?:one|ones))?$/i.test(before)) return null;
    // Two clauses that happen to start with "I" don't make an apology a correction.
    if (/^sorry$/i.test(cue) && /^(?:i|we|he|she|they)\b/i.test(before) && first(before.split(' ')[1] || '') !== first(after.split(' ')[1] || '')) return null;
    return after;
  }
  if (breath && /^(?:can|could|would|should|will) (?:we|you)$/i.test(before) && /^(?:can|could|would|should|will) (?:we|you) /i.test(after)) return after;
  if (/^(?:no,? wait|correction|no,? i mean)$/i.test(cue) && /^(?:don['’]t|do not|let['’]s|please|i|we)\b/i.test(after)) return after;

  // "to Ray, no, to Kay", "the south gate, I mean the north gate".
  const restart = slot >= 0 && (breath || !weak) && /^[^,.!?]{1,40}$/.test(before.slice(slot)) ? slot + 1 : -1;
  const replacement = restart === -1 ? after : after.slice(repeated[0].length);
  // Unknown units and count nouns need no dictionary when spoken twice.
  const noun = / (\p{L}+)$/u.exec(before);
  if (noun && number.end.test(before.slice(0, noun.index))) {
    const count = number.start.exec(replacement);
    if (count && !count[1] && first(replacement.slice(count[0].length).trimStart()) === noun[1].toLowerCase()) {
      const old = number.end.exec(before.slice(0, noun.index));
      return before.slice(0, old.index) + replacement;
    }
  }
  for (const { kind, start, end } of pairs) {
    const old = end.exec(before);
    if (!old) continue;
    if (restart !== -1 && old.index !== restart + repeated[0].length) continue;
    // "Monday, no, not Monday, Wednesday" is explicit only when all three
    // phrases are of the same kind and the rejected word is repeated exactly.
    const rejected = 'not ' + old[0] + ', ';
    const value = /^no$/i.test(cue) && replacement.toLowerCase().startsWith(rejected.toLowerCase()) ? replacement.slice(rejected.length) : replacement;
    const next = start.exec(value);
    if (!next) continue;
    if (kind === 'name') {
      if (date.end.test(before) || date.start.test(value) || /^(?:No|Not|Never|Yes|Okay)\b/i.test(next[0])) continue;
      if (!breath && !pause && !/\b(?:to|for|from|in|at|with|by|call|email|text|ask|tell|meet|visit|invite) \S+$/i.test(before)) continue;
    }
    let rest = value.slice(next[0].length);
    if (kind === 'name' && weak && (left.includes('.') || /^ (?:is|was|can|says?|told|will|would|has|does|did)\b/i.test(rest))) return null;
    let at = old.index;
    if (kind === 'name' && !at && /^(?:call|tell|email|ask|send|meet|invite|text|contact|notify|ping|visit|remind) /i.test(old[0])) at = old[0].indexOf(' ') + 1;
    const time = /^ (?:in the |this )?(?:morning|afternoon|evening|night)\b/i.test(rest);
    const keep = old[1] && !next[1] && !time && (!rest || /^[,.!?]/.test(rest) || FOLLOW.test(rest.trimStart())) ? old[1] : '';
    const currency = kind === 'number' && /^[$€£]/.test(old[0]) && /^\d/.test(next[0]) ? old[0][0] : '';
    if (keep.endsWith('.') && rest.startsWith('.')) rest = rest.slice(1);
    return before.slice(0, at) + currency + next[0] + keep + (rest.startsWith(', ') && FOLLOW.test(rest.slice(2)) ? rest.slice(1) : rest);
  }
  if (restart !== -1 && !/\b(?:no|not|never|without)\b|n['’]t\b|\d/i.test(before.slice(restart))) return before.slice(0, restart) + after;
  // A lowercase recognizer offers no capital-letter clue for a person's name.
  if ((!weak || breath && pause) && /\b(?:to|with|call|email|ask|tell|text|invite|meet) \p{Ll}+$/iu.test(before)
    && /^\p{Ll}+(?:$|[.!?]$| (?:at|by|for|on|tomorrow|today)\b)/u.test(after) && !/^(?:not|never|no|yes|please|thanks)\b/i.test(after)) {
    return before.slice(0, before.lastIndexOf(' ') + 1) + after;
  }
  // Existing speech rules can find a more distant slot, e.g. "Jo on Monday,
  // I mean Tim." The sentence stop belongs after Monday, not after Tim.
  if (!weak && before.length < 300 && after.length < 500 && !/[!?]/.test(before)) {
    const end = after.search(/[.!?](?: |$)/);
    const part = end < 0 ? after : after.slice(0, end);
    const said = before + ', ' + cue + ', ' + part, fixed = mended(said);
    if (fixed !== said) return fixed + after.slice(part.length);
  }
  return null;
}

function corrections(text) {
  let t = text, correction = false;
  for (let n = 0, from = 0; n < 30; n++) {
    CUE.lastIndex = from;
    const m = CUE.exec(t);
    if (!m) break;
    // An ordinary "make it" can be followed immediately by a real correction.
    from = CUE.lastIndex - m[3].length;
    if (!m.index) continue;
    const all = t.slice(0, m.index).trimEnd(), after = t.slice(CUE.lastIndex);
    let dot = all.lastIndexOf('. ');
    while (dot >= 0 && /\b(?:dr|mr|ms|mrs|prof)$/i.test(all.slice(0, dot))) dot = all.lastIndexOf('. ', dot - 1);
    const at = Math.max(dot, all.lastIndexOf('! '), all.lastIndexOf('? '), all.lastIndexOf('\n')) + 1;
    const before = all.slice(at).trimStart();
    if (!before || /[!?]$/.test(before)) continue;
    const fixed = replaceEnd(before, after, m);
    if (fixed == null) continue;
    const prefix = all.slice(0, all.length - before.length);
    t = prefix + fixed;
    from = prefix.length;
    correction = true;
  }
  return { text: t, correction };
}

const BREAK = /(?<!\b(?:a|the|this|that|my|our|your|each|every|another|of))(?:^|,? )(?:new|next) (paragraph|line)[,.]? +(?!of\b)/gi;

function speech(raw, field) {
  const input = raw.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
  let correction = false;
  // Never clean a quoted word, address or literal code as a hesitation.
  const text = input.split(/("[^"\n]*"|“[^”\n]*”|`[^`\n]*`|(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]+@[\w.-]+)/giu).map((piece, i) => {
    if (i % 2) return piece;
    // Dropping a hesitation can leave two spaces between the sentence
    // stop and the correction cue. Keep that punctuation visible to CUE.
    const result = corrections(starts(pauses(abandoned(piece)).replace(/ +/g, ' ')));
    correction ||= result.correction;
    if (field === 'search' || field === 'comment') return result.text;
    return result.text.replace(BREAK, (_, unit) => unit.toLowerCase() === 'line' ? '\n' : '\n\n');
  }).join('').replace(/ +([,.;:!?])/g, '$1').replace(/ +/g, ' ').trim();
  return { text: /^[,.;:!?\s…]+$/.test(text) ? '' : text, correction };
}

module.exports = { speech };
