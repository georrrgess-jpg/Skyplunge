// What Bob has learned from being put right: every lesson is here, to change or to wipe.
import { ICONS } from '../icons.js';

const day = (at) => {
  if (!at) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  if (days < 7) return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return `on ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}`;
};
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function mount(el, { call, on, ui }) {
  const { h, row, button } = ui;
  let state = { on: true, corrections: [], tricks: [], ways: [], words: [] }, editing = null, sure = false, back = null;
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
  const addButton = button('Teach', () => add(), 'main');
  async function add() {
    if (!ask.value.trim()) return ask.focus();
    if (!said.value.trim()) return said.focus();
    if (!(await attempt(() => call('add', { ask: ask.value.trim(), said: said.value.trim() })))) return;
    ask.value = said.value = '';
    ui.toast('Got it. I’ll do it that way next time.');
  }

  const lessons = h('div', {}), rest = h('div', {}), controls = h('div', {});

  function editor(c) {
    const a = box('When you ask for', '', () => b.focus()), b = box('I should', '', () => save());
    a.value = c.ask;
    b.value = c.said;
    const close = () => ((editing = null), draw());
    const save = async () => (await attempt(() => call('edit', { id: c.id, ask: a.value.trim(), said: b.value.trim() }))) && close();
    for (const i of [a, b]) i.addEventListener('keydown', (e) => e.key === 'Escape' && close());
    setTimeout(() => b.focus());
    return h('div', { class: 'row lesson-edit' }, h('div', { class: 'grow' }, a, b), h('div', { class: 'acts' }, button('Cancel', close), button('Save', save, 'main')));
  }

  function lesson(c) {
    if (editing === c.id) return editor(c);
    const times = c.n > 1 ? ` · used or repeated ${c.n} times` : '';
    return row({
      mark: sign('check'),
      title: c.said ? upper(c.said) : 'Do this differently',
      sub: `When you ask: “${c.ask}” · ${c.by === 'mine' ? 'You wrote this' : 'You put me right'} ${day(c.at)}${times}`,
      acts: [
        button('Edit', () => ((editing = c.id), draw()), 'quiet'),
        button('Forget', async () => (await attempt(() => call('remove', c.id))) && offerBack('Forgotten.'), 'quiet'),
      ],
    });
  }

  function offerBack(text) {
    back = text;
    draw();
    clearTimeout(offerBack.timer);
    offerBack.timer = setTimeout(() => ((back = null), draw()), 12000);
  }

  const drop = (what, key) => button('Forget', () => attempt(() => call(what, key)), 'quiet');
  function draw() {
    const { corrections, tricks, ways, words } = state, any = corrections.length + tricks.length + ways.length + words.length;
    const undo = back && row({ title: back, acts: [button('Undo', async () => ((back = null), (await attempt(() => call('undo'))) && draw()))] });
    lessons.replaceChildren(ui.group(corrections.length ? 'Where you put me right' : '',
      undo,
      ...(corrections.length ? corrections.map(lesson) : back ? [] : [ui.empty('No corrections yet', 'When I get something wrong, say “no, the other one” or take the mouse. I’ll remember it for next time.', { mark: sign('teach') })]),
    ));
    rest.replaceChildren(...[
      ways.length && ui.group('Quicker ways', ...ways.map((w) => row({ mark: sign('next'), title: upper(w.ask), sub: `${w.steps === 1 ? 'One step' : `${w.steps} steps`} I know by heart${w.sure ? '' : ', still being tried out'} · learned ${day(w.at)}`.replace(/ · learned $/, ''), acts: [drop('dropWay', w.key)] }))),
      tricks.length && ui.group('Tricks in your apps', ...tricks.map((t) => row({ mark: sign('spark'), title: `${upper(t.app)}: ${t.but}`, sub: `Instead of ${t.not}${t.sure ? '' : ', seen once so far'}`, acts: [drop('dropTrick', t.key)] }))),
      words.length && ui.group('Your words for things', ...words.map((w) => row({ mark: sign('text'), title: `“${w.words}”`, sub: `Means ${w.thing}`, acts: [drop('dropWord', w.key)] }))),
    ].filter(Boolean));
    ask.disabled = said.disabled = addButton.disabled = !state.on;
    controls.replaceChildren(ui.group('How it works',
      row({ mark: sign('teach'), title: 'Learn from your corrections', sub: state.on ? 'When you put me right, I keep what to do instead.' : 'Switched off. I learn nothing new and use none of this.', acts: [ui.toggle(state.on, 'Learn from your corrections', (next) => call('switch', next))] }),
      row({ mark: sign('lock'), title: 'Where it is kept', sub: 'On this PC, for your Windows account. A lesson that fits a request goes to OpenAI with it. The rest stays here.' }),
      any ? row({ mark: sign('bin'), title: 'Forget everything', sub: sure ? 'This wipes every lesson on this page.' : 'Then I start again as on the first day.', acts: sure
        ? [button('Keep it', () => ((sure = false), draw())), button('Yes, forget all', async () => ((sure = false), (await attempt(() => call('clear'))) && draw()), 'danger')]
        : [button('Forget all', () => ((sure = true), draw()), 'danger')] }) : null,
    ));
  }

  el.replaceChildren(
    ui.head('What I’ve learned', 'Every time you put me right, I note what to do instead. Change or remove anything here.'),
    h('div', { class: 'bar' }, ask, said, addButton), lessons, rest, controls,
  );
  on((next) => {
    state = next;
    if (editing === null) draw(); // not while they are typing in it
  });
  state = await call('list');
  draw();
}
