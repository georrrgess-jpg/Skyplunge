// The page "Background browser": what Bob is doing on the web right now, what
// he has brought back, and where he is signed in. Everything from the web goes
// in as text.
import { ICONS } from '../icons.js';
import { keep } from './keep.js';
import { host, words } from './words.js';

const GLOBE = ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M4 12h16', 'M12 4c2.200 2.300 3.200 5 3.200 8s-1 5.700-3.200 8c-2.200-2.300-3.200-5-3.200-8s1-5.700 3.200-8z'];
const PERSON = ['M12 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', 'M5 19.500c.600-3.300 3.300-5 7-5s6.400 1.700 7 5'];
const DONE = ['M5 12.500l4.500 4.500L19 7.500'];
const EYE = ['M3.500 12S6.500 6.500 12 6.500 20.500 12 20.500 12 17.500 17.500 12 17.500 3.500 12 3.500 12z', 'M12 14.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z'];
const FEW = 8; // rows of a table before "Show all"

const cents = (usd) => (usd < 0.001 ? 'less than 0.1 cents' : `${(usd * 100).toFixed(1)} cents`);
const steps = (n) => `${n} ${n === 1 ? 'step' : 'steps'}`;
function ago(at) {
  const min = Math.round((Date.now() - at) / 60e3);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, group, notes, row, button, empty, toggle, toast } = ui;
  const tried = (fn) => async (...a) => {
    try {
      return await fn(...a);
    } catch (e) {
      toast(e.message);
    }
  };
  const of = (id) => words(h, tried((url) => call('open', { id, url })));

  // --- what is going on ------------------------------------------------------------------
  function running(j) {
    const acts = [
      button('Stop', tried(() => call('drop', j.id)), 'quiet danger'),
      j.steps || j.waiting ? button(j.shown ? 'Hide' : 'Watch', tried(() => call(j.shown ? 'hide' : 'show', j.id))) : null,
      j.waiting ? button('Carry on', tried(() => call('on', j.id))) : null,
    ].filter(Boolean);
    return h('div', {},
      row({ mark: icon(...GLOBE), title: j.title, sub: `${j.waiting ? `Your turn: ${j.waiting}` : j.step}${j.steps ? `  ·  ${steps(j.steps)}, ${cents(j.usd)}` : ''}`, acts }),
      j.picture.startsWith('data:image/jpeg;base64,') && h('img', { src: j.picture, alt: `The page that ${j.title} is on`, class: 'pic' }));
  }

  const whole = new Set(); // results whose rows are all shown
  function result(r) {
    const { table } = r, w = of(r.id), all = whole.has(r.id), rows = table ? (all ? table.rows : table.rows.slice(0, FEW)) : [];
    const shown = table && w.grid(table.head, rows.map((x) => x.cells.map((c, n) => ({ text: c, href: n === 0 ? x.href : '' }))));
    const body = w.text(r.result), kept = keep(ui, { table }, (as, show) => call('save', { id: r.id, as, show }));
    const sources = r.sources.length > 0 && h('div', { class: 'from' }, 'From', ...r.sources.map((s) => w.link(s.url, host(s.url) + (r.sources.filter((x) => host(x.url) === host(s.url)).length > 1 ? `: ${s.title.slice(0, 32)}` : ''))));
    const el = h('div', { class: 'card' },
      row({ mark: icon(...(r.kind === 'ready' ? EYE : DONE)), title: r.title, sub: `${ago(r.at)}  ·  ${steps(r.steps)}, ${cents(r.usd)}`, acts: [
        button('Copy', tried(async () => (await call('copy', r.id), toast(table ? 'Table copied. Paste it anywhere.' : 'Copied.'))), 'quiet'),
        r.ready || r.open ? button(r.ready ? 'View' : 'Show the browser', tried(() => call('show', r.id))) : null,
        h('button', { class: 'icon-btn', 'aria-label': `Remove ${r.title}`, title: 'Remove', 'aria-keyshortcuts': 'Delete', onclick: tried(async () => {
          ui.undone(el, `Removed: ${r.title}`, tried(async () => draw(await call('restore'))));
          draw(await call('remove', r.id));
        }) }, icon('M7 7l10 10', 'M17 7L7 17')),
      ].filter(Boolean) }),
      h('div', { class: 'words' }, h('p', { class: 'said' }, r.spoken), ...body), shown,
      table && table.rows.length > FEW && button(all ? 'Show fewer' : `Show all ${table.rows.length}`, () => {
        all ? whole.delete(r.id) : whole.add(r.id);
        drawn = '';
        draw(now);
      }),
      sources, h('div', { class: 'rs-keep' }, kept.open, kept.more, kept.kinds));
    return el;
  }

  // --- putting it together -------------------------------------------------------------------
  const asked = h('input', { class: 'input', placeholder: 'What should I look for?', 'aria-label': 'What should I look for?', maxlength: '2000' });
  const begin = tried(async () => {
    if (!asked.value.trim()) return asked.focus();
    const state = await call('start', asked.value);
    asked.value = '';
    draw(state);
  });
  asked.addEventListener('keydown', (e) => e.key === 'Enter' && begin());
  const live = h('div', {}), title = h('h2', {}, 'Results'), cards = h('div', { class: 'ones' }), results = h('section', { class: 'group' }, title, cards), below = h('div', {});
  let now = null, drawn = '';

  function draw(state) {
    if (!state) return;
    now = state;
    live.replaceChildren(...(state.live.length ? [group('Right now', ...state.live.map(running))] : []));
    // The rest only when it has changed, so that nothing moves under the pointer.
    const { live: _, ...rest } = state, key = JSON.stringify(rest);
    if (key === drawn) return;
    drawn = key;
    title.hidden = !state.results.length;
    ui.list(cards, state.results.map((r) => ({ ...r, all: whole.has(r.id) })), (r) => r.id, result, () => (now.live.length ? '' : h('div', { class: 'card' }, empty('Nothing looked up yet', 'Ask for something above and carry on with your work.', { ghost: [[icon(...GLOBE), 'A quiet dishwasher under 600 dollars'], [icon(...GLOBE), 'Opening hours of the town hall']] }))));
    below.replaceChildren(
      group('Signed in',
        ...state.accounts.map((a) => row({ mark: icon(...PERSON), title: a, sub: 'Only in my browser, not in yours', acts: [button('Sign out', tried(async () => (draw(await call('signOut', a)), toast(`Signed out of ${a}.`))))] })),
        row({ mark: icon(...ICONS.key), title: 'Stay signed in', sub: state.accounts.length ? 'Switched off, I forget every site as soon as a job is over.' : 'When a site wants a sign-in, I show you its page and you do it. Switched off, I forget it as soon as the job is over.', acts: [toggle(state.keep, 'Stay signed in', (v) => call('keep', v))] })),
      group('Start afresh', row({ mark: icon(...ICONS.bin), title: 'Clear everything', sub: 'Stops what is running, and removes results, cookies and sign-ins.', acts: [ui.sure('Clear', 'Results, cookies and sign-ins of my browser go, and what is running stops.', 'Clear everything', tried(async () => (draw(await call('clear')), toast('Cleared.'))))] })),
      notes('Good to know', [
        [icon(...ICONS.lock), 'What stays on this PC', 'Results and sign-ins are kept only here, and I stay out of your home network.'],
        [icon(...ICONS.cloud), 'What goes to OpenAI', 'The text of the pages I read while I work, now and then with a small picture of one.'],
        [icon(...ICONS.shield), 'What I never do here', 'Type passwords or card numbers, or send, buy, book or post anything.'],
      ]));
  }

  el.append(
    head('Background browser', 'I look things up, compare and fill in forms in a browser of my own, while you keep your mouse and your windows.'),
    h('div', { class: 'bar' }, asked, button('Look it up', begin, 'flow')),
    live, results, below);
  on(draw);
  draw(await call('state'));
}
