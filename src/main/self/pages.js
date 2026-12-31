'use strict';
// Every page of Bob's own window, and the parts of Settings and Personalize, by all the names people have for them:
// “your history”, “the page with your costs”, “voice settings”, “what you know about me”. The pages themselves stand in
// renderer/home.js, what else they are called in ../daily/wayfinder.js; here are only the words that neither has.
const fs = require('fs');
const path = require('path');
const { pages: ROUTES } = require('../daily/wayfinder');

/** More of what people call them. A name that could be something else on the PC only counts with “your” or “page”. */
const ALSO = {
  start: 'home page|first page|overview|main page|landing page',
  tasks: 'to-?dos?|to-?do list|reminders|timers|task list|list of tasks|alarms',
  crew: 'jobs|background jobs|jobs page|what you(?:\'re| are) working on|work in progress|everything you(?:\'re| are) doing',
  studio: '(?:your |the )?studio|(?:what|(?:the )?things|everything|all) (?:that )?you can (?:make|build|create)(?: for me)?|(?:things|what|everything) you(?:\'ve| have)? made(?: for me)?|(?:programs|tools) you (?:can )?(?:work|make things) (?:in|with)',
  history: 'what you(?:\'ve| have)? (?:done|did)(?: (?:lately|recently|before|so far|today|for me))?|undo (?:list|history|page)|activity|past work|job history|log|list of what you did',
  documents: 'documents?(?: page| tools?)?|document helpers?',
  learn: 'learn(?:ing)?(?: page| tools?)?|school(?: page| tools?)?',
  everyday: 'every ?day(?: page| tools?)?|daily (?:tools?|helpers?)',
  automate: 'automat(?:e|ion)(?: page| tools?)?',
  coach: 'cost coach|costs?|spending|money|bill|what you(?:\'ve)? cost(?: me)?|how much you(?:\'ve)? cost(?: me)?|how much i(?:\'ve)? spen[dt](?: on you)?|expenses|usage',
  review: 'reviews?|preview page|changes to review',
  rules: 'rules|automations?|when this do that|triggers',
  skills: 'skills|routines|what i(?:\'ve| have)? taught you|what you(?:\'ve| have)? been taught|macros',
  spaces: 'setups?|layouts?|workspaces?',
  video: 'videos? page|questions about (?:a |the )?videos?|video (?:questions|helper|assistant)',
  tutorials: 'tutorials?|how-?tos?|walkthroughs?',
  quick: 'desktop tools|tool shortcuts|side panel (?:settings|options)|quick access',
  calendar: 'calendar|agenda|schedule|appointments?|diary|planner',
  movies: 'movie night|movies?|films?|movie picker',
  writing: 'writing (?:page|helper|assistant|tools)|dictation(?: page)?',
  proof: 'proof ?read(?:er|ing)(?: page| settings)?|spell(?:ing)? ?check(?:er)?',
  templates: '(?:text |my |mail )?templates?(?: page| list)?|text shortcuts|short marks|snippets',
  goals: 'goals?|goal planner|big (?:goals|plans)',
  dinner: 'dinner(?: planner| plan)?|meal plan(?:ner)?|recipes?|meals',
  paper: 'morning paper|newspaper|(?:daily )?news(?:letter)?|daily paper|headlines',
  finish: 'finish it|pattern helper|fill (?:in )?the rest(?: page)?',
  changes: 'compare files|compare (?:two )?versions|file comparison|compar(?:e|ison)(?: page)?|differences',
  manuscript: 'long documents?|long texts?|review a long (?:text|document)|manuscripts?|book editor|chapters',
  comments: '(?:document|word|pdf) comments?|comments? page|work(?:ing)? through (?:the )?comments|feedback in (?:a|my) document',
  doctor: 'spread ?sheet (?:doctor|check|checker|check-?up)|check (?:a |my )?spread ?sheets?|sheet doctor',
  browserlink: 'browser (?:link|extension|connection)s?|extensions?|browser extension settings',
  pdf: 'pdf(?: tools?| editor| page)|work on a pdf|(?:my )?signature(?: page)?',
  paperwork: 'paperwork|forms?|my details|form filler',
  translation: 'translat(?:e|ion|or)(?: (?:an? )?window| page| tool)?|(?:screen|window) translat(?:ion|or)',
  guard: 'scam (?:guard|checker|protection)|scams?|link checker|check (?:a |the )?links?',
  marks: 'mark(?:ed|ing)? (?:what matters|sentences?)(?: page)?|marks page|sentences? that matter page|highlights? page',
  webtable: 'tables? from (?:a |the )?web ?sites?|web ?(?:site)? tables?|website lists?|saved lists? from (?:the )?web(?:sites?)?',
  'carry-over': 'carry(?:ing)?[ -]?over(?: page)?|(?:values?|invoices?|receipts?) into (?:a |my )?(?:sheet|spreadsheet|excel)(?: page)?|remembered ways?(?: page)?',
  camera: 'pictures?(?: page)?|camera(?: page)?|webcam page|photo tool',
  evidence: 'evidence(?: tables?)?|tables? from (?:my )?files|document comparison|comparison tables?',
  widgets: 'widgets?(?: gallery)?|gadgets',
  memory: '(?:list of )?(?:everything|what|all|the things|things|facts)(?: (?:that )?you(?:\'ve| have)?)? (?:know|remember|learned|stored|saved|kept)(?: (?:about|of) me)?|(?:everything|what|all|the things) (?:that )?you(?:\'ve| have)? (?:know|remember|stored|saved|kept)(?: (?:about|of) me)?|memor(?:y|ies)|facts about me|about me|what is known about me',
  programs: 'programs?|programs i know|program guides?|(?:the )?(?:programs|apps) (?:that )?you(?:\'ve| have)? (?:know|learn(?:ed|t))|app guides?|guides? (?:to|for) (?:programs|apps)',
  files: 'files?|documents? (?:page|search|index)|file (?:search|index)|my files page',
  photos: '(?:my |our )?photos?(?: search| albums?| wall| page)?|photo gallery|(?:people|faces) in my photos',
  rewind: 'rewind|screen history|timeline',
  connections: 'connections?|accounts?|linked accounts?|connected (?:apps|accounts)|mail (?:account|connection|setup)s?|integrations?',
  study: 'study(?: page| cards| coach)?|flash ?cards|quiz(?:zes)?(?: page)?|decks?',
  sheets: 'work ?sheets?|practice sheets?', guides: 'study guides?|cheat ?sheets?|summaries',
  lab: 'discover|lab|simulations?|models?|experiments?|(?:visual )?lessons?',
  sidekick: '(?:game |gaming )?sidekick|(?:game help(?:er)?|help (?:in|with) (?:a |my )?games?)', play: 'play|desktop play|play page|games? with you',
  web: '(?:background|own) browser|browser you use|web page of your own',
  learned: 'what you(?:\'ve| have)? learn(?:ed|t)(?: from me)?|lessons learn(?:ed|t)|corrections|what i(?:\'ve)? corrected|mistakes|learn(?:ed|t)(?: page| list)?',
  settings: 'settings|preferences|options|configuration|setup page|control panel',
  quicker: '(?:the )?(?:quicker|faster) ways?(?: page)?|(?:my |the )?(?:keyboard )?shortcuts? (?:page|i(?:\'ve| have)? learn(?:ed|t))|time saved',
  news: 'what(?:\'s| is) new|release notes|changes in this version|update notes|new features|changelog',
  privacy: 'privacy(?: page)?|data|what you send|what (?:is|gets) sent(?: to openai)?|security|what leaves (?:this|my) pc',
};
/** The parts of Settings and of Personalize, which are no pages of their own. */
const SECTIONS = {
  's-look': 'looks?|appearance|colou?rs?|themes?|dark (?:mode|and light)|display',
  's-easier': 'accessibility|ease of access|text(?: size)?|captions?(?: settings)?|easier to (?:see|hear|use)|vision|hearing',
  's-ring': '(?:at (?:my|the) mouse|(?:mouse |pointer )?ring(?: at the mouse)?|right[- ]?click(?: menu)?|context menu)',
  's-voice': 'voice|speech|speaking|sound|sounds|audio|microphone|mic|listening|conversation|talking|volume',
  's-wake': '(?:hey bob|wake ?-?(?:up )?word|waking(?: up)?|wake(?: up)?)',
  's-work': 'work|working|how you work|behaviou?r|permissions?|approvals?|safety|asking|mouse|browser',
  's-write': 'writing|writing style|typing|live typing|tone',
  's-cost': 'costs?|pace(?: and costs?)?|limits?|spending(?: limits?)?|budget|money|speed',
  's-you': 'about me|personal|instructions|town|location|weather|temperature|units?',
  's-start': 'start(?:-?up)?|updates?|start and updates|version|autostart',
  's-keys': 'shortcuts?|hot ?keys?|keyboard(?: shortcuts?)?|keys',
  's-key': '(?:openai |api )?key|openai(?: account)?|api(?: key)?|account',
};
const TABS = {
  Look: 'personali[sz](?:e|ation|ing)(?: (?:bob|yourself|page|you))?|customi[sz](?:e|ation|ing)(?: (?:bob|yourself|page|you))?|window (?:style|look)s?|looks? editor|style editor|start backdrops?',
  Start: 'start (?:page )?layout|home (?:page )?layout|shortcut layout|sidebar(?: layout)?|start page settings',
  Working: 'working (?:look|style|ring|frame|light|animations?)|work animations?|pointer(?: style| look)?|screen (?:frame|ring)|reading light',
};

const titleOf = (id) => `the part “${require('./catalogue').catalogue().titles.get(id) || 'Settings'}” of my settings`;

let known = null;
function all() {
  if (known) return known;
  const js = fs.readFileSync(path.join(__dirname, '../../renderer/home.js'), 'utf8'), list = js.slice(js.indexOf('const PAGES = ['), js.indexOf('\n];', js.indexOf('const PAGES = [')));
  const pages = [...list.matchAll(/\{ name: '([\w-]+)', title: '([^']+)'([^\n]*)/g)].map(([, name, title, more]) => ({ name, title, leaf: /leaf: '([^']+)'/.exec(more)?.[1], alone: /alone: true/.test(more) })).filter((p) => !p.alone);
  const word = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/,/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  known = {
    pages: pages.map((p) => ({ ...p, say: new RegExp(`^(?:${[...new Set([p.title, p.leaf, ...(ROUTES[p.name] || [])].filter(Boolean).map(word))].join('|')}|${ALSO[p.name] || word(p.title)})$`, 'i') })),
    parts: [
      ...Object.entries(SECTIONS).map(([id, say]) => ({ place: `settings#${id}`, say: new RegExp(`^(?:${say})$`, 'i'), id })),
      ...Object.entries(TABS).map(([tab, say]) => ({ place: `start#personalize-${tab}`, title: `Personalize · ${tab}`, say: new RegExp(`^(?:${say})$`, 'i'), tab })),
    ],
  };
  return known;
}

const GO = /^(?:open(?: up)?|show(?: me)?|go (?:back )?to|get me to|take me (?:back )?to|bring me to|switch to|bring up|pull up|let me see|let me (?:have a )?look at|i(?: want| need|'d like) to see|jump to|display|launch|where(?:'s| is| are)|where can i (?:find|see)|where do i (?:find|see)|how do i get to|have a look at) (.+)$/;
const OWN = /^(?:your|bob's|bobs|bob|your own) |\b(?:in|inside|on) (?:your (?:window|menu|app|settings)|bob)$/, KIND = / (?:page|tab|screen|section|part|menu|panel|area|list)$/;
/** Names that a program or a folder may have as well. Alone they are not taken: “open settings” may be those of Windows. */
const ELSEWHERE = /^(?:documents?|programs?|learn(?:ing)?|every ?day|automation|pictures?|play|settings|preferences|options|configuration|control panel|calendar|agenda|schedule|appointments?|diary|planner|files?|camera|webcam|photos?|tasks?|reminders|timers|alarms|history|activity|log|start|home|overview|movies?|films?|news|headlines|forms?|accounts?|mail .*|money|bill|costs?|expenses|usage|data|security|models?|recipes?|meals|summaries|work ?sheets?|flash ?cards|browser(?! (?:link|connection)s?$) .*|extensions?|documents? .*|skills|routines|rules|layouts?|lessons?|quiz.*|decks?|photos? .*|snippets|games?.*|differences|chapters|privacy|study|discover|translat.*|gadgets|connections?|integrations?|memor(?:y|ies)|dashboard|jobs|main menu|dinner|mistakes|newspaper|what's new|new features|appearance|personali[sz]e|customi[sz]e|themes|my details|setups?|workspaces?|lab|triggers|macros|timeline|to-?dos?|to-?do list|task list|writing|paperwork)$/i;

/** Names that everybody knows as something else: a browser, a site, the folder Videos. They are his only with “your”, “Bob's” or “page”. */
const ANYBODYS = /^(?:(?:web |internet )?browsers?|(?:world wide )?web|internet|maps?|google (?:maps|drive)|videos?)$/i;

/** @param how { here: his window is in front, so that a plain name means his  } @returns { place, name, page } where in his window it is, or null when no page is named or it may not be his */
function pageFor(s, { here = false } = {}) {
  if (/^what(?:'s| is) new(?: (?:in|with|about) (?:you|bob|(?:bob )?\d(?:\.\d)?))?\??$/.test(s)) return { place: 'news', page: 'news', name: 'What’s new' }; // a model knows nothing of his newest version; “in this version” is for ../parts/updates.js, which tells it
  if (/^(?:which|what) programs can you (?:use|work (?:in|with)|make things (?:in|with))\??$/.test(s)) return { ...pageFor('open your studio', { here }), makes: true };
  if (/^what (?:else |things )?can you (?:make|build|create)(?: for me)?\??$/.test(s)) return { ...pageFor('open your studio', { here }), makes: true }; // the page shows it, and what is here and what is missing is said, see ../parts/craft.js
  const m = GO.exec(s), { pages, parts } = all();
  let words = (m ? m[1] : s).replace(/,/g, '').trim();
  // What has an answer of its own, and not only a page: what he did just now, what he has learned, the guides one has made.
  if (/^show (?:me )?your history$/.test(s) || /^show\b/.test(s) && !OWN.test(words) && /^(?:what you(?:'ve| have)? (?:just )?(?:did|done|changed|learn(?:ed|t))(?: (?:today|yesterday|just now|this .+|for me|from me))?|(?:me )?(?:what|everything|all) (?:that )?you (?:know|remember)(?: about me)?|(?:me )?my (?:study guides?|work ?sheets?|flash ?cards|decks?|tutorials?|tasks?|reminders|rules|skills|widgets))$/.test(words)) return null;
  const owned = here || OWN.test(words) || /^(?:what|everything|all|the things|facts)\b.*\b(?:you|about me)\b/.test(words);
  if (!m && !(owned && KIND.test(words)) && !/ settings$/.test(words)) return null; // “just the first page” is one of their letter
  if (!OWN.test(words) && / tab$/.test(words)) return null; // that of a browser or a table
  if (!OWN.test(words) && /^(?:the )?(?:start menu|control panel|home screen|main menu|desktop)$/.test(words)) return null; // those of Windows
  words = words.replace(OWN, '').replace(OWN, '').replace(/^(?:the |my |page (?:with|of|about|for) )+/, '').replace(/^(?:your|bob's) /, '').trim();
  const kind = KIND.test(words) || /^(?:the )?page (?:with|of|about|for) /.test(m ? m[1] : s), bare = words.replace(KIND, '');
  const set = / settings?$/.test(bare) || /^settings? (?:for|of|about) /.test(bare), topic = bare.replace(/ settings?$/, '').replace(/^settings? (?:for|of|about) (?:your |the )?/, '');
  // “Voice settings”: the part of Settings, unless a page of that name has them.
  if (set && topic !== bare) {
    const part = parts.find((p) => p.say.test(topic));
    if (part && (owned || !/^(?:sounds?|audio|display|mouse|keyboard|privacy|microphone|mic|location|weather|updates?|themes?|browser|account|start-?up|volume|dark mode|autostart|vision|accessibility|ease of access)$/.test(topic))) return { place: part.place, part: part.id, name: part.title || '' };
    if (owned || kind) { const page = pages.find((p) => p.say.test(topic)); if (page) return { place: page.name, page: page.name, name: page.title }; }
    return null;
  }
  const page = pages.find((p) => p.say.test(bare)) || pages.find((p) => p.say.test(words));
  if (page && (owned || kind || !(ELSEWHERE.test(bare) || ANYBODYS.test(bare) || (!here && /\bthe goals\b/.test(s))))) return { place: page.name, page: page.name, name: page.title };
  const part = parts.find((p) => p.say.test(bare));
  return part && (owned || kind || part.tab || /^(?:accessibility|ease of access)$/.test(bare)) ? { place: part.place, part: part.id || part.tab, name: part.title || titleOf(part.id) } : null;
}

module.exports = { pageFor, all, SECTIONS, TABS };
