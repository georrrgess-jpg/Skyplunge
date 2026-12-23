// Ctrl+K: finds a page, a setting or something Bob can do, or sends him the words as they stand.
import { h, icon } from './kit.js';
import { ICONS } from '../icons.js';
import { COMMANDS } from '../palette.js';

const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();

/** What fits, best first: a name that begins with the words, then one with such a word in it, then what it is also called. */
export function rank(list, words) {
  const want = plain(words).split(/\s+/).filter(Boolean), whole = want.join(' ');
  if (!want.length) return [];
  const score = (x) => {
    const name = plain(x.text), all = ` ${name} ${plain(x.words || '')}`;
    if (!want.every((w) => all.includes(` ${w}`) || (w.length > 2 && name.includes(w)))) return 0;
    return name.startsWith(whole) ? 3 : want.every((w) => ` ${name}`.includes(` ${w}`)) ? 2 : 1;
  };
  return list.map((x) => [score(x), x]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([, x]) => x);
}

/**
 * @param pages the pages that are there  @param openSettings puts the settings in place, so that they can be searched
 * @returns a function that opens it
 */
export function finder({ pages, openSettings, go, run }) {
  const box = h('input', { type: 'text', placeholder: 'Find something, or tell me what to do', 'aria-label': 'Find something, or tell me what to do', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'hits', autocomplete: 'off', spellcheck: 'false', maxlength: '4000' });
  const hits = h('div', { class: 'hits', id: 'hits', role: 'listbox', 'aria-label': 'What was found' });
  const el = h('dialog', { id: 'finder', class: 'rim', 'aria-label': 'Find anything' },
    h('div', { class: 'seekbox' }, icon(...ICONS.search), box, h('kbd', {}, 'Esc')), hits,
    h('div', { class: 'seekfoot' }, h('span', {}, h('kbd', {}, '↑'), h('kbd', {}, '↓'), 'choose'), h('span', {}, h('kbd', {}, 'Enter'), 'open'), h('span', {}, h('kbd', {}, 'Ctrl Enter'), 'tell me')));
  document.body.append(el);

  const names = new Set(pages.map((p) => p.name));
  const places = pages.map((p) => ({ icon: p.icon, text: p.title, words: p.words, note: p.part, pick: () => go(p.name) }));
  const tell = (words) => ({ icon: 'send', text: `“${words}”`, note: 'Tell me', pick: () => run(words) });
  const able = COMMANDS.filter((c) => !c.send && (!c.page || names.has(c.page))).map((c) => ({ icon: c.icon, text: c.text, words: c.words, stay: !!c.fill, note: c.fill ? 'Go on typing' : 'Do it', pick: () => (c.fill ? write(c.fill) : run(c.say)) }));
  let settings = [], shown = [], at = 0;

  /** The rows of the settings as they stand, with the names they have there. */
  function readSettings() {
    settings = [...document.querySelectorAll('#settings section:not([hidden])')].flatMap((s) => {
      const part = s.querySelector('h2').textContent.trim();
      return [{ icon: 'settings', text: part, note: 'Settings', pick: () => go('settings', s.id) }, ...[...s.querySelectorAll('.line:not([hidden]), .stack')].flatMap((row) => {
        const text = row.querySelector('span')?.firstChild?.textContent.trim(), to = row.querySelector('input[id], select[id], textarea[id], button[id], [role=radiogroup][id], [id]:not(small)')?.id || row.id;
        return text && to && text !== part ? [{ icon: 'settings', text, words: `${row.dataset.find || ''} ${part}`, note: part, pick: () => go('settings', to) }] : [];
      })];
    });
  }

  function write(words) {
    box.value = words;
    draw();
    box.focus();
  }
  function choose(i) {
    at = (i + shown.length) % shown.length;
    const all = [...hits.querySelectorAll('.hit-line')];
    all.forEach((b, n) => b.setAttribute('aria-selected', String(n === at)));
    box.setAttribute('aria-activedescendant', `hit-${at}`);
    all[at]?.scrollIntoView({ block: 'nearest' });
  }
  function pick(x) {
    if (!x.stay) el.close();
    x.pick();
  }
  function draw() {
    const words = box.value.trim();
    const groups = words
      ? [['Pages', rank(places, words).slice(0, 5)], ['Settings', rank(settings, words).slice(0, 6)], ['Things I can do', rank(able, words).slice(0, 5)]]
      : [['Pages', places], ['Things I can do', able.slice(0, 5)]];
    if (words) {
      // A whole sentence is meant for him; one word is more likely the name of something.
      const said = ['Tell me', [tell(words)]];
      words.split(/\s+/).length > 2 || !groups.some(([, list]) => list.length) ? groups.unshift(said) : groups.push(said);
    }
    shown = groups.flatMap(([, list]) => list);
    let n = 0;
    hits.replaceChildren(...groups.filter(([, list]) => list.length).flatMap(([name, list]) => [h('h3', {}, name), ...list.map((x) => {
      const mine = n++, b = h('button', { class: 'hit-line', role: 'option', id: `hit-${mine}`, tabindex: '-1', onclick: () => pick(x) }, icon(...ICONS[x.icon]), h('span', {}, x.text), x.note && x.note !== name && h('small', {}, x.note));
      b.addEventListener('mousemove', () => at !== mine && choose(mine));
      return b;
    })]));
    choose(0);
    hits.scrollTop = 0;
  }

  box.addEventListener('input', draw);
  el.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) choose(at + step);
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) box.value.trim() && pick(tell(box.value.trim()));
    else if (e.key === 'Enter') pick(shown[at]);
    else return;
    e.preventDefault();
  });
  el.addEventListener('click', (e) => e.target === el && el.close()); // beside it
  return async () => {
    if (el.open) return el.close();
    box.value = '';
    draw();
    el.showModal();
    box.focus();
    await openSettings().catch(() => {});
    readSettings();
    if (box.value) draw();
  };
}
