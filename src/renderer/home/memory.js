// What Bob knows about the user: everything he keeps is here, to change or to wipe.
import { ICONS } from '../icons.js';
import { playlists } from './playlists.js';

const PLACE = 'Dana is my manager';
/** This page and the one beside it (learned.js) are one place with two sides. */
export const TABS = [['memory', 'About you'], ['learned', 'What I’ve learned']];

const day = (at) => {
  if (!at) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  if (days < 7) return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export async function mount(el, { call, on, ui, go }) {
  const { h, row, button, keyed } = ui;
  let state = { on: true, items: [] }, editing = null;
  const sign = (name) => ui.icon(...ICONS[name]);
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };

  // --- adding and searching ---
  const input = h('input', { class: 'input', type: 'text', maxlength: '240', placeholder: `Tell me something, such as “${PLACE}”`, 'aria-label': 'Something I should know', onkeydown: (e) => e.key === 'Enter' && add() });
  const addButton = button('Remember', () => add(), 'flow');
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search what I know', 'aria-label': 'Search what I know', oninput: () => draw() });
  async function add() {
    const text = input.value.trim();
    if (!text) return input.focus();
    const done = await attempt(() => call('add', text));
    if (!done) return;
    input.value = '';
    ui.toast(done.instead?.length ? `Kept. It takes the place of “${done.instead[0]}”.` : done.known ? 'I knew that already.' : 'I’ll remember that.');
  }

  const count = h('span', {}), sheet = h('div', { class: 'card' }), facts = h('section', { class: 'group' }, h('h2', {}, count, search), sheet), controls = h('div', {}); // the search box stays where it is while they type

  /** One of the facts, as it is or while it is being changed. */
  function editor(fact) {
    const box = h('input', { class: 'input', type: 'text', maxlength: '240', 'aria-label': 'Change this' });
    box.value = fact.text;
    const close = () => ((editing = null), draw());
    const save = async () => {
      const text = box.value.trim();
      if (text && text !== fact.text && !(await attempt(() => call('edit', { id: fact.id, text })))) return;
      close();
    };
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
      if (e.key === 'Escape') close();
    });
    setTimeout(() => (box.focus(), box.select()));
    return h('div', { class: 'row' }, h('div', { class: 'grow' }, box), ui.acts({ quiet: button('Cancel', close, 'quiet'), main: button('Save', save, 'main') }));
  }

  function line(fact) {
    if (fact.edit) return editor(fact);
    const r = row({
      title: fact.text,
      sub: `${fact.by === 'bob' ? 'I picked this up' : 'You told me'} ${day(fact.at)}`.trim(),
      acts: [
        keyed('Enter F2', button('Edit', () => ((editing = fact.id), draw()), 'quiet')),
        keyed('Delete', button('Forget', () => forget(r, fact), 'quiet')),
      ],
    });
    return r;
  }
  /** Gone at once, with the way back in its place. */
  async function forget(r, fact) {
    const way = ui.undone(r, `Forgotten: ${fact.text}`, () => attempt(() => call('undo')));
    if (!(await attempt(() => call('remove', fact.id)))) way.replaceWith(r);
  }

  function draw() {
    const { items } = state, wanted = plain(search.value.trim());
    const shown = wanted ? items.filter((f) => wanted.split(/\s+/).every((w) => plain(f.text).includes(w))) : items;
    search.hidden = items.length < 6;
    facts.firstChild.hidden = !items.length;
    count.textContent = `${items.length === 1 ? 'One thing' : `${items.length} things`} I know`;
    ui.list(sheet, shown.map((f) => ({ ...f, edit: editing === f.id })), (f) => f.id, line, () => (state.items.length
      ? ui.empty('Nothing like that', 'Try another word.', { mark: sign('search'), act: button('Show everything', () => ((search.value = ''), draw())) })
      : ui.empty('I don’t know anything about you yet', 'Tell me once, and you never have to say it again.', {
        ghost: [[sign('person'), PLACE], [sign('folder'), 'Reports go in the Clients folder']],
        says: ['I always fly aisle', 'My working day ends at five'].map((text) => ui.say(sign('memory'), text, () => ((input.value = text), input.focus()), 'Put it in the box above')),
      })));
    input.disabled = addButton.disabled = !state.on;
    controls.replaceChildren(
      ui.group('Options',
        row({ mark: sign('person'), title: 'Remember things about me', sub: state.on ? 'I use what fits when you ask for something, and only that.' : 'Switched off. I keep nothing new and use none of this.', acts: [ui.toggle(state.on, 'Remember things about me', (next) => call('switch', next))] }),
        items.length ? row({ mark: sign('bin'), title: 'Forget everything', sub: 'You can take it back for ten minutes, by saying “bring it back”.', acts: [ui.sure('Forget all', items.length === 1 ? 'The one thing I know about you goes.' : `All ${items.length} things I know about you go.`, 'Forget all of it', async () => (await attempt(() => call('clear'))) && ui.toast('Everything is forgotten.', ['Undo', () => attempt(() => call('undo'))]))] }) : null),
      ui.notes('Good to know', [
        [sign('lock'), 'Where it is kept', 'In a file on this PC, for your Windows account. When something fits a request, up to five of these lines go to OpenAI with it. The rest stays here.'],
        [sign('shield'), 'What I never keep', 'Passwords, codes and card numbers. Health and beliefs only when you ask me to remember them.'],
      ]),
    );
  }

  const songs = playlists({ call, ui, attempt, day });
  el.replaceChildren(
    ui.head('Memory', 'What I know about you, so that you never have to say it twice.'),
    ui.tabs('Memory', TABS, 'memory', go),
    h('div', { class: 'bar' }, input, addButton), facts, songs.el, controls,
  );
  on((next) => {
    state = next;
    songs.draw();
    if (editing === null) draw(); // not while they are typing in it
  });
  state = await call('list');
  await songs.draw();
  draw();
}
