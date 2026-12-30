'use strict';
// Whether somebody has only stopped for a breath: "remind me to call Mom when", "a table for". How long
// it pays to wait for the rest, and what is said while thinking and is meant for nobody.
const { linear } = require('./linear');

const SURE_MS = 2400; // nothing could end like that, so an answer now would be to half a sentence
const LIKELY_MS = 1300; // more is likely to come. Whoever was done loses little

const plain = (text) => String(text).trim().replace(/[‘’]/g, "'").replace(/^(?:hey |hi |ok |okay )?bob\b[,.!]*\s*/i, '');

// No sentence ends with these, whatever sign has been put behind them.
const NEVER = /\b(?:the|a|an|my|your|our|their|to|and|or|(?:and|but|so) then|with|into|for|of|from|about|called|named|um|uh|because|although|unless|whether|between|every|except|than|(?:saying|says|said)(?: that)?|at|onto|towards?|during|via|per|plus|minus|divided by|multiplied by|which is|that is|there is|there are|if (?:i|you|we|they|he|she|it)|(?:tell|remind|ask|show|give|send|let) (?:him|her|them|us|me|(?!like\b|for\b|is\b|it\b|all\b)\p{L}{3,}) (?:that|if|whether|to)|happens if|(?:i|you|we|they|he|she|it)(?:'ll| will| would|'d| should| could| can| must) (?:like|need|want|be)|i'm looking|(?:i|we|you|they) (?:need|want|like|have) to|looking for|(?:i'm|we're|you're|they're|he's|she's|it's)|how much (?:is|are|does)|(?:for|in|at|with|from|about) (?:the|my|a) (?:best|new|first|last|next|same|old|biggest|cheapest)|(?:a|another) (?:new|different))$/iu;
// These end only a sentence of a kind of its own: "what is it for", "who are you with", "where to".
const TAIL = /\b(?:to|for|with|of|from|about|at|into|than|like|every|then|so)$/i;
const ASKS = /^(?:and |so |but |then |now )?(?:what|who|whom|which|where|how|when|why|since|is|are|was|were|do|does|did|has|have|can you tell me what|something|nothing|anything|someone|things?|places?|the (?:one|thing|person)s?)\b/i;
const CLAUSE = /\b(?:what|who|whom|where|which|how|that|nothing|something|anything|nowhere|somewhere|idea|one|ones|place|thing|things|way|reason) (?:\p{L}+(?:'\p{L}*)? ){0,7}(?:to|for|with|of|from|about|at|into|like)$/iu;
// Begun, and nothing after it. As a whole sentence they say nothing at all.
const BEGUN = /^(?:(?:so|and|but|also|then|now|okay|ok|well|please|actually|basically|anyway|alright|oh|um|uh|like|yeah),? ?)*(?:(?:no,? )?(?:i|we) (?:need|want|think|guess|mean|meant|was wondering(?: if)?|wonder(?: if)?|wanted|wish|have|got|would like|'d like|just want|just need)|i'(?:d like|m looking)|(?:can|could|would|will) you(?: please| just| maybe| perhaps| possibly| quickly| also)?|if|because|when|while|before|after|which|whose|how (?:do i|do you (?:spell|say|pronounce|write)|many|much|long|far|often|about|can i|does|did|would)|what (?:about|if|is|are|do|does|did|kind of|time is|time is it in)|what's|where (?:is|are|do|can i)|where's|who (?:is|was)|when (?:is|does|do|will)|why (?:is|does|do|are)|is (?:it|there|the)|are there|do you know(?: if| what| how| when| where| who| why)?|do you have|my (?:[a-z']+ ){1,3}is|the (?:code|password|pin|number|address|name|title|subject|answer|problem|question|reason|plan) is|the one with|one more thing|let's|let me|make sure(?: that)?|it's|there's|remind me(?: in)?|please|i was (?:thinking|going)|(?:i(?:'d| would) like to|i want to) know(?: how| what| when| where| who| why| if)?|make the \w+)$/i;
const LACKS = /^(?:(?:what|who|where)(?:'s| is| are| was) the|(?:look up|find|check|show me|get) the) \p{L}+ (?:of|in|for|at|between)$|\b(?:take|have|need|supposed|able|going|want|used|like|has|had|wants) to$|^(?:please |can you )?(?:find|get|show|book|buy|open|look for|search for|give)\b.* the \p{L}{2,}est$/iu;
const LEADS = /^(?!(?:(?:okay|ok|well|alright|now|please|oh|so),? ?)+$)(?:(?:so|and|but|also|then|now|okay|ok|well|please|actually|basically|anyway|alright|oh|um|uh),? ?)+$/i;
// An order whose object is missing.
const BARE = /^(?:please |can you |could you |now |and |then |just |actually )*(?:open|close|search|google|type|write|go|switch|take|tell|send|like|so|call|create|make|draw|find|add|move|copy|rename|email|text|message|change|replace|translate|summari[sz]e|compare|look up|find me|get me|give me|tell me about|show me the|turn|set|schedule|book|order|buy|remind|download|put|bring|save as|reply|reply to|(?:make|call|name|save|rename) (?:it|this|that)(?: as)?|(?:set|turn|change|move|raise|lower) (?:the |my )?(?:volume|brightness|font(?: size)?|sound|timer|alarm)(?: up| down)?(?: to| at| by)?|set (?:a|an|the) (?:timer|alarm)(?: for| at)?|i need|i want)$/i;
// A number that something ought to be counted by: "set a timer for ten". "Twenty five" is one number, in two words.
const UNIT = 'one|two|three|four|five|six|seven|eight|nine', TENS = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
const NUMBER = `(?:\\d+|(?:${TENS})(?:[ -](?:${UNIT}))?|${UNIT}|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|a hundred)`;
const COUNTS = new RegExp(`^(?:please |can you )?(?:(?:set|start|give me|put) (?:a |an |the |another )?(?:timer|countdown) (?:for|to)|remind me .*\\bin|snooze(?: it)? for|wait(?: for)?) ${NUMBER}$`, 'i');
const SUMS = new RegExp(`^(?:what(?:'s| is) |how much is |calculate |and )?${NUMBER} (?:plus|minus|times|x|divided by|multiplied by|percent of|over)$`, 'i');
// The place, the day or what is to be told is still missing: "how many days until", "tell John I".
const HALF = /^how (?:many|much|long|far)\b.*\b(?:until|till|from (?:\p{L}+ ){1,3}to)$|\b(?:tell|remind|text|message|email) (?:\p{L}+ ){1,2}(?:i|we|he|she|they)$/iu;
const LOOSE_END = /\b(?:when|where|if|that|which|who|saying|as|by|on|in|under|over|near|around|until|before|after|without|while|but|(?:show|tell) me)$/i;
const TOLD = /^(?:please |can you |could you )?(?:remind|play|show|give|get|buy|read|tell|ask|text|email|message|write|send|schedule|book|set|find|look|search|make|create|open|copy|translate|divide|use|add|put|move|draw|reply)\b.*\b(?:when|where|if|that|which|who|as|by|under|over|near|around|until|before|after|without|while|but|the \p{L}+ (?:i|you|we|he|she|they)|that (?:i|you|we|he|she|they)|(?:i|we|he|she|they)(?:'ll| will| would| want| need))$/iu;
const NOT_OPEN = /\b(?:tell|told|know|show|ask|say|see) (?:me |him |her |them |us )?(?:when|where|why|how|who|that|which|if)$|\b(?:turn|switch|log|sign|come|hold|stand|zoom|fill|get|go|carry|move|put|bring|think|look|hand|start|stay|keep|do|did|close|take) (?:\p{L}+ ){0,3}(?:on|in|over|by|around|under|after|before)$|\b(?:like|do|not|is|about|on|in|of|from|to|by|into|over|with|for|as|at|after|before|and|undo|send|save|open|read|write|type|close|summari[sz]e|say|than|change|copy|translate|call|find|explain) (?:that|this)$|^(?:please )?\p{L}+ (?:that|this)$|^\p{L}+ (?:it |that |this |them |me )?(?:on|in|over|by|around|under|after|before)$|\b(?:had|have|was|were|did|been|done|said|like|as) (?:\p{L}+ ){0,2}before$|^as if$/iu;

/** @returns how many milliseconds to wait for the rest of it, 0 when it is a sentence */
function restAfter(text) {
  const t = plain(text), stop = /\.\s*$/.test(t) && !/\.\.\.\s*$/.test(t);
  if (!t || /[?!]\s*$/.test(t)) return 0;
  const s = t.replace(/[\s,.…:;–-]+$/, '').replace(/\s+/g, ' ');
  const asked = s.replace(/^(?:(?:wait|so|um+|uh+|yo|hey|ok(?:ay)?|and|but|oh|well|no)[\s,]+)+(?=\S)/i, ''); // "wait, which website are you on"
  if (/^open \p{L}+ if i$/iu.test(s)) return 0; // that is how Spotify is written down
  if (LEADS.test(s) || BEGUN.test(s) || SUMS.test(s) || HALF.test(s) || (LACKS.test(s) && !/^(?:if|as|when|whenever) (?:i|you|we|they) \w+ to$/i.test(s))) return SURE_MS;
  if (NEVER.test(s) && !(TAIL.test(s) && (ASKS.test(s) || CLAUSE.test(s)))) return SURE_MS;
  if (BARE.test(s)) return LIKELY_MS;
  if (TOLD.test(s) && !NOT_OPEN.test(s)) return SURE_MS;
  if (COUNTS.test(s)) return LIKELY_MS;
  // A full stop was put there because it sounded like the end.
  return !stop && LOOSE_END.test(s) && !NOT_OPEN.test(s) && !(ASKS.test(asked) || CLAUSE.test(asked)) ? LIKELY_MS : 0;
}

/** "Hmm", "um, let me think", "hold on, let me check": said while thinking. Nobody has to answer. */
const HUMS = linear(/^(?:(?:u+[hm]+|h+m+|m+h*m*|e+r+m*|ah+|oh+|so|well|okay|ok|wait|hold on|hang on|one (?:sec|second|moment)|just a (?:sec|second|moment|minute)|give me a (?:sec|second|moment|minute)|let me (?:think|see|check|look|have a look)(?: about (?:it|that|this))?|let's see|what was it(?: again)?|how do i (?:say|put) (?:it|this|that)|where was i|what else|i'm thinking|still thinking)[\s,.…!?-]*)+$/i);
const ONLY_HUMS = linear(/^(?:(?:u+[hm]+|h+m+|e+r+m*)[\s,.…!?-]*)+$/i);
const NEEDS_WORD = linear(/^(?:(?:so|well|okay|ok|wait|hold on|hang on|oh+|ah+|mhm+|mm-?hm+)[\s,.…!?-]*)+$/i); // these alone may be an answer, or about what he does
/** @param busy while he works, "hold on, let me see" may be about that */
const hums = (text, busy = false) => (busy ? ONLY_HUMS : HUMS).test(plain(text)) && !NEEDS_WORD.test(plain(text));

module.exports = { restAfter, hums, SURE_MS, LIKELY_MS };
