// Two ways to "Easier to use" that nobody has to look for: a few choices on the welcome, before anything else has to be read
// or pressed, and the same words in Ctrl K. All of them stand in the settings, see ../settings-easier.js.
import { calm } from '../ease.js';

const set = (patch) => window.bobApi.invoke('settings:set', patch).then((r) => { if (r?.error) throw new Error(r.error); });

const FEW = [
  ['Bigger text', { textSize: 150 }, { textSize: 0 }, (s) => s.textSize >= 130],
  ['High contrast', { contrast: 'high' }, { contrast: 'auto' }, (s) => s.contrast === 'high'],
  ['Captions for what I say', { captions: 'his' }, { captions: 'off' }, (s) => s.captions && s.captions !== 'off'],
  ['Wait longer when you pause', { patience: 'patient' }, { patience: 'quick' }, (s) => s.patience === 'patient' || s.patience === 'endless'],
  ['Tell you what is on the screen', { describe: true, readAll: true }, { describe: false }, (s) => s.describe],
];
/** A line that opens into five switches. @param s the settings, kept up to date here */
export function easierHere(h, s) {
  const list = h('div', { class: 'ez-few', id: 'ezFew', role: 'group', 'aria-label': 'Easier to use', hidden: true }, ...FEW.map(([text, on, off, is]) => {
    const box = h('input', { type: 'checkbox', class: 'switch' });
    box.checked = !!is(s);
    box.onchange = () => { const patch = box.checked ? on : off; Object.assign(s, patch); set(patch).catch(() => (box.checked = !box.checked)); };
    return h('label', {}, h('span', {}, text), box);
  }), h('p', { class: 'note' }, 'There is more under “Easier to use” in the settings.'));
  const open = h('button', { type: 'button', class: 'btn quiet ez-open', 'aria-expanded': 'false', 'aria-controls': 'ezFew', onclick: () => {
    list.hidden = !list.hidden;
    open.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) list.scrollIntoView({ block: 'end', behavior: calm() ? 'auto' : 'smooth' });
  } }, 'Make me easier to see, hear or use');
  return h('div', { class: 'ez-here' }, open, list);
}

/** What Ctrl K finds. @param go opens a page at a place in it */
export const easierActs = (go, attempt) => [
  { icon: 'ease', text: 'Easier to use', words: 'accessibility ease of access disability', note: 'In the settings', pick: () => go('settings', 's-easier') },
  { icon: 'ease', text: 'Bigger text', words: 'larger font size zoom low vision see', pick: () => attempt(() => set({ textSize: 150 })) },
  { icon: 'ease', text: 'High contrast', words: 'low vision see colours', pick: () => attempt(() => set({ contrast: 'high' })) },
  { icon: 'ease', text: 'Captions on', words: 'subtitles deaf hearing', pick: () => attempt(() => set({ captions: 'his' })) },
  { icon: 'ease', text: 'Captions off', words: 'subtitles', pick: () => attempt(() => set({ captions: 'off' })) },
  { icon: 'keyboard', text: 'Keys that work everywhere', words: 'shortcuts hotkeys keyboard', note: 'In the settings', pick: () => go('settings', 'easier-keys') },
];
