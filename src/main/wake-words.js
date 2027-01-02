'use strict';
// Words around waking and resting: was he really called, and has he been sent
// to rest? The sound was only a likeness (renderer/wake.js); these are the words.
const { reasoned, reasonFirst } = require('./talk/reason');

const OPEN = 'hey|hay|hei|hi|high|hello|hallo|hullo|okay|ok|o\\.k\\.|yo|(?:hey )?wake up|wake';
const HEY = `${OPEN}|he|eh|ey|ay|a|oh|um|uh|you|your|yeah|you're`; // “hey” as it may be written down
const BOB = '(?:hey|hay|he)?b(?:o|a|u)[bp]';
const FIRST = new RegExp(`^[\\s,.!?…:;–—-]*(?:(?:${HEY})[\\s,.!?…:;–—-]+)*${BOB}(?![\\p{L}\\p{N}'’])([\\s,.!?…:;–—-]*)`, 'iu');
// Close sounds are fine when deciding whether to listen. They cannot authorize
// a direct action, and neither can a name quoted in a longer sentence.
const DIRECT_NAME = /^(?:(?:hey|hi|hello|ok(?:ay)?|yo|(?:hey[\s,]+)?wake up)[\s,.!?…:;–—-]+)?bob[\s,.!?…:;–—-]+/i;
const directAfterName = (text) => DIRECT_NAME.test(text) ? text.replace(DIRECT_NAME, '') : null;
const REQUEST = /^(?:come out and play|weak spot|is this .{1,48} better|keep going|(?:a )?(?:nudge|hint|answer)|fill (?:out )?this form|my details)[.!?]*$/i;

const PRONOUN = '(?:it|there|this|that|these|those|he|she|they|we|i|you|anything|anyone)', SUBJECT = `(?:${PRONOUN}|the|my|our|your|a|an|any|all)`;
// “Bob is late”, “Bob and Ana”, “Bob, my brother”: about him, not to him.
const ABOUT_HIM = new RegExp(`^(?:(?:is|was|has|had|will|would|can|could|does|did|should|might|may|must)(?:n't|n’t)?\\b(?! ${PRONOUN}\\b)|(?:and|or|who|whose|himself|said|says|told|tells|went|goes|knows|knew|thinks|thought|wants|wanted|likes|liked|got|gets|came|comes|left|leaves|made|makes|gave|gives|took|takes|also|always|never|really|actually|just|then|here|there)\\b)`, 'i');
// What follows his bare name has to ask for something, in a form that nobody would tell about him in.
const ASKS_IT = new RegExp(`^(?:please|open|close|play|pause|start|stop|turn|show|find|search|look|google|tell|write|send|draw|create|add|remind|call|move|go|take|give|help|switch|mute|unmute|skip|scroll|type|click|copy|paste|save|print|delete|undo|check|explain|translate|summari[sz]e|remember|forget|order|book|mark|minimi[sz]e|maximi[sz]e|wake|zoom|shuffle|(?:what|when|where|why|how|which)(?:'s|’s|'re|’re)?|who(?:'s|’s|'re|’re| is| are| was| were| won| wrote| made| sang| sings| plays| directed| invented)|(?:can|could|would|will|do|does|did|is|are|am|was|were|should|have|has) ${PRONOUN}|let's|let’s|i (?:need|want|have)|i'd|i’d|i'm|i’m)\\b`, 'i');
const ASKS_IT_AFTER_A_BREATH = new RegExp(`^(?:put|set|read|make|cut|hide|run|change|new|next|louder|quieter|volume|good (?:morning|evening)|(?:is|are|was|were|does|do|did|has|have|will|can) ${SUBJECT})\\b`, 'i'); // “Bob put his coat on”

/**
 * The second look, at the words themselves.
 * @param bare he heard his name with nothing before it: then only a request makes it a call
 * @param final is that the whole of it?
 * @returns what was said after his name, '' for his name alone, or null when he wasn't called
 */
function afterName(text, { bare = false, final = true } = {}) {
  const m = FIRST.exec(text);
  if (!m) return null;
  const rest = text.slice(m[0].length), breath = /[,.!?…:;–—-]/.test(m[1]);
  if (bare && !new RegExp(`(?:${OPEN})\\W+${BOB}\\W*$`, 'iu').test(m[0])) return ASKS_IT.test(rest) || REQUEST.test(rest) || (breath && ASKS_IT_AFTER_A_BREATH.test(rest)) ? rest : null;
  // “Hey Bob is what they called him.”
  if (final && !breath && ABOUT_HIM.test(rest) && !/\?\W*$/.test(rest)) return null;
  return rest;
}

const tidy = (text) => text.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

// --- to rest -------------------------------------------------------------------
const SO = "(?:ok|okay|alright|all right|right|great|perfect|cool|nice|good|no|nope|yes|yeah|thanks|thank you|cheers|thank you so much|thanks a lot|thank you very much|please|bob|hey|well|now|you can|you may|i think|just)";
const LATER = "(?:for now|for today|for the moment|now|then|thanks|thank you|please|bob|again|a bit|a while|for a while|for a bit|everyone)";
// Only ever about him
const TO_REST = "(?:go (?:back )?to (?:sleep|rest|bed)|take a (?:rest|nap|break)|have a (?:rest|nap)|get some (?:rest|sleep)|rest|sleep|go away|stop listening(?: to me)?|don't listen(?: to me)?(?: any ?more)?|you're dismissed|dismissed|i don't need you(?: any ?more| right now)?|leave me alone|close your eyes)";
// The same, unless he has just asked something: then it is the answer
const DONE = "(?:that's (?:all|it|everything)(?: i (?:need|needed|want|wanted))?|that is (?:all|it|everything)(?: i (?:need|needed))?|that'll be all|that will be all|that would be all|nothing else|nothing more|i'm (?:all )?(?:done|good|set|finished)|we're (?:all )?(?:done|good|finished))";
const BYE = '(?:good ?night|good ?bye|bye(?: bye)?|see you(?: later| soon| tomorrow)?|see ya|talk to you later)';
const all = (what) => new RegExp(`^(?:${SO} )*${what}(?: ${LATER})*$`);
const [RESTS, ENDS, BYES] = [TO_REST, DONE, BYE].map(all);
const SHORTEST = /^(?:rest|sleep|i'm (?:all )?(?:done|good|set|finished)|that's it|no .*good)$/; // too little by themselves

// "Stop listening for a bit, the doctor is about to ring me": what is said from then on is not for him, and not for anybody's server.
const COUNT = "(?:\\d+|an?|half an?|a couple of|a few|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty five|forty|sixty|the next(?: \\w+)?)";
const SPELL = `(?:(?:for |during |over )?(?:${COUNT} (?:seconds?|secs?|minutes?|mins?|hours?|moments?|bit|while|second)(?: or (?:so|two))?|a (?:bit|while|moment|second|minute|sec|little(?: while| bit)?)|now|today|the (?:moment|time being|rest of the (?:day|evening|meeting|call)|(?:meeting|call|film|movie|lesson|next bit)))|(?:until|till|til) (?:the|my|our|this|that|it|he|she|they|you|\\w+day) .{2,40}|(?:until|till|til|unless) (?:i|we) (?:call|say|ask|need|want|tell|wake|get|come|am|are|have|finish|hang)\\b.{0,40}|(?:while|when|as long as) (?:i|we)\\b.{0,40})`;
const TO_IT = "(?: in(?: on (?:me|us|this|that))?)?(?: to (?:me|us|this|(?:everything|anything|what|all)(?: (?:i|we)(?: say)?)?|(?:this|the|my|our) (?:phone )?(?:call|conversation|meeting|talk)))?";
const DEAF = new RegExp(`^(?:(?:${SO}|sorry|can you|could you|would you|will you|i (?:want|need|would like) you to) )*(?:(?:stop|quit|pause) listening${TO_IT}|(?:don't|do not) listen${TO_IT}(?: any ?more)?|(?:close|cover|shut) your ears|stop (?:eavesdropping|hearing us|hearing me)|(?:switch|turn) (?:off your ears|your ears off)|this (?:is private|isn't for you|is not for you))(?: (?:${SPELL}|${LATER}))*$`);
/** Whether he is to hear nothing more, as against "that's all": then the microphone is shut before anything else. */
function toDeaf(text) {
  const said = (s) => { const t = tidy(s); return DEAF.test(t) && !/ for (?:your name|hey bob|the wake)/.test(t); };
  return said(text) || [reasoned(text)?.order, reasonFirst(text)?.order].some((t) => t && said(t));
}

/** @returns 'deaf', 'rest', 'bye' to be answered first, or null */
function toRest(text, { wasAsked = false, running = false } = {}) {
  const t = tidy(text);
  if (toDeaf(text) && !(RESTS.test(t) && !running)) return 'deaf'; // with nothing else to do he simply rests
  if (BYES.test(t)) return 'bye';
  if (SHORTEST.test(t)) return null;
  return RESTS.test(t) || (!wasAsked && ENDS.test(t)) ? 'rest' : null;
}

// --- listening for his name -------------------------------------------------------
const CALLING = "(?:hey bob|(?:the )?wake ?(?:word|up word)|(?:the )?name calling)";
const LISTEN = new RegExp(`^(?:please )?(?:(?:start |keep )?listen(?:ing)? (?:out )?for your name|only listen (?:when|if|after) i (?:say|call) (?:your name|hey bob)|wake up when (?:i|you hear me) (?:say|call) (?:your name|hey bob)|(?:turn|switch) on ${CALLING}|(?:turn|switch) ${CALLING} on)(?: please)?$`);
const DONT = new RegExp(`^(?:please )?(?:(?:stop|quit) listening (?:out )?for your name|don't (?:listen for|wake up to) your name(?: any ?more)?|(?:turn|switch) off ${CALLING}|(?:turn|switch) ${CALLING} off)(?: please)?$`);

/** @returns true to listen for his name, false not to, null when it is about something else */
function listening(text) {
  const t = tidy(text);
  return LISTEN.test(t) ? true : DONT.test(t) ? false : null;
}

module.exports = { toDeaf, afterName, directAfterName, toRest, listening };
