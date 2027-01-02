'use strict';
// What is said to Bob about other AIs and about projects with them, understood on this PC.
// understand(text, about) -> { do: '…', … } or null. "Claude" can also be a friend and "project" a folder, so a sentence only
// belongs here when it can mean nothing else, or when `about` says that such a project or chat has just been the subject.
const { remembered } = require('../later');
const { Opened } = require('../opening');
const { things } = require('./planner');
const { AIDES, named } = require('./sites');
const { kindOf, ANY } = require('./choose');

const CHAT = 'chat ?gpt|gpt|claude(?! code)|gemini(?! cli)|(?:microsoft )?co-?pilot|perplexity|notebook ?lm|mid ?journey|ideogram|runway|suno|eleven ?labs|v[- ]?(?:0|zero)|cursor|hugging ?face';
const CLI = 'claude[- ]code|codex(?: cli)?|gemini (?:cli|command line)';
const AI = `(?:${CLI}|${CHAT})`, ANYAI = `(?:${AI}|(?:the |an? )?(?:other |another )?ai(?:s| programs?| tools?)?)`;
const re = (s) => new Opened(`^(?:${s})$`, 'i');
const POLITE = /^(?:(?:hey |ok |okay )?bob[,!]? |please |(?:can|could|would|will) you (?:please )?|(?:i(?:['’]d| would) (?:like|want)|i want|i need) you to |(?:now |then |and |so |okay,? |ok,? ))+/i;
const tidy = remembered((t) => { let s = String(t || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), was; do { was = s; s = s.replace(POLITE, '').replace(/(?:,? (?:please|thanks|thank you|for me please))$/i, '').trim(); } while (s !== was); return s.replace(/[.!\s]+$/, ''); });
/** Between people, or in the program itself: no project, and with somebody named Claude no prompt either. */
const END = '(?=$|[,.?]| (?:to|for|about|from|that|of|on|in|at|with|this|next|between|and)\\b)'; // the thing itself, and not “a chat app”
const SOCIAL = new RegExp(`\\b(?:weekend|trip|holidays?|vacation|party|wedding|picnic|evening|event|group|restaurant|coffee|dinner|lunch|walk|visit)${END}`, 'i');
const TOGETHER = new RegExp(`^(?:make|create|plan|find|draw|organi[sz]e|start) (?:a |an |some |the |my |our )?(?:\\w+ )?(?:weekend|trip|holidays?|vacation|party|wedding|picnic|evening|event|group|restaurant|coffee|dinner|lunch|walk|visit)${END}`, 'i');
const INSIDE = new RegExp(`^(?:a |an? |my |the |our )?(?:new |free |temporary |quick )*(?:meeting|call|appointment|chat|conversation|timer|playlist|account|recording|session|subscription)${END}`, 'i');
const SCREEN = new RegExp(`\\b(?:a|my|new|last|the|old|its|our) (?:\\w+ )?(?:chats?|conversations?|accounts?|subscription|settings?|history|window|tab|mails?)${END}|\\b(?:it (?:on|off)|sign (?:in|out|up)|log (?:in|out))$`, 'i');
const SMALL = new RegExp(`^(?:a |an |my |the |some )?(?:\\w+ )?(?:e-?mail|message|letter|poem|tweet|post|caption|text|note|list|toast|reply|summary|bio|title|slogan|paragraph|sentence|joke|headline)s?${END}`, 'i');
/** A message or a call to somebody of that name, or a talk about the program itself. */
const HUMAN = /\b(?:he|she|him|his|her|hers|dinner|lunch|birthday|party|phone|mom|dad|monet|debussy|shannon|van damme|home(?: safe)?|running late|on (?:my|the) way|be late|kids|keys|where we|we meet|raise|if i want to leave)\b/i;
const CHORE = /\b(?:pick (?:up|\w+ up)|car keys|do(?:ing)? the (?:dishes|laundry|shopping)|the (?:sink|tap|door|roof|fence)$|for a raise|(?:make|get|bring) (?:us |me |some )?(?:dinner|lunch|breakfast|coffee|tea)$|(?:call|write|text|ring) (?:me|us|him|her) back)/i;
/** Work that is given to an AI, whoever or whatever it is about: “write a speech for my dad”. */
const WORK = /^(?:to )?(?:write|explain|design|summari[sz]e|sum up|proofread|name|draft|make|create|build|plan|fix|correct|improve|translate|brainstorm|edit|review|give me|suggest|polish|rewrite|shorten|generate|analy[sz]e|compose|prepare|outline|research|find|code)\b|^how (?!(?:is|are|was|were|he|she|his|her|we|the|my|our|much time)\b)|\b(?:ideas?|names?|ads?|slogans?|templates?|recipes?|examples?|texts?)\b/i;
const PERSON = { test: (s) => CHORE.test(s) || (HUMAN.test(s) && !WORK.test(s)) };
const first = (t) => named(t)[0] || '';
const one = (word) => (word ? first(word) : '');
const PROJ = '(?:project|plan)';
const NUM = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10 };
const num = (s) => NUM[String(s || '').toLowerCase()] || Number(s) || 0;
const N = '(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)', NTH = '(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)';
const FOLDER = /\b(?:in|on|for|inside|of|with|to) ((?:my|the|our|this) (?:[\w.'-]+ ){0,4}?(?:project|repo(?:sitory)?|folder|code ?base|app|game|website|site|bot|program|extension|plugin)|(?:the folder )?["“]?[a-z]:\\[^"”]+["”]?|(?:the )?folder ["“]?[\w .-]{2,50}["”]?)(?=$|[,.;]| (?:and|so|that|to|with)\b)/i;
const folderIn = (t) => { const m = FOLDER.exec(t); return m ? m[1].replace(/^(?:the )?folder /i, '').replace(/["“”]/g, '').trim() : ''; };
const LOOKS = /^(?:look|check|review|explain|read|find out|tell|say|see|describe|summari[sz]e|what|why|how|where|whether|if|find (?:out|the (?:cause|reason|bug|mistake)))\b/i;

const VERBS = 'write|make|create|draw|generate|compose|design|explain|summari[sz]e|sum up|translate|plan|find|research|review|check|improve|rewrite|shorten|brainstorm|build|code|draft|analy[sz]e|compare|fix|edit|animate|turn|proofread|solve';
const ASK = [
  // "ask Claude to write …", "get ChatGPT to …", "have Gemini explain …", "let Claude Code fix …"
  new RegExp(`^(?:ask|get|tell|let|have|make) (${AI})(?: ai| app)? (?:to |and )?((?:${VERBS}|look|give|suggest|come up|help|think|test|add|change|run|refactor|continue|go on|read|tell me|show me|list|describe|convert|clean|update|implement|work|do|say|reply|answer|find out|prepare|outline|criti\\w+|debug|search|finish|remove|rename|move|document|set up|try|take care|see|correct|extend|recommend|teach|quiz|pick|name|delete|calculate|figure|sort|prove|sing)\\b.*)$`, 'i'),
  // "ask Claude how …", "ask Perplexity for …"
  new RegExp(`^ask (${AI})(?: ai)?,? ((?:what|why|how|who|when|where|which|whether|if|about|for|is|are|does|do|can)\\b.+)$`, 'i'),
  new RegExp(`^(?:use|open|go to|start) (${AI})(?: ai)? (?:to|and) ((?:${VERBS}|look|help|work|ask|get|search)\\b.*)$`, 'i'), new RegExp(`^use (${AI})(?: ai)? for (?!code$|coding$|writing$|everything$|that$|this$)(.{6,})$`, 'i'),
  new RegExp(`^(?:give|hand|send|pass) (${AI}) (?:the|this|a|that) (?:job|task|question|prompt)(?::| of| to)? (.{4,})$`, 'i'),
];
/** "make a picture of a fox with Midjourney" */
const WITH = new RegExp(`^((?:${VERBS}) .{3,}?),? (?:with|using|in|by) (${AI})(?: ai)?( .{0,60})?$`, 'i');
const JOB = new RegExp(`^(?:give|hand|pass)(?: over)? (?:the |this |that )?(?:job|task|work)?(?: of | to )?(.{4,}?) (?:over )?to (${CLI})$`, 'i');

const WHICH = [
  /^(?:which|what)(?:'s| is| are)?(?: the)?(?: (?:best|right|better|good))?(?: (?:ai|ais|ai (?:tool|program|app|model|assistant|chatbot|site)s?|chat ?bots?|llm))(?: (?:should|would|do|can|could) (?:i|we|you) (?:use|take|pick|choose|try|recommend|suggest))?(?: (?:is|works?|would be)(?: the)? (?:best|better|good|right|strongest))?(?: (?:to use|for me))?(?: (?:for|to|at|with|when|if))? (.+)$/i,
  /^(?:recommend|suggest)(?: me)? (?:an?|the best|a good) ai(?: (?:tool|program|app|model))? (?:for|to|that) (.+)$/i, /^(?:is there|do you know) (?:an?|a good) ai(?: (?:tool|program|app))? (?:for|to|that) (.+)$/i,
];
const EITHER = new RegExp(`^(?:should i (?:use|ask|take)|(?:which|who|what)(?:'s| is)? (?:better|best|stronger)(?: (?:for|at|in|to) (.+?))?[:,]?|is) (${AI}) (?:or|better than|or rather) (${AI})(?: better| best)?(?: (?:for|at|to|when) (.+))?$`, 'i');

const PROMPT = [
  new RegExp(`^(?:write|make|create|give|get|draft|build|craft|prepare)(?: me)? (?:an?|the)(?: (?:good|great|better|perfect|first[- ]rate|detailed|short|long|strong))*(?: (${AI}))? prompts?(?: (?:for|to give|to use (?:in|with)|that i can (?:give|send|use)(?: to| in| with)?) (${AI}))?(?: (?:for|to|that|which|about|so that|of|with)|:)? (.+)$`, 'i'),
  new RegExp(`^(?:how (?:do|should|would|can) i (?:ask|prompt)|what (?:do|should) i (?:ask|tell|write to)) (${AI})() (?:to|for|so that|if i want) (.+)$`, 'i'),
];
const BETTER = /^(?:improve|better|fix|sharpen|polish|optimi[sz]e|rewrite|rework|tighten) (?:my|this|that|the)(?: marked| selected)? prompt(?: (?:for|so that) (.+))?$|^make (?:my|this|that|the) prompt (?:better|good|clearer|sharper|shorter|stronger)(?: (?:for) (.+))?$/i;

const HIS = `(?:that|this|the|its|(${AI})(?:'s|s)?|the last)`;
const TAKE = new RegExp(`^(?:take|use|grab|keep|get) (?:${HIS}(?: last| latest)? (?:answer|reply|response|result|output)|what (${AI}|it) (?:just )?(?:said|wrote|answered|says))(?: (?:from|of) (${AI}))?(?:,? (?:and|then) (.+)| (?:for|to|in|into) (.+))?$`, 'i');
const CHECK = new RegExp(`^(?:(?:check|look over|look at|verify|examine|test) (?:${HIS}(?: last| latest)? (?:answer|reply|response|output)|what (${AI}|it) (?:just )?(?:said|wrote|answered|says))|(?:is|was) (?:${HIS}) (?:answer|reply|response)(?: from ${AI})? (?:right|correct|true|good|any good|ok|okay)|(?:can i trust|what(?:'s| is) wrong with) (?:${HIS}) (?:answer|reply|response))\\??$`, 'i');
const FOLLOW = new RegExp(`^(?:write|make|give me|ask) (?:a |an? )?(?:good )?follow[- ]?up(?: question| prompt)?(?: (?:for|to) (${AI}))?(?:[:,]? (?:that|because|saying|about|to say(?: that)?|as)?\\s*(.+))?$`, 'i');
const TELL = new RegExp(`^(?:tell|answer|reply to|write(?: back)? to|let) (${AI})(?: know)?(?: that|:|,)? (.{4,})$`, 'i');
const COMPARE = [
  new RegExp(`^(?:compare|show me the differences? between) (?:what )?(?:the answers (?:of|from) )?(${AI})(?:'s)?(?: answer)?(?:,| and| with| to| versus| vs\\.?) (?:what )?(${AI})(?:'s)?(?: answers?)?(?: (?:say|said|says|think|answer(?:ed)?|write|wrote|give|gave|tell me))?(?: (?:about|on|to|for)?(?: the question)? ?(.+))?$`, 'i'),
  new RegExp(`^ask (?:both )?(${AI}) and (${AI}) (?:both )?(.{4,})$`, 'i'),
  /^compare (?:the|those|these|both)(?: two| last two)? (?:ai )?(?:answers|replies|responses)$/i,
];
const ONWARD = [
  new RegExp(`^(?:let|have|get|ask) (${AI}) (?:to )?(check|review|criticise|criticize|better|improve|verify|look over|go on with|continue|fact[- ]?check) (?:that|this|it|the|(${AI})'s)(?: last)?(?: (?:answer|reply|text|result|output))?$`, 'i'),
  new RegExp(`^(?:give|hand|send|pass|take|bring) (?:that|this|it|the|(${AI})'s)(?: last)?(?: (?:answer|reply|text|result|output))?(?: (?:on|over))? to (${AI})(?: (?:to|and let it|for|so (?:that )?it can|and) (.+))?$`, 'i'),
];

const TOOLS = new RegExp(`^(?:which|what) (?:other )?ai(?: (?:tools?|programs?|apps?|assistants?|helpers?))?s? (?:do i have|are (?:here|installed|there|signed in)|can you (?:use|work with|hand (?:jobs|work) to))(?: (?:here|on (?:this|my) (?:pc|computer)|with))?$|^(?:can you (?:use|work with|run)|is|do i have|am i signed in (?:to|with)) (${CLI})(?: (?:installed|here|ready|there|signed in|on this pc))?$`, 'i');
const KINDWORD = '(code|coding|programming|writing|research|pictures?|images?|music|songs?|video(?:s| clips)?|translat\\w+|maths?|learning|ideas|brainstorming|data|news|everything|websites?|summar\\w+)';
const PREFER = [new RegExp(`^(?:from now on,? )?(?:always |generally |by default )?(?:use|take|prefer) (${AI}) (?:for|when it comes to) (?:all )?(?:my )?${KINDWORD}(?: (?:from now on|by default|always|tasks?|jobs?|work))*$`, 'i'), new RegExp(`^(?:i|we) (?:always |usually )?(?:prefer|like|use|want) (${AI}) (?:better |best |most )?(?:for|when it comes to) (?:all )?(?:my )?${KINDWORD}$`, 'i')];
const UNPREFER = /^(?:forget|clear|delete|reset) (?:(?:all )?(?:my|the) (?:ai|preferred ai) (?:preferences|choices|favou?rites)|which ais? i (?:prefer|like)(?: for .+)?)$/i;

const HELP = 'help me (?:to )?(?:plan|build|make|create|write|develop|produce|do|run|lead|organi[sz]e|start)(?:(?:,| and|, and) (?:plan|build|make|create|write|develop|produce|do|run|lead|design))*';
const START = [
  new RegExp(`^(?:${HELP}) (.+?)(?:,)? (?:with|using) (?:the help of |help from )?((?:${ANYAI})(?:(?:,? and |, | or )(?:${ANYAI}))*)$`, 'i'),
  new RegExp(`^(?:plan|lead|set up|start|begin|organi[sz]e)(?: me)?(?: and (?:build|make|write|create|develop))? (.+?) (?:with|using) (?:the help of )?((?:${ANYAI})(?:(?:,? and |, )(?:${ANYAI}))*)$`, 'i'),
];
const START_PLAIN = /^(?:start|begin|create|make|set up|open|plan)(?: me)? (?:a |an? )(?:new )?(?:ai )?project(?: (?:for|to|about|with the goal (?:of|to)|called|where we)|:|,) (.+)$/i;
/** “Plan and make” of several things that belong together is a project too when no AI is named: most of it Bob makes himself. */
const PLAN_AND = /^(?:(?:(?:can|could|will|would) you |i want you to |let'?s |i (?:want|need|would like) (?:you )?to )?(?:help (?:me|us) )?(?:to )?plan(?: out)?(?:,? and|,) (?:then )?(?:build|make|create|write|develop|produce|do|design|record)(?: me| us)?) (.+)$/i;
const LISTS = /^(?:(?:show|list|open|tell)(?: me)? (?:all )?(?:of )?(?:my|the|our) (?:ai |open |current )?projects(?: with (?:you|the ais?))?|(?:what|which) (?:ai )?projects (?:do (?:i|we) have|are (?:open|going|running))(?: (?:open|going|with you))?)$/i;

/** What stands for a project in a sentence: "the game", "my bakery website project", "it". */
const P = `(?:the |my |our |this |that )?(.+?)(?: ${PROJ})?`;
const STATUS = [re(`where (?:are|were|did) we (?:with|on|at with|in|stop(?:ped)? (?:with|on|in)|leave off (?:with|on)) ${P}`), re(`how (?:is|far (?:is|are we with)|are we doing (?:with|on)) ${P}(?: (?:going|coming along|coming on|doing))?`), re(`(?:what's|what is|give me|tell me) the (?:state|status|progress) (?:of|on|with) ${P}`), re(`(?:show|open)(?: me)? ${P}`)];
const NEXT = [re(`what(?:'s| is| comes) next(?: (?:in|on|for|with) ${P})?`), re(`what(?:'s| is) the next step(?: (?:in|on|for|of|with) ${P})?`), re(`what (?:do|should) (?:i|we) do next(?: (?:in|on|for|with) ${P})?`)];
const GOON = [re(`(?:do|start|begin|run|carry out|take)(?: with)? the next step(?: (?:in|on|for|of|with) ${P})?`), re(`(?:go on|continue|carry on|keep going) (?:with|on) ${P}`), re(`(?:do|start|run) step (${N})(?: (?:in|of|on|for) ${P})?`)];
// “Do the next two steps”: side by side where they can be.
const SEVERAL = re(`(?:do|start|begin|run|carry out|take)(?: with)? (?:the )?(?:next (two|three|four|2|3|4)|(both|all)(?: the)?(?: next)?) steps(?: (?:that (?:can|could) (?:be done|begin|start))?)?(?: (?:now|at once|together|side by side|at the same time|in parallel))?(?: (?:in|on|for|of|with) ${P})?`);
const GIVE = new RegExp(`^(?:hand|give|pass|let|have) (?:(?:the )?(?:next step|step (${N}))(?: (?:in|of|for|from) (?:the |my |our )?(.+?)(?: ${PROJ})?)?(?: over)? to (${AI})|(${AI}) (?:do|take|have) (?:the )?(?:next step|step (${N}))(?: (?:in|of|for|from) (?:the |my |our )?(.+?)(?: ${PROJ})?)?)$`, 'i');
const DONE = [re(`(?:(?:mark |tick off |check off )?(?:the )?(?:step (${N})|(this|that|the next|the current|my) step|(${NTH}) step)(?: (?:in|of|for) ${P})?(?: is| as|'s)? (?:done|finished|complete|ready))(?:[:,.]? (?:and |so )?(.+))?`), re(`(?:i am|i'm|i have|i've|we are|we're|we have) (?:done with|finished(?: with)?|completed) (?:the )?(?:step (${N})|(this|that|the next|the current|my) step|(${NTH}) step)(?: (?:in|of|for) ${P})?(?:[:,.] (.+))?`)];
const SKIP = re(`(?:skip|leave out|drop) (?:the )?(?:step (${N})|(this|that|the next|the current) step|next step|(${NTH}) step)(?: (?:in|of|for) ${P})?`);
const DECIDE = [re(`(?:for|in) (?:the |my |our )?(.+?) ${PROJ},? (?:we|i)(?:'ve| have)? (?:decided|settled)(?: that| on| to|:)? (.+)`), re(`(?:we|i)(?:'ve| have)? (?:decided|settled)(?: that| on| to|:)? (.+?) (?:for|in) (?:the |my |our )?(.+?) ${PROJ}`)], DECIDE_IT = re("(?:we|i)(?:'ve| have)? (?:decided|settled)(?: that| on| to|:)? (.+)|(?:note|write down)(?: down)? (?:the |as a |that as a )?decision(?::| that)? (.+)");
const QUESTION = re(`(?:note|write down|add) (?:an?|the|this) (?:open )?question(?: (?:for|to|in) (?:the |my |our )?(.+?)(?: ${PROJ})?)?: (.+)`);
const ADD = re(`add (?:a |another |one more )?step(?: (?:to|in|for) (?:the |my |our )?(.+?)(?: ${PROJ})?)?(?::| to| that says) (.+)`);
const NOTES = [re(`(?:write|make|create|update|renew)(?: me)? (?:the |some |a |good )*(?:hand[- ]?over(?: notes?)?|claude\\.? ?md|agents\\.? ?md|project notes)(?: file)?(?: (?:for|in|of|about) ${P})?`)];
const DROP = re(`(?:delete|remove|throw away|forget) (?:the |my |our )?(.+?) ${PROJ}(?: from (?:my|the) (?:list|projects))?`);

/**
 * @param about { project: (name) => a project that is meant or null, current: the project that was the subject just now or null,
 *                deciding: what is settled is what Bob has just asked for, waiting: the AI that a step of a project is with, chat: the AI that a prompt was just written for or whose window is in front, or '', front: the AI in front }
 */
function understand(text, { project = () => null, current = null, chat = '', front = '', deciding = false, waiting = '' } = {}) {
  const t = tidy(text), q = t.replace(/\?+$/, '').trim();
  if (q.length < 4 || q.length > 1500) return null;
  let m;
  // Only with the word “project” may a name be found in what a project is about; else its title has to have it.
  const wide = /\bprojects?\b/i.test(q), IT = /^(?:it|this|that|the|project|this project|the project|ai|plan|me that|me this)$/i;
  const meant = (name) => (!name || IT.test(name.trim()) ? current : project(name, wide));

  // --- projects -------------------------------------------------------------------------------
  if ((m = GIVE.exec(q))) { const p = meant(m[2] || m[6]); if (p) return { do: 'step', project: p.id, step: num(m[1] || m[5]), aide: one(m[3] || m[4]) }; }
  for (const r of START) if ((m = r.exec(q))) {
    const wish = m[1].trim(), who = named(m[2]), help = r === START[0];
    if (INSIDE.test(wish) || (!help && /^(?:a |the |our )?(?:new )?game$/i.test(wish))) return null;
    if (!help && SOCIAL.test(wish) && who.includes('claude') && who.length === 1) return null; // that may well be a person
    // A trip or a mail is one question to one AI, and not a project of several steps.
    if (who.length === 1 && !AIDES[who[0]].cli && (SOCIAL.test(wish) || (help && SMALL.test(wish)))) return { do: 'ask', aide: who[0], wish: q.replace(/^help me (?:to )?/i, '').replace(/,? (?:with|using) (?:the help of |help from )?[^ ]+(?: [^ ]+)?$/i, ''), folder: '', look: false };
    return { do: 'start', wish, named: who, said: q };
  }
  if ((m = START_PLAIN.exec(q)) && !/\b(?:in|with) (?:visual studio|vs ?code|excel|word|premiere|figma|unity|unreal|resolve|photoshop|trello|asana|notion|jira)\b/i.test(q)) return { do: 'start', wish: m[1].trim(), named: named(m[1]), said: q };
  if ((m = PLAN_AND.exec(q)) && things(m[1]) > 1) return { do: 'start', wish: m[1].trim(), named: named(m[1]), said: q };
  if (LISTS.test(q)) return { do: 'projects' };
  // “Open my calendar”, “how is it”: only with the word “project”, or with the name of one.
  for (const r of STATUS) if ((m = r.exec(q)) && (r !== STATUS[3] || wide) && !(r === STATUS[1] && IT.test(m[1].trim()) && !wide)) { const p = meant(m[1]); if (p) return { do: 'where', project: p.id }; }
  for (const r of NEXT) if ((m = r.exec(q))) { const p = meant(m[1]); if (p) return { do: 'next', project: p.id }; }
  if ((m = GOON[2].exec(q))) { const p = meant(m[2]); if (p) return { do: 'step', project: p.id, step: num(m[1]) }; }
  if ((m = SEVERAL.exec(q))) { const p = meant(m[3]); if (p) return { do: 'step', project: p.id, step: 0, count: m[2] ? (/both/i.test(m[2]) ? 2 : 6) : { two: 2, three: 3, four: 4 }[m[1].toLowerCase()] || Number(m[1]) }; }
  for (const r of GOON.slice(0, 2)) if ((m = r.exec(q))) { const p = meant(m[1]); if (p && !(r === GOON[1] && !m[1])) return { do: 'step', project: p.id, step: 0 }; }
  for (const r of DONE) if ((m = r.exec(q))) { const p = meant(m[4]); if (p) return { do: 'done', project: p.id, step: num(m[1] || m[3]), result: (m[5] || '').trim() }; }
  if ((m = SKIP.exec(q))) { const p = meant(m[4]); if (p) return { do: 'skip', project: p.id, step: num(m[1] || m[3]) }; }
  if ((m = DECIDE[0].exec(q)) && project(m[1], true)) return { do: 'decide', project: project(m[1], true).id, text: m[2] };
  if ((m = DECIDE[1].exec(q)) && project(m[2], true)) return { do: 'decide', project: project(m[2], true).id, text: m[1] };
  if (current && (m = DECIDE_IT.exec(q)) && (deciding || m[2])) return { do: 'decide', project: current.id, text: m[1] || m[2] };
  if ((m = QUESTION.exec(q))) { const p = meant(m[1]); if (p) return { do: 'question', project: p.id, text: m[2] }; }
  if ((m = ADD.exec(q))) { const p = meant(m[1]); if (p) return { do: 'add', project: p.id, text: m[2] }; }
  if ((m = NOTES[0].exec(q))) { const p = meant(m[1]); if (p) return { do: 'notes', project: p.id }; }
  if ((m = DROP.exec(q)) && project(m[1], true)) return { do: 'drop', project: project(m[1], true).id };

  // --- which one, and what is preferred -------------------------------------------------------
  if ((m = EITHER.exec(q))) { const only = [one(m[2]), one(m[3])], topic = (m[1] || m[4] || '').trim(); if (only[0] && only[1] && only[0] !== only[1] && (topic || !/^is /i.test(q))) return { do: 'which', topic, only }; }
  for (const r of PREFER) if ((m = r.exec(q))) return { do: 'prefer', aide: one(m[1]), kind: /everything/i.test(m[2]) ? 'any' : (kindOf(m[2].replace(/^writing$/i, 'write a text').replace(/^coding|programming$/i, 'code').replace(/^learning$/i, 'learn')).key || ANY.key) };
  if (UNPREFER.test(q)) return { do: 'unprefer' };
  // As it was said, since “can you” is taken off as politeness, and “use Claude Code” alone would be another wish.
  const asked = String(text || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/^(?:hey |ok(?:ay)? )?bob[,!]? /i, '').replace(/[.?!\s]+$/, '');
  for (const s of [q, asked]) if (TOOLS.test(s)) return { do: 'tools', aide: one(TOOLS.exec(s)[1]) };
  for (const r of WHICH) if ((m = r.exec(q)) && !/^(?:you|is this|are you|movies?|films?|stocks?|compan(?:y|ies)|news|is in (?:my|this|the) (?!lead)|in my|is worth|is running|made|powers?)\b/i.test(m[1]) && !/^(?:which|what) ai (?:do|are) you\b/i.test(q)) return { do: 'which', topic: m[1].trim(), only: null };

  // --- prompts --------------------------------------------------------------------------------
  if ((m = BETTER.exec(q))) return { do: 'better', wish: (named(m[1] || m[2] || '').length && !/\s/.test((m[1] || m[2]).trim()) ? '' : m[1] || m[2] || '').trim(), aide: first(m[1] || m[2] || '') || chat };
  for (const r of PROMPT) if ((m = r.exec(q)) && !/^(?:command|the user|a password)\b/i.test(m[3]) && !/\bprompt (?:reply|answer|response|payment|e-?mail to)\b/i.test(q) && !(r === PROMPT[1] && one(m[1]) === 'claude' && (PERSON.test(m[3]) || CHORE.test(q) || (/\bif i want\b/i.test(q) && !WORK.test(m[3]))))) {
    const rest = m[3].trim(), lead = new RegExp(`^(${AI})(?: ai)?(?: (?:to|for|that|so that|which|about|of|with|and)|:|,)? (.+)$`, 'i').exec(rest);
    return { do: 'prompt', aide: one(m[1]) || one(m[2]) || (lead ? one(lead[1]) : '') || '', wish: (lead ? lead[2] : rest).trim() };
  }

  // --- answers --------------------------------------------------------------------------------
  if ((m = COMPARE[0].exec(q)) && !/\b(?:price|prices|cost|plans?|subscriptions?)\b/i.test(m[3] || '')) return { do: 'compare', a: one(m[1]), b: one(m[2]), wish: (m[3] || '').trim() };
  if ((m = COMPARE[1].exec(q))) return { do: 'compare', a: one(m[1]), b: one(m[2]), wish: m[3].replace(/^(?:to|about|for) /i, '').trim() };
  if (COMPARE[2].test(q) && (chat || front || /\bai\b/i.test(q))) return { do: 'compare', a: '', b: '', wish: '' };
  if ((m = ONWARD[0].exec(q)) && !one(m[1]).match(/^(?:claude-code|codex|gemini-cli)$/)) return { do: 'onward', to: one(m[1]), from: one(m[3]), how: /better|improve/i.test(m[2]) ? 'better' : /go on|continue/i.test(m[2]) ? 'on' : 'check' };
  if ((m = ONWARD[1].exec(q)) && !AIDES[one(m[2])].cli) return { do: 'onward', to: one(m[2]), from: one(m[1]), how: /check|review|critic|verif|mistake/i.test(m[3] || '') ? 'check' : /better|improv/i.test(m[3] || '') ? 'better' : 'on', wish: m[3] || '' };
  const known = !!(chat || front);
  if ((m = TAKE.exec(q))) { const who = one(m[1]) || one(m[2]) || one(m[3]); if (who || known || waiting) return { do: 'take', aide: who || front || chat || waiting, then: (m[4] || (m[5] ? `put it into ${m[5]}` : '')).trim() }; }
  if ((m = CHECK.exec(q))) { const who = named(q)[0] || ''; if (who || known) return { do: 'check', aide: who || front || chat }; }
  if ((m = FOLLOW.exec(q)) && !/^(?:e-?mail|mail|message|letter|appointment|meeting|call|note|visit)\b|^to (?!say|ask|tell)/i.test(m[2] || '')) { const who = one(m[1]) || front || chat; if (who) return { do: 'follow', aide: who, about: (m[2] || '').trim() }; }

  // --- giving one something to do ---------------------------------------------------------------
  if ((m = JOB.exec(q))) return { do: 'ask', aide: one(m[2]), wish: m[1].trim(), folder: folderIn(m[1]), look: false };
  for (const r of ASK) if ((m = r.exec(q))) {
    const aide = one(m[1]), wish = m[2].trim();
    if (!AIDES[aide]?.cli && /^delete (?:(?:my|the|this|that|all|our|its) )?(?:\w+ )?(?:chats?|accounts?|history|conversations?|it|that)$/i.test(wish)) return null;
    if (/^(?:open|go to|start) /i.test(q) && SCREEN.test(wish)) return null; // that is to be done in the program itself
    if (!aide || (aide === 'claude' && PERSON.test(wish)) || (/^cursor$/.test(aide) && /^(?:move|go|jump|stay|turn)\b/i.test(wish))) return null;
    if (/^(?:tell|let) /i.test(q) && aide === 'claude' && !known && /^(?:say|reply|answer|do|know|go|come|come up|try|see|take care|move)\b/i.test(wish)) return null;
    return { do: 'ask', aide, wish: wish.replace(/^about /i, 'tell me about '), folder: AIDES[aide].cli ? folderIn(wish) : '', look: !!AIDES[aide].cli && LOOKS.test(wish) && !/\band (?:fix|correct|change|mend|repair|add|rewrite)\b/i.test(wish) };
  }
  if ((m = WITH.exec(q)) && !(one(m[2]) === 'cursor' && !/\bcode|app|function|script\b/i.test(m[1])) && !(one(m[2]) === 'claude' && PERSON.test(m[1])) && !/^(?:find|compare|check|open) (?:the )?(?:difference|price|site|page)/i.test(m[1]) && !/\b(?:meeting|call|appointment|plans?|dinner)\b/i.test(m[1]) && !/^find (?:the|my|that) (?:\w+ )?(?:picture|photo|painting|song|runway|file|document|site)s?$/i.test(m[1]) && !(/^(?:find|check) /i.test(m[1]) && SCREEN.test(m[1])) && !/\b(?:my|the|our|this|that) (?:last |old )?(?:chat|conversation)s?$/i.test(m[1]) && !(one(m[2]) === 'claude' && TOGETHER.test(m[1]))) {
    const aide = one(m[2]), wish = `${m[1]}${m[3] || ''}`.trim();
    // "in Claude" and "in Cursor" are places in a sentence about the program itself: "find the settings in ChatGPT".
    if (aide && !(/\bin $/i.test(q.slice(m[1].length, m[1].length + 4)) && /\b(?:settings?|button|menu|chat|history|account|tab|file|project)\b/i.test(m[1]))) return { do: 'ask', aide, wish, folder: AIDES[aide].cli ? folderIn(wish) : '', look: false };
  }
  // "tell Claude the second part is wrong" is only for the AI when it was the subject just now.
  if ((m = TELL.exec(q)) && one(m[1]) && [chat, front].includes(one(m[1])) && !PERSON.test(m[2])) return { do: 'follow', aide: one(m[1]), about: m[2].trim() };
  return null;
}

module.exports = { understand, tidy, folderIn };
