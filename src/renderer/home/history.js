// What Bob did, newest first, with a way back. Before anything is undone the page
// says what would happen and what would stay.
const CLOCK = ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M12 8.500V12l2.500 1.500'], BACK = ['M9 7L5 11l4 4', 'M5 11h9a5 5 0 0 1 0 10h-3'], TICK = ['M6 12.500l4 4 8-9'], FLASH = ['M13 4L6 13.500h5L10.500 20 18 10.500h-5z'];
const KEEP = [[1, 'For a day'], [7, 'For a week'], [30, 'For a month'], [0, 'Not at all']];

const dayOf = (at) => {
  const d = new Date(at), today = new Date(), days = Math.round((new Date(today).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const room = (bytes) => (bytes < 1e5 ? '' : ` The copies take ${bytes < 1e9 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1)} GB`}.`);
const ENDED = { stopped: 'You stopped it', failed: 'It ran into a problem', cut: 'It was cut short' };

export async function mount(el, { call, on, ui }) {
  const { h, head, group, row, button, empty, icon, toast } = ui;
  const body = h('div', {});
  let open = null; // the job whose way back is being looked at: { id, redo, found }
  let sure = false; // "Clear" was pressed once
  let doing = false;
  el.append(head('History and undo', 'Everything I did for you lately. If something turned out wrong, take the whole job back. I look first whether you have changed anything since, and leave that alone.'), body);

  const failed = (e) => toast(e.message);
  const lines = (title, all) => all.length > 0 && h('div', {}, h('p', { class: 'note' }, title), ...all.map((t) => h('p', {}, t)));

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

  async function turn(job, redo) {
    if (doing) return;
    doing = true;
    el.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      toast(await call('turn', { id: job.id, redo }));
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
    const can = found.does.length > 0;
    return h('div', { class: 'row' }, h('div', { class: 'grow' },
      can ? lines(redo ? 'This happens again' : 'After this', found.does) : h('p', {}, redo ? 'There is nothing I could do again.' : 'There is nothing I could take back any more.'),
      lines('This stays as it is', found.stays),
      h('div', { class: 'acts' }, can && go, button(can ? 'Leave it' : 'Close', () => look(job)))));
  }

  function jobRow(job) {
    const what = job.did.length ? job.did.join('. ') : job.said || 'Nothing that changed anything';
    const facts = [clock(job.at), job.scheduled && 'from your task list', job.cost && (job.cost === 'free' ? 'free' : `cost ${job.cost}`), ENDED[job.outcome]].filter(Boolean).join(' · ');
    const redo = !job.undo && job.redo;
    const r = row({
      mark: icon(...(job.undone && !job.undo ? BACK : job.instant ? FLASH : job.outcome === 'done' ? TICK : CLOCK)), title: job.text || 'Something you asked for', sub: what,
      acts: [job.undone > 0 && !job.undo && h('span', { class: 'tag' }, 'Taken back'), job.running ? h('span', { class: 'tag good' }, 'Still on it') : (job.undo || redo) && button(redo ? 'Redo' : 'Undo', () => look(job, redo))],
    });
    r.querySelector('.grow').append(h('div', { class: 'sub' }, facts));
    return open?.id === job.id ? [r, panel(job)] : [r];
  }

  async function show() {
    const { days, bytes, jobs } = await call('list');
    const groups = new Map();
    for (const job of jobs) groups.set(dayOf(job.at), [...(groups.get(dayOf(job.at)) || []), ...jobRow(job)]);
    const keep = h('select', { class: 'input', 'aria-label': 'How long to keep this', onchange: (e) => call('keep', { days: Number(e.target.value) }).then(show, failed) }, ...KEEP.map(([n, t]) => h('option', { value: String(n), selected: n === days }, t)));
    const clear = button(sure ? 'Yes, clear it all' : 'Clear', () => {
      if (!sure) {
        sure = true;
        setTimeout(() => (sure = false, show()), 5000);
        return show();
      }
      sure = false;
      return call('clear').then(() => (toast('The history is empty.'), show()), failed);
    }, 'danger');
    body.replaceChildren(
      ...(groups.size ? [...groups].map(([day, rows]) => group(day, ...rows)) : [group('', empty('Nothing here yet', 'Ask me to do something, and it will show up here with a way back.'))]),
      group('What is kept',
        row({ title: 'Keep this history', sub: days ? `What you asked, which files changed, and copies of documents from before I changed them.${room(bytes)}` : 'Nothing is written down. I only know what I did until I am closed, and I make no copies of documents.', acts: [keep] }),
        row({ title: 'Clear the history', sub: 'After this, nothing in it can be taken back. Your files stay as they are.', acts: [jobs.length > 0 && clear].filter(Boolean) })),
      h('p', { class: 'note' }, 'All of this stays on this PC, in Bob’s own folder. Nothing on this page is sent anywhere.'),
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
