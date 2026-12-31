// What one can ask of Bob, as a list to pick from while typing. "/" shows all of it.
// A line either says something as it stands (`say`, with `review` for an editable draft), begins a sentence for the user to finish (`fill`),
// or opens something (`send`). `page` names the part of Bob's window that it needs.
import { ABILITIES } from './abilities.js';

const OWN = [
  { group: 'Do', icon: 'review', text: 'Show me first', fill: 'Show me first, ', words: 'review preview changes before approve plan', page: 'review' },
  { group: 'Do', icon: 'camera', text: 'Ask about a photo', send: 'island:home', data: 'camera', words: 'webcam camera picture scan receipt circuit homework snapshot', page: 'camera' },
  { group: 'Do', icon: 'quick', text: 'Side panel', send: 'island:home', data: 'quick', words: 'desktop tools pin widgets side panel voice steps everyday guide quick access', page: 'quick' },
  { group: 'Do', icon: 'flow', text: 'Open the Workshop', send: 'island:home', data: 'crew', words: 'jobs progress multitask parallel monitor', page: 'crew' },
  { group: 'Do', icon: 'open', text: 'Open an app or a site', fill: 'Open ', words: 'start launch go to website program' },
  // These key requests only bring up the Windows surface. Never append an
  // executable, command line, search string or confirmation keystroke.
  { group: 'Do', icon: 'keys', text: 'Open the Run dialog', say: 'Open the Run dialog', review: true, words: 'windows run menu box launcher press win r' },
  { group: 'Do', icon: 'search', text: 'Open Windows Search', say: 'Open Windows Search', review: true, words: 'the start menu search bar box field press win s' },
  { group: 'Do', icon: 'folder', text: 'Open File Explorer', say: 'Open File Explorer', review: true, words: 'windows files folders browser' },
  { group: 'Do', icon: 'folder', text: 'Open Downloads', say: 'Open my Downloads', review: true, words: 'folder files downloaded' },
  { group: 'Do', icon: 'camera', text: 'Take a screenshot', say: 'Take a screenshot', words: 'picture capture' },
  { group: 'Do', icon: 'camera', text: 'Take a partial screenshot', say: 'Take a partial screenshot', review: true, words: 'snip cropped crop capture area part of screen' },
  { group: 'Do', icon: 'window', text: 'Put two windows side by side', fill: 'Put these side by side: ', words: 'split arrange' },
  { group: 'Do', icon: 'page', text: 'Copy the text from this window', say: 'Copy the text from this window', words: 'ocr scan picture screenshot read letters' },
  { group: 'Do', icon: 'page', text: 'Copy the text from the picture I copied', say: 'Copy the text from the picture I copied', words: 'ocr scan screenshot photo read' },
  { group: 'Do', icon: 'layout', text: 'Open one of my setups', fill: 'Set up for ', words: 'workspace layout windows school work', page: 'spaces' },
  { group: 'Do', icon: 'flow', text: 'Do several things while I work', fill: 'While I work, ', words: 'multitask jobs background at once workshop', page: 'crew' },
  { group: 'Do', icon: 'goals', text: 'Get something big done', fill: 'Get me ready for ', words: 'goal goals plan project trip party exam deadline prepare steps', page: 'goals' },
  { group: 'Do', icon: 'goals', text: 'Goals', send: 'island:home', data: 'goals', words: 'what is next my steps plan progress how far', page: 'goals' },
  { group: 'Do', icon: 'globe', text: 'Look something up while I work', fill: 'In the background, find ', words: 'web research browser compare', page: 'web' },
  { group: 'Do', icon: 'copy', text: 'Combine the PDFs I selected', say: 'Combine these PDFs', words: 'merge join split pages files pictures' },
  { group: 'Do', icon: 'page', text: 'Make a file smaller', say: 'Compress this file', words: 'compress shrink reduce size pdf photo mail' },
  { group: 'Do', icon: 'flow', text: 'Convert the files I selected', fill: 'Convert these files to ', words: 'jpg png pdf excel csv text heic picture' },
  { group: 'Do', icon: 'folder', text: 'Tidy my Downloads', say: 'Tidy my Downloads folder by kind', words: 'organize sort clean up folders desktop files' },
  { group: 'Do', icon: 'search', text: 'Find duplicate files', say: 'Find duplicate files', words: 'double copies same clean up photos' },
  { group: 'Do', icon: 'chart', text: 'What fills up my disk?', say: 'What’s filling up my disk?', words: 'storage space full large files folders' },
  { group: 'Do', icon: 'undo', text: 'Undo the last job', say: 'Undo everything you just did', words: 'take back revert', page: 'history' },
  { group: 'Ask', icon: 'eye', text: 'What’s on my screen?', say: 'What’s on my screen?', words: 'see look explain' },
  // Control lookup and changing the window mode require direct user intent.
  // Offer local guidance for those gestures, never replay a privileged command.
  { group: 'Ask', icon: 'eye', text: 'Pointer lens help', say: 'How do I use Pointer lens?', review: true, words: 'show nearby controls buttons click near around my mouse cursor pointer' },
  { group: 'Ask', icon: 'bell', text: 'Button alert help', say: 'How do I set up a button alert?', review: true, words: 'alerts notify watch when buttons ready enabled available appears' },
  { group: 'Ask', icon: 'whole', text: 'Full screen help', say: 'How can I make Bob full screen?', review: true, words: 'fullscreen maximize enlarge f11 restore window mode make bob go enter exit' },
  { group: 'Ask', icon: 'page', text: 'Summarize this page', say: 'Summarize this page', words: 'short tldr read' },
  { group: 'Ask', icon: 'folder', text: 'Ask my own files', fill: 'What do my files say about ', words: 'documents search find pdf', page: 'files' },
  { group: 'Ask', icon: 'folder', text: 'Your files', send: 'island:home', data: 'files', words: 'documents folders search pdf ask library', page: 'files' },
  { group: 'Ask', icon: 'calendar', text: 'Calendar', send: 'island:home', data: 'calendar', words: 'appointments agenda schedule date events month week appointments planner', page: 'calendar' },
  { group: 'Ask', icon: 'movies', text: 'Movie night', send: 'island:home', data: 'movies', words: 'film pick watch series family cinema streaming television tv tonight', page: 'movies' },
  { group: 'Ask', icon: 'writing', text: 'Writing help', send: 'island:home', data: 'writing', words: 'help me while I write suggestions clean dictation write this style snippets keyboard Word Gmail Notepad', page: 'writing' },
  { group: 'Ask', icon: 'proof', text: 'Proofreader', send: 'island:home', data: 'proof', words: 'spelling spell check typos mistakes grammar proofread underline dictionary', page: 'proof' },
  { group: 'Ask', icon: 'templates', text: 'Templates', send: 'island:home', data: 'templates', words: 'template snippets short marks text shortcuts gaps offer mail boilerplate expand', page: 'templates' },
  { group: 'Ask', icon: 'dinner', text: 'Dinner planner', send: 'island:home', data: 'dinner', words: 'meals weekly planning supper tonight recipes plates fridge shopping list cooking menu groceries grocery checklist pantry match ingredients', page: 'dinner' },
  { group: 'Ask', icon: 'paper', text: 'Morning paper', send: 'island:home', data: 'paper', words: 'newspaper news rss atom feeds sports daily briefing', page: 'paper' },
  { group: 'Ask', icon: 'finish', text: 'Fill in the rest', send: 'island:home', data: 'finish', words: 'finish it you start he finishes learn examples table list folder spreadsheet patterns', page: 'finish' },
  { group: 'Ask', icon: 'evidence', text: 'Table from files', send: 'island:home', data: 'evidence', words: 'evidence tables compare documents files invoices contracts pdf quotes source spreadsheet csv', page: 'evidence' },
  { group: 'Ask', icon: 'changes', text: 'Compare two versions', send: 'island:home', data: 'changes', words: 'compare files differences changes contract word pdf excel', page: 'changes' },
  { group: 'Ask', icon: 'manuscript', text: 'Review a long text', send: 'island:home', data: 'manuscript', words: 'long documents manuscript chapters proofread thesis book report', page: 'manuscript' },
  { group: 'Ask', icon: 'comments', text: 'Work through comments', send: 'island:home', data: 'comments', words: 'comments document word pdf google docs review feedback remarks replies resolve tracked changes suggestions', page: 'comments' },
  { group: 'Ask', icon: 'doctor', text: 'Check a spreadsheet', send: 'island:home', data: 'doctor', words: 'spreadsheet doctor excel workbook formulas mistakes errors check audit sums explain sheet', page: 'doctor' },
  { group: 'Ask', icon: 'pdf', text: 'Work on a PDF', send: 'island:home', data: 'pdf', words: 'sign signature black out redact edit change text stamp page numbers reorder scan straighten searchable word smaller compress', page: 'pdf' },
  { group: 'Ask', icon: 'paperwork', text: 'Fill in a form', send: 'island:home', data: 'paperwork', words: 'paperwork my details fill web form pdf scan contact address', page: 'paperwork' },
  { group: 'Ask', icon: 'guard', text: 'Check a link', send: 'island:home', data: 'guard', words: 'scam guard is this real check mail fraud password site phishing', page: 'guard' },
  { group: 'Ask', icon: 'marks', text: 'Mark what matters', send: 'island:home', data: 'marks', words: 'highlight important sentences key points article contract pdf word reading marker', page: 'marks' },
  { group: 'Ask', icon: 'map', text: 'Maps', send: 'island:home', data: 'map', words: 'relationships folders notes groups projects', page: 'map' },
  { group: 'Ask', icon: 'drive', text: 'Google Drive', send: 'island:home', data: 'drive', words: 'files docs sheets', page: 'drive' },
  { group: 'Ask', icon: 'pc-doctor', text: 'PC Doctor', send: 'island:home', data: 'pc-doctor', words: 'crash restart windows blue screen diagnostic reliability error code', page: 'pc-doctor' },
  { group: 'Ask', icon: 'trips', text: 'Trip Keeper', send: 'island:home', data: 'trips', words: 'flight hotel airline booking tickets train trip timeline plan itinerary', page: 'trips' },
  { group: 'Ask', icon: 'detective', text: 'Number Detective', send: 'island:home', data: 'detective', words: 'numbers csv excel spreadsheet analysis questions charts totals joins', page: 'detective' },
  { group: 'Ask', icon: 'compare-tabs', text: 'Compare tabs', send: 'island:home', data: 'compare-tabs', words: 'prices deals compare options', page: 'compare-tabs' },
  { group: 'Ask', icon: 'carry', text: 'Carry over', send: 'island:home', data: 'carry-over', words: 'put copy enter transfer invoice receipt into sheet form calendar list expenses', page: 'carry-over' },
  { group: 'Ask', icon: 'webtable', text: 'Table from a website', send: 'island:home', data: 'webtable', words: 'website list table scrape extract rows columns excel csv google sheets', page: 'webtable' },
  { group: 'Ask', icon: 'aides', text: 'AI projects', send: 'island:home', data: 'aides', words: 'plan steps chatgpt claude gemini codex prompt together build', page: 'aides' },
  { group: 'Ask', icon: 'translation', text: 'Translate a window', send: 'island:home', data: 'translation', words: 'translate screen language original overlay cost', page: 'translation' },
  { group: 'Ask', icon: 'sidekick', text: 'Help in a game', send: 'island:home', data: 'sidekick', words: 'game sidekick stuck game nudge hint quest build weak spot', page: 'sidekick' },
  { group: 'Ask', icon: 'desktopPlay', text: 'Play', send: 'island:home', data: 'play', words: 'desktop play come out and play companion desktop go home', page: 'play' },
  { group: 'Ask', icon: 'sun', text: 'What’s the weather?', say: 'What’s the weather?', words: 'rain forecast' },
  { group: 'Ask', icon: 'spark', text: 'What’s the score?', say: 'What’s the score?', words: 'game team sports win nba nfl nhl' },
  { group: 'Learn', icon: 'compass', text: 'Discover', send: 'island:home', data: 'lab', words: 'interactive experiments visual lessons learn explore teach me diagrams step by step', page: 'lab' },
  { group: 'Learn', icon: 'quiz', text: 'Study cards', send: 'island:home', data: 'study', words: 'quiz review flashcards', page: 'study' },
  { group: 'Learn', icon: 'book', text: 'Study guides', send: 'island:home', data: 'guides', words: 'reading exam school', page: 'guides' },
  { group: 'Learn', icon: 'text', text: 'Worksheets', send: 'island:home', data: 'sheets', words: 'practice test homework', page: 'sheets' },
  { group: 'Learn', icon: 'video', text: 'Ask about a video', send: 'island:home', data: 'video', words: 'youtube vimeo main points tutorial follow steps', page: 'video' },
  { group: 'Learn', icon: 'clapper', text: 'Tutorials', send: 'island:home', data: 'tutorials', words: 'record instructions', page: 'tutorials' },
  { group: 'Show', icon: 'flow', text: 'Draw a flowchart', fill: 'Draw a flowchart of ', words: 'diagram process steps' },
  { group: 'Show', icon: 'chart', text: 'Make a chart', fill: 'Make a chart of ', words: 'graph bars pie numbers' },
  { group: 'Show', icon: 'brush', text: 'Draw a picture', fill: 'Draw ', words: 'image paint logo art' },
  { group: 'Show', icon: 'brush', text: 'Draw in Paint', fill: 'In Paint, draw ', words: 'microsoft ms paint mspaint image picture sketch an apple art' },
  { group: 'Show', icon: 'brush', text: 'Open Paint', say: 'Open Paint', review: true, words: 'microsoft ms paint mspaint app launch' },
  { group: 'Show', icon: 'text', text: 'Type something out live', fill: 'Type out live, like a person: ', words: 'human typing document letter story write realistic' },
  { group: 'Show', icon: 'eye', text: 'Show me how to do something here', fill: 'Show me how to ', words: 'help explain guide point' },
  { group: 'On screen', icon: 'tasks', text: 'Make a checklist', fill: 'Make a checklist with ', words: 'list shopping packing todo widget', page: 'widgets' },
  { group: 'On screen', icon: 'clock', text: 'Start a stopwatch', say: 'Start a stopwatch', words: 'time lap widget', page: 'widgets' },
  { group: 'On screen', icon: 'page', text: 'Put up a sticky note', fill: 'Make a sticky note that says ', words: 'post-it write widget', page: 'widgets' },
  { group: 'On screen', icon: 'sun', text: 'Start my day', say: 'Start my day', words: 'morning briefing calendar', page: 'widgets' },
  { group: 'On screen', icon: 'text', text: 'Start a meeting', say: 'Start a meeting', words: 'agenda notes action items minutes', page: 'widgets' },
  { group: 'On screen', icon: 'eye', text: 'Help me focus', fill: 'Help me focus on ', words: 'pomodoro work concentrate timer', page: 'widgets' },
  { group: 'On screen', icon: 'tasks', text: 'All widgets', send: 'island:home', data: 'widgets', words: 'counter habits countdown clock colour font', page: 'widgets' },
  { group: 'Remember', icon: 'bell', text: 'Remind me', fill: 'Remind me to ', words: 'reminder task at' },
  { group: 'Remember', icon: 'clock', text: 'Set a timer', fill: 'Set a timer for ', words: 'alarm minutes' },
  { group: 'Remember', icon: 'memory', text: 'Remember something about me', fill: 'Remember that ', words: 'memory know fact', page: 'memory' },
  { group: 'Remember', icon: 'spark', text: 'What you’ve learned from me', send: 'island:home', data: 'learned', words: 'lessons corrections mistakes', page: 'learned' },
  { group: 'Remember', icon: 'keys', text: 'Quicker ways', send: 'island:home', data: 'quicker', words: 'keyboard shortcuts keys faster time saved', page: 'quicker' },
  { group: 'Remember', icon: 'layout', text: 'Save my windows as a setup', fill: 'Save this setup as ', words: 'workspace layout programs tabs arrange', page: 'spaces' },
  { group: 'Remember', icon: 'teach', text: 'Teach me a skill', say: 'Watch how I do this', words: 'learn record show skills', page: 'skills' },
  { group: 'Bob', icon: 'mail', text: 'Connect mail, calendar and apps', send: 'island:home', data: 'connections', words: 'gmail outlook', page: 'connections' },
  { group: 'Bob', icon: 'tasks', text: 'My tasks', send: 'island:tasks', words: 'list reminders todo' },
  { group: 'Bob', icon: 'clock', text: 'What you did lately', send: 'island:home', data: 'history', words: 'history undo', page: 'history' },
  { group: 'Bob', icon: 'money', text: 'What did that cost?', say: 'How much did that cost?', words: 'price spent money' },
  { group: 'Bob', icon: 'money', text: 'Cost', send: 'island:home', data: 'coach', words: 'cost coach spending prices savings budget lower costs', page: 'coach' },
  { group: 'Bob', icon: 'settings', text: 'Settings', send: 'island:settings', words: 'options preferences voice look key' },
  { group: 'Bob', icon: 'ring', text: 'Ring at your mouse', send: 'island:home', data: 'settings#s-ring', words: 'radial menu pointer side button places arrange right-click ask bob' },
  { group: 'Bob', icon: 'bolt', text: 'When this, do that', send: 'island:home', data: 'rules', words: 'automation rules when this do that automatic schedule', page: 'rules' },
  { group: 'Bob', icon: 'skill', text: 'Skills', send: 'island:home', data: 'skills', words: 'teach learn record routine show once', page: 'skills' },
  { group: 'Bob', icon: 'browserlink', text: 'Browser link', send: 'island:home', data: 'browserlink', words: 'extension chrome edge firefox tabs', page: 'browserlink' },
  { group: 'Bob', icon: 'programs', text: 'Programs I know', send: 'island:home', data: 'programs', words: 'program guides learn this program menus shortcuts', page: 'programs' },
  { group: 'Bob', icon: 'layout', text: 'Setups', send: 'island:home', data: 'spaces', words: 'restore workspace windows layouts', page: 'spaces' },
  { group: 'Bob', icon: 'photos', text: 'Your photos', send: 'island:home', data: 'photos', words: 'photo search find pictures album duplicates people', page: 'photos' },
  { group: 'Bob', icon: 'rewind', text: 'Rewind', send: 'island:home', data: 'rewind', words: 'timeline yesterday history', page: 'rewind' },
];
// Under each heading what has no page of its own comes last: a tool that has one goes before it.
const HEADINGS = [...new Set(OWN.map((c) => c.group))];
export const COMMANDS = HEADINGS.flatMap((group) => [...OWN, ...ABILITIES].filter((c) => c.group === group));
// What to see first in an empty box, before anything is typed
const FIRST = ['What’s on my screen?', 'Open an app or a site', 'Remind me', 'Draw a flowchart', 'Look something up while I work', 'Summarize this page'];

const plain = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
const said = (icon, group) => (text) => ({ group, icon, text, say: text });

/**
 * @param typed   what is in the box
 * @param pages   the parts of Bob's window that are there
 * @param fitting ideas for the program in front
 * @param recent  what was typed before, newest first
 * @returns lines, each with a `group`; a line with `first` starts one, for its heading
 */
export function palette(typed, { pages = [], fitting = [], recent = [] } = {}) {
  const all = typed.trimStart().startsWith('/'), words = plain(typed).split(/\s+/).filter(Boolean);
  const known = COMMANDS.filter((c) => !c.page || pages.includes(c.page));
  const here = fitting.map(said('spark', 'Here')), before = recent.map(said('clock', 'Before'));
  let list;
  if (!all && !words.length) list = [...here.slice(0, 3), ...FIRST.map((t) => known.find((c) => c.text === t)).filter(Boolean)].slice(0, 6);
  else {
    // Every word typed has to begin one of its words. Those that match by name come before those that match by meaning.
    const fits = (s) => words.every((w) => plain(s).split(/\s+/).some((h) => h.startsWith(w)));
    const pool = all ? [...here, ...known] : [...before, ...here, ...known];
    const named = pool.filter((c) => fits(c.text)), meant = pool.filter((c) => !named.includes(c) && fits(`${c.text} ${c.words || ''} ${c.group}`));
    list = all && !words.length ? pool : [...named, ...meant];
    const seen = new Set(all ? [] : [plain(typed)]); // what is there already need not be offered
    list = list.filter((c) => !seen.has(plain(c.text)) && seen.add(plain(c.text)));
    if (!all) list = list.slice(0, 5);
  }
  const headed = all && !words.length;
  return list.map((c, i) => ({ ...c, first: headed && c.group !== list[i - 1]?.group }));
}
