'use strict';
// Which pieces of a wish have left nothing at all in what was done: "17 at night and 21 in the day", and 21 was never put in. It
// goes by the deeds alone and not by what Bob says about them. That is no proof, as "make it louder" may have been a key, so
// nobody is held up for it: it only decides that the work gets a second look, and what that looks at first.
const { telling } = require('./goal');
const { VERBS } = require('./asked');

const PIECES = /\s*(?:[,;]|\.\s|\b(?:and then|as well as|and|but|then|plus)\b)\s*/i;
// Nothing to do, nothing to see, or only the reason for it.
const QUIET = /^(?:please\s+)?(?:keep|leave|don'?t|do not|not|never|without|no|only|just|if|unless|when|because|since|so|as (?:i|he|she|they|we|it|you|the|my|soon|long|well)|they|it|he|she|that|this|which|who|i|we|you|thanks?|tell|show|explain|say|give|read|check|look|see|let|make sure|find|search|look|compare|play|open|go|draft|write|describe|count|pick up|sometime|maybe|later|after|before|or)\b/i;
const VERB = new RegExp(`^(?:please )?(?:${VERBS})\\b`, 'i');
const COUNT = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const numbers = (s) => [...(s.match(/\d+/g) || []), ...(s.toLowerCase().match(/[a-z]+/g) || []).map((w) => COUNT.indexOf(w)).filter((n) => n > 1).map(String)];

const WRITES = new Set(['write', 'type', 'paste', 'live', 'doc', 'mail']);
const DOES = new Set(['press', 'click', 'key', 'menu']);
/**
 * "Archive the three mails", and "Archive" was pressed once. Only for the plainest case: the button is called as they said it, and
 * not several were marked before, which one press may well take together.
 */
function tooFew(text, trail) {
  for (const m of text.matchAll(/\b([a-z]{4,}) (?:all |the |my |these |those |all the |all my )?(two|three|four|five|six|\d{1,2})\b(?! ?(?:%|percent|degrees|minutes|hours|days|weeks|months|years|times|of|or|to|pm|am|o'clock)\b)/gi)) {
    const verb = m[1].toLowerCase(), wants = COUNT.indexOf(m[2].toLowerCase()) > 0 ? COUNT.indexOf(m[2].toLowerCase()) : Number(m[2]);
    const lines = (trail.entries || []).map((e) => [e.op, e.line.toLowerCase()]), times = lines.filter(([op, l]) => DOES.has(op) && new RegExp(`^(?:press|click(?: \\d+){0,2}) ${verb}\\b`).test(l)).length;
    const marked = lines.some(([op, l]) => /ctrl\+a|shift\+|select all|: on$|drag/.test(l) || op === 'set');
    if (times && times < wants && wants <= 12 && !marked) return m[0];
  }
  return '';
}

// What he asked, waited for or planned is not done yet.
const TALKS = new Set(['confirm', 'ask', 'say', 'note', 'plan', 'step', 'expect', 'until', 'if', 'unless', 'end', 'done', 'look', 'wait']);
/** What was done, without the words of the commands themselves: a "set" is no trace of "set the text size". */
const deeds = (trail) => (trail.entries ? trail.entries.filter((e) => !TALKS.has(e.op)).map((e) => e.line.replace(/^\S+ ?/, '')).join('\n') : trail.text()).toLowerCase();

/**
 * What people call one thing and a button or a key another: "accept the cookies" is “Allow all”, "close the popup" is “No thanks”.
 * Such a deed is the trace of one piece and not of two.
 */
const OTHERWISE = [
  [/^(?:tick|check|accept|agree to|confirm) (?:the |that |this )?(?:check ?)?(?:box|terms|conditions|agreement)\b/i, /\b(?:agree|accept|terms|i have read|consent|i confirm)\b|: on$/],
  [/^(?:accept|allow|ok|agree to) (?:the |all |their )*cookies\b/i, /\b(?:allow|accept|agree|got it|ok)\b/],
  [/^(?:close|dismiss|shut|get rid of|click away) (?:the |that |this |any )?(?:annoying )?(?:pop-?ups?|banner|advert|ad|dialog|notice|message|window|settings|tab|it)\b/i, /\b(?:no,? thanks|not now|close|dismiss|maybe later|skip|later|got it|cancel|alt\+f4|ctrl\+w|esc(?:ape)?)\b/],
  [/^(?:add|insert|start|make|begin) (?:a |an |one )?(?:new|empty|blank|another|one more)(?: (?:line|one|row|paragraph))?\b/i, /^(?:(?:shift|ctrl)\+)?enter$/],
  [/^(?:delete|remove|clear|erase) /i, /^(?:(?:ctrl|shift)\+)*(?:delete|del|backspace)$/],
  [/^copy\b/i, /^ctrl\+(?:c|insert)$/], [/^paste\b/i, /^ctrl\+v$/], [/^save\b/i, /^ctrl\+(?:shift\+)?s$/], [/^(?:undo|take back)\b/i, /^ctrl\+z$/],
  [/^(?:select|mark|highlight) (?:everything|all|the whole)\b/i, /^ctrl\+a$/], [/^(?:zoom|make it (?:bigger|smaller))\b/i, /^ctrl\+(?:plus|minus|\+|-|=|0)$/],
  [/^(?:mute|unmute|silence)\b/i, /^(?:m|volumemute)$/], [/^(?:pause|stop|resume|play) /i, /^(?:space|k|playpause)$/], [/^(?:refresh|reload)\b/i, /^(?:f5|ctrl\+r)$/],
  [/^(?:make|go|put|set) .{0,20}full ?screen\b/i, /^(?:f|f11)$/], [/^go back\b/i, /^(?:alt\+left|browserback)$/], [/^print\b/i, /^ctrl\+p$/],
  [/^(?:move|drag|pan|shift) /i, /^\d+ \d+(?: |$)/], // what is left of a drag once its first place is off
];
const PLACE = /^(?:click |press )?\d+ \d+ \|? ?/; // where it was clicked says nothing
function otherwise(list, trail) {
  const left = (trail.entries || []).filter((e) => !TALKS.has(e.op)).map((e) => e.line.replace(/^\S+ ?/, '').replace(PLACE, '').trim().toLowerCase()), found = new Set();
  for (const s of list) {
    const known = OTHERWISE.find(([said]) => said.test(s)), i = known ? left.findIndex((l) => known[1].test(l)) : -1;
    if (i >= 0) found.add(s), left.splice(i, 1);
  }
  return found;
}

/** @param trail see routines.js  @returns the pieces, at most three */
function traceless(request, trail) {
  const text = String(request || '').replace(/[‘’]/g, "'"), did = deeds(trail);
  // Of a letter or a report the parts are in what was written, and seldom in their words. See fit.js for that.
  if (!text || text.length > 600 || !did || (trail.entries || []).some((e) => WRITES.has(e.op) && e.line.length > 200)) return [];
  const few = tooFew(text, trail), list = text.split(PIECES).map((s) => s.trim()).filter(Boolean);
  if (list.length < 2 || list.length > 12) return few ? [few] : [];
  const seen = new Set(telling(did)), figures = new Set(numbers(did)), whole = did.replace(/[^\p{L}\p{N}]+/gu, ' ');
  const there = (w) => seen.has(w) || (w.length > 4 && whole.includes(w));
  // “Tess Crane from my contacts”: where it is says nothing about whether she had her turn.
  const core = (s) => { const c = s.replace(/ (?:for|from|in|on|at|to|of) (?:my|the|our) \S+(?: \S+){0,2}$/i, ''); return telling(c).length ? c : s; };
  const shows = (s) => numbers(s).some((n) => figures.has(n)) || telling(core(s)).some(there);
  // “A vegetarian meal for my train”, and all that was done was to press “Next: meals”: one common word is no trace of it yet.
  const faint = (s) => { const own = telling(core(s).replace(VERB, '').replace(/^(?:please )?(?:pick|choose|take|tap|hit|grab)\b/i, '').replace(/\b(?:mode|one|ones|button|option|setting|theme|view)\b/gi, ' ')); return !numbers(s).length && own.length === 2 && own.filter(there).length === 1; };
  const done = otherwise(list, trail);
  if (!list.some(shows) && !done.size) return few ? [few] : []; // what was done does not speak in their words at all
  return [...(few ? [few] : []), ...list.filter((s) => !done.has(s) && (telling(s).length || numbers(s).length) && !QUIET.test(s) && (!shows(s) || faint(s)))].slice(0, 3);
}

module.exports = { traceless };
