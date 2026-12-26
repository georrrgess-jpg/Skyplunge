// One set of choices for the preview, Start, the bar and the click-through overlay.
// Save only known page identifiers, never drafts, document names or live activity.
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
};
export const choices = {
  scene: ['horizon', 'orbit', 'plain'],
  layout: ['cards', 'rows', 'compact'],
  work: ['pulse', 'steady', 'classic'],
  pointer: ['prism', 'scope', 'classic'],
  scale: ['normal', 'small', 'large'],
};
const switches = { iconsOnly: false, todayFirst: false, recap: true, ideas: true, week: true, halo: true, rings: true, edges: true, follow: false };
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
  root.dataset.scene = style.scene;
  root.dataset.tiles = style.layout;
  root.dataset.work = style.work;
  root.classList.toggle('icon-sidebar', style.iconsOnly);
  for (const id of ['recap', 'ideas', 'week']) root.classList.toggle('hide-' + id, !style[id]);
  document.dispatchEvent(new CustomEvent('arrange-start', { detail: style }));
}
