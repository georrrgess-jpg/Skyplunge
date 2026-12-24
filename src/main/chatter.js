'use strict';
// Talk in the room, a call or the television is no request, and asking the model about each sentence of it
// costs more than hearing it. Most of it can be told from the words alone. He has to be certain, as a
// request that is passed over is worse than a cent: so a sentence is left out only when something in it says
// that it is meant for somebody else, or tells a story, and nothing in it could be meant for him.
const { VERBS } = require('./asked');
const { isQuestion } = require('./quick');

const FEWEST = 5, STORY_WORDS = 7; // words. "The second one" may be an answer to something

// Said to him, about the PC, or about what somebody wants: anything of the kind anywhere, and it is the model's.
const FOR_HIM = /\b(?:bob|please|can you|could you|would you|will you|help|remind|want|need|like to|let'?s|let me|show|tell me|give me|how (?:do|can|about|to)|what|where|when's|which|screen|window|tab|page|file|folder|document|e-?mail|mail|message|reply|browser|chrome|edge|website|site|app|computer|laptop|pc|mouse|click|type|volume|music|song|playlist|spotify|youtube|picture|photo|note|notes|list|timer|alarm|calendar|meeting|appointment|spreadsheet|excel|word|slide|download|password|printer?|search|google|translate|undo|delete|this|that one|here|instead|wrong|actually|(?:told|asked|wants|wanted) (?:me|us) (?:to|for|if|whether)|should be|has to be|must be|don'?t|stop|cancel|never mind|not working|too (?:loud|quiet|big|small|dark|bright))\b/i;
const ORDERS = new RegExp(`(?:^|[.!?;,:]\\s*|\\b(?:and|then|so|okay|ok|now|just|also)\\s+)(?:${VERBS}|make|remind|pause|schedule|look|work|clean|fix|edit|continue|carry|skip|mute|scroll|zoom|minimi[sz]e|maximi[sz]e|bring|pull|keep|hold|wait|try|explain|describe|draw|paint|turn|read|write|repeat|leave)\\b`, 'i');

// A story: somebody else did something. "My wife is Eva" or "they are here" may be something for him to remember.
const THEY = '(?:he|she|they|we|someone|somebody|everyone|everybody|nobody|(?:my|her|his|their|our) (?:mum|mom|mother|dad|father|brother|sister|wife|husband|son|daughter|boss|friend|neighbou?r|boyfriend|girlfriend|aunt|uncle|cousin|teacher|doctor))';
const DID = "(?:said|told|thought|went|came|was|were|had|got|gave|took|left|saw|knew|looked|asked|called|wanted|didn't|wasn't|weren't|hadn't|couldn't|wouldn't|used to|would|could|(?:just|really|always|never) \\w+(?:ed|went|came|got|had|said))";
const STORY = new RegExp(`\\b${THEY} ${DID}\\b|\\b(?:i|we) (?:told|said to|asked|was like|met|spoke to|talked to) (?:him|her|them)\\b|\\b(?:told|asked|said to) (?:him|her|them)\\b`, 'i');
// The television, a video, a podcast.
const SHOW = /\b(?:welcome (?:back|to the (?:show|programme|program|channel|podcast))|stay tuned|coming up (?:next|after|later|on)|after the break|we'll be (?:right )?back|ladies and gentlemen|good evening and|breaking news|our (?:next guest|reporter|correspondent|top story)|joins us (?:now|live)|thanks for (?:watching|listening|joining|having me)|don't forget to (?:like and )?subscribe|smash that like|this (?:video|episode|programme|program) is|sponsored by|the prime minister|the president|police (?:say|said|have)|season \w+,? episode|starring|minutes (?:remaining|to play)|the crowd|what a (?:goal|shot|save)|side effects may include|terms and conditions apply)\b/i;
// To somebody in the room or on the phone.
const NAMES = '(?:mum|mom|mummy|mommy|dad|daddy|honey|darling|sweetheart|sweetie|babe|dude|mate|guys|kids)';
const TO_OTHERS = new RegExp(`^(?:(?:hey|hi|hello|yeah|yes|no|oh|okay|ok|well|thanks)[\\s,]+)*${NAMES}\\s*[,!?]|,\\s*${NAMES}\\s*[.!?]*$|\\b(?:(?:hi|hello|hey),? (?:it's|this is) \\w+ (?:from|calling|speaking)|(?:can|may) i speak to|i'?m calling (?:about|from)|call you back|ring you back|(?:talk|speak) to you (?:later|soon|tomorrow)|you're breaking up|i'm on the phone|dinner(?:'s| is) ready|love you too|how have you been|how's (?:your|the) (?:mum|mom|dad|family|kids|wife|husband)|did you (?:sleep|eat|hear about))\\b`, 'i');

/**
 * @param text one turn, written down
 * @returns true when it is plainly not for him; whatever is in doubt is for him
 */
function chatter(text) {
  const t = String(text).replace(/[‘’]/g, "'").trim();
  if (t.split(/\s+/).length < FEWEST) return false;
  const show = SHOW.test(t), others = TO_OTHERS.test(t);
  if (/\bbob\b/i.test(t) || /\bplease\b/i.test(t)) return false;
  // What nobody would say to a computer settles it, unless an order begins the whole.
  if (show || others) return !new RegExp(`^(?:(?:ok|okay|so|and|now|then|hey)[\\s,]+)*(?:${VERBS}|remind|play|pause|draw|schedule|call)\\b`, 'i').test(t) && !/\b(?:can|could|would|will) you\b/i.test(t) && !(isQuestion(t) && !others);
  return t.split(/\s+/).length >= STORY_WORDS && STORY.test(t) && !FOR_HIM.test(t) && !ORDERS.test(t) && !isQuestion(t) && !/\?/.test(t);
}

module.exports = { chatter };
