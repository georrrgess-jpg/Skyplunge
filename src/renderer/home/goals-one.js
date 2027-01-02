// One goal on the page "Goals", from top to bottom: what it is and how far, what waits for the user, what is next, what Bob has
// made, all steps, what he goes by, and what it may cost. Everything in it comes from the user, from a model or from the web,
// and is only ever shown as text. goals.js draws these blocks and keeps still what has not changed.
import { ICONS } from '../icons.js';
import { drawPath } from './goals-path.js';
import { swapText } from '../motion.js';
import { WAYS, cents, dayAfter, dueWords, ended, enough, limits, many, minutes, refusal, share, standing, touches, upper, why } from './goals-words.js';

const OVER = ['done', 'skipped'], WHO = { bob: 'Me', you: 'You', decide: 'Your choice' };
const IS = { going: 'I’m on it', part: 'Not all there', failed: 'Didn’t work', stale: 'Out of date', held: 'You stopped it', skipped: 'Left out' };
const ISO = /^\d{4}-\d\d-\d\d$/;

/** @param c what goals.js lends: { ui, call, act, alter, key, fold, typed, folds, redraw, say, made, state(), one() }  @returns the blocks of a goal */
export function one(c) {
  const { ui, key } = c, { h, icon, button } = ui, sign = (name) => icon(...ICONS[name]);
  const picks = new Map(); // step -> which option, or 'own'
  let editing = null, all = false; // { key: 'due' or the key of a fact }; all: every tile is shown
  const lateIn = (w) => w.steps.flatMap((g) => g.list).filter((s) => s.late).map((s) => s.id);
  const titleOf = (w) => (id) => w.path.find((s) => s.id === id)?.title || '';

  // --- what it is, and how far ---
  /** It stays the same element for as long as this goal is open, so that its dots can move. */
  function hero(first) {
    const h1 = h('h1', { tabindex: '-1', dir: 'auto' }), aim = h('p', { class: 'gl-aim', dir: 'auto' }), big = h('b', {}), small = h('span', {});
    const due = key('due', h('button', { class: 'gl-due', type: 'button', onclick: () => edit('due') }, big, small)), chip = h('span', {}), stand = h('span', { class: 'gl-stand' }, h('i', { 'aria-hidden': 'true' }), chip), count = h('span', {});
    const way = drawPath(ui, first, { pick: (id) => c.lead(id) });
    const el = h('header', { class: 'gl-hero' }, h('div', { class: 'gl-top' }, h('div', { class: 'gl-name' }, h1, aim), due), way, h('p', { class: 'gl-how' }, stand, count));
    el.set = (w, more) => {
      const words = w.state === 'done' ? { big: ended(w.early).split(', ')[0], small: ended(w.early).split(', ')[1] ? upper(ended(w.early).split(', ')[1]) : '' } : dueWords(w.due), st = standing(w, c.state());
      if (h1.textContent !== w.title) h1.textContent = w.title;
      aim.textContent = w.aim || '';
      aim.hidden = !w.aim;
      swapText(big, words.big);
      swapText(small, words.small);
      due.classList.toggle('gl-guess', !!w.due && !w.due.sure && w.state !== 'done');
      due.disabled = w.state === 'done';
      due.setAttribute('aria-expanded', String(editing?.key === 'due'));
      due.setAttribute('aria-label', w.state === 'done' ? `${words.big}. ${words.small}` : `${words.big} ${words.small}. ${w.due && !w.due.sure ? 'I guessed this day. ' : ''}Change the day`);
      if (w.state !== 'done' && due.dataset.tip === undefined) due.title = w.due && !w.due.sure ? 'I guessed this day. Press to change it.' : 'Change the day';
      stand.dataset.is = st.tone;
      swapText(chip, st.text);
      swapText(count, w.state === 'draft' ? many(w.all, 'step') : `${w.done} of ${many(w.all, 'step')} done${w.path.length > w.all ? `, ${w.path.length - w.all} left out` : ''}`);
      way.set(w, more);
      return el;
    };
    el.way = way;
    return el.set(first);
  }

  // --- changing a day or a fact: what it would touch is shown before it is kept ---
  function edit(k) {
    editing = editing?.key === k ? null : { key: k };
    c.typed.delete(`edit/${k}`);
    c.redraw();
    c.find(`edit/${k}`)?.focus();
  }
  function editor(w) {
    const k = editing.key, due = k === 'due', fact = due ? null : w.facts.find((f) => f.key === k), was = due ? w.due?.day || '' : String(fact?.value ?? ''), day = due || fact?.type === 'day' || ISO.test(was);
    const label = due ? `Which day is ${w.due?.is ? `the ${w.due.is}` : 'it'}?` : fact.label, guessed = due ? w.due && !w.due.sure : fact.from === 'guess';
    const box = key(`edit/${k}`, ui.input({ type: day ? 'date' : 'text', maxlength: day ? null : '160', value: was, min: due ? w.span?.day : null }));
    if (!c.typed.has(`edit/${k}`)) box.value = was;
    const ops = (value) => (due ? [{ op: 'due', day: value, from: 'said', sure: true }] : [{ op: 'set', key: k, value, from: 'said' }]);
    const told = h('p', { class: 'gl-touch', role: 'status' }), shut = () => { editing = null; c.typed.delete(`edit/${k}`); c.redraw(); c.find(due ? 'due' : `fact/${k}`)?.focus({ preventScroll: true }); };
    let asked = 0, timer;
    const same = () => box.value.trim() === was;
    const look = () => {
      clearTimeout(timer);
      const mine = ++asked, value = box.value.trim();
      keep.disabled = (same() && !guessed) || (!value && box.validity?.badInput === true);
      keep.textContent = same() && guessed ? 'It’s right' : !value ? 'Take it away' : 'Keep';
      if (same()) return void swapText(told, guessed ? 'I guessed this. Is it right?' : fact?.uses ? `${upper(many(fact.uses, 'step goes', 'steps go'))} by this.` : '');
      timer = setTimeout(async () => {
        const did = await c.call('try', { id: w.id, ops: ops(value) }).catch((e) => ({ error: e.message }));
        if (mine !== asked || !told.isConnected) return;
        swapText(told, did?.error || touches(did, titleOf(w), lateIn(w), { room: w.limit - w.spent }));
        keep.disabled = !!(did?.error || did?.refused?.length);
      }, 260);
    };
    const keep = key(`keep/${k}`, button('Keep', async () => {
      const value = box.value.trim(), did = await c.alter(ops(value), { press: keep, quiet: true });
      if (did === undefined) return; // it says why, and what was typed stays
      shut();
      c.toldUndo(did === true || !did ? 'Kept.' : touches(did, titleOf(w), lateIn(w), { room: w.limit - w.spent, made: true }));
    }, 'main'));
    box.addEventListener('input', look);
    box.addEventListener('keydown', (e) => (e.key === 'Enter' && !e.isComposing ? (e.preventDefault(), keep.disabled || keep.click()) : e.key === 'Escape' && (e.stopPropagation(), shut())));
    queueMicrotask(look);
    return h('div', { class: 'gl-edit card' }, ui.field(label, box), told, ui.acts({ quiet: key(`leave/${k}`, button('Leave it', shut, 'quiet')), main: keep }));
  }

  // --- before it begins ---
  function begin(w) {
    const his = w.path.filter((s) => s.who === 'bob').length, theirs = w.path.filter((s) => s.who === 'you').length, choices = w.path.filter((s) => s.who === 'decide').length;
    const share_ = (n, who, what) => n > 0 && h('div', { class: `gl-part gl-${who}` }, h('b', {}, String(n)), h('span', {}, what));
    const go = key('begin', button('Begin', () => c.act('begin', w.id, go).then((ok) => ok && ui.tell('I’ve begun.')), 'flow'));
    return h('section', { class: 'card gl-begin' },
      h('div', { class: 'gl-parts' }, share_(his, 'bob', his === 1 ? 'step is mine' : 'steps are mine'), share_(theirs, 'you', theirs === 1 ? 'step is yours' : 'steps are yours'), share_(choices, 'decide', choices === 1 ? 'thing you decide' : 'things you decide')),
      h('div', { class: 'gl-price' }, h('label', {}, `About ${cents(w.guess)}, never more than`, limitBox(w)), ui.acts({ quiet: key('later', button('Not now', () => c.act('later', w.id).then((ok) => ok && c.close()), 'quiet')), main: go })),
      h('p', { class: 'note' }, 'I never buy, book or send anything. Those steps are yours.'));
  }
  const limitBox = (w) => key('limit', ui.select('The most it may cost', limits(w).map((x) => [x, cents(x)]), w.limit, (usd) => c.alter([{ op: 'limit', usd }])));

  // --- what waits for the user ---
  const pickOf = (d) => (picks.has(d.id) ? picks.get(d.id) : d.options.length ? d.pick : 'own');
  function decision(w, d) {
    const name = `gl-${w.id}-${d.id}`, own = key(`own/${d.id}`, ui.input({ maxlength: '200', placeholder: d.options.length ? 'Something else' : 'What do you decide?', 'aria-label': d.options.length ? `Something else: ${d.question}` : d.question }));
    const set = (n) => (picks.set(d.id, n), box.querySelectorAll('.gl-own').forEach((x) => x.classList.toggle('gl-on', n === 'own')));
    const box = h('div', { class: 'gl-decide', role: d.options.length ? 'radiogroup' : 'group', 'aria-label': d.question, 'data-row': `decide/${d.id}` }, h('h3', { dir: 'auto' }, d.question),
      d.options.length > 0 && h('div', { class: 'gl-options' }, ...d.options.map((o, n) => h('label', { class: 'gl-option' }, key(`pick/${d.id}/${n}`, h('input', { type: 'radio', name, checked: pickOf(d) === n, onchange: () => (set(n), (own.value = ''), c.typed.delete(`own/${d.id}`)) })),
        h('span', {}, h('b', {}, h('span', { dir: 'auto' }, o.label), n === d.pick && h('em', {}, 'My pick')), o.why && h('small', { dir: 'auto' }, o.why))))),
      h('div', { class: `gl-own${pickOf(d) === 'own' ? ' gl-on' : ''}` }, own, key(`you/${d.id}`, button('You choose', () => c.alter([{ op: 'give', step: d.id, who: 'bob' }]), 'quiet'))));
    box.lastChild.lastChild.setAttribute('aria-label', `You choose, Bob: ${d.question}`);
    own.addEventListener('input', () => {
      const on = !!own.value.trim();
      set(on || !d.options.length ? 'own' : d.pick);
      box.querySelectorAll('input[type=radio]').forEach((r, n) => (r.checked = pickOf(d) === n));
    });
    own.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && c.find('take')?.click());
    return box;
  }
  async function take(w, press) {
    const list = [], open = [];
    for (const d of w.need.decisions) {
      const at = pickOf(d), text = c.typed.get(`own/${d.id}`)?.trim() || '';
      if (at !== 'own') list.push({ step: d.id, pick: at, label: d.options[at]?.label });
      else if (text) list.push({ step: d.id, text });
      else open.push(d);
    }
    if (!list.length) return c.find(`own/${open[0]?.id}`)?.focus();
    const did = await c.act('answers', { id: w.id, list }, press);
    if (did === undefined) return;
    for (const { step } of list) picks.delete(step), c.typed.delete(`own/${step}`);
    c.toldUndo(list.length === 1 ? 'Decided.' : 'All decided.');
  }
  function need(w) {
    const { decisions, steps, other } = w.need, stale = w.steps.flatMap((g) => g.list).filter((s) => s.state === 'stale'), title = titleOf(w);
    const press = decisions.length > 0 && key('take', button(decisions.length === 1 ? 'Take this' : 'Take these', () => take(w, press), 'main'));
    const line = (id, mark, words, sub, acts) => { const r = ui.row({ mark: sign(mark), title: words, sub, acts }); r.dataset.row = `need/${id}`; return r; };
    const b = (k, text, fn, kind = '') => { const x = key(k, button(text, () => fn(x), kind)); return x; };
    const others = other.map((o) => {
      if (o.kind === 'limit') {
        const usd = enough(w, o.usd), n = Number(o.text) || 1;
        return line('limit', 'money', `${many(n, 'step waits', 'steps wait')}: the ${cents(w.limit)} are used up`, `With ${cents(usd)} in all I could go on. So far it was ${cents(w.spent)}.`, [b('raise', `Allow ${cents(usd)}`, (x) => c.alter([{ op: 'limit', usd }], { press: x }), 'main')]);
      }
      if (o.kind === 'day') return line('day', 'calendar', `Your calendar has the ${w.due?.is || 'day'} ${/^\d/.test(o.text) ? `on ${o.text}` : o.text} now`, 'I can move the open steps to fit that day.', [b('moved', 'Use that day', (x) => c.alter([{ op: 'due', day: o.day, from: 'calendar', sure: true }], { press: x }), 'main')]);
      if (o.kind === 'over') return line('over', 'calendar', `The day is over${/\d/.test(o.text) ? `: it was on ${o.text}` : ''}`, 'What I found stays with it, under “Done”.', [b('end', 'Put it away', (x) => c.alter([{ op: 'end' }], { press: x }), 'main')]);
      return line('redo', 'clock', stale.length === 1 ? `The result of “${stale[0].title}” is out of date` : `${many(stale.length || 1, 'result is', 'results are')} out of date`, `${stale.length > 1 ? `${o.text}. ` : ''}Something ${stale.length === 1 ? 'it goes' : 'they go'} by has changed. Doing ${stale.length === 1 ? 'it' : 'them'} again costs about ${cents(o.usd)}.`,
        [b('fine', stale.length === 1 ? 'It’s still good' : 'They’re still good', (x) => c.alter(stale.map((s) => ({ op: 'take', step: s.id })), { press: x }), 'quiet'), b('redo', stale.length === 1 ? 'Do it again' : 'Do them again', (x) => c.act('redo', { id: w.id }, x), 'main')]);
    });
    const does = { take: (s, x) => c.alter([{ op: 'take', step: s.id }], { press: x }), again: (s, x) => c.alter([{ op: 'again', step: s.id }], { press: x }), mine: (s, x) => c.alter([{ op: 'give', step: s.id, who: 'you' }], { press: x }), skip: (s, x) => c.alter([{ op: 'skip', step: s.id, on: true }], { press: x }), press: (s, x) => c.act('press', { id: w.id, step: s.id }, x) };
    const words = steps.map((s) => line(s.id, s.state === 'failed' ? 'warn' : s.state === 'look' ? 'eye' : s.state === 'held' ? 'pause' : 'page', s.title || title(s.id), why(s),
      [...s.acts].reverse().map((a, n, list) => b(`${a}/${s.id}`, WAYS[a][s.state === 'look' && WAYS[a][1] ? 1 : 0], (x) => does[a](s, x), n === list.length - 1 ? 'main' : 'quiet'))));
    return h('section', { class: 'group gl-need' }, h('h2', {}, 'Needs you'),
      decisions.length > 0 && h('div', { class: 'card gl-decisions' }, ...decisions.map((d) => decision(w, d)), ui.acts({ main: press })),
      others.length + words.length > 0 && ui.card(...others, ...words));
  }

  // --- what is next ---
  function next(w) {
    const { yours, mine } = w.next, here = w.span?.day || '';
    const b = (k, text, fn, kind = '') => { const x = key(`${k}/${yours.id}`, button(text, () => fn(x), kind)); x.setAttribute('aria-label', `${text}: ${yours.title}`); return x; };
    const day = yours && (yours.day && yours.day <= here ? here : yours.day || here);
    const theirs = yours && h('div', { class: `card gl-yours${yours.late ? ' gl-late' : ''}`, 'data-row': `next/${yours.id}` }, h('small', { class: 'gl-kicker' }, 'Yours', yours.dayText && h('b', {}, yours.late ? `was for ${yours.dayText}` : upper(yours.dayText)), yours.minutes > 0 && h('span', {}, minutes(yours.minutes))),
      h('h3', { dir: 'auto' }, yours.title), yours.what && yours.what !== yours.title && h('p', { dir: 'auto' }, yours.what),
      ui.acts({ quiet: b('not', yours.day > here ? 'A day later' : 'Not today', (x) => c.alter([{ op: 'move', step: yours.id, day: dayAfter(day) }], { press: x }), 'quiet'), other: b('with', 'Do it with me', (x) => c.act('withMe', { id: w.id, step: yours.id }, x)), main: b('done', 'Done', (x) => c.alter([{ op: 'tick', step: yours.id, on: true }], { press: x, ticked: yours.id }), 'main') }));
    const his = mine.length > 0 && h('div', { class: 'gl-mine' }, ...mine.map((s) => h('div', { class: 'gl-bobs', 'data-is': s.state === 'going' ? 'going' : 'next', 'data-row': `mine/${s.id}` }, h('i', { 'aria-hidden': 'true' }), h('div', {},
      h('small', { class: 'gl-kicker' }, s.state === 'going' ? 'I’m on it' : 'Then I do this', s.state !== 'going' && s.dayText && h('b', {}, upper(s.dayText))), h('b', { class: 'gl-t', dir: 'auto' }, s.title), h('p', { class: 'gl-now', 'data-now': s.id, dir: 'auto' }, w.now?.[s.id] || '')))));
    return h('section', { class: 'group gl-next' }, h('h2', {}, 'Next'), h('div', { class: `gl-pair${yours && his ? '' : ' gl-alone'}` }, theirs, his));
  }

  // --- what he has made ---
  function brought(w) {
    const list = all || w.made.length <= 6 ? w.made : w.made.slice(0, 5);
    return h('section', { class: 'group gl-made' }, h('h2', {}, 'Made for you'), h('div', { class: 'gl-tiles' }, ...list.map((m) => c.made.tile(w.id, m)),
      list.length < w.made.length && key('all', h('button', { class: 'gl-tile gl-rest', onclick: () => { all = true; c.redraw(); } }, h('b', {}, `${w.made.length - list.length} more`)))));
  }

  // --- all steps ---
  const cuts = (w, id) => (w.cut || []).includes(titleOf(w)(id)) || (w.cut || []).includes(id);
  function step(w, s) {
    const k = `step/${s.id}`, open = c.folds.has(k), over = OVER.includes(s.state), fixed = w.state === 'done', m = w.made.find((x) => x.id === s.id);
    const ticks = s.who === 'you' && !fixed && w.state !== 'draft' && s.state !== 'skipped';
    const box = h('span', { class: `gl-sign gl-${s.who}`, 'data-is': s.state, 'aria-hidden': 'true' });
    const mark = ticks ? key(`tick/${s.id}`, h('button', { class: 'gl-tick', role: 'checkbox', 'aria-checked': String(s.state === 'done'), 'aria-label': s.title, onclick: () => c.alter([{ op: 'tick', step: s.id, on: s.state !== 'done' }], { ticked: s.id }) }, box)) : h('span', { class: 'gl-tick' }, box);
    const state = s.look ? 'Look again' : s.late ? 'Late' : s.press ? 'Waits for you' : IS[s.state] || (s.state === 'done' ? '' : s.tight ? 'Tight' : ''), says = [WHO[s.who], !over && s.dayText, s.answer && `“${s.answer}”`].filter(Boolean).join(' · ');
    const head = key(k, h('button', { class: 'gl-head', 'aria-expanded': String(open), onclick: () => { open ? c.folds.delete(k) : c.folds.add(k); c.redraw(); } },
      h('span', { class: 'gl-t', dir: 'auto' }, s.title, s.state === 'done' && h('span', { class: 'only-read' }, ' (done)')), h('small', { dir: 'auto' }, says), state && h('em', { 'data-tone': s.late || s.state === 'failed' ? 'late' : s.look || ['part', 'stale', 'held'].includes(s.state) ? 'ask' : '' }, state), icon(...ICONS.chevron)));
    const el = h('li', { class: `gl-step${over ? ' gl-over' : ''}${open ? ' gl-open' : ''}`, 'data-row': k, 'data-step': s.id }, mark, head);
    if (open) el.append(inside(w, s, m, over, fixed));
    return el;
  }
  function inside(w, s, m, over, fixed) {
    const name = titleOf(w), line = (what, ...rest) => h('p', { class: 'gl-line' }, h('b', {}, what), ' ', h('span', { dir: 'auto' }, ...rest));
    const b = (k, text, fn, kind = 'quiet') => { const x = key(`${k}/${s.id}/in`, button(text, () => fn(x), kind)); x.setAttribute('aria-label', `${text}: ${s.title}`); return x; };
    const op = (o, more) => (x) => c.alter([{ step: s.id, ...o }], { press: x, ...more });
    const day = !over && !fixed && s.who !== 'decide' && key(`day/${s.id}`, h('input', { type: 'date', class: 'input gl-day', 'aria-label': `Day for: ${s.title}`, value: s.day, min: w.span?.day }));
    // While the day is being typed it is a day already, so it counts once they have left the box.
    if (day) day.addEventListener('change', () => day.value && day.value !== s.day && (document.activeElement === day && !day.matches(':open') ? day.addEventListener('blur', () => day.value && day.value !== s.day && moved(), { once: true }) : moved()));
    if (day) day.addEventListener('keydown', (e) => e.key === 'Enter' && day.value && day.value !== s.day && moved());
    const moved = () => { const value = day.value; c.typed.delete(`day/${s.id}`); return c.alter([{ op: 'move', step: s.id, day: value }]); };
    const acts = fixed ? [] : [
      s.state === 'skipped' ? b('back', 'Put it back', op({ op: 'skip', on: false })) : !over && b('skip', 'Leave it out', op({ op: 'skip', on: true })),
      s.who === 'bob' && !over && b('mine', 'Take it over', op({ op: 'give', who: 'you' })), s.who === 'you' && !over && b('yours', 'Let Bob do it', op({ op: 'give', who: 'bob' })),
      s.who === 'bob' && ['done', 'part', 'failed', 'stale', 'held'].includes(s.state) && b('again', s.state === 'failed' || s.state === 'held' ? 'Try again' : 'Do it again', op({ op: 'again' })),
      s.who === 'decide' && s.state === 'done' && b('open', 'Decide again', op({ op: 'again' })),
      b('drop', 'Delete', op({ op: 'drop' }))].filter(Boolean);
    return h('div', { class: 'gl-inside' }, s.what && s.what !== s.title && !(s.waits && s.what.includes(s.waits)) && h('p', { class: 'gl-what', dir: 'auto' }, s.what),
      s.lack && !over && h('p', { class: 'gl-line' }, h('span', { dir: 'auto' }, s.lack)), !s.lack && s.why && !over && line('Why:', s.why), s.waits && line('Waits for:', s.waits), s.assumed && line('Decided by me:', s.answer || name(s.id)), !over && s.minutes > 0 && s.who === 'you' && line('Takes', minutes(s.minutes)),
      day && h('label', { class: 'gl-line gl-dayline' }, h('b', {}, 'Day:'), day), cuts(w, s.id) && ui.note('It doesn’t fit before the day. I would leave this one out.', 'wait'),
      ui.acts({ away: m && [key(`see/${s.id}`, button('See the result', () => c.made.read(w.id, m)))], quiet: acts }));
  }
  function steps(w) {
    const flat = w.steps.flatMap((g) => g.list), n = flat.length;
    const body = w.steps.map((g) => {
      const list = h('ul', { class: 'gl-steps' }, ...g.list.map((s) => step(w, s)));
      return g.title === 'Done' && w.state !== 'done' ? c.fold('steps/done', `Done (${g.list.length})`, list) : h('div', { class: 'gl-week', 'data-row': `week/${g.title}` }, h('h3', {}, g.title), list);
    });
    if (w.state === 'draft') return h('section', { class: 'group gl-all' }, h('h2', {}, 'The plan'), h('div', { class: 'card gl-weeks' }, ...body));
    return h('section', { class: 'group gl-all' }, c.fold('steps', `All ${many(n, 'step')}`, h('div', { class: 'card gl-weeks' }, ...body)));
  }

  // --- what he goes by ---
  function facts(w) {
    const chip = (f) => { const guess = f.from === 'guess'; return key(`fact/${f.key}`, h('button', { class: `gl-fact${guess ? ' gl-guess' : ''}`, 'aria-expanded': String(editing?.key === f.key), 'data-row': `fact/${f.key}`, onclick: () => edit(f.key) }, h('small', {}, f.label, guess && ' · my guess', f.from === 'calendar' && ' · from your calendar'), h('b', { dir: 'auto' }, f.value))); };
    return h('section', { class: 'group gl-facts' }, h('h2', {}, 'What I go by'), w.facts.length > 0 ? h('div', { class: 'gl-chips' }, ...w.facts.map(chip)) : h('p', { class: 'note' }, 'Nothing yet. Tell me what I should know.'));
  }
  function tellMe(w) {
    const box = key('say', ui.input({ maxlength: '600', placeholder: 'For example: make it cheaper, or add a visit to the museum', 'aria-label': 'What has changed?' })), press = key('say/go', button('Tell me', send)), word = c.say.get(w.id);
    async function send() {
      const text = box.value.trim();
      if (!text) return box.focus();
      c.say.delete(w.id);
      const r = await c.act('say', { id: w.id, text }, press, { quiet: true });
      if (r === undefined) return;
      c.typed.delete('say');
      const now = c.find('say');
      if (now) now.value = '';
      if (r?.said) c.say.set(w.id, { text: r.said, did: !!r.did }), ui.tell(r.said), c.redraw();
    }
    box.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && send());
    return h('div', { class: 'gl-say' }, h('div', { class: 'gl-bar' }, box, press), word && ui.note(word.text, word.did ? 'good' : 'tip'));
  }

  // --- what it costs, and its end ---
  function foot(w) {
    const drop = ui.sure('Forget it', 'The plan and my results here go for good. Your files stay.', 'Forget it', () => c.drop(w), { kind: 'quiet' });
    if (w.state === 'done') return h('section', { class: 'gl-foot gl-end' }, h('p', { class: 'note' }, `It cost ${cents(w.spent)}. If you keep it, you find it under “Done”.`), ui.acts({ quiet: drop, main: key('keep', button('Keep it', () => c.close(true), 'main')) }));
    const go = w.state === 'paused' ? key('go', button('Go on', () => c.act('go', w.id, go), 'main')) : w.state === 'on' && key('pause', button('Pause', () => c.act('pause', w.id, go)));
    const cal = w.state !== 'draft' && key('calendar', button('Put your days into the calendar', () => c.act('calendar', { id: w.id }, cal).then((n) => typeof n === 'number' && ui.toast(n ? `${upper(many(n, 'day'))} ${n === 1 ? 'is' : 'are'} in your calendar.` : 'They are in your calendar already.')), 'quiet'));
    const back = w.undo && key('undo', button('Undo the last change', () => c.act('undo', w.id, back), 'quiet'));
    return h('section', { class: `gl-foot${w.state === 'draft' ? ' gl-plain' : ''}` }, w.state !== 'draft' && h('div', { class: 'gl-cost' }, h('span', { class: 'gl-meter', style: `--part: ${Math.min(1, w.limit ? w.spent / w.limit : 0).toFixed(3)}`, 'aria-hidden': 'true' }), h('span', {}, share(w.spent, w.limit)), h('label', {}, 'Never more than', limitBox(w))),
      w.log?.length > 1 && c.fold('log', 'What happened', h('ul', { class: 'gl-log' }, ...[...w.log].reverse().slice(0, 30).map((l) => h('li', {}, h('time', {}, ui.ago(l.at, c.state().now)), h('span', { dir: 'auto' }, l.text))))),
      ui.acts({ away: [back, cal].filter(Boolean), quiet: drop, main: go || null }));
  }

  /** Something that holds for all of it, as one line. */
  function notes(w) {
    const { awake, offline, kept, key: has } = c.state(), active = w.state === 'on';
    return [
      w.state === 'paused' && ['Paused. I do nothing for it until you say so. Your own steps stay open.', 'wait'],
      active && !has && ['I need your OpenAI key for my steps. Until then you can go on with yours.', 'tip', c.toKey],
      active && has && offline && ['The line is down. I go on by myself when it is back.', 'wait'],
      active && has && !offline && !awake && ['I’m resting. I go on when I’m awake.', 'wait'],
      !kept && !w.private && ['I can’t save goals on this PC just now, so they stay only until I’m closed.', 'safe'],
      w.private && ['This goal is private: it stays only until I’m closed.', 'safe'],
      w.partial && ['I couldn’t see all of your calendar, so a day may be fuller than I think.', 'tip'],
    ].filter(Boolean);
  }

  const reset = () => { editing = null; all = false; picks.clear(); };
  /** The blocks, from top to bottom: [name, what it shows, () => element, (element) => brings it up to date] */
  function blocks(w, { back, ticked = '' } = {}) {
    if (editing && editing.key !== 'due' && !w.facts.some((f) => f.key === editing.key)) editing = null;
    const st = c.state(), done = w.state === 'done', draft = w.state === 'draft', told = notes(w), needs = w.need.decisions.length + w.need.steps.length + w.need.other.length > 0 && !draft;
    const top = { title: w.title, id: w.id }, foldsIn = (p) => [...c.folds].filter((f) => f.startsWith(p));
    return [
      back && ['back', 0, () => h('div', { class: 'gl-back' }, key('back', h('button', { class: 'btn quiet', onclick: () => c.close() }, icon('M14.5 6l-6 6 6 6'), 'All goals')))],
      ['hero', top.id, () => hero(w), (el) => el.set(w, { ticked })],
      editing?.key === 'due' && ['edit-due', [w.due, w.id], () => editor(w)],
      told.length > 0 && ['notes', told, () => h('div', { class: 'gl-notes' }, ...told.map(([t, k, more]) => h('div', {}, ui.note(t, k), more?.())))],
      draft && ['begin', [w.id, w.guess, w.limit, w.spent, w.path.map((s) => s.who)], () => begin(w)],
      needs && ['need', [w.id, w.need, w.limit], () => need(w)],
      !done && !draft && (w.next.yours || w.next.mine.length > 0) && ['next', [w.id, w.next, w.span?.day], () => next(w), (el) => el.querySelectorAll('[data-now]').forEach((p) => { swapText(p, w.now?.[p.dataset.now] || ''); })],
      w.made.length > 0 && ['made', [w.id, w.made, all], () => brought(w)],
      [w.state === 'draft' ? 'plan' : 'steps', [w.id, w.steps, w.cut, w.state, foldsIn('step/'), w.made.map((m) => m.id)], () => steps(w)],
      !done && ['facts', [w.id, w.facts, w.state, editing?.key], () => facts(w)],
      editing && editing.key !== 'due' && ['edit', [w.id, editing.key, w.facts.find((f) => f.key === editing.key)], () => editor(w)],
      !done && ['say', [w.id, c.say.get(w.id)], () => tellMe(w)],
      ['foot', [w.id, w.state, w.spent, w.limit, w.undo, w.log, Math.floor(st.now / 60e3)], () => foot(w)],
    ].filter(Boolean);
  }
  return { blocks, reset, hero };
}
