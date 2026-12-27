// Local preview only. Never start a task, move the actual pointer, or persist
// a draft while someone experiments with a different arrangement.
import { TOOLS, choices, styleOf, dressHome } from '../appearance.js';
import { THEMES, applyTheme } from '../themes.js';
import { COMMANDS } from '../palette.js';
import { drawPointer } from '../pointer.js';
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';

const presets = {
  Everyday: { window: 'glow', singleColor: false, frame: 'aurora', marker: 'gold', activity: true, accent: '#FFB020', scene: 'horizon', layout: 'cards', work: 'pulse', pointer: 'prism', halo: true, edges: true, rings: true, scale: 'normal' },
  Focus: { window: 'solid', singleColor: true, frame: 'quiet', marker: 'sky', activity: false, accent: '#77E1F3', scene: 'plain', layout: 'compact', work: 'steady', pointer: 'scope', halo: false, edges: false, rings: true, scale: 'small' },
  Studio: { window: 'tinted', singleColor: false, frame: 'aurora', marker: 'mint', activity: true, accent: '#D6A6FF', scene: 'orbit', layout: 'rows', work: 'pulse', pointer: 'classic', halo: true, edges: true, rings: true, scale: 'large' },
};
const tabs = ['Look', 'Start', 'Working'];
let opened = false;
export async function personalize({ ui, api, pages, tab }) {
  if (opened || document.querySelector('dialog[open]')) return;
  opened = true;
  const { h, icon } = ui;
  const source = await api.invoke('settings:get').catch(() => null);
  if (!source || document.querySelector('dialog[open]')) {
    opened = false;
    if (!source) ui.toast('I couldn’t load your preferences.');
    return;
  }
  const read = (s) => ({ ...styleOf(s.styleKit), accent: s.accent || THEMES[0].a, look: s.look || 'auto' });
  let saved = read(source), draft = { ...saved }, saving = false;
  const tools = Object.keys(TOOLS).filter((id) => pages.includes(id));
  const dialog = h('dialog', { class: 'dialog personalize', 'aria-labelledby': 'custom-title' });
  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);
  const sign = (name) => icon(...ICONS[name]);
  const box = (name, ...kids) => h('section', { class: 'custom-group' }, h('h3', {}, name), ...kids);
  const pointer = h('div', { id: 'pointer-demo' });
  const canvas = h('canvas', {});
  const bob = new Bob(canvas, { size: 74, body: 0.72, still: true });
  const mini = h('div', { class: 'sample-bar' }, canvas, h('div', {}, h('small', {}, 'Step 2 of 4'), h('b', {}, 'Checking the details')),
    h('div', { class: 'sample-steps' }, ...Array.from({ length: 4 }, () => h('i'))));
  const scene = h('div', { class: 'sample-sky', 'aria-hidden': 'true' }, h('span', {}, 'Preview'), mini, pointer);
  // Use real tool icons in the preview without copying anything from the open page.
  const signs = new Map(COMMANDS.filter((c) => c.send === 'island:home').map((c) => [c.data, c.icon]));
  const sampleTool = (id) => h('i', { 'data-area': id }, icon(...(ICONS[signs.get(id) || id] || ICONS.spark)));
  const samplePins = h('div', { class: 'sample-pins' });
  const sampleHero = h('div', { class: 'sample-hero' }, h('i'));
  const sampleHome = h('div', { class: 'sample-home', 'aria-hidden': 'true' },
    h('div', { class: 'sample-side' }, ...['start', 'tasks', 'history', 'settings'].map(sampleTool)),
    h('div', { class: 'sample-page' }, sampleHero, samplePins));
  const caption = h('p', { class: 'sample-caption' });
  const preview = h('div', { class: 'style-preview' }, sampleHome, scene, caption);
  const status = h('span', { role: 'status', class: 'style-status' });
  const fields = h('div', { class: 'custom-fields' });
  const changes = [];
  const group = (name, children, cls = '') => h('div', { class: 'custom-options ' + cls, role: 'group', 'aria-label': name }, children);
  const paint = () => {
    const theme = applyTheme(draft.accent, draft.look);
    dressHome(draft);
    bob.accent = draft.accent;
    bob.draw(0);
    samplePins.replaceChildren(...draft.pins.filter((id) => tools.includes(id)).map(sampleTool));
    caption.textContent = tab === 'Working' ? 'Working preview' : 'Start preview · ' + theme.name;
    drawPointer(pointer, draft);
    scene.dataset.work = draft.work;
    scene.dataset.frame = draft.frame;
    scene.dataset.marker = draft.marker;
    scene.classList.toggle('show-activity', draft.activity && draft.edges);
    scene.classList.toggle('show-edges', draft.edges);
    scene.classList.toggle('show-ring', draft.rings);
    changes.forEach((fn) => fn());
  };
  const set = (patch) => {
    Object.assign(draft, patch);
    status.textContent = '';
    paint();
  };
  const option = (key, value, text) => {
    const b = btn(text, () => set({ [key]: value }));
    b.dataset.choice = value;
    changes.push(() => b.setAttribute('aria-pressed', String(draft[key] === value)));
    return b;
  };
  const picker = (key, name, labels, values = choices[key]) => box(name, group(name, values.map((v, i) => option(key, v, labels[i]))));
  const toggle = (key, label) => {
    const input = h('input', { type: 'checkbox', onchange: () => set({ [key]: input.checked }) });
    changes.push(() => { input.checked = draft[key]; });
    return h('label', { class: 'style-switch' }, label, input);
  };
  function look() {
    const presetsRow = Object.entries(presets).map(([name, patch]) => {
      const b = btn(name, () => set(patch));
      changes.push(() => b.setAttribute('aria-pressed', String(Object.entries(patch).every(([k, v]) => v === draft[k]))));
      return b;
    });
    const colors = THEMES.map(({ name, a, b, c }) => {
      const el = option('accent', a, name);
      el.prepend(h('i', { style: 'background: linear-gradient(125deg,' + [a, b, c].join(',') + ')' }));
      return el;
    });
    return [
      box('Quick styles', group('Quick styles', presetsRow), h('p', {}, 'Change the window, layout and working style. Your pinned tools stay in place.')),
      picker('look', 'Appearance', ['Use Windows', 'Light', 'Dark'], ['auto', 'light', 'dark']),
      box('Color', group('Color', colors, 'custom-colors')),
      box('Window style', group('Window style', choices.window.map((value, i) => option('window', value, ['Glow', 'Solid', 'Tinted'][i]))),
        h('p', {}, document.documentElement.dataset.contrast === 'high'
          ? 'High contrast keeps the window solid. Your choice takes effect when high contrast is off.'
          : 'Choose a soft glow, a neutral background or a wash of your color across the sidebar and title bar.'),
        toggle('singleColor', 'Use one color for sidebar and shortcut icons')),
      picker('scene', 'Start backdrop', ['Horizon', 'Orbit', 'Minimal']),
    ];
  }
  function start() {
    const selector = h('select', { 'aria-label': 'Choose a shortcut' });
    const list = h('ol', { class: 'pin-order' });
    const count = h('span', { class: 'pin-count' });
    const add = btn('Add', () => {
      if (selector.value && draft.pins.length < 12) change([...draft.pins, selector.value], draft.pins.length, 'remove');
    }, 'btn');
    const change = (pins, at, key) => {
      set({ pins });
      drawPins();
      const row = list.children[Math.min(at, pins.length - 1)];
      (row?.querySelector('.' + key + ':enabled') || row?.querySelector('button:enabled') || selector).focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest' });
      status.textContent = 'Updated order · ' + pins.length + ' shortcuts';
    };
    const drawPins = () => {
      const pins = draft.pins;
      count.textContent = pins.length + ' / 12';
      const left = tools.filter((id) => !pins.includes(id));
      selector.replaceChildren(...left.map((id) => new Option(TOOLS[id][0], id)));
      selector.disabled = add.disabled = pins.length >= 12 || !left.length;
      list.replaceChildren(...pins.map((id, i) => {
        const title = TOOLS[id][0];
        const move = (by) => {
          const next = [...pins];
          next.splice(i, 1);
          next.splice(i + by, 0, id);
          change(next, i + by, by === 1 ? 'later' : 'earlier');
        };
        const act = (key, label, glyph, disabled, onclick) => {
          const b = btn(glyph, onclick, key);
          b.setAttribute('aria-label', label);
          b.title = label;
          b.disabled = disabled;
          return b;
        };
        return h('li', {}, h('small', {}, String(i + 1)), h('span', {}, title),
          act('earlier', 'Move ' + title + ' up', '↑', !i, () => move(-1)),
          act('later', 'Move ' + title + ' down', '↓', i === pins.length - 1, () => move(1)),
          act('remove', 'Remove ' + title, sign('close'), pins.length === 1, () => change(pins.filter((p) => p !== id), i, 'remove')));
      }));
    };
    drawPins();
    return [picker('layout', 'Shortcut layout', ['Cards', 'Rows', 'Compact']),
      toggle('iconsOnly', 'Use a narrow sidebar even in wide windows'),
      box('Shortcuts', h('p', {}, 'Keep 1 to 12 favorites here. All tools stay available in Browse all.'),
        h('div', { class: 'pin-add' }, selector, add, count), list),
      box('Below the welcome', toggle('recap', 'Today and recent work'), toggle('todayFirst', 'Place today above shortcuts'),
        toggle('ideas', 'Suggestions and setup tips'), toggle('week', 'Weekly summary'))];
  }
  function working() {
    return [
      picker('work', 'Activity on the toolbar', ['Pulse', 'Steady', 'Classic']),
      toggle('follow', 'Keep the plan open while Bob works'),
      picker('frame', 'Screen frame', ['Aurora', 'Quiet', 'Classic']),
      toggle('activity', 'Show the current action and step at the edge'),
      picker('marker', 'Reading light', ['Gold', 'Sky', 'Mint', 'Rose']),
      h('p', {}, 'Try “Highlight the word gravity on this page”, then “Help more” or “Next match”.'),
      picker('pointer', 'Bob’s pointer', ['Prism', 'Target', 'Arrow']),
      picker('scale', 'Pointer size', ['Regular', 'Small', 'Large']),
      box('On the desktop', toggle('halo', 'Glow around the pointer'), toggle('rings', 'Mark each click'), toggle('edges', 'Light the screen edges while working')),
      h('p', {}, 'These settings only affect Bob. Reduced motion in Windows or Accessibility takes priority.'),
    ];
  }
  const nav = group('Personalize', tabs.map((name) => btn(name, () => show(name))), 'style-nav');
  const show = (name) => {
    tab = tabs.includes(name) ? name : 'Look';
    sampleHome.hidden = tab === 'Working';
    scene.hidden = !sampleHome.hidden;
    if (sampleHome.hidden) mini.prepend(canvas);
    else sampleHero.append(canvas);
    changes.length = 0;
    [...nav.children].forEach((b) => b.setAttribute('aria-pressed', String(tab === b.textContent)));
    fields.replaceChildren(...[look, start, working][tabs.indexOf(tab)]());
    fields.scrollTop = 0;
    status.textContent = '';
    paint();
  };
  const cancel = () => { if (!saving) dialog.close(); };
  const reset = btn('Reset', () => {
    draft = read({});
    show(tab);
    status.textContent = 'Defaults previewed';
  }, 'btn quiet');
  reset.title = 'Preview the original colors, shortcuts and working style';
  const save = btn('Apply', async () => {
    if (saving) return;
    const patch = {};
    for (const key of ['accent', 'look']) if (draft[key] !== saved[key]) patch[key] = draft[key];
    const style = styleOf(draft);
    if (JSON.stringify(style) !== JSON.stringify(styleOf(saved))) patch.styleKit = style;
    if (!Object.keys(patch).length) return dialog.close();
    saving = true;
    save.disabled = fields.inert = nav.inert = reset.disabled = true;
    const r = await api.invoke('settings:set', patch).catch(() => null);
    saving = false;
    save.disabled = fields.inert = nav.inert = reset.disabled = false;
    if (!r?.ok) {
      status.textContent = 'Couldn’t save. Try again.';
      return;
    }
    saved = { ...draft };
    dialog.close();
    ui.toast('Personalization applied.');
  }, 'btn flow');
  dialog.append(h('header', {}, sign('brush'), h('h2', { id: 'custom-title' }, 'Personalize Bob')), preview, nav, fields,
    h('footer', {}, reset, status, btn('Cancel', cancel, 'btn quiet'), save));
  dialog.addEventListener('cancel', (e) => { if (saving) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    // Leave the window exactly as it was on Escape or Cancel.
    applyTheme(saved.accent, saved.look);
    dressHome(saved);
    bob.stop();
    dialog.remove();
    opened = false;
  }, { once: true });
  document.body.append(dialog);
  show(tab);
  dialog.showModal();
  nav.querySelector('[aria-pressed=true]').focus();
}
