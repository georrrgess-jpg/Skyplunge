// What Bob did, newest first, with a way back. Before anything is undone the page
// says what would happen and what would stay.
import { ICONS } from '../icons.js';

const CLOCK = ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M12 8.500V12l2.500 1.500'], BACK = ['M9 7L5 11l4 4', 'M5 11h9a5 5 0 0 1 0 10h-3'], TICK = ['M6 12.500l4 4 8-9'], FLASH = ['M13 4L6 13.500h5L10.500 20 18 10.500h-5z'];
const KEEP = [[1, 'For a day'], [7, 'For a week'], [30, 'For a month'], [0, 'Not at all']];

const dayOf = (at) => {
  const d = new Date(at), today = new Date(), days = Math.round((new Date(today).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const room = (bytes) => (bytes < 1e5 ? '' : ` The copies take ${bytes < 1e9 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1)} GB`}.`);
const ENDED = { stopped: 'you stopped it', failed: 'it ran into a problem', cut: 'it was cut short' };

export async function mount(el, { call, on, ui }) {
  const { h, head, group, row, button, empty, icon, toast } = ui;
  const body = h('div', {});
  const search = h('input', { class: 'input', type: 'search', maxlength: '200', placeholder: 'Search what I did', 'aria-label': 'Search what I did', oninput: () => show() }), finder = h('div', { class: 'bar', hidden: true }, search);
  let open = null; // the job whose way back is being looked at: { id, redo, found }
  let doing = false;
  let known = []; // the jobs that are shown
  el.append(head('History and undo', 'What I did for you lately. If something turned out wrong, take the whole job back. What you have changed since stays as it is.'), finder, body);

  const failed = (e) => toast(e.message);
  const lines = (all) => all.map((t) => h('div', {}, t));

  async function look(job, redo) {
    if (open?.id === job.id) open = null;
    else {
      try {
        open = { id: job.id, redo, found: await call('preview', { id: job.id, redo }) };
      } catch (e) {
        failed(e);
      }
    }
    await show();
    el.querySelector('[data-first]')?.focus();
  }

  async function turn(job, redo, all = false) {
    if (doing) return;
    doing = true;
    el.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      toast(await call(all ? 'since' : 'turn', { id: job.id, redo }));
      open = null;
    } catch (e) {
      failed(e);
    }
    doing = false;
    show();
  }

  function panel(job) {
    const { redo, found } = open;
    const go = button(redo ? 'Do it again' : 'Take it back', () => turn(job, redo), 'main');
    go.dataset.first = '';
    const can = found.does.length > 0, later = known.filter((j) => j.undo && j.at > job.at).length; // what was done since and can be taken back with it
    const rows = [
      row({
        title: can ? (redo ? 'This will happen again' : 'After this') : redo ? 'There is nothing I could do again' : 'There is nothing left to take back', sub: can && lines(found.does),
        acts: [can && go, can && !redo && later > 0 && button(later === 1 ? 'And the one after it' : `And the ${later} after it`, () => turn(job, false, true)), button(can ? 'Leave it' : 'Close', () => look(job))].filter(Boolean),
      }),
      found.stays.length > 0 && row({ title: 'This stays as it is', sub: lines(found.stays) }),
    ].filter(Boolean);
    rows.forEach((r) => r.classList.add('in')); // they belong to the job above
    return rows;
  }

  function jobRow(job) {
    const what = job.did.length ? job.did.join('. ') : job.said || 'Nothing that changed anything';
    const facts = [job.scheduled && 'from your task list', job.cost && (job.cost === 'free' ? 'free' : `cost ${job.cost}`), ENDED[job.outcome], job.undone > 0 && !job.undo && 'taken back', job.running && 'still on it'].filter(Boolean).join(' · ');
    const redo = !job.undo && job.redo;
    const r = row({ title: job.text || 'Something you asked for', sub: [what, facts].filter(Boolean).join('  ·  '), acts: job.running ? [] : [(job.undo || redo) && button(redo ? 'Redo' : 'Undo', () => look(job, redo))].filter(Boolean) });
    return h('article', { class: 'moment' }, h('time', {}, clock(job.at)), h('span', { class: 'mark' }, icon(...(job.undone && !job.undo ? BACK : job.instant ? FLASH : job.outcome === 'done' ? TICK : CLOCK))), h('div', { class: 'card' }, r, ...(open?.id === job.id ? panel(job) : [])));
  }

  async function show() {
    const { days, bytes, jobs } = await call('list');
    known = jobs;
    const groups = new Map(), want = plain(search.value).split(/\s+/).filter(Boolean);
    finder.hidden = jobs.length < 6 && !want.length;
    const found = jobs.filter((j) => want.every((w) => plain([j.text, j.said, ...j.did].join(' ')).includes(w)));
    for (const job of found) groups.set(dayOf(job.at), [...(groups.get(dayOf(job.at)) || []), jobRow(job)]);
    const keep = h('select', { class: 'input', 'aria-label': 'How long to keep this', onchange: (e) => call('keep', { days: Number(e.target.value) }).then(show, failed) }, ...KEEP.map(([n, t]) => h('option', { value: String(n), selected: n === days }, t)));
    const clear = ui.sure('Clear', 'After this, nothing in it can be taken back. Your files stay as they are.', 'Clear it all', () => call('clear').then(() => (toast('The history is empty.'), show()), failed));
    body.replaceChildren(
      ...(want.length && !found.length ? [group('', empty('Nothing found', 'I look in what you asked, and in what I did and said.', { act: button('Show everything', () => ((search.value = ''), show())) }))] : groups.size ? [...groups].map(([day, all]) => h('section', { class: 'group day' }, h('h2', {}, day, h('small', {}, all.length === 1 ? 'One thing' : `${all.length} things`)), ...all)) : [group('', empty('Nothing here yet', 'Ask me to do something, and it will show up here with a way back.', { mark: icon(...ICONS.undo) }))]),
      group('What is kept',
        row({ mark: icon(...ICONS.lock), title: 'Keep this history', sub: days ? `What you asked, which files changed, and copies of documents from before I changed them.${room(bytes)}` : 'Nothing is written down. I only know what I did until I am closed, and I make no copies of documents.', acts: [keep] }),
        row({ mark: icon(...ICONS.bin), title: 'Clear the history', sub: 'What I did up to now, and the copies I made of documents.', acts: [jobs.length > 0 && clear].filter(Boolean) })),
      h('p', { class: 'note' }, 'All of this stays on this PC, in a folder of my own. Nothing on this page is sent anywhere.'),
    );
  }

  let waiting = null;
  on(() => {
    // Not under the hand of somebody who is reading what would happen.
    clearTimeout(waiting);
    waiting = setTimeout(() => !doing && show(), 80);
  });
  await show();
}
