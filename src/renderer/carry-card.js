// The card of "Carry over": what goes where, and from which place in the source it comes. carryCard() is the card on the bar,
// between the question and its two answers. valueBox() is one value that can be put right by hand; the page in Bob's window
// (home/carry-over.js) is built from the same ones. What a card holds stands in DESIGN-carry.md, section 10.
// Nothing here says yes. A value that is put right is only told to the main process, which sends the new card.
import * as motion from './motion.js';
import { ICONS } from './icons.js';

// The one place that knows which helpers motion.js has. Where an older one is loaded, the nearest thing it has does it.
export const move = {
  flow: motion.flow || motion.glide,
  morph: motion.morph || ((_el, change) => change()),
  swapText: motion.swapText || ((el, text) => el.textContent !== text && motion.swap(el, () => { el.textContent = text; }, { y: 3 })),
  scene: motion.scene || ((box) => motion.arrive(box)),
  shared: motion.shared || ((_from, to) => motion.arrive(to, { y: 4 })),
  pop: motion.pop || ((el, { delay = 0 } = {}) => motion.play(el, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { curve: motion.CURVE.spring, delay })),
};
const MOST = 6, ROWS = 5; // on the bar; all of them are on the page
const LATE_MS = 1500; // so long a value that was put right waits for the card that says so
const NO = { date: 'I can’t read that as a date.', time: 'I can’t read that as a time.', amount: 'I can’t read that as an amount.', number: 'I can’t read that as a number.', mail: 'That is no mail address.' };

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}
export function sign(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name] || []) svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')).setAttribute('d', d);
  return svg;
}
/** Puts these into the box in this order. What is in its place already is not touched, so the keyboard stays where it is. */
export function place(box, nodes) {
  for (const o of [...box.childNodes]) if (!nodes.includes(o)) o.remove();
  nodes.forEach((n, i) => box.childNodes[i] === n || box.insertBefore(n, box.childNodes[i] || null));
}
export const many = (n, one, more = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
/** Names in a row that can be read as a sentence: "Net, VAT and Total" */
export const listed = (all) => (all.length < 3 ? all.join(' and ') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
/** Excel works it out by itself, or there is another reason why nobody writes into it. */
export const fixed = (cell) => cell.state === 'yours' || (cell.state === 'empty' && !!cell.why);
/** Where a value comes from, in a few words. */
export function origin(cell, { quote = true } = {}) {
  if (cell.quote || cell.where) return [cell.where, quote && cell.quote && `“${cell.quote}”`].filter(Boolean).join(', ');
  return cell.by === 'you' && cell.show ? 'You set it' : '';
}

/**
 * One value, to be read and to be put right: a press makes a box of it, Enter keeps what is in it, Escape goes back.
 * @param row the id of its row
 * @param host { send(change) => a promise for what is wrong with it, or '' once the new card is there;
 *               opens(box), closes(box)   while a box is open nothing on the card may move;
 *               changed()   it has another size;  still()   it can only be read just now, as while it is written }
 * @returns { el, set(cell), edit(), keep(), cell, editing }
 */
export function valueBox(cell, row, host) {
  const el = h('div', { class: 'cc-val' }), box = { el, cell, editing: false };
  let input = null, wrong = '', told = '', busy = false, still = false;
  const looks = (c) => JSON.stringify([c.state, c.options.map((o) => o.show), c.why, c.was, !!c.show, c.label]);
  const said = (c) => `${c.label}: ${c.show || 'nothing yet'}${c.state === 'sure' ? ', sure' : c.why ? `, to look at. ${c.why}` : ''}`;
  const why = (text, id) => h('small', { class: 'cc-why', id }, sign('warn'), h('span', {}, text));

  function parts() {
    const c = box.cell;
    if (c.state === 'yours') return [h('span', { class: 'cc-fixed' }, sign('shield'), 'Yours to fill in')];
    if (fixed(c)) return [h('span', { class: 'cc-fixed' }, c.why)];
    const out = [];
    if (still) out.push(h('span', { class: `cc-value${c.show ? '' : ' cc-none'}` }, h('span', { class: 'cc-show', dir: 'auto' }, c.show || 'Empty')));
    else if (c.options.length) {
      out.push(h('div', { class: 'cc-options', role: 'group', 'aria-label': `${c.label}: which one is right?` },
        ...c.options.map((o) => h('button', { type: 'button', class: 'cc-option', onclick: () => send({ act: 'pick', key: c.key, n: o.n }, o.show) }, o.show)),
        h('button', { type: 'button', class: 'cc-option cc-other', 'aria-label': `${c.label}: something else`, title: 'Something else', onclick: () => box.edit() }, sign('writing'))));
    } else {
      out.push(h('button', { type: 'button', class: `cc-value${c.show ? '' : ' cc-none'}`, 'aria-label': `${said(c)}. Change it`, 'aria-busy': busy && 'true', title: 'Change it', onclick: () => box.edit() }, h('span', { class: 'cc-show', dir: 'auto' }, c.show || 'Empty'), sign('writing')));
      if (c.was && c.was !== c.show) out.push(h('small', { class: 'cc-was' }, 'now ', h('del', { dir: 'auto' }, c.was)));
    }
    if (told) out.push(why(told));
    else if (c.state === 'doubt' && c.why) out.push(why(c.why));
    return out;
  }
  function draw() {
    const c = box.cell, had = el.contains(document.activeElement);
    still = !!host.still?.();
    el.dataset.state = c.state;
    el.replaceChildren(...parts());
    if (had) el.querySelector('button')?.focus({ preventScroll: true });
  }
  box.set = (next) => {
    const old = box.cell;
    box.cell = next;
    if (box.editing) return;
    const shown = el.querySelector('.cc-show'), press = el.querySelector('.cc-value');
    if (JSON.stringify(old) !== JSON.stringify(next)) told = '', busy = false;
    if (looks(old) !== looks(next) || still !== !!host.still?.()) return void (el.isConnected ? move.morph(el, draw) : draw());
    if (!shown || busy) return;
    if (shown.textContent !== (next.show || 'Empty')) move.swapText(shown, next.show || 'Empty');
    if (still) return;
    press.removeAttribute('aria-busy');
    press.setAttribute('aria-label', `${said(next)}. Change it`);
  };

  /** Tells it, and shows it at once; when nothing came of it the box is there again, with the reason. */
  async function send(change, focus = false) {
    const before = JSON.stringify(box.cell), typed = change.text, shown = el.querySelector('.cc-show');
    busy = true;
    told = '';
    if (shown && ['set', 'clear'].includes(change.act)) shown.textContent = typed || 'Empty';
    el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-busy', 'true'));
    const no = await host.send({ ...change, id: row });
    busy = false;
    if (JSON.stringify(box.cell) !== before) return el.querySelectorAll('[aria-busy]').forEach((b) => b.removeAttribute('aria-busy'));
    // Who went on to something else is not called back: what was wrong stands below the value.
    if (typed && !focus) told = no || NO[box.cell.type] || 'I can’t change this one.';
    draw();
    host.changed();
    if (typed && focus) box.edit({ text: typed, no: no || NO[box.cell.type] || 'I can’t change this one.' });
  }

  box.edit = ({ text = box.cell.show, no = '' } = {}) => {
    if (box.editing || fixed(box.cell) || busy || still) return;
    const c = box.cell, id = `cc-${row}-${c.key}-no`.replace(/[^\w-]/g, '');
    if (!host.opens(box)) return;
    box.editing = true;
    wrong = no;
    told = '';
    input = h('input', { type: 'text', class: 'cc-input', 'aria-label': c.label, 'aria-describedby': id, maxlength: 500, autocomplete: 'off', spellcheck: 'false', dir: 'auto', inputmode: ['amount', 'number'].includes(c.type) ? 'decimal' : null });
    input.value = text;
    const hint = h('small', { class: no ? 'cc-why cc-no' : 'cc-hint', id, role: no ? 'alert' : null }, no ? [sign('warn'), h('span', {}, no)] : 'Enter keeps it, Esc goes back');
    if (no) input.setAttribute('aria-invalid', 'true');
    el.dataset.state = 'open';
    el.replaceChildren(input, hint);
    const mine = input;
    input.addEventListener('keydown', (e) => {
      e.stopPropagation(); // the keys of the bar and of the page around it have their own meaning
      if (e.isComposing || (e.repeat && e.key === 'Enter')) return;
      if (e.key === 'Enter') e.preventDefault(), box.keep(true);
      else if (e.key === 'Escape') e.preventDefault(), box.back(true);
    });
    // Who presses somewhere else has finished with it. What was typed is kept: it is only a change on the card, never a yes.
    input.addEventListener('blur', () => setTimeout(() => box.editing && input === mine && document.activeElement !== mine && !host.returns?.(box) && box.keep(false)));
    host.changed();
    input.focus({ preventScroll: true });
    input.select();
    (el.closest('.cc-box') || el).scrollIntoView({ block: 'nearest' });
  };
  const shut = (focus) => {
    const had = focus || el.contains(document.activeElement);
    box.editing = false;
    input = null;
    draw();
    if (had) el.querySelector('button')?.focus({ preventScroll: true });
  };
  box.back = (focus) => {
    if (!box.editing) return;
    shut(focus);
    host.closes(box);
    host.changed();
  };
  /** Whether something else is typed in it than what stood there. */
  Object.defineProperty(box, 'typed', { get: () => box.editing && (input.value.trim() !== box.cell.show || !!wrong) });
  box.keep = (focus) => {
    if (!box.editing) return;
    const text = input.value.trim(), same = text === box.cell.show;
    shut(focus);
    host.closes(box);
    host.changed();
    if (!same) send(text ? { act: 'set', key: box.cell.key, text } : { act: 'clear', key: box.cell.key }, focus);
  };
  draw();
  return box;
}

/** What is to be said about a row besides its values: a sum that does not add up, an entry that is there already. */
export const notesOf = (notes) => notes.map((n) => h('p', { class: `cc-note cc-${n.kind === 'sum' || n.kind === 'due' ? 'odd' : 'plain'}` }, sign(n.kind === 'sum' || n.kind === 'due' ? 'warn' : n.kind === 'held' ? 'shield' : n.kind === 'twin' ? 'copy' : 'bulb'), h('span', {}, n.text)));
/** "Harbour Print → Expenses", with a drawn arrow, and said as "into". */
export function titled(card) {
  const [a, ...b] = card.title.split(' → ');
  return b.length ? [h('span', { dir: 'auto' }, a), ' ', h('span', { class: 'only-read' }, ' into '), h('span', { class: 'cc-arrow', 'aria-hidden': 'true' }, sign('next')), ' ', h('span', { dir: 'auto' }, b.join(' → '))] : [card.title];
}

/**
 * The card on the bar.
 * @param root the box of the question; the card goes above its row with the two answers
 * @param send (name, data) tells the main process  @param changed () after it has another size
 * @param keys (on) asks for the keyboard, which the bar never has by itself, and gives it back
 * @returns { show(card), hide(at once) }
 */
export function carryCard(root, { send, changed = () => {}, keys = () => {} }) {
  const boxes = new Map(), lines = new Map(); // by row and field; by row
  let answers, yes, no, box = null, list, title, sub, notes, more, rest, tip, others, yesWord, noWord, plainNo = '', looked = '';
  let now = null, held = null, open = null, opened = new Set(), mine = false, since = 0, elsewhere = false, waits = [], leaving = 0, giving = 0;

  const host = {
    changed: () => { word(); grown(); },
    opens(b) {
      if (open && open !== b) open.keep(false);
      open = b;
      since = performance.now();
      elsewhere = false;
      if (!mine) own(keys(true) === true);
      word();
      return true;
    },
    closes() {
      open = null;
      word();
      give();
      if (held) { const card = held; held = null; show(card); }
    },
    /** The text field of the bar takes the keyboard as it opens for it. That was not meant. */
    returns: (b) => !elsewhere && performance.now() - since < 700 && (b.el.querySelector('input').focus({ preventScroll: true }), true),
    send: (change) => new Promise((done) => {
      const got = { done, timer: setTimeout(() => over(got, ''), LATE_MS) };
      waits.push(got);
      send('island:carry', change);
    }),
  };
  /** The keyboard goes back to the program it came from, once nothing here needs it any more. */
  const give = () => { clearTimeout(giving); if (mine) giving = setTimeout(() => (open || waits.length ? give() : (keys(false), own(false))), 250); };
  /** While the keyboard is only here for a box, the text field of the bar is not shown: nothing is to be typed there. */
  const own = (on) => { mine = on; root.parentElement.classList.toggle('cc-typing', on); changed(); };
  const over = (w, said) => { clearTimeout(w.timer); waits = waits.filter((x) => x !== w); w.done(said); };
  /** While something is typed in a box, the button keeps that first: a yes always means what the card shows. */
  function word() {
    if (!yesWord) return;
    const text = open?.typed ? 'Keep it' : now?.yes || 'Put them in';
    if (yesWord.textContent !== text) yesWord.textContent = text;
    if (noWord.data !== (now?.no || plainNo)) noWord.data = now?.no || plainNo;
  }
  /** Once, before the first card: whoever never carries anything over has nothing of it. */
  function ready() {
    answers = root.querySelector('.row');
    yes = root.querySelector('.yes');
    no = root.querySelector('.no');
    root.addEventListener('input', word);
    root.addEventListener('pointerdown', (e) => { elsewhere = !open?.el.contains(e.target); }, true);
    root.addEventListener('click', (e) => {
      if (!open?.typed || !yes.contains(e.target)) return;
      e.stopPropagation();
      e.preventDefault();
      open.keep(false);
    }, true);
  }

  function build() {
    if (!yes) ready();
    list = h('div', { class: 'cc-list' });
    list.addEventListener('keydown', walk);
    box = h('section', { class: 'cc', 'aria-label': 'What goes where' },
      h('header', { class: 'cc-head' }, h('span', { class: 'cc-sign' }, sign('carry')), h('div', {}, (title = h('h2', { class: 'cc-title' })), (sub = h('small', {})), (tip = h('small', { class: 'cc-tip' })))),
      (notes = h('div', { class: 'cc-notes' })), list, (more = h('div', { class: 'cc-more' })), (rest = h('p', { class: 'cc-rest' })), (others = h('div', { class: 'cc-others', role: 'group', 'aria-label': 'Other ways' })));
    box.addEventListener('scroll', fades, { passive: true });
    yesWord = h('span', { class: 'cc-yes' });
    yes.append(yesWord);
    noWord = [...no.childNodes].findLast((n) => n.nodeType === 3);
    plainNo ||= noWord.data;
    root.insertBefore(box, answers);
    root.classList.add('with-card');
  }
  /** The last line fades where there is more below it, as in the other lists of the bar. */
  const fades = () => box?.classList.toggle('more-below', box.scrollHeight - box.scrollTop - box.clientHeight > 6);
  const grown = () => { changed(); fades(); };
  /** Up and down go from value to value. */
  function walk(e) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || e.ctrlKey || e.altKey || e.metaKey) return;
    const all = [...list.querySelectorAll('button, input')], to = all[all.indexOf(document.activeElement) + step];
    e.preventDefault();
    e.stopPropagation();
    to?.focus();
    to?.scrollIntoView({ block: 'nearest' });
  }

  // --- one row: its boxes ---
  function boxOf(row, cell) {
    const id = `${row.id}|${cell.key}`;
    let b = boxes.get(id);
    if (!b) {
      const val = valueBox(cell, row.id, host), from = h('small', { class: 'cc-from' }), label = h('span', { class: 'cc-label' });
      boxes.set(id, (b = { val, from, label, el: h('div', { class: 'cc-box', role: 'listitem' }, label, val.el, from) }));
    } else b.val.set(cell);
    b.el.dataset.state = row.on ? cell.state : 'sure'; // what stays out is not to be looked at
    b.el.toggleAttribute('data-wide', cell.options.length > 0);
    b.el.toggleAttribute('data-look', now?.look?.id === row.id && now.look.key === cell.key);
    if (b.label.textContent !== cell.label) b.label.textContent = cell.label;
    const text = origin(cell);
    if (b.from.textContent !== text) b.from.textContent = b.from.title = text;
    b.from.hidden = !text;
    return b.el;
  }
  function one(card, row) {
    const has = row.cells.filter((c) => !fixed(c) && (c.show || c.options.length || opened.has(c.key))), doubts = has.filter((c) => row.on && c.state === 'doubt'), all = [...doubts, ...has.filter((c) => !doubts.includes(c))];
    const shown = all.slice(0, Math.max(MOST, all.findLastIndex((c) => opened.has(c.key)) + 1)), left = all.slice(shown.length), look = left.filter((c) => c.state === 'doubt').length;
    const yours = row.cells.filter((c) => c.state === 'yours').map((c) => c.label), empty = row.cells.filter((c) => c.state === 'empty' && !fixed(c) && !opened.has(c.key));
    place(rest, [yours.length > 0 && h('span', {}, h('b', {}, 'Yours: '), `${yours.join(', ')}.`),
      empty.length > 0 && h('span', {}, h('b', {}, 'Empty: '), ...empty.flatMap((c, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'cc-link', 'aria-label': `Fill in ${c.label}`, onclick: () => { opened.add(c.key); draw(now); boxes.get(`${row.id}|${c.key}`).val.edit(); } }, c.label)]), '.')].filter(Boolean));
    page(left.length ? `and ${left.length} more, ${look ? `${look} to look at` : left.length > 1 ? 'all sure' : 'sure'}` : '');
    return shown.map((c) => boxOf(row, c));
  }
  // --- several rows: a line for each ---
  function lineOf(row) {
    let l = lines.get(row.id);
    const pickable = row.cells.find((c) => c.options.length), doubt = row.cells.find((c) => c.state === 'doubt'), named = row.name.toLowerCase(), about = row.cells.filter((c) => c.show && !named.includes(c.show.toLowerCase())).slice(0, 3).map((c) => c.show).join(' · ');
    if (!l) {
      const tick = h('input', { type: 'checkbox', onchange: () => { host.send({ act: 'row', id: row.id, on: tick.checked }).then(() => { const r = now?.rows.find((x) => x.id === row.id); if (r) tick.checked = r.on; }); } });
      l = { tick, name: h('b', { dir: 'auto' }), sub: h('small', {}), why: h('div', { class: 'cc-val' }) };
      l.el = h('div', { class: 'cc-line', role: 'listitem' }, h('label', {}, tick, h('span', {}, l.name, l.sub)), l.why);
      lines.set(row.id, l);
    }
    l.tick.checked = row.on;
    l.el.dataset.state = doubt ? 'doubt' : 'sure';
    l.el.toggleAttribute('data-off', !row.on);
    if (l.name.textContent !== row.name) l.name.textContent ? move.swapText(l.name, row.name) : (l.name.textContent = row.name);
    const words = row.notes.find((n) => n.kind === 'twin')?.text || about;
    if (l.sub.textContent !== words) l.sub.textContent = words;
    const sig = JSON.stringify([doubt?.why, pickable]);
    if (l.sig !== sig) {
      l.sig = sig;
      const next = () => l.why.replaceChildren(...[doubt && h('small', { class: 'cc-why' }, sign('warn'), h('span', {}, `${doubt.label}: ${doubt.why}`)),
        pickable && h('div', { class: 'cc-options', role: 'group', 'aria-label': `${row.name}, ${pickable.label}: which one is right?` }, ...pickable.options.map((o) => h('button', { type: 'button', class: 'cc-option', onclick: () => host.send({ act: 'pick', key: pickable.key, n: o.n, id: row.id }) }, o.show)))].filter(Boolean));
      l.why.isConnected ? move.morph(l.why, next) : next();
    }
    return l.el;
  }
  function several(card) {
    const shown = card.rows.slice(0, ROWS), left = card.rows.slice(ROWS), look = left.filter((r) => r.cells.some((c) => c.state === 'doubt')).length;
    place(rest, []);
    page(left.length ? `and ${left.length} more${look ? `, ${look} to look at` : ''}` : '');
    return shown.map(lineOf);
  }
  const page = (text) => place(more, text ? [more.firstChild && more.textContent === text ? more.firstChild : h('button', { type: 'button', class: 'cc-link', title: 'Open the page', onclick: () => send('island:home', 'carry-over') }, h('span', {}, text), sign('next'))] : []);

  function draw(card) {
    const single = card.rows.length === 1, [row] = card.rows, before = title.textContent;
    title.replaceChildren(...titled(card));
    if (before && before !== title.textContent) motion.arrive(title, { y: 0 });
    const words = [card.place, card.note].filter(Boolean).join(' · ');
    if (sub.textContent !== words) sub.textContent = words;
    const told = JSON.stringify(single ? row.notes : []);
    if (notes.dataset.sig !== told) (notes.dataset.sig = told), place(notes, single ? notesOf(row.notes) : []);
    list.className = `cc-list${single ? '' : ' cc-many'}`;
    list.setAttribute('role', 'list');
    const next = single ? one(card, row) : several(card);
    place(list, next);
    if (card.asked.lines) rest.append(h('button', { type: 'button', class: 'cc-link cc-sent', title: 'See which', onclick: () => send('island:home', 'carry-over') }, `${many(card.asked.lines, 'line')} went to OpenAI`));
    const keysOf = JSON.stringify(card.others);
    if (others.dataset.sig !== keysOf) (others.dataset.sig = keysOf), place(others, card.others.map((o) => h('button', { type: 'button', class: 'cc-act', onclick: () => host.send({ act: o.act, ...(o.id && { id: o.id }), ...(o.at !== undefined && { at: o.at }) }) }, o.text)));
    // What may be done about an entry that is there already belongs beside the note that says so, and not below all values.
    if (single && row.twin ? notes.nextSibling !== others : box.lastChild !== others) single && row.twin ? notes.after(others) : box.append(others);
    // That a value can be pressed or said again is seen on no card by itself. The example is a field of this one.
    const sum = single && row.cells.findLast((c) => c.type === 'amount' && c.show && !fixed(c)), words_ = single ? `Something wrong? Press it, or say ${sum ? `“the ${sum.label.toLowerCase()} is 230”` : 'what it should be'}.` : '';
    if (tip.textContent !== words_) tip.textContent = words_;
    for (const el of [notes, more, rest, tip, others]) el.hidden = !el.childNodes.length;
    sub.hidden = !words;
    word();
  }

  function show(card) {
    clearTimeout(leaving);
    leaving = 0;
    const same = now?.id === card.id;
    if (box && !same) away();
    if (open) return void (held = card); // while somebody types nothing moves
    const first = !box;
    if (first) build();
    box.inert = false;
    now = card;
    if (card.look) opened.add(card.look.key);
    if (first) draw(card);
    else move.flow(list, () => draw(card));
    for (const w of [...waits]) over(w, card.said || '');
    grown();
    // They asked about one value: it comes into view, once.
    const look = card.look ? `${card.look.id}|${card.look.key}` : '';
    if (look && look !== looked) (boxes.get(look)?.el || lines.get(card.look.id)?.el)?.scrollIntoView({ block: 'nearest' });
    looked = look;
    if (first) move.scene(box, [title.parentElement, ...list.children, more, rest, others].filter((el) => !el.hidden));
  }
  function away() {
    clearTimeout(leaving);
    leaving = 0;
    if (open) open = null;
    clearTimeout(giving);
    if (mine) keys(false), own(false);
    box?.remove();
    yesWord?.remove();
    if (noWord) noWord.data = plainNo;
    root.classList.remove('with-card');
    boxes.clear();
    lines.clear();
    opened.clear();
    for (const w of [...waits]) over(w, '');
    box = yesWord = noWord = now = held = null;
    looked = '';
  }
  /** The glass closes over the words first, as with every question. */
  function hide(atOnce = false) {
    if (!box) return;
    if (atOnce) return away();
    box.inert = true;
    leaving ||= setTimeout(away, 300);
  }
  return { show, hide };
}
