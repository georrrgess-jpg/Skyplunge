// Rewind: the pages, documents and programs that were in front, by the hour and by the word. Off until it is switched on here.
import { ICONS } from '../icons.js';

if (!document.querySelector('link[href="home/rewind.css"]')) {
  await new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
    link.setAttribute('href', 'home/rewind.css');
    document.head.append(link);
  });
}
const SHOWN = 30; // rows of a part of the day, until more are asked for
const MINUTE = 60e3;
const PAGE = 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5s1-6.1 3.6-8.5', FILE = 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6', WINDOW = 'M4 5h16v14H4zM4 9h16';
const signs = new Map(), asks = new Map(); // the pictures of programs that are known, and those that were asked for
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const long = (ms) => (ms < 90e3 ? 'a minute' : ms < 60 * MINUTE ? `${Math.round(ms / MINUTE)} minutes` : `${(ms / 3600e3).toFixed(1).replace(/\.0$/, '')} ${ms < 63 * MINUTE ? 'hour' : 'hours'}`);
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (day) => new Date(`${day}T12:00`);

/** "Today", "Yesterday", "Mon 21" */
export function dayName(day, now = new Date()) {
  const back = Math.round((dateOf(key(now)) - dateOf(day)) / 864e5);
  return back === 0 ? 'Today' : back === 1 ? 'Yesterday' : `${dateOf(day).toLocaleDateString([], { weekday: 'short' })} ${dateOf(day).toLocaleDateString([], { day: 'numeric', ...(back > 25 && { month: 'short' }) })}`;
}

/** What was looked at again and again in a part of the day is one line: when it was last, how long in all, and how often. */
export function folded(items) {
  const by = new Map();
  for (const e of items) {
    const key = e.url || e.file || `${e.app} ${e.title}`, was = by.get(key);
    if (was) (was.ms += e.ms), was.times++, was.ids.push(e.id);
    else by.set(key, { ...e, times: 1, ids: [e.id] });
  }
  return [...by.values()];
}
/** A text in pieces, those that begin like a word they looked for apart. @returns [[piece, found]] */
export function lit(text, wanted) {
  const words = [...new Set(wanted.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])].filter((w) => !/^(?:the|and|was|for|with|that|had|about|from|open|page|today|yesterday|week|last)$/.test(w)).map((w) => (w.length > 4 ? w.replace(/(?<!s)s$/, '') : w)).sort((a, b) => b.length - a.length);
  if (!words.length) return [[text, false]];
  return text.split(new RegExp(`(?<![\\p{L}\\p{N}])((?:${words.join('|')})[\\p{L}\\p{N}]*)`, 'giu')).map((piece, i) => [piece, i % 2 === 1]).filter(([piece]) => piece);
}

export async function mount(el, { call, on, ui }) {
  const { h, row, button, icon, group, keyed } = ui;
  const sign = (name) => icon(...ICONS[name]);
  let shownNow = '', state = await call('view'), day = key(new Date()), asked = 0, timer = null;
  const picture = (name) => h('img', { class: 'kind', src: signs.get(name), alt: '' });
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };

  const search = h('input', { class: 'input', type: 'search', maxlength: '200', placeholder: 'A word that was on it, or a time: “heat pumps yesterday”', 'aria-label': 'Search what you had open', oninput: () => (clearTimeout(timer), (timer = setTimeout(draw, 180))), onkeydown: (e) => e.key === 'Enter' && draw() });
  const bar = h('div', { class: 'bar' }, search), days = h('div', { class: 'seg rw-days', role: 'group', 'aria-label': 'Day' }), hours = h('div', {}), list = h('div', {}), controls = h('div', {});
  let wide = new Set(); // parts of the day that are shown in full

  const forget = (e) => keyed('Delete', h('button', { class: 'icon-btn', title: 'Forget it', 'aria-label': `Forget: ${e.title || e.app}`, onclick: async () => {
    for (const id of e.ids || [e.id]) if (!(await attempt(() => call('forget', { id })))) break;
    draw();
  } }, sign('bin')));
  /** The sign of a program as Windows has it. Until it is there, and where there is none, its first letter. */
  function program(name) {
    const box = h('span', { class: 'kindof' }, signs.has(name) ? picture(name) : ui.letter(name));
    if (!signs.has(name)) {
      if (!asks.has(name)) asks.set(name, Promise.resolve(call('sign', name)).then((src) => typeof src === 'string' && src.startsWith('data:image/') && signs.set(name, src), () => {}).finally(() => asks.delete(name)));
      asks.get(name).then(() => signs.has(name) && box.replaceChildren(picture(name)));
    }
    return box;
  }
  /** @param found what they looked for, or nothing in a list of a day  @param first the one that is most likely meant */
  function item(e, found = '', first = false) {
    const opens = e.url || e.file, inside = (text) => lit(text, found).map(([piece, on]) => (on ? h('mark', {}, piece) : piece)), day = dayName(key(new Date(e.at))), at = first ? `${day}, ${clock(e.at)}` : clock(e.at);
    const title = h(opens ? 'button' : 'div', { class: 'rw-title', ...(opens && { title: 'Open it', onclick: () => attempt(() => call('open', e.id)) }) }, inside(e.title || e.app));
    // The name of a document is there already.
    const where = [found ? at : '', e.host || (e.file && e.file !== e.title ? e.file : '') || e.app, found ? `open for ${long(e.ms)}` : e.times > 1 ? `${e.times} times` : ''].filter(Boolean).join(' · ');
    if (opens) keyed('Enter', title);
    return h('div', { class: `rw${first ? ' first' : ''}`, 'aria-label': [e.title || e.app, where].join(', '), 'data-hour': String(new Date(e.at).getHours()) }, !first && h('time', {}, found ? day : at), h('span', { class: 'mark' }, e.kind === 'file' ? ui.kind(e.file || e.title, icon(FILE)) : e.kind === 'page' ? ui.letter(e.host || e.title) : program(e.app)),
      h('div', { class: 'grow' }, title, h('div', { class: 'rw-sub' }, where), e.text && found ? h('div', { class: 'rw-sub' }, inside(`${e.text}…`)) : null),
      h('div', { class: 'acts' }, !found && h('span', { class: 'rw-long' }, long(e.ms)), forget(e), first && opens && button('Open', () => attempt(() => call('open', e.id)))));
  }
  function part(name, all) {
    const some = wide.has(name) ? all : all.slice(0, SHOWN);
    return group(name, ...some.map((e) => item(e)), all.length > some.length ? h('div', { class: 'rw-more' }, button(`Show ${all.length - some.length} more`, () => (wide.add(name), draw()), 'quiet')) : null);
  }

  /** The day at a glance: how much was open in each hour. A press leads to it. */
  function drawHours(items) {
    const by = new Map();
    for (const e of items) by.set(new Date(e.at).getHours(), (by.get(new Date(e.at).getHours()) || 0) + e.ms);
    const from = Math.min(...by.keys()), to = Math.max(...by.keys());
    if (by.size < 3) return hours.replaceChildren();
    const name = (n) => new Date(2026, 0, 1, n).toLocaleTimeString([], { hour: 'numeric' });
    const step = to - from > 11 ? 3 : 1, first = Math.ceil(from / step) * step; // over a long day, every third hour has its name
    const short = (n) => (n % step ? '' : n === first || n === 12 ? name(n) : name(n).replace(/ ?[AP]M/i, ''));
    hours.replaceChildren(h('div', { class: 'rw-hours' }, ui.columns('How long things were open, by the hour', Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => ({
      name: short(n), long: name(n), value: by.get(n) || 0, text: by.has(n) ? long(Math.min(by.get(n), 3600e3)) : '',
      run: () => {
        const at = [...list.querySelectorAll('.rw')].find((r) => Number(r.dataset.hour) === n);
        at?.scrollIntoView({ block: 'center', behavior: ui.calm() ? 'auto' : 'smooth' });
        at?.focus({ preventScroll: true });
      },
    })))));
  }

  async function draw() {
    clearTimeout(timer);
    const mine = ++asked, text = search.value.trim();
    bar.hidden = !state.on && !state.days.length;
    days.hidden = hours.hidden = bar.hidden || text.length > 1;
    const known = [...new Set([key(new Date()), ...state.days])].slice(0, 9);
    if (!known.includes(day)) day = known[0];
    days.replaceChildren(...known.map((d) => h('button', { 'aria-pressed': String(d === day), 'aria-checked': String(d === day), onclick: () => ((day = d), (wide = new Set()), draw()) }, dayName(d))));
    if (bar.hidden) return void list.replaceChildren();
    const slow = setTimeout(() => mine === asked && !list.children.length && list.replaceChildren(group('', ui.bones(4))), 200);
    let got, wrong;
    try {
      got = await (text.length > 1 ? call('search', text) : call('day', day));
    } catch (e) {
      wrong = e.message;
    }
    clearTimeout(slow);
    if (mine !== asked) return;
    if (!got) return void list.replaceChildren(ui.trouble({ what: 'I couldn’t read this day', means: 'What I kept is still there.', again: draw, details: wrong }));
    list.className = '';
    void list.offsetWidth; // comes in anew
    list.className = shownNow === (shownNow = text || day) ? '' : 'rw-list';
    if (text.length > 1) {
      const [first, ...others] = got;
      ui.tell(got.length ? `${got.length} found` : 'Nothing found');
      setTimeout(() => ui.rows(list, '.rw'));
      return void list.replaceChildren(...(first ? [group('Most likely', item(first, text, true)), others.length > 0 && group('Or one of these', ...others.map((e) => item(e, text)))].filter(Boolean)
        : [group('', ui.empty('Nothing like that', 'Try another word that was on it, or leave out the time.', { mark: sign('search') }))]));
    }
    drawHours(got.items);
    const parts = new Map();
    for (const e of got.items) {
      const hour = new Date(e.at).getHours(), part = hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
      parts.set(part, [...(parts.get(part) || []), e]);
    }
    list.replaceChildren(...(parts.size ? [...parts].map(([name, all]) => part(name, folded(all))) : [group('', ui.empty(state.on ? 'Nothing yet' : 'Nothing from this day', state.on ? 'What you have in front for more than a few seconds turns up here. Pages take a few minutes, until your browser has them in its own history.' : 'Rewind is off.', { mark: sign('undo') }))]));
    ui.rows(list, '.rw');
  }

  function drawControls() {
    const skip = h('input', { class: 'input', type: 'text', maxlength: '1000', value: state.skip || '', placeholder: 'Slack, reddit.com', 'aria-label': 'Programs and sites to leave out', onchange: (e) => attempt(() => call('skip', e.target.value)).then(() => ui.toast('Saved. From now on these are left out.')) });
    const paused = state.paused > Date.now();
    if (!state.on && !state.days.length && state.able) controls.replaceChildren(group('', ui.empty('I keep nothing so far', 'Switch it on, and I note the title, the address and the first words of what you have in front. Never a picture, and never what you type.', { mark: sign('rewind'), act: button('Switch it on', () => attempt(() => call('switch', true)), 'flow') })));
    else controls.replaceChildren(
      state.trouble ? ui.notice({ what: 'I couldn’t save what I noted', means: state.trouble, acts: [/disk is full/.test(state.trouble) && button('Free up space', () => attempt(() => call('room'))), button('Try again', () => attempt(() => call('save')), 'main')].filter(Boolean) }) : '',
      group('', row({
        mark: sign('rewind'), title: 'Remember what I had open',
        sub: !state.able ? 'This PC can’t encrypt what I would keep, so this stays off.' : state.on ? (paused ? `Looking away until ${clock(state.paused)}.` : 'On. I note the title, the address and the first words, never a picture and never what you type.') : 'Off. I keep nothing of what is on your screen.',
        acts: [state.on && (paused ? button('Go on', () => attempt(() => call('pause', 0))) : button('Pause for an hour', () => attempt(() => call('pause', 60)), 'quiet')), ui.toggle(state.on, 'Remember what I had open', (next) => call('switch', next))].filter(Boolean),
      })),
    );
    options.replaceChildren(...(state.on || state.days.length ? [group('Options',
      row({ mark: sign('calendar'), title: 'Keep it for', sub: 'What is older is wiped by itself.', acts: [ui.seg('Keep it for', [[7, 'A week'], [30, 'A month'], [90, 'Three months']], state.keep, (d) => attempt(() => call('keep', d)))] }),
      row({ mark: sign('eye'), title: 'Leave out', sub: h('div', { class: 'rw-skip' }, 'Programs and sites, with commas between them.', skip) }),
      state.unproven.length ? row({ mark: sign('globe'), title: 'Pages I can’t keep', sub: `I can’t read the history of ${state.unproven.join(' and ')}, so I can’t tell whether a window is private. I leave its pages out.` }) : null,
      row({ mark: sign('bin'), title: 'Forget', sub: 'It is gone from the disk at once.', acts: [
        button('The last hour', async () => (await attempt(() => call('forget', { minutes: 60 }))) && (ui.toast('The last hour is forgotten.'), draw())),
        button('This day', async () => (await attempt(() => call('forget', { day }))) && (ui.toast(`${dayName(day)} is forgotten.`), draw())),
        ui.sure('Everything', 'All days go, for good. This can’t be taken back.', 'Forget everything', () => attempt(() => call('clear')), { kind: '' }),
      ] }),
    )] : []));
  }

  const options = h('div', {});
  const notes = ui.notes('Good to know', [
    [sign('lock'), 'Where it is kept', 'On this PC, encrypted for your Windows account. Asking me “What was that site I had open yesterday?” is answered here. Only when your question needs the AI do a few titles, sites and short passages that fit it go to OpenAI.'],
    [sign('eye'), 'What is never kept', 'Private windows, password managers, banks, passwords, pictures of your screen, and anything your browser’s own history doesn’t have. That works with Chrome, Edge, Firefox, Brave and Vivaldi.'],
    [sign('send'), 'Ask me', '“Find that article about heat pumps I was reading last week.” “When did I last open the budget?” “Forget the last hour.”'],
  ]);

  el.replaceChildren(ui.head('Rewind', 'Find again what you had open: by a word, by a time, or just ask me.'), controls, bar, days, hours, list, options, notes);
  const redraw = () => (drawControls(), draw());
  on(async (next) => {
    if (next.fresh) return search.value.trim().length < 2 && document.activeElement?.closest?.('.row, .rw') === null && draw();
    state = next;
    redraw();
  });
  redraw();
  return () => clearTimeout(timer);
}
