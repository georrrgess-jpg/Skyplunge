// What Bob knows about the user: everything he keeps is here, to change or to wipe.
import { ICONS } from '../icons.js';
import { playlists } from './playlists.js';

const PLACE = 'Dana is my manager';

const day = (at) => {
  if (!at) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  if (days < 7) return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export async function mount(el, { call, on, ui }) {
  const { h, row, button } = ui;
  let state = { on: true, items: [] }, editing = null, sure = false;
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
  const addButton = button('Remember', () => add(), 'main');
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
    return h('div', { class: 'row' }, h('div', { class: 'grow' }, box), h('div', { class: 'acts' }, button('Cancel', close), button('Save', save, 'main')));
  }

  function line(fact) {
    if (editing === fact.id) return editor(fact);
    return row({
      title: fact.text,
      sub: `${fact.by === 'bob' ? 'I picked this up' : 'You told me'} ${day(fact.at)}`.trim(),
      acts: [
        button('Edit', () => ((editing = fact.id), draw()), 'quiet'),
        button('Forget', async () => (await attempt(() => call('remove', fact.id))) && offerBack('Forgotten.'), 'quiet'),
      ],
    });
  }

  let back = null; // a line that takes the last deletion back
  function offerBack(text) {
    back = text;
    draw();
    clearTimeout(offerBack.timer);
    offerBack.timer = setTimeout(() => ((back = null), draw()), 12000);
  }

  function draw() {
    const { items } = state, wanted = plain(search.value.trim());
    const shown = wanted ? items.filter((f) => wanted.split(/\s+/).every((w) => plain(f.text).includes(w))) : items;
    search.hidden = items.length < 6;
    facts.firstChild.hidden = !items.length;
    count.textContent = `${items.length === 1 ? 'One thing' : `${items.length} things`} I know`;
    const undo = back && row({ title: back, acts: [button('Undo', async () => ((back = null), (await attempt(() => call('undo'))) && draw()))] });
    sheet.replaceChildren(...[undo, ...(!items.length && !back
      ? [ui.empty('I don’t know anything about you yet', 'Say “remember that I always fly aisle”, or type it above. Then you never have to say it again.', { mark: sign('memory'), act: button('Tell me something', () => input.focus()) })]
      : shown.length || back ? shown.map(line) : [ui.empty('Nothing like that', 'Try another word.')])].filter(Boolean));
    input.disabled = addButton.disabled = !state.on;
    controls.replaceChildren(
      ui.group('How it works',
        row({ mark: sign('memory'), title: 'Remember things about me', sub: state.on ? 'I use what fits when you ask for something, and only that.' : 'Switched off. I keep nothing new and use none of this.', acts: [ui.toggle(state.on, 'Remember things about me', (next) => call('switch', next))] }),
        row({ mark: sign('lock'), title: 'Where it is kept', sub: 'In a file on this PC, for your Windows account. When something fits a request, up to five of these lines go to OpenAI with it. The rest stays here.' }),
        row({ mark: sign('shield'), title: 'What I never keep', sub: 'Passwords, codes and card numbers. Health and beliefs only when you ask me to remember them.' }),
        items.length ? row({ mark: sign('bin'), title: 'Forget everything', sub: sure ? 'This wipes the whole list.' : 'You can take it back for ten minutes, by saying “bring it back”.', acts: sure
          ? [button('Keep it', () => ((sure = false), draw())), button('Yes, forget all', async () => ((sure = false), (await attempt(() => call('clear'))) && offerBack('Everything is forgotten.')), 'danger')]
          : [button('Forget all', () => ((sure = true), draw()), 'danger')] }) : null),
    );
  }

  const songs = playlists({ call, ui, attempt, day });
  el.replaceChildren(
    ui.head('Memory', 'What I know about you, so that you never have to say it twice. Tell me at any time: “Remember that reports go in the Clients folder.”'),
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
