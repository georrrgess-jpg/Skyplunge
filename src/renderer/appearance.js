// One set of choices for the preview, Start, the bar and the click-through overlay.
// Save only known page identifiers, never drafts, document names or live activity.
import { THEMES } from './themes.js';

/** Every page that is a tool: its name and one line on what it does. The overviews (home/overview.js), Start, the list at the
 *  left and Personalize all take them from here. The name is the one in the list of pages in home.js. */
export const TOOLS = {
  lab: ['Discover', 'See how something works, hands-on'],
  widgets: ['Widgets', 'Timers, lists and notes on your screen'],
  changes: ['Compare two versions', 'What changed between two files, in plain words'],
  sheets: ['Worksheets', 'Practice on paper or on screen, checked for you'],
  evidence: ['Table from files', 'Dates, names and totals out of many files'],
  manuscript: ['Review a long text', 'Go through a book, thesis or report'],
  comments: ['Work through comments', 'Settle the comments in a document, one by one'],
  doctor: ['Check a spreadsheet', 'Find slips in formulas and sums, and repair a copy'],
  pdf: ['Work on a PDF', 'Sign it, black something out, change a word'],
  paperwork: ['Fill in a form', 'With the details you gave me, on paper or online'],
  'carry-over': ['Carry over', 'What a paper or window says goes into your sheet, form or calendar'],
  study: ['Study', 'Learn anything by heart with cards'],
  guides: ['Study guides', 'Your notes, short and in order'],
  video: ['Videos', 'Ask about a video, or have me do what it shows'],
  tutorials: ['Tutorials', 'Record a job once, get a guide with pictures'],
  calendar: ['Calendar', 'Your appointments and open times'],
  paper: ['Morning paper', 'The news you care about, on one front page'],
  dinner: ['Dinner planner', 'A week of dinners and the shopping list'],
  movies: ['Movie night', 'A film that suits everybody on the sofa'],
  files: ['Your files', 'Ask what stands in your own documents'],
  photos: ['Your photos', 'Find a photo by what’s on it, where or when'],
  rewind: ['Rewind', 'Find something you had open before'],
  translation: ['Translate a window', 'Read a program or page in your language'],
  marks: ['Mark what matters', 'The few sentences that count in what you read'],
  map: ['Maps', 'Explore connections, duplicates and gaps across your files'],
  drive: ['Google Drive', 'Find a file or suggest edits in Docs and Sheets'],
  'pc-doctor': ['PC Doctor', 'Explain a crash and check what changed'],
  'trips': ['Trip Keeper', 'Keep tickets, local times and travel changes together'],
  'detective': ['Number Detective', 'Ask questions across spreadsheets and check the numbers'],
  'compare-tabs': ['Compare tabs', 'See differences, check sources and track a price'],
  webtable: ['Table from a website', 'A list on a page becomes a table, and I look again when you like'],
  guard: ['Check a link', 'Find out whether a page or message is real'],
  writing: ['Writing help', 'Suggestions and typing in any program'],
  proof: ['Proofreader', 'Thin lines under what looks wrong'],
  templates: ['Templates', 'A short mark becomes a whole text'],
  camera: ['Pictures', 'Ask about a photo or something you hold up'],
  play: ['Play', 'I come out on your desktop, or help in a game'],
  sidekick: ['Help in a game', 'A small clue when you’re stuck'],
  rules: ['When this, do that', 'Things I do by myself when something happens'],
  skills: ['Skills', 'Show me a job once, and I do it from then on'],
  spaces: ['Setups', 'All your windows back in their places'],
  connections: ['Connections', 'Mail, calendar and other accounts'],
  browserlink: ['Browser link', 'Let me work in the tabs you have open'],
  finish: ['Fill in the rest', 'Show me two rows, and I fill in the others'],
  goals: ['Goals', 'Something large, planned and carried through, day by day'],
  aides: ['AI projects', 'Plan something with me and other AIs, step by step'],
  crew: ['Workshop', 'See what I am working on'],
  history: ['History', 'What I did, and how to take it back'],
  learned: ['What I’ve learned', 'What you corrected, and what I do now'],
  quicker: ['Quicker ways', 'Keys for what you press most, and the time they save'],
  programs: ['Programs I know', 'What I know about each program you use'],
};
/** The four that show best what he is good for: they stand on Start until something was used. */
export const BEST = ['lab', 'widgets', 'changes', 'sheets'];
const EARLIER = ['paperwork', 'translation', 'guard', 'camera', 'evidence', 'review', 'sidekick', 'play']; // what earlier versions chose for everybody
export const choices = {
  window: ['glow', 'solid', 'tinted', 'split'],
  windowColor: ['match', ...THEMES.map((t) => t.a)],
  scene: ['horizon', 'orbit', 'plain'],
  layout: ['cards', 'rows', 'compact'],
  work: ['pulse', 'steady', 'classic'],
  frame: ['aurora', 'progress', 'quiet', 'classic'],
  marker: ['gold', 'sky', 'mint', 'rose'],
  pointer: ['prism', 'scope', 'classic', 'pen'],
  scale: ['normal', 'small', 'large'],
};
/** What each of them is called: on Personalize, and by Bob himself. `values` stand in the order of `choices`. */
export const LABELS = {
  window: { tab: 'Look', name: 'Window style', values: ['Glow', 'Solid', 'Tinted', 'Split'] },
  windowColor: { tab: 'Look', name: 'Window color', values: ['Match me', ...THEMES.map((t) => t.name)] },
  singleColor: { tab: 'Look', name: 'One color for all icons' },
  scene: { tab: 'Look', name: 'Start backdrop', values: ['Horizon', 'Orbit', 'Minimal'] },
  layout: { tab: 'Start', name: 'Tools on Start', values: ['Cards', 'Rows', 'Compact'] },
  iconsOnly: { tab: 'Start', name: 'Use a narrow sidebar even in wide windows' },
  recap: { tab: 'Start', name: 'Today and recent work' },
  todayFirst: { tab: 'Start', name: 'Today above the tools' },
  ideas: { tab: 'Start', name: 'Suggestions and setup tips' },
  week: { tab: 'Start', name: 'What this week cost' },
  frame: { tab: 'Working', name: 'Screen frame', values: ['Aurora', 'Progress', 'Quiet', 'Classic'] },
  edges: { tab: 'Working', name: 'Light the screen edges while working' },
  activity: { tab: 'Working', name: 'Show the current action and step at the edge' },
  marker: { tab: 'Working', name: 'Reading light', values: ['Gold', 'Sky', 'Mint', 'Rose'] },
  pointer: { tab: 'Working', name: 'My pointer', values: ['Prism', 'Target', 'Arrow', 'Pen'] },
  scale: { tab: 'Working', name: 'Pointer size', values: ['Regular', 'Small', 'Large'] },
  halo: { tab: 'Working', name: 'Glow around the pointer' },
  rings: { tab: 'Working', name: 'Mark each click' },
  work: { tab: 'Working', name: 'Activity on the toolbar', values: ['Pulse', 'Steady', 'Classic'] },
  follow: { tab: 'Working', name: 'Keep the plan open while I work' },
};
export const switches = { singleColor: false, iconsOnly: false, todayFirst: true, recap: true, ideas: true, week: true, halo: true, rings: true, edges: true, activity: true, follow: false };
export function styleOf(raw) {
  const style = {};
  for (const [key, values] of Object.entries(choices)) style[key] = values.includes(raw?.[key]) ? raw[key] : values[0];
  for (const [key, fallback] of Object.entries(switches)) style[key] = typeof raw?.[key] === 'boolean' ? raw[key] : fallback;
  const pins = Array.isArray(raw?.pins) ? raw.pins.filter((id) => typeof id === 'string') : [];
  // None pinned is an answer too: then what was used last stands there. The eight that everybody once had were nobody's choice.
  style.pins = pins.length === EARLIER.length && EARLIER.every((id, i) => pins[i] === id) ? [] : [...new Set(pins)].filter((id) => Object.hasOwn(TOOLS, id)).slice(0, 12);
  return style;
}

export function dressHome(style) {
  const root = document.documentElement;
  root.dataset.window = style.window;
  const palette = THEMES.find((t) => t.a === style.windowColor);
  // Keep Bob and the desktop tools in his own colors when only Home changes.
  root.style.setProperty('--window-a', palette?.a || 'var(--bob)');
  root.style.setProperty('--window-b', palette?.b || 'var(--bob-2)');
  root.style.setProperty('--window-c', palette?.c || 'var(--bob-3)');
  root.classList.toggle('single-color', style.singleColor);
  root.dataset.scene = style.scene;
  root.dataset.tiles = style.layout;
  root.dataset.work = style.work;
  root.classList.toggle('icon-sidebar', style.iconsOnly);
  for (const id of ['recap', 'ideas', 'week']) root.classList.toggle('hide-' + id, !style[id]);
  document.dispatchEvent(new CustomEvent('arrange-start', { detail: style }));
}
