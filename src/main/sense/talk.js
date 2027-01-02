'use strict';
// Told or asked, not ordered: what is only said to Bob gets a warm word back, and must not send him to
// work on the screen. What could be about the screen or a job stays with the model that can see it.
const { remembered } = require('../later');

const FEELS = "(?:tired|sleepy|bored|sad|happy|excited|nervous|stressed|anxious|worried|scared|lonely|hungry|exhausted|sick|upset|proud|angry|mad|overwhelmed|burned out|burnt out|heartbroken|thrilled|in love|grumpy|cold|down|okay|fine|good|great|terrible|awful|not (?:feeling|doing) (?:well|great|good|so (?:well|good)))";
const FEELING = new RegExp(`^(?:i'?m|i am|i feel|i'?m feeling|i'?ve been|i(?: just)? got)(?: (?:so|very|really|a bit|a little|kind of|pretty|super|just|too|feeling))* ${FEELS}(?: (?:today|tonight|now|right now|lately|again|all day|of (?:school|work|everything)))*$`, 'i');
// Since when, or from what; and nothing of the computer's in it.
const SINCE = "(?: (?!.*\\b(?:window|box|field|tab|page|file|table|sheet|cell|button|screen|mouse|cursor|keyboard|app|mail|document)\\b)(?:from|since|when|whenever|if|at|all|for|again|today|tonight|right now|now|because|after|lately|these days|badly|so much|like|this (?:morning|evening|week))\\b.{0,50})?";
// Something that happened to them. The verbs are of life and not of the computer.
const LIVED = [
  /^i(?:'ve)?(?: just| finally| actually)? (?:had|have had) (?:a|an|such a|the)(?: (?:really|very|so|pretty))? ?(?:long|bad|rough|hard|great|good|terrible|awful|crazy|weird|amazing|nice|busy|best|worst|fun|tough|stressful|fight|argument|row(?= with (?:my|him|her|them|our|the (?:boss|neighbou?rs?|landlord))\b)|quarrel|breakup|dream|nightmare)\b(?: \w+){0,4}$/i,
  /^(?:i|we)(?:'ve)?(?: just| finally| actually)? (?:passed|failed|aced|won|lost|broke up|got (?:the job|a job|accepted|in|married|engaged|fired|promoted|a promotion|an? [a-f](?: plus| minus)?|a new (?:dog|cat|car|puppy|kitten|job))|graduated|quit|retired|turned \w+)\b(?!.*\b(?:file|document|password|page|tab|window|email|folder|connection|internet|place|spot)\b)(?: [\w']+){0,7}$/i,
  /^(?:my|our) (?:\w+ )?(?:dog|cat|pet|hamster|fish|bird|horse|grandma|grandpa|grandmother|grandfather|mom|mum|dad|mother|father|brother|sister|friend|wife|husband|girlfriend|boyfriend|son|daughter|baby|team|teacher|boss)(?:'s| is| has|) ?(?:just )?(?:died|passed away|sick|ill|in (?:the )?hospital|won|lost|mean|mad at me|had a baby|born|broke up with me|left me|getting married|visiting|moving away)\b(?: \w+){0,4}$/i,
  // What their body does to them, and what nobody here can look at.
  new RegExp(`^i (?:just |still |really )*(?:can't|cannot|couldn't) (?:get to sleep|sleep|fall asleep|concentrate|focus|stop (?:sneezing|coughing|crying|yawning)|get out of bed)${SINCE}$`, 'i'),
  new RegExp(`^my (?:\\w+ )?(?:back|head|neck|shoulders?|knees?|feet|foot|legs?|arms?|hands?|wrists?|fingers?|ears?|eyes?|tooth|teeth|throat|stomach|tummy|belly|skin|nose|ankle|hip)(?:'s| is| are|'re)?(?: (?:so|really|a bit|all|just|still|kind of))* (?:hurts?|hurting|aches?|aching|killing me|sore|stiff|swollen|itchy|itch(?:es|ing)|burning|blocked|runny|throbbing)${SINCE}$`, 'i'),
  new RegExp(`^i(?:'ve| have)?(?: got)?(?: just| still)? (?:a|an|the) (?:\\w+ )?(?:headache|migraine|cold|cough|fever|temperature|sore throat|stomach ?ache|tummy ?ache|toothache|hangover|flu|cramps?|nosebleed)${SINCE}$`, 'i'),
  new RegExp(`^i (?:have no idea|don't know|can't think) what to (?:cook|eat|wear|have for \\w+|make for (?:dinner|lunch|breakfast|supper|tea))${SINCE}$`, 'i'),
  /^(?:it'?s|today(?:'s| is)) (?:my|our) (?:birthday|anniversary|(?:first|last) day(?: (?:of|at) \w+)?|wedding day)(?: today)?$/i,
  /^(?:today|it|life|work|school)(?:'s| was| is| has been) (?:so |really |a |such a )*(?:boring|hard|rough|great|fun|long day|bad day|good day|tough|stressful|exhausting)(?: day)?(?: today)?$/i,
];
// To him, about him.
const TO_BOB = /^(?:you(?:'re| are)(?: (?:so|really|very|the|a|an|pretty|just|too))* (?:awesome|amazing|great|best|funny|smart|cool|kind|nice|sweet|genius|legend|lifesaver|helpful|cute|clever|fast|quick|star|silly|weird|good friend|good boy)|i (?:love|like|missed|appreciate) you|you rock|love you|you made my day)(?: (?:bob|buddy|man|today|so much|a lot))*$/i;
const REACTS = /^(?:(?:oh|wow|ha|haha|hehe|lol|that'?s|that was|this is|so|very|really|pretty|how|well|yeah)[ ,]+)*(?:nice|cool|neat|sweet|wow|haha(?:ha)*|hehe|lol|awesome|amazing|funny|hilarious|fast|quick|impressive|interesting|crazy|wild|great|good|perfect|lovely|beautiful|fantastic|brilliant|excellent|so cool)(?:[ ,]+(?:bob|man|buddy|one|stuff|work|job))?$/i;

const flat = (text) => String(text).trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|well|so|man|oh|um|ugh|wow)[ ,]+)*(?:bob[ ,.!]+)?/i, '').replace(/(?:[ ,]+bob)?[.!?…\s]+$/, '').replace(/,? bob$/i, '');

/** Something about themselves or about him: worth an answer, and nothing to do. */
function confides(text) {
  const t = flat(text);
  return t.length < 120 && (FEELING.test(t) || TO_BOB.test(t) || LIVED.some((re) => re.test(t)));
}

/** "Nice", "that was fast": a word of pleasure at what he has just done. */
function reacts(text) {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?…\s]+$/, '');
  return t.length < 50 && REACTS.test(t);
}

/** "Give me a minute", "one second": they need him to wait and nothing else. "Five minutes" may be a timer. */
const WAITS = /^(?:(?:hey|bob|okay|ok|just|please|um|oh)[ ,]+)*(?:(?:give|gimme) ?(?:me )?(?:just )?(?:an?|one) (?:sec|second|minute|moment|min)|(?:wait )?(?:just )?(?:a|one) (?:sec|second|minute|moment)|(?:wait|hang on) (?:a|one) (?:sec|second|minute|moment|bit)|hang on(?: a (?:sec|tick|mo))?|hold on (?:a|one) (?:sec|second|minute|moment|tick|mo)|let me think(?: about (?:it|that))?|i'?ll be right back|brb|be right back)(?:[ ,]+(?:bob|please))?[.!…\s]*$/i;
// With nothing going on there is nothing to hold; while a job runs, "wait" is about the job.
const HOLDS_ON = /^(?:(?:oh|no|um|bob|hey)[ ,]+)*(?:wait|hold on|wait wait)(?:[ ,]+(?:bob|please))?[.!…\s]*$/i;
const waits = remembered((text) => WAITS.test(String(text).trim().replace(/[‘’]/g, "'")));

// "Could you play some jazz" has the shape of a question and is an order.
const ORDER = /^(?:(?:hey|hi|ok|okay|so|um)[ ,]+)*(?:bob[ ,]+)?(?:can|could|would|will) you (?:please |maybe |quickly |just |kindly |perhaps |possibly |be so kind (?:as )?(?:to|and) |be able to )*(?:time (?!travel)|play|put|open|close|move|send|text|email|call|find|search|book|order|buy|make|create|write|draw|start|stop|turn|set|add|remove|delete|clean|sort|organi[sz]e|fix|change|check|read|save|print|download|install|scroll|click|type|copy|paste|rename|remind|schedule|finish|do (?:my|the|this)|help me (?:with|write|find|clean|make)|look (?:at|up|for)|show|bring|take|switch|go|share|upload|post|reply|fill|edit|format|record)\b/i;
const orders = (text) => ORDER.test(String(text).trim());

// Things anybody could tell them, whose "it" stands for nothing on the screen.
const ANYBODY = /^(?:is|was|would) it (?:(?:really|ever|still|actually|always) )*(?:safe|bad|good|healthy|unhealthy|normal|okay|ok|legal|illegal|possible|true|rude|weird|dangerous|worth|hard|easy|expensive|better|cheaper|wrong|common|rare)(?: for (?:you|me|people|kids|dogs|cats|\w+))? (?:to|that|if)\b(?!.*\b(?:this|here|page|screen|file|link|email|download|install|open (?:the|my))\b)/i;
const WONDER = /^(?:i(?:'?m| am| was)?(?: just)? wonder(?:ing)?|i(?:'d like| want) to know|i(?:'?m| am) curious|do you happen to know)(?: about)?,? (?=(?:who|what|when|where|why|how|which|whose|is|are|if|whether)\b)/i;

module.exports = { confides, reacts, waits, orders, ANYBODY, WONDER, HOLDS_ON };
