// What Bob did, newest first, with a way back. Where all of a job can come back, Undo does it at once and offers to do it
// again; where something would stay as it is, the page first says what.
import { ICONS } from '../icons.js';

const KEEP = [[1, 'For a day'], [7, 'For a week'], [30, 'For a month'], [0, 'Not at all']];
const DAY = 864e5, WEEK = 7;

const start = (at) => new Date(at).setHours(0, 0, 0, 0);
const dayOf = (at) => {
  const days = Math.round((start(Date.now()) - start(at)) / DAY);
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : new Date(at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const weekday = (at, weekday) => new Date(at).toLocaleDateString([], { weekday });
const things = (n) => (n === 1 ? 'One thing' : `${n} things`);
const room = (bytes) => (bytes < 1e5 ? '' : ` The copies take ${bytes < 1e9 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1)} GB`}.`);
const ENDED = { stopped: 'you stopped it', failed: 'it ran into a problem', cut: 'it was cut short' };

/** The seven days up to today with how much was done on each. Nothing when there is no week to look back on. */
export function lately(jobs, now = Date.now()) {
  const days = Array.from({ length: WEEK }, (_, i) => new Date(new Date(now).setDate(new Date(now).getDate() - (WEEK - 1 - i))).setHours(0, 0, 0, 0));
  const list = days.map((at) => ({ at, n: jobs.filter((j) => start(j.at) === at).length }));
  return list.filter((d) => d.n).length > 1 ? list : [];
}

export async function mount(el, { call, on, ui }) {
  const { h, head, group, row, button, empty, icon, toast } = ui;
  const search = h('input', { class: 'input', type: 'search', maxlength: '200', placeholder: 'Search what I did', 'aria-label': 'Search what I did', oninput: () => show() }), finder = h('div', { class: 'bar', hidden: true }, search);
  const week = h('div', {}), list = h('div', {}), foot = h('div', {});
  const left = h('div', {}); // what is not finished yet
  const days = new Map(); // the heading of a day -> its part of the page, kept so that its rows can glide
  let open = null; // the job whose way back is being looked at: { id, redo, found }
  let doing = false;
  let known = []; // the jobs that are shown
  el.append(head('History', 'What I did for you, newest first, with a way back.'), finder, left, week, list, foot);

  const failed = (e) => toast(e.message);
  const lines = (all) => all.map((t) => h('div', {}, t));

  /** Undo, or Redo: at once where nothing would stay behind, or else after a look at what would. */
  async function begin(job, redo) {
    if (open?.id === job.id) return (open = null), show();
    if (doing) return;
    try {
      const found = await call('preview', { id: job.id, redo });
      if (found.does.length && !found.stays.length) return turn(job, redo);
      open = { id: job.id, redo, found };
    } catch (e) {
      return failed(e);
    }
    await show();
    el.querySelector('[data-first]')?.focus();
  }
  /** @param all this one and everything that was done after it */
  async function turn(job, redo, all = false) {
    if (doing) return;
    doing = true;
    try {
      toast(await call(all ? 'since' : 'turn', { id: job.id, redo }), all ? undefined : [redo ? 'Undo' : 'Redo', () => begin(job, !redo)]);
      open = null;
    } catch (e) {
      failed(e);
    }
    doing = false;
    return show();
  }

  /** What would happen, below the job it is about. */
  function panel(job, { redo, found }) {
    const can = found.does.length > 0, close = button(can ? 'Leave it' : 'Close', () => begin(job), 'quiet'), go = can && button(redo ? 'Do it again' : 'Take it back', () => ui.busy(go, () => turn(job, redo)), 'main');
    const later = can && !redo ? known.filter((j) => j.undo && j.at > job.at).length : 0; // what was done since and can come back with it
    const more = later > 0 && button(later === 1 ? 'And the one after it' : `And the ${later} after it`, () => ui.busy(more, () => turn(job, false, true)));
    (go || close).dataset.first = '';
    return h('div', { class: 'ahead' },
      h('div', {}, h('b', {}, can ? (redo ? 'This will happen again' : 'This comes back') : redo ? 'There is nothing I could do again' : 'There is nothing left to take back'), ...lines(found.does)),
      found.stays.length > 0 && h('div', {}, h('b', {}, 'This stays as it is'), ...lines(found.stays)),
      ui.acts({ quiet: close, other: more, main: go }));
  }
  /** Only what did not simply work has a sign, beside its words. */
  const state = (sign, words, bad) => h('span', { class: `tag signed${bad ? ' bad' : ''}` }, icon(...ICONS[sign]), words);
  function entry(job) {
    const what = job.did.length ? job.did.join('. ') : job.said || 'Nothing that changed anything';
    const facts = [job.scheduled && 'from your task list', job.cost && (job.cost === 'free' ? 'free' : `cost ${job.cost}`),].filter(Boolean).join(' · ');
    const back = job.undone > 0 && !job.undo, redo = back && job.redo, ended = back ? 'Taken back' : ENDED[job.outcome] && ENDED[job.outcome].replace(/^./, (c) => c.toUpperCase());
    const r = row({
      time: clock(job.at),
      title: job.text || 'Something you asked for', sub: [what, facts].filter(Boolean).join('  ·  '),
      acts: job.running ? [state('clock', 'Under way')] : [ended && state(back ? 'undo' : job.outcome === 'failed' ? 'warn' : 'close', ended, job.outcome === 'failed' && !back), (job.undo || redo) && button(redo ? 'Redo' : job.whole === false ? 'Undo…' : 'Undo', () => begin(job, redo))].filter(Boolean),
    });
    const ahead = job.open && panel(job, job.open);
    if (ahead) ui.arrive(ahead, { y: -6 });
    return h('div', { class: `entry${back ? ' back' : ''}` }, r, ahead);
  }

  /** Jobs with something open: how far they are, and on with them. */
  function drawLeft(tasks) {
    if (!tasks.length) return left.replaceChildren();
    const one = (t) => {
      const go = button('Go on', () => ui.busy(go, () => call('goOn', { id: t.id }).then(toast, failed)), 'main');
      const leave = button('Leave it', () => call('leave', { id: t.id }).then(() => (toast('I won’t bring it up again.', ['Undo', () => call('leave', { id: t.id, back: true }).then(show, failed)]), show()), failed), 'quiet');
      return row({ mark: t.of ? ui.ring(t.done / t.of, 'Done') : icon(...ICONS.clock), title: t.title, sub: [t.far, t.open, t.stop].filter(Boolean).join('. '), acts: [leave, go] });
    };
    left.replaceChildren(group('Not finished yet', ...tasks.map(one)));
  }

  /** The week at a glance; a day leads to what was done on it. */
  function drawWeek(jobs) {
    const all = lately(jobs), sum = all.reduce((n, d) => n + d.n, 0);
    if (!all.length) return week.replaceChildren();
    week.replaceChildren(h('section', { class: 'week', 'aria-label': 'The last seven days' }, h('p', {}, h('b', {}, String(sum)), ' in seven days'),
      ui.columns('Done each day', all.map((d, i) => ({ name: i === WEEK - 1 ? 'Today' : weekday(d.at, 'short'), long: i === WEEK - 1 ? 'Today' : weekday(d.at, 'long'), value: d.n, text: d.n ? String(d.n) : '', run: () => to(d.at) })))));
  }
  function to(at) {
    const part = days.get(dayOf(at));
    part?.el.scrollIntoView({ block: 'start', behavior: ui.calm() ? 'auto' : 'smooth' });
    part?.card.querySelector('.entry')?.focus({ preventScroll: true });
  }

  function drawFoot({ days: kept, bytes, jobs }) {
    const keep = h('select', { class: 'input', 'aria-label': 'How long to keep this', onchange: (e) => call('keep', { days: Number(e.target.value) }).then(show, failed) }, ...KEEP.map(([n, t]) => h('option', { value: String(n), selected: n === kept }, t)));
    const clear = ui.sure('Clear', 'After this, nothing in it can be taken back. Your files stay as they are.', 'Clear it all', () => call('clear').then(() => (toast('The history is empty.'), show()), failed));
    foot.replaceChildren(
      group('What is kept',
        row({ mark: icon(...ICONS.lock), title: 'Keep this history', sub: kept ? `What you asked, which files changed, and copies of documents from before I changed them.${room(bytes)}` : 'Nothing is written down. I only know what I did until I am closed, and I make no copies of documents. The things I made for you stay.', acts: [keep] }),
        row({ mark: icon(...ICONS.bin), title: 'Clear the history', sub: 'What I did up to now, and the copies I made of documents.', acts: [jobs.length > 0 && clear].filter(Boolean) })),
      h('p', { class: 'note' }, 'All of this stays on this PC, in a folder of my own. Nothing on this page is sent anywhere.'));
  }

  async function show() {
    let all;
    try {
      all = await call('list');
    } catch (e) {
      days.clear();
      return list.replaceChildren(group('', ui.trouble({ what: 'I couldn’t read your history', means: 'Your files are untouched. The history is busy or can’t be read just now.', again: show, details: e.message })));
    }
    // The days and what is in them go along together, whether something new has come or somebody looks for something.
    ui.flow(el, () => drawAll(all), { rows: () => [...el.children, ...left.children, ...week.children, ...list.children, ...list.querySelectorAll('.day > *, .day .card > *')], key: (x) => (x.parentElement === week ? 'week' : x.parentElement === left ? 'left' : x.parentElement === list && !x.matches('.day') ? x.textContent : x) });
  }
  function drawAll(all) {
    known = all.jobs;
    const { jobs } = all, want = plain(search.value).split(/\s+/).filter(Boolean);
    finder.hidden = jobs.length < 6 && !want.length;
    const found = jobs.filter((j) => want.every((w) => plain([j.text, j.said, ...j.did].join(' ')).includes(w))), by = new Map();
    for (const job of found) by.set(dayOf(job.at), [...(by.get(dayOf(job.at)) || []), { ...job, open: open?.id === job.id ? open : null }]);
    drawLeft(want.length ? [] : all.left || []);
    drawWeek(want.length ? [] : jobs);
    for (const day of days.keys()) if (!by.has(day)) days.delete(day);
    for (const [day, mine] of by) {
      if (!days.has(day)) days.set(day, ((card = h('div', { class: 'card' }), many = h('small', {})) => ({ card, many, el: h('section', { class: 'group day', 'aria-label': day }, h('h2', {}, day, many), card) }))());
      const part = days.get(day);
      part.many.textContent = things(mine.length);
      ui.list(part.card, mine, (j) => j.id, entry);
    }
    const parts = by.size ? [...by.keys()].map((day) => days.get(day).el)
      : [group('', want.length ? empty('Nothing found', 'I look in what you asked, and in what I did and said.', { mark: icon(...ICONS.search), act: button('Show everything', () => ((search.value = ''), show())) })
        : empty('Nothing here yet', 'Ask me to do something. It turns up here, with a way back.', { ghost: [[icon(...ICONS.check), 'Renamed 14 photos by date'], [icon(...ICONS.check), 'Moved three invoices to Clients']] }))];
    if (parts.length !== list.children.length || parts.some((p, i) => p !== list.children[i])) list.replaceChildren(...parts);
    drawFoot(all);
  }

  let waiting = null;
  on(() => {
    // Not under the hand of somebody who is reading what would happen.
    clearTimeout(waiting);
    waiting = setTimeout(() => !doing && show(), 80);
  });
  await show();
  return () => clearTimeout(waiting);
}
