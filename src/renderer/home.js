// The frame of Bob's own window: the list of pages, and the one that is open.
// A page is a module in ./home that exports mount(el, { call, on, ui }):
//   call(name, data)  asks its part in the main process; throws an Error with words fit for the user
//   on(fn)            hears what the part tells it; stops by itself when the page is left
//   ui                the helpers of home/kit.js
import * as ui from './home/kit.js';
import { applyTheme } from './themes.js';

const PAGES = [
  { name: 'memory', title: 'Memory', icon: ['M12 4a4 4 0 0 0-4 3.2A3.8 3.8 0 0 0 5.5 14 3.6 3.6 0 0 0 9 19.5c1.4 0 2.4-.5 3-1.4.6.9 1.6 1.4 3 1.4a3.6 3.6 0 0 0 3.5-5.5A3.8 3.8 0 0 0 16 7.2 4 4 0 0 0 12 4z', 'M12 4v14'] },
  { name: 'files', title: 'Your files', icon: ['M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z'] },
  { name: 'connections', title: 'Connections', icon: ['M9 7H7a5 5 0 0 0 0 10h2', 'M15 7h2a5 5 0 0 1 0 10h-2', 'M8.5 12h7'] },
  { name: 'skills', title: 'Skills', icon: ['M12 4l2.3 4.9 5.2.7-3.8 3.7.9 5.3L12 16l-4.6 2.6.9-5.3L4.500 9.600l5.200-.7z'] },
  { name: 'web', title: 'Background browser', icon: ['M4 6.500a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 9h16'] },
  { name: 'history', title: 'History and undo', icon: ['M4.500 12a7.500 7.500 0 1 0 2.400-5.500', 'M4 4v4h4', 'M12 8v4l3 2'] },
];

const api = window.bobApi, nav = document.getElementById('nav'), room = document.getElementById('page');
let current = '', heard = [];

async function go(name) {
  const page = PAGES.find((p) => p.name === name);
  if (!page) return;
  current = name;
  heard = [];
  for (const b of nav.children) b.toggleAttribute('aria-current', b.dataset.page === name);
  const el = ui.h('div', {}), mine = heard;
  room.replaceChildren(el);
  room.scrollTop = 0;
  const call = async (what, data) => {
    const r = await api.invoke('home:call', { page: name, name: what, data });
    if (!r.ok) throw new Error(r.message);
    return r.value;
  };
  try {
    const { mount } = await import(`./home/${name}.js`);
    if (current === name) await mount(el, { call, on: (fn) => mine.push(fn), ui });
  } catch (e) {
    console.error(e);
    el.replaceChildren(ui.head(page.title), ui.empty('This page did not open', 'Close the window and try again.'));
  }
}

api.on('home:event', ({ page, data }) => page === current && heard.forEach((fn) => fn(data)));
api.on('home:go', go);
api.on('settings', (s) => applyTheme?.(s.accent));

const { page, pages } = await api.invoke('home:call', { page: 'home', name: 'start' });
nav.append(...PAGES.filter((p) => pages.includes(p.name)).map((p) => {
  const b = ui.h('button', { onclick: () => go(p.name) }, ui.icon(...p.icon), p.title);
  b.dataset.page = p.name;
  return b;
}));
go(page || pages.find((n) => PAGES.some((p) => p.name === n)));
