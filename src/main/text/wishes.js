'use strict';
// "Make this friendlier", "what does this mean", "read it out loud": what somebody wants with
// the words they have selected. Only sentences that can hardly be about anything else, as the
// same "this" may be a picture, a file or a widget. Whether anything is selected is found out
// later, see skill.js; when nothing is, the sentence goes where it always went.
const { tidy } = require('../language');

const PART = '(?:text|part|bit|passage|paragraphs?|sentences?|words?|lines?|section|piece|selection|phrase|quote|wording|copy|draft)';
const NOTE = '(?:e-?mail|mail|message|letter|reply|note|post|comment|description|bio|intro(?:duction)?|title|headline|caption|essay|answer|text message)';
const CHOSEN = `(?:(?:(?:all )?(?:the|my|this|that) )?(?:selected|highlighted|marked) (?:${PART}|${NOTE}|one)|(?:the ${PART} |what |the thing |everything )(?:that )?(?:i|i've|i have)(?: just)? (?:selected|highlighted|marked)|(?:my|the|this) selection|(?:the|this) highlighted)`;
const THIS = `(?:${CHOSEN}|(?:all (?:of )?)?(?:this|these|that|those) (?:(?:one|two|three|four|few|whole|entire|last|little|long|short) )?${PART}|(?:this|that) (?:whole |entire |little |long |short )?${NOTE}|this one|all (?:of )?(?:this|that|it)|this|these|that|those)`;
const IT = `(?:${THIS}|it|them)`;
/** What a question may be about: never a bare "it", which is what he has just said, nor a whole page. */
const ASKED = `(?:${CHOSEN}|(?:this|these) (?:(?:whole|entire|little|long|short|two|three|last) )?(?:${PART}|clause|term|expression|idiom|acronym|abbreviation|function|snippet|formula|equation|piece of (?:code|text)|code)|all (?:of )?this|this|these)`;

const BIT = "(?:(?:just |only |maybe |perhaps )?(?:a (?:little|bit|lot|touch|tad|whole lot)(?: bit)?|slightly|somewhat|much|way|far|even|still|really|very|super|so|as|too|not (?:so|too|as|that|quite so)|less|more|most|nice and|completely|totally|fully) )*";
const ADJ = "(?:friendl(?:y|ier)|warm(?:er)?(?! up)|nicer?|kinder|kind|polite(?:r)?|gentler?|softer(?! colou?rs?)|tactful|diplomatic|courteous|respectful|formal|informal|casual|relaxed|chatty|conversational|professional|business-?like|corporate|confident|assertive|persuasive|convincing|compelling|concise|succinct|brief(?:er)?|short(?:er)?|long(?:er)?|tight(?:er)?|snappy|snappier|punch(?:y|ier)|crisp(?:er)?|clear(?:er)?|simpler?|plain(?:er)?|easy to (?:read|understand|follow)|easier to (?:read|understand|follow)|easier|readable|understandable|wordy|verbose|detailed|specific|vague|descriptive|vivid|funn(?:y|ier)|humou?rous|witt(?:y|ier)|playful|serious|sarcastic|enthusiastic|excited|exciting|energetic|engaging|interesting|catch(?:y|ier)|natural|human|robotic|stiff|direct|blunt|honest|harsh|aggressive|angry|angrier|firm(?:er)?|strict(?:er)?|strong(?:er)?|neutral|objective|academic|scholarly|technical|scientific|legal|poetic|romantic|dramatic|emotional|heartfelt|sincere|apologetic|grateful|thankful|empathetic|sympathetic|understanding|caring|positive|optimistic|negative|urgent|elegant|eloquent|sophisticated|fluent|grammatical|grammatically correct|correct|coherent|flowing|smooth(?:er)?|better|salesy|pushy|modest|humble|inclusive|gender[- ]neutral|personal|impersonal|creative|original|british|american|rhyme|flow(?: better)?|less wordy)";
const ADJS = `${BIT}${ADJ}(?:(?:,? and|,? but|,)(?: also)? ${BIT}${ADJ})*`;
const SIZE = "(?:(?:about |around |roughly |under |at most |no more than |less than |exactly |only |just )?(?:half (?:as long|the (?:length|size))|twice as long|(?:a|one|two|three|four|five|six|ten|\\d+) (?:words?|sentences?|lines?|paragraphs?|characters?|letters)(?: long| or (?:less|fewer))?)|fit (?:in|into|on) (?:a tweet|one (?:line|page|paragraph)|\\d+ (?:words|characters)))";

const TONGUES = 'afrikaans|albanian|arabic|armenian|basque|belarusian|bengali|bosnian|bulgarian|cantonese|catalan|chinese|croatian|czech|danish|dutch|english|esperanto|estonian|farsi|filipino|finnish|flemish|french|gaelic|galician|georgian|german|greek|gujarati|hebrew|hindi|hungarian|icelandic|indonesian|irish|italian|japanese|kannada|kazakh|korean|kurdish|latin|latvian|lithuanian|luxembourgish|macedonian|malay|malayalam|maltese|mandarin|marathi|mongolian|nepali|norwegian|pashto|persian|polish|portuguese|punjabi|romanian|russian|serbian|slovak|slovenian|somali|spanish|swahili|swedish|tagalog|tamil|telugu|thai|turkish|ukrainian|urdu|uzbek|vietnamese|welsh|yiddish|zulu';
const TONGUE = `((?:(?:brazilian|european|mexican|latin american|canadian|swiss|austrian|simplified|traditional|british|american|australian|modern|old|plain) )?(?:${TONGUES}))`;

const A = '(?:an?|one|some|the|\\d+|two|three|a few)';
const KIND = '(?:short|shorter|quick|brief|nice|polite|formal|friendly|proper|professional|simple|numbered|bulleted|bullet|bullet-?point|ordered|clean|single|small|two-column|catchy|clear|complete|full|funny|linkedin|instagram|facebook|twitter|cover|press|product|blog|text|news|plain|passive|active|first|second|third|past|present|future|direct)';
const FORM = `(?:${A} )?(?:(?:${KIND},? )*(?:bullets?|bullet[- ]?points?|(?<!to-?do )lists?|tables?|e-?mails?|mails?|letters?|messages?|memos?|tweets?|threads?|posts?|captions?|headlines?|titles?|subject lines?|slogans?|taglines?|poems?|haikus?|limericks?|stor(?:y|ies)|songs?|raps?|speech|scripts?|paragraphs?|sentences?|questions?|summar(?:y|ies)|abstract|release|faqs?|outline|agenda|minutes|one-?liner|prose|recipe|dialogue|job description|(?:product )?description|person|tense|voice|english|legalese|rhymes?|markdown))`;
const NO_TEXT = /\b(?:to-?do|check ?list|shopping|sticky|chart|graph|diagram|pictures?|images?|photos?|drawing|slides?|presentation|spreadsheet|pdf|word document|document|files?|folder|widget|video|audio|sound|music|subtitles|ads|podcast|website|web ?page|calendar|event|reminder|task|playlist|mind ?map|flow ?chart|timeline)\b/i;

// The rest of the sentence may say more about how, but not ask for something else to be done with it.
const TAIL = '((?:,|;| -)? ?(?:(?:and|but|so(?: that)?|without|with|while|for|to|by|using|in|as|like|keep(?:ing)?|at|under|because|if|please|don\'t|do not|make sure|that|than|where|suitable)\\b.{1,200}))?';
const ELSEWHERE = /\b(?:send|sends|sending|post it|post this|publish|submit|save|open|paste|print|upload|attach|search|google|look up|remind|schedule|share it|share this|close|delete the|new (?:tab|window|doc|document|file|page)|clipboard|copy (?:it|this|that|them)|put (?:it|this|that|them) (?:in|into|on|under|at)|write (?:it|this|that|them) (?:in|into|on|under|below)|add (?:it|this|that) to|reply (?:to|with)|forward|insert|draw|show me|read (?:it|this|that))\b|\b(?:and|then) (?:then |also )?(?:e-?mail|mail|text|message|call|tell|ask|go|click|press|do|move|select|remind)\b|\b(?:in|on|to|into|of|from) (?:the|my|our|his|her|their|another|each|every) (?:other )?(?:document|doc|file|page|slide|sheet|spreadsheet|cells?|table|chat|e-?mail|inbox|browser|tab|window|board|screen|desktop|word|excel|slack|teams|whatsapp|notes?)\b|\bin (?:word|excel|outlook|gmail|notepad|chrome|google docs|slack|teams|notion|a new)\b/i;

const re = (s) => new RegExp(`^(?:${s})$`, 'i');
const MAKE = re(`(?:make|get|have) ${IT}(?: to)?(?: (?:sound|read|feel|look|seem|be|come across|come off))?(?: as)? (${ADJS}|${SIZE})(?: (?:as possible|enough|again|overall|please|though|now))?${TAIL}`);
/** Without a "make it", only what can hardly be said about anything else. */
const MORE = re(`((?:(?:a (?:bit|little|lot) |much |even )?(?:more|less) ${ADJ}|(?:a (?:bit|little|lot) |much |even )?(?:friendlier|shorter|simpler|clearer|politer))(?:,? and (?:more |less )?${ADJ})*)`);
const LIKE = re(`(?:make|get|have) ${IT}(?: to)? (?:sound|read) ((?:${BIT})?(?:like|as if|as though) .{2,120})`);
const FIX_WHAT = '(?:(?:any |all |all of |all the |the |my |its )*(?:grammar|grammatical|spelling|punctuation|typos?|typing|language|wording|phrasing|tone|english|sentence structure|capitali[sz]ation)(?: (?:errors?|mistakes?|issues?|problems?))?|(?:any |all |all of |all the |the |my )*(?:grammar|spelling|writing|language) (?:errors?|mistakes?)|(?:any |all |the |my )+(?:mistakes|errors))';
const FIX = re(`(?:fix|correct|check(?: and (?:fix|correct))?|clean up|sort out|improve|repair) (${FIX_WHAT}(?:(?:,| and|, and) ${FIX_WHAT})*)(?: (?:in|of|on|for|from) ${IT}| here| up)?${TAIL}`);
const PROOF = re(`(?:proof-?read|spell-?check|grammar-?check) ${IT}${TAIL}|(?:do a )?(?:spell|grammar)[- ]?check(?: on)? ${IT}${TAIL}`);
const REWRITE = re(`(re-?write|re-?word|re-?phrase|paraphrase|polish(?: up)?|improve|formali[sz]e|simplify|shorten|condense|tighten(?: up)?|trim(?: down)?|lengthen|expand(?: on)?|elaborate on|flesh out|soften|neutrali[sz]e|humani[sz]e|punctuate|translate|bullet[- ]?point) ${IT}(?: (?:up|down|out|a (?:bit|little)|slightly|some more))?${TAIL}`);
const CUT = re(`(?:(?:cut|trim|slim|pare|boil|tone|dumb|water|bring) ${IT} down|(?:cut|trim|slim|pare|boil|tone|dumb|water) down ${IT}|jazz ${IT} up|jazz up ${IT}|spice ${IT} up|(?:smooth|clean|tidy|touch|polish|tighten|spruce) (?:up |out )?(?:${CHOSEN}|(?:this|these|that) (?:whole )?${PART}|(?:this|that) ${NOTE})(?: up| out)?)${TAIL}`);
const INTO = re(`(?:turn|convert|change|transform|rewrite|re-?write|format|reformat|re-?phrase|make|put|rework|recast|restructure|write|express|say|break) ${IT}(?: up| out| down)? (?:in ?to|to|as|in|using|like|with) (${FORM})${TAIL}|(?:make|write) ${IT} (${FORM})${TAIL}`);
const TRANSLATE = re(`(?:translate|convert|turn|change|put|rewrite|write|make|say|switch) ${IT}(?: back)?(?: over)? ?(?:in ?to|to|in|as)? ${TONGUE}${TAIL}`);
const EMOJI = re(`(?:add|put) (?:some |a few |an? |more )?(?:emojis?|smileys?|emoticons?) (?:to|in|into) ${IT}|(?:remove|delete|take out|strip|drop|lose|get rid of) (?:all )?(?:the |any )?(?:emojis?|smileys?|hashtags?|filler words?|jargon|repetitions?|swear words|exclamation (?:marks|points)|adverbs|passive voice|line breaks?|extra (?:spaces|lines)|blank lines) (?:from|in|out of) ${IT}`);
const EDITED = re(`(?:edit|change|adjust|adapt|revise|rework|update) (?:${CHOSEN}|(?:this|that) (?:whole )?(?:${PART}|${NOTE})) ((?:so (?:that )?|to |for |by |with ).{3,200})`);
const CASES = re(`(?:make|turn|change|convert|put|write|set) ${IT}(?: all)?(?: (?:in ?to|to|in|as))?(?: all)? (upper ?case|capitals|capital letters|caps|all caps|lower ?case|small letters|title case|sentence case)(?: letters)?|(upper ?case|lower ?case|title case) ${IT}|(capitali[sz]e) (?:every|each) word(?: (?:in|of) ${IT})?`);

const HOWEVER = "((?:,? ?(?:to me|for me|briefly|quickly|simply|shortly|please|again|(?:in|with) .{2,60}|like .{2,60}|as if .{2,60}|as .{2,60}|so (?:that )?.{2,60}|step by step|for (?:a|an|my|kids|children|beginners|dummies|someone|people)\\b.{0,50})){0,3})?";
const QUESTIONS = [
  ['explain', re(`(?:explain|clarify|break down|unpack|interpret) ${ASKED}(?: down)?${HOWEVER}|break ${ASKED} down${HOWEVER}|help me (?:understand|make sense of) ${ASKED}|i (?:don't|do not|can't) (?:understand|get) ${ASKED}`)],
  ['sum up', re(`(?:summari[sz]e|sum up|recap) ${ASKED}(?: up)?${HOWEVER}|sum ${ASKED} up${HOWEVER}|(?:give me|i (?:want|need)|write) (?:a |the )?(?:quick |short |brief )?(?:summary|gist|tl;?dr|recap|main points|key points|bottom line|highlights)(?: of| for| from) ${ASKED}${HOWEVER}|what(?:'s| is| are) (?:the )?(?:gist|main points?|key points?|point|bottom line|takeaways?|key takeaways?|summary) (?:of|in|from|here in) ${ASKED}|tl;?dr ${ASKED}`)],
  ['mean', re(`what (?:does|do|did|is|are) ${ASKED} (?:mean|means|meaning|say|saying|supposed to mean|stand for|about|trying to say|getting at)(?: exactly| really)?${HOWEVER}|what(?:'s| is) (?:the )?meaning of ${ASKED}${HOWEVER}|what is meant (?:by|with) ${ASKED}|tell me what ${ASKED} (?:means?|says?|is about|stands? for)${HOWEVER}`)],
  ['define', re(`define ${ASKED}${HOWEVER}|(?:what(?:'s| is)|give me) (?:the |a )?definition (?:of|for) ${ASKED}`)],
  ['true', re(`(?:is|are) ${ASKED} (?:really |actually |even |still )?(?:true|right|correct|accurate|legit|factual|factually correct|a fact|a myth|a scam|fake|nonsense)(?: or not)?|fact[- ]?check ${ASKED}|check (?:if|whether) ${ASKED} (?:is|are) (?:really |actually )?(?:true|right|correct|accurate)`)],
  ['tone', re(`(?:does|do|is|are) ${ASKED} (?:sound |come across (?:as )?|read )?(?:(?:too|a bit|a little|okay|very) )*(?:okay|ok|good|fine|rude|harsh|friendly|polite|professional|formal|clear|weird|natural|aggressive|passive aggressive|grammatically correct|well written|make sense)(?: to you)?|what(?:'s| is) (?:wrong with|the tone of) ${ASKED}|(?:are there |any |do you see )(?:any )?(?:mistakes|typos|errors) in ${ASKED}`)],
  ['tongue', re(`what language is ${ASKED}(?: in| written in)?|(?:which|what) language (?:is|are) ${ASKED}(?: in)?`)],
  ['translate', re(`translate ${ASKED}(?: for me)?|what(?:'s| is| does| would) ${ASKED} (?:say |mean |be )?in ${TONGUE}|how (?:do|would|can) (?:you|i) say ${ASKED} in ${TONGUE}`)],
];

const ALOUD = '(?:out loud|aloud|out|to me|for me|back to me|out loud to me|aloud to me|out to me|to me out loud|to me aloud)';
const READ = re(`(?:read|say|speak) ${IT} ${ALOUD}|read (?:out|aloud|out loud) ${IT}|read me ${THIS}|read (?:${CHOSEN}|(?:this|these) ${PART})|(?:can you )?read (?:to me|out loud|aloud) (?:what i(?:'ve| have)? (?:selected|highlighted)|${THIS})|(?:read|say) ${IT} with your voice`);

const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const DOES = {
  rewrite: ['Rewriting', 'Rewrote'], reword: ['Rewording', 'Reworded'], rephrase: ['Rephrasing', 'Rephrased'], paraphrase: ['Paraphrasing', 'Paraphrased'], polish: ['Polishing', 'Polished'], improve: ['Improving', 'Improved'], formalize: ['Making it formal', 'Made it formal'],
  simplify: ['Simplifying', 'Simplified'], shorten: ['Shortening', 'Shortened'], condense: ['Condensing', 'Condensed'], tighten: ['Tightening', 'Tightened'], trim: ['Trimming', 'Trimmed'], lengthen: ['Lengthening', 'Lengthened'], expand: ['Expanding', 'Expanded'],
  soften: ['Softening', 'Softened'], punctuate: ['Punctuating', 'Punctuated'],
};
const spelled = (v) => v.toLowerCase().replace(/-/g, '').replace(/ise$/, 'ize').split(' ')[0];
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const language = (s) => s.split(' ').map((w) => (/^(?:simplified|traditional|modern|old|plain)$/i.test(w) ? w.toLowerCase() : upper(w.toLowerCase()))).join(' ');
/** How it is said on the bar while it is done, and when it is. */
const saying = (doing, done) => ({ doing, done: `${done}.` });
function make(how) {
  how = how.replace(/\s+/g, ' ').trim();
  if (/^(?:not|too|as|so)\b|\btoo\b/i.test(how)) return saying('Changing it', 'Changed it');
  if (how.length > 44) return saying('Rewriting it', 'Rewrote it');
  return saying(`Making it ${low(how)}`, `Made it ${low(how)}`);
}

/** What the sentence says to do with a text, or null. @returns { do: 'change', wish, doing, done, local?, to? } | { do: 'ask', about, wish, to? } | { do: 'read' } */
function understand(text) {
  const t = tidy(text);
  if (!t || t.length > 320) return null;
  let m;
  if (READ.test(t) || READ.test(bare(text))) return { do: 'read' };
  if ((m = CASES.exec(t))) {
    const to = `${m[1] || m[2] || m[3]}`.toLowerCase().replace(/ /g, ''), local = /^(?:upper|cap(?!italiz|italis)|allcaps)/.test(to) ? 'upper' : /^(?:lower|small)/.test(to) ? 'lower' : /^(?:title|capitali)/.test(to) ? 'title' : null;
    const name = { upper: 'capitals', lower: 'small letters', title: 'title case' }[local] || 'sentence case';
    return { do: 'change', wish: t, ...(local ? { local } : {}), ...saying(`Putting it in ${name}`, `It’s in ${name} now`) };
  }
  if (ELSEWHERE.test(t.replace(/^\S+ \S+ /, ''))) return null; // "put this in French" begins like "put this in my notes"
  const change = (about) => ({ do: 'change', wish: t, ...about });
  if ((m = TRANSLATE.exec(t))) return change({ to: language(m[1]), ...saying(`Translating it to ${language(m[1])}`, `It’s in ${language(m[1])} now`) });
  for (const [about, rule] of QUESTIONS) {
    const q = rule.exec(t);
    if (!q) continue;
    const to = about === 'translate' && q.slice(1).find((x) => x && new RegExp(`^${TONGUE}$`, 'i').test(x));
    return { do: 'ask', about, wish: t, ...(to ? { to: language(to) } : {}) };
  }
  if ((m = MAKE.exec(t) || MORE.exec(t))) return change(make(m[1])); // "but keep the names" need not be said back
  if ((m = LIKE.exec(t))) return change(m[1].length > 40 ? saying('Rewriting it', 'Rewrote it') : saying(`Making it sound ${low(m[1])}`, `Made it sound ${low(m[1])}`));
  if ((m = FIX.exec(t))) {
    const what = m[1].replace(/^(?:any|all(?: of)?(?: the)?|my|its|the) /i, '').replace(/^(?:the|my) /i, '');
    return change(what.length > 40 ? saying('Correcting it', 'Corrected it') : saying(`Fixing the ${low(what)}`, `Fixed the ${low(what)}`));
  }
  if (PROOF.test(t)) return change(saying('Checking the spelling and grammar', 'Checked it and fixed the mistakes'));
  if ((m = INTO.exec(t)) && !NO_TEXT.test(m[1] || m[3])) {
    const what = (m[1] || m[3]).toLowerCase();
    return change({ ...(/\b(?:bullets?|bullet[- ]?points?|lists?|tables?)\b/.test(what) ? { shape: true } : {}), ...saying(`Turning it into ${what}`, `Turned it into ${what}`) });
  }
  if ((m = REWRITE.exec(t)) && !(m[2] && /^ ?(?:to|in ?to|as|in) /i.test(m[2]) && NO_TEXT.test(m[2]))) {
    const verb = spelled(m[1]);
    if (verb === 'translate') return m[2] ? change(saying('Translating it', 'Translated it')) : null;
    const [doing, done] = DOES[verb] || ['Rewriting', 'Rewrote'];
    return change(/ it /.test(`${doing} `) ? saying(doing, done) : saying(`${doing} it`, `${done} it`));
  }
  if (CUT.test(t)) return change(/^(?:tone|dumb|water)|down/i.test(t) && !/\btone\b/i.test(t) ? saying('Cutting it down', 'Cut it down') : /\btone\b/i.test(t) ? saying('Toning it down', 'Toned it down') : saying('Polishing it', 'Polished it'));
  if (EMOJI.test(t) || EDITED.test(t)) return change(saying('Changing it', 'Changed it'));
  return null;
}

/** Without the name and the greeting only: "to me" and "for me" say here that it is to be read aloud. */
const bare = (text) => text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok(?:ay)?|so|and|now|please|just|bob|can you|could you|would you|will you)[,.! ]+)+/i, '').replace(/[, ]+(?:please|bob|thanks|thank you)$/i, '');

// --- right after he has changed a text ------------------------------------------------------------
const LEAD = /^(?:(?:no|nah|nope|hmm+|actually|well|sorry|wait|and|but|now|okay|ok|please|good|great|nice|perfect|maybe|or|then|i mean|i want it|i'd like it|can you make it|could you make it|make it|it should be|it's|that's|that is|it is|still|bob)[,. ]+)*/i;
const AGAIN = /^(?:(?:please )?(?:try|do|write|rewrite|redo) (?:it |that |this )?(?:again|once more|one more time|differently|another way|over)|again|once more|(?:give me |try |show me |write )?(?:another|a different|a new|one more) (?:version|one|try|way|attempt|variation|take|option)|(?:something|try something) (?:else|different)|i (?:don't|do not) like (?:it|that|this)(?: one)?|not (?:like )?that|(?:a )?different version)$/i;
const ORIGINAL = /^(?:(?:go|change|switch|revert|get|take|put|bring|turn) ?(?:it |that |this |me )?back(?: (?:it|that))?(?: (?:to )?(?:how it was|the way it was|what it was|the (?:original|old|first|previous)(?: (?:text|version|one|wording))?|the original|my (?:text|version|original)|what i (?:had|wrote)))?|(?:restore|bring back|give me back|give me|put back|use|keep|i want|i prefer|i liked?)(?: back)? (?:the|my) (?:original|old|first|previous)(?: (?:text|version|one|wording))?(?: back| better| again)?|revert(?: (?:it|that|this))?|(?:the|my) (?:original|old one|old version) (?:was better|back|again|please))$/i;
const TWEAK = new RegExp(`^(?:${ADJS}|${SIZE}|(?:much |way |far |a (?:bit|little) )?too ${ADJ}(?: now)?|(?:in|to|into) ${TONGUE}|(?:as|into) ${FORM}|(?:sound|like) .{2,60}|(?:but )?(?:without|leave out|leave in|don't (?:mention|say|use|change)|do not (?:mention|say|use|change)|stop saying|but keep|keep (?:the|my|it (?:short|formal|casual|simple|friendly|polite))|also (?:mention|say)|mention) .{2,120})(?: (?:please|then|instead|now|again|though|this time|as possible))*${TAIL}$`, 'i');

/** What is said about the text that he has just changed or explained. @returns { do: 'again' | 'original' } or { do: 'tweak', wish, doing, done } or null */
function followUp(text) {
  const t = bare(text), core = t.replace(LEAD, '').trim();
  if (!t || t.length > 200) return null;
  if (ORIGINAL.test(t) || ORIGINAL.test(core)) return { do: 'original' };
  if (AGAIN.test(t) || AGAIN.test(core)) return { do: 'again', doing: 'Trying another version', done: 'Here’s another version.' };
  if (!core || ELSEWHERE.test(core) || NO_TEXT.test(core)) return null;
  const whole = understand(t);
  if (whole) return whole.do === 'change' ? { ...whole, do: 'tweak' } : null;
  const m = TWEAK.exec(core);
  if (!m) return null;
  const tongue = new RegExp(`^(?:in|to|into) ${TONGUE}`, 'i').exec(core);
  if (tongue) return { do: 'tweak', wish: t, to: language(tongue[1]), ...saying(`Translating it to ${language(tongue[1])}`, `It’s in ${language(tongue[1])} now`) };
  return { do: 'tweak', wish: t, ...(new RegExp(`^(?:${ADJS}|${SIZE})$`, 'i').test(core) ? make(core) : saying('Changing it', 'Changed it')) };
}

// --- while the card with a text is up, or he is reading one ------------------------------------------
const CARD = [
  ['close', /^(?:close|hide|dismiss|get rid of|remove|take away) (?:it|this|that|the card|this card|the text|your card)$/i],
  ['copy', /^copy (?:it|this|that|the (?:text|card|answer|result|new (?:text|version)))(?: (?:to (?:my |the )?clipboard|for me))?$/i],
  ['replace', /^(?:replace(?: (?:it|this|that|the text|mine|my text|the old one|the original))?(?: with (?:it|that|this|yours|the new one))?|use (?:it|that|this|this one|that one|yours)|(?:put|paste) (?:it|that|this)(?: in| there| in there| back)?)$/i],
];
const onCard = (text) => CARD.find(([, r]) => r.test(bare(text)))?.[0] || null;

const READING = [
  ['pause', /^(?:pause(?: (?:it|that|this|(?:the )?reading|there|for a (?:moment|second|sec|minute)))?|stop there|wait a (?:moment|second|sec|minute)|one (?:moment|second|sec)|hang on|just a (?:moment|second|sec|minute))$/i],
  ['stop', /^(?:stop|quit|end) (?:reading|speaking)(?: (?:it|that|this))?(?: (?:to me|out loud|aloud))?$/i],
  ['on', /^(?:go on|go ahead|continue|carry on|keep going|keep reading|read on|resume|unpause|play|continue (?:the )?reading|carry on reading|go on reading|resume reading|read (?:the rest|further|more))(?: (?:reading|please|then|now|from there|where you (?:were|left off|stopped)))*$/i],
  ['back', /^(?:(?:say|read|repeat) (?:that|the last (?:bit|part|sentence|one))(?: (?:again|once more|one more time))?|repeat|go back(?: (?:a (?:bit|little|sentence)|one))?|what was that|again|one more time|come again)$/i],
  ['start', /^(?:(?:start|read (?:it|this|that)?) ?(?:again )?(?:over|from the (?:beginning|start|top))(?: again)?|from the (?:beginning|start|top)|start again|read it again|back to the (?:beginning|start|top))$/i],
  ['skip', /^(?:skip(?: (?:this|that|it|ahead|this (?:bit|part|sentence|paragraph)))?|next(?: (?:one|part|bit|sentence|paragraph))?|go (?:further|forward))$/i],
];
const onReading = (text) => READING.find(([, r]) => r.test(bare(text)))?.[0] || null;

module.exports = { understand, followUp, onCard, onReading, language };
