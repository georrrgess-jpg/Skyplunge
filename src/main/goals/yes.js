'use strict';
// The answer to the question that Bob has just put about a goal. “Yes” and “no” the session hears for all of him; here are the
// words of the question itself (“begin”, “try again”, “good enough”), a yes in several words, and a no with something behind it,
// which is no “no” but the change that they want. Pure.
//
//   heard(kind, text) → null | { is: 'yes' | 'no' | 'self' | 'again' } | { is: 'more', yes, rest }
//       kind: begin, again, take, press, resume, limit, day, redo, end, sure, batch   which question it was, see tell.js
//       self: “I look myself” to a step that has not worked;  again: “no, try again” to one that is only half there
//       more: “yes, but on the 10th”, “no, look for the prices”: rest is what they want to have changed
//   changedMind(text) → the text without the words of somebody who corrects himself, or '' when there were none
const straight = (s) => String(s ?? '').replace(/[‘’`´]/g, "'").replace(/[“”„«»"]/g, '').replace(/\s+/g, ' ').trim();

const YES = /^(?:yes|yeah|yep|yup|yea|sure(?: thing)?|ok(?:ay)?|of course|certainly|absolutely|definitely|all ?right|right|fine|great|perfect|good|lovely|wonderful|excellent|nice|cool|why not|go ahead|go for it|do (?:it|that|so)|let's do (?:it|that)|(?:that|it)(?:'s| is|'d be| would be| sounds| looks)(?: really| very| just)? (?:lovely|great|nice|good|fine|perfect|wonderful|kind|ok(?:ay)?|right|helpful)|(?:sounds|looks) (?:good|great|fine|perfect|right|like a plan)|i(?:'d| would) (?:like|love) (?:that|it|you to)|(?:it|that) is|(?:i|we|they|please) do|(?:they|we) are|by all means|with pleasure|i agree|agreed|if you (?:like|want|can|would)|you can|you may|both|all of (?:it|them))(?=$|[\s,.!;:?])/i;
const SOFT = /^(?:oh|ah|well|please|thanks|thank you(?: very much)?|bob|then|now|so|just|hey|for me|right away|straight away|and|already)(?=$|[\s,.!;:?])/i;
const NO = /^(?:no|nope|nah|no thanks|no thank you|not (?:now|yet|today|right now|really|at the moment|this time)|later|maybe later|perhaps later|another time|some other time|don't|do not|(?:i'd |i would )?rather not|leave it|never ?mind|not necessary|no need|i'd rather wait|wait|not so fast)$/i;
const AGAIN = "(?:please )?(?:(?:try|do|look|have a look|have another look|check|search)(?: (?:it|that|this|them|those|for it))?(?: once)? ?(?:again|more|once more|one more time|anew)|again|once (?:more|again)|one more (?:time|try|go)|another (?:try|go|time)|retry|redo (?:it|that|them)|have another (?:try|go|look)|give it another (?:try|go))";
const ON = '(?:go on|carry on|continue|keep going|go ahead|resume|on you go|more|a bit more|spend it|use it)(?: (?:with (?:it|that|them)|then))?';
/** What says yes to each question in its own words, and to one that offers a second way, that way. */
const WORDS = {
  begin: { yes: "(?:(?:you can |please |let's |let us )?(?:begin|start|go|get going|get started|get to work|kick off)(?: (?:it|with it|with that|the plan|on it|right away|now|the work))?|off (?:we|you) go|make it so|on with it)" },
  again: { yes: AGAIN, self: "(?:i(?:'ll| will| can| want to|'d rather| would rather|'d like to)? ?(?:rather )?(?:look|do|try|check|find|see|search|take care of|handle)(?: (?:it|that|this|for it|them|out|up|into it))*(?: (?:myself|on my own|then|up myself))?|let me (?:look|do|try|check|see|find)(?: (?:it|that|out|up|for it))*(?: myself)?|(?:i do it|me|myself|by myself|on my own|leave (?:it|that) to me))" },
  take: { yes: "(?:(?:it|that|this)(?:'s| is|'ll| will)? ?(?:be )?|(?:they|those)(?:'re| are)? )?(?:good enough|fine|enough|ok(?:ay)?|good|all right|do(?:es)?(?: it)?)(?: (?:for me|for now|like (?:that|this)|as (?:it|that) is|the way it is|then))*|(?:take|keep|leave|use) (?:it|that|them)(?: (?:like (?:that|this)|as (?:it|that) is|the way it is))?", again: AGAIN },
  press: { yes: "(?:do (?:it|that|them)|now|open (?:it|the program)|go on|start(?: (?:it|now))?|go)" },
  resume: { yes: `(?:${ON}|${AGAIN}|start (?:it )?again)` },
  limit: { yes: `(?:${ON}|spend (?:more|that|it)|raise (?:it|the limit))` },
  day: { yes: '(?:(?:go by|use|take|plan (?:for|by)) (?:that|it|the (?:new|calendar)(?: one| day)?|the calendar)|the (?:new|calendar) (?:one|day))' },
  redo: { yes: `(?:${AGAIN}|do (?:them|those|these|it all|all of (?:it|them)))` },
  end: { yes: "(?:(?:put|file|tidy|clear) (?:it|that) away|away with it|(?:it's|we're|that's) (?:over|done|finished)|close it)" },
  sure: { yes: "(?:that(?:'s| is)? (?:one|it|right)|that one|right|exactly|correct)" },
  batch: { yes: '(?:take (?:it|that|them|both|all)|go with (?:it|that|them|both|all))' },
};
for (const w of Object.values(WORDS)) for (const k of Object.keys(w)) w[k] = new RegExp(`^${w[k]}(?=$|[\\s,.!;:?])`, 'i');

const FILLER = /^(?:no(?=[\s]*(?:$|[,.!;:-])|\s+(?:wait|sorry|actually|the \d|make it|it's|i mean|i meant|not|hang|hold|we|it is|on the))|nope|wait(?: a (?:second|moment|minute))?|hang on|hold on|sorry|oh(?: no)?|actually|i mean(?:t)?(?: to say)?|(?:i(?:'ve| have)? )?changed my mind|on second thoughts?|hm+|one moment|yes|yeah|yep|sure|ok(?:ay)?|fine|good|great|but|rather|well|then|and)(?:[\s,.!;:-]+|$)/i;
const CORRECTS = /^(?:no|nope|wait|hang|hold|sorry|oh no|actually|i mean|i(?:'ve| have)? changed|changed|on second|but|rather)/i;
function unfilled(text) {
  let t = straight(text), corrects = false;
  for (let m; (m = FILLER.exec(t)) && m[0].length < t.length; t = t.slice(m[0].length)) corrects ||= CORRECTS.test(m[0]);
  return { rest: t, corrects };
}
const changedMind = (text) => { const { rest, corrects } = unfilled(text); return corrects ? rest : ''; };

function heard(kind, text) {
  const words = WORDS[kind] || {}, all = straight(text).replace(/[\s.!?]+$/, '');
  let t = all, yes = false, said = false, plain = false;
  const cut = (m) => { t = t.slice(m[0].length).replace(/^[\s,.!;:?-]+/, ''); };
  for (let m; t; ) {
    const own = words.yes?.exec(t), any = YES.exec(t); // “go ahead” is longer than “go”
    if ((m = own && (!any || own[0].length >= any[0].length) ? own : any)) { yes = true; said ||= m === own; plain ||= /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?)$/i.test(m[0]) || /^\s*,/.test(t.slice(m[0].length)); }
    else if (!(m = SOFT.exec(t))) break;
    cut(m);
  }
  if (!t) return yes || /^(?:please|thanks|thank you)/i.test(all) ? { is: 'yes', own: said } : null;
  const no = /^(?:no|nope|nah)\b[\s,.!;:-]*/i.exec(t), rest = no ? t.slice(no[0].length) : t, whole = (re) => { const m = re?.exec(rest.replace(/^(?:please|thanks|but|just|then) /i, '')); return !!m && !rest.replace(/^(?:please|thanks|but|just|then) /i, '').slice(m[0].length).replace(/^[\s,.!]*(?:please|thanks|thank you|then|bob)?$/i, ''); };
  if (!yes && NO.test(t.replace(/[\s,]+(?:please|thanks|thank you|bob)$/i, ''))) return { is: 'no' };
  if (whole(words.self)) return { is: 'self' };
  if (whole(words.again) && (no || !yes)) return { is: 'again' };
  if (!yes && no && /^(?:thanks|thank you|not (?:now|yet|today)|later|maybe later|leave it|don't|i don't (?:want|think so)|i don't)(?: (?:that|to|it))?$/i.test(rest)) return { is: 'no' };
  if ((plain || no) && rest) { const more = unfilled(rest).rest; return { is: 'more', yes: yes && !no, rest: more }; }
  return null;
}

module.exports = { heard, changedMind, unfilled };
