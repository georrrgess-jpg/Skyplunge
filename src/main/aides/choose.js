'use strict';
// Which AI for what. A table by kind of work, best first, each with the reason that is told to the user. It is meant to be
// kept up to date by hand: change the lines in KINDS, nothing else depends on their order. What the user prefers goes first,
// then what is there on this PC. `bob` stands for Bob himself and his own tools: what he can do as well as they can costs
// one step less and leaves this PC for nobody else.
const { AIDES } = require('./sites');

const CODE = 'code|program|script|function|bug|tests?|repo(?:sitory)?|codebase|app|game|api|backend|frontend|class|module|refactor\\w*|compile\\w*|deploy\\w*';
/** @type { key, name (as in “for …”), when, aides: [[key, why]] }[] the first that fits counts, so the narrow ones stand above the wide ones */
const KINDS = [
  { key: 'music', name: 'songs and beats', when: /\b(?:songs?|music|beats?|melod(?:y|ies)|lyrics|jingles?|soundtracks?|instrumentals?)\b/i, not: /\b(?:playlist|write|cod(?:e|ing)|app|essay|history|theory)\b/i,
    aides: [['suno', 'it makes a whole song with voices from a style and your lyrics'], ['bob', 'I write beats and melodies as notes that you can change in your music program']] },
  { key: 'lyrics', name: 'lyrics', when: /\blyrics|\bsong ?text\b/i, aides: [['claude', 'it keeps an image going through all the verses and takes criticism of single lines well'], ['suno', 'it writes simple lyrics itself and sings them at once']] },
  { key: 'voice', name: 'spoken voices', when: /\b(?:voice ?overs?|narrat\w+|text to speech|audiobooks?|dub(?:bing|bed)?|read(?:s|ing)? aloud|realistic voices?|clone (?:my|a) voice|sound effects?)\b/i, aides: [['elevenlabs', 'its voices sound the most natural, and you direct how each line is spoken'], ['notebooklm', 'it turns your own papers into a talk between two hosts']] },
  { key: 'video', name: 'video clips', when: /\b(?:videos?|clips?|films?|footage|trailers?|animate (?:a |this |my )?(?:photo|picture|image))\b/i, not: /\b(?:summari[sz]e|transcri\w+|youtube|script|title|edit|cut|game|calls?)\b/i,
    aides: [['runway', 'you control the camera and can start from a picture of your own'], ['gemini', 'it makes short clips with sound right in the chat']] },
  { key: 'lettering', name: 'pictures with words in them', when: /\b(?:logos?|posters?|flyers?|book covers?|album covers?|thumbnails?|stickers?|infographics?|banners?|menus?)\b.*|\b(?:picture|image)s? with (?:text|words|writing)\b/i,
    aides: [['chatgpt', 'it spells words in pictures right and changes single things when you say so'], ['gemini', 'it is quick at changing a picture and keeps the rest as it was'], ['midjourney', 'it looks best, but words in its pictures often come out wrong']] },
  { key: 'art', name: 'artistic pictures', when: /\b(?:art(?:work|istic)?|concept art|illustrations?|paintings?|mood ?boards?|fantasy|cinematic|wallpapers?|character designs?|aesthetics?|surreal)\b/i, not: /\b(?:state of the art|history|essay|museum|cod(?:e|ing))\b/i,
    aides: [['midjourney', 'it has the best eye for light, style and mood'], ['chatgpt', 'it follows a long description more exactly, and you can talk about the result']] },
  { key: 'picture', name: 'pictures', when: /\b(?:pictures?|images?|photos?|drawings?|icons?|portraits?|avatars?|backgrounds?)\b/i, not: /\b(?:describe|analy[sz]e|what(?:'s| is) (?:in|on)|organi[sz]e|sort|backgrounds? (?:reading|check))\b/i,
    aides: [['chatgpt', 'it follows a description exactly and changes it as you talk'], ['gemini', 'it is best at changing a photo that you have and leaving the rest alone'], ['midjourney', 'it looks best where style counts more than being exact']] },
  { key: 'sources', name: 'studying your own papers', when: /\b(?:my|these|those|the|several|many|all|\d+) (?:\w+ )?(?:pdfs?|papers|sources|lecture notes|notes|readings?|transcripts?|slides|documents|chapters?)\b|\bexams?\b.*\b(?:study|learn|prepare|revise)\b|\b(?:study|learn|prepare|revise)\b.*\bexams?\b/i, not: /\bwrite (?:a|an|my) (?:essay|report|paper)|\bedit\b/i,
    aides: [['notebooklm', 'it answers only from the papers you give it and shows the place for every sentence'], ['claude', 'it reads long papers closely and argues about them well']] },
  { key: 'google', name: 'work in Google Docs and Gmail', when: /\b(?:google (?:docs?|sheets?|slides?|drive|calendar)|gmail)\b/i, aides: [['gemini', 'it sits inside Docs, Sheets and Gmail and sees your files there'], ['bob', 'I can work in those pages myself']] },
  { key: 'microsoft', name: 'work in Word, Excel and Outlook', when: /\b(?:word document|excel|spreadsheets?|outlook|power ?point|microsoft (?:365|office)|teams meeting)\b/i, aides: [['bob', 'I do that in your Office programs myself'], ['copilot', 'with a Microsoft 365 plan for it, it sees your files and mail there']] },
  { key: 'models', name: 'open models and datasets', when: /\b(?:hugging ?face|datasets?|open[- ]source models?|open models?|fine[- ]?tun\w+|loras?|run (?:a |an )?(?:model|llm|ai) (?:locally|on my (?:pc|computer|laptop))|local (?:models?|llms?|ai))\b/i, aides: [['huggingface', 'nearly all open models and datasets are there, with their licences and small demos'], ['perplexity', 'it finds how they compare, with sources']] },
  { key: 'website', name: 'the look of a website or an app', when: /\b(?:landing pages?|web ?sites?|web ?pages?|user interface|ui|dashboards?|components?|react|tailwind|portfolio(?: page| site)?|online shop|prototypes?|mock-?ups?)\b/i, not: /\b(?:which|find|search|is (?:it|this) safe|copy (?:for|text)|text for|bugs?|tests?)\b/i,
    aides: [['v0', 'it builds the page while you watch and lets you publish it'], ['claude', 'it shows a working page beside the chat, and is good at the words on it'], ['claude-code', 'once there is a folder with the code, it works in the files themselves']] },
  { key: 'project-code', name: 'work in a whole code project', when: new RegExp(`\\b(?:my|our|this|the|whole|entire|existing) (?:\\w+[- ]){0,3}(?:project|repo(?:sitory)?|codebase|code base|tests?|source code)\\b|\\b(?:failing|broken|red) (?:tests?|build)\\b|\\b(?:build|mak|develop|program|cod)(?:e|ing)? (?:me )?(?:a|an|my|the) (?:\\w+[- ]){0,4}(?:app|game|program|tool|website|bot|extension|plugin)\\b|^(?:an?|the|my) (?:\\w+[- ]){0,3}(?:app|game|bot|browser extension|plugin)\\b(?!.*\\b(?:idea|review)s?\\b)|\\brefactor|\\bcode review\\b`, 'i'), not: /\b(?:school|science|history|research|art|group) project\b/i,
    aides: [['claude-code', 'it reads the whole folder, changes the files and runs the tests, and I can hand it jobs myself'], ['codex', 'it works in the folder too, shut in by a sandbox, and I can hand it jobs myself'], ['cursor', 'you see every change in an editor and decide line by line'], ['gemini-cli', 'it works in the folder too, and reads very much at once'], ['claude', 'without a program for it on this PC, you can go file by file in the chat']] },
  { key: 'code', name: 'code', when: new RegExp(`\\b(?:cod(?:e|ing)|programming|javascript|typescript|python|java|c\\+\\+|c#|rust|sql|regex|css|html|bash|powershell|${CODE.replace('|app|game', '').replace('|class|module', '').replace('|tests?', '')})\\b`, 'i'), not: /\b(?:postal|zip|dress|promo|discount|qr) codes?\b|\b(?:tv|training|exercise|workout|school) program/i,
    aides: [['claude', 'it writes clean code and says plainly what it is unsure of'], ['chatgpt', 'it can run Python itself and check its answer'], ['cursor', 'in the middle of your files it is quicker than any chat']] },
  { key: 'data', name: 'working with numbers and tables', when: /\b(?:csv|data analysis|analy[sz]e (?:my |the |this |these )?(?:data|numbers|results|survey|table)|statistics|statistical|regression|plot|correlations?|survey results)\b/i, aides: [['chatgpt', 'it computes with Python on your file instead of guessing, and shows the steps'], ['claude', 'it is good at saying what the numbers mean and what they do not'], ['bob', 'my Number Detective does simple tables on this PC, and nothing leaves it']] },
  { key: 'maths', name: 'maths', when: /\b(?:math(?:s|ematics)?|equations?|proofs?|prove|calculus|algebra|integrals?|derivatives?|physics|chemistry (?:problem|homework))\b/i, not: /\bproof ?read/i, aides: [['chatgpt', 'its thinking mode checks itself and can compute exactly'], ['gemini', 'it is strong at proofs and reads photos of the sheet well'], ['claude', 'it explains the steps best']] },
  { key: 'research', name: 'research with sources', when: /\b(?:research|sources?|studies|literature|citations?|cite|market|competitors?|compare (?:prices|products|laws)|state of the art|evidence|statistics on|reports? (?:on|about)|deep research|fact[- ]?check\w*)\b/i, not: /\bopen source\b/i,
    aides: [['perplexity', 'it is quick and puts a source behind every sentence'], ['chatgpt', 'its deep research reads for minutes and writes a long report'], ['gemini', 'its Deep Research shows you the plan before it starts, and puts the report into Google Docs'], ['claude', 'its research can take your connected files into account']] },
  { key: 'learning', name: 'learning something', when: /\b(?:learn\w*|understand|teach me|study|explain|tutor|practi[sc]e|quiz me|homework|exam)\b/i, aides: [['chatgpt', 'its study mode asks you back instead of giving the answer away'], ['gemini', 'its Guided Learning goes step by step, with pictures'], ['claude', 'in its learning style it makes you think it out yourself'], ['notebooklm', 'from your own material it makes cards and quizzes']] },
  { key: 'news', name: 'what is new', when: /\b(?:news|latest|current|today(?:'s)?|recent(?:ly)?|this (?:week|month|year)|right now|up to date)\b/i, aides: [['perplexity', 'it searches first and names its sources with their dates'], ['gemini', 'it has Google’s search behind it']] },
  { key: 'summary', name: 'summing up something long', when: /\b(?:summar\w+|sum up|key points|tl;?dr|boil down|transcripts?)\b/i, aides: [['bob', 'I do that here for a few tenths of a cent'], ['notebooklm', 'for many papers at once, with the place for every sentence'], ['gemini', 'it can take a whole YouTube video']] },
  { key: 'translation', name: 'translating', when: /\btranslat\w+/i, aides: [['bob', 'I translate right in the window'], ['claude', 'for literature and tone it is the best, and explains its choices']] },
  { key: 'agent', name: 'chores on websites', when: /\b(?:book|order|fill (?:in|out)|sign (?:me )?up|every (?:day|morning|week)|remind|automat\w+|schedule)\b/i, aides: [['bob', 'I do that on this PC and ask you before anything that counts'], ['chatgpt', 'its tasks run at a set time, also when this PC is off']] },
  { key: 'reading', name: 'reading something closely', when: /\b(?:contracts?|leases?|terms|polic(?:y|ies)|agreements?|fine print|legal|law)\b/i, aides: [['claude', 'it reads long texts closely and quotes the place'], ['notebooklm', 'it shows the place in the text for every sentence'], ['bob', 'I can mark what matters right on your screen']] },
  { key: 'school', name: 'a school project', when: /\b(?:school|science|history|art|group) (?:project|presentation)s?\b/i, aides: [['claude', 'it plans it with you and says what is weak'], ['notebooklm', 'once you have your sources, it keeps to them'], ['perplexity', 'it finds the sources']] },
  { key: 'ideas', name: 'ideas', when: /\b(?:ideas?|brainstorm\w*|names? for|slogans?|concepts?|what (?:could|should) (?:i|we)|plan(?:ning)?|strateg(?:y|ies)|decid(?:e|ing)|decisions?|business)\b/i, aides: [['claude', 'it says openly what is weak in an idea instead of praising everything'], ['chatgpt', 'it gives many different ones quickly and remembers what you like'], ['gemini', 'for a third view on it']] },
  { key: 'writing', name: 'writing', when: /\b(?:writ(?:e|ing|er)|essays?|texts?|letters?|stor(?:y|ies)|novels?|blog|article|speech|poems?|e-?mails?|cover letter|cv|resume|résumé|edit(?:ing)?|proof ?read\w*|rewrite|tone|style|reports?|thesis|script|caption)\b/i,
    aides: [['claude', 'it writes the most natural prose and keeps to a voice that you show it'], ['chatgpt', 'it takes changes quickly and gives you several versions to choose from'], ['gemini', 'when the text lives in Google Docs']] },
];
const ANY = { key: 'any', name: 'that', aides: [['claude', 'it reasons and writes well, and says when it is not sure'], ['chatgpt', 'it can do the most different things in one place'], ['perplexity', 'when it has to be looked up']] };

const SECRET = /\b(?:medical|diagnos\w+|health records?|patients?|salar(?:y|ies)|payroll|contracts?|confidential|secret|nda|passwords?|tax(?:es)?|bank statements?|personnel|clients?['’]? data|customer data)\b/i;
/** "lyrics" are no music, "write a song" is; the narrow words decide before the wide ones. */
const kindOf = (text) => {
  const t = String(text || '');
  if (/\blyrics\b/i.test(t) && !/\b(?:sing|make|turn|into|song with)\b.*\b(?:song|music)\b/i.test(t)) return KINDS.find((k) => k.key === 'lyrics');
  if (/\b(?:video|youtube|podcast|film|movie|tiktok) scripts?\b|\bscript for (?:a|an|my|the) (?:\w+ )?(?:video|podcast|film|movie|play|talk|speech)\b/i.test(t)) return KINDS.find((k) => k.key === 'writing');
  return KINDS.find((k) => k.when.test(t) && !k.not?.test(t)) || ANY;
};
const kindNamed = (key) => KINDS.find((k) => k.key === key) || ANY;

/**
 * @param text what is to be done
 * @param about { prefer: { kind: aide, any: aide }, here: Set of the command-line tools on this PC, only: [keys] to choose among, without: [keys] }
 * @returns { kind, name, aide, why, second: { aide, why } | null, secret, preferred }
 */
function choose(text, { prefer = {}, here = new Set(), only = null, without = [] } = {}) {
  const k = kindOf(text), usable = ([key]) => (!only || only.includes(key)) && !without.includes(key) && (!AIDES[key]?.cli || here.has(key));
  let list = k.aides.filter(usable);
  if (only) list = [...list, ...only.filter((key) => !list.some(([x]) => x === key)).map((key) => [key, AIDES[key] ? AIDES[key].good : 'it is there'])];
  if (!list.length) list = ANY.aides.filter(usable);
  const wanted = prefer[k.key] || prefer.any, liked = wanted && usable([wanted]) && AIDES[wanted];
  if (liked) list = [[wanted, `you prefer it for ${prefer[k.key] ? k.name : 'everything'}`], ...list.filter(([key]) => key !== wanted)];
  const [[aide, why], next] = list;
  return { kind: k.key, name: k.name, aide, why, second: next ? { aide: next[0], why: next[1] } : null, secret: SECRET.test(text), preferred: !!liked };
}

const nameOf = (key) => (key === 'bob' ? 'I' : AIDES[key]?.name || key);
/** What is said to “which AI should I use for …?”: one choice with its reason, and one other. */
function advise(text, options) {
  const c = choose(text, options), own = c.aide === 'bob', a = AIDES[c.aide], second = c.second;
  const first = own ? `Leave that to me: ${c.why}.` : c.preferred ? `${a.name}, as ${c.why}.` : `${a.name}: ${c.why}.`;
  const other = second ? (second.aide === 'bob' ? ` Or leave it to me: ${second.why}.` : ` ${AIDES[second.aide].name} is the other good choice: ${second.why}.`) : '';
  const care = c.secret ? ' That sounds private, so check first what may leave this PC.' : '';
  return { ...c, answer: `${first}${other}${care}` };
}

module.exports = { KINDS, ANY, kindOf, kindNamed, choose, advise, nameOf };
