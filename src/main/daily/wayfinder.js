'use strict';
// Only known destinations travel between processes. The renderer resolves
// labels against the current layout and never returns field values or text.
const pages = {
  start: ['Start', 'home', 'main menu', 'dashboard', 'start page', 'home screen'],
  study: ['Study', 'study center', 'study centre', 'study tools', 'flash cards', 'flashcards', 'study cards', 'study decks', 'card decks', 'study mode'],
  sheets: ['Worksheets', 'practice sheets', 'practice worksheets', 'practice problems'],
  guides: ['Study guides', 'study guide', 'revision guides', 'revision notes'],
  lab: ['Discover', 'discovery lab', 'learning lab', 'simulations', 'interactive models', 'visual lessons', 'visual lesson', 'visual learning', 'visual study', 'interactive lessons', 'lesson studio', 'visual study tools', 'picture lessons'],
  documents: ['Documents', 'document tools', 'document page', 'tools for documents'],
  learn: ['Learn', 'learning tools', 'learning page', 'school tools'],
  everyday: ['Everyday', 'everyday tools', 'daily tools'],
  automate: ['Automate', 'automation', 'automation page'],
  coach: ['Cost', 'cost page', 'cost coach', 'spending', 'costs', 'cost breakdown', 'spending dashboard', 'budget tracker', 'usage costs'],
  crew: ['Workshop', 'active jobs', 'running tasks', 'work queue', 'jobs', 'job manager'],
  goals: ['Goals', 'goals page', 'big goals', 'big plans', 'goal planner'],
  play: ['Play', 'desktop play', 'game sidekick', 'gaming sidekick', 'game help', 'help in games', 'desktop buddy', 'desktop buddy settings', 'play settings', 'play mode settings', 'desktop pet settings'],
  history: ['History', 'task history', 'past jobs', 'recent tasks'],
  rules: ['When this, do that', 'automation rules', 'automations'],
  skills: ['Skills', 'saved routines', 'learned skills'],
  spaces: ['Setups', 'window layouts', 'saved setups'],
  tutorials: ['Tutorials', 'tutorial recorder'],
  widgets: ['Widgets', 'desktop widgets'],
  memory: ['Memory', 'saved memories'],
  learned: ['What I’ve learned', 'corrections', 'learned corrections'],
  aides: ['AI projects', 'projects with Claude and ChatGPT', 'which AI for what', 'prompts for other AIs'],
  quicker: ['Quicker ways', 'keyboard shortcuts I learned', 'time saved'],
  connections: ['Connections', 'connected apps', 'integrations'],
  news: ['What’s new', 'release notes', 'update notes'],
  privacy: ['Privacy', 'privacy controls'],
  settings: ['Settings', 'preferences', 'options'],
  changes: ['Compare two versions', 'compare files page'],
  marks: ['Mark what matters', 'marked sentences page'],
  map: ['Maps', 'relationship map'],
  drive: ['Google Drive', 'Drive files'],
  'pc-doctor': ['PC Doctor', 'crash report'],
  'trips': ['Trip Keeper', 'my trips'],
  'detective': ['Number Detective', 'spreadsheet analysis'],
  'compare-tabs': ['Compare tabs', 'tab comparison'],
  webtable: ['Table from a website', 'website tables'],
  manuscript: ['Review a long text', 'long document review'],
  comments: ['Work through comments', 'document comments'],
  doctor: ['Check a spreadsheet', 'spreadsheet doctor'],
  pdf: ['Work on a PDF', 'pdf page', 'pdf tools', 'pdf editor'],
  proof: ['Proofreader', 'spell checker'],
  templates: ['Templates', 'text templates', 'text snippets'],
  programs: ['Programs I know', 'programs you know', 'program guides'],
  tasks: ['Tasks', 'task list', 'to do list', 'reminders and timers'],
};
const areas = {
  Look: ['Personalize', 'personalise', 'appearance', 'appearance settings', 'window style', 'themes', 'customization', 'customisation', 'look and feel', 'color settings'],
  Start: ['Start layout', 'start page layout', 'home layout', 'sidebar layout'],
  Working: ['Working', 'work animations', 'working ring settings', 'working ring', 'work ring', 'screen ring', 'outer ring', 'monitor ring', 'edge glow', 'working glow', 'reading light settings', 'highlight color'],
};
const normalize = (s) => s.toLowerCase().replaceAll('’', "'").replace(/[,\-]/g,' ').replace(/\s+/g,' ').trim();
const index = (groups) => new Map(Object.entries(groups).flatMap(([k, names]) => names.map((s) => [normalize(s), k])));
const routes = index(pages), styles = index(areas);
const localOnly = new Set(['maps','google drive','start','history','memory','settings','preferences','options','privacy','themes','tasks','working','spending','appearance','home','dashboard','jobs','costs','widgets','connections','tutorials','skills','discover','corrections','automations','documents','learn','everyday','automate','automation','play','cost']);
function wayfinding(text, here, guiding) {
  if (typeof text !== 'string' || text.length > 150) return;
  const s = normalize(text.replace(/[.!?]+$/, '')).replace(/^(?:(?:hey|ok|okay|bob|please|could you|can you|would you|just) )+/, '').replace(/ please$/, '');
  if (here && guiding) {
    if (/^(?:next (?:tip|hint|control)|continue the tour)$/.test(s)) return { tip: 'next' };
    if (/^(?:previous|last) (?:tip|hint|control)$/.test(s)) return { tip: 'back' };
    if (/^(?:help (?:me )?more|i (?:still )?(?:can't|cannot) see it|where exactly|highlight it)$/.test(s)) return { tip: 'focus' };
    if (/^(?:end|stop|close|hide) (?:the )?(?:tour|tips?|hints?|guide)$/.test(s)) return { tip: 'end' };
  }
  if (here && /^(?:what can i (?:say|do) here|what(?:'s| is) (?:on )?this (?:page|menu|screen)|show me around|how do i use (?:this|this page|this menu)|guide me(?: around| through this)?|start the guide|show the steps|walk me through this (?:menu|page|window))$/.test(s)) return { tip: 'tour' };
  if (/^(?:personali[sz]e|customi[sz]e) (?:bob|your (?:look|window|appearance)|the bob window)$/.test(s)) return { style: 'Look' };
  const m = /^(open(?: up)?|take me (?:back )?to|show(?: me)?|go (?:back )?to|switch to|pull up|bring up|where(?:'s| is| are)|where can i find|point (?:out|to|at)|highlight|help me find|how do i get to) (.+)$/.exec(s);
  if (!m) return;
  const explicit = /\b(?:your|bob'?s?|inside bob|in bob)\b/.test(m[2]);
  const raw = m[2].replace(/ (?:in|inside|on) (?:bob(?:'s (?:window|menu|app))?|your (?:menu|window|app))$/, '')
    .replace(/^(?:the |my |your |bob'?s? |own |built in )+/, '');
  const name = raw.replace(/ (?:page|menu|tab|screen|panel|section|thing|button)$/, '');
  const page = routes.get(raw) || routes.get(name), style = styles.get(raw) || styles.get(name);
  if (!here && !explicit && raw === name && localOnly.has(name)) return;
  if (here && /^(?:where|point|highlight|help me find)/.test(m[1])) {
    if (page || style) return { tip: 'locate', page, style };
    if (/^(?:find anything|search|search bar|shortcuts|keyboard shortcuts|full screen|fullscreen|new|new deck|new cards|new study guide|new worksheet|guide me|side panel|read step|next step|example|quiz me|hint|show answer|reveal answer|back|forward|previous step|practice|start quiz|review|save|cancel|add cards|ask bob)$/.test(name)) return { tip: 'locate', control: name };
  }
  if (style) return { style };
  if (page) return { page };
}
module.exports = { wayfinding, pages };
