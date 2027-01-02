// Ctrl+K: finds a page, a setting, something to do or something of theirs (tasks, files, what he did and knows, see
// main/seek.js), or sends him the words as they stand. One ranking goes over all of it, and the best of all stands on top.
// What is slower to find comes in below, and takes the first place only while nobody can have read it yet.
import { easierActs } from './easier.js';
import { arrive, calm, dialog, flow, h, icon, leave, tell as aloud, toast } from './kit.js';
import { ICONS } from '../icons.js';
import { MOVE, place, swapText, vanish } from '../motion.js';
import { COMMANDS } from '../palette.js';
import { ease } from '../ease.js';
import { commandIndex } from './start-commands.js';
import { readQuery, scopes, scopedHint } from './find-scopes.js';

const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();
const split = (words) => plain(words).split(/\s+/).filter(Boolean);

/** How well it fits: 5 it is called that, 4 its name begins with it, 3 its name has all the words, 2 they are inside of words, 1 only among its other words. */
export function fits(x, words) {
  const want = split(words), whole = want.join(' '), name = plain(x.text), all = ` ${name} ${plain(x.words || '')}`;
  if (!want.length || !want.every((w) => all.includes(` ${w}`) || (w.length > 2 && name.includes(w)))) return 0;
  return name === whole ? 5 : name.startsWith(whole) ? 4 : want.every((w) => ` ${name}`.includes(` ${w}`)) ? 3 : want.every((w) => name.includes(w)) ? 2 : 1;
}
/** What fits, best first. */
export const rank = (list, words) => list.map((x) => [fits(x, words), x]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([, x]) => x);

/** Everything in one order: the best of all by itself, then the groups by the best that each of them has.
 *  @param groups [[name, items, most]]  @param words what was typed  @param recent (item) => it was used lately
 *  @returns { best, groups: [[name, items]] } */
export function sorted(groups, words, recent = () => false) {
  const scored = groups.map(([name, items, most = 5]) => [name, items.map((x) => [Math.max(fits(x, words), x.theirs ? 1 : 0) + (recent(x) ? 0.5 : 0), x]).filter(([n]) => n >= 1).sort((a, b) => b[0] - a[0]).slice(0, most)]).filter(([, list]) => list.length);
  scored.sort((a, b) => b[1][0][0] - a[1][0][0]);
  const top = scored[0]?.[1][0], best = top?.[0] >= 3 ? top[1] : null;
  return { best, groups: scored.map(([name, list]) => [name, list.map(([, x]) => x).filter((x) => x !== best)]).filter(([, list]) => list.length) };
}
/** The words with the letters that were typed set apart. */
export function lit(text, words) {
  const want = split(words).sort((a, b) => b.length - a.length), low = plain(text), out = [];
  if (!want.length || low.length !== text.length) return [text];
  let from = 0;
  for (let i = 0; i < text.length;) {
    const w = want.find((x) => low.startsWith(x, i) && (x.length > 2 || i === 0 || low[i - 1] === ' '));
    if (!w) { i++; continue; }
    out.push(text.slice(from, i), { hit: text.slice(i, i + w.length) });
    from = i += w.length;
  }
  return [...out, text.slice(from)].filter(Boolean);
}

const KEPT = 'bob.found', MOST_KEPT = 12, SETTLED_MS = 260;
/** What was opened from here last. Only pages, settings and what he can do: nothing that was written, and no name of a file. */
const kept = () => {
  try {
    const items = JSON.parse(localStorage.getItem(KEPT));
    return Array.isArray(items) ? items.filter((x) => typeof x === 'string').slice(0, MOST_KEPT) : [];
  } catch { return []; }
};
// The Tools view can prepare a draft of an action also available to run
// directly. Remember that distinction without saving any text they entered.
const DRAFT = 'draft:';
const keep = ({ text, kind }) => {
  const key = kind === 'Draft' ? DRAFT + text : text;
  try {
    localStorage.setItem(KEPT, JSON.stringify([key, ...kept().filter((x) => x !== text && x !== DRAFT + text)].slice(0, MOST_KEPT)));
  } catch { /* then it is not kept */ }
};

/**
 * @param landed puts the keyboard on what was opened, once this is out of the way
 * @param pages the pages that are there, each with the `key` that opens it  @param openSettings puts the settings in place, so that they can be searched
 * @returns a function that opens it
 */
export function finder({ pages, openSettings, go, run, ask, state = () => 'off', showKeys = () => {}, fullScreen, toggleScreen, landed = () => {} }) {
  const field = () => h('input', { type: 'text', placeholder: 'Find something, or tell me what to do', 'aria-label': 'Find something, or tell me what to do', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'hits', autocomplete: 'off', spellcheck: 'false', maxlength: '4000' });
  let box = field();
  const hits = h('div', { class: 'hits', id: 'hits', 'data-leaving': '', role: 'listbox', 'aria-label': 'What was found' }), enter = h('span', {});
  const names = new Set(pages.map((p) => p.name));
  const catalogue = commandIndex([...names]);
  const filters = scopes(names);
  const filterBar = h('div', { class: 'search-scopes', role: 'group', 'aria-label': 'Search in' },
    filters.map(({ id, name, prefix }) => h('button', {
      type: 'button', 'data-scope': id, 'aria-pressed': 'false',
      title: prefix ? name + ' · ' + prefix.trim() : 'Search everything',
      onclick: () => write(prefix + readQuery(box.value).words),
    }, name)));
  const selector = h('select', { 'aria-label': 'Search in' },
    filters.map(({ id, name }) => h('option', { value: id }, name)));
  selector.addEventListener('change', () => {
    const filter = filters.find((x) => x.id === selector.value);
    if (filter) write(filter.prefix + readQuery(box.value).words);
  });
  const compact = h('label', { class: 'search-compact' }, 'Search in', selector,
    h('small', { 'aria-hidden': 'true' }, 'Alt + ← →'));
  const hint = h('p', { class: 'search-hint', role: 'status', hidden: true });
  const sendKey = h('span', {}, h('kbd', {}, 'Ctrl Enter'), 'tell me');
  const el = h('dialog', { id: 'finder', class: 'rim', 'data-leaving': '', 'aria-label': 'Find anything' },
    h('div', { class: 'seekbox' }, icon(...ICONS.search), box, h('kbd', {}, 'Esc')), filterBar, compact, hint, hits,
    h('div', { class: 'seekfoot', 'data-leaving': '' }, h('span', { class: 'does' }, h('kbd', {}, 'Enter'), enter), h('span', {}, h('kbd', {}, '↑'), h('kbd', {}, '↓'), 'choose'), sendKey));
  document.body.append(el);

  const places = pages.map((p) => ({ icon: p.icon, text: p.title, words: p.words, kind: p.panel ? 'Opens beside' : 'Page', key: p.key, does: `Open ${p.title}`, goes: !p.panel, pick: () => go(p.name) }));
  let typedHere = '';
  const tell = (words) => ({ icon: 'send', text: `“${words}”`, kind: '', does: 'Tell me', submitted: words });
  const draft = async (text) => {
    if (!names.has('start') || await go('start') === false) return false;
    document.dispatchEvent(new CustomEvent('start-draft', { detail: { text } }));
    return true;
  };
  const shortcut = (c) => c.target
    ? { icon: c.icon, text: c.text, words: c.words, kind: 'Open', does: 'Open tool', goes: c.target !== 'tasks', pick: () => go(c.target) }
    : { icon: c.icon, text: c.text, words: c.words, kind: 'Draft', does: 'Review on Start', pick: () => draft(c.draft || c.fill || c.say) };
  const able = COMMANDS.filter((c) => !c.send && (!c.page || names.has(c.page))).map((c) => c.review ? shortcut(c)
    : { icon: c.icon, text: c.text, words: c.words, stay: !!c.fill, does: c.fill ? 'Go on typing' : 'Do it', pick: () => (c.fill ? write(c.fill) : run(c.say)) });
  const attempt = (fn, said) => Promise.resolve().then(fn).then(() => { if (said) toast(said); }, (e) => { toast(e.message); return false; });
  const forget = () => dialog({
    title: 'Forget the last hour?', text: 'This permanently removes the last hour of activity from Rewind on this PC.',
    acts: (close) => h('div', { class: 'acts' },
      h('button', { class: 'btn', onclick: () => close(false) }, 'Keep it'),
      h('button', { class: 'btn danger', onclick: () => close(true) }, 'Forget the last hour')),
    onclose: (yes) => { if (yes) attempt(() => ask('rewind', 'forget', { minutes: 60 }), 'The last hour is forgotten in Rewind.'); },
  });
  const set = (patch) => window.bobApi.invoke('settings:set', patch).then((r) => { if (r?.error) throw new Error(r.error); });
  const size = (by) => Math.max(100, Math.min(200, Math.round((ease().factor * 100 + by) / 25) * 25));
  /** What the window itself can do at once. */
  const acts = () => [
    state() === 'off' ? { icon: 'mic', text: 'Wake me', words: 'start listen on', pick: () => attempt(() => ask('start', 'wake', true)) } : { icon: 'moon', text: 'Let me rest', words: 'stop listening off sleep quiet', pick: () => attempt(() => ask('start', 'wake', false)) },
    { icon: 'keyboard', text: 'Show the keyboard shortcuts', words: 'keys hotkeys help', key: 'Ctrl+/', pick: showKeys },
    toggleScreen && { icon: 'whole', text: fullScreen() ? 'Exit full screen' : 'Full screen', words: 'fullscreen expand restore window F11', key: 'F11', pick: toggleScreen },
    { icon: 'ease', text: 'Larger text', words: 'accessibility big bigger font size zoom blind sight low vision', pick: () => attempt(() => set({ textSize: size(25) })) },
    { icon: 'ease', text: 'Smaller text', words: 'accessibility font size zoom', pick: () => attempt(() => set({ textSize: size(-25) })) },
    ease().contrast === 'high' ? { icon: 'eye', text: 'Usual contrast', words: 'accessibility high contrast off', pick: () => attempt(() => set({ contrast: 'auto' })) } : { icon: 'eye', text: 'High contrast', words: 'accessibility blind sight strong colours black white', pick: () => attempt(() => set({ contrast: 'high' })) },
    { icon: 'sun', text: 'Light look', words: 'theme bright day mode white', pick: () => attempt(() => set({ look: 'light' })) },
    { icon: 'sun', text: 'Dark look', words: 'theme night mode black', pick: () => attempt(() => set({ look: 'dark' })) },
    { icon: 'sun', text: 'The look Windows has', words: 'theme auto system light dark', pick: () => attempt(() => set({ look: 'auto' })) },
    ...easierActs(go, attempt),
    names.has('news') && { icon: 'gift', text: 'Check for updates', words: 'newer version upgrade look', pick: async () => await go('news') === false ? false : attempt(() => ask('news', 'check')) },
    names.has('rewind') && { icon: 'rewind', text: 'Forget the last hour', words: 'rewind', kind: 'In Rewind', does: 'Review deletion', pick: forget },
    names.has('files') && { icon: 'folder', text: 'Look through my files again', words: 'rebuild index search refresh', pick: () => attempt(() => ask('files', 'refresh'), 'Checking for new files.') },
  ].filter(Boolean).map((x) => ({ does: 'Do it', ...x }));
  const known = new Set(COMMANDS.map((c) => plain(c.text)));
  /** All he and the window can do; what both have stands there once. */
  const doable = () => { const mine = acts(), has = new Set(mine.map((a) => plain(a.text))); return [...mine, ...able.filter((x) => !(known.has(plain(x.text)) && has.has(plain(x.text))))]; };
  let settings = [], shown = [], at = 0, theirs = [], failed = false, lookup = 0, moved = false, timer = null, telling = null, firstUp = null, typedAt = 0;
  let loading = false, copying = false, visit = 0;
  const available = (id) => filters.some((item) => item.id === id);

  /** What one has to know of this search. It fades in and out; without words it takes no room. */
  function advise(words) {
    if (words) (hint.hidden = false), swapText(hint, words);
    else if (!hint.hidden) vanish(hint, () => { hint.hidden = true; hint.textContent = ''; }, { y: 0 });
  }
  async function copy(value) {
    if (copying) return;
    copying = true;
    const mine = lookup;
    try {
      await navigator.clipboard.writeText(value);
      if (mine === lookup) {
        advise('');
        hint.classList.remove('is-error');
        swapText(enter, 'Copied');
        aloud('Result copied.');
      }
    } catch {
      if (mine !== lookup) return;
      advise('I couldn’t copy the result. Try again, or select it below.');
      hint.classList.add('is-error');
      const result = hits.querySelector('.copy-result > span');
      if (result) window.getSelection()?.selectAllChildren(result);
    } finally { copying = false; }
  }

  /** One of theirs: it is opened itself, or the page it stands on with it in sight. */
  const own = (x) => typeof x.copy === 'string'
    ? { ...x, theirs: true, kind: x.note, does: 'Copy result', stay: true, pick: () => copy(x.copy) }
    : { ...x, theirs: true, kind: x.note, does: x.does || (x.call && x.call[1] !== 'tasks' ? 'Open it' : 'Show it'), goes: !x.call, pick: () => (x.call ? attempt(() => ask(...x.call)) : go(x.go, { find: x.find, open: x.open })) };
  function look(raw) {
    clearTimeout(timer);
    const mine = ++lookup;
    typedAt = performance.now();
    firstUp = null;
    // Personal results can open files or tasks. Only the current request may
    // supply them, even if a previous dialog searched for the same words.
    theirs = [];
    failed = false;
    const { id, words } = readQuery(raw);
    loading = false;
    const min = id === 'math' ? 1 : ['files', 'rewind'].includes(id) ? 3 : 2;
    if (words.length < min || words.length > 100 || !names.has('start') || !available(id) || ['tools', 'settings'].includes(id)) return;
    loading = true;
    timer = setTimeout(async () => {
      const groups = await ask('start', 'find', id === 'all' ? words : { scope: id, words }).catch(() => null);
      if (mine !== lookup || box.value.trim() !== raw || !el.open) return;
      loading = false;
      failed = !Array.isArray(groups);
      if (!failed) theirs = groups.map(({ name, items }) => [name, items.map(own)]);
      draw();
    }, id === 'math' ? 30 : 90);
  }

  /** The rows of the settings as they stand, with the names they have there. */
  function readSettings() {
    settings = [...document.querySelectorAll('#settings > section:not([hidden])')].flatMap((s) => {
      const part = s.querySelector('h2').textContent.trim();
      return [{ icon: 'settings', text: part, words: s.dataset.find, kind: 'Settings', does: 'Open the settings', goes: true, pick: () => go('settings', s.id) }, ...[...s.querySelectorAll('.line:not([hidden]), .stack')].flatMap((row) => {
        const text = row.querySelector('span')?.firstChild?.textContent.trim(), to = row.querySelector('input[id], select[id], textarea[id], button[id], [role=radiogroup][id], [id]:not(small)')?.id || row.id;
        return text && to && text !== part ? [{ icon: 'settings', text, words: `${row.dataset.find || ''} ${part}`, kind: `Settings, ${part}`, does: 'Open the settings', goes: true, pick: () => go('settings', to) }] : [];
      })];
    });
  }

  function write(words) {
    typedHere = '';
    box.value = words;
    moved = false;
    look(words.trim());
    draw();
    box.focus();
  }
  function choose(i) {
    if (!shown.length) {
      at = -1;
      box.removeAttribute('aria-activedescendant');
      swapText(enter, loading ? 'Searching…' : 'Keep typing');
      return;
    }
    at = (i + shown.length) % shown.length;
    const all = [...hits.querySelectorAll('.hit-line')];
    all.forEach((b, n) => b.setAttribute('aria-selected', String(n === at)));
    box.setAttribute('aria-activedescendant', `hit-${at}`);
    swapText(enter, shown[at]?.does || '');
    all[at]?.scrollIntoView({ block: 'nearest' });
  }
  const close = (after) => {
    ++visit;
    ++lookup;
    clearTimeout(timer);
    clearTimeout(telling);
    const then = () => {
      typedHere = box.value = '';
      hits.replaceChildren();
      firstUp = null;
      theirs = shown = [];
      if (after) attempt(after);
    };
    el.classList.add('going');
    leave(el, () => (el.open && el.close(), then?.()), { x: -12, y: -10, scale: 0.97 });
  };
  function pick(x, event) {
    if (!x || el.classList.contains('going')) return;
    // Only text actually entered and submitted here is a direct request.
    // Close first so the destination can show its own unsaved-work question.
    if (x.submitted) {
      const direct = event.isTrusted && typedHere === box.value && box.value.trim() === x.submitted;
      return close(() => run(x.submitted, direct));
    }
    // Close first so another dialog can protect an unfinished draft. Only
    // restore destination focus after navigation has actually succeeded.
    const perform = async () => {
      if (await x.pick() === false) return;
      if (!x.theirs && x.kind !== '') keep(x);
      if (x.goes) landed();
    };
    if (x.stay) return attempt(perform);
    close(perform);
  }
  /** What stands there before anything is typed: what was used last, a few things to do, and all pages. */
  function idle() {
    const all = [...places, ...doable(), ...settings];
    const last = kept().map((text) => {
      if (!text.startsWith(DRAFT)) return all.find((x) => x.text === text);
      const item = catalogue.all.find((c) => c.draft && c.text === text.slice(DRAFT.length));
      return item && shortcut(item);
    }).filter(Boolean).slice(0, 5);
    const rest = (list) => list.filter((x) => !last.some((y) => y.text === x.text));
    return [['Used lately', last], ['Things I can do', rest([...acts().slice(0, 1), ...able]).slice(0, 4)], ['Pages', rest(places)]];
  }
  /** What is found is another list with every letter. The box takes its height in one movement, and what is still there stays. */
  let growing = null;
  function draw() {
    if (!el.open || el.leaving || calm()) return fill();
    const was = el.offsetHeight;
    growing?.cancel();
    flow(hits, fill, { rows: () => [...hits.children], key: (x) => x.textContent, within: hits });
    const now = el.offsetHeight;
    growing = Math.abs(was - now) > 1 ? el.animate([{ height: `${was}px` }, { height: `${now}px` }], { duration: MOVE.time, easing: MOVE.curve }) : null;
  }
  function fill() {
    const raw = box.value.trim(), query = readQuery(raw), { id, words } = query;
    const before = moved && shown[at], scoped = id !== 'all';
    selector.value = id;
    for (const button of filterBar.children) {
      const active = button.dataset.scope === id;
      if (active && button.getAttribute('aria-pressed') !== 'true') button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      button.setAttribute('aria-pressed', String(active));
    }
    sendKey.classList.toggle('off', scoped); // its place stays, or what stands beside it would jump there
    hits.setAttribute('aria-busy', String(loading));
    let groups = [];
    if (scoped) {
      if (id === 'tools') {
        const matches = catalogue.find(words || '/').filter((c) => !c.target || names.has(c.target));
        groups = [['Open a tool', matches.filter((c) => c.target).map(shortcut)],
          ['Review on Start', matches.filter((c) => !c.target).map(shortcut)]];
        if (words && matches[0] && !matches[0].target) groups.reverse();
      } else if (id === 'settings') {
        groups = [['Settings', words ? rank(settings, words) : settings]];
      } else groups = [...theirs];
    } else if (!words) groups = idle();
    else {
      const last = new Set(kept()), found = sorted([['Pages', places, 4], ['Settings', settings, 5], ['Things I can do', doable(), 5], ...theirs], words, (x) => !x.theirs && last.has(x.text));
      // Once it could have been read, the first one stays the first: Enter must not do something else all of a sudden.
      if (found.best && firstUp && !sameItem(firstUp, found.best) && performance.now() - typedAt > SETTLED_MS) {
        found.groups = found.groups.map(([name, list]) => [name, list.filter((x) => !sameItem(x, firstUp))]).filter(([, list]) => list.length);
        found.groups.unshift(['Also', [found.best]]);
        found.best = firstUp;
      }
      firstUp = found.best;
      groups = [...(found.best ? [['Best match', [found.best]]] : []), ...found.groups];
      if (!groups.length && !failed && words.length >= 4 && split(words).length <= 2) {
        const suggested = catalogue.find(words).slice(0, 4).map(shortcut);
        if (suggested.length) groups.push(['Suggested tools', suggested]);
      }
      // A whole sentence is meant for him; one word is more likely the name of something.
      const said = ['Tell me', [tell(words)]];
      if (!failed) (split(words).length > 2 && !found.best || !groups.length) ? groups.unshift(said) : groups.push(said);
    }
    if (failed) groups.push(['I couldn’t search your items', [{
      icon: 'warn', text: 'Try again', kind: '', does: 'Retry search', stay: true,
      pick: () => { moved = false; look(raw); draw(); box.focus(); },
    }]]);
    groups = groups.filter(([, list]) => list.length);
    shown = groups.flatMap(([, list]) => list);
    hint.classList.toggle('is-error', failed);
    advise(!scoped || shown.length > 0 ? '' : scopedHint(query, { loading, failed, available: available(id) }));
    let n = 0;
    place(hits, groups.flatMap(([name, list], g) => [h('h3', { id: `hits-${g}` }, name), ...list.map((x) => {
      const mine = n++, kind = x.kind || (name === 'Best match' ? 'Something I can do' : ''), hidden = words && !x.theirs && x.kind !== '' && fits(x, words) === 1;
      const b = h('button', { class: x.copy ? 'hit-line copy-result' : 'hit-line', role: 'option', id: `hit-${mine}`, tabindex: '-1', onclick: (event) => pick(x,event) }, icon(...ICONS[x.icon]), h('span', {}, ...(words && x.kind !== '' && !x.copy ? lit(x.text, words) : [x.text]).map((p) => (p.hit ? h('mark', {}, p.hit) : p))),
        x.key && !words ? h('kbd', {}, x.key.replaceAll('+', ' ')) : (hidden || (kind && kind !== name.replace(/s$/, ''))) && h('small', {}, hidden ? `has to do with “${words}”` : kind));
      if (x.call?.[0] === 'files' && kind) {
        b.classList.add('file-hit');
        b.title = x.text + ' · ' + kind;
      }
      b.addEventListener('mousemove', (e) => {
        if (at !== mine && (e.movementX || e.movementY)) { moved = true; choose(mine); }
      });
      return b;
    })]));
    const same = before ? shown.findIndex((x) => sameItem(x, before)) : -1;
    choose(Math.max(0, same));
    if (same < 0) hits.scrollTop = 0;
    clearTimeout(telling);
    const count = shown.filter((x) => !x.submitted).length;
    if (words && shown.length) telling = setTimeout(() => el.open && aloud(failed ? 'I couldn’t search your items. Choose Try again to retry.' :
      !count ? 'Nothing found. Enter tells me the words.' : `${count} found. ${shown[0].text}`), 700);
  }

  // Distinct files with identical display names and a page with the same
  // name are different destinations. A late lookup cannot swap their IDs.
  function sameItem(a, b) {
    return a.text === b.text && a.icon === b.icon && a.kind === b.kind && a.theirs === b.theirs &&
      a.go === b.go && a.open === b.open && a.submitted === b.submitted && JSON.stringify(a.call) === JSON.stringify(b.call);
  }

  el.addEventListener('input', (e) => {
    if (e.target !== box) return;
    typedHere = e.isTrusted ? box.value : '';
    moved = false;
    look(box.value.trim());
    draw();
  });
  el.addEventListener('keydown', (e) => {
    if (e.isComposing || e.target !== box) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], page = { PageDown: 6, PageUp: -6 }[e.key];
    if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const current = readQuery(box.value), i = filters.findIndex((x) => x.id === current.id);
      const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + filters.length) % filters.length;
      write(filters[next].prefix + current.words);
    }
    else if (step) (moved = true), choose(at + step);
    else if (page) (moved = true), choose(Math.max(0, Math.min(shown.length - 1, at + page)));
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      if (readQuery(box.value).id === 'all' && box.value.trim()) pick(tell(box.value.trim()), e);
    }
    else if (e.key === 'Enter') pick(shown[at], e);
    else return;
    e.preventDefault();
  });
  el.addEventListener('cancel', (e) => (e.preventDefault(), close()));
  window.bobApi.on('account-changed', () => {
    ++lookup;
    ++visit;
    clearTimeout(timer);
    clearTimeout(telling);
    el.leaving = null;
    if (el.open) el.close();
    el.classList.remove('going');
    // A field the user already emptied can still reveal the last query on
    // native Undo. Retire its editing history along with the account.
    const replacement = field();
    box.replaceWith(replacement);
    box = replacement;
    typedHere = hint.textContent = '';
    hits.replaceChildren();
    firstUp = null;
    theirs = shown = [];
  });
  el.addEventListener('click', (e) => e.target === el && close()); // beside it
  /** @param words to begin with, when they come from a search that found nothing */
  return async (words = '') => {
    if (el.open && !el.leaving) return close();
    const mine = ++visit;
    typedHere = '';
    box.value = words;
    moved = false;
    look(words.trim());
    draw();
    el.leaving = null; // it may be on its way out
    el.classList.remove('going');
    if (!el.open) el.showModal();
    arrive(el, { x: -12, y: -10, scale: 0.97, time: 180 });
    box.focus();
    await openSettings().catch(() => {});
    if (mine !== visit || !el.open || el.classList.contains('going')) return;
    readSettings();
    draw();
  };
}
