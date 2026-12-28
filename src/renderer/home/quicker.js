// "Quicker ways": the keys for what they press most, how often they use them by now, and the time that this has saved, worked
// out from counts and nothing else. Only program, button and number are kept, see main/parts/quicker.js.
import { ICONS } from '../icons.js';

const PROGRAMS = 'Word, Excel, Outlook, Chrome, Edge, File Explorer, PowerPoint, VS Code and Photoshop';
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export const span = (s) => (s < 60 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 360) / 10} h`);
/** "Ctrl++" ends with a key that is a plus. */
const combo = (keys) => keys.replace(/\+\+$/, '+＋');

export async function mount(el, { call, on, ui }) {
  const { h, row, button, keyed, icon } = ui;
  let state = { on: false, items: [], saved: 0, learned: 0, names: {}, since: '' };
  const attempt = async (fn) => {
    try {
      await fn();
      return true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const sums = h('div', {}), lists = h('div', {}), foot = h('div', {}), groups = {};
  const line = (i) => {
    const name = state.names[i.program] || i.program;
    const said = i.state === 'learned' ? `${name} · keys used ${times(i.used)} · ${i.saved ? `about ${span(i.saved)} saved` : 'nothing saved yet'}`
      : `${name} · pressed ${times(i.times)} · keys would have saved about ${span(i.could)}${i.state === 'left' ? ' · I don’t show this one again' : i.state === 'shown' ? ' · shown once' : ''}`;
    const r = row({
      mark: ui.keys(combo(i.keys)), title: upper(i.does), sub: said,
      acts: [
        i.state === 'left' || i.state === 'learned' ? null : button('Don’t show', () => attempt(() => call('never', { id: i.id, next: true })), 'quiet'),
        keyed('Delete', button('Forget', async () => {
          const way = ui.undone(r, `Forgotten: ${upper(i.does)} in ${name}`, () => attempt(() => call('undo')));
          if (!(await attempt(() => call('drop', i.id)))) way.replaceWith(r);
        }, 'quiet')),
      ].filter(Boolean),
    });
    r.classList.add('quick-way');
    return r;
  };
  for (const [key, title] of [['learned', 'Keys you use'], ['often', 'Pressed often'], ['left', 'Left alone']]) {
    const card = h('div', { class: 'card' }), group = h('section', { class: 'group lent' }, h('h2', {}, title), card);
    groups[key] = { card, group };
    lists.append(group);
  }
  const empty = h('div', {});

  function draw() {
    const { items } = state, of = { learned: items.filter((i) => i.state === 'learned'), often: items.filter((i) => ['seen', 'shown'].includes(i.state)), left: items.filter((i) => i.state === 'left') };
    sums.replaceChildren(...(items.length ? [ui.stats([{ label: state.saved ? 'Saved, about' : 'Saved', value: state.saved ? span(state.saved) : 'none yet' }, { label: 'Keys learned', value: String(state.learned) }, { label: 'Counted since', value: state.since ? new Date(`${state.since}T12:00`).toLocaleDateString([], { day: 'numeric', month: 'short' }) : 'today' }])] : []));
    for (const [key, { card, group }] of Object.entries(groups)) {
      group.hidden = !of[key].length && !card.querySelector('.undone');
      ui.list(card, of[key], (i) => i.id, line);
    }
    empty.replaceChildren(...(items.length ? [] : [ui.empty(state.on ? 'Nothing counted yet' : 'Quicker ways is off', state.on ? 'Go on as usual. When you press the same button five times in a day, I show you its keys once.' : 'Turn it on, and I tell you when keys would be quicker than the mouse.', { mark: icon(...ICONS.keys) })]));
    foot.replaceChildren(
      ui.group('Options',
        row({ mark: icon(...ICONS.keys), title: 'Show me quicker ways', sub: state.on ? 'At most one small card a day, and never in full screen, in a call or in focus time.' : `Works in ${PROGRAMS}.`, acts: [ui.toggle(state.on, 'Show me quicker ways', (next) => attempt(() => call('switch', next)))] }),
        items.length ? row({ mark: icon(...ICONS.bin), title: 'Forget all counts', sub: 'Then I start again from zero.', acts: [ui.sure('Forget all', 'Forget which buttons you press, and what the keys have saved?', 'Forget all', () => call('clear'))] }) : null),
      ui.notes('Good to know', [
        [icon(...ICONS.lock), 'What I count', 'The program, the button and how often, on this PC only. Never what you write or which file it is. Private windows are left out.'],
        [icon(...ICONS.clock), 'How I work out the time', 'Reaching for the mouse, pointing and clicking takes an average person 2 to 5 seconds, keys about one. I multiply the difference by how often you used the keys, and take off 3 seconds for each card you had to read.'],
      ]));
  }

  el.replaceChildren(ui.head('Quicker ways', 'Keys for what you press most, and the time they have saved you.'), sums, empty, lists, foot);
  on((next) => {
    state = next;
    draw();
  });
  state = await call('list');
  draw();
}
