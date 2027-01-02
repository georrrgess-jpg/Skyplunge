// Local preview only. Never start a task, move the actual pointer, or persist
// a draft while someone experiments with a different arrangement.
import { BEST, LABELS, TOOLS, choices, styleOf, dressHome } from '../appearance.js';
import { THEMES, applyTheme } from '../themes.js';
import { COMMANDS } from '../palette.js';
import { drawPointer } from '../pointer.js';
import { frameView } from '../work-frame.js';
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { rise, shut } from './kit.js';
import { keepStill, swap, swapText } from '../motion.js';

const presets = {
  Everyday: { window: 'glow', singleColor: false, frame: 'aurora', marker: 'gold', activity: true, accent: '#FFB020', scene: 'horizon', layout: 'cards', work: 'pulse', pointer: 'prism', halo: true, edges: true, rings: true, scale: 'normal' },
  Focus: { window: 'solid', singleColor: true, frame: 'quiet', marker: 'sky', activity: false, accent: '#77E1F3', scene: 'plain', layout: 'compact', work: 'steady', pointer: 'scope', halo: false, edges: false, rings: true, scale: 'small' },
  Studio: { window: 'tinted', singleColor: false, frame: 'aurora', marker: 'mint', activity: true, accent: '#D6A6FF', scene: 'orbit', layout: 'rows', work: 'pulse', pointer: 'classic', halo: true, edges: true, rings: true, scale: 'large' },
};
const tabs = ['Look', 'Start', 'Working'];
const sample = [
  ['search', 'Find the ', 'notes'], ['read', 'Read the ', 'notes'],
  ['write', 'Write a ', 'draft'], ['look', 'Check the ', 'draft'],
];
let opened = false;
/** @param at the choice that is to light up, by its name in the settings */
export async function personalize({ ui, api, pages, tab, at }) {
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
  const dialog = h('dialog', { class: 'dialog personalize', 'data-leaving': '', 'aria-labelledby': 'custom-title' });
  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);
  const sign = (name) => icon(...ICONS[name]);
  const box = (name, ...kids) => h('section', { class: 'custom-group' }, h('h3', {}, name), ...kids);
  const pointer = h('div', { id: 'pointer-demo' });
  const canvas = h('canvas', {});
  const bob = new Bob(canvas, { size: 74, body: 0.72, still: true });
  let step = 1;
  const number = h('small'), task = h('b');
  const steps = h('div', { class: 'sample-steps' }, sample.map(() => h('i')));
  const mini = h('div', { class: 'sample-bar' }, canvas, h('div', {}, number, task), steps, pointer);
  const edge = h('div', { class: 'sample-frame' }, h('div', { class: 'frame-line' }), h('div', { class: 'frame-comet' }),
    h('div', { class: 'frame-action' }, h('span'), h('b'), h('i')));
  const frame = frameView(edge);
  frame.visibility(source);
  const updateVisibility = (event) => frame.visibility(event.detail);
  document.addEventListener('settings', updateVisibility);
  const scene = h('div', { class: 'sample-sky', 'aria-hidden': 'true' }, edge, mini);
  const summary = h('span', { class: 'only-read', role: 'status' });
  const next = btn('Next preview step', () => {
    step = (step + 1) % sample.length;
    showStep();
  }, 'btn quiet');
  next.append(sign('next'));
  const demo = h('div', { class: 'sample-demo' }, 'Sample job', summary, next);
  function showStep() {
    const [name, verb, word] = sample[step];
    if (task.textContent !== verb + word) {
      number.textContent = 'Step ' + (step + 1) + ' of ' + sample.length;
      task.replaceChildren(verb, h('mark', {}, word));
      summary.textContent = number.textContent + '. ' + verb + word;
      [...steps.children].forEach((part, i) => { part.className = i === step ? 'at' : i < step ? 'done' : ''; });
    }
    frame.update(draft, 'acting', { name, at: step + 1, of: sample.length });
  }
  // Use real tool icons in the preview without copying anything from the open page.
  const signs = new Map(COMMANDS.filter((c) => c.send === 'island:home').map((c) => [c.data, c.icon]));
  const sampleTool = (id) => h('i', { 'data-area': id }, icon(...(ICONS[signs.get(id) || id] || ICONS.spark)));
  const samplePins = h('div', { class: 'sample-pins' });
  const sampleHero = h('div', { class: 'sample-hero' }, h('i'));
  const sampleHome = h('div', { class: 'sample-home', 'aria-hidden': 'true' },
    h('div', { class: 'sample-side' }, ...['start', 'tasks', 'history', 'settings'].map(sampleTool)),
    h('div', { class: 'sample-page' }, sampleHero, samplePins));
  const caption = h('p', { class: 'sample-caption' });
  const preview = h('div', { class: 'style-preview' }, sampleHome, scene, demo, caption);
  const status = h('span', { role: 'status', class: 'style-status' });
  const fields = h('div', { class: 'custom-fields' });
  const changes = [];
  const group = (name, children, cls = '') => h('div', { class: 'custom-options ' + cls, role: 'group', 'aria-label': name }, children);
  const paint = () => {
    const theme = applyTheme(draft.accent, draft.look);
    dressHome(draft);
    bob.accent = draft.accent;
    bob.draw(0);
    samplePins.replaceChildren(...(draft.pins.length ? draft.pins : BEST).filter((id) => tools.includes(id)).map(sampleTool));
    const palette = THEMES.find((t) => t.a === draft.windowColor) || theme;
    const total = samplePins.childElementCount;
    const windowName = draft.window === 'solid' ? 'Solid window' + (draft.singleColor ? ' · ' + palette.name + ' icons' : '') :
      palette.name + (draft.singleColor ? ' window and icons' : ' window');
    swapText(caption, tab === 'Start' ? draft.pins.length ? 'Start with ' + total + (total === 1 ? ' tool' : ' tools') + ' of your choice' : 'Start with the tools you used last' :
      document.documentElement.dataset.contrast === 'high' ? 'High contrast' : theme.name + ' Bob · ' + windowName);
    drawPointer(pointer, draft);
    scene.dataset.work = draft.work;
    scene.dataset.marker = draft.marker;
    scene.classList.toggle('show-ring', draft.rings);
    if (tab === 'Working') showStep();
    else frame.clear();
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
  const every = (key) => choices[key].map((value, i) => option(key, value, LABELS[key].values[i]));
  const picker = (key, name = LABELS[key].name, labels = LABELS[key].values, values = choices[key]) => named(key, box(name, group(name, values.map((v, i) => option(key, v, labels[i])))));
  /** By this Bob finds it when he is asked where it is. */
  const named = (key, el) => { el.dataset.set = key; return el; };
  const toggle = (key, label = LABELS[key].name) => {
    const input = h('input', { type: 'checkbox', class: 'switch', onchange: () => set({ [key]: input.checked }) });
    changes.push(() => { input.checked = draft[key]; });
    return named(key, h('label', { class: 'style-switch' }, label, input));
  };
  function look() {
    const presetsRow = Object.entries(presets).map(([name, patch]) => {
      const b = btn(name, () => set({ ...patch, windowColor: 'match' }));
      changes.push(() => b.setAttribute('aria-pressed', String(draft.windowColor === 'match' && Object.entries(patch).every(([k, v]) => v === draft[k]))));
      return b;
    });
    const colors = THEMES.map(({ name, a, b, c }) => {
      const el = option('accent', a, name);
      el.prepend(h('i', { style: 'background: linear-gradient(125deg,' + [a, b, c].join(',') + ')' }));
      return el;
    });
    const palette = h('select', { onchange: () => set({ windowColor: palette.value }) },
      new Option('Match me', 'match'), ...THEMES.map((t) => new Option(t.name, t.a)));
    changes.push(() => { palette.value = draft.windowColor; });
    return [
      box('Quick styles', group('Quick styles', presetsRow), h('p', {}, 'Change the window, the layout and how I look while I work. Your pinned tools stay.')),
      picker('look', 'Appearance', ['Use Windows', 'Light', 'Dark'], ['auto', 'light', 'dark']),
      named('accent', box('Color', group('Color', colors, 'custom-colors'))),
      named('window', box(LABELS.window.name, group(LABELS.window.name, every('window')),
        h('p', {}, document.documentElement.dataset.contrast === 'high'
          ? 'With high contrast the window stays solid. Your choice comes back when it’s off.'
          : 'Split colors the list and leaves the page plain. Solid has no color at all.'),
        named('windowColor', h('label', { class: 'style-switch window-palette' }, LABELS.windowColor.name, h('i'), palette)),
        toggle('singleColor'))),
      picker('scene'),
    ];
  }
  function start() {
    const selector = h('select', { class: 'input', 'aria-label': 'Choose a tool' });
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
      status.textContent = pins.length ? pins.length + (pins.length === 1 ? ' tool pinned' : ' tools pinned') : 'None pinned';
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
          act('remove', 'Remove ' + title, sign('close'), false, () => change(pins.filter((p) => p !== id), i, 'remove')));
      }));
    };
    drawPins();
    return [picker('layout'),
      toggle('iconsOnly'),
      box('Pinned tools', h('p', {}, 'They stand on Start and in the list at the left. Without any, the ones you used last stand there.'),
        h('div', { class: 'pin-add' }, selector, add, count), list),
      box('On the page', toggle('recap'), toggle('todayFirst'), toggle('ideas'), toggle('week'))];
  }
  function working() {
    const help = h('p');
    changes.push(() => {
      help.textContent = !draft.edges ? 'Turn on the screen edges to see this style.' : {
        aurora: 'A light runs along the edge when I go to the next step or move my pointer.',
        progress: 'The bottom edge lights up one step at a time, even with the action label off.',
        quiet: 'A thin, steady line changes color with the activity.',
        classic: 'My colors glow along the top and fade down the sides.',
      }[draft.frame];
    });
    const pointers = choices.pointer.map((value, i) => {
      const b = option('pointer', value, LABELS.pointer.values[i]);
      const tip = h('i', { id: 'tip-' + value });
      drawPointer(tip, { pointer: value, scale: 'normal', halo: false });
      b.prepend(h('span', {}, tip));
      return b;
    });
    const inks = choices.marker.map((value, i) => {
      const b = option('marker', value, LABELS.marker.values[i]);
      b.prepend(h('i', { 'data-marker': value }));
      return b;
    });
    return [
      named('frame', box(LABELS.frame.name, group(LABELS.frame.name, every('frame')),
        help, toggle('edges'), toggle('activity'))),
      named('marker', box(LABELS.marker.name, group(LABELS.marker.name, inks, 'custom-inks'),
        h('p', {}, 'Try “Highlight the word gravity on this page”, then “Help more” or “Next match”.'))),
      named('pointer', box(LABELS.pointer.name, group(LABELS.pointer.name, pointers, 'custom-pointers'))),
      picker('scale'),
      box('On the desktop', toggle('halo'), toggle('rings')),
      picker('work'),
      toggle('follow'),
      h('p', {}, 'Less motion, in Windows or under Accessibility, comes before all of this.'),
    ];
  }
  const nav = group('Personalize', tabs.map((name) => btn(name, (event) => {
    // The preview changes only on the way to and from Working; the choices below are others in any case.
    const top = nav.getBoundingClientRect().top;
    if (name !== tab) softly((tab === 'Working') !== (name === 'Working') ? [preview, fields] : [fields], () => show(name));
    keepStill(nav, { x: 0, y: nav.getBoundingClientRect().top - top, vx: 0, vy: 0 }); // in a small window the preview has another height there, and the tabs glide along
    event.currentTarget.focus({ preventScroll: true });
  })), 'style-nav');
  const softly = (boxes, change) => (boxes.length ? swap(boxes[0], () => softly(boxes.slice(1), change), { y: 0 }) : change());
  const show = (name) => {
    tab = tabs.includes(name) ? name : 'Look';
    sampleHome.hidden = tab === 'Working';
    demo.hidden = scene.hidden = !sampleHome.hidden;
    caption.hidden = sampleHome.hidden;
    if (sampleHome.hidden) mini.prepend(canvas);
    else sampleHero.append(canvas);
    changes.length = 0;
    [...nav.children].forEach((b) => b.setAttribute('aria-pressed', String(tab === b.textContent)));
    fields.replaceChildren(...[look, start, working][tabs.indexOf(tab)]());
    fields.scrollTop = 0;
    status.textContent = '';
    paint();
  };
  let going = false;
  const close = () => { if (!going) going = true, shut(dialog, () => dialog.close()); };
  const cancel = () => { if (!saving) close(); };
  const reset = btn('Reset', () => {
    draft = read({});
    show(tab);
    status.textContent = 'As it was at the beginning';
  }, 'btn quiet');
  reset.title = 'Shows how everything was at the beginning';
  const save = btn('Apply', async () => {
    if (saving) return;
    const patch = {};
    for (const key of ['accent', 'look']) if (draft[key] !== saved[key]) patch[key] = draft[key];
    const style = styleOf(draft);
    if (JSON.stringify(style) !== JSON.stringify(styleOf(saved))) patch.styleKit = style;
    if (!Object.keys(patch).length) return close();
    saving = true;
    next.disabled = save.disabled = fields.inert = nav.inert = reset.disabled = true;
    const r = await api.invoke('settings:set', patch).catch(() => null);
    saving = false;
    next.disabled = save.disabled = fields.inert = nav.inert = reset.disabled = false;
    if (!r?.ok) {
      status.textContent = 'Couldn’t save. Try again.';
      return;
    }
    saved = { ...draft };
    close();
    ui.toast('Done. This is how I look now.');
  }, 'btn main');
  dialog.append(h('header', {}, sign('brush'), h('h2', { id: 'custom-title' }, 'Personalize')), nav, preview, fields,
    h('footer', {}, reset, status, btn('Cancel', cancel, 'btn quiet'), save));
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); cancel(); });
  dialog.addEventListener('close', () => {
    // Leave the window exactly as it was on Escape or Cancel.
    applyTheme(saved.accent, saved.look);
    dressHome(saved);
    document.removeEventListener('settings', updateVisibility);
    frame.dispose();
    bob.stop();
    dialog.remove();
    opened = false;
  }, { once: true });
  document.body.append(dialog);
  ui.hush();
  rise(dialog);
  show(tab);
  const lit = at && fields.querySelector('[data-set="' + at + '"]');
  if (!lit) return nav.querySelector('[aria-pressed=true]').focus();
  lit.scrollIntoView({ block: 'center' });
  lit.classList.add('found');
  setTimeout(() => lit.classList.remove('found'), 1800);
  lit.querySelector('[aria-pressed=true], input, select, button')?.focus({ preventScroll: true });
}
