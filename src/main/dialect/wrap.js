'use strict';
// What people put before and after a request where they live: "ta-ra", "howzit", "abeg", "sharp sharp", "eh", "lah". It says
// hello or thank you or nothing at all, and never what is to be done. Only a word that stands by itself goes, never the thing asked for.
const { understood } = require('../later');
const { unwrapped } = require('../plainer');

// “Skip this son” is a song that was heard wrong, and nobody who is spoken to.
const CALL = "(?:love|luv|my luvver|me luvver|lover|mate|pal|duck|me duck|hen|pet|petal|chuck|lad|lass|boss|chief|guv|guvnor|big man|man|fam|bruv|blud|cuz|cuzzie|bro|bru|boet|boetie|bra|dawg|homie|(?<!\\b(?:this|that|the|next) )son|sunshine|sir|ma'am|madam|yaar|bhai|na|machan|oga|sis|girl|child|honey|hun|sugar|darlin['’]?|butt|boyo|big fella|lads|folks|y'all|there|buddy|bud|partner|bob)";
const FRONT = [
  // a word that is only a beginning
  `(?:right(?:o|y|ie|yo)?(?: you are| so| then)?|reet|aye|yebo|ja|yeah,? nah|nah,? yeah|yeah|yep|yup|ta-ra|tara|ta(?!-)|cheers|cheerio|sweet(?: as)?|lekker|shot|sharp(?:,? sharp)?|eish|ag(?: (?:no|man|shame|no man))?|shame|howzit|aweh|sho|no (?:worries|wuckas|wuckers|drama|dramas|stress|bother)|she['’]?ll be right|good on ya|fair enough|good as gold|chur|kia ora|g['’]?day|how(?:'s| is) it goin[g']?|how do|how do you do|ay up|eyup|ey up|wotcha|oi oi|och|och aye|wheesht|whisht|jings|crikey|blimey|y['’]?all|gosh|strewth|bugger(?: it| me)?|bollocks|crap|damn(?: it)?|dang(?: it)?|shoot|flippin['’]? (?:eck|heck|hell)|bloody hell|oh dear|oh my days|bless (?:your|yer|his) heart|well i never|well|word|bet|aight(?:,? bet)?|ight|say less|what['’]?s good|wassup|sup|yo|alright(?: then)?|tidy|lush|grand(?: so)?|sound|deadly|class|savage|abeg|oya|sha|ehen|acha|accha|arre|arrey|chalo|theek hai|okay okay|now now|just now|listen up|look here|hey up|come on now|for (?:goodness|heaven['’]?s|pete['’]?s|crying out loud) ?(?:sake)?|give it a (?:burl|go|whirl|lash)|haud on|hold up|hang about|hang on|hold on)(?:,? ${CALL})?(?=[\\s,.!-])`,
  // a whole little phrase, of which nothing is to be done
  "(?:please |kindly )?do (?:the needful|one thing|me a (?:kindness|solid)|us a kindness)(?: for me)?(?:[\\s,.]+(?:and|then))?", "(?:i['’]?m|i am|im|we['’]?re)? ?(?:fixing|fixin['’]?|finna|bout|about|gonna|going|trying|tryna|ready) (?:to |tae )?(?:go|leave|head (?:out|off|home)|bounce|dip|study|eat|sleep|work|bed|get going|hear this|be off|step out|focus)(?=[\\s]*,)", "(?:i['’]?m )?(?:off|away)(?: (?:out|home|now))?(?=,)",
  "(?:i (?:don['’]?t|do not)|ion|i['’]?on) (?:need|want) (?:this|that|it|all this)(?: \\w+)?(?=,)", '(?:would you|will you|could you|can you)(?: ever)?(?: just)?', "(?:might|may) (?:could|can) you|(?:could|would) (?:ya|you) (?:might|maybe)|(?:you |ya )?mind (?=\\w+ing)|(?:you )?(?:could|might) (?:you )?(?:might )?could(?: you)?", 'can you able to|i (?:must|have|need) to [^,]{3,30}(?=, )|(?:would|could) you be able for to', 'i want that you|i would like that you|i like that you', "you (?:gonna|gon|gonnae|going to|fixing to)", '(?:gonnae|gonna|gonny|gon|finna|go on|gwan|go ahead)(?: and)?(?! no\\b)(?= \\w+ )',
  '(?:go on |go )?away(?: (?:on|out))?(?: and)', 'be a (?:dote|pet|doll|gent|champ)(?: and)?', "i (?:reckon|suppose|guess|figure|must to|have the need to|need for you to)(?: you (?:should|could|can))?(?= (?:open|close|shut|turn|make|put|set|play|show|take)\\b)", 'it is possible to', "let['’]?s us", 'make you', '(?:just )?quick(?:ly)? quick(?:ly)?', "(?:it['’]?s|that['’]?s|this is|this)? ?(?:(?:way|far|gert|well|proper|pure|dead|fierce|hella|mad|bare|right|fair|awful|too|so|very|really|bloody|a bit|a wee bit) )+(?:loud|quiet|bright|dark|dim|noisy)(?: (?:that|this|in here|out here|like))?(?=[\\s]*[,.;])", "(?:it['’]?s|this(?: screen)?['’]?s|this is) (?:deafening|blinding|louder than [^,]+|brighter than [^,]+)(?=,)", "(?:i )?can(?:'t|not) (?:hear|see) (?:a )?(?:thing|nothing|anything|it|jack|owt|diddly)(?=,)",
].map((s) => new RegExp(`^(?:${s})[\\s,.!-]+`, 'i'));
const BACK = [
  `(?:ta|cheers|thanks(?: a (?:million|bunch|mill))?|ta very much|much obliged|obliged|please|kindly)(?:,? ${CALL})?`, `(?:good|there['’]?s a good) (?:man|girl|lad|lass|woman|fella|boy)`, CALL.replace('|there', ''),
  "eh|hey|hay|like|so|innit|ken|see|at all(?:,? at all)?|would (?:ya|you|ye)(?: mind)?|will (?:ya|you|ye)|could (?:ya|you|ye)|can (?:ya|you|ye)|can or not|or not|or no|or what|lah|leh|lor|liao|ah|sha|o|abi|biko|jare|na|yaar|only|itself|and all|once|first|then|there|yet|now now|just now|right quick|real quick|quick sharp|sharpish|pronto|chop chop|stat|when you['’]?re ready|for (?:a (?:mo|tick|sec|wee while|bit)|once)|for (?:us|we|me|usn)|you hear|ya hear|if you don['’]?t mind|properly|right now|now in a minute|can|now|today and all|before i lose it|or summat|or something|weather wise|please to|if you['’]?re not busy",
].map((s) => new RegExp(`[\\s,.!-]+(?:${s})[\\s.!?]*$`, 'i')).concat(/(?<=\w) no$/i); // "close the tab no", but not "open Word, no"

// "Right, that's me, lock the PC up", "ah here, undo that": a few words, a comma, and then what is to be done. Not when the few
// words are a condition, somebody else's words, or a no.
const HOLDS = /\b(?:if|when|once|after|before|until|till|unless|while|not|don't|dinnae|never|no|nobody|says?|said|told|tells?|tell|asks?|asked|type|write|called|he|she|they|because|except|but|instead|word|between|dear|hi|hello)\b/i;
const DOES = /^(?:please |kindly |can you |could you |would you |will you |now |then |and |so )*(?:open|close|shut|turn|put|make|set|play|pause|stop|undo|take|give|show|move|go|lock|mute|minimi[sz]e|maximi[sz]e|remind|wake|what|will|is|bring|get|send|start|scroll|zoom|switch|hide|read|copy|paste|save|find|search|next|skip|any|do|check|refresh|reload)\b/i;
// "The chat window is annoying, close it": the few words say what "it" is, and without them it would be the window in front. What
// is in front anyway, or is heard, needs no name.
const SAYS_WHICH = /^(?:the|my|this|that|these|those|his|her|our) (?!(?:(?:whole|bloody|damn|stupid) )?(?:page|site|website|web ?page|tab|window|program|app|sound|music|song|volume|noise|radio|movie|film|video|picture|image|photo|screen|laptop|computer|pc)\b)(?:\S+ ){1,4}?(?:is|are|was|were|has|have|looks?|won['’]?t|isn['’]?t|aren['’]?t|doesn['’]?t|keeps?|went|got|seems?|[a-z]+s)\b/i, IT = /\b(?:it|them|that|this|those|these)\b/i;
const HEARD = /\b(?:mute|unmute|pause|quieter|louder|turn (?:it|that|this|them) (?:down|up))\b/i; // "the kids are asleep, turn it down" says why
function afterComma(t) {
  const m = /^([^,;.!?]{2,34})[,;.!]\s+(.{4,})$/.exec(t);
  if (m && SAYS_WHICH.test(m[1]) && IT.test(m[2]) && !HEARD.test(m[2])) return t;
  return m && m[1].split(' ').length <= 5 && !HOLDS.test(m[1]) && !DOES.test(m[1]) && DOES.test(m[2]) ? m[2] : t;
}

const NAMES = /\b(?:open|launch|start|run|play|find|search|google|call)\b/i;

/** One layer after the other, the outside first. @returns [the sentence with less and less around it], without the sentence itself */
const layers = understood((text) => {
  const out = [];
  let t = text.replace(/[\s.!?…]+$/, '');
  for (let i = 0; i < 8; i++) {
    const was = t;
    for (const re of FRONT) { const rest = t.replace(re, ''); if (rest !== t && /\w{2}/.test(rest)) { t = rest.trim(); break; } }
    for (const re of BACK) {
      const rest = t.replace(re, '');
      if (re === BACK[2] && NAMES.test(t) && !/[,.!]\s*[\w' ]+$/.test(t.slice(rest.length))) continue; // "open post man" is Postman, "open Word, man" is not
      if (rest !== t && /\w{3}/.test(rest)) { t = rest.trim(); break; }
    }
    if (t === was) t = afterComma(t);
    if (t === was) { const less = unwrapped(t); if (less === t) break; t = less; }
    out.push(t);
  }
  return out;
});

module.exports = { layers };
