// The frame of Bob's own window: the list of pages, the strip over the sheet, and the page that is open.
// A page is a module in ./home that exports mount(el, { call, on, ui, go }):
//   call(name, data)  asks its part in the main process; throws an Error with words fit for the user
//   on(fn)            hears what the part tells it; stops by itself when the page is left
//   ui                the helpers of home/kit.js
//   go(page, part)    opens another page, at the element with that id, or with { find: words } in its search, or { open: key }
//   ask(page, name, data)  as call, but of another page's part
//   pages             the names of all pages that this Bob has, whether or not they stand in the list at the side
//   open              the key of what is to be open on it at once, when one comes back to that
//   state             local to this visit, restored with Back and Forward, never written to disk
//   detail({ title, key, close, open })  something is open on the page now, such as one of many: it gets a step of its own
//                     on the way back and its name in the strip. detail(null) once it is closed again
// It may return a function that is called when the page is left.
import * as ui from './home/kit.js';
import { applyTheme } from './themes.js';
import { styleOf, dressHome } from './appearance.js';
import { personalize } from './home/personalize.js';
import { ICONS } from './icons.js';
import { bob } from './home/him.js';
import { finder } from './home/find.js';
import { Trail, spotIn, spotOf, strip } from './home/trail.js';
import { keySheet, keyTable } from './home/keys.js';
import { startTips } from './tooltips.js';
import { clearAnnouncements } from './live.js';
import { calm } from './ease.js';
import { arrive, flow, swapText, sweep } from './motion.js';
import { rails, turn } from './home/turn.js';
import { wayfinder } from './home/wayfinder.js';
import { panelCard, sidePanel } from './home/companion.js';
import { Missed } from './home/missed.js';

// All pages, in the order of the list; `words` are others by which a page can be found.
//   house   one of the four overviews, see home/overview.js
//   at      the overview that a page lies in. It is in the list while it is pinned or was used last
//   of      a second leaf of that page: the two stand beside each other below the head of both
//   foot    stands below the list, always in sight
//   to      has moved: this is where its things are now
// main/self/pages.js reads these lines too, so each page keeps to one.
const PAGES = [
  { name: 'start', title: 'Start', icon: 'start', words: 'home dashboard today' },
  { name: 'tasks', title: 'Tasks', icon: 'tasks', panel: true, words: 'list todo reminders timers due today open my tasks' },
  { name: 'crew', title: 'Workshop', icon: 'flow', leaf: 'Jobs', words: 'jobs tasks multitask background at once side by side workshop watch working' },
  { name: 'documents', title: 'Documents', icon: 'page', house: true, words: 'files compare table form review long text pdf word excel contract invoice' },
  { name: 'learn', title: 'Learn', icon: 'learn', house: true, words: 'school learning homework exam explain' },
  { name: 'everyday', title: 'Everyday', icon: 'sun', house: true, words: 'daily tools home family' },
  { name: 'automate', title: 'Automate', icon: 'automate', house: true, words: 'automation routines by itself automatic' },
  { name: 'changes', title: 'Compare two versions', icon: 'changes', at: 'documents', words: 'compare files what did they change differences versions changes Word PDF sheets Excel revisions' },
  { name: 'manuscript', title: 'Review a long text', icon: 'manuscript', at: 'documents', words: 'long documents manuscript chapters revise proofread consistency outline rewrite tracked changes' },
  { name: 'comments', title: 'Work through comments', icon: 'comments', at: 'documents', words: 'comments document word pdf google docs review feedback remarks replies resolve tracked changes suggestions' },
  { name: 'doctor', title: 'Check a spreadsheet', icon: 'doctor', at: 'documents', words: 'spreadsheet doctor excel workbook formulas mistakes errors check audit sums explain sheet' },
  { name: 'evidence', title: 'Table from files', icon: 'evidence', at: 'documents', words: 'evidence tables compare documents side by side invoices receipts contracts quotes fees csv source columns' },
  { name: 'pdf', title: 'Work on a PDF', icon: 'pdf', at: 'documents', words: 'sign signature black out redact edit pdf change text stamp page numbers reorder pages scan straighten searchable word smaller' },
  { name: 'carry-over', title: 'Carry over', icon: 'carry', at: 'documents', words: 'put copy enter transfer invoice receipt into sheet form calendar list fill expenses same again' },
  { name: 'paperwork', title: 'Fill in a form', icon: 'paperwork', at: 'documents', words: 'paperwork my details fill forms autofill pdf scanned scan web fields answers' },
  { name: 'lab', title: 'Discover', icon: 'compass', at: 'learn', words: 'explore look inside try simulation simulate play with interactive model experiment visual lessons how it works lab topic map of ideas' },
  { name: 'study', title: 'Study', icon: 'quiz', at: 'learn', leaf: 'Cards', words: 'quiz learn flashcards exam revise notes test memorize study coach' },
  { name: 'sheets', title: 'Worksheets', icon: 'text', at: 'learn', of: 'study', leaf: 'Worksheets', words: 'worksheet practice assignment homework exercises problems problem set test paper print' },
  { name: 'guides', title: 'Study guides', icon: 'book', at: 'learn', of: 'study', leaf: 'Study guides', words: 'study guide summary cheat sheet key terms glossary outline revise overview' },
  { name: 'tutorials', title: 'Tutorials', icon: 'clapper', at: 'learn', words: 'tutorial record video guide how to steps screenshots' },
  { name: 'video', title: 'Videos', icon: 'video', at: 'learn', words: 'video youtube vimeo tutorial ask questions main points chapters captions follow steps do what it shows' },
  { name: 'goals', title: 'Goals', icon: 'goals', at: 'everyday', words: 'goal plan project trip deadline steps milestones progress prepare get ready big' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar', at: 'everyday', words: 'appointments agenda schedule date events month week planner' },
  { name: 'widgets', title: 'Widgets', icon: 'widgets', at: 'everyday', words: 'timer checklist note clock focus stopwatch' },
  { name: 'paper', title: 'Morning paper', icon: 'paper', at: 'everyday', words: 'newspaper news rss atom feeds sports daily briefing' },
  { name: 'dinner', title: 'Dinner planner', icon: 'dinner', at: 'everyday', words: 'meals weekly planning supper tonight recipes plates fridge shopping list cooking menu groceries grocery checklist' },
  { name: 'movies', title: 'Movie night', icon: 'movies', at: 'everyday', words: 'film pick watch series family cinema streaming television tv tonight' },
  { name: 'files', title: 'Your files', icon: 'folder', at: 'everyday', words: 'documents folders search pdf' },
  { name: 'photos', title: 'Your photos', icon: 'photos', at: 'everyday', words: 'photo search pictures album memories find duplicates doubles people faces gallery' },
  { name: 'rewind', title: 'Rewind', icon: 'rewind', at: 'everyday', words: 'history yesterday seen site page open before find again timeline' },
  { name: 'translation', title: 'Translate a window', icon: 'translation', at: 'everyday', words: 'translate window translation language this screen text overlay original keep going' },
  { name: 'guard', title: 'Check a link', icon: 'guard', at: 'everyday', words: 'scam guard scams phishing is this real fraud suspicious links email website address protection' },
  { name: 'marks', title: 'Mark what matters', icon: 'marks', at: 'everyday', words: 'highlight sentences that matter important key points article contract paper pdf reading marker summary risks' },
  { name: 'writing', title: 'Writing help', icon: 'writing', at: 'everyday', words: 'live typing help me while I write suggestions clean dictation write this style snippets keyboard Word Gmail Notepad' },
  { name: 'proof', title: 'Proofreader', icon: 'proof', at: 'everyday', words: 'spelling spell check typos mistakes grammar proofread underline dictionary languages while I write hold on before sending' },
  { name: 'templates', title: 'Templates', icon: 'templates', at: 'everyday', words: 'template text snippets short marks shortcuts abbreviations gaps placeholders expand boilerplate form letter offer mail Word Excel import Espanso TextExpander AutoHotkey' },
  { name: 'camera', title: 'Pictures', icon: 'camera', at: 'everyday', words: 'camera webcam photo picture snapshot homework circuit receipt error import' },
  { name: 'play', title: 'Play', icon: 'desktopPlay', at: 'everyday', words: 'desktop play come out and play with bob on desktop go home instructions game' },
  { name: 'sidekick', title: 'Help in a game', icon: 'sidekick', to: 'play#games', words: 'game sidekick games stuck quest hint nudge help answer progress build weak spot' },
  { name: 'rules', title: 'When this, do that', icon: 'bolt', at: 'automate', words: 'rules automation automatic trigger whenever if then invoice sort' },
  { name: 'skills', title: 'Skills', icon: 'skill', at: 'automate', words: 'teach learn record routine' },
  { name: 'spaces', title: 'Setups', icon: 'layout', at: 'automate', words: 'windows workspace layout programs' },
  { name: 'connections', title: 'Connections', icon: 'plug', at: 'automate', words: 'mail calendar apps gmail outlook notion accounts' },
  { name: 'browserlink', title: 'Browser link', icon: 'browserlink', at: 'automate', words: 'extensions Chrome Edge Firefox native messaging signed in tabs table Excel sites permissions activity' },
  { name: 'map', title: 'Maps', icon: 'map', at: 'everyday', words: 'relationship map groups clusters notes code folders references research duplicates chapters' },
  { name: 'drive', title: 'Google Drive', icon: 'drive', at: 'everyday', words: 'google drive files search docs sheets cloud shared writing suggestions' },
  { name: 'pc-doctor', title: 'PC Doctor', icon: 'pc-doctor', at: 'everyday', words: 'crash restart windows blue screen diagnostic reliability error code' },
  { name: 'trips', title: 'Trip Keeper', icon: 'trips', at: 'everyday', words: 'flight hotel airline booking tickets train trip timeline plan itinerary' },
  { name: 'detective', title: 'Number Detective', icon: 'detective', at: 'documents', words: 'numbers csv excel spreadsheet analysis questions charts totals joins' },
  { name: 'compare-tabs', title: 'Compare tabs', icon: 'compare-tabs', at: 'automate', words: 'compare open tabs options deals links prices cheaper products plans jobs flats' },
  { name: 'webtable', title: 'Table from a website', icon: 'webtable', at: 'automate', words: 'website list to table scrape extract web page rows columns shops jobs results export excel csv google sheets monitor what is new' },
  { name: 'finish', title: 'Fill in the rest', icon: 'finish', at: 'automate', words: 'finish it you start he finishes learn examples table list folder spreadsheet patterns' },
  { name: 'studio', title: 'Studio', icon: 'studio', of: 'crew', leaf: 'Studio', words: 'make create things 3D model beat music song poster picture film slides circuit Blender versions score critic programs made' },
  { name: 'aides', title: 'AI projects', icon: 'aides', at: 'automate', words: 'ai project steps plan chatgpt claude gemini codex prompt together build hand over notes which ai command line' },
  { name: 'review', title: 'Show me first', icon: 'review', of: 'crew', words: 'review preview plan changes approve check before' },
  { name: 'web', title: 'Background browser', icon: 'globe', of: 'crew', leaf: 'Browser', words: 'web internet research look up results sign-ins signed in' },
  { name: 'learned', title: 'What I’ve learned', icon: 'bulb', of: 'memory', leaf: 'What I’ve learned', words: 'lessons corrections mistakes tricks' },
  { name: 'programs', title: 'Programs I know', icon: 'programs', of: 'memory', leaf: 'Programs I know', words: 'program guides learn this program applications apps teach software menus shortcuts show me how jobs' },
  { name: 'quicker', title: 'Quicker ways', icon: 'keys', of: 'memory', leaf: 'Quicker ways', words: 'keyboard shortcuts keys faster quicker time saved learn tips' },
  { name: 'quick', title: 'Side panel', icon: 'panelRight', to: 'settings#s-panel', words: 'desktop tools shortcuts favorites pin widgets guide voice help quick access' },
  { name: 'history', title: 'History', icon: 'history', foot: true, words: 'undo lately jobs take back did revert' },
  { name: 'memory', title: 'Memory', icon: 'memory', foot: true, leaf: 'About you', words: 'remember about you facts forget playlists' },
  { name: 'coach', title: 'Cost', icon: 'money', foot: true, words: 'cost coach spending money price API budget saver cheaper savings' },
  { name: 'settings', title: 'Settings', icon: 'settings', foot: true, words: 'options preferences key voice look' },
  { name: 'privacy', title: 'Privacy', icon: 'shield', foot: true, words: 'data openai what is sent stays on this pc safety security microphone' },
  { name: 'news', title: 'What’s new', icon: 'gift', foot: true, words: 'update version release changes newest check for updates' },
  { name: 'welcome', title: 'Welcome', alone: true }, // without the list beside it
];
/** Below the fixed ones: what they pinned, then what they opened last. */
const MOST = 5;
const MOOD = { off: 'Resting', ready: 'Ready', thinking: 'Thinking', acting: 'Working', drawing: 'Drawing', watching: 'Watching you', yielding: 'Waiting for you', asking: 'I have a question', soon: 'About to start', error: 'Something went wrong' };
const MORE = { ready: 'What would you like done?', thinking: 'One moment', watching: 'Do it as you always do', yielding: 'Go ahead', asking: 'The question is on my bar', error: 'Try again' };
const LAMP = { off: 'hollow', asking: 'ask', yielding: 'ask', error: 'bad', ready: 'ready' };

const api = window.bobApi, $ = (id) => document.getElementById(id);
const nav = $('nav'), pins = $('pins'), room = $('page'), trail = new Trail();
const missed = new Missed();
let current = '', heard = [], leave = null, asked = 0, keyed = false;
let startRecent = [], startDestination = null, clearTips;
let how = {}, now = null, shortcut = ''; // his state, the job he is on, and the keys that call him
const pageOf = (name) => PAGES.find((p) => p.name === name), root = (name) => pageOf(name)?.of || name, house = (name) => pageOf(name)?.at || pageOf(root(name))?.at || '';
// A focused button can contain a form value, an address or recognized text.
// Even an in-memory Back entry must not keep a copy of those words.
const PRIVATE = new Set(['carry-over', 'detective', 'trips', 'pc-doctor', 'photos', 'documents', 'changes', 'manuscript', 'comments', 'doctor', 'pdf', 'programs', 'browserlink', 'calendar', 'writing', 'proof', 'templates', 'movies', 'dinner', 'paper', 'finish', 'paperwork', 'camera', 'evidence', 'translation', 'guard', 'sidekick', 'lessons', 'marks', 'aides', 'goals']);
// While one of these is open, pictures of the screen do not show the window, and that ends as soon as it is left: so its words must be
// gone by then, and do not fade. test/motion-film-home.test.js compares this with the pages that ask for it in src/main.
const SHIELDED = new Set([...PRIVATE, 'compare-tabs', 'drive', 'map', 'webtable']);
// Keep a reference to each edited control, never its private contents. A saved
// form is redrawn, so its old controls no longer count. Grocery checkmarks are
// saved as they change. Pantry filters and replacement previews are temporary.
const edited = new WeakSet();
function trackEdit({ target }) {
  if (current !== 'dinner' && current !== 'paper' && current !== 'finish') return;
  if (target.closest('.dinner-shopping, .dinner-pantry, .dinner-replace')) return;
  if (target.matches('.daily-field :is(input, select, textarea), .daily-tick input')) edited.add(target);
}
room.addEventListener('input', trackEdit);
room.addEventListener('change', trackEdit);
function leaveWarning(view, destination) {
  if (view.matches?.('[data-unsaved]') || view.querySelector('[data-unsaved]')) return `Opening ${destination} will discard the copy you haven’t saved.`;
  if ([...view.querySelectorAll('input, select, textarea')].some((field) => edited.has(field))) {
    return `Opening ${destination} will discard your unsaved changes.`;
  }
}
function confirmLeave(warning) {
  return new Promise((resolve) => ui.dialog({
    title: 'Leave this page?', body: ui.h('p', { id: 'leave-warning' }, warning), immediate: true,
    acts: (close) => {
      const stay = ui.button('Stay here', () => close(), 'main');
      stay.setAttribute('aria-describedby', 'leave-warning');
      return ui.acts({ other: stay, main: ui.button('Leave page', () => close(true), 'danger') });
    },
    onclose: (leave) => {
      // Opening the dialog closes the drawer and can hide its original button.
      if (!leave && document.activeElement === document.body && $('names').checkVisibility()) $('names').focus();
      resolve(leave);
    },
  }));
}
// Whether the last thing done was done with the keyboard: then it goes along to the new page.
addEventListener('keydown', () => (keyed = true), true);
addEventListener('pointerdown', () => (keyed = false), true);

const ask = async (page, name, data) => {
  const r = await api.invoke('home:call', { page, name, data });
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

/** The settings stand in a file of their own and are fetched once. What the module holds are the rows it found, so they
 * are put in place once and stay, however often reading what is set has to be tried. */
let built = null, settings = null;
const buildSettings = () => (built ||= (async () => {
  const doc = new DOMParser().parseFromString(await (await fetch('settings.html')).text(), 'text/html');
  $('settings').replaceChildren(...[...doc.querySelector('main').children].map((el) => document.importNode(el, true)));
  $('allKeys').append(shortcutTable);
  // The choices of the side panel and of the guide are about reading and reach, so they stand with those.
  if (pages.includes('quick')) await panelCard({ ask, ui }).then((card) => $('s-easier').append(card), () => {});
  return import('./settings.js');
})().catch((error) => {
  // An idle prefetch can fail too. Share an in-flight request, never a rejection.
  built = null;
  throw error;
}));
const openSettings = () => (settings ||= buildSettings().then((m) => m.init().then(() => m)).catch((error) => {
  settings = null;
  throw error;
}));

/** The leaves of a page that has two, below its name. */
function leaves(name) {
  const all = PAGES.filter((p) => p.leaf && root(p.name) === root(name) && there.includes(p));
  if (!pageOf(name).leaf) return null; // it comes up by itself when there is something to look at
  if (all.length < 2) return null;
  const row = ui.h('nav', { class: 'seg tabs leaves', 'aria-label': pageOf(root(name)).title }, ...all.map((p) => ui.h('button', { 'aria-current': p.name === name && 'page', onclick: () => go(p.name) }, p.leaf)));
  return row;
}
const headOf = (page) => (title, text, act) => {
  const head = ui.head(title, text, ICONS[page.icon], act), row = leaves(page.name);
  if (row) head.append(row);
  return head;
};
/** Where a page comes from: further down the list from below, further up from above, something inside it from the right. */
function side(from, to, by) {
  if (from === to) return {}; // the page itself, where only its bones stood
  if (by) return { x: by * 14 };
  const at = (n) => PAGES.findIndex((p) => p.name === root(n));
  if (root(from) === root(to)) return { x: pageOf(to).of ? 14 : -14 };
  if (house(to) === from) return { x: 14 };
  if (house(from) === to) return { x: -14 };
  return { y: at(to) < at(from) ? -12 : 12 };
}
/** The list at the side takes another width while the page changes: the sheet goes along (home/turn.js). */
const slide = rails(room, $('side'));
/** What is seen on the sheet now. */
const shown = () => ($('settings').hidden ? $('view').firstElementChild : $('settings'));
/** How a page is left, so that one finds it like that again. */
function remember() {
  const { here } = trail;
  if (!here) return;
  if (PRIVATE.has(here.name)) {
    delete here.keep;
    return;
  }
  here.keep = { top: room.scrollTop, find: $('view').querySelector('input[type=search]')?.value || '', spot: spotOf(room, document.activeElement) };
}
/** Its lists may still be on their way, so the place is looked for a few times, until it is there or the user moves. */
function restore({ top = 0, spot }) {
  const until = performance.now() + 900, name = current;
  let moved = false;
  const stop = () => (moved = true);
  for (const e of ['wheel', 'keydown', 'pointerdown']) addEventListener(e, stop, { once: true, passive: true });
  const el = keyed ? spotIn(room, spot) : null;
  el?.focus({ preventScroll: true });
  (function again() {
    if (moved || current !== name) return;
    room.scrollTop = top;
    if (room.scrollTop < top - 2 && performance.now() < until) setTimeout(again, 80);
  })();
}

/**
 * The next page is made ready first and then takes the place of the one before, so that nothing flickers.
 * What takes longer than a moment shows its head and rows that are still to come.
 * @param to where on the way it stands, when one goes back or forward
 * @returns true only when the destination is ready for a follow-up action
 */
async function go(name, part, { to = null } = {}) {
  const page = pageOf(name);
  if (!page || document.querySelector('dialog[open]:not(.figure-large)')) return false; // a drawing that was made larger holds nothing that could be lost, and goes with its page
  if (page.to) return go(...page.to.split('#'), { to });
  // An active job, opened from the toolbar, is the one to watch in the Workshop.
  // One thing in the Studio, or its programs, and one goal are named in the same way.
  if (['crew', 'studio', 'goals'].includes(name) && typeof part === 'string') part = { open: part };
  if (page.panel) {
    names(false);
    return ask('start', 'tasks', part).then(() => true, (e) => { ui.toast(e.message); return false; });
  }
  // Even mounting a second copy of a daily page invalidates the first visit.
  // Decide *before* starting imports, marking the sidebar or moving history.
  const daily = $('view').querySelector(':scope > :is(.daily-page, .writing-page)');
  if (daily) {
    if (daily.inert) return false;
    if (current === name && to === null) {
      names(false);
      return true;
    }
    const warning = leaveWarning(daily, page.title);
    if (warning && !await confirmLeave(warning)) return false;
    if (!daily.isConnected || daily.inert || document.querySelector('dialog[open]')) return false;
    // Don't accept a last keystroke on a page already on its way out.
    daily.inert = true;
  }
  names(false);
  // Returning to the top of Start must not replace an unfinished request.
  if (name === 'start' && current === name && to === null && !part && entries.get(name)?.hasAttribute('aria-current')) {
    const box = room.querySelector('.ask input');
    if (box) {
      room.scrollTop = 0;
      box.focus({ preventScroll: true });
      return true;
    }
  }
  return loadPage(page, part, to);
}

/** The file of a page. The overviews share one. That of the documents may be missing; its tools can be reached all the same. */
const moduleOf = (page) => (!page.house ? import(`./home/${page.name}.js`)
  : page.name === 'documents' ? import('./home/documents.js').catch(() => import('./home/overview.js')) : import('./home/overview.js'));
/** What an overview and Start show of the tools: those that are there, with when they were used, and whether they are pinned. */
const overview = (name) => ({
  name, tools: () => there.filter((p) => p.at && (name === 'start' || p.at === name)).map((p) => ({ ...p, used: used[p.name] || 0, pinned: pinned.includes(p.name) })), pin,
});

/** Mount a destination after navigation is approved, or refresh that same Start after a key change. */
async function loadPage(page, part, to) {
  const { name } = page;
  if (name === 'start') startDestination = to;
  let early = null, placed = false; // what a page has open at once, until the page itself has its place on the way
  const mine = ++asked, ears = [], el = ui.h('div', {});
  missed.wait(name);
  opened(name);
  mark(name);
  // Settings has its own persistent container. Use the regular view for its
  // loading and recovery UI until the settings controls are actually ready.
  let left = null, boned = 0, own = null, failed = false;
  const bones = page.icon && current && setTimeout(() => {
    if (mine !== asked) return;
    boned = performance.now();
    const wait = ui.h('div', {}, headOf(page)(page.title), ui.group('', ui.bones(4)));
    wait.dataset.area = name;
    put(wait, null, []);
    setTimeout(() => mine === asked && boned && wait.append(ui.h('p', { class: 'note' }, 'This takes longer than usual. '), ui.button('Try again', () => go(name, part, { to }))), 4000);
  }, 120);
  const keep = to === null ? null : trail.all[to]?.keep, state = trail.all[to]?.state || {};
  try {
    if (name === 'settings') {
      own = await openSettings();
    } else {
      el.dataset.area = name;
      const { mount } = await moduleOf(page);
      if (mine !== asked) return false;
      left = await mount(el, { call: (what, data) => ask(name, what, data), on: (fn) => ears.push(fn), ui: { ...ui, head: headOf(page) }, go, ask, state, pages: there.map((p) => p.name), back: () => mine === asked && step(-1),
        recent: name === 'start' ? startRecent : undefined, overview: page.house || name === 'start' ? overview(name) : undefined,
        appearance: () => firstLook.then(() => currentLook),
        open: part?.open ?? trail.all[to]?.key ?? null, detail: (d) => mine === asked && (placed ? detail(name, d) : (early = d)) });
    }
  } catch (e) {
    console.error(e);
    if (mine !== asked) return false; // do not announce an error for a page already left
    failed = true;
    el.replaceChildren(headOf(page)(page.title), ui.group('', ui.trouble({ what: `I couldn’t open ${page.title}`, means: 'Try again. If this keeps happening, close Bob and reopen the app.', again: () => go(name, part, { to }), details: e?.message })));
  }
  clearTimeout(bones);
  if (boned && mine === asked) await new Promise((r) => setTimeout(r, 200 - (performance.now() - boned))); // rows that are gone again at once would only flicker
  boned = 0;
  if (mine !== asked) { // they have gone on meanwhile
    if (typeof left === 'function') left();
    return false;
  }
  /** Puts what is made in place of what is there. */
  function put(fresh, away, hears) {
    const from = current, goes = !from ? null : turn({ old: shown(), next: own ? $('settings') : fresh, from, to: name, secret: SHIELDED.has(from) });
    const was = document.activeElement, lost = !was || was === document.body || room.contains(was), inLeaves = !!was?.closest?.('.leaves');
    if (from !== name) remember();
    if (typeof leave === 'function') leave();
    leave = away;
    current = name;
    heard = hears;
    // All of it in one go, and the old page first: it is not laid out once more beside a narrow list, only to be gone.
    const change = () => {
      document.body.dataset.page = name;
      $('settings').hidden = !own;
      $('view').hidden = !!own;
      $('view').replaceChildren(...(own ? [] : [fresh]));
      rail();
      // Coming back to the settings one finds all of them, not what was searched for the last time.
      if (!own && $('find')?.value) ($('find').value = ''), $('find').dispatchEvent(new Event('input'));
      own?.shown();
      if (from !== name) room.scrollTop = 0;
      document.title = name === 'start' ? 'Bob' : `${page.title} · Bob`;
    };
    const comes = () => goes?.(side(from, name, to !== null ? Math.sign(to - trail.at) : 0));
    if (narrow() === document.body.classList.contains('rail')) change(), comes()?.();
    else slide(change, comes);
    // Whoever came with the keyboard, or whose button is gone, goes on at the head of the new page.
    if (name !== 'welcome' && !from) return;
    const head = (own ? $('settings') : fresh).querySelector('h1');
    if (inLeaves) fresh.querySelector('.leaves [aria-current]')?.focus({ preventScroll: true });
    else if (name === 'welcome' || (keyed && !document.querySelector('dialog[open]')) || (lost && was !== room)) head?.setAttribute('tabindex', '-1'), head?.focus({ preventScroll: true });
  }
  const swap = () => {
    put(el, left, ears);
    if (to !== null) trail.at = to;
    else if (name !== 'welcome') trail.add({ name, key: part?.open, ...(name === 'start' && { state }) });
    placed = true;
    tour.close();
    panel.visit(name, el, ears);
    const style = name === 'start' && typeof part === 'string' && /^personalize-(Look|Start|Working)(?:-(\w+))?$/.exec(part);
    if (style) editStyle(style[1], style[2]);
    missed.hand(name, ears);
    if (early) detail(name, early);
    where();
    if (typeof part === 'string') own ? light(part) : $(part)?.scrollIntoView();
    // Come from Ctrl K, the page has what was looked for in its own search; and coming back, what was in it.
    const words = part?.find || keep?.find, search = words && el.querySelector('input[type=search]');
    if (search) (search.value = words), search.dispatchEvent(new Event('input')), part?.find && search.focus();
    if (keep) restore(keep);
  };
  // Only between the introduction and the start does Bob go over from one page to the other. A picture of the whole
  // window for every other page cost several frames each time, and the page comes in by itself.
  const glides = [current, name].includes('welcome') && [current, name].includes('start');
  if (glides && !calm() && document.startViewTransition) {
    const transition = document.startViewTransition(() => {
      if (mine === asked) swap();
      else if (typeof left === 'function') left();
    });
    transition.ready.catch(() => {}); // one that is overtaken by the next
    await transition.updateCallbackDone;
  } else swap();
  return !failed && mine === asked;
}
/** Along the way one has come. What is open on a page is a step of its own. */
function step(by) {
  const { here } = trail, next = trail.peek(by);
  if (!next || current === 'welcome') return;
  if (next.name === current && next.name === here.name) { // only something on this page opens or closes
    remember();
    trail.step(by);
    const goes = turn({ old: shown(), next: shown(), from: current, to: current });
    const done = here.close && by < 0 ? here.close() : next.open?.(), end = () => next.name === current && goes({ x: by * 14 })();
    where();
    typeof done?.then === 'function' ? done.then(end, end) : end(); // what has to be fetched first comes when it is there
    return next.keep && by < 0 && restore(next.keep);
  }
  go(next.name, undefined, { to: trail.at + by });
}
/** The same at a word. A sheet that lies over the page is closed first, as Escape does it: there is no way on behind it. */
function along(by) {
  const over = document.querySelector('dialog[open]');
  if (!over) return step(by);
  if (over.dispatchEvent(new Event('cancel', { cancelable: true })) && over.open) over.close();
}
/** A page tells what is open on it. @param still whoever calls lets it move */
function detail(name, d, still = false) {
  const { here } = trail;
  if (d) {
    if (here?.name === name && here.key === d.key) return void (Object.assign(here, d, { detail: d.title }), where());
    remember();
    trail.add({ name, ...d, detail: d.title });
    room.scrollTop = 0;
    if (!d.came) arrive(shown(), { x: 14 }); // unless it has seen to that itself
  } else if (here?.name === name && here.detail) {
    if (trail.peek(-1)?.name === name) trail.step(-1);
    else trail.all[trail.at] = { name };
    if (!still) arrive(shown(), { x: -14 });
    if (trail.here.keep) restore(trail.here.keep);
  }
  where();
}
const nameFor = (entry) => entry.detail || pageOf(entry.name).title;
/** What a page lies in: its overview, or the page that it is a leaf of. */
const above = (name) => house(name) || (pageOf(name).of ? root(name) : '');
/** From the names in the strip. The first may be the overview, the one before the last the page itself. */
function up(index) {
  const parent = above(current);
  if (!trail.here?.detail || (index === 0 && parent)) return go(parent || current);
  const goes = turn({ old: shown(), next: shown(), from: current, to: current });
  trail.here.close();
  detail(current, null, true);
  goes({ x: -14 })();
}
const draw = strip($('strip'), { trail, step, title: nameFor, up });
function where() {
  const { here } = trail, page = pageOf(current);
  if (!page) return;
  const parts = [above(current) && pageOf(above(current)).title, page.title, here?.name === current && here.detail].filter(Boolean);
  draw(parts, parts.length > 1);
}

/** Goes to a setting, and lets it light up for a moment. A whole section is only gone to. */
function light(id) {
  const find = $('find'), at = $(id);
  if (find.value) (find.value = ''), find.dispatchEvent(new Event('input'));
  if (!at || at.matches('section')) return at?.scrollIntoView();
  // Open the chapter before testing visibility of the row itself.
  at.closest('#settings > [inert]')?.scrollIntoView({ block: 'nearest' });
  let row = at.closest('.line, .stack, .card') || at;
  // One that only shows with a certain choice, such as the limit of a live conversation: what is chosen stands before it.
  while (!row.checkVisibility() && row.previousElementSibling) row = row.previousElementSibling;
  row.scrollIntoView({ block: 'center' });
  row.classList.add('found');
  setTimeout(() => row.classList.remove('found'), 1800);
  if (!document.querySelector('dialog[open]')) landed();
}
/** Come from Ctrl K, the keyboard goes on where one has been led to: at the setting, in the search of the page, or at its head. */
function landed() {
  const search = $('view').querySelector('input[type=search]'), head = room.querySelector(':scope > div:not([hidden]) h1');
  const to = room.querySelector('.found :is([role=radio][tabindex="0"], input, select, textarea, button:not(.usual))') || (search?.value && search) || head;
  if (to === head) head?.setAttribute('tabindex', '-1');
  to?.focus({ preventScroll: true });
}
const links = () => [...nav.querySelectorAll('button'), ...pins.querySelectorAll('button')];
/** Those that can be reached: in the narrow list some stand behind “More”, and the names of the groups are only lines. */
const inSight = () => links().filter((b) => b.checkVisibility({ visibilityProperty: true }));
/** The list is one stop for Tab: the page that is open, or else the first. */
function stops() {
  const all = inSight(), here = all.find((b) => b.hasAttribute('aria-current'));
  const extra = all.find((b) => b.classList.contains('more')), tucked = !here && pins.querySelector('[aria-current]');
  if (extra) {
    extra.classList.toggle('selected', !!tucked);
    extra.setAttribute('aria-label', tucked ? `More pages, ${tucked.getAttribute('aria-label')} open` : 'More pages');
  }
  const on = here || (tucked && extra) || all[0];
  for (const b of links()) b.tabIndex = b === on ? 0 : -1;
}
/** The entry that stands for a page: its own, or that of the overview it lies in. */
const seat = (name) => [name, root(name), house(name)].map((n) => entries.get(n)).find((b) => b?.isConnected && !b.hidden);
function mark(name) {
  const on = seat(name), inside = entries.get(house(name));
  for (const b of entries.values()) {
    if (b === on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
    b.classList.toggle('holds', b === inside && b !== on);
  }
  stops();
  glideTo.forEach((move) => move());
  nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function mood(next) {
  how = { state: 'off', detail: '', ...next };
  const { state } = how;
  bob.setState(state);
  document.dispatchEvent(new CustomEvent('mood', { detail: how }));
  $('rouse').textContent = state === 'off' ? 'Wake me' : 'Let me rest';
  $('me').title = state === 'off' ? 'Wake Bob' : 'Let Bob rest';
  $('me').onclick = () => ask('start', 'wake', state === 'off').catch((e) => ui.toast(e.message));
  foot();
}
/** The line below the list: how he is, or what he is on and how far he has come. Its words change into the next ones, and the
 *  list makes room for the steps; how he is comes several times a second at times, so only what has changed is touched. */
let lastPath = '';
const says = (el, words) => swapText(el, words, { still: !current });
function foot() {
  const steps = !!now?.title && how.state !== 'off' && !!now.plan;
  if (!current || steps !== $('stages').hidden) return sayHow();
  flow($('live'), sayHow, { rows: () => [...$('side').children, $('stages')] });
}
function sayHow() {
  const { state, detail } = how, on = !!now?.title && state !== 'off', plan = on && now.plan, side = now?.others?.length || 0;
  $('live').classList.toggle('busy', on && !LAMP[state]);
  $('live').title = on ? now.title : '';
  $('live').querySelector('.lamp').className = `lamp ${LAMP[state] || 'lit'}`;
  says($('mood'), on && !['asking', 'yielding', 'error'].includes(state) ? now.title : MOOD[state] || MOOD.ready);
  const doing = [plan && `Step ${plan.at} of ${plan.steps.length}`, detail || (on && MOOD[state])].filter(Boolean).join(' · ');
  says($('more'), state === 'off' ? (shortcut ? `${shortcut} wakes me` : '') : (on && doing) || (side && `${side} more on the side`) || detail || MORE[state] || '');
  $('stages').hidden = !plan;
  const key = plan ? plan.at + '/' + plan.steps.length : '';
  if (plan && key !== lastPath) $('stages').replaceChildren(...ui.path(plan).children);
  lastPath = key;
}

let inScreen, resize;
api.on('home:event', ({ page, data }) => {
  if (page === 'home' && 'fullScreen' in data) return screenState(data.fullScreen);
  if (page === 'home' && data.step) return along(data.step);
  if (page === 'home' && data.orient) {
    if (data.here && data.here !== current || document.querySelector('dialog[open]')) return;
    if (!data.orient.tip && data.orient.style) return editStyle(data.orient.style);
    return tour.show(data.orient);
  }
  if (page === 'quick-control') return panel.command(data);
  if (page === 'home' && 'doing' in data) {
    bob.setDoing(data.doing);
    document.dispatchEvent(new CustomEvent('doing', { detail: data.doing }));
  } else if (page === 'home' && 'now' in data) {
    now = data.now;
    foot();
    document.dispatchEvent(new CustomEvent('work-update', { detail: now }));
  }
  else if (page === 'home') mood(data);
  if (page === 'self') return void document.dispatchEvent(new CustomEvent('told')); // he has changed something about himself, see settings-told.js
  if (page === 'news') versions(data);
  if (page === 'start' && 'panel' in data) return beside(data.panel);
  if (page === 'start' && data.forgot) forgot();
  if (page === 'start' && !data.answer) due();
  missed.keep(page, data);
  if (page === current) heard.forEach((fn) => fn(data));
  else if (current === 'start' && FEEDS.has(page)) hint();
});
/** What the start page tells of other pages. News of them come many times a second while he works, so it looks now and then. */
const FEEDS = new Set(['crew', 'rules', 'study', 'connections', 'skills', 'history', 'spaces', 'news']);
let hinting = null;
const hint = () => (hinting ||= setTimeout(() => ((hinting = null), current === 'start' && heard.forEach((fn) => fn({}))), 1200));
/** A newer Bob shows as a dot at “What’s new”, and in the settings. */
function versions(v) {
  const b = links().find((x) => x.dataset.page === 'news'), some = !!v?.newer || !!v?.fresh;
  for (const x of links()) if (['news', 'settings'].includes(x.dataset.page)) x.classList.toggle('some', some);
  more.classList.toggle('some', some);
  if (b) b.title = v?.newer ? `What’s new: Bob ${v.newer.version} is ready to install` : 'What’s new';
  document.dispatchEvent(new CustomEvent('versions', { detail: v }));
}
api.on('home:go', (name) => {
  // Personalize lies over the page, and nobody who asks for another one wants to stay on it. What was not applied is let go of.
  const over = document.querySelector('dialog.personalize[open]');
  if (over) along(-1);
  if (!over?.isConnected) return go(...name.split('#')); // 'settings#s-look': that part of it
  over.addEventListener('close', () => setTimeout(() => go(...name.split('#'))), { once: true });
});
document.addEventListener('go', ({ detail: d }) => go(d.name, d.part)); // from the settings, which have no other way to say it
document.addEventListener('seek', ({ detail: words }) => seek(words));
document.addEventListener('keys', () => showKeys());
const { page, pages, now: job, state: mind, fullScreen: expanded, used: usedBefore } = await api.invoke('home:call', { page: 'home', name: 'start' });

// --- the list of pages ---------------------------------------------------------------------------------------------
const has = (p) => (p.panel ? pages.includes('start') : pages.includes(p.name));
const there = PAGES.filter((p) => !p.alone && (has(p) || (p.house && PAGES.some((x) => x.at === p.name && has(x)))));
const entry = (p) => {
  const b = ui.h('button', { 'aria-label': p.title, title: p.title, onclick: () => go(p.name, p.panel && 'toggle') }, ui.icon(...ICONS[p.icon]), ui.h('span', {}, p.title));
  if (p.panel) b.title = `${p.title}, beside this window`, b.append(ui.h('i', { class: 'beside' }, ui.icon(...ICONS.open)));
  b.dataset.page = p.name;
  return b;
};
const fixed = there.filter((p) => !p.at && !p.of && !p.foot && !p.to), low = there.filter((p) => p.foot);
/** An entry for every page that can stand in the list, made once: so its focus and its mark stay when the list changes. */
const entries = new Map([...fixed, ...low].map((p) => [p.name, entry(p)]));
const numbered = [...fixed, ...low].slice(0, 9), shortcutPages = numbered.map((p) => p.title);
// Keyboard help follows the actual sidebar order. Prepare this one table
// without loading Settings, then move it into its permanent home on first use.
const shortcutTable = keyTable(ui, { pages: shortcutPages });
$('settings').append(ui.h('div', { id: 'allKeys', hidden: true }, shortcutTable));
numbered.forEach((p, i) => {
  entries.get(p.name).setAttribute('aria-keyshortcuts', `Control+${i + 1}`);
  entries.get(p.name).append(ui.h('kbd', { class: 'nth', 'aria-hidden': 'true' }, String(i + 1)));
});
const glideTo = []; // the marks of what is chosen
const used = { ...usedBefore }; // when each page was opened last
let pinned = [], lately = Object.keys(used).sort((a, b) => used[b] - used[a]);
/** What they pinned, then what they opened last. One that is there already keeps its place, so that nothing jumps under the hand. */
const chosen = () => [...new Set([...pinned, ...lately])].map((name) => there.find((p) => p.name === name && p.at)).filter(Boolean).slice(0, MOST);
function opened(name) {
  const p = there.find((x) => x.name === name);
  if (!p?.at) return list(name);
  used[name] = Date.now();
  const shown = chosen().some((x) => x.name === name);
  if (!shown) lately = [name, ...lately.filter((x) => x !== name)];
  ask('start', 'opened', name).catch(() => {});
  list(name);
}
/** Keeps a page in the list, or takes it out again. The same choice as on Personalize. */
async function pin(name, on) {
  const s = await api.invoke('settings:get'), style = styleOf(s?.styleKit), rest = style.pins.filter((x) => x !== name);
  if (on && rest.length >= 12) throw new Error('Twelve is the most. Take one out first.');
  const kept = await api.invoke('settings:set', { styleKit: { ...style, pins: on ? [...rest, name] : rest } });
  if (kept?.error) throw new Error(kept.error);
  pinned = on ? [...rest, name] : rest;
  list();
  mark(current);
  const { title } = pageOf(name);
  ui.toast(on ? `${title} stays in the list at the left.` : `${title} is out of the list.`, on ? undefined : ['Undo', () => pin(name, true)]);
}
/** Nothing was opened, as far as he knows. By a press here, or because they said so. */
function forgot() {
  for (const k of Object.keys(used)) delete used[k];
  lately = [];
  list();
  mark(current);
}
const mine = ui.h('button', { class: 'mine', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Choose what stands here', onclick: () => ui.menu(mine, [
  { icon: ui.icon(...ICONS.pin), text: 'Choose what stays here', run: () => editStyle('Start') },
  lately.length > 0 && { icon: ui.icon(...ICONS.close), text: 'Forget what I opened', run: () => ask('start', 'forgetLately').then(forgot, (e) => ui.toast(e.message)) },
].filter(Boolean)) }, ui.h('span', {}), ui.icon(...ICONS.more));
/** How many of them there is room for: the fixed ones and the foot always stay in sight. */
function room4() {
  const style = getComputedStyle(nav), inside = nav.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const row = entries.get(fixed[0]?.name)?.offsetHeight || 34, own = mine.isConnected && getComputedStyle(mine);
  const line = own ? mine.offsetHeight + parseFloat(own.marginTop) + parseFloat(own.marginBottom) : 36; // the word above them; in the narrow list only a stroke
  return Math.max(0, Math.floor((inside - fixed.length * row - line) / row));
}
let fitting = false;
const ownRows = () => [...nav.children].filter((el) => !el.classList.contains('marker'));
let fitted = ''; // for which size of the list it was filled last
/** Its rows are the same ones, in another place or new. While the whole list takes another width, that moves them (home/turn.js). */
const list = (open = missed.name || current) => (!current || fitting ? fill(open) : flow(nav, () => fill(open), { rows: ownRows }));
function fill(open) {
  const all = chosen(), n = Math.min(all.length, room4()), show = all.slice(0, n);
  const here = n > 0 && there.find((p) => p.name === open && p.at);
  if (here && !show.includes(here)) show[n - 1] = here; // the page that is open is among them in any case
  const pins = show.filter((p) => pinned.includes(p.name)).length;
  const word = !pins ? 'Last used' : pins === show.length ? 'Pinned' : 'Pinned and last used';
  if (mine.firstChild.textContent !== word) mine.firstChild.textContent = word; // the same one put in again would be laid out again
  const rows = show.map((p) => {
    if (!entries.has(p.name)) entries.set(p.name, entry(p));
    const b = entries.get(p.name);
    b.classList.toggle('pinned', pinned.includes(p.name));
    return b;
  });
  const next = [...nav.querySelectorAll(':scope > .marker'), ...fixed.map((p) => entries.get(p.name)), ...(show.length ? [mine, ...rows] : [])];
  const measured = mine.isConnected;
  if (next.length !== nav.children.length || next.some((el, i) => nav.children[i] !== el)) nav.replaceChildren(...next);
  if (!measured && mine.isConnected) return fill(open); // now it is known how much room its line takes
  fitted = `${nav.clientWidth} ${nav.clientHeight}`;
  stops();
}
// In a low window the narrow list has no room for the whole foot: the rest, and what the strip has no room for, stand behind “More”.
function morePages() {
  const pages = low.filter((p) => !entries.get(p.name).checkVisibility()).map((p) => ({ icon: ui.icon(...ICONS[p.icon]), text: p.title, run: () => go(p.name), current: current === p.name }));
  const tools = [...$('strip').querySelectorAll('.shortcuts')].filter((b) => !b.checkVisibility());
  if (tools.length) pages.push(pages.length ? null : false, ...tools.map((b) => ({
    icon: b.querySelector('svg').cloneNode(true), text: b.getAttribute('aria-label'), key: b.getAttribute('aria-keyshortcuts')?.replace('Control', 'Ctrl'), run: () => b.click(),
  })));
  ui.menu(more, pages.filter((x) => x !== false));
}
const more = ui.h('button', { class: 'more', title: 'More', 'aria-label': 'More pages', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: morePages },
  ui.icon(...ICONS.more), ui.h('span', {}, 'More'));
pins.append(...low.map((p) => entries.get(p.name)), more);
list();
glideTo.push(ui.marker(nav, () => nav.querySelector('[aria-current]')), ui.marker(pins, () => pins.querySelector('[aria-current]')));

let currentLook;
const wear = (s) => {
  pinned = styleOf(s.styleKit).pins;
  list();
  currentLook = { accent: s.accent, styleKit: s.styleKit, sessionSaver: !!s.sessionSaver, hasKey: s.hasKey };
  bob.accent = applyTheme(s.accent, s.look).a;
  dressHome(styleOf(s.styleKit));
  shortcut = String(s.shortcut || shortcut).replace('Control', 'Ctrl').replaceAll('+', ' ');
  foot();
};
/** What has changed is seen everywhere. From dark to light the whole window goes over at once, as one picture. */
let newest = null;
api.on('settings', (s) => {
  const other = currentLook && s.look !== currentLook.look && !calm() && document.visibilityState === 'visible' && !document.querySelector('dialog[open]');
  newest = s;
  const put = () => newest === s && (wear(s), document.dispatchEvent(new CustomEvent('settings', { detail: s })));
  if (!other || !document.startViewTransition) return put();
  document.documentElement.classList.add('recolor');
  const goes = document.startViewTransition(put), end = () => document.documentElement.classList.remove('recolor');
  goes.ready.catch(() => {}); // the next one has overtaken it
  goes.finished.then(end, end);
});
const firstLook = api.invoke('settings:get').then((s) => { if (!currentLook) wear(s); }, () => {});

// A normal sleep or the first key setup can keep a draft. A different account
// must never inherit one, including inactive Back entries and late responses.
const openingAccount = startRecent;
api.on('account-changed', () => {
  const loading = missed.name;
  if (current === 'start') {
    if (typeof leave === 'function') leave(true);
    leave = null;
    heard = [];
    $('view').replaceChildren();
  }
  startRecent.length = 0;
  startRecent = [];
  for (const entry of trail.all) if (entry.name === 'start') {
    entry.state = {};
    delete entry.keep;
  }
  clearTimeout(hinting);
  hinting = null;
  clearAnnouncements();
  clearTips?.();
  $('toast').hidden = true;
  $('toast').replaceChildren();
  $('stages').replaceChildren();
  now = null;
  bob.setDoing(null);
  mood({ state: how.state && how.state !== 'off' ? 'ready' : 'off' });
  sweep(); // not even for the moment in which words fade
  // Restart only a visible or already requested Start. Never interrupt an
  // unrelated page or a pending departure. loadPage revokes the old mount.
  if (loading === 'start' || (!loading && current === 'start')) {
    loadPage(pageOf('start'), undefined, loading ? startDestination : trail.at);
  }
});

new ResizeObserver(([entry]) => {
  const visible = entry.contentRect.width > 0;
  if (visible && fitted !== `${nav.clientWidth} ${nav.clientHeight}`) list(), mark(missed.name || current); // it may have come back from a drawer or side panel, and a taller window has room for more
  glideTo.forEach((move) => move({ time: 1 }));
}).observe(nav);
// Up and down go through the list, as in any other, and Home and End to its ends.
$('side').addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const all = inSight(), at = all.indexOf(document.activeElement), low = pins.contains(document.activeElement);
  const to = at < 0 ? undefined : { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1, ...(low && { ArrowRight: at + 1, ArrowLeft: at - 1 }) }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  all.at(to % all.length).focus();
});
/** How many tasks are due today, at their entry. */
const due = async () => {
  const b = entries.get('tasks');
  if (!b) return;
  const n = await ask('start', 'due').catch(() => 0), small = b.querySelector('.due') || ui.h('small', { class: 'due' });
  if (!small.isConnected) b.querySelector('.beside').before(small);
  small.textContent = n ? String(n) : '';
  b.setAttribute('aria-label', n ? `Tasks, ${n} for today, opens beside this window` : 'Tasks, opens beside this window');
};
/** The panel of tasks is open or shut: its entry shows it, and a second press shuts it. */
const beside = (on) => entries.get('tasks')?.setAttribute('aria-pressed', String(!!on));
due();
setInterval(() => document.hidden || due(), 60e3);
// In a narrow window the list is a row of signs, and opens with its names over the page.
$('names').append(ui.icon(...ICONS.menu));
function names(on) {
  if (on !== (document.body.dataset.list === 'open')) slide(() => opening(on));
}
function opening(on) {
  on ? (document.body.dataset.list = 'open') : delete document.body.dataset.list;
  $('names').setAttribute('aria-expanded', String(on));
  $('names').setAttribute('aria-label', on ? 'Close navigation' : 'Open navigation');
  $('names').title = on ? 'Close navigation' : 'Open navigation';
  refit();
}
/** The list has another width. Its rows are set going by slide(), and not by themselves. */
function refit() {
  const was = fitting;
  fitting = true;
  try { list(); } finally { fitting = was; }
  glideTo.forEach((move) => move({ time: 1 }));
}
// Too narrow for the names, or settings that bring a list of their own: then the pages are a row of signs.
const small = matchMedia('(max-width: 860px)'), tight = matchMedia('(max-width: 1399px)');
const narrow = () => small.matches || (tight.matches && current === 'settings') || document.documentElement.classList.contains('icon-sidebar');
function rail() {
  const on = narrow();
  if (on === document.body.classList.contains('rail')) return;
  document.body.classList.toggle('rail', on);
  names(false);
  refit();
}
for (const m of [small, tight]) m.addEventListener('change', rail);
document.addEventListener('arrange-start', rail);
rail();
$('names').onclick = () => names(document.body.dataset.list !== 'open');
addEventListener('pointerdown', (e) => document.body.dataset.list === 'open' && !$('side').contains(e.target) && names(false));
addEventListener('focusin', (e) => document.body.dataset.list === 'open' && !$('side').contains(e.target) && names(false));
$('skip').onclick = () => {
  const to = room.querySelector(':scope > div:not([hidden]) h1') || room;
  to.tabIndex = -1;
  to.focus();
};

const nth = (p) => (numbered.includes(p) ? `Ctrl+${numbered.indexOf(p) + 1}` : p.name === 'settings' ? 'Ctrl+,' : '');
const seek = finder({ pages: there.map((p) => ({ ...p, key: nth(p) })), openSettings, go, ask, state: () => how.state,
  run: (text, direct) => ask('start', 'run', direct ? { text, direct: 'typed' } : text).catch((e) => ui.toast(e.message)),
  showKeys: () => showKeys(), fullScreen: () => inScreen, toggleScreen: () => changeScreen(), landed });
$('seek').append(ui.icon(...ICONS.search), ui.h('span', {}, 'Find anything'), ui.h('kbd', {}, 'Ctrl K'));
$('seek').onclick = () => seek();
const showKeys = () => keySheet(ui, { wake: shortcut.replaceAll(' ', '+'), pages: shortcutPages, change: () => go('settings', 'shortcut') });
const editStyle = (tab, at) => personalize({ ui, api, pages, tab, at });
const tour = wayfinder({ ui, pageOf, above, go, editStyle, current: () => current,
  announce: (on) => pages.includes('quick') && ask('quick', 'guiding', on).catch(() => {}),
  read: (key) => pages.includes('quick') && ask('quick', 'narrate', key).catch((e) => key && ui.toast(e.message)) });
const panel = sidePanel({ enabled: pages.includes('quick'), room, ask, ui, go, tour });
document.addEventListener('personalize', (e) => editStyle(e.detail));
document.addEventListener('click', (e) => { if (e.target.closest('#styleEditor')) editStyle(); });
// At the right of the strip, the same on every page. The first two are signs alone, the other three say their names where there is room.
const tool = (kind, label, keys, sign, run) => ui.h('button', { class: `shortcuts ${kind}`, type: 'button', title: keys ? `${label} (${keys.replace('Control', 'Ctrl')})` : label, 'aria-label': label, 'aria-keyshortcuts': keys, onclick: run }, ui.icon(...ICONS[sign]), ui.h('span', {}, label));
$('strip').append(...[
  tool('customize', 'Personalize', '', 'brush', () => editStyle()),
  tool('keys', 'Keyboard shortcuts', 'Control+/', 'keys', () => showKeys()),
  tool('around', 'Show me around', 'F1', 'toolGuide', () => tour.show({ tip: 'tour' })),
  panel.button].filter(Boolean));
// Resize the existing native window. A private visit, selection and any
// unfinished input must survive the transition in both directions.
resize = ui.h('button', { class: 'shortcuts screen-mode', type: 'button', 'aria-keyshortcuts': 'F11',
  onmousedown: (e) => e.preventDefault(), onclick: () => changeScreen() });
$('strip').append(resize);
function screenState(on) {
  inScreen = !!on;
  if (!resize) return;
  document.body.classList.toggle('full-screen', inScreen);
  const label = inScreen ? 'Exit full screen' : 'Full screen';
  resize.setAttribute('aria-label', label);
  if (resize.dataset.tip !== undefined) resize.dataset.tip = label + ' (F11)';
  else resize.title = label + ' (F11)';
  resize.replaceChildren(inScreen ? ui.icon('M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5') : ui.icon(...ICONS.whole), ui.h('span', {}, label));
}
screenState(inScreen ?? expanded);
async function changeScreen() {
  const on = !inScreen;
  try {
    const next = await ask('home', 'fullScreen', on);
    if (next !== on) return ui.toast('I couldn’t change the window size.');
    screenState(next);
  } catch { ui.toast('Bring Bob’s window to the front and try again.'); }
}
/** From the list to the page and back, with one key. */
function around() {
  if (!room.contains(document.activeElement)) return $('skip').onclick();
  const active = inSight().find((b) => b.tabIndex === 0);
  const fallback = [$('names'), $('seek'), ...$('strip').querySelectorAll('button:enabled')].find((b) => b.checkVisibility());
  (active || fallback)?.focus();
}
const writing = () => document.activeElement?.isContentEditable ||
  (/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !/^(?:checkbox|range|radio)$/.test(document.activeElement.type));
/** Keys for the whole window. home/keys.js tells them to the user. */
addEventListener('keydown', (e) => {
  if (e.isComposing || e.defaultPrevented) return;
  if (e.key === 'Escape' && document.body.dataset.list === 'open') return names(false), $('names').focus();
  if (document.querySelector('dialog[open]:not(#finder)') || $('finder')?.open && e.key.toLowerCase() !== 'k') return;
  if (!e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey &&
      (e.key === 'F11' && (current !== 'welcome' || inScreen) || e.key === 'Escape' && inScreen && !document.querySelector('[role="menu"]'))) {
    e.preventDefault();
    if (!e.repeat) changeScreen();
    return;
  }
  if (current === 'welcome') return;
  const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey, key = e.key.toLowerCase();
  const what = ctrl && key === 'k' ? seek
    : ctrl && e.key === ',' ? () => go('settings')
    : ctrl && /^[1-9]$/.test(e.key) && numbered[e.key - 1] ? () => go(numbered[e.key - 1].name)
    : e.ctrlKey && !e.altKey && (key === '/' || e.key === '?') ? showKeys
    : ctrl && key === 'f' && !$('settings').hidden ? () => $('find')?.focus()
    : ctrl && key === 'f' && document.querySelector('#view .browse[aria-expanded=false]') ? () => document.querySelector('#view .browse').click() // everything he can do, with its search
    : ctrl && key === 'f' && document.querySelector('#view input[type=search]:not([hidden])') ? () => document.querySelector('#view input[type=search]').focus()
    : e.key === 'F1' && current !== 'welcome' ? () => tour.show({ tip: 'tour' })
    : e.key === 'F6' ? around
    : e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key) && !writing() ? () => step(e.key === 'ArrowLeft' ? -1 : 1)
    : null;
  if (!what) return;
  e.preventDefault();
  what();
});
// The two side buttons of a mouse go back and forward, as everywhere else.
addEventListener('mouseup', (e) => (e.button === 3 || e.button === 4) && (e.preventDefault(), document.querySelector('dialog[open]') || step(e.button === 3 ? -1 : 1)));
// Whoever holds Ctrl and thinks sees which number leads where.
let holding = null;
const numbers = (on) => (clearTimeout(holding), (holding = null), document.body.classList.toggle('numbers', on));
addEventListener('keydown', (e) => (e.key === 'Control' ? e.repeat || (holding = setTimeout(() => numbers(true), 400)) : numbers(false)));
addEventListener('keyup', (e) => e.key === 'Control' && numbers(false));
addEventListener('blur', () => numbers(false));
clearTips = startTips();
if (openingAccount === startRecent) {
  now = job;
  mood(mind);
}
if (pages.includes('news')) ask('news', 'view').then(versions, () => {});
addEventListener('mousemove', (e) => bob.lookAt((e.clientX - 50) / 380, (e.clientY - 76) / 300));
await go(...((pageOf(page?.split('#')[0]) && page) || (pages.includes('start') ? 'start' : pages.find((n) => PAGES.some((p) => p.name === n)))).split('#'));
// Now there is something to see. If another page was asked for in the meantime, it is the one they want.
const wanted = await api.invoke('home:call', { page: 'home', name: 'there' });
if (typeof wanted === 'string' && wanted && wanted !== page) await go(...wanted.split('#'));
// Prepare only the next likely page. Building Settings speculatively also
// starts Chromium's audio and video services, even on an unrelated visit.
function anticipate(event) {
  const name = event.target.closest?.('button[data-page]')?.dataset.page;
  if (!name || name === current) return;
  const p = there.find((item) => item.name === name);
  if (!p || p.panel || p.to) return;
  if (name === 'settings') {
    // It is the largest page: a mouse that only passes over its button does not want it.
    const b = event.target.closest('button');
    if (current !== 'welcome') setTimeout(() => b.matches(':hover, :focus') && openSettings().catch(() => {}), 90);
  } else moduleOf(p).catch(() => {});
}
$('side').addEventListener('pointerover', anticipate);
$('side').addEventListener('focusin', anticipate);
