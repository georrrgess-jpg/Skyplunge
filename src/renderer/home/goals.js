// Something large that Bob carries through for the user: a list of their goals, and the one that is open. Bob works on them in the
// background, so the main process tells of every change; a part is drawn again only when it has changed, nothing moves away from
// under the pointer, and what was typed and folded out stays. What one goal shows is in goals-one.js.
import { ICONS } from '../icons.js';
import { flow, held, scene, shared } from '../motion.js';
import { made } from './goals-made.js';
import { one } from './goals-one.js';
import { drawPath } from './goals-path.js';
import { dueLine, dueWords, many, refusal, standing, touches } from './goals-words.js';

const SAYS = ['Get me ready for a trip to Lisbon in March', 'Help me with my science fair project, it’s due in three weeks', 'Plan my sister’s birthday party for the 14th'];

export async function mount(el, { call, on, ui, go, detail, open: first }) {
  const { h, icon, button, note } = ui, sign = (name) => icon(...ICONS[name]);
  let view = await call('view'), whole = null, at = '', solo = false, gone = false, busyWith = null, again = false, composing = false, later = false, ticked = '';
  const typed = new Map(), folds = new Set(), say = new Map(); // what redrawing must not lose
  const page = h('div', { class: 'gl' }), room = el.closest?.('#page') || document.getElementById('page');
  const coming = (id = at) => view.planning.find((p) => p.id === id), summary = (id = at) => view.goals.find((g) => g.id === id);

  // --- keeping still what has not changed ---
  const key = (k, box) => {
    box.dataset.k = k;
    if (/^(?:INPUT|TEXTAREA)$/i.test(box.tagName || '') && box.type !== 'radio') {
      if (typed.has(k)) box.value = typed.get(k);
      box.addEventListener('input', () => typed.set(k, box.value));
    }
    return box;
  };
  // What is just leaving is a copy that fades, and none of them, see ../motion.js.
  const every = (what) => [...page.querySelectorAll(what)].filter((x) => !x.closest('.parting'));
  const find = (k) => every('[data-k]').find((x) => x.dataset.k === k);
  const fold = (k, title, ...body) => {
    const box = ui.fold(title, ...body);
    key(`fold/${k}`, box.querySelector('summary'));
    if (folds.has(k)) box.open = true;
    box.addEventListener('toggle', () => (box.open ? folds.add(k) : folds.delete(k)));
    return box;
  };
  let blocks = new Map();
  /** @param parts [[name, what it shows, () => element, (element) => brings it up to date by itself]], from top to bottom */
  function put(parts) {
    const was = document.activeElement, mine = page.contains(was) && was.tagName !== 'H1', hold = mine ? { k: was.dataset?.k, from: was.selectionStart, to: was.selectionEnd, block: was.closest('[data-block]')?.dataset.block } : null, next = new Map();
    // What they are at stays where it is on the screen, also when something above it grows.
    const under = (mine ? was : page.querySelector(':hover :not(:has(:hover)):hover'))?.closest?.('[data-k], [data-row]'), mark = under && { k: under.dataset.k, row: under.dataset.row, y: under.getBoundingClientRect().top };
    for (const [name, about, draw, renew] of parts) {
      const sig = JSON.stringify(about), old = blocks.get(name), mine = old?.sig === sig ? old : { sig, el: draw() };
      if (old === mine) renew?.(mine.el);
      mine.el.dataset.block = name;
      next.set(name, mine);
      if (old && old !== mine) old.el.replaceWith(mine.el);
    }
    for (const [name, b] of blocks) if (!next.has(name)) b.el.remove();
    let before = null;
    for (const { el: b } of next.values()) {
      if (before ? before.nextElementSibling !== b : page.firstElementChild !== b) page.insertBefore(b, before ? before.nextElementSibling : page.firstElementChild);
      before = b;
    }
    blocks = next;
    const there = mark && (under.isConnected ? under : every('[data-k], [data-row]').find((x) => (mark.k ? x.dataset.k === mark.k : x.dataset.row === mark.row)));
    if (there && room) room.scrollTop += there.getBoundingClientRect().top - mark.y;
    if (!hold || page.contains(document.activeElement)) return;
    // What had the keyboard is gone with its row: it goes on in the same part, or at the top.
    const to = (hold.k && find(hold.k)) || next.get(hold.block)?.el.querySelector('.btn.main, .btn, button') || page.querySelector('h1');
    to?.focus({ preventScroll: true });
    if (to?.dataset.k === hold.k && typeof hold.from === 'number') try { to.setSelectionRange(hold.from, hold.to); } catch {}
  }
  // On an open goal whole parts move, and in them only the steps: rows of two parts would run across one another.
  const rows = () => every(at ? '[data-block], li[data-row]' : '[data-block], [data-row]'), same = (x) => x.dataset.row || `block/${x.dataset.block}`;
  function draw({ still = false } = {}) {
    if (gone) return;
    if (composing) return void (later = true); // a letter that is being put together would be lost
    const parts = !at ? shelf() : coming() ? planning(coming()) : whole ? goal.blocks(whole, { back: !solo, ticked }) : null;
    ticked = '';
    if (!parts) return;
    if (at && solo && !coming()) parts.push(['new', 0, () => h('section', { class: 'group gl-more' }, h('h2', {}, 'Something else to get done?'), wishBox('What do you want to get done?'))]);
    page.dataset.show = at ? 'one' : 'list';
    if (still || !blocks.size) put(parts);
    else flow(page, () => put(parts), { rows, key: same });
  }
  const blank = () => { blocks = new Map(); page.replaceChildren(); };

  /** One look at a time; whatever is told meanwhile makes one more. */
  function load() {
    if (busyWith) return (again = true), busyWith;
    return (busyWith = (async () => {
      do {
        again = false;
        const id = at, [v, w] = await Promise.all([call('view').catch(() => null), id && !coming(id) ? call('get', id).catch(() => undefined) : null]);
        if (gone || !v) return;
        view = v;
        if (id !== at) { again = true; continue; }
        if (id && w) whole = w;
        else if (id && !coming(id) && summary(id)) { whole = await call('get', id).catch(() => null); if (gone) return; if (whole && id === at) folds.delete('steps'); } // the plan is there
        else if (id && w === null && !coming(id)) { solo ? home() : close(); continue; }
        draw();
      } while (again && !gone);
    })().finally(() => (busyWith = null)));
  }
  /** Asks the main process for something and draws what came of it. @returns what it said, or undefined when it could not */
  async function act(name, data, press) {
    try {
      const said = await (press ? ui.busy(press, () => call(name, data)) : call(name, data));
      if (!gone) await load();
      return said ?? true;
    } catch (e) {
      if (!gone) ui.toast(e.message), load();
    }
  }
  const toldUndo = (text) => { const id = at; ui.toast(text, whole?.undo && ['Undo', () => act('undo', id)]); };
  /** The one way in for every change by hand. @returns what it did, or undefined when it was refused */
  async function alter(ops, { press, quiet = false, ticked: by = '' } = {}) {
    const title = (id) => whole?.path.find((s) => s.id === id)?.title || '';
    const late = whole?.steps.flatMap((g) => g.list).filter((s) => s.late).map((s) => s.id);
    ticked = by;
    const did = await act('alter', { id: at, ops }, press);
    if (did === undefined) return;
    const no = did !== true && refusal(did);
    if (no) return void ui.toast(no);
    if (quiet) return did;
    const [{ op }] = ops, more = did !== true && (did.moved?.length || did.stale?.length || did.look?.length) && op !== 'move' ? ` ${touches(did, title, late, { room: whole.limit - whole.spent, made: true })}` : '';
    const words = { tick: ops[0].on ? 'Done.' : 'Open again.', move: 'Moved.', give: ops[0].who === 'you' ? 'It’s yours now.' : 'I’ll do it.', skip: ops[0].on ? 'Left out.' : 'Back in the plan.', drop: 'Deleted.', take: 'Good, it stays.', again: 'I’ll do it again.', due: 'The day is changed.', limit: 'The limit is changed.' }[op];
    if (words) toldUndo(`${words}${more}`);
    return did;
  }

  const toKey = () => key('to-settings', button('Add it in Settings', () => go('settings')));
  const state = () => ({ awake: view.awake !== false, offline: !!view.offline, key: view.key !== false, kept: view.kept !== false, now: Date.now() });
  /** From a dot on the path to its step. */
  function lead(id) {
    const done = whole.steps.find((g) => g.title === 'Done')?.list.some((s) => s.id === id);
    folds.add('steps').add(`step/${id}`);
    if (done) folds.add('steps/done');
    for (const [k, on_] of [['fold/steps', true], ['fold/steps/done', done]]) { const d = on_ && find(k)?.parentElement; if (d) d.open = true; }
    draw({ still: true });
    const row = page.querySelector(`li[data-step="${CSS.escape(id)}"]`);
    row?.scrollIntoView({ block: 'center' });
    find(`step/${id}`)?.focus({ preventScroll: true });
  }
  async function drop(w) {
    if (await act('drop', w.id) === undefined) return;
    ui.toast(`“${w.title}” is forgotten.`, ['Undo', () => act('undo', w.id).then((ok) => ok && open(w.id))]);
  }
  const lent = { ui, call, act, alter, key, find, fold, typed, folds, say, state, toKey, lead, drop, toldUndo, redraw: () => draw(), close: () => close(), made: made(ui, call) };
  const goal = one(lent);

  // --- all of them ---
  /** What they write is a wish; the plan is made meanwhile. */
  function wishBox(label) {
    const wish = key('wish', ui.input({ placeholder: label, 'aria-label': label, maxlength: '600', onkeydown: (e) => e.key === 'Enter' && !e.isComposing && start() })), press = key('plan', button('Plan it', () => start(), solo ? '' : 'flow'));
    async function start() {
      const text = wish.value.trim();
      if (!text) return wish.focus();
      const r = await act('start', { wish: text }, press);
      if (r === undefined) return;
      typed.delete('wish');
      wish.value = '';
      if (r.id && !gone) open(r.id);
    }
    return h('div', { class: 'gl-bar gl-new' }, wish, press);
  }
  function card(g) {
    const st = standing(g, state()), k = `open/${g.id}`;
    return key(k, h('button', { class: `gl-card${g.state === 'done' ? ' gl-past' : ''}`, 'data-row': k, onclick: () => open(g.id) },
      h('span', { class: 'gl-line1' }, h('b', { class: 'gl-title', dir: 'auto' }, g.title), h('span', { class: `gl-when${g.due && !g.due.sure ? ' gl-guess' : ''}` }, g.state === 'done' ? '' : dueLine(g.due))),
      g.path?.length > 0 && drawPath(ui, { ...g, path: g.path, span: g.span || { today: g.state === 'done' ? null : g.path.filter((s) => s.state === 'done').at(-1)?.x ?? 0 } }, { small: true }),
      h('span', { class: 'gl-line2' }, h('span', { class: 'gl-stand', 'data-is': st.tone }, h('i', { 'aria-hidden': 'true' }), st.text), g.next && g.state !== 'done' && h('span', { class: 'gl-then', dir: 'auto' }, `Next: ${g.next}`), g.private && h('span', {}, 'Private'), h('span', { class: 'gl-count' }, g.state === 'draft' ? many(g.all, 'step') : `${g.done} of ${g.all}`))));
  }
  function shelf() {
    const { goals, planning: plans } = view, open_ = goals.filter((g) => g.state !== 'done'), done = goals.filter((g) => g.state === 'done'), st = state();
    return [
      ['head', 0, () => ui.head('Goals', 'Say what you want to get done. I plan it, do my part and keep the rest in view.')],
      ['new', 0, () => wishBox('What do you want to get done?')],
      !st.key && ['key', 0, () => h('div', { class: 'gl-notes gl-room' }, h('div', {}, note('I need your OpenAI key to plan something.', 'tip'), toKey()))],
      view.kept === false && ['kept', 0, () => h('div', { class: 'gl-notes gl-room' }, note('I can’t save goals on this PC just now, so they stay only until I’m closed.', 'safe'))],
      !goals.length && !plans.length && ['none', 0, () => h('section', { class: 'group' }, h('div', { class: 'card' }, ui.empty('Nothing planned yet', 'A trip, a project, a party: say it in one sentence, with the day if you know it.', {
        mark: sign('goals'), says: SAYS.map((text) => ui.say(sign('spark'), text, () => { const wish = find('wish'); wish.value = text; typed.set('wish', text); wish.focus(); })) })))],
      open_.length + plans.length > 0 && ['going', [open_, plans, st.awake, st.offline, st.key], () => h('div', { class: 'gl-cards' }, ...plans.map((p) => key(`open/${p.id}`, h('button', { class: 'gl-card', 'data-row': `open/${p.id}`, onclick: () => open(p.id) }, h('span', { class: 'gl-line1' }, h('b', { class: 'gl-title', dir: 'auto' }, p.title || p.wish), h('span', { class: 'gl-when' }, p.due ? dueLine(p.due) : '')),
        h('span', { class: 'gl-line2' }, h('span', { class: 'gl-stand', 'data-is': p.trouble || p.question ? 'ask' : '' }, h('i', { 'aria-hidden': 'true' }), p.trouble ? 'No plan yet' : 'I’m planning it'), (p.trouble || p.question) && h('span', { class: 'gl-then', dir: 'auto' }, p.trouble || p.question))))), ...open_.map(card))],
      done.length > 0 && ['done', done, () => { if (!open_.length && !plans.length) folds.add('done'); return fold('done', `Done (${done.length})`, h('div', { class: 'gl-cards' }, ...done.map(card))); }],
    ].filter(Boolean);
  }

  // --- while the plan is made ---
  function planning(p) {
    const due = dueWords(p.due), stop = key('stop', button('Stop', () => act('drop', p.id, stop), 'quiet'));
    const answer = p.question && key('answer', ui.input({ maxlength: '300', placeholder: 'Your answer', 'aria-label': p.question })), send = p.question && key('answer/go', button('Answer', reply, 'main')), skip = p.question && key('answer/no', button('Not sure', () => act('say', { id: p.id, text: 'Not sure' }, skip), 'quiet'));
    async function reply() {
      const text = answer.value.trim();
      if (!text) return answer.focus();
      typed.delete('answer');
      if (await act('say', { id: p.id, text }, send) === undefined) typed.set('answer', text);
    }
    if (answer) answer.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && reply());
    return [
      !solo && ['back', 0, () => h('div', { class: 'gl-back' }, key('back', h('button', { class: 'btn quiet', onclick: () => close() }, icon('M14.5 6l-6 6 6 6'), 'All goals')))],
      ['plan-head', [p.title, p.wish, p.due], () => h('header', { class: 'gl-hero gl-early' }, h('div', { class: 'gl-top' }, h('div', { class: 'gl-name' }, h('h1', { tabindex: '-1', dir: 'auto' }, p.title || p.wish), p.title && p.wish && h('p', { class: 'gl-aim', dir: 'auto' }, `“${p.wish}”`)), p.due && h('div', { class: `gl-due${p.due.sure ? '' : ' gl-guess'}` }, h('b', {}, due.big), h('span', {}, `${due.small}${p.due.sure ? '' : ' · my guess'}`))), drawPath(ui, { path: [], state: 'draft', done: 0, all: 0 }, { small: true }))],
      p.trouble ? ['trouble', [p.trouble, state().key], () => { const b = state().key ? key('retry', button('Try again', () => act('start', { wish: p.wish, id: p.id }, b), 'main')) : key('to-settings', button('Add it in Settings', () => go('settings'), 'main')); return ui.notice({ what: 'There is no plan yet', means: p.trouble, acts: [key('stop', button('Forget it', () => act('drop', p.id), 'quiet')), b] }); }]
        : p.question ? ['question', p.question, () => h('section', { class: 'card gl-ask' }, h('h2', { dir: 'auto' }, p.question), h('div', { class: 'gl-bar' }, answer, skip, send))] : null,
      !p.trouble && ['bones', 0, () => h('section', { class: 'group' }, h('header', { class: 'gl-making' }, h('p', { role: 'status' }, 'I’m making the plan. That takes a moment.'), stop), h('div', { class: 'card gl-bones' }, ui.bones(3)))],
    ].filter(Boolean);
  }

  // --- opening one, and the way back ---
  async function open(id, { told = true } = {}) {
    const g = summary(id), p = coming(id);
    if (!g && !p) return at ? close() : void ui.toast('This goal is gone.');
    let w = null;
    if (!p) {
      try { w = await call('get', id); } catch (e) { return void ui.toast(e.message); }
      if (gone) return;
      if (!w) return void load();
    }
    const from = find(`open/${id}`), was = from && { title: held(from.querySelector('.gl-title')), path: from.querySelector('.gl-path') && held(from.querySelector('.gl-path')) };
    at = id;
    solo = false;
    whole = w;
    goal.reset();
    blank();
    draw({ still: true });
    if (room) room.scrollTop = 0;
    const h1 = page.querySelector('h1'), way = page.querySelector('.gl-path');
    if (was?.title) shared(was.title, h1);
    if (was?.path) shared(was.path, way);
    scene(null, [!was?.title && page.querySelector('.gl-top'), !was?.path && way, ...page.querySelectorAll(':scope > [data-block]:not([data-block=hero], [data-block=back])')].slice(0, 8));
    h1?.focus({ preventScroll: true });
    // The way back is kept as long as the window is open, so the name of a private one does not go into it.
    if (told) detail?.({ title: (g || p).private ? 'Private goal' : (g || p).title || 'New goal', key: id, close: () => home(), open: () => open(id, { told: false }) });
  }
  function home() {
    const was = at;
    at = '';
    solo = false;
    whole = null;
    goal.reset();
    blank();
    draw({ still: true });
    if (room) room.scrollTop = 0;
    scene(null, [...page.querySelectorAll(':scope > [data-block]')].slice(0, 6));
    (find(`open/${was}`) || page.querySelector('h1'))?.focus({ preventScroll: true });
  }
  const close = () => (home(), detail?.(null));

  page.addEventListener('compositionstart', () => (composing = true));
  page.addEventListener('compositionend', () => { composing = false; if (later) later = false, setTimeout(() => draw()); });
  el.append(page);
  on(() => load());
  const only = [...view.planning, ...view.goals], here = first && (summary(first) || coming(first)) ? first : '';
  if (here) await open(here);
  else if (only.length === 1 && only[0].state !== 'done') {
    at = only[0].id;
    solo = true;
    if (!coming()) whole = await call('get', at).catch(() => null);
    if (!whole && !coming()) at = '', solo = false;
    draw({ still: true });
  } else draw({ still: true });
  return () => { gone = true; };
}
