// The one door for documents: drop anything, and he says what it is and what he can do with it. Below stand the tools
// by their names and the last five documents. No path of a file is kept here; the page only knows names.
import { ICONS } from '../icons.js';
import { TOOLS, desk, plural } from './desk.js';

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, button, note } = ui, state = await call('enter'), { id } = state;
  const ask = (name, data) => call(name, { id, data });
  const page = desk(el, ui, { title: 'Documents', text: 'Drop a contract, a pile of invoices, a long text or a form. I look at what it is and say what I can do with it.', stop: () => ask('other').then(home, () => {}) });
  const sign = (name) => icon(...ICONS[name]);
  let gone = false, recent = state.recent, found = null, rows = null;

  const area = (small) => ui.drop({ many: true, small, over: el, sign: small ? ICONS.plus : ICONS.folder, title: small ? 'Drop something else here' : 'Drop your files here',
    text: small ? 'Or several at once.' : 'One or many: Word, PDF, Excel, PowerPoint, text, scans and photos.', accept: state.kinds.map((k) => '.' + k),
    take: async (files) => {
      const paths = globalThis.bobApi?.paths?.(files) || [];
      if (!paths.length) throw Error('I can’t see where that file is. Save it on this PC first, then drop it here.');
      show(await ask('look', { files: paths }));
    } });
  async function open(tool, run) {
    const to = await page.work(`Opening ${TOOLS[tool].title}…`, run);
    if (to && !gone) go(to.page);
  }
  function show(next) {
    if (gone) return;
    found = next;
    page.show({}, result(next), area(true), tools(), last());
    ui.tell(`${next.title}. ${next.text}`);
  }
  function result({ title, text, best, others, files }) {
    const many = files.length > 6, take = (x) => () => open(x.tool, () => ask('use', { id: found.id, tool: x.tool }));
    return h('section', { class: 'card k-free dk-found', 'aria-label': 'What I found' }, h('h2', {}, title), h('p', {}, text),
      h('ul', { class: 'dk-files' }, ...files.slice(0, many ? 5 : 6).map((f) => h('li', {}, ui.kind(f.name, sign('page')), h('span', { title: f.name }, f.name))), many && h('li', {}, h('span', {}, `and ${files.length - 5} more`))),
      ui.acts({ away: button('Not now', async () => { await ask('other'); home(); }, 'quiet'), other: others.slice(0, 2).map((x) => button(x.act, take(x))), main: button(best.act, take(best), 'flow') }));
  }
  const tools = () => ui.section(found ? 'Or go straight to a tool' : 'All tools', {}, ui.tools(ui.tool({ area: 'detective', sign: ICONS.detective, title: 'Number Detective', text: 'Ask a question across spreadsheets', open: () => go('detective') }), ui.tool({ area: 'carry-over', sign: ICONS.carry, title: 'Carry over', text: 'What a paper says goes into your sheet, form or calendar', open: () => go('carry-over') }), ...Object.entries(TOOLS).map(([name, t]) =>
    ui.tool({ area: name, sign: t.sign, title: t.title, text: t.text, open: () => go(name) }))));
  function last() {
    if (!recent.length) return null;
    rows = h('div', { class: 'card' });
    list();
    return ui.section('Your last documents', { act: button('Clear the list', () => forgetAll(), 'quiet') }, rows, note('I only keep the names and where the files are, encrypted on this PC. The files stay where they are.', 'safe'));
  }
  const list = () => ui.list(rows, recent, (x) => x.id, (x) => ui.row({ mark: ui.kind(x.tool === 'evidence' ? '' : x.name, sign(x.tool)), title: x.name, sub: `${x.of} · ${ui.ago(x.at)}`,
    acts: [ui.keyed('Delete', button('Forget', () => forget(x), 'quiet')), ui.keyed('Enter', button('Open again', () => open(x.tool, () => ask('again', { id: x.id }))))] }));
  async function forget(x) {
    const row = [...rows.children].find((r) => r.querySelector('.title')?.textContent === x.name && r.querySelector('.sub')?.textContent.startsWith(x.of));
    await ask('forget', { id: x.id });
    if (!gone && row?.isConnected) ui.undone(row, `“${x.name}” is out of the list. The file is where it was.`, () => ask('back'));
  }
  async function forgetAll() {
    ui.dialog({ title: 'Clear the list?', text: `${plural(recent.length, 'document')} will be forgotten here. Your files stay where they are, and so do your tables.`,
      acts: (close) => ui.acts({ other: button('Keep it', () => close()), main: button('Clear the list', async () => { await ask('clear'); close(); recent = []; if (!gone) home(); }, 'danger') }) });
  }

  function home() {
    if (gone) return;
    found = null;
    const drop = area(false);
    drop.classList.add('dk-wide');
    const mini = h('div', { class: 'dk-mini' }, ...[['', 80], ['off', 46], ['on', 58], ['', 88], ['', 64]].map(([kind, w]) => { const i = h('i', { class: kind }); i.style.width = w + '%'; return i; }));
    page.show({}, drop, note('I look at your files on this PC. Nothing is sent anywhere, and nothing costs anything until you say so.', 'safe'),
      !recent.length && ui.example({ art: mini, title: 'What changed in this lease?', text: 'Two versions of a lease, compared. It opens at once and costs nothing.', open: () => go('changes', { open: 'sample' }) }), last(), tools());
  }

  on((event) => {
    if (gone || !event.recent) return;
    const had = recent.length;
    recent = event.recent;
    if (!page.busy && !el.querySelector('.undone') && rows?.isConnected && recent.length) list();
    else if (!page.busy && !had && recent.length && !found) home();
  });
  home();
  return () => {
    gone = true;
    call('leave', id).catch(() => {});
  };
}
