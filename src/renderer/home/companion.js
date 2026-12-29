// Bob's window as a narrow panel at the edge of the screen, and what he hears about the page that is open: "side panel",
// "read this story", "guide me". The steps of the guide are shown by home/wayfinder.js.
import { ICONS } from '../icons.js';

/** What is said about the guide, and what wayfinder.js calls it. */
const GUIDE = { guide: 'tour', next: 'next', previous: 'back', repeat: 'read', end: 'end', focus: 'go' };

export function sidePanel({ enabled, room, ask, ui, go, tour }) {
  const none = { visit() {}, command() {} };
  if (!enabled) return none;
  const { h, toast } = ui, call = (action, data) => ask('quick', action, data);
  const state = { docked: false, prefs: {} };
  let current;
  const button = h('button', { class: 'shortcuts side-mode', type: 'button', onclick: async () => {
    try { paint(await call('dock', !state.docked)); } catch (e) { toast(e.message); }
  } });
  function paint(status) {
    if (!status) return;
    Object.assign(state, { docked: !!status.docked, prefs: status.prefs || state.prefs });
    const { docked, prefs } = state, label = docked ? 'Full window' : 'Side panel';
    document.body.classList.toggle('toolbox', docked);
    room.dataset.readSize = prefs.size || 'normal';
    room.dataset.tips = prefs.hints === false ? 'off' : 'on';
    room.dataset.spoken = prefs.voice === false ? 'off' : 'on';
    if (button.getAttribute('aria-label') === label) return;
    button.setAttribute('aria-label', label);
    const tip = docked ? 'Full window: as wide as before' : 'Side panel: a narrow window at the edge of the screen';
    if (button.dataset.tip !== undefined) button.dataset.tip = tip;
    else button.title = tip;
    button.replaceChildren(ui.icon(...ICONS.panelRight), h('span', {}, label));
  }
  paint({ docked: false, prefs: {} });
  // Home protects every route. Clear a refused request in the main process, so that it can't run on an unrelated visit to that
  // page a few seconds later.
  async function navigate(name) {
    const view = current;
    if (!await go(name) || view === current) await call('cancel', name).catch(() => {});
  }
  function command({ page, request, status, navigate: to } = {}) {
    if (to) return navigate(to);
    paint(status);
    if (!current || current.el.inert || current.name !== page || document.querySelector('dialog[open]')) return;
    const act = request?.act;
    if (!act || ['side', 'full', 'show'].includes(act)) return;
    if (GUIDE[act] && current.el.dataset.cooking !== 'true') return tour.show({ tip: GUIDE[act], aloud: !request.quiet && state.prefs.voice !== false });
    tour.close();
    for (const fn of current.ears) fn({ quick: request });
  }
  function visit(name, el, ears) {
    const view = current = { name, el, ears };
    call('arrive', name).then(async (data) => {
      if (current !== view || !data) return;
      // Even a reduced-motion transition can put the requested heading behind
      // the strip on the next frame. Apply the panel's final size before
      // measuring the target. A hidden window cannot rely on animation frames.
      if (data.request && data.request.act !== 'show') {
        room.classList.add('placing-command');
        try {
          paint(data);
          void room.offsetWidth;
        } finally { room.classList.remove('placing-command'); }
        await document.fonts.ready;
      } else paint(data);
      if (current !== view) return;
      tour.know(name, data.guide);
      if (data.request && data.request.act !== 'show') command({ page: name, request: data.request });
      else if (data.prefs?.auto && data.tool) tour.show({ tip: 'tour', aloud: data.prefs.voice !== false });
    }).catch((e) => { if (current === view) toast(e.message); });
  }
  return { visit, command, button };
}

/** Its choices, as a sheet for the settings. They stand there, under Accessibility, since they are about reading and reach. */
export async function panelCard({ ask, ui }) {
  let state = await ask('quick', 'view');
  const { h } = ui, box = h('div', { id: 's-panel', class: 'side-choices' });
  // Saves replace the whole record, so each goes out only when the one before has come back.
  let last = Promise.resolve();
  const save = (patch) => (last = last.catch(() => {}).then(async () => {
    const next = await ask('quick', 'save', { ...state.prefs, ...patch }).catch(() => null);
    if (!next) throw new Error('I couldn’t save that. Please try again.');
    state = next;
  }));
  const pick = (title, sub, key, all) => {
    const choice = ui.select(title, all, state.prefs[key], (v) => save({ [key]: v }).catch((e) => { choice.value = state.prefs[key]; ui.toast(e.message); }));
    return ui.row({ title, sub, acts: [choice] });
  };
  const flip = (title, sub, key) => ui.switchRow({ title, sub, on: state.prefs[key], change: (on) => save({ [key]: on }) });
  const part = (title, ...rows) => [h('h3', {}, title), h('div', { class: 'card' }, ...rows)]; // as the other settings have it
  box.append(
    ...part('Side panel',
      pick('Where it stands', 'Press “Side panel” at the top right, or say it, and my window gets narrow and moves there.', 'side', [['right', 'Right edge'], ['left', 'Left edge']]),
      pick('How wide it is', '', 'width', [['slim', 'Slim'], ['regular', 'Regular'], ['wide', 'Wide']]),
      flip('Stays on top', 'Other windows can’t cover it.', 'top'),
      flip('Tools open in it', 'When you ask me for the paper, a dinner or another tool while you’re in some program.', 'compact')),
    ...part('Reading and guide',
      pick('Text on my pages', 'On top of the text size above.', 'size', [['normal', 'As it is'], ['large', 'Larger'], ['largest', 'Largest']]),
      flip('Read the guide aloud', 'When you ask me to show you around. A voice from Windows reads it, which costs nothing.', 'voice'),
      flip('Start the guide by itself', 'Each time a tool opens.', 'auto'),
      flip('Say what you can say', 'Small examples on the pages, such as “Say: next story”.', 'hints'),
      ui.switchRow({ title: 'Your tools on the desktop', sub: 'A small card with the tools you pinned.', on: state.pinned, change: async (on) => { state = await ask('quick', 'pin', on); } })));
  return box;
}
