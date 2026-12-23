// The frame of Bob's own window: the list of pages, and the one that is open.
// A page is a module in ./home that exports mount(el, { call, on, ui, go }):
//   call(name, data)  asks its part in the main process; throws an Error with words fit for the user
//   on(fn)            hears what the part tells it; stops by itself when the page is left
//   ui                the helpers of home/kit.js
//   go(page, part)    opens another page, at the element with that id
// It may return a function that is called when the page is left.
import * as ui from './home/kit.js';
import { applyTheme } from './themes.js';
import { ICONS } from './icons.js';
import { bob } from './home/him.js';

const PAGES = [
  { name: 'start', title: 'Start', icon: 'start' },
  { name: 'widgets', title: 'Widgets', icon: 'tasks' },
  { name: 'spaces', title: 'Setups', icon: 'layout' },
  { name: 'memory', title: 'Memory', icon: 'memory' },
  { name: 'learned', title: 'What I’ve learned', icon: 'spark' },
  { name: 'files', title: 'Your files', icon: 'folder' },
  { name: 'connections', title: 'Connections', icon: 'link' },
  { name: 'skills', title: 'Skills', icon: 'teach' },
  { name: 'web', title: 'Background browser', icon: 'globe' },
  { name: 'history', title: 'History and undo', icon: 'clock' },
  { name: 'settings', title: 'Settings', icon: 'settings', last: true },
  { name: 'welcome', title: 'Welcome', alone: true }, // without the list beside it
];
const MOOD = { off: 'Resting', ready: 'Awake', thinking: 'Thinking', acting: 'Working', drawing: 'Drawing', watching: 'Watching you', yielding: 'Waiting for you', asking: 'Has a question', soon: 'About to start', error: 'Something went wrong' };

const api = window.bobApi, $ = (id) => document.getElementById(id);
const nav = $('nav'), room = $('page'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let current = '', heard = [], leave = null, asked = 0;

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
      left = await mount(el, { call: (what, data) => ask(name, what, data), on: (fn) => ears.push(fn), ui: { ...ui, head: (title, text) => ui.head(title, text, ICONS[page.icon]) }, go });
    }
  } catch (e) {
    console.error(e);
    el.replaceChildren(ui.head(page.title, '', ICONS[page.icon]), ui.group('', ui.empty('This page did not open', 'Close the window and try again.')));
  }
  if (mine !== asked) return void (typeof left === 'function' && left()); // they have gone on meanwhile
  const swap = () => {
    if (typeof leave === 'function') leave();
    leave = left;
    current = name;
    heard = ears;
    document.body.dataset.page = name;
    $('settings').hidden = !own;
    $('view').hidden = own;
    $('view').replaceChildren(...(own ? [] : [el]));
    room.scrollTop = 0;
    if (own && part) document.getElementById(part)?.scrollIntoView();
    document.title = name === 'start' ? 'Bob' : `${page.title} · Bob`;
  };
  if (current && !calm.matches && document.startViewTransition) document.startViewTransition(swap).ready.catch(() => {}); // one that is overtaken by the next
  else swap();
}
function mark(name) {
  for (const b of nav.children) {
    if (b.dataset.page === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

function mood({ state = 'off', detail = '' } = {}) {
  bob.setState(state === 'soon' ? 'ready' : state);
  document.dispatchEvent(new CustomEvent('mood', { detail: { state, detail } }));
  $('mood').textContent = (state === 'acting' && detail) || MOOD[state] || MOOD.ready;
  $('me').title = state === 'off' ? 'Wake Bob' : 'Let Bob rest';
  $('me').onclick = () => ask('start', 'wake', state === 'off').catch((e) => ui.toast(e.message));
}

api.on('home:event', ({ page, data }) => {
  if (page === 'home' && 'doing' in data) {
    bob.setDoing(data.doing);
    document.dispatchEvent(new CustomEvent('doing', { detail: data.doing }));
  } else if (page === 'home') mood(data);
  if (page === current) heard.forEach((fn) => fn(data));
});
api.on('home:go', (name) => go(name));
const wear = (s) => (bob.accent = applyTheme(s.accent, s.look).a);
api.on('settings', (s) => (wear(s), document.dispatchEvent(new CustomEvent('settings', { detail: s }))));
api.invoke('settings:get').then(wear, () => {});

const { page, pages } = await api.invoke('home:call', { page: 'home', name: 'start' });
nav.append(...PAGES.filter((p) => pages.includes(p.name) && !p.alone).map((p) => {
  const b = ui.h('button', { class: p.last ? 'last' : '', title: p.title, onclick: () => go(p.name) }, ui.icon(...ICONS[p.icon]), ui.h('span', {}, p.title));
  b.dataset.page = p.name;
  return b;
}));
// Up and down go through the list, as in any other.
nav.addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...nav.children];
  if (!step) return;
  e.preventDefault();
  all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
});
mood(pages.includes('start') ? await ask('start', 'state') : {});
addEventListener('mousemove', (e) => bob.lookAt((e.clientX - 50) / 380, (e.clientY - 76) / 300));
await go(page || (pages.includes('start') ? 'start' : pages.find((n) => PAGES.some((p) => p.name === n))));
