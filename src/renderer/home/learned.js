// What Bob has learned from being put right: every lesson is here, to change or to wipe.
import { ICONS } from '../icons.js';

const day = (at) => {
  if (!at) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  if (days < 7) return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return `on ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}`;
};
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function mount(el, { call, on, ui, go }) {
  const { h, row, button, keyed } = ui;
  let state = { on: true, corrections: [], tricks: [], ways: [], words: [] }, editing = null;
  const sign = (name) => ui.icon(...ICONS[name]);
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const box = (label, placeholder, enter) => h('input', { class: 'input', type: 'text', maxlength: '240', placeholder, 'aria-label': label, onkeydown: (e) => e.key === 'Enter' && enter() });

  // --- a lesson of their own ---
  const ask = box('When you ask for', 'When I say “open my report”', () => said.focus()), said = box('I should', 'Use the one in the Clients folder', () => add());
  const addButton = button('Teach', () => add(), 'flow');
  async function add() {
    if (!ask.value.trim()) return ask.focus();
    if (!said.value.trim()) return said.focus();
    if (!(await attempt(() => call('add', { ask: ask.value.trim(), said: said.value.trim() })))) return;
    ask.value = said.value = '';
    ui.toast('Got it. I’ll do it that way next time.');
  }

  const heading = h('h2', {}, 'Corrections'), sheet = h('div', { class: 'card' }), lessons = h('section', { class: 'group' }, heading, sheet), controls = h('div', {});

  function editor(c) {
    const a = box('When you ask for', '', () => b.focus()), b = box('I should', '', () => save());
    a.value = c.ask;
    b.value = c.said;
    const close = () => ((editing = null), draw());
    const save = async () => (await attempt(() => call('edit', { id: c.id, ask: a.value.trim(), said: b.value.trim() }))) && close();
    for (const i of [a, b]) i.addEventListener('keydown', (e) => e.key === 'Escape' && close());
    setTimeout(() => b.focus());
    return h('div', { class: 'row lesson-edit' }, h('div', { class: 'grow' }, a, b), ui.acts({ quiet: button('Cancel', close, 'quiet'), main: button('Save', save, 'main') }));
  }

  function lesson(c) {
    if (c.edit) return editor(c);
    const times = c.n > 1 ? ` · used or repeated ${c.n} times` : '';
    const r = row({
      title: c.said ? upper(c.said) : 'Do this differently',
      sub: `When you ask: “${c.ask}” · ${c.by === 'mine' ? 'You wrote this' : 'You put me right'} ${day(c.at)}${times}`,
      acts: [
        keyed('Enter F2', button('Edit', () => ((editing = c.id), draw()), 'quiet')),
        keyed('Delete', button('Forget', async () => {
          const way = ui.undone(r, `Forgotten: ${c.said ? upper(c.said) : c.ask}`, () => attempt(() => call('undo')));
          if (!(await attempt(() => call('remove', c.id)))) way.replaceWith(r);
        }, 'quiet')),
      ],
    });
    return r;
  }

  /** The other things he has learned: each group stands there for as long as something is in it, or the way back is. */
  const others = [
    ['ways', 'Quicker ways', 'dropWay', (w) => ({ mark: sign('bolt'), title: upper(w.ask), sub: `${w.steps === 1 ? 'One step' : `${w.steps} steps`} I know by heart${w.sure ? '' : ', still being tried out'} · learned ${day(w.at)}`.replace(/ · learned $/, '') })],
    ['tricks', 'Tricks in your apps', 'dropTrick', (t) => ({ mark: sign('window'), title: `${upper(t.app)}: ${t.but}`, sub: `Instead of ${t.not}${t.sure ? '' : ', seen once so far'}` })],
    ['words', 'Your words for things', 'dropWord', (w) => ({ mark: sign('text'), title: `“${w.words}”`, sub: `Means ${w.thing}` })],
  ].map(([list, title, drop, shows]) => {
    const card = h('div', { class: 'card' }), el = h('section', { class: 'group lent' }, h('h2', {}, title), card);
    const line = (x) => {
      const what = shows(x), r = row({ ...what, acts: [keyed('Delete', button('Forget', async () => {
        const way = ui.undone(r, `Forgotten: ${what.title}`, () => attempt(() => call('undrop')));
        if (!(await attempt(() => call(drop, x.key)))) way.replaceWith(r);
      }, 'quiet'))] });
      return r;
    };
    return { el, draw: () => ui.list(card, state[list], (x) => x.key, line) };
  }), rest = h('div', {}, ...others.map((o) => o.el));
  function draw() {
    const { corrections, tricks, ways, words } = state, any = corrections.length + tricks.length + ways.length + words.length;
    heading.hidden = !corrections.length;
    for (const o of others) o.draw();
    ui.list(sheet, corrections.map((c) => ({ ...c, edit: editing === c.id })), (c) => c.id, lesson, () => ui.empty('No corrections yet', 'When I get something wrong, say “no, the other one” or take the mouse. I do it your way from then on.', {
      ghost: [[sign('bulb'), 'Use the report in Clients'], [sign('bulb'), 'Keep it to three sentences']],
    }));
    ask.disabled = said.disabled = addButton.disabled = !state.on;
    controls.replaceChildren(ui.group('Options',
      row({ mark: sign('bulb'), title: 'Learn from your corrections', sub: state.on ? 'When you put me right, I keep what to do instead.' : 'Switched off. I learn nothing new and use none of this.', acts: [ui.toggle(state.on, 'Learn from your corrections', (next) => call('switch', next))] }),
      any ? row({ mark: sign('bin'), title: 'Forget everything', sub: 'Then I start again as on the first day.', acts: [ui.sure('Forget all', `${any === 1 ? 'The one lesson' : `All ${any} lessons`} on this page ${any === 1 ? 'goes' : 'go'}, for good.`, 'Forget all of it', async () => (await attempt(() => call('clear'))) && draw())] }) : null),
      ui.notes('Good to know', [[sign('lock'), 'Where it is kept', 'On this PC, for your Windows account. A lesson that fits a request goes to OpenAI with it. The rest stays here.']]));
  }

  el.replaceChildren(
    ui.head('What I’ve learned', 'Every time you put me right, I note what to do instead.'),
    h('div', { class: 'bar' }, ask, said, addButton), lessons, rest, controls,
  );
  on((next) => {
    state = next;
    if (editing === null) draw(); // not while they are typing in it
  });
  state = await call('list');
  draw();
}
