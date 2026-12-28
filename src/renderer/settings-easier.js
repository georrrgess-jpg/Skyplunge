// "Accessibility" in the settings: everything that makes him easier to see, hear, speak to and handle, each with a sample
// that shows at once what it does. settings.js puts it behind "Look". What each of them is stands in main/ease.js,
// and its words in settings-parts.js.
import { arrows, icon, toast } from './home/kit.js';
import { ICONS } from './icons.js';
import { PARTS } from './settings-parts.js';

const KEYED = { Control: 'Ctrl', Super: 'Win', ' ': 'Space' };
const pretty = (k) => k.split('+').map((x) => KEYED[x] || x).join(' + ');

let n = 0;
const el = (tag, set = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(set)) k in e && k !== 'role' ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.filter((x) => x !== null && x !== undefined));
  return e;
};

/** @param section where it goes  @param how { get(): the settings, set(patch), ask(name, data): the main process, keysAt: where the keys that can be chosen go } @returns { show } */
export function easier(section, { get, set, ask, keysAt = null }) {
  const shows = [];
  let about = { windows: 100, keys: {}, deeds: {}, refused: {}, reader: false };

  function row(r) {
    const id = `ez${++n}`, help = el('small', { id: `${id}h` }), title = el('span', { id: `${id}t` }, r.t);
    const words = el('span', {}, title, help), extra = r.try && el('button', { className: 'btn', type: 'button', textContent: r.try[1], onclick: () => ask(r.try[0]).then((x) => r.act && x?.none && toast('Nothing on this window can be pressed.')) });
    const said = (v) => (help.textContent = typeof r.help === 'function' ? r.help(v, about) : typeof r.help === 'object' ? r.help[v] || '' : r.help || '');
    let control = null;
    if (r.as === 'switch') control = el('input', { type: 'checkbox', className: 'switch', onchange: () => set({ [r.k]: control.checked }) });
    if (r.as === 'range') {
      control = el('input', { type: 'range', min: r.min, max: r.max, step: r.step, oninput: () => said(Number(control.value)), onchange: async () => {
        const value = Number(control.value);
        if (await set({ [r.k]: value }) || Number(control.value) !== value) return;
        const saved = get()[r.k];
        control.value = r.of ? r.of(saved, about) : saved;
      } });
      control.setAttribute('aria-describedby', help.id);
    }
    if (r.as === 'one') {
      control = el('div', { className: 'seg', role: 'radiogroup', onkeydown: arrows }, ...(r.order || Object.keys(r.of3)).map((v) => [String(v), r.of3[v]]).map(([v, words]) => el('button', { type: 'button', role: 'radio', textContent: words, 'data-v': v, onclick: () => set({ [r.k]: r.number ? Number(v) : v }) })));
    }
    if (control) control.id = r.k;
    const ends = r.k === 'textSize' && el('span', { className: 'range' }, el('i', { className: 's', 'aria-hidden': 'true' }, 'A'), control, el('i', { className: 'l', 'aria-hidden': 'true' }, 'A'));
    control?.setAttribute('aria-labelledby', title.id);
    if (r.as === 'switch' && r.help) control.setAttribute('aria-describedby', help.id);
    said(r.k ? get()[r.k] : '');
    if (r.k) shows.push((s) => {
      const v = r.of ? r.of(s[r.k], about) : s[r.k];
      if (r.as === 'switch') control.checked = !!v;
      if (r.as === 'range' && document.activeElement !== control) control.value = v;
      if (r.as === 'range') control.setAttribute('aria-valuetext', typeof r.help === 'function' ? r.help(s[r.k], about) : String(v));
      if (r.as === 'one') for (const b of control.children) b.setAttribute('aria-checked', b.dataset.v === String(v));
      said(s[r.k]);
    });
    return el('div', { className: `line${r.as === 'one' && Object.keys(r.of3).length > 3 ? ' wide' : ''}`, 'data-find': r.find }, words, el('span', { className: 'does' }, extra, ends || control));
  }

  // Each part shows what it does: writing, a caption, a button in the size it has.
  const SAMPLES = {
    see: () => el('div', { className: 'ez-sample', 'aria-hidden': 'true' }, el('small', {}, 'This is how I look now'), el('b', {}, 'Your meeting is at three.'), el('span', {}, 'I put it in your calendar. Shall I remind you ten minutes before?'), el('span', { className: 'btn' }, 'Remind me')),
    captions: () => {
      const text = el('p', { className: 'ez-caption', 'aria-hidden': 'true' });
      shows.push((s) => {
        text.dataset.wears = s.captionLook;
        text.dataset.off = s.captions === 'off';
        text.style.fontSize = `${Math.min(34, s.captionSize || 26)}px`;
        text.replaceChildren(...(s.captions === 'both' ? [el('b', {}, 'You'), 'What’s next today? '] : []), el('b', {}, 'Bob'), s.captions === 'off' ? 'Captions are off.' : 'Your meeting is at three.');
      });
      return text;
    },
  };

  // --- keys ---
  const keyList = el('ul', { className: 'ez-keys' });
  let waits = '';
  function drawKeys() {
    if (keyList.parentElement) keyList.parentElement.style.display = Object.keys(about.deeds).length ? '' : 'none';
    keyList.replaceChildren(...Object.entries(about.deeds).map(([deed, words]) => {
      const k = about.keys[deed], on = waits === deed;
      const b = el('button', { type: 'button', className: `keycap${k ? '' : ' none'}`, 'aria-label': `${words}: ${k ? pretty(k) : 'no keys'}. Change`, textContent: on ? 'Press the keys…' : k ? pretty(k) : 'Set keys', onclick: () => ((waits = on ? '' : deed), drawKeys(), keyList.querySelector(`[data-deed="${deed}"]`)?.focus()), onblur: () => waits === deed && b.isConnected && setTimeout(() => waits === deed && document.activeElement?.dataset.deed !== deed && ((waits = ''), drawKeys())) });
      b.dataset.deed = deed;
      b.onkeydown = (e) => { if (on) take(e, deed); };
      const drop = k && !on ? el('button', { type: 'button', className: 'icon-btn', 'aria-label': `Remove the keys for: ${words}`, title: 'Remove', onclick: () => setKey(deed, '') }, icon(...ICONS.close)) : null;
      return el('li', { className: 'line' }, el('span', {}, words, about.refused[deed] ? el('small', { className: 'bad' }, 'Another program uses these keys.') : null), el('span', { className: 'does' }, b, drop));
    }));
  }
  function take(e, deed) {
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return (waits = ''), drawKeys(), keyList.querySelector(`[data-deed="${deed}"]`)?.focus();
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    const key = e.code === 'Space' ? 'Space' : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[e.key] || e.key;
    const held = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    if (!held.length) return toast('Hold Ctrl, Alt or Shift as well.');
    setKey(deed, [...held, key].join('+'));
  }
  async function setKey(deed, keys) {
    waits = '';
    try {
      about = { ...about, ...(await ask('key', { deed, keys })) };
    } catch (e) {
      toast(String(e.message || e).replace(/^.*Error: /, ''));
    }
    drawKeys();
    keyList.querySelector(`[data-deed="${deed}"]`)?.focus();
  }

  const reader = el('div', { className: 'ez-reader', hidden: true }, el('span', {}, 'A screen reader is running. Who does the talking?'), el('button', { type: 'button', className: 'btn', textContent: 'You speak', onclick: () => ask('share', 'speak').then(toast) }), el('button', { type: 'button', className: 'btn', textContent: 'Leave it to the reader', onclick: () => ask('share', 'leave').then(toast) }));
  section.append(
    ...PARTS.map(([title, sign, id, rows]) => {
      const h = el('h3', { id: `easier-${id}` }, icon(...ICONS[sign]), title);
      return el('div', { className: 'card ez', role: 'group', 'aria-labelledby': h.id }, h, id === 'reader' ? reader : null, SAMPLES[id]?.() || null, ...rows.map(row));
    }));
  (keysAt || section).append(el('div', { className: 'card ez', role: 'group', 'aria-labelledby': 'easier-keys', 'data-find': 'shortcuts keyboard hotkey keys' }, el('h3', { id: 'easier-keys' }, icon(...ICONS.keyboard), 'Keys that work everywhere'), keyList));

  function show(s = get()) {
    for (const fn of shows) fn(s);
    reader.hidden = !about.reader;
  }
  drawKeys();
  const load = () => ask('view').then((v) => { if (v) (about = { ...about, ...v }), drawKeys(), show(); }).catch(() => {});
  load();
  return { show };
}
