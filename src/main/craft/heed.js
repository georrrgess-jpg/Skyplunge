'use strict';
// What the PC can see for the maker before he begins, as he overlooks it: on which weekday a date falls, that figures which are to be
// one whole do not come to a hundred, and that a wished look is somebody else's brand. It goes into his brief, see ../parts/craft.js.
//
//   dates(text, now)      ['“13 June” is, when it is still ahead, Saturday 13 June 2026']
//   likened(text)         whether it is to look like something that is known already, which may be a brand
//   whole(wish, given)    { sum, line, tell }, when shares in what they gave cannot make one pie, or null
//   heed({ request, all, given, now })  the lines for the brief
const facts = require('../critic/facts');

const MONTH = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], ANY = MONTH.map((m) => `${m}|${m.slice(0, 3)}\\.?`).join('|').replace('|may\\.?', '').replace('sep\\.?', 'sept?\\.?');
const DATE = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${ANY})|(${ANY}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:.]|(?: ?%| ?(?:am|pm)\\b)))\\b(?:,? (\\d{4})\\b)?`, 'gi');
const PAST = /\b(?:born|died|since|founded|opened|signed|began|started|was|were|history|back (?:in|on)|last)\b[^.;\n]{0,40}$/i;
const say = (d) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function dates(text, now = new Date()) {
  const out = new Map(), t = facts.spelt(text), from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const m of t.matchAll(DATE)) {
    const day = Number(m[1] || m[4]), month = MONTH.findIndex((x) => x.startsWith((m[2] || m[3]).toLowerCase().slice(0, 3))), year = Number(m[5]) || 0;
    if (m[3] === 'may' && !/\b(?:on|from|until|till|by|for|of) $/i.test(t.slice(0, m.index))) continue; // "we may 12 of us come"
    // A day long ago has its weekday, too, but nobody has asked for it.
    if (!day || day > 31 || (!year && PAST.test(t.slice(0, m.index))) || (year && new Date(year, month, day) < from)) continue;
    let d = new Date(year || from.getFullYear(), month, day);
    if (!year && d < from) d = new Date(from.getFullYear() + 1, month, day);
    if (d.getMonth() === month) out.set(`${d}`, `“${m[0].trim()}”${year ? '' : ', when it is still ahead,'} is ${say(d)}`);
  }
  return [...out.values()].slice(0, 6);
}

// "Like the green one with the mermaid", "basically that, but", "in the style of Apple", "a Nike-style logo". Of what is their own it may take all.
const LIKE = /\b(?:like|similar to|the same as|same as|in the style of|inspired by|based on|a copy of|reminds? (?:you |me |people )?of)\s+(?:the (?:one|ones|logo|look|style|design|cover|ads?|packaging|colou?rs|font|poster|website|menu)\b|(?:the |that |those )(?!(?:last|first|second|third|other|previous|old|new|same|next) )(?:[\w-]+ )?(?:one|logo|look|brand|company|chain|cafes?|cafés?|shops?)\b|(?!(?:I|Mum|Dad|Mom|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|Easter)\b)\p{Lu}[\p{L}&’']+)/u;
const KNOW = /\byou know (?:the|that|those) (?:[\w-]+ ){0,3}?(?:ones?|logos?|brands?|shops?|chains?|company|cafes?|cafés?)\b|\b(?:basically|pretty much|more or less|exactly|just) (?:that|the same)\b|\bknock[- ]?off\b|\bparody of\b/i, STYLE = /\b\p{Lu}[\p{L}&]+(?: style|-(?:style|like|ish|inspired|esque))\b/u;
const OWN = /\b(?:like|same as|similar to|based on|inspired by)\s+(?:my|our|his|her|their|this|last|before|it|us|ours|mine|version)\b/i, NATION = /\b(?:Italian|French|German|Spanish|English|British|American|Japanese|Chinese|Greek|Dutch|Swiss|Mexican|Indian|Turkish|Bauhaus|Victorian|Gothic|Roman|Art[- ]Deco|Art[- ]Nouveau|Western|Nordic|Scandinavian|Polaroid|Jane|Retro|Vintage)[- ]?(?:style|like|ish|inspired)\b/;
function likened(text) {
  const t = String(text).replace(NATION, '');
  return LIKE.test(t) || KNOW.test(t) || STYLE.test(t) || (/\b(?:think of|remind(?:s|ed)? (?:people |them |you )?of) (?:it|them|that)\b/i.test(t) && !OWN.test(t));
}
const BRAND = 'They liken it to something that is there already. If that is a brand, a logo or a character of somebody else: take up its mood, such as the kind of badge, how bold or how calm it is, and never its name, logo, figure, lettering, slogan or its own colours together. Draw a figure of your own, so that nobody takes one for the other, and say that in half a sentence in the done line. If it is no brand, or their own, forget this.';

const PIE = /\b(?:pie|pies|do(?:ugh)?nut|ring) ?(?:charts?|diagrams?|graphs?)?\b/i, NO_PIE = /\b(?:no|not an?|without an?|instead of an?|rather than an?) (?:pie|pies|do(?:ugh)?nut)\b|\bCorrected since:|\bno pie\b/i, MEAL = /\b(?:apple|cherry|meat|pumpkin|lemon|pot|shepherd['’]?s|mince|pecan) pies?\b|\b(?:bake|eat|recipe|slices? of) (?:\w+ ){0,2}pies?\b/i;
const pie = (wish) => PIE.test(wish) && !NO_PIE.test(wish) && !MEAL.test(wish);
/** The percentages that stand in one piece of what they gave: one note, one paragraph. Those of a long paper are not of one whole. */
function shares(given) {
  const all = [...String(given).matchAll(/(?<![\d.,+±−-])(\d{1,3}(?:[.,]\d+)?)\s?(?:%|per ?cent\b)(?! (?:more|less|higher|lower|off|up|down|growth|discount|vat|tax)\b)/gi)].map((m) => Number(m[1].replace(',', '.'))).filter((n) => n > 0 && n < 100);
  // The title of a note is its first line, so it may stand there twice.
  const often = new Map();
  for (const n of all) often.set(n, (often.get(n) || 0) + 1);
  const times = all.length ? Math.min(...often.values()) : 1, sum = all.reduce((a, n) => a + n, 0) / times;
  return { count: all.length / times, sum: Math.round(sum * 10) / 10 };
}
function whole(wish, given) {
  if (!pie(wish)) return null;
  const { count, sum } = shares(given);
  if (count < 3 || (sum > 98.4 && sum < 101.6)) return null;
  return sum > 100
    ? { sum, line: `The shares in what they gave come to ${sum} percent, so they are no parts of one whole and no pie can be drawn of them. Show them as bars beside each other, longest first, every figure as it was given and none stretched to a hundred; do not print a reason for it as a fact. Say it in the done line.`, tell: `Those shares come to ${sum} percent, more than one whole, so I drew bars and no pie. If one of them is different, tell me.` }
    : { sum, line: `The shares in what they gave come to only ${sum} percent. Leave the rest of the pie as a pale part “not given”, and stretch nothing to a hundred. Say it in the done line.`, tell: `Those shares come to only ${sum} percent, so the rest of the pie is marked as not given.` };
}

/** @param request what was said now  @param all with what was asked for before, when this is a change  @param given what they have on it, such as a note */
function heed({ request = '', all = request, given = '', now = new Date() }) {
  const days = /\(The right date is [^)]+\)/.test(all) ? [] : dates(all, now), wrong = facts.weekdays(all, { now }).filter(() => days.length)[0], sum = whole(all, given);
  return [days.length && `Looked up in the calendar: ${days.join('; ')}.${wrong ? ` They said ${wrong.said}: leave the weekday out, and say in the done line that the two do not go together.` : ' Write no other weekday beside it, and if the day cannot be meant, such as a school day on a Sunday, say so in the done line.'}`, sum?.line, likened(all) && BRAND].filter(Boolean);
}
module.exports = { heed, dates, likened, whole, pie };
