'use strict';
// "Cancel the car research because we already bought one", "stop listening, the doctor is about to ring me": what to do, and why.
// The why is no part of the order, and every pattern that wants the whole sentence failed on it. This only finds where the one
// ends and the other begins; whoever asks still has to understand the order by itself, and what may be a wish of its own stays.
const { straight } = require('../language');

const BECAUSE = "(?:because|cause|'cause|cos|since|as|so(?: that)?(?= (?:i|we|he|she|it|they|you|my|the|nobody|everyone)\\b)|in case|otherwise|or else|seeing as|given that|now that)";
const SUBJECT = "(?:i|we|he|she|it|they|this|that|there|you|everyone|everybody|somebody|someone|nobody|no one|(?:my|our|his|her|their|your|the|a|an|this|that|these|those|some|both|all|today's|tomorrow's) (?:[\\p{L}\\p{N}'’-]+ ){0,4}?[\\p{L}\\p{N}'’-]+|[\\p{L}'’-]+(?: [\\p{L}'’-]+)?)";
const DOES = "(?:is|are|am|was|were|isn't|aren't|wasn't|has|have|had|hasn't|haven't|wants?|needs?|knows?|starts?|begins?|leaves?|goes|go|opens?|closes?|departs?|arrives?|comes?|gets?|got|bought|found|does|did|do|doesn't|didn't|don't|can|can't|cannot|couldn't|will|won't|would|should|must|might|may|looks?|sounds?|feels?|hates?|likes?|loves?|says?|said|thinks?|changed|sleeps?|called|calls|rings?|sent|made|broke|died|hurts?|lost|ends?|finishes|finished|takes?|expects?|keeps?|rang|phoned|texted|wanted|needed|knew|started|began|left|went|came|arrived|opened|closed|looked|sounded|felt|hated|liked|loved|thought|slept|ended|took|kept|told|gave|forgot|ate|paid|moved|cancell?ed|picked|turned|fell|ran|saw|met)";
const CLAUSE = new RegExp(`^(?:${SUBJECT} (?:just |already |really |still |only |also |never |now |probably |actually |finally )*${DOES}\\b|(?:i|you|we|they|he|she|it|that|there|who|[\\p{L}]+|(?:my|the|our|his|her) (?:[\\p{L}'’-]+ )?[\\p{L}'’-]+)['’](?:s|m|re|ve|ll|d)\\b)`, 'iu');
// What begins like a reason and asks for something: a wish, a correction, a thing to be written down.
const WISHES = /^(?:(?:i|we) (?:just |really |also |only |still )*(?:want|would|'d|like|meant|mean|said|prefer|wish|think you|(?:need|have) (?!to (?:go|leave|take|sleep|focus|concentrate|think|get|be|work|run|call|catch|drive|pick|rest|hurry|study)\b|it\b|them\b|that\b|(?:the |my |an? )?(?:\S+ ){0,3}(?:before|by|now|first|tomorrow|tonight|soon|today|at|for|on|in)\b|an? (?:\S+ )?(?:meeting|call|exam|test|appointment|headache|guest|visitor|date|interview|lesson|class|flight|train|early start)|visitors|guests|company|no|enough|another|one|already|what|all|other|everything|(?:just |almost |nearly )?(?:run|ran|been|gone|got to|lost|forgotten|finished|eaten|used)\b|to\b))|(?:i|we)['’]d |you (?:can|could|should|need|must|may)|let'?s|it(?:'s| is) (?:called|named)|(?:his|her|its|the) name\b|call(?:ed)? |make|that should|it should|they should|this should|the (?:\S+ ){1,4}(?:should|must|needs to|has to|ought to)|there should)/i;
const MORE_TO_DO = /(?:,|;|\.|\band\b|\bthen\b|\bbut\b) (?:(?:and|then|also|please|instead|so|just|rather|maybe) )*(?:open|close|start|launch|stop|play|pause|resume|set|put|add|remind|note|make|write|show|read|tell|find|search|look up|cancel|delete|remove|send|reply|turn|switch|wake|move|call|do|use|give|create|check|draw|change|print|save|keep|go on|carry on|leave)\b(?! (?:it|this|that)(?: there| alone)?$)/i;
/** "Stick them together", "drop the rows": whatever is done there, it is no more of what they have said before, even if nobody here knows the word. */
const DEED = /^(?!(?:near|in|on|at|from|to|by|with|without|under|over|for|around|about|between|all|both|not|only|maybe|probably|close|next|of|until|till|after|before|during|since|plus|including|no|as|like|up|half|one|two|three)\b)[\p{L}'-]+ (?:them|it|the|my|our|their|his|her|all|every|each|an?|this|that|these|those|everything|up|out|together|off|away)\b/iu;
/** "…, and block the evening for the gym": an order whose verb is on no list here. "And need the sound off" goes on with the reason. */
const ONE_MORE = /(?:^|,|;|\.)?\s(?:and|then|but|plus)\s+(?:(?:also|then|please|just|maybe|,)\s+)*(?!(?:needs?|have|has|had|wants?|am|are|is|was|were|got|hates?|loves?|likes?|can|could|will|would|must|should|do|does|did|lost|broke|forgot|left|feels?|knows?|thinks?|so|now|all|even|then|because|probably|already|still|always|never|really|that's|there's|it's|i'm|i|we|he|she|they|you|it|the|my|our|this|that|his|her|their|what|who|who's|when|where|how|why)\b)(.+)$/iu;
const moreToDo = (why) => MORE_TO_DO.test(why) || [...why.matchAll(/\s(?=(?:and|then|but|plus)\s)/gi)].some((m) => DEED.test(ONE_MORE.exec(why.slice(m.index))?.[1] || ''));
/**
 * "It takes an hour and a half", "it starts at the north gate at six": said of the thing that they have put down, and not why. Whoever
 * leaves that out has the wrong thing in the calendar or on the list. Behind "stop" and "cancel" it is a reason all the same.
 */
const FACTS = /^(?:it|this|that|they)(?:'s| is|'re| are| will be| takes?| lasts?| starts?| begins?| ends?| finish(?:es)?| goes on| runs?| costs?| weighs?| needs?| includes?) (?=.*(?:\d|\b(?:an?|half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|noon|midnight|at|in the|on the|with)\b))(?!(?:so |too |very |really |just |only |already |getting |not |an? (?:bit|lot|mess|shame|pity|surprise|emergency|joke|secret)\b|for (?:me|him|her|us|them|my|work|school)\b|in the way\b|on the way\b))/i;
const PUTS_DOWN = /^(?:(?:please|can you|could you|bob)[\s,]+)*(?:put|add|set up|schedule|book|create|make|plan|pencil|stick|enter|note|write|remind|arrange|block)\b/i;

const THANKS = /[\s,.;!–-]+(?:(?:please|thanks|thank you|cheers|ta|bob|now)(?: (?:a lot|so much|very much|anyway))?[\s,.!]*)+$/i;

/** After "stop" and "drop" what they need is a reason, and no order: "stop everything, I need the computer". */
const HALTS = /^(?:(?:please|bob|ok(?:ay)?|no|just)[\s,]+)*(?:stop|drop|forget|cancel|pause|hold|abort|scrap|quit|be quiet|quiet|shh?|hush)\b/i, NEEDS = /^(?:i|we) (?:really |just )?(?:need (?:the|my|some|this|that|quiet|silence|peace|to)|want to)\b/i;
/** "Good, off it goes to them", "fine, it can go out": that has the form of a reason and is the order. */
const GOES_OUT = /^(?:(?:off|out|away|over) (?:it|they|that|this|those) goes?\b|(?:it|they|that|this|those) (?:can|may|should|must|could) (?:now )?(?:go (?:out|off|to)\b|be (?:sent|printed|posted|mailed|ordered|booked)\b))/i;
/** "…, then take it off again" is the next thing to do. "Then I can hear her" is why. */
const ONWARD = /^(?:then|next|after that|afterwards?),? (?!(?:i|we|he|she|it|they|you|there)\b)/i;
const isWhy = (s, halts = false) => CLAUSE.test(s) && !ONWARD.test(s) && !GOES_OUT.test(s) && !/^(?:what|who|where|when|how|which|why|let|whenever|wherever|if|unless|until|till|once)\b/i.test(s) && (!WISHES.test(s) || (halts && NEEDS.test(s)));
const FITS = /\b(?:short|simpl|eas|long|clear|plain|nic|kind|friendl|polite|formal|funn|slow|big|small|colou?rful)(?:e?r|ier|ly|e|y)?\b/i;
const FOR_WHOM = /^(?:it|this|that|they)(?:'s| is|'re| are) for (?!me\b)|^(?:he|she|they|my \S+)(?:'s| is|'re| are) (?:only |just )?(?:\d+|(?:three|four|five|six|seven|eight|nine|ten)$|an?|\w+ years?)\b/i;
const end = (s) => s.replace(/[\s,.;:!…–-]+$/, '').trim();

/**
 * @returns { order, why }: the order without the reason behind it, or null when there is none that is surely only a reason
 */
function reasoned(text) {
  const t = straight(text).replace(/[.!…\s]+$/, '');
  if (t.length > 240 || /\?$/.test(t)) return null;
  const word = new RegExp(`^(.{3,}?)[\\s,.;:!–-]+(${BECAUSE}) (.+)$`, 'iu').exec(t);
  const at = [...t.matchAll(/\s*[,.;:!…]+\s+(?:(?:and|but|cause|you see|actually|honestly|anyway|well|sorry) )?|\s+[–-]+\s+/gi)];
  for (const m of at) {
    const order = end(t.slice(0, m.index)), why = t.slice(m.index + m[0].length).trim();
    if (order.length < 3) continue;
    if (word && order.length >= word[1].length) break;
    // "Shorter, please, it's for my little girl": whom a text is for says how it has to be, so that is no reason to leave out.
    if (FITS.test(order) && FOR_WHOM.test(why)) return null;
    if (PUTS_DOWN.test(order) && FACTS.test(why)) return null;
    if (isWhy(why, HALTS.test(order)) && !moreToDo(why)) return { order: end(order.replace(THANKS, '')), why };
  }
  if (word && CLAUSE.test(word[3]) && !moreToDo(word[3]) && !/\b(?:time|long|well|soon|far|much|many|good|same|such|just)$/i.test(word[1])) return { order: end(word[1]), why: `${word[2]} ${word[3]}` };
  return null;
}

/** "I have to take a call, pause the research": the reason comes first. @returns { order, why } or null */
function reasonFirst(text) {
  const t = straight(text).replace(/[.!…\s]+$/, ''), m = /^([^,.;!?]{6,}?)\s*[,.;!–-]\s*(?:(?:so|and|please|bob|can you|could you)[\s,]+)*(.+)$/i.exec(t);
  // "I have a meeting in ten minutes, get everything ready": the hour belongs to what they want then.
  if (m && /\b(?:in|at|within|before) (?:an?|half|\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|noon)\b/i.test(m[1])) return null;
  // What they are at says what the order is for: "we're playing cards, keep score".
  if (m && /\b(?:i'm|i am|we're|we are) (?!(?:tak|go|leav|expect|gett|hav)ing\b)\w+ing\b/i.test(m[1])) return null;
  return m && isWhy(m[1].replace(/^(?:sorry|oh|well|look|hey|bob|okay|ok)[\s,]+/i, '')) && m[2].split(' ').length > 1 && !isWhy(m[2]) ? { order: end(m[2]), why: m[1] } : null;
}

module.exports = { reasoned, reasonFirst, isWhy, moreToDo, DEED };
