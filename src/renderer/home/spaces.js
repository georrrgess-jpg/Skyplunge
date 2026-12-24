// Setups: everything for one kind of work, each as a small picture of the desk.
import { ICONS } from '../icons.js';
import { miniature, badge } from './setups.js';

const day = (at) => {
  if (!at) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? `${days} days ago` : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long' });
};
const things = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const WORK = { x: 0, y: 0, w: 1920, h: 1032 };
/** What one could look like, for whoever has none yet. */
const SAMPLE = {
  screens: [{ x: 0, y: 0, w: 1920, h: 1080, work: WORK, main: true }, { x: 1920, y: 0, w: 1920, h: 1080, work: { ...WORK, x: 1920 }, main: false }],
  items: [
    { kind: 'file', name: 'Word', exe: 'winword', screen: 0, state: 'normal', at: { x: 0, y: 0, w: 1100, h: 1032 } }, { kind: 'browser', name: 'Chrome', exe: 'chrome', screen: 1, state: 'max', at: { x: 0, y: 0, w: 1920, h: 1032 } },
    { kind: 'folder', name: 'Lectures', exe: 'explorer', screen: 0, state: 'normal', at: { x: 1100, y: 0, w: 820, h: 516 } }, { kind: 'program', name: 'Spotify', exe: 'spotify', screen: 0, state: 'normal', at: { x: 1100, y: 516, w: 820, h: 516 } },
  ],
};

export async function mount(el, { call, on, ui }) {
  const { h, icon, row, button, empty, toast } = ui, sign = (name) => icon(...ICONS[name]);
  let v = await call('list'), opened = '', naming = '', gone = null;
  const attempt = async (name, data) => {
    try {
      return (await call(name, data)) ?? true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  };

  // --- a new one -----------------------------------------------------------------------------
  const name = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'School, work, music…', 'aria-label': 'Name of the setup', onkeydown: (e) => e.key === 'Enter' && save() });
  const keep = button('Save what is open', () => save(), 'main'), about = h('div', { class: 'sub' });
  async function save() {
    if (!name.value.trim()) return name.focus();
    keep.disabled = true;
    const done = await attempt('save', name.value.trim());
    keep.disabled = false;
    if (done) (name.value = ''), toast(done.text);
  }
  const maker = h('div', { class: 'card' }, h('div', { class: 'row new' }, h('span', { class: 'mark' }, sign('plus')), h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Save what is open now'), about), h('div', { class: 'acts' }, name, keep)));

  // --- one of them --------------------------------------------------------------------------------
  function title(s) {
    if (naming !== s.id) return h('h3', {}, s.name);
    const box = h('input', { class: 'input', type: 'text', maxlength: '40', 'aria-label': 'New name' });
    box.value = s.name;
    const done = async (yes) => {
      if (naming !== s.id) return;
      naming = '';
      if (yes && box.value.trim() && box.value.trim() !== s.name) await attempt('rename', { id: s.id, name: box.value.trim() });
      draw();
    };
    box.addEventListener('keydown', (e) => (e.key === 'Enter' ? done(true) : e.key === 'Escape' && done(false)));
    box.addEventListener('blur', () => done(true));
    setTimeout(() => (box.focus(), box.select()));
    return box;
  }
  const cross = (label, fn) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick: fn }, sign('close'));
  /** What is in it, one line for each window, each of which can be taken out. */
  function details(s) {
    return h('div', { class: 'su-inside' }, ...s.items.map((it) => {
      const where = it.state === 'min' ? 'in the taskbar' : it.state === 'max' ? 'full size' : '', screen = s.screens.length > 1 && it.at ? `screen ${it.screen + 1}` : '';
      const line = row({ mark: badge(it), title: it.file || it.name, sub: [it.file && it.name !== it.file ? it.name : '', where, screen, it.unseen ? `${things(it.unseen, 'tab')} without an address` : ''].filter(Boolean).join(' · '), acts: [cross(`Take ${it.file || it.name} out`, () => attempt('drop', { id: s.id, item: it.id }))] });
      if (it.tabs.length) line.querySelector('.grow').append(h('div', { class: 'su-tabs' }, ...it.tabs.map((t, i) => h('span', { class: 'su-tab', title: t.title }, h('span', {}, t.title || t.host), it.tabs.length > 1 && cross(`Take ${t.title || t.host} out`, () => attempt('drop', { id: s.id, item: it.id, tab: i }))))));
      return line;
    }), s.music && row({ mark: sign('sound'), title: s.music, sub: 'The playlist that starts with it', acts: [cross('Leave the music out', () => attempt('quiet', s.id))] }));
  }
  function card(s) {
    const tabs = s.items.reduce((n, i) => n + i.tabs.length, 0), open = opened === s.id;
    const sub = [things(s.items.length, 'window'), tabs > 0 && things(tabs, 'page'), s.screens.length > 1 && `${s.screens.length} screens`, s.used ? `opened ${day(s.used)}` : `saved ${day(s.changed)}`].filter(Boolean).join(' · ');
    const seen = new Map(s.items.map((i) => [i.file || i.name, i])), chips = [...seen].slice(0, 5).map(([text, it]) => h('span', { class: 'su-chip' }, badge(it), h('span', {}, text)));
    if (seen.size > 5) chips.push(h('span', { class: 'su-chip more' }, `+${seen.size - 5}`));
    const update = button('Update', async () => {
      update.disabled = true;
      const done = await attempt('update', s.id);
      update.disabled = false;
      if (done) toast(done.text);
    });
    update.title = 'Take what is open now instead';
    return h('article', { class: 'setup', id: `setup-${s.id}` },
      h('button', { class: 'su-stage', title: `Open ${s.name}`, 'aria-label': `Open ${s.name}`, onclick: () => attempt('open', s.id) }, miniature(s)),
      h('div', { class: 'su-about' }, title(s), h('p', {}, sub), h('div', { class: 'su-chips' }, ...chips),
        h('div', { class: 'acts' }, button('Open', () => attempt('open', s.id), 'main'), update, button('Rename', () => ((naming = s.id), draw()), 'quiet'),
          h('button', { class: 'btn quiet', 'aria-expanded': String(open), onclick: () => ((opened = open ? '' : s.id), draw()) }, open ? 'Done' : 'Edit'),
          h('button', { class: 'icon-btn', title: 'Delete', 'aria-label': `Delete ${s.name}`, onclick: async () => (await attempt('remove', s.id)) && offer(s) }, sign('bin')))),
      open && details(s));
  }
  function offer(s) {
    gone = s;
    draw();
    clearTimeout(offer.timer);
    offer.timer = setTimeout(() => ((gone = null), draw()), 12000);
  }

  const list = h('div', { class: 'setups' });
  function draw() {
    if (naming && list.querySelector('h3 + *, .su-about > .input') && document.activeElement?.matches('.su-about > .input')) return; // they are typing its new name
    about.textContent = v.open ? `${things(v.open, 'window')}, with ${v.open === 1 ? 'its place' : 'their places'}, files and pages` : 'Nothing is open just now';
    const undo = gone && h('div', { class: 'card' }, row({ title: `${gone.name} is deleted`, acts: [button('Undo', async () => { const { id } = gone; gone = null; await attempt('restore', id); draw(); })] }));
    const none = !v.setups.length && !gone && h('div', { class: 'card first' }, h('div', { class: 'su-stage' }, miniature(SAMPLE, { wide: 420, high: 150 })), empty('One word, and everything is where it was', 'Open what you need for school, work or a hobby and arrange it. Then say “save this as my school setup”. From then on “open my school setup” brings it all back.'));
    list.replaceChildren(...[undo, none, ...v.setups.map(card)].filter(Boolean));
  }
  const tips = h('section', { class: 'group' }, h('h2', {}, 'What you can say'), h('div', { class: 'card' },
    row({ mark: sign('sound'), title: '“Set up for work”', sub: 'Opens it. What is open already is only moved. “Undo that” puts the windows back.' }),
    row({ mark: sign('plus'), title: '“Add Spotify to my school setup”', sub: 'Or a site, a file, or “this window”.' }),
    row({ mark: sign('window'), title: '“Open my school setup and close everything else”', sub: 'I ask first, and every program can still ask you to save.' })));
  const quiet = ui.notes('', [[sign('shield'), 'Private stays private', 'Private windows, password managers and the pages of banks are never saved. Everything here stays on this PC.']]);

  el.append(ui.head('Setups', 'The programs, files and pages for one kind of work, each in its place, at a word.'), maker, list, tips, quiet);
  draw();
  const show = (id) => {
    const at = el.querySelector(`#setup-${CSS.escape(id)}`);
    if (!at) return;
    at.scrollIntoView({ block: 'center', behavior: 'smooth' });
    at.classList.add('lit');
    setTimeout(() => at.classList.remove('lit'), 1600);
  };
  on(async (d) => {
    v = (await call('list').catch(() => null)) || v;
    draw();
    if (d?.show) show(d.show);
  });
  return () => clearTimeout(offer.timer);
}
