// One set of choices for the preview, Start, the bar and the click-through overlay.
// Save only known page identifiers, never drafts, document names or live activity.
import { THEMES } from './themes.js';

export const TOOLS = {
  paperwork: ['Paperwork', 'Fill forms with my details'],
  translation: ['Translate window', 'Read text on your screen'],
  guard: ['Scam guard', 'Check a page or message'],
  camera: ['Camera', 'Ask about a photo'],
  evidence: ['Evidence tables', 'Compare documents'],
  review: ['Show me first', 'Review proposed changes'],
  sidekick: ['Game sidekick', 'Get a hint for a quest'],
  play: ['Desktop play', 'How to invite Bob out'],
  dinner: ['Dinner planner', 'Plan the week and shop by aisle'],
  quick: ['Desktop tools', 'Pin shortcuts and follow voice guides'],
  paper: ['Morning paper', 'Read your personal edition'],
  finish: ['Finish it', 'Complete a pattern from examples'],
  crew: ['Workshop', 'Follow jobs in parallel'],
  lab: ['Discover', 'Explore interactive models'],
  study: ['Study', 'Practice with flashcards'],
  widgets: ['Widgets', 'Put tools on your screen'],
  rules: ['Automation', 'Create a rule'],
  spaces: ['Setups', 'Restore a window layout'],
  history: ['History', 'Review recent work'],
  connections: ['Connections', 'Manage linked accounts'],
  tutorials: ['Tutorials', 'Make a walkthrough'],
  learned: ['Learned', 'Review what Bob knows'],
  rewind: ['Rewind', 'Find something you saw'],
  guides: ['Study guides', 'Review key concepts'],
  sheets: ['Worksheets', 'Practice what you learned'],
  lessons: ['Visual lessons', 'Explore a topic step by step'],
  calendar: ['Calendar', 'Check your schedule and add events'],
  writing: ['Writing', 'Set up dictation and suggestions'],
  movies: ['Movie night', 'Find a film or series together'],
};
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
  windowColor: { tab: 'Look', name: 'Window color', values: ['Match Bob', ...THEMES.map((t) => t.name)] },
  singleColor: { tab: 'Look', name: 'Use one color for sidebar and shortcut icons' },
  scene: { tab: 'Look', name: 'Start backdrop', values: ['Horizon', 'Orbit', 'Minimal'] },
  layout: { tab: 'Start', name: 'Shortcut layout', values: ['Cards', 'Rows', 'Compact'] },
  iconsOnly: { tab: 'Start', name: 'Use a narrow sidebar even in wide windows' },
  recap: { tab: 'Start', name: 'Today and recent work' },
  todayFirst: { tab: 'Start', name: 'Place today above shortcuts' },
  ideas: { tab: 'Start', name: 'Suggestions and setup tips' },
  week: { tab: 'Start', name: 'Weekly summary' },
  frame: { tab: 'Working', name: 'Screen frame', values: ['Aurora', 'Progress', 'Quiet', 'Classic'] },
  edges: { tab: 'Working', name: 'Light the screen edges while working' },
  activity: { tab: 'Working', name: 'Show the current action and step at the edge' },
  marker: { tab: 'Working', name: 'Reading light', values: ['Gold', 'Sky', 'Mint', 'Rose'] },
  pointer: { tab: 'Working', name: 'Bob’s pointer', values: ['Prism', 'Target', 'Arrow', 'Pen'] },
  scale: { tab: 'Working', name: 'Pointer size', values: ['Regular', 'Small', 'Large'] },
  halo: { tab: 'Working', name: 'Glow around the pointer' },
  rings: { tab: 'Working', name: 'Mark each click' },
  work: { tab: 'Working', name: 'Activity on the toolbar', values: ['Pulse', 'Steady', 'Classic'] },
  follow: { tab: 'Working', name: 'Keep the plan open while Bob works' },
};
export const switches = { singleColor: false, iconsOnly: false, todayFirst: false, recap: true, ideas: true, week: true, halo: true, rings: true, edges: true, activity: true, follow: false };
export function styleOf(raw) {
  const style = {};
  for (const [key, values] of Object.entries(choices)) style[key] = values.includes(raw?.[key]) ? raw[key] : values[0];
  for (const [key, fallback] of Object.entries(switches)) style[key] = typeof raw?.[key] === 'boolean' ? raw[key] : fallback;
  const pins = Array.isArray(raw?.pins) ? raw.pins.filter((id) => typeof id === 'string' && Object.hasOwn(TOOLS, id)) : [];
  style.pins = pins.length ? [...new Set(pins)].slice(0, 12) : Object.keys(TOOLS).slice(0, 8);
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
