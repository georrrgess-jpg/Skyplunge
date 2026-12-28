'use strict';
// Where a speaker names something to do: "go to Image and choose Crop to Selection". Found on the PC in the captions, by
// how people talk in tutorials. It says at which seconds a still is worth taking, and goes to the model as a first
// draft of the steps. It is a draft: machine captions have no capitals and no commas.

const VERB = {
  press: '(?:left[- ])?click(?:ing)?(?: (?:on|onto|over on))?|press(?:ing)?(?: on)?|hit(?:ting)?|tap(?:ping)?(?: on)?|push',
  choose: 'choos(?:e|ing)|select(?:ing)?|pick(?:ing)?',
  menu: 'go(?:ing)?(?: (?:up|down|over|back|in|on|ahead))*(?: (?:to|into|under))|head(?:ing)?(?: (?:up|down|over))* to|navigat(?:e|ing) to|com(?:e|ing)(?: (?:up|down|over))* to|under(?= (?:the )?\\w+(?: menu| tab)?,? (?:choose|select|click|pick|there))',
  open: 'open(?:ing)?(?: up)?',
  right: 'right[- ]?click(?:ing)?(?: on)?',
  double: 'double[- ]?click(?:ing)?(?: on)?',
  set: '(?:set|chang|adjust|rais|lower|increas|decreas|reduc|bump|crank|bring)(?:e|es|ing|ting)?(?: (?:up|down))?|turn(?:ing)? (?:up|down)|drag(?:ging)?(?= (?:the |this |that )?[\\w ]{2,30}(?:slider|handle))',
  type: 'typ(?:e|ing)(?: in)?|enter(?:ing)?|writ(?:e|ing)(?= in\\b)|key in',
  turn: '(?:tick|untick|uncheck|check(?= (?:the |this |on |off )?[\\w ]{2,40}\\b(?:box|option|checkbox))|enable|disable|turn(?:ing)? (?:on|off)|switch(?:ing)? (?:on|off)|toggle)',
  drag: 'drag(?:ging)?|draw(?:ing)?|paint(?:ing)?(?= )|mov(?:e|ing)(?= (?:it|this|the|your))',
  tool: '(?:grab|us(?:e|ing)|get|switch(?:ing)? to|activate)(?= (?:the |your )?(?:\\w+[ -]){0,3}tool\\b)',
};
const ANY = new RegExp(`\\b(?:${Object.entries(VERB).map(([k, v]) => `(?<${k}>${v})`).join('|')})\\b`, 'gi');
const VERBS = new RegExp(`^(?:${Object.values(VERB).join('|')})\\b`, 'i'), KEEP = /^(?!(?:And|Then|So|Now|Okay|I|You|We|It|This|That|But|If|When|Here|There|The)\b)/;
const KEYS = /\b(?:(?:control|ctrl|command|cmd|shift|alt|option|windows)(?:[ +-]+(?:and )?)){1,3}(?:[a-z0-9]|enter|tab|space|delete|escape|plus|minus|f\d{1,2})\b|\b(?:the )?(?:enter|escape|delete|tab|space ?bar|f\d{1,2}|backspace)(?: key)?\b/i;
const STOP = /\s*(?:[,.;:!?]|\b(?:and|then|to(?! (?:selection|fit|layers?|image|contents?|page|canvas|cells?|text|pdf|columns?|rows?|curves?|paths?|objects?|cent(?:er|re)|left|right|front|back|top|bottom|new|grid|guides|black|white)\b)|so|which|that|because|here|there|from|if|when|where|while|until|now|again|or|with|for|as|at|by|it'?s|is|are|this|these|will|we|you|i|he|right|just|on|in|into|up|down|over|okay|ok|like|of (?:your|the)|option|button|menu|tab|panel|dialog|window|icon|tool ?bar|field|box|slider|section|entry|key|called|again)\b)\s*/i;
const LEAD = /^(?:(?:on|the|a|an|your|this|that|its?|my|our|little|small|where it says|one that says|something|called|option|button|menu|named|says|new)\s+)+/i;
const EMPTY = /^(?:it|this|that|here|there|them|one|ok|okay|on|me|your|the|a|see|thing|things|something|everything|anywhere|around|all|you|and|video|link|below|subscribe|like|bell|description|channel|comments?)$/i;
const TALK = /\b(?:subscribe|like button|the bell|description (?:below|down)|link (?:below|in the)|comment(?:s)? (?:below|section)|my (?:channel|website|patreon)|sponsor|last (?:video|week)|let me know)\b/i;
const NOT = /\b(?:don'?t|do not|never|avoid|instead of|without|rather than|no need to|used to|in older versions you)\s+(?:\w+\s+){0,2}$/i;

/** The words with the second each is said at: a cue lasts for all of its words alike. */
function timed(cues) {
  let text = '';
  const at = [];
  for (const c of cues) {
    const list = c.text.split(' '), step = Math.min(0.6, Math.max(0.05, (c.to - c.at) / list.length));
    list.forEach((w, i) => { at.push({ i: text.length, at: c.at + i * step }); text += `${w} `; });
  }
  return { text, when: (i) => { let lo = 0, hi = at.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (at[mid].i <= i) lo = mid; else hi = mid - 1; } return at[lo]?.at ?? 0; } };
}
/** What stands after the verb, up to where the sentence goes on. */
function label(rest) {
  if (/^ok(?:ay)?\b(?! (?:so|now|and|then|here|this))/i.test(rest)) return 'OK';
  let s = rest.replace(LEAD, '').slice(0, 90);
  const quoted = /^["“']([^"”']{2,50})["”']/.exec(s);
  if (quoted) return quoted[1];
  const stop = STOP.exec(s);
  if (stop) s = s.slice(0, stop.index);
  s = s.trim().split(' ').slice(0, 6).join(' ');
  return EMPTY.test(s) || !/\p{L}{2}|\d/u.test(s) ? '' : s;
}
/** @returns [{ at, does, label, value, said }] in the order of the video */
function hintsIn(cues) {
  const { text, when } = timed(cues), out = [];
  let past = 0; // "the rectangle select tool" is one name, and no second thing to do
  for (const m of text.matchAll(ANY)) {
    const does = Object.keys(m.groups).find((k) => m.groups[k]), end = m.index + m[0].length;
    const before = text.slice(Math.max(0, m.index - 40), m.index), rest = text.slice(end).trimStart().slice(0, 130), said = text.slice(Math.max(0, m.index - 30), end + 90);
    if (m.index < past || NOT.test(before) || TALK.test(text.slice(m.index, end + 45))) continue;
    if (does === 'menu' && /^(?:be |do |show |have |make |use |need |talk |cover |learn |see |look |start |want |just |also |try |get |give |take )/i.test(rest) || (does === 'menu' && VERBS.test(rest))) continue; // "I'm going to set"
    if (/\b(?:is|are|was|the|a|this|your) $/i.test(before) && ['set', 'press', 'type', 'drag'].includes(does) && !/ing\b/i.test(m[0])) continue; // "the set of", "a click"
    const keys = ['press', 'type', 'open'].includes(does) || /\b(?:shortcut|use|with)\s*$/i.test(before) ? KEYS.exec(rest.slice(0, 40)) : null;
    if (keys && keys.index < 6) { out.push({ at: when(m.index), does: 'key', label: keys[0], value: '', said }); continue; }
    const name = label(rest);
    if (!name) continue;
    const value = does === 'set' || does === 'type' ? /\b(?:to|at|around|about|of|maybe)\s+(?:about |around |maybe |something like |say )?(-?\d[\d.,]*(?:\s?(?:%|percent|pixels?|px|points?|pt|mm|cm|inch(?:es)?|degrees?|db|decibels|hertz|hz|seconds?|ms|beats))?)/i.exec(rest.slice(0, 90))?.[1] || '' : '';
    out.push({ at: when(m.index), does, label: name, value, said });
    past = text.indexOf(name, end) + name.length;
    // "Go to File, Export As": the way goes on with a comma.
    if (['menu', 'press', 'choose', 'open'].includes(does)) for (let next; (next = /^,? (?:then |and then )?(\p{Lu}[\p{L}\p{N}&-]*(?: \p{Lu}[\p{L}\p{N}&-]*){0,4})(?=[,.;]|$| (?:and|then|to|in|from)\b)/u.exec(text.slice(past))); ) {
      if (!text.slice(past).startsWith(',') || !KEEP.test(next[1])) break;
      out.push({ at: when(past + 2), does: 'choose', label: next[1], value: '', said });
      past += next[0].length;
    }
  }
  return out.filter((h, i) => !i || h.at - out[i - 1].at > 0.2 || h.label !== out[i - 1].label);
}

module.exports = { hintsIn, timed };
