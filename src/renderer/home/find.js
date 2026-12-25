// Ctrl+K: finds a page, a setting, something to do or something of theirs (tasks, files, what he did and knows, see
// main/seek.js), or sends him the words as they stand. What is slower to find comes in below, so that nothing moves.
import { easierActs } from './easier.js';
import { h, icon, toast } from './kit.js';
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
export function finder({ pages, openSettings, go, run, ask, state = () => 'off' }) {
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
  const attempt = (fn, said) => Promise.resolve().then(fn).then(() => said && toast(said), (e) => toast(e.message));
  const set = (patch) => window.bobApi.invoke('settings:set', patch).then((r) => { if (r?.error) throw new Error(r.error); });
  /** What the window itself can do at once. */
  const acts = () => [
    state() === 'off' ? { icon: 'mic', text: 'Wake me', words: 'start listen on', pick: () => attempt(() => ask('start', 'wake', true)) } : { icon: 'mic', text: 'Let me rest', words: 'stop listening off sleep quiet', pick: () => attempt(() => ask('start', 'wake', false)) },
    { icon: 'tasks', text: 'Open my tasks', words: 'list todo reminders', pick: () => attempt(() => ask('start', 'tasks')) },
    { icon: 'sun', text: 'Light look', words: 'theme bright day mode white', pick: () => attempt(() => set({ look: 'light' })) },
    { icon: 'sun', text: 'Dark look', words: 'theme night mode black', pick: () => attempt(() => set({ look: 'dark' })) },
    { icon: 'sun', text: 'The look Windows has', words: 'theme auto system light dark', pick: () => attempt(() => set({ look: 'auto' })) },
    ...easierActs(go, attempt),
    names.has('news') && { icon: 'gift', text: 'Look for a newer version', words: 'update check upgrade', pick: () => (go('news'), attempt(() => ask('news', 'check'))) },
    names.has('rewind') && { icon: 'undo', text: 'Forget the last hour', words: 'rewind', note: 'In Rewind', pick: () => attempt(() => ask('rewind', 'forget', { minutes: 60 }), 'The last hour is forgotten in Rewind.') },
    names.has('files') && { icon: 'folder', text: 'Look through my files again', words: 'rebuild index search refresh', pick: () => attempt(() => ask('files', 'rebuild'), 'I’m going through your files again. That takes a while, on the side.') },
  ].filter(Boolean).map((x) => ({ note: 'Do it', ...x }));
  const known = new Set(COMMANDS.map((c) => plain(c.text)));
  let settings = [], shown = [], at = 0, theirs = { words: '', groups: [] }, moved = false, timer = null;

  /** One of theirs: it is opened itself, or the page it stands on with it in sight. */
  const own = (x) => ({ ...x, pick: () => (x.call ? attempt(() => ask(...x.call)) : go(x.go, { find: x.find })) });
  function look(words) {
    clearTimeout(timer);
    if (words.length < 2 || !names.has('start')) return void (theirs = { words, groups: [] });
    timer = setTimeout(async () => {
      const groups = await ask('start', 'find', words).catch(() => []);
      if (box.value.trim() !== words || !el.open) return; // they have typed on
      theirs = { words, groups: groups.map(({ name, items }) => [name, items.map(own)]) };
      draw();
    }, 110);
  }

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
    const words = box.value.trim(), before = moved && shown[at];
    // While the next letters are looked up, what was found for the ones before stays: it is replaced, not taken away and put back.
    const mine = words.length > 1 && words.startsWith(theirs.words) ? theirs.groups : [];
    const groups = words
      ? [['Pages', rank(places, words).slice(0, 4)], ['Settings', rank(settings, words).slice(0, 5)], ['Things I can do', rank([...acts(), ...able.filter((x) => !(known.has(plain(x.text)) && acts().some((a) => plain(a.text) === plain(x.text))))], words).slice(0, 5)], ...mine]
      : [['Things I can do', [...acts().slice(0, 2), ...able.slice(0, 3)]], ['Pages', places]];
    if (words) {
      // A whole sentence is meant for him; one word is more likely the name of something.
      const said = ['Tell me', [tell(words)]];
      words.split(/\s+/).length > 2 || !groups.slice(0, 3).some(([, list]) => list.length) ? groups.unshift(said) : groups.splice(3, 0, said);
    }
    shown = groups.flatMap(([, list]) => list);
    let n = 0;
    hits.replaceChildren(...groups.filter(([, list]) => list.length).flatMap(([name, list]) => [h('h3', {}, name), ...list.map((x) => {
      const mine = n++, b = h('button', { class: 'hit-line', role: 'option', id: `hit-${mine}`, tabindex: '-1', onclick: () => pick(x) }, icon(...ICONS[x.icon]), h('span', {}, x.text), x.note && x.note !== name && h('small', {}, x.note));
      b.addEventListener('mousemove', () => at !== mine && choose(mine));
      return b;
    })]));
    const same = before ? shown.findIndex((x) => x.text === before.text && x.icon === before.icon) : -1;
    choose(Math.max(0, same));
    if (same < 0) hits.scrollTop = 0;
  }

  box.addEventListener('input', () => ((moved = false), look(box.value.trim()), draw()));
  el.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) (moved = true), choose(at + step);
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) box.value.trim() && pick(tell(box.value.trim()));
    else if (e.key === 'Enter') pick(shown[at]);
    else return;
    e.preventDefault();
  });
  el.addEventListener('click', (e) => e.target === el && el.close()); // beside it
  /** @param words to begin with, when they come from a search that found nothing */
  return async (words = '') => {
    if (el.open) return el.close();
    box.value = words;
    moved = false;
    theirs = { words: '', groups: [] };
    look(words.trim());
    draw();
    el.showModal();
    box.focus();
    await openSettings().catch(() => {});
    readSettings();
    if (box.value) draw();
  };
}
