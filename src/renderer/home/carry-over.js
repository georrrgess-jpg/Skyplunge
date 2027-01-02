// "Carry over": what a paper, a mail or a window says goes into a sheet, a form or a calendar. First from what and into what,
// then one card with every value and the place it was found in, then a whole folder of the same, with those that wait for a
// look put together by their reason, and the ways he remembers. The work is done in main/parts/carry-over.js; a value and
// the box to put it right in are the ones of the bar (../carry-card.js). No path of a file is known here.
import { ICONS } from '../icons.js';
import { fixed, listed, many, notesOf, titled, valueBox } from '../carry-card.js';
import { arrive, flow as move, place, pop, rectOf, scene, shared, swapText } from '../motion.js';
import { lend } from './ground.js';

const LATE_MS = 700; // what is there sooner needs no word about waiting
const LONG = 32; // letters: a value up to that stands on one line in a table, a longer one is broken between its words
const SEEN = 6, TICKS = 10; // so many quotes go to their boxes, and so many ticks come one after the other
const MARKS = { in: ['check', 'is in'], there: ['copy', 'was there already'], look: ['clock', 'waits for you'], failed: ['warn', 'could not be read'] };
const text = (el, words) => { if (el.textContent !== words) el.textContent = words; };
const rowOf = (at) => (typeof at === 'number' || /^\d+$/.test(at) ? `row ${at}` : String(at || ''));

export async function mount(el, { call, on, ui }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data = {}) => call(name, { id, data }), sign = (name) => icon(...ICONS[name]);
  const after = []; // what begins once the page stands
  let back = '', state = await ask('view'), left = false, open = null, held = null, late = null, waiting = false, opened = '', going = null;
  const line = h('div', { class: 'cv-line', role: 'status' }), front = h('div', { class: 'cv-now' }), below = h('div', { class: 'cv-below' });
  el.classList.add('cv');

  // --- how one state becomes the next: what goes fades where it stood, what stays moves, the card keeps its ground and only
  // its height changes. All of it is one movement, so that nothing inside begins one of its own meanwhile.
  let moving = false;
  const isCard = (x) => x.parentElement === front && x.classList.contains('card');
  const parts = () => [line, ...line.children, front, ...front.querySelectorAll(':scope > *, :scope > .card > *, .cv-title > *, .cv-table tbody > tr, .cc-notes > *, .cv-rest > *, .cv-acts > *, .acts > *, .cv-last > li'),
    below, ...below.querySelectorAll(':scope > *, .cv-groups, .cv-group, .cv-group > *, .cv-group [role="listitem"], .cv-last > li')].filter((x) => !x.closest('.parting'));
  const called = new WeakMap(), nameOf = (x) => { if (!called.has(x)) called.set(x, like(x)); return called.get(x); }; // what stays is the same, also when its words change
  const like = (x) => (isCard(x) ? 'card' : !front.contains(x) ? x : isCard(x.parentElement) && /^(?:cv-title|cv-acts|acts)$/.test(x.className) ? x.className.replace('cv-acts', 'acts') : /^(?:H2|BUTTON)$/.test(x.tagName) ? `${x.className} ${x.textContent}` : x);
  const lending = () => { for (const x of front.children) if (isCard(x)) lend(x); };
  function flow(box, change, all) {
    if (moving) return change();
    if (!all) return move(box, change);
    lending();
    return move(box, () => { moving = true; try { change(); } finally { moving = false; lending(); } }, { rows: parts, key: nameOf, many: 24 });
  }
  const say = (words, tone = 'tip') => {
    if (words || line.firstElementChild) flow(el, () => line.replaceChildren(words ? note(words, tone) : ''), true);
    if (words) ui.tell(words, tone === 'bad');
  };
  /** What is new. While somebody types in a box it waits, so that nothing moves under their hands. */
  function take(next) {
    if (left || !next) return;
    if (open) return void (held = next);
    // Taken back: what came of it stands on the card, in place of the general words.
    if (next.stage !== 'done' || next.fresh) back = '';
    else if (next.said) back = next.said, next = { ...next, back };
    let over = false;
    const same = JSON.stringify({ ...next, said: '' }) === JSON.stringify({ ...state, said: '' });
    if (!next.said && (next.stage !== state.stage || next.batch?.running !== state.batch?.running)) over = true; // what the line says was about what is over
    state = next;
    if (!same || over) flow(el, () => { if (over) line.replaceChildren(); if (!same) draw(); }, true);
    for (const then of after.splice(0)) then();
    if (next.said && !next.back && !(next.stage === 'trouble' && !same)) say(next.said); // what went wrong stands on the page itself
  }
  /** A press: whatever it began is shown by take(). The same one twice counts once. */
  async function work(name, data, press) {
    if (going === name) return;
    going = name;
    say('');
    try { take(await (press ? ui.busy(press, () => ask(name, data)) : ask(name, data))); } catch (e) { if (!left) say(e.message, 'bad'); } finally { if (going === name) going = null; }
  }

  // --- from what, into what ------------------------------------------------------------------------------------------------
  const picked = { from: { kind: 'front' }, into: { kind: '' } };
  const FROM = [['front', 'window', 'The window I had open', 'The last one before this'], ['file', 'page', 'A file', 'PDF, scan, photo, mail, Word or Excel'], ['say', 'writing', 'Something else', 'Say or type what it is', 'the invoice from Harbour Print']];
  const INTO = [['front', 'window', 'The window I had open', 'A form or a sheet in it'], ['calendar', 'calendar', 'My calendar', 'As new appointments'], ['file', 'table', 'A file', 'An Excel or CSV sheet, or a Word document with blanks'], ['say', 'writing', 'By its name', 'A sheet, a list or a task list', 'expenses']];
  function side(key, title, choices) {
    const what = key === 'from' ? 'source' : 'target', rows = h('div', { class: 'cv-picks', role: 'group', 'aria-label': title }), wrong = h('p', { class: 'cv-wrong', hidden: true });
    const box = h('section', { class: 'cv-side' }, h('h2', {}, title), rows, wrong);
    const pick = (next, focus) => { Object.assign(picked, { [key]: next }); show(focus); };
    async function press(kind) {
      box.wrong('');
      if (kind !== 'file') return pick({ kind, words: kind === 'say' ? picked[key].words || '' : '' }, kind);
      const got = await ask('choose', { what }).catch((e) => void box.wrong(e.message));
      if (got && !left) pick({ kind, ref: got.ref, name: got.name }, kind);
    }
    function show(focus) {
      const at = picked[key], all = at.kind === 'way' ? [['way', 'carry', at.name, `The way “${at.way}”`], ...choices] : choices;
      rows.replaceChildren(...all.map(([kind, art, name, about, example]) => {
        const on = at.kind === kind, words = kind === 'file' && on ? at.name : name;
        const b = h('button', { class: 'cv-pick', type: 'button', 'aria-pressed': String(on), 'data-kind': kind, onclick: () => press(kind) }, h('span', { class: 'mark' }, sign(art)), h('span', { class: 'grow' }, h('b', { dir: 'auto' }, words), h('small', {}, kind === 'file' && on ? 'Press to choose another one' : about)), h('i', { class: 'cv-dot', 'aria-hidden': 'true' }, sign('check')));
        if (!on || kind !== 'say') return b;
        const input = ui.input({ value: at.words, placeholder: example, maxLength: 120, 'aria-label': `${title}: ${name}`, oninput: (e) => { at.words = e.target.value; box.wrong(''); }, onkeydown: (e) => e.key === 'Enter' && begin() });
        return h('div', { class: 'cv-say' }, b, input);
      }));
      if (focus) (rows.querySelector('.cv-say input') || rows.querySelector(`[data-kind="${focus}"]`))?.focus({ preventScroll: true });
    }
    box.wrong = (words) => { wrong.hidden = !words; wrong.replaceChildren(...(words ? [sign('warn'), words] : [])); if (words) ui.tell(words, true), arrive(wrong, { y: 0 }); };
    box.show = show;
    show();
    return box;
  }
  const from = side('from', 'From', FROM), into = side('into', 'Into', INTO), start = button('Show me what goes where', () => begin(), 'flow');
  const sent = ({ kind, ref, words, id: way }) => ({ front: { front: true }, file: { ref }, calendar: { say: 'my calendar' }, say: { say: words }, way: { way } })[kind];
  function begin() {
    const [a, b] = [picked.from, picked.into];
    if (a.kind === 'say' && !a.words.trim()) return from.wrong('Type what it is, such as “the invoice from Harbour Print”.');
    if (!b.kind) return into.wrong('Choose where it goes.');
    if (b.kind === 'say' && !b.words.trim()) return into.wrong('Type its name, such as “expenses”.');
    if (a.kind === 'front' && b.kind === 'front') return into.wrong('It can’t go where it comes from. Choose something else on one side.');
    return work('begin', { from: sent(a), to: sent(b) }, start);
  }
  const use = (a, b) => { Object.assign(picked, { from: a, into: b }); from.show(); into.show(); from.wrong(''); into.wrong(''); front.scrollIntoView({ block: 'nearest' }); start.focus({ preventScroll: true }); for (const s of [from, into]) arrive(s.querySelector('[aria-pressed="true"]'), { y: 4 }); };
  const first = h('section', { class: 'card k-free cv-first', 'aria-label': 'From what, into what' }, h('div', { class: 'cv-pair' }, from, h('span', { class: 'cv-to', 'aria-hidden': 'true' }, sign('next')), into),
    h('div', { class: 'cv-foot' }, note('Nothing is written before you have seen it and said yes.', 'safe'), start));
  const examples = ui.section('For example', { text: 'You can say these to me as well, wherever you are.' }, h('div', { class: 'says' },
    ui.say(sign('page'), 'Put this invoice into my expenses', () => use({ kind: 'front' }, { kind: 'say', words: 'my expenses' })),
    ui.say(sign('calendar'), 'Put these dates in my calendar', () => use({ kind: 'front' }, { kind: 'calendar' })),
    ui.say(sign('paperwork'), 'Fill in this form from the letter', () => use({ kind: 'say', words: 'the letter' }, { kind: 'front' }))));

  // --- which one is meant ----------------------------------------------------------------------------------------------------
  const which = ({ what, options }) => h('section', { class: 'card k-free cv-which', 'aria-label': 'Which one' }, heading(what === 'source' ? 'Which one shall I take it from?' : 'Which one shall it go into?', 'I found more than one that fits.'),
    h('div', { class: 'cv-options' }, ...options.map((o) => h('button', { class: 'cv-pick', type: 'button', onclick: (e) => work('pick', { id: o.id }, e.currentTarget) }, h('span', { class: 'mark' }, sign(what === 'source' ? 'page' : 'table')), h('span', { class: 'grow' }, h('b', { dir: 'auto' }, o.name)), h('i', { class: 'cv-go', 'aria-hidden': 'true' }, sign('next'))))),
    ui.acts({ away: button('Never mind', () => work('close'), 'quiet') }));
  const heading = (title, sub) => h('header', { class: 'cv-title' }, h('h2', { tabindex: '-1' }, ...[title].flat()), sub && h('p', {}, sub));

  // --- one card: every value with its place in the source ----------------------------------------------------------------------
  /** @param to { change(change) => what is wrong or '', foot(card) => the buttons below it }  @returns { el, set(card, view) } */
  function sheet(to, { small = false } = {}) {
    const title = h('h2', { tabindex: '-1', class: 'cv-name' }), sub = h('p', {}), told = h('div', { class: 'cc-notes' }), body = h('tbody', { role: 'rowgroup' }), head = h('thead', { role: 'rowgroup' }), table = h('table', { role: 'table' }, head, body), wide = h('div', { class: 'cv-table' }, table), rest = h('p', { class: 'cv-rest' }), foot = h('div', { class: 'cv-acts' });
    // Between two halves of a list that can be long: what is to be looked at is found with one press, one after the other.
    const jump = h('button', { class: 'cc-link cv-look', type: 'button', title: 'Go there', onclick: () => next_() });
    const lines = h('div', { class: 'cv-lines' }), box = h('section', { class: small ? 'cv-sheet cv-inner' : 'card k-free cv-sheet' }, h('header', { class: 'cv-title' }, title, sub), told, wide, rest, lines, foot), kept = new Map(), marks = new Map(), above = new Set();
    let card = null, kind = '', at = -1;
    const host = {
      changed: () => { rove(); footing(); },
      still: () => card.stage !== 'ready', // what is in is put right in the sheet itself, or with Undo
      opens(b) { if (open && open !== b) open.keep(false); open = b; footing(); return true; },
      closes() { open = null; footing(); const next = held; held = null; if (next) queueMicrotask(() => take(next)); },
      send: async (change) => { try { return await to.change(change) || ''; } catch (e) { return e.message; } },
    };
    box.addEventListener('input', () => footing());
    // The button that carries it over keeps what is typed first. Only a second press means the card as it stands then.
    foot.addEventListener('pointerdown', (e) => { if (open?.typed && e.target.closest('.cv-yes')) e.preventDefault(); });
    foot.addEventListener('click', (e) => { if (open?.typed && e.target.closest('.cv-yes')) e.stopPropagation(), open.keep(false); }, true);
    const footing = () => { const b = foot.querySelector('.cv-yes'); if (b) text(b, open?.typed ? 'Keep it' : b.dataset.yes); };

    /** One stop for Tab in a table of many rows; the arrow keys go through it. */
    const all = () => [...body.querySelectorAll('button, input')];
    function rove(at) {
      if (kind !== 'many') return;
      const have = all(), here = at || have.find((b) => b === document.activeElement) || have.find((b) => b.tabIndex === 0 && b.dataset.here) || have[0];
      for (const b of have) b.tabIndex = b === here ? 0 : -1, b === here ? (b.dataset.here = '1') : delete b.dataset.here;
    }
    body.addEventListener('focusin', (e) => rove(e.target));
    body.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const cell = e.target.closest('td, th'), tr = cell?.parentElement, step = { ArrowDown: 1, ArrowUp: -1 }[e.key], over = { ArrowRight: 1, ArrowLeft: -1 }[e.key], first_ = (box) => box?.querySelector('button, input');
      if (!step && !over) return;
      let to_ = null;
      if (over) { const have = [...tr.querySelectorAll('button, input')]; to_ = have[have.indexOf(e.target) + over]; }
      else {
        const inside = [...cell.querySelectorAll('button, input')], nth = [...tr.children].indexOf(cell);
        for (let next = tr; !to_ && (next = step > 0 ? next.nextElementSibling : next.previousElementSibling);) to_ = first_(next.children[nth]);
        if (inside.length > 1 && kind !== 'many') to_ = inside[inside.indexOf(e.target) + step] || to_;
      }
      if (!to_) return;
      e.preventDefault();
      to_.focus();
      to_.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });

    function valueOf(row, cell) {
      const key = `${row.id}|${cell.key}`;
      if (!kept.has(key)) kept.set(key, { val: valueBox(cell, row.id, host) });
      else kept.get(key).val.set(cell);
      return kept.get(key);
    }
    const astray = (cell) => /did not arrive/.test(cell.why); // what they have agreed to is no doubt any more once it is in
    /** How a value stands: a dot when it is sure, a sign when it is to be looked at, a tick once it was read back. */
    const state_ = (cell, row) => (!row.on || card.gone ? 'none' : cell.state === 'doubt' && (!['done', 'trouble'].includes(card.stage) || astray(cell)) ? 'doubt' : !cell.show || card.stage === 'trouble' ? 'none' : card.stage === 'done' ? 'done' : card.stage === 'writing' ? 'goes' : 'sure');
    function mark(m, how, ticks) {
      if (m.dataset.how === how) return;
      const was = m.dataset.how;
      m.dataset.how = how;
      m.replaceChildren(...(how === 'done' ? [sign('check')] : how === 'doubt' ? [sign('warn')] : []));
      if (how === 'done' && was) pop(m.firstChild, { delay: Math.min(ticks.n++, TICKS) * 25 });
    }
    const why = (s) => ({ doubt: '', none: '', done: 'It is in.', goes: 'It is on its way.', sure: 'Sure.' })[s];

    function single(row, ticks) {
      const lineOf = (cell) => {
        const k = valueOf(row, cell);
        if (!k.tr) {
          k.mark = h('i', { class: 'cv-mark', 'aria-hidden': 'true' });
          k.label = h('span', {});
          k.told = h('span', { class: 'only-read' });
          k.quote = h('q', { dir: 'auto' });
          k.where = h('small', {});
          k.tr = h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, k.mark, k.label), h('td', { role: 'cell' }, k.val.el), h('td', { role: 'cell', class: 'cv-source' }, k.quote, k.where, k.told));
        }
        const how = state_(cell, row);
        k.tr.dataset.state = how;
        mark(k.mark, how, ticks);
        text(k.label, cell.label);
        text(k.quote, cell.quote);
        k.quote.hidden = !cell.quote;
        text(k.where, cell.where || (cell.quote || !cell.show ? '' : { you: 'You set it', habit: 'From your earlier rows', way: 'As you did it before', model: 'Read by OpenAI' }[cell.by] || ''));
        text(k.told, why(how));
        return k.tr;
      };
      const cells = row.cells.filter((c) => !fixed(c)), doubts = cells.filter((c) => above.has(c.key) || (row.on && c.state === 'doubt' && above.add(c.key))), filled = cells.filter((c) => !doubts.includes(c) && (c.show || c.options.length)), empty = cells.filter((c) => !doubts.includes(c) && !filled.includes(c));
      const yours = row.cells.filter((c) => c.state === 'yours').map((c) => c.label), own = row.cells.filter((c) => fixed(c) && c.state !== 'yours').map((c) => c.label);
      place(rest, [yours.length && h('span', {}, h('b', {}, 'Yours to fill in: '), `${listed(yours)}.`), own.length && h('span', {}, h('b', {}, `Left to ${card.to}: `), `${listed(own)}.`)].filter(Boolean));
      return [...doubts, ...filled, ...empty].map(lineOf);
    }
    function several(card, ticks) {
      const names = new Map(card.rows.flatMap((r) => r.cells).filter((c) => !fixed(c)).map((c) => [c.key, c.label]));
      place(rest, []);
      const cols = JSON.stringify([...names]);
      if (head.dataset.cols !== cols) head.dataset.cols = cols, head.replaceChildren(h('tr', { role: 'row' }, h('th', { scope: 'col', role: 'columnheader', class: 'cv-tick' }, h('span', { class: 'only-read' }, 'Goes along')), ...[...names.values()].map((n) => h('th', { scope: 'col', role: 'columnheader' }, n))));
      return card.rows.map((row) => {
        if (!marks.has(row.id)) {
          const tick = h('input', { type: 'checkbox', onchange: async () => { const no = await host.send({ act: 'row', id: row.id, on: tick.checked }); const r = card_().rows.find((x) => x.id === row.id); if (r) tick.checked = r.on; if (no) say(no); } });
          marks.set(row.id, { tick, mark: h('i', { class: 'cv-mark', 'aria-hidden': 'true' }), told: h('small', { class: 'cv-rownote' }), tr: h('tr', { role: 'row' }) });
        }
        const m = marks.get(row.id), ended = ['done', 'writing'].includes(card.stage), how = ended && row.on && !card.gone ? (card.stage === 'done' ? 'done' : 'goes') : '';
        m.tick.checked = row.on;
        m.tick.setAttribute('aria-label', `${row.name}${how === 'done' ? ', is in' : ''}`);
        m.tick.hidden = ended;
        m.mark.hidden = !ended;
        mark(m.mark, how, ticks);
        text(m.told, row.notes.map((n) => n.text).join(' '));
        m.tr.toggleAttribute('data-off', !row.on);
        const cells = [...names.keys()].map((key) => {
          const cell = row.cells.find((c) => c.key === key);
          m[key] ||= h('td', { role: 'cell' });
          if (m[key].dataset.name !== names.get(key)) m[key].dataset.name = names.get(key);
          m[key].toggleAttribute('data-long', (cell?.show.length || 0) > LONG || !!cell?.options.length || !!cell?.why);
          if (cell) { const k = valueOf(row, cell); m[key].dataset.state = state_(cell, row); m[key].title = [cell.where, cell.quote && `“${cell.quote}”`].filter(Boolean).join(', '); if (k.val.el.parentElement !== m[key]) m[key].append(k.val.el); }
          return m[key];
        });
        m.first ||= h('td', { role: 'cell', class: 'cv-tick' }, h('label', {}, m.tick, m.mark));
        if (cells[0] && m.told.parentElement !== cells[0]) cells[0].append(m.told);
        place(m.tr, [m.first, ...cells]);
        return m.tr;
      });
    }
    const card_ = () => card;
    function next_() {
      const all = [...body.querySelectorAll('td[data-state="doubt"], tr[data-state="doubt"]')], here = all[(at = (at + 1) % (all.length || 1))];
      if (!here) return;
      here.scrollIntoView({ block: 'center', inline: 'nearest' });
      here.querySelector('.cc-val button')?.focus({ preventScroll: true });
    }
    /** Which side has more columns than can be seen. */
    const sides = () => { wide.toggleAttribute('data-before', wide.scrollLeft > 2); wide.toggleAttribute('data-after', wide.scrollWidth - wide.clientWidth - wide.scrollLeft > 2); };
    wide.addEventListener('scroll', sides, { passive: true });
    new ResizeObserver(sides).observe(wide);

    async function shown(press) {
      if (lines.childElementCount) return place(lines, []), press.setAttribute('aria-expanded', 'false');
      const got = await ask('lines').catch((e) => void say(e.message, 'bad'));
      if (!got || left) return;
      press.setAttribute('aria-expanded', 'true');
      place(lines, [h('div', { class: 'cv-sent' }, h('p', {}, 'These lines went to OpenAI, and nothing else of it:'), h('ul', {}, ...got.map((l) => h('li', { dir: 'auto' }, l.text))))]);
      arrive(lines.firstChild, { y: 4 });
    }
    function set(next, view = {}) {
      const fresh = card?.id !== next.id, ticks = { n: 0 };
      card = next;
      if (fresh) kept.clear(), marks.clear(), above.clear(), at = -1, place(lines, []);
      box.toggleAttribute('data-gone', !!next.gone);
      const now = next.rows.length > 1 ? 'many' : 'one';
      if (kind !== now) kind = now, box.dataset.kind = now, (now === 'one' && (delete head.dataset.cols, head.replaceChildren(h('tr', { role: 'row' }, ...[['Field'], ['Goes in'], ['Found here']].map(([n]) => h('th', { scope: 'col', role: 'columnheader' }, n))))));
      if (title.dataset.of !== next.title) title.dataset.of = next.title, title.replaceChildren(...titled(next));
      const { sure, doubt } = next.counts, open_ = next.stage === 'ready', sum = view.step || (next.stage === 'reading' ? 'Reading' : next.stage === 'writing' ? 'Putting it in' : open_ && sure > 0 ? `${sure} sure` : '');
      const link = next.asked.lines > 0 && (sub.querySelector('.cc-link') || h('button', { class: 'cc-link', type: 'button', 'aria-expanded': 'false', onclick: (e) => shown(e.currentTarget) }));
      if (link) text(link, `${many(next.asked.lines, 'line')} went to OpenAI`);
      const look = open_ && doubt > 0 && `${doubt} to look at`, far = look && now === 'many', words = [next.place, far ? sum : [sum, look].filter(Boolean).join(', '), next.short, next.note].filter(Boolean).map((w, i) => (i ? w : w[0].toUpperCase() + w.slice(1)));
      if (far) text(jump, look);
      const line_ = [...words, far && jump, link].filter(Boolean), of = JSON.stringify([words, !!far, !!link]);
      if (sub.dataset.of !== of) {
        const all = line_.flatMap((w, i) => [...(i ? [' · '] : []), w]);
        sub.dataset.of = of;
        if (fresh || sub.contains(document.activeElement)) place(sub, all.map((w) => (typeof w === 'string' ? document.createTextNode(w) : w))); // the keyboard stays where it is
        else swapText(sub, all);
      }
      const says = now === 'one' ? next.rows[0].notes : [];
      if (told.dataset.of !== JSON.stringify(says)) told.dataset.of = JSON.stringify(says), place(told, notesOf(says));
      const rows = () => place(body, now === 'one' ? single(next.rows[0], ticks) : several(next, ticks));
      fresh || !box.isConnected ? rows() : flow(body, rows);
      wide.toggleAttribute('data-busy', ['reading', 'writing'].includes(next.stage));
      // While it is written there is less to press. The card keeps its height, so that nothing below it moves twice.
      foot.style.minHeight = next.stage === 'writing' && foot.offsetHeight ? foot.style.minHeight || `${foot.offsetHeight}px` : '';
      const buttons = to.foot(next, view), sig = JSON.stringify([next.stage, next.yes, next.others, next.rows.map((r) => [r.at, r.on, r.cells.filter((c) => c.state === 'doubt').length]), view.fresh, back, view.asking, view.trouble, view.stuck]);
      if (foot.dataset.of !== sig) foot.dataset.of = sig, keepFocus(foot, () => foot.replaceChildren(...[buttons].flat().filter(Boolean)), title);
      for (const x of [sub, told, rest, lines, foot]) x.hidden = !x.childNodes.length;
      rove();
      sides();
      if (fresh && next.stage === 'ready') pending = fly;
    }
    let pending = null;
    /** Once, when they have just been found: each value comes from its quote into its box. The quote itself comes with its line, so nothing of it is shown before that. */
    function fly() {
      if (kind !== 'one') return;
      const area = [...body.children].filter((tr) => { const r = tr.getBoundingClientRect(), q = tr.querySelector('q'); return q && !q.hidden && r.top >= 0 && r.bottom <= innerHeight; }).slice(0, SEEN);
      area.forEach((tr, i) => { const show = tr.querySelector('.cc-show'); if (show) shared({ rect: rectOf(tr.querySelector('q')) }, show, { delay: i * 25 }); });
    }
    return { el: box, set, title, land: () => { const f = pending; pending = null; f?.(); } };
  }
  /** Buttons that are made anew keep the keyboard, when there is one of the same name. */
  function keepFocus(box, change, or) {
    const at = box.contains(document.activeElement) && document.activeElement.textContent;
    change();
    if (at) ([...box.querySelectorAll('button')].find((b) => b.textContent === at) || (or ? null : box.querySelector('button')) || or)?.focus({ preventScroll: true });
  }

  const others = (card, go) => card.others.map((o) => button(o.text, (e) => go({ act: o.act, ...(o.id && { id: o.id }), ...(o.at !== undefined && { at: o.at }) }, e.currentTarget)));
  const main = sheet({
    change: async (change) => { const next = await ask('change', { change }); take({ ...next, said: '' }); return next.said || ''; }, // said below the box itself
    foot(card, view) {
      if (card.stage === 'reading') return ui.acts({ away: button('Stop', () => work('stop'), 'quiet') });
      if (card.stage === 'writing') return note(`I’m putting it into ${card.to} and reading it back.`, 'wait');
      if (card.stage === 'ready') {
        const yes = button(card.yes, () => work('write', {}, yes), 'flow cv-yes');
        yes.dataset.yes = card.yes;
        return [view.asking && note('I’m asking you beside the dot as well. One answer is enough.', 'wait'), ui.acts({ away: button('Put it away', () => work('close'), 'quiet'), other: others(card, (change, press) => work('change', { change }, press)), main: yes })];
      }
      const away = button('Close', () => work('close'), 'quiet');
      const showAt = (at, kind) => { const b = button(`Show ${/^row /.test(rowOf(at)) ? rowOf(at) : 'it'}`, () => work('show', { at }, b), kind); return b; }, undoIt = () => { const b = button('Undo', () => work('undo', {}, b)); return b; };
      // Something wrong stands there, and he could not take it out again: a second try would only add another one.
      if (view.stuck) return [note(view.trouble, 'bad'), ui.acts({ away, other: [undoIt()], main: showAt(view.stuck.at, 'main') })];
      if (card.stage === 'trouble') return [note(`${view.trouble || 'It did not go in.'} ${/written/i.test(view.trouble) ? '' : 'Nothing was written.'}`.trim(), 'bad'), ui.acts({ away, main: again() })];
      if (!view.fresh) return [note(back || `Taken back. ${card.to} is as it was.`, 'good'), ui.acts({ away, main: again('Show it once more') })];
      const inside = card.rows.filter((r) => r.on), [one] = inside, at = one && inside.length === 1 && one.at !== '' ? rowOf(one.at) : '', wrong = card.rows.flatMap((r) => r.cells).filter((c) => c.state === 'doubt' && /did not arrive/.test(c.why)).map((c) => c.label);
      const undo = undoIt(), show = one && one.at !== '' && showAt(one.at, wrong.length ? 'main' : ''), more = button('Do it for more', () => ui.menu(more, [
        { icon: sign('folder'), text: 'All papers in the same folder', run: () => work('many', {}, more) },
        { icon: sign('page'), text: 'Papers in another folder…', run: async () => { const got = await ask('choose', { what: 'folder' }).catch((e) => void say(e.message, 'bad')); if (got && !left) await work('many', { ref: got.ref }, more); } },
      ]), wrong.length && show ? '' : 'flow');
      return [wrong.length ? note(`${listed(wrong)} did not arrive as ${wrong.length === 1 ? 'it' : 'they'} should. Have a look at ${wrong.length === 1 ? 'it' : 'them'}.`, 'bad') : note(at ? `It’s in ${card.to}, ${at}. I read it back.` : `${inside.length === 1 ? 'It’s' : `${inside.length} are`} in ${card.to}. I read ${inside.length === 1 ? 'it' : 'them'} back.`, 'good'), ui.acts(wrong.length && show ? { away, other: [undo, more], main: show } : { away, other: [undo, show], main: more })];
    },
  });
  const again = (words = 'Try again') => { const b = button(words, () => work('again', {}, b), 'main'); return b; };

  // --- while the source is read ---------------------------------------------------------------------------------------------------
  const step = h('p', { class: 'cv-step', role: 'status' }), reading = h('section', { class: 'card k-free cv-reading', 'aria-label': 'Reading' });
  function read() {
    const { from: a, to: b } = state.names || { from: named(picked.from), to: named(picked.into) }, title = heading(b ? titled({ title: `${a} → ${b}` }) : [a]), of = JSON.stringify([a, b]);
    if (reading.dataset.of !== of) reading.dataset.of = of, reading.replaceChildren(title, step, h('div', { class: 'cv-bones' }, ui.bones(4)), ui.acts({ away: button('Stop', () => work('stop'), 'quiet') }));
    swapText(step, waiting ? state.step || 'Reading' : '');
    return reading;
  }
  const named = ({ kind, name, words }) => ({ front: 'The window I had open', calendar: 'My calendar' })[kind] || name || words || '';

  // --- something went wrong, and there is no card ------------------------------------------------------------------------------------
  const failed = () => h('section', { class: 'card k-free cv-trouble', 'aria-label': 'It did not work' }, heading('That didn’t work', state.batch?.in ? `${many(state.batch.in, 'paper')} went in before. What is in stays in.` : 'Nothing was written.'), note(state.trouble || 'Something went wrong on my side.', 'bad'), ui.acts({ away: button('Close', () => work('close'), 'quiet'), main: again() }));

  // --- many ----------------------------------------------------------------------------------------------------------------------
  const count = h('p', { class: 'cv-count' }), bar = ui.meter('How many are through', 0), last = h('ul', { class: 'cv-last', 'aria-label': 'The last ones' }), oops = h('div', {}), foot = h('div', { class: 'cv-acts' }), name = h('h2', { tabindex: '-1', class: 'cv-name' });
  const batch = h('section', { class: 'card k-free cv-batch', 'aria-label': 'Many at once' }, h('header', { class: 'cv-title' }, name, count), bar, last, oops, foot), needs = h('div', { class: 'cv-needs' }), items = new Map(), groups = new Map();
  function run(b) {
    const title = `${b.name ? `${many(b.total, 'paper')} from “${b.name}”` : many(b.total, 'paper')} → ${b.to}`, over = !b.running && !b.wait && !b.left && !b.failed.length;
    if (name.dataset.of !== title) name.dataset.of = title, name.replaceChildren(...titled({ title }));
    const sum = [b.in && `${b.in} ${b.in === 1 ? 'is' : 'are'} in`, b.out && `${b.out} ${b.out === 1 ? 'was' : 'were'} taken back`, b.there && `${b.there} ${b.there === 1 ? 'was' : 'were'} there already`, b.wait && `${b.wait} ${b.wait === 1 ? 'waits' : 'wait'} for you`, b.failed.length && `${b.failed.length} could not be read`, !b.running && b.left && `${b.left} not done yet`].filter(Boolean).join(', ');
    const words = b.running ? `${b.done} of ${b.total}${state.paused ? ', paused' : ''}` : sum ? `${sum}.` : 'Nothing is done yet.';
    if (count.textContent !== words) count.textContent && /\d/.test(words) ? swapText(count, words) : (count.textContent = words);
    bar.set(b.total ? b.done / b.total : 0);
    bar.hidden = !b.total || (!b.running && !b.left);
    batch.toggleAttribute('data-held', !b.running || !!state.paused);
    const rows = b.running ? b.last.toReversed().map((i) => {
      const key = i.id, at = i.state === 'in' && i.at ? rowOf(i.at) : '', [art, told] = MARKS[i.state];
      let li = items.get(key);
      if (!li) items.set(key, (li = h('li', {}, h('i', { class: 'cv-mark', 'aria-hidden': 'true' }), h('span', { dir: 'auto' }), h('small', {}))));
      if (li.dataset.state !== i.state) li.dataset.state = i.state, li.firstChild.replaceChildren(sign(art));
      text(li.children[1], i.name);
      text(li.children[2], at || told);
      return li;
    }) : [];
    if (rows.length) flow(last, () => place(last, rows)); // else it goes with what it holds
    last.hidden = !rows.length;
    const wrong = !b.running && b.why ? b.why : '', more = !b.running && b.more ? `${many(b.more, 'more paper')} ${b.more === 1 ? 'is' : 'are'} in the folder. I take ${b.total.toLocaleString('en-US')} at a time.` : '';
    if (oops.dataset.of !== wrong + more) oops.dataset.of = wrong + more, oops.replaceChildren(...[wrong && note(`${wrong} ${b.in ? `The ${b.in} that are in stay in.` : 'Nothing was written.'}`, 'bad'), more && note(more, 'tip')].filter(Boolean));
    oops.hidden = !oops.childNodes.length;
    const sig = JSON.stringify([b.running, state.paused, over, b.left, b.ready, b.undo, b.in === 1]);
    if (foot.dataset.of !== sig) foot.dataset.of = sig, keepFocus(foot, () => foot.replaceChildren(b.running
      ? ui.acts({ away: button('Stop', (e) => work('stop', {}, e.currentTarget), 'quiet danger'), main: button(state.paused ? 'Go on' : 'Pause', (e) => work('pause', {}, e.currentTarget), state.paused ? 'main' : '') })
      : ui.acts({ away: over ? button('Close', () => work('drop'), 'quiet') : ui.sure('Forget the rest', 'What is in stays. The others are forgotten here; their files stay where they are.', 'Forget the rest', () => work('drop'), { kind: 'quiet', no: 'Keep them' }),
        other: b.undo && button(b.in === 1 ? 'Undo' : 'Undo all', (e) => work('undo', {}, e.currentTarget)), main: b.left > 0 && button(b.ready === b.left ? `Put in ${b.ready}` : 'Go on', (e) => work('goOn', {}, e.currentTarget), 'flow') })));
    return batch;
  }

  // --- those that wait for a look, by their reason -----------------------------------------------------------------------------------
  const inner = sheet({
    change: async (change) => { const one = opened, next = await ask('take', { id: one, change }); if (opened === one && !left) { const c = await ask('open', { id: one }).catch(() => null); if (c && still(next, one)) inner.set(c, {}); } take({ ...next, said: '' }); return next.said || ''; },
    foot(card) {
      const item = opened, yes = button(card.yes === 'Leave it out' ? 'Leave it out' : 'Put it in', () => (card.yes === 'Leave it out' ? work('skip', { id: item }, yes) : work('putAll', { id: item }, yes)), 'main cv-yes');
      yes.dataset.yes = yes.textContent;
      return ui.acts({ away: card.yes !== 'Leave it out' && button('Leave it out', (e) => work('skip', { id: item }, e.currentTarget), 'quiet'), other: others(card, async (change, press) => { const no = await ui.busy(press, () => innerChange(change)); if (no) say(no); }), main: yes });
    },
  }, { small: true });
  const innerChange = async (change) => { const next = await ask('take', { id: opened, change }).catch((e) => ({ ...state, said: e.message })), c = still(next, opened) ? await ask('open', { id: opened }).catch(() => null) : null; if (c && !left) inner.set(c, {}); take(next); return ''; };
  const still = (view, one) => !!view.batch?.waiting.some((g) => g.items.some((i) => i.id === one));
  async function look(item, row, press) {
    if (opened === item.id) return shut(true);
    const got = await ui.busy(press, () => ask('open', { id: item.id })).catch((e) => void say(e.message, 'bad'));
    if (left || !got) return got === null && say('I can’t open that one any more. Try it again, or leave it out.');
    shut();
    opened = item.id;
    inner.set(got, {});
    row.append(inner.el);
    turn(press, true);
    scene(inner.el, []);
    inner.land();
    inner.title.focus({ preventScroll: true });
    inner.el.scrollIntoView({ block: 'nearest' });
  }
  function shut(focus) {
    const press = inner.el.parentElement?.querySelector('[aria-expanded="true"]');
    opened = '';
    inner.el.remove();
    if (press) turn(press, false), focus && press.focus();
  }
  /** "Open" and "Close", also in the name that is read out, which has the paper's in it (ui.row). */
  function turn(press, on) {
    press.setAttribute('aria-expanded', String(on));
    text(press, on ? 'Close' : 'Open');
    press.setAttribute('aria-label', press.getAttribute('aria-label')?.replace(/^\w+/, press.textContent) || press.textContent);
  }
  /** Those with one reason: one answer for all of them where there can be one. */
  function groupOf(g) {
    const n = g.items.length, one = g.items[0].id, put = !['order', 'nothing', 'twin', 'arrive', 'sum'].includes(g.kind);
    let box = groups.get(g.why);
    if (!box) groups.set(g.why, (box = { title: h('h3', {}), acts: h('div', { class: 'acts' }), list: h('div', { class: 'card' }) })), (box.el = h('section', { class: 'cv-group' }, h('header', {}, box.title, box.acts), box.list));
    if (box.title.textContent !== g.text) box.title.textContent ? swapText(box.title, g.text) : (box.title.textContent = g.text);
    const sig = JSON.stringify([n, one, g.kind]), press = (words, fn, kind = '') => button(words, (e) => fn(e.currentTarget), kind);
    if (box.sig !== sig) box.sig = sig, keepFocus(box.acts, () => box.acts.replaceChildren(...(g.kind === 'order' ? [press('Day first', (b) => work('take', { id: one, change: { act: 'order', order: 'dmy' } }, b)), press('Month first', (b) => work('take', { id: one, change: { act: 'order', order: 'mdy' } }, b))]
      : put ? [press(n === 1 ? 'Put it in' : `Put in ${n}`, (b) => work('putAll', { why: g.why }, b), 'main')] : g.kind === 'sum' ? [press(n === 1 ? 'Put it in as printed' : `Put in ${n} as printed`, (b) => work('putAll', { why: g.why }, b), 'quiet')] : g.kind === 'arrive' ? [press('Try again', (b) => each('retry', g.items, b))] : [press(n === 1 ? 'Leave it out' : `Leave out ${n}`, (b) => each('skip', g.items, b))])));
    waits(box.list, g.items, (item, row) => { const b = button('Open', () => look(item, row(), b), g.kind === 'sum' ? 'main' : ''); b.setAttribute('aria-expanded', String(opened === item.id)); return g.kind === 'nothing' ? [press('Leave it out', (x) => work('skip', { id: item.id }, x), 'quiet')] : [b]; });
    return box.el;
  }
  const each = (name_, list, press) => ui.busy(press, async () => { for (const i of list) await work(name_, { id: i.id }); });
  /** One line for each. The one that is open keeps its card. */
  function waits(box, list, acts) {
    const have = (box.rows ||= new Map()), next = list.map((item) => {
      let row = have.get(item.id);
      if (row?.why !== item.why) {
        const fresh = ui.row({ mark: sign('page'), title: h('span', { dir: 'auto' }, item.name), sub: item.why, acts: acts(item, () => have.get(item.id).el) });
        fresh.setAttribute('role', 'listitem');
        if (opened === item.id && row) fresh.append(inner.el), turn(fresh.querySelector('[aria-expanded]'), true);
        have.set(item.id, (row = { el: fresh, why: item.why }));
      }
      return row.el;
    });
    for (const k of [...have.keys()]) if (!list.some((i) => i.id === k)) have.delete(k);
    box.setAttribute('role', 'list');
    flow(box, () => place(box, next));
  }
  const bad = { list: h('div', { class: 'card' }) };
  bad.el = h('section', { class: 'cv-group' }, h('header', {}, (bad.title = h('h3', {}))), bad.list);
  function waitingOf(b) {
    if (opened && !still(state, opened)) shut();
    const all = b ? b.waiting.map(groupOf) : [];
    for (const k of [...groups.keys()]) if (!b?.waiting.some((g) => g.why === k)) groups.delete(k);
    if (b?.failed.length) {
      text(bad.title, `${many(b.failed.length, 'paper')} I couldn’t read`);
      waits(bad.list, b.failed, (item) => [button('Leave it out', (e) => work('skip', { id: item.id }, e.currentTarget), 'quiet'), button('Try again', (e) => work('retry', { id: item.id }, e.currentTarget))]);
      all.push(bad.el);
    }
    if (!all.length) return null;
    if (!needs.head) needs.append((needs.head = h('header', { class: 'k-over' }, h('h2', {}, 'Needs you'), h('p', {}, 'They didn’t hold up the others. One answer is often enough for all of a kind.'))), (needs.all = h('div', { class: 'cv-groups' })));
    flow(needs.all, () => place(needs.all, all));
    return needs;
  }

  // --- the ways he remembers -----------------------------------------------------------------------------------------------------------
  const kept = h('div', { class: 'card' }), ways = ui.section('Ways I remember', { text: 'Each comes from something you said yes to. I keep which field goes where, never what stood in it.' }, kept);
  function way(w) {
    const pairs = h('dl', { class: 'cv-pairs', hidden: true }, ...w.fields.flatMap(([a, b]) => [h('div', {}, h('dt', { dir: 'auto' }, a), h('span', { 'aria-hidden': 'true' }, sign('next')), h('dd', { dir: 'auto' }, b))]), w.order && h('p', {}, `Dates with the ${w.order === 'dmy' ? 'day' : 'month'} first.`));
    const unfold = h('button', { class: 'icon-btn cv-unfold', type: 'button', 'aria-expanded': 'false', 'aria-label': `What goes where: ${w.name}`, title: 'What goes where', onclick: () => { pairs.hidden = !pairs.hidden; unfold.setAttribute('aria-expanded', String(!pairs.hidden)); if (!pairs.hidden) arrive(pairs, { y: 4 }); } }, sign('chevron'));
    const again_ = button('Use it', () => use(picked.from.kind === 'way' ? { kind: 'front' } : picked.from, { kind: 'way', id: w.id, name: w.to, way: w.name })), more = h('button', { class: 'icon-btn', type: 'button', 'aria-label': `More: ${w.name}`, title: 'More', 'aria-haspopup': 'menu', onclick: () => ui.menu(more, [{ icon: sign('writing'), text: 'Rename', run: rename }, null, { icon: sign('bin'), text: 'Delete', danger: true, run: forget }]) }, sign('more'));
    const row = ui.row({ mark: sign('carry'), title: h('span', { class: 'cv-wayname', dir: 'auto' }, w.name), sub: `${w.from} → ${w.to} · used ${w.used === 1 ? 'once' : `${w.used} times`} · ${ui.ago(w.at)}`, acts: [unfold, more, again_] });
    again_.setAttribute('aria-label', `Use it: ${w.name}`);
    row.classList.add('cv-way');
    row.append(pairs);
    function rename() {
      const words = row.querySelector('.cv-wayname'), box = ui.input({ value: w.name, maxLength: 80, 'aria-label': `New name for ${w.name}` });
      let over = false;
      const end = (keep) => { if (over) return; over = true; const next = box.value.trim(); box.replaceWith(words); if (keep && next && next !== w.name) words.textContent = next, work('rename', { id: w.id, name: next }).then(() => { if (row.isConnected && !left) words.textContent = state.ways.find((x) => x.id === w.id)?.name || w.name; }); row.focus({ preventScroll: true }); };
      box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') e.preventDefault(), end(false); });
      box.addEventListener('blur', () => end(true));
      words.replaceWith(box);
      box.focus();
      box.select();
    }
    async function forget() {
      const next = await ask('forget', { id: w.id }).catch((e) => void say(e.message, 'bad'));
      if (!next || left) return;
      state = next; // what is told of it next is no news then, and the way back stays
      ui.undone(row, `Forgotten: ${w.name}`, async () => take(await ask('restore')));
    }
    return row;
  }

  // --- the page --------------------------------------------------------------------------------------------------------------------------
  let shown = '', heard = '';
  function part() {
    const { stage, card, batch: b, choose } = state;
    if (choose && !['ready', 'writing', 'done'].includes(stage)) return ['choose', () => which(choose)];
    if (stage === 'reading') return card ? ['card', () => (main.set({ ...card, stage: 'reading' }, state), main.el)] : ['reading', read];
    if (card && ['ready', 'writing', 'done'].includes(stage)) return ['card', () => (main.set(card, state), main.el)];
    if (stage === 'trouble') return card && card.stage === 'trouble' && card.rows.some((r) => r.cells.some((c) => c.show)) ? ['card', () => (main.set(card, state), main.el)] : ['trouble', failed];
    return b ? ['batch', () => run(b)] : ['first', () => first];
  }
  function told() {
    const { stage, card, batch: b } = state, { sure = 0, doubt = 0 } = card?.counts || {};
    if (state.choose) return 'I found more than one that fits. Which one?';
    if (stage === 'ready') return `${many(sure, 'value')} found${doubt ? `, ${doubt} to look at` : ''}. Nothing is written yet.`;
    if (stage === 'done') return state.fresh ? `It’s in ${card?.to}.` : 'Taken back.';
    if (stage === 'trouble') return state.trouble;
    return b && !b.running ? count.textContent : '';
  }
  function draw() {
    const [name_, make] = part(), had = front.contains(document.activeElement), before = shown;
    clearTimeout(late);
    if (state.stage !== 'reading') waiting = false;
    else if (!waiting) late = setTimeout(() => { waiting = true; if (!left && state.stage === 'reading') draw(); }, LATE_MS);
    const now = make(), card = name_ === 'card' && state.card.id, own = `${name_}|${card || (name_ === 'choose' ? JSON.stringify(state.choose) : name_ === 'trouble' ? state.trouble : '')}`;
    if (shown !== own) {
      shown = own;
      place(front, [now]);
      if (had && !now.contains(document.activeElement)) (now.querySelector('h2[tabindex]') || start).focus({ preventScroll: true });
      if (before && front.getBoundingClientRect().top < 0) front.scrollIntoView({ block: 'start' });
    }
    if (name_ === 'card') before ? after.push(main.land) : main.land();
    const b = state.batch, wait = waitingOf(b), quiet = name_ === 'first' || (name_ === 'batch' && !b.running);
    if (state.ways.length || kept.querySelector('.undone')) ui.list(kept, state.ways, (w) => w.id, way);
    place(below, [b && name_ !== 'batch' && run(b), wait, name_ === 'first' && examples, quiet && (state.ways.length > 0 || kept.querySelector('.undone')) && ways, !state.kept && nothing].filter(Boolean));
    const words = told(), key = `${own}|${state.stage}|${words}`;
    if (heard !== key && words && before) ui.tell(words, state.stage === 'trouble');
    heard = key;
  }
  const nothing = note('Windows can’t encrypt anything for me here, so I remember nothing of what you carry over.', 'tip');

  on((event) => event && take(event));
  el.append(ui.head('Carry over', 'What a paper, a mail or a window says goes into your sheet, form or calendar. You see every value first, and where I found it.'), line, front, below);
  draw();
  return () => { left = true; clearTimeout(late); call('leave', id).catch(() => {}); };
}
