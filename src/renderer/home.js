// The frame of Bob's own window: the list of pages, and the one that is open.
// A page is a module in ./home that exports mount(el, { call, on, ui, go }):
//   call(name, data)  asks its part in the main process; throws an Error with words fit for the user
//   on(fn)            hears what the part tells it; stops by itself when the page is left
//   ui                the helpers of home/kit.js
//   go(page, part)    opens another page, at the element with that id, or with { find: words } in its search
//   ask(page, name, data)  as call, but of another page's part
// It may return a function that is called when the page is left.
import * as ui from './home/kit.js';
import { applyTheme } from './themes.js';
import { ICONS } from './icons.js';
import { bob } from './home/him.js';
import { finder } from './home/find.js';
import { startTips } from './tooltips.js';

// The list in the order it is shown; `words` are others by which a page can be found.
const PAGES = [
  { name: 'start', title: 'Start', icon: 'start', words: 'home dashboard today' },
  { name: 'crew', title: 'Workshop', icon: 'flow', part: 'Everyday', words: 'jobs tasks multitask background at once side by side workshop watch working' },
  { name: 'widgets', title: 'Widgets', icon: 'widgets', part: 'Everyday', words: 'timer checklist note clock focus stopwatch' },
  { name: 'rules', title: 'When this, do that', icon: 'bolt', part: 'Everyday', words: 'rules automation automatic trigger whenever if then invoice sort' },
  { name: 'study', title: 'Study coach', icon: 'quiz', part: 'Everyday', words: 'quiz learn flashcards exam revise notes test memorize' },
  { name: 'tutorials', title: 'Tutorials', icon: 'clapper', part: 'Everyday', words: 'tutorial record video guide how to steps screenshots' },
  { name: 'spaces', title: 'Setups', icon: 'layout', part: 'Everyday', words: 'windows workspace layout programs' },
  { name: 'web', title: 'Background browser', icon: 'globe', part: 'Everyday', words: 'web internet research look up results signed in' },
  { name: 'history', title: 'History and undo', icon: 'history', part: 'Everyday', words: 'lately jobs take back did' },
  { name: 'rewind', title: 'Rewind', icon: 'rewind', part: 'What I know', words: 'history yesterday seen site page open before find again timeline' },
  { name: 'memory', title: 'Memory', icon: 'memory', part: 'What I know', words: 'remember about you facts forget playlists' },
  { name: 'learned', title: 'What I’ve learned', icon: 'bulb', part: 'What I know', words: 'lessons corrections mistakes tricks' },
  { name: 'files', title: 'Your files', icon: 'folder', part: 'What I know', words: 'documents folders search pdf' },
  { name: 'connections', title: 'Connections', icon: 'plug', part: 'Set up', words: 'mail calendar apps gmail outlook notion' },
  { name: 'skills', title: 'Skills', icon: 'skill', part: 'Set up', words: 'teach learn record routine' },
  // These stand below the list, always in sight.
  { name: 'settings', title: 'Settings', icon: 'settings', foot: true, words: 'options preferences key voice look' },
  { name: 'news', title: 'What’s new', icon: 'gift', foot: true, words: 'update version release changes newest check for updates' },
  { name: 'privacy', title: 'Privacy', icon: 'shield', foot: true, words: 'data openai what is sent stays on this pc safety security microphone' },
  { name: 'welcome', title: 'Welcome', alone: true }, // without the list beside it
];
const MOOD = { off: 'Resting', ready: 'Ready', thinking: 'Thinking', acting: 'Working', drawing: 'Drawing', watching: 'Watching you', yielding: 'Waiting for you', asking: 'I have a question', soon: 'About to start', error: 'Something went wrong' };
const MORE = { ready: 'What would you like done?', thinking: 'One moment', watching: 'Do it as you always do', yielding: 'Go ahead', asking: 'It is up on my bar', error: 'Try me again' };
const LAMP = { off: 'hollow', asking: 'ask', yielding: 'ask', error: 'bad', ready: 'ready' };

const api = window.bobApi, $ = (id) => document.getElementById(id);
const nav = $('nav'), pins = $('pins'), room = $('page'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let current = '', heard = [], leave = null, asked = 0;
const trail = []; // the pages one has been on, to go back to
let how = {}, now = null, shortcut = ''; // his state, the job he is on, and the keys that call him

const ask = async (page, name, data) => {
  const r = await api.invoke('home:call', { page, name, data });
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

/** The settings stand in a file of their own and are fetched once. */
let settings = null;
const openSettings = () => (settings ||= (async () => {
  const doc = new DOMParser().parseFromString(await (await fetch('settings.html')).text(), 'text/html');
  $('settings').append(...[...doc.querySelector('main').children].map((el) => document.importNode(el, true)));
  return import('./settings.js');
})());

/** The next page is made ready first and then takes the place of the one before, so that nothing flickers. */
async function go(name, part) {
  const page = PAGES.find((p) => p.name === name);
  if (!page) return;
  const mine = ++asked, ears = [], own = name === 'settings', el = ui.h('div', {});
  mark(name);
  let left = null;
  try {
    if (own) await openSettings();
    else {
      el.dataset.area = name;
      const { mount } = await import(`./home/${name}.js`);
      left = await mount(el, { call: (what, data) => ask(name, what, data), on: (fn) => ears.push(fn), ui: { ...ui, head: (title, text, act) => ui.head(title, text, ICONS[page.icon], act) }, go, ask });
    }
  } catch (e) {
    console.error(e);
    el.replaceChildren(ui.head(page.title, '', ICONS[page.icon]), ui.group('', ui.trouble({ what: `I couldn’t open ${page.title}`, means: 'Nothing is lost. Something I needed for it was busy or could not be read. If it stays like this, close me and start me again.', again: () => go(name, part), details: e?.message })));
  }
  if (mine !== asked) return void (typeof left === 'function' && left()); // they have gone on meanwhile
  const swap = () => {
    if (typeof leave === 'function') leave();
    leave = left;
    if (trail.at(-1) !== name && name !== 'welcome') trail.push(name), trail.splice(0, trail.length - 30);
    current = name;
    heard = ears;
    document.body.dataset.page = name;
    $('settings').hidden = !own;
    // Coming back to the settings one finds all of them, not what was searched for the last time.
    if (!own && $('find')?.value) ($('find').value = ''), $('find').dispatchEvent(new Event('input'));
    $('view').hidden = own;
    $('view').replaceChildren(...(own ? [] : [el]));
    room.scrollTop = 0;
    const fresh = own ? $('settings') : el;
    fresh.classList.add('arriving');
    setTimeout(() => fresh.classList.remove('arriving'), 600);
    if (own && typeof part === 'string') light(part);
    // Come from Ctrl K, the page has what was looked for in its own search.
    const search = part?.find && el.querySelector('input[type=search]');
    if (search) (search.value = part.find), search.dispatchEvent(new Event('input')), search.focus();
    document.title = name === 'start' ? 'Bob' : `${page.title} · Bob`;
  };
  // Only between the introduction and the start does Bob go over from one page to the other. A picture of the whole
  // window for every other page cost several frames each time, and the page comes in by itself (.arriving).
  const glides = [current, name].includes('welcome') && [current, name].includes('start');
  if (glides && !calm.matches && document.startViewTransition) document.startViewTransition(swap).ready.catch(() => {}); // one that is overtaken by the next
  else swap();
}
/** Goes to a setting, and lets it light up for a moment. A whole section is only gone to. */
function light(id) {
  const find = $('find'), at = $(id);
  if (find.value) (find.value = ''), find.dispatchEvent(new Event('input'));
  if (!at || at.matches('section')) return at?.scrollIntoView();
  const row = at.closest('.line, .stack, .card') || at;
  row.scrollIntoView({ block: 'center' });
  row.classList.add('found');
  setTimeout(() => row.classList.remove('found'), 1800);
}
const links = () => [...nav.querySelectorAll('button'), ...pins.children];
function mark(name) {
  for (const b of links()) {
    if (b.dataset.page === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function mood(next) {
  how = { state: 'off', detail: '', ...next };
  const { state } = how;
  bob.setState(state === 'soon' ? 'ready' : state);
  document.dispatchEvent(new CustomEvent('mood', { detail: how }));
  $('rouse').textContent = state === 'off' ? 'Wake me' : 'Let me rest';
  $('me').title = state === 'off' ? 'Wake Bob' : 'Let Bob rest';
  $('me').onclick = () => ask('start', 'wake', state === 'off').catch((e) => ui.toast(e.message));
  foot();
}
/** The line below the list: how he is, or what he is on and how far he has come. */
function foot() {
  const { state, detail } = how, on = !!now?.title && state !== 'off', plan = on && now.plan, side = now?.others?.length || 0;
  $('live').classList.toggle('busy', on && !LAMP[state]);
  $('live').title = on ? now.title : '';
  $('live').querySelector('.lamp').className = `lamp ${LAMP[state] || 'lit'}`;
  $('mood').textContent = on && !['asking', 'yielding', 'error'].includes(state) ? now.title : MOOD[state] || MOOD.ready;
  const doing = [plan && `Step ${plan.at} of ${plan.steps.length}`, detail || (on && MOOD[state])].filter(Boolean).join(' · ');
  $('more').textContent = state === 'off' ? shortcut && `${shortcut} calls me` : (on && doing) || (side && `${side} more on the side`) || detail || MORE[state] || '';
  $('stages').hidden = !plan;
  if (plan) $('stages').replaceChildren(...ui.path(plan).children);
}

api.on('home:event', ({ page, data }) => {
  if (page === 'home' && 'doing' in data) {
    bob.setDoing(data.doing);
    document.dispatchEvent(new CustomEvent('doing', { detail: data.doing }));
  } else if (page === 'home' && 'now' in data) (now = data.now), foot();
  else if (page === 'home') mood(data);
  if (page === 'news') versions(data);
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
  b?.classList.toggle('some', some);
  if (b) b.title = v?.newer ? `What’s new: Bob ${v.newer.version} is there` : 'What’s new';
  document.dispatchEvent(new CustomEvent('versions', { detail: v }));
}
api.on('home:go', (name) => go(...name.split('#'))); // 'settings#s-look': that part of it
document.addEventListener('go', ({ detail }) => go(detail.name, detail.part)); // from the settings, which have no other way to say it
document.addEventListener('seek', ({ detail }) => seek(detail));
const wear = (s) => {
  bob.accent = applyTheme(s.accent, s.look).a;
  shortcut = String(s.shortcut || shortcut).replace('Control', 'Ctrl').replaceAll('+', ' ');
  foot();
};
api.on('settings', (s) => (wear(s), document.dispatchEvent(new CustomEvent('settings', { detail: s }))));
api.invoke('settings:get').then(wear, () => {});

const { page, pages, now: job, state: mind } = await api.invoke('home:call', { page: 'home', name: 'start' });
const there = PAGES.filter((p) => pages.includes(p.name) && !p.alone);
const entry = (p) => {
  const b = ui.h('button', { title: p.title, onclick: () => go(p.name) }, ui.icon(...ICONS[p.icon]), ui.h('span', {}, p.title));
  b.dataset.page = p.name;
  return b;
};
const listed = there.filter((p) => !p.foot);
nav.append(...listed.flatMap((p, i) => [p.part && p.part !== listed[i - 1]?.part && ui.h('h2', {}, p.part), entry(p)].filter(Boolean)));
pins.append(...there.filter((p) => p.foot).map(entry));
// Up and down go through the list, as in any other, and Home and End to its ends.
$('side').addEventListener('keydown', (e) => {
  const all = links(), at = all.indexOf(document.activeElement);
  const to = at < 0 ? undefined : { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1, ...(pins.contains(document.activeElement) && { ArrowRight: at + 1, ArrowLeft: at - 1 }) }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  all.at(to % all.length).focus();
});
const seek = finder({ pages: there, openSettings, go, ask, state: () => how.state, run: (words) => ask('start', 'run', words).catch((e) => ui.toast(e.message)) });
$('seek').append(ui.icon(...ICONS.search), ui.h('span', {}, 'Find anything'), ui.h('kbd', {}, 'Ctrl K'));
$('seek').onclick = () => seek();
/** Keys for the whole window: Ctrl+K finds, Ctrl+, opens the settings, Ctrl+1 to 9 the pages in their order, Alt+Left goes back. */
addEventListener('keydown', (e) => {
  if (current === 'welcome' || document.querySelector('dialog[open]') && e.key.toLowerCase() !== 'k') return;
  const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  const what = ctrl && e.key.toLowerCase() === 'k' ? seek
    : ctrl && e.key === ',' ? () => go('settings')
    : ctrl && /^[1-9]$/.test(e.key) && listed[e.key - 1] ? () => go(listed[e.key - 1].name)
    : ctrl && e.key.toLowerCase() === 'f' && (current === 'settings' || document.querySelector('#view input[type=search]:not([hidden])')) ? () => (current === 'settings' ? $('find') : document.querySelector('#view input[type=search]')).focus()
    : e.altKey && e.key === 'ArrowLeft' && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && trail.length > 1 ? () => (trail.pop(), go(trail.pop()))
    : null;
  if (!what) return;
  e.preventDefault();
  what();
});
startTips();
now = job;
mood(mind);
if (pages.includes('news')) ask('news', 'view').then(versions, () => {});
addEventListener('mousemove', (e) => bob.lookAt((e.clientX - 50) / 380, (e.clientY - 76) / 300));
await go(...(page || (pages.includes('start') ? 'start' : pages.find((n) => PAGES.some((p) => p.name === n)))).split('#'));
api.invoke('home:call', { page: 'home', name: 'there' }); // now there is something to see
// The other pages are fetched while nobody waits, so that the first visit is as quick as the next.
requestIdleCallback(async () => {
  for (const p of there) if (p.name !== 'settings') await import(`./home/${p.name}.js`).catch(() => {});
  if (current !== 'welcome' && pages.includes('settings')) openSettings().catch(() => {});
}, { timeout: 2000 });
// Where the list of pages is longer than the window, it fades out at the end that goes on.
const fade = () => (nav.classList.toggle('above', nav.scrollTop > 3), nav.classList.toggle('below', nav.scrollHeight - nav.scrollTop - nav.clientHeight > 3));
nav.addEventListener('scroll', fade, { passive: true });
new ResizeObserver(fade).observe(nav);
