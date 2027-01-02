// "How I write for you" on the Writing page: level, dialect and tone for good, each with an example that changes under the
// pointer, a text of their own to try them on, and the programs that have a choice of their own. Nothing here costs
// anything or leaves this PC; see main/manner-page.js.
import { mannerOpen, mannerPills, dialect, tongueOf } from '../manner-pick.js';
import { differs } from '../differs.js';

const FIRST = 'en', WAIT_MS = 300;

/** @param ask (name, data) => what its part in the main process says  @returns { els: [sections], set(manner) } */
export function mannerPart({ ui, ask }) {
  const { h, section, card, note, field, area, select, button, letter, link, flow } = ui;
  let now = null, seen = 0;
  const change = (data, name = 'manner-set') => ask(name, data).then(set);

  // --- for everything ---------------------------------------------------------------------------------------------
  const sample = h('p', { class: 'wm-sample' }), paper = h('div', { class: 'wm-paper' }, h('small', {}, 'For example'), sample);
  const pick = mannerOpen({ only: ['level'], pick: (choice) => change({ choice }), look: (level) => show(level) }), tone = mannerOpen({ only: ['style'], styles: ['tone'], pick: (choice) => change({ choice }) });
  const tongues = new Map(), rows = h('div', { class: 'wm-tongues mp' }), others = h('div', { class: 'wm-others' });
  const added = new Set([FIRST]);
  /** The example of the level that the pointer is on. An answer that comes late does not put back an older one. */
  async function show(level) {
    const mine = ++seen;
    const got = await ask('manner-sample', { level: level ?? undefined, dialect: now.always.dialects[FIRST] }).catch(() => null);
    if (got && mine === seen) words(got.text);
  }
  function words(text) {
    if (sample.textContent === text) return;
    const parts = differs(sample.textContent, text).is;
    sample.replaceChildren(...parts.map(([s, fresh]) => (fresh && sample.textContent ? h('span', { class: 'wm-new' }, s) : s)));
  }
  function tongue(key) {
    if (!tongues.has(key)) tongues.set(key, dialect((v) => change({ choice: { dialect: v }, tongue: key }), { named: tongueOf(key) }));
    return tongues.get(key);
  }

  // --- a text of their own ----------------------------------------------------------------------------------------
  const own = area({ rows: 3, maxLength: 6000, placeholder: 'Paste or write a few sentences.', autocomplete: 'off', spellcheck: false });
  const reading = h('p', { class: 'wm-reads', 'aria-live': 'polite' }), other = h('div', { class: 'wm-other', hidden: true });
  let timer = 0, turn = 0;
  async function taste() {
    const mine = ++turn, text = own.value, d = now.always.dialects;
    let got = null;
    if (text.trim()) {
      got = await ask('manner-taste', { text, dialect: d[FIRST] }).catch(() => null);
      if (got && got.tongue !== FIRST && d[got.tongue]) got = await ask('manner-taste', { text, dialect: d[got.tongue] }).catch(() => null);
    }
    if (mine !== turn) return;
    pick.set({ offers: now.offers, choice: now.always, measured: got?.measured });
    const grade = got?.measured?.grade, said = !got ? '' : [Number.isFinite(grade) ? `It reads at about grade ${Math.max(1, Math.round(grade))}` : got.measured ? '' : 'I need a little more text to tell its level', ...got.notes].filter(Boolean).join('. ');
    reading.textContent = said && `${said}.`;
    other.hidden = !got?.changed;
    if (got?.changed) other.replaceChildren(h('small', {}, now.offers.dialects.find((x) => x.key === d[got.tongue]).name), h('p', {}, ...differs(got.was, got.text).is.map(([s, fresh]) => (fresh ? h('ins', {}, s) : s))));
  }
  own.addEventListener('input', () => (clearTimeout(timer), (timer = setTimeout(taste, WAIT_MS))));
  const mine = field('Try it on a text of yours', own, 'I measure it on this PC and change the dialect at once. Level and tone come when you select a text and say “rewrite this”; that asks OpenAI once.');

  // --- for one program --------------------------------------------------------------------------------------------
  const list = h('div', { class: 'card' }), known = h('div', { class: 'wm-add' }), fresh = new Map(), lines = new Map();
  function line(key, name) {
    if (lines.has(key)) return lines.get(key);
    const pills = mannerPills({ styles: ['tone'], pick: (choice) => change({ choice, app: key }), change: (fn) => (flow ? flow(list, fn) : fn()) });
    const gone = button('Remove', () => { fresh.delete(key); return lines.get(key).kept ? change({ app: key }, 'manner-drop') : set(now); });
    gone.setAttribute('aria-label', `Remove: ${name}`);
    const el = h('div', { class: 'wm-program', role: 'group', 'aria-label': name }, h('span', { class: 'mark' }, letter(name)), h('b', {}, name), pills.row, gone, pills.sheet), it = { el, pills };
    lines.set(key, it);
    return it;
  }
  const programs = section('In these programs', { text: 'What you choose here goes before the above.' }, list, known);

  function set(next) {
    for (const s of [here, programs]) s.hidden = !next;
    if (!next) return;
    now = next;
    const { always, offers } = now;
    pick.set({ offers, choice: always, measured: null });
    tone.set({ offers, choice: always });
    for (const k of Object.keys(always.dialects)) added.add(k);
    const all = [...new Set(offers.dialects.map((d) => d.tongue))], shown = all.filter((k) => added.has(k));
    rows.replaceChildren(...shown.map((k) => { const it = tongue(k); it.set({ dialects: offers.dialects, value: always.dialects[k], tongue: k }); return it.el; }));
    const more = all.filter((k) => !added.has(k));
    others.hidden = !more.length;
    others.replaceChildren(h('span', {}, 'You write in another language too?'), ...more.map((k) => h('button', { class: 'mp-more', type: 'button', onclick: () => { added.add(k); set(now); tongue(k).el.querySelector('button')?.focus(); } }, tongueOf(k))));
    words(now.sample);
    if (own.value.trim()) taste();
    const kept = new Map(now.programs.map((p) => [p.key, p]));
    for (const k of kept.keys()) fresh.delete(k);
    const there = [...now.programs, ...[...fresh].map(([key, name]) => ({ key, name, choice: {} }))];
    for (const p of there) {
      const it = line(p.key, p.name);
      it.kept = kept.has(p.key);
      it.pills.set({ offers, choice: p.choice });
    }
    for (const k of [...lines.keys()]) if (!there.some((p) => p.key === k)) lines.delete(k);
    const els = there.map((p) => lines.get(p.key).el);
    if (els.length !== list.children.length || els.some((x, i) => x !== list.children[i])) list.replaceChildren(...els);
    list.hidden = !els.length;
    const free = now.known.filter((k) => !fresh.has(k.key));
    known.hidden = !free.length;
    known.replaceChildren(select('Choose for a program', [['', 'Choose for a program…'], ...free.map((k) => [k.key, k.name])], '', (key) => {
      if (!key) return;
      fresh.set(key, free.find((k) => k.key === key).name);
      set(now);
      lines.get(key).pills.row.querySelector('button').focus();
    }));
    asks.hidden = !now.no.length;
    asks.replaceChildren(...(now.no.length ? [note(`I no longer ask whether ${now.no.join(', ')} should stay.`, 'wait', link('You may ask again', () => change({}, 'manner-offer')))] : []));
  }
  const asks = h('div', {});
  const here = section('How I write for you', { text: 'For all that I write, rewrite and type for you. What you say for one text goes before it.' },
    h('div', { class: 'card wm-card' }, paper, pick.el, h('div', { class: 'wm-langs' }, rows, others), tone.el), asks, h('div', { class: 'wm-own' }, mine, reading, other));
  return { els: [here, programs], set };
}
