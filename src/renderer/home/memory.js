// What Bob knows about the user: everything he keeps is here, to change or to wipe.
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
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };

  // --- adding and searching ---
  const input = h('input', { class: 'input', type: 'text', maxlength: '240', placeholder: `Tell Bob something, such as “${PLACE}”`, 'aria-label': 'Something Bob should know', onkeydown: (e) => e.key === 'Enter' && add() });
  const addButton = button('Remember', () => add(), 'main');
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search what he knows', 'aria-label': 'Search what Bob knows', oninput: () => draw() });
  async function add() {
    const text = input.value.trim();
    if (!text) return input.focus();
    const done = await attempt(() => call('add', text));
    if (!done) return;
    input.value = '';
    ui.toast(done.instead?.length ? `Kept. It takes the place of “${done.instead[0]}”.` : done.known ? 'Bob knew that already.' : 'Bob will remember that.');
  }

  const facts = h('div', {}), found = h('div', { class: 'bar' }, search), controls = h('div', {});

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
      sub: `${fact.by === 'bob' ? 'Bob picked this up' : 'You told him'} ${day(fact.at)}`.trim(),
      acts: [
        button('Edit', () => ((editing = fact.id), draw())),
        button('Forget', async () => (await attempt(() => call('remove', fact.id))) && offerBack('Forgotten.')),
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
    found.hidden = items.length < 6;
    const undo = back && row({ title: back, acts: [button('Undo', async () => ((back = null), (await attempt(() => call('undo'))) && draw()))] });
    facts.replaceChildren(
      !items.length && !back
        ? h('section', { class: 'group' }, h('div', { class: 'card' }, ui.empty('Nothing yet', `Say “remember that I always fly aisle” to Bob, or type something above.`)))
        : ui.group(items.length ? `${items.length === 1 ? 'One thing' : `${items.length} things`} he knows` : '', undo, ...(shown.length || back ? shown.map(line) : [ui.empty('Nothing like that', 'Try another word.')])),
    );
    input.disabled = addButton.disabled = !state.on;
    controls.replaceChildren(
      ui.group('How it works',
        row({ title: 'Remember things about me', sub: state.on ? 'Bob uses what fits when you ask for something, and only that.' : 'Switched off. Bob keeps nothing new and uses none of this.', acts: [ui.toggle(state.on, 'Remember things about me', (next) => call('switch', next))] }),
        row({ title: 'Where it is kept', sub: 'In a file on this PC, for your Windows account. When something fits a request, up to five of these lines go to OpenAI with it. The rest stays here.' }),
        row({ title: 'What he never keeps', sub: 'Passwords, codes and card numbers. Health and beliefs only when you ask him to remember them.' }),
        items.length ? row({ title: 'Forget everything', sub: sure ? 'This wipes the whole list.' : 'You can take it back for ten minutes, by saying “bring it back”.', acts: sure
          ? [button('Keep it', () => ((sure = false), draw())), button('Yes, forget all', async () => ((sure = false), (await attempt(() => call('clear'))) && offerBack('Everything is forgotten.')), 'danger')]
          : [button('Forget all', () => ((sure = true), draw()), 'danger')] }) : null),
    );
  }

  el.replaceChildren(
    ui.head('Memory', 'What Bob knows about you, so that you never have to say it twice. Tell him by voice at any time: “Remember that reports go in the Clients folder.”'),
    h('div', { class: 'bar' }, input, addButton), found, facts, controls,
  );
  on((next) => {
    state = next;
    if (editing === null) draw(); // not while they are typing in it
  });
  state = await call('list');
  draw();
}
