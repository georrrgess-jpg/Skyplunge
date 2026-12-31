// What one does on the Study page once it has begun: the quiz in all its ways, the pairs, the exam, and what came of each.
import { h, icon, button, acts, busy, keys, meter, seg, sure, tell, toast } from './kit.js';
import { ICONS } from '../icons.js';
import { calm, lasts } from '../ease.js';
import { flow, play } from '../motion.js';
import { coach, dial, dots, figure, options, pick, rich, stat, stats } from './learn.js';

const sign = (name) => icon(...ICONS[name]);
const MARK = { right: 'Right', almost: 'Almost', wrong: 'Not yet', none: 'Left open', unsure: 'You decide' }, TONE = { right: 'good', almost: 'almost', wrong: 'bad', none: 'open', unsure: 'note' };
const WAY = { choice: 'Multiple choice', truefalse: 'True or false', gap: 'Fill the gap', flip: 'Flashcard', type: '' };
const LETTERS = 'ABCDEF', ONWARD = 1300; // how long "Right" stays before the next one comes
const clock = (ms) => { const all = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`; };
const percent = (part) => `${Math.round(part * 100)}%`;
const typing = (e) => e.target?.matches?.('input, textarea, select');

/** @param o { call, show(fn): does it and draws what comes back, attempt(fn): does it and says what went wrong, can(): what else there is } */
export function player({ call, show, attempt, can }) {
  let was = '', step = '', timer = null, ticking = null, onkey = null, filled = '', result = null, only = true;
  const box = h('div', { class: 'sy-play' }), far = meter('How far you are');
  const quiet = () => (clearTimeout(timer), (timer = null));

  // --- why ----------------------------------------------------------------------------------------
  /** "Why?" and what came of it, below the card it is about. @param card { id, general, from } */
  function whyOf(card, { open = false } = {}) {
    const place = h('div', { class: 'st-why', 'aria-live': 'polite' }), ask = button('Why?', () => tellWhy(), 'quiet');
    ask.prepend(sign('bulb'));
    async function tellWhy(again = false) {
      quiet();
      const w = await busy(again ? place.querySelector('.btn') || ask : ask, () => attempt(() => call('why', { id: card.id, again })));
      if (!w?.why) return;
      const drawing = figure(w.figure), more = [w.doubt && h('p', { class: 'st-doubt' }, sign('warn'), h('span', {}, ...rich(w.doubt))), w.example && h('p', {}, h('strong', {}, 'For example: '), ...rich(w.example)), w.hook && h('p', {}, h('strong', {}, 'To remember it: '), ...rich(w.hook)), drawing];
      place.replaceChildren(coach('why', w.why, { more: [...more, h('small', { class: 'st-src' }, `${card.general ? 'This is' : 'This goes beyond your notes: it is'} general knowledge. Check what has to be exact.`), h('div', { class: 'acts' }, button('Explain it differently', () => tellWhy(true), 'quiet'), board(card))] }));
      ask.hidden = true;
    }
    if (open) tellWhy();
    return [ask, place];
  }
  function board(card) {
    const b = button('Show me on the board', () => (quiet(), attempt(async () => (await call('board', card.id), toast('I’m drawing it on the board.'), true))), 'quiet');
    b.prepend(sign('layout'));
    return b;
  }

  // --- one that has been answered -----------------------------------------------------------------
  /** The answer as it was given, with what would have been right. */
  function given(l) {
    if (l.way === 'choice' && l.options) return options(l.options, { chosen: Number.isInteger(l.picked) ? [l.picked] : [], right: [l.right] });
    const said = l.said && l.mark !== 'right' && l.way !== 'truefalse' ? h('p', { class: `st-said ${l.mark}` }, 'You said: ', h('span', {}, l.said)) : null;
    if (l.way === 'truefalse') return [h('p', { class: 'st-claim' }, ...rich(l.given)), h('p', { class: 'st-truth' }, l.truth ? 'That is true.' : ['That is false. It’s ', h('strong', {}, ...rich(l.a)), '.'], l.said && l.mark !== 'right' ? ` You said ${l.said.toLowerCase()}.` : '')];
    if (l.gap) return [h('p', { class: 'st-gap' }, ...rich(l.gap, { gap: () => h('strong', { class: 'filled' }, ...rich(l.a)) })), said];
    return [h('p', { class: 'st-a' }, ...rich(l.a)), said];
  }
  /** What is said about it, and where it stands. */
  function verdict(l) {
    const say = String(l.say || '').replace(/^(?:Right|Correct|Exactly|Not quite|Almost|Not this time|That’s right|Yes, that’s it|No, but it comes back)[.,]?\s*(?:It’s .*)?$/i, ''), source = l.from && !(l.gap && l.gap.replace(/_{3,}/g, l.a) === l.from);
    return coach(TONE[l.mark] || 'note', l.way === 'truefalse' || (l.mark === 'wrong' && say.includes(l.a)) ? '' : say, { title: MARK[l.mark], more: [source && h('p', { class: 'st-from' }, h('small', {}, l.general ? 'General knowledge' : 'Your notes'), ...rich(l.from)), l.general && !source && h('p', { class: 'st-from' }, h('small', {}, 'General knowledge'))] });
  }
  const mayBeRight = (l) => l.mark !== 'right' && l.said && !/^(?:choice|truefalse)$/.test(l.way);

  // --- the quiz -----------------------------------------------------------------------------------
  const answer = h('input', { class: 'input', type: 'text', maxlength: '600', placeholder: 'Say it or type it', 'aria-label': 'Your answer', autocomplete: 'off', spellcheck: 'false' });
  const act = (what) => () => show(() => call('act', what));
  const send = async (text = answer.value.trim()) => {
    if (!text) return answer.focus();
    answer.disabled = true;
    await show(() => call('answer', text));
    answer.disabled = false;
    if (box.contains(answer)) answer.focus();
  };
  answer.addEventListener('keydown', (e) => {
    const what = e.key === 'Enter' ? (e.ctrlKey ? 'blank' : 'send') : e.ctrlKey && e.key.toLowerCase() === 'h' ? 'hint' : e.ctrlKey && e.key === 'ArrowRight' && !answer.value ? 'skip' : '';
    if (!what) return;
    e.preventDefault();
    e.stopPropagation();
    if (what === 'send') send();
    else act(what)();
  });
  const onward = () => (quiet(), show(() => call('onward')));
  const hints = (...list) => h('span', { class: 'st-keys' }, ...list.map(([k, what]) => h('span', {}, keys(k), ` ${what}`)));

  function asking(q) {
    const help = (...more) => h('div', { class: 'st-help' }, ...more), hint = q.hint ? coach('hint', q.hint) : null;
    if (q.unsure) return [h('p', { class: 'st-own' }, 'The card says ', h('strong', {}, ...rich(q.unsure.a)), '. You said “', q.unsure.said, '”. Did you have it?'), judge()];
    if (q.way === 'choice') return [options(q.options, { onpick: (i) => send(LETTERS[i]), label: 'Which one is it?' }), hint, help(!hint && button('Hint', act('hint'), 'quiet'), button('Skip', act('skip'), 'quiet'), button('I don’t know', act('blank'), 'quiet'), h('span', { class: 'st-keys' }, h('span', {}, keys('A'), ' to ', keys(LETTERS[q.options.length - 1]))))];
    if (q.way === 'truefalse') return [h('p', { class: 'st-claim' }, ...rich(q.given)), h('div', { class: 'st-two' }, truth('True', 'check', 'true', 'T'), truth('False', 'close', 'false', 'F')), hint, help(!hint && button('Hint', act('hint'), 'quiet'), button('Skip', act('skip'), 'quiet'), button('I don’t know', act('blank'), 'quiet'))];
    return [q.gap && h('p', { class: 'st-gap' }, ...rich(q.gap)), hint, h('div', { class: 'st-answer' }, answer, button(q.checking ? 'Checking' : 'Check', () => send(), 'flow')),
      help(!hint && button('Hint', act('hint'), 'quiet'), button('Skip', act('skip'), 'quiet'), button('Show the answer', act('blank'), 'quiet'), hints(['Enter', 'check'], ['Ctrl+H', 'hint'], ['Ctrl+Enter', 'answer']))];
  }
  const truth = (words, mark, said, key) => { const b = h('button', { class: `st-truthy ${said}`, onclick: () => send(said) }, sign(mark), words, h('kbd', { 'aria-hidden': 'true' }, key)); return b; };
  /** They say themselves how it was. */
  const judge = () => h('div', { class: 'st-judge' }, ...[['no', 'Not yet', 'close', false], ['half', 'Almost', 'forward', 'almost'], ['yes', 'I knew it', 'check', true]].map(([cls, words, mark, yes], i) => h('button', { class: cls, onclick: () => show(() => call('mark', yes)) }, sign(mark), words, h('kbd', { 'aria-hidden': 'true' }, String(i + 1)))));
  function flip(q) {
    const face = [h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, q.topic), q.again && h('span', { class: 'tag' }, 'Once more')), h('h2', {}, ...rich(q.q))];
    if (!q.back) {
      const card = h('button', { class: 'sy-card st-flip fresh', onclick: act('flip'), 'aria-label': `${q.q} Turn the card` }, ...face, h('span', { class: 'sy-turn' }, sign('undo'), 'Turn it', keys('Space')));
      return [card, q.hint && coach('hint', q.hint), h('div', { class: 'st-help' }, !q.hint && button('Hint', act('hint'), 'quiet'), button('Skip', act('skip'), 'quiet'))];
    }
    return [h('div', { class: 'sy-card st-flip turned' }, ...face, h('p', { class: 'st-a' }, ...rich(q.back.a)), q.back.from && q.back.from !== q.back.a && h('p', { class: 'st-from' }, h('small', {}, q.back.general ? 'General knowledge' : 'Your notes'), ...rich(q.back.from))), judge(), h('div', { class: 'st-help' }, ...whyOf(q))];
  }
  function after(q, l) {
    const next = button('Continue', onward, 'flow'), right = l.mark === 'right';
    next.append(keys('Enter'));
    if (right && lasts(ONWARD) !== Infinity) timer = setTimeout(onward, lasts(ONWARD));
    setTimeout(() => next.focus?.({ preventScroll: true }));
    return h('div', { class: `sy-card done ${l.mark}`, onpointerdown: quiet }, h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, l.topic)), h('h2', {}, ...rich(l.q)), h('div', { class: 'st-given' }, given(l)), verdict(l),
      h('div', { class: 'sy-foot' }, ...whyOf(l), mayBeRight(l) && button('I was right', () => (quiet(), show(() => call('act', 'mine'))), 'quiet'), next));
  }
  function last(l) {
    return h('div', { class: `st-last ${l.mark}` }, h('span', { class: 'mark' }, sign({ right: 'check', almost: 'forward', none: 'more' }[l.mark] || 'close')),
      h('div', { class: 'grow' }, h('b', {}, MARK[l.mark]), h('p', {}, h('span', {}, ...rich(l.q)), ' ', h('strong', {}, ...rich(l.a))), l.from && h('details', {}, h('summary', {}, l.general ? 'Where that is from' : 'What your notes say'), h('q', {}, ...rich(l.from)))),
      mayBeRight(l) && button('I was right', () => show(() => call('act', 'mine')), 'quiet'));
  }
  function quiz(q) {
    const fresh = step !== `${q.step ?? q.id + q.done} ${!!q.held} ${!!q.back}`, had = answer.value, held = q.held && q.last, l = q.last;
    step = `${q.step ?? q.id + q.done} ${!!q.held} ${!!q.back}`;
    quiet();
    far.set(q.part ?? q.done / Math.max(1, q.done + q.left));
    far.setAttribute('aria-valuetext', `${q.done} done, ${q.left} to go`);
    if (fresh) tell(held ? `${MARK[l.mark]}. ${l.mark === 'right' ? '' : `It’s ${l.a}.`}` : q.back ? q.back.a : [!q.kind && l && `${MARK[l.mark]}. ${l.a}.`, q.q].filter(Boolean).join(' '));
    const card = held ? after(q, l) : q.way === 'flip' && !q.unsure ? flip(q)
      : h('div', { class: `sy-card${fresh ? ' fresh' : ''}` }, h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, q.topic), WAY[q.way] && h('span', { class: 'tag' }, WAY[q.way]), q.again && h('span', { class: 'tag' }, 'Once more')), h('h2', {}, ...rich(q.q)), h('div', { class: 'sy-ask' }, asking(q)));
    fill(h('div', { class: 'st-top' }, h('b', {}, q.name), far, h('span', {}, `${q.left} to go`), button('End', () => show(() => call('stop')), 'quiet')), ...[card].flat(), !held && !q.back && l ? last(l) : null);
    for (const b of box.querySelectorAll('.sy-card .btn')) if (q.checking) b.disabled = true;
    answer.value = fresh ? '' : had;
    if (!held) stay(() => (box.querySelector('.st-answer') ? answer : box.querySelector(q.back ? '.st-judge .yes' : '.option, .st-truthy, .st-judge .yes, .st-flip')));
    onkey = (e) => {
      if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return;
      const on = e.target?.closest?.('button, summary, a');
      if (held) {
        if (e.key === 'Enter' && !on) return onward(), true;
        return e.key.toLowerCase() === 'e' ? (box.querySelector('.sy-foot .btn')?.click(), true) : false;
      }
      if (q.back || q.unsure) { const i = ['1', '2', '3'].indexOf(e.key); return i >= 0 && (box.querySelectorAll('.st-judge button')[i]?.click(), true); }
      if (q.way === 'flip') return e.key === ' ' && !on && (act('flip')(), true);
      if (q.way === 'truefalse') { const said = { t: 'true', f: 'false', 1: 'true', 2: 'false' }[e.key.toLowerCase()]; return said && (send(said), true); }
      const i = q.way === 'choice' ? pick(e, q.options.length) : -1;
      return i >= 0 && (send(LETTERS[i]), true);
    };
  }

  /** What came of a round. */
  function over(r) {
    const missed = r.missed || [], part = r.done ? (r.right + r.almost / 2) / r.done : 0, l = r.last, text = String(r.text || '').replace(/^That’s it: [^.]*\. ?/, '');
    const again = (missed.length > 0 || r.wrong + r.almost > 0) && button('Practice what I missed', () => show(() => call('start', missed.length ? { ids: missed, way: 'learn' } : { pick: 'hard' })), 'main');
    return h('section', { class: 'st-over', 'aria-label': 'How it went' }, dial(part, [h('b', {}, percent(part)), h('span', {}, `${r.right} of ${r.done}`)], `${r.right} of ${r.done} right`),
      h('div', { class: 'grow' }, h('b', {}, r.wrong + r.almost ? `${r.right} of ${r.done} right` : `All ${r.done} right`), h('p', {}, text || `${r.name}, done for now.`), l && h('p', { class: 'st-lastly' }, sign(l.mark === 'right' ? 'check' : 'close'), h('span', {}, 'The last one: ', ...rich(l.q), ' ', h('strong', {}, ...rich(l.a)))),
        acts({ quiet: [button('Done', () => show(() => call('dismiss')), 'quiet'), l && mayBeRight(l) && button('I was right', () => show(() => call('mine')), 'quiet')], main: again })));
  }

  // --- pairs ---------------------------------------------------------------------------------------
  let held = null, slip = null;
  function pairs(p) {
    const at = Date.now() - p.ms, time = h('b', { role: 'timer', 'aria-label': 'Time' }, clock(p.ms)), found = p.left.filter((x) => x.done).length;
    if (step !== `pairs ${p.board}`) (held = slip = null), (step = `pairs ${p.board}`), tell(`Match ${p.left.length} pairs.`);
    far.set(p.done / p.all);
    far.setAttribute('aria-valuetext', `${p.done} of ${p.all} found`);
    const press = async (side, i) => {
      if (!held || held.side === side) return (held = held?.side === side && held.i === i ? null : { side, i }), (slip = null), lay(() => pairs(p));
      const q = side === 'q' ? i : held.i, a = side === 'a' ? i : held.i, got = await attempt(() => call('pair', { q, a }));
      held = null;
      if (!got?.view) return;
      slip = got.ok ? null : { q, a };
      tell(got.ok ? 'Right.' : 'Not those two.');
      show(async () => got.view);
    };
    const tile = (side) => (x, i) => {
      const b = h('button', { class: `st-tile${x.done ? ' met' : ''}${held?.side === side && held.i === i ? ' on' : ''}${slip?.[side] === i ? ' slip' : ''}`, 'aria-pressed': String(held?.side === side && held.i === i), onclick: () => press(side, i) }, h('i', { 'aria-hidden': 'true' }, x.done ? sign('check') : side === 'q' ? String(i + 1) : LETTERS[i]), h('span', {}, ...rich(x.text)));
      b.disabled = x.done;
      b.dataset.spot = side + i;
      return b;
    };
    const was = box.contains(document.activeElement) ? document.activeElement?.dataset?.spot : '';
    fill(h('div', { class: 'st-top' }, h('b', {}, p.name), far, h('span', {}, `${p.done} of ${p.all}`), time, button('End', () => show(() => call('unpair')), 'quiet')),
      h('div', { class: `sy-card st-pairs${found ? '' : ' fresh'}` }, h('div', {}, ...p.left.map(tile('q'))), h('div', {}, ...p.right.map(tile('a')))),
      h('p', { class: 'st-note' }, p.boards > 1 ? `Round ${p.board + 1} of ${p.boards}. ` : '', p.best ? `Your best so far: ${clock(p.best)}. ` : '', 'Press a question, then its answer.'));
    if (was) [...box.querySelectorAll('.st-tile')].find((b) => b.dataset.spot === was)?.focus({ preventScroll: true });
    if (!was || box.querySelector(`[data-spot="${was}"]`)?.disabled) stay(() => box.querySelector('.st-tile:not(:disabled)'));
    tick(() => (time.textContent = clock(Date.now() - at)));
    onkey = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const q = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : -1, a = LETTERS.indexOf(e.key.toUpperCase());
      if (q >= 0 && p.left[q] && !p.left[q].done) return press('q', q), true;
      return e.key.length === 1 && a >= 0 && p.right[a] && !p.right[a].done && (press('a', a), true);
    };
  }
  const paired = (r) => h('section', { class: 'st-over', 'aria-label': 'How it went' }, dial(r.first / r.n, [h('b', {}, clock(r.ms)), h('span', {}, `${r.n} pairs`)], `${r.n} pairs in ${clock(r.ms)}`),
    h('div', { class: 'grow' }, h('b', {}, r.record ? 'Your best so far' : 'All pairs found'), h('p', {}, `${r.first} of ${r.n} at the first go. ${r.missed.length ? 'What you mixed up comes back sooner.' : ''}`),
      acts({ quiet: button('Done', () => show(() => call('dismiss')), 'quiet'), other: r.missed.length > 0 && button('Practice the mixed up ones', () => show(() => call('start', { ids: r.missed, way: 'learn' }))), main: button('Once more', () => show(() => call('start', { id: r.decks.length === 1 ? r.decks[0] : undefined, way: 'pairs' })), 'main') })));

  // --- the exam ------------------------------------------------------------------------------------
  const line = h('textarea', { class: 'input', rows: '2', maxlength: '1000', placeholder: 'Your answer', 'aria-label': 'Your answer', spellcheck: 'false' });
  let writing = null;
  line.addEventListener('input', () => (clearTimeout(timer), (timer = setTimeout(() => writing?.keep(), 900)))); // so that it is there when the time is up
  line.addEventListener('keydown', (e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), writing?.on()));
  function exam(x) {
    const { item, i, n } = x, until = Date.now() + (x.left || 0), fresh = step !== `exam ${x.id} ${i}`, last = i === n - 1, open = n - x.answered, words = item.way === 'type' || item.way === 'gap';
    step = `exam ${x.id} ${i}`;
    if (x.marking) return fill(h('section', { class: 'st-marking', role: 'status' }, h('i', {}), h('h2', {}, 'Marking your exam'), h('p', {}, 'What is plain I mark here. The open answers go out in one question.')));
    const put = (text) => call('reply', { i, text }), keep = async () => { if (words && line.value.trim() !== item.said) await attempt(() => put(line.value.trim())); };
    const to = (k) => async () => (clearTimeout(timer), await keep(), show(() => call('turn', k))), hand = async () => (clearTimeout(timer), await keep(), show(() => call('hand')));
    const time = h('b', { class: 'sy-time', role: 'timer', 'aria-label': 'Time left' }), foot = open > (words && !item.said ? 1 : 0) ? sure('Hand it in', `${open} ${open === 1 ? 'question is' : 'questions are'} still open.`, 'Hand it in', hand, { kind: last ? 'main' : 'quiet', no: 'Go on' }) : button('Hand it in', hand, 'flow');
    if (fresh) (line.value = item.said), tell(`Question ${i + 1} of ${n}. ${item.q}`);
    const chosen = item.way === 'choice' ? (item.picked === null ? [] : [item.picked]) : item.picked === null ? [] : [item.picked ? 0 : 1];
    const choose = (k) => show(() => put(item.way === 'choice' ? LETTERS[k] : k ? 'false' : 'true'));
    fill(h('div', { class: 'st-top' }, h('b', {}, x.name), h('span', { class: 'grow' }, `${x.answered} of ${n} answered`), x.left !== null && time, sure('Leave', 'Nothing of it will count.', 'Leave it', () => show(() => call('quit')), { kind: 'quiet', no: 'Stay' })),
      dots(x.list.map((d) => ({ state: d.done ? 'done' : '' })), i, (k) => to(k)()),
      h('div', { class: `sy-card${fresh ? ' fresh' : ''}` }, h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, `Question ${i + 1}`), h('span', { class: 'tag' }, item.topic)), h('h2', {}, ...rich(item.q)),
        h('div', { class: 'sy-ask' }, item.way === 'choice' ? options(item.options, { chosen, onpick: choose }) : item.way === 'truefalse' ? [h('p', { class: 'st-claim' }, ...rich(item.given)), options(['True', 'False'], { chosen, onpick: choose })] : [item.gap && h('p', { class: 'st-gap' }, ...rich(item.gap)), line])),
      h('div', { class: 'sy-foot' }, i > 0 && button('Back', to(i - 1), 'quiet'), h('span', { class: 'grow' }), foot, !last && button('Next', to(i + 1), open ? 'main' : '')));
    writing = { keep, on: () => (last ? keep().then(() => show(() => call('view'))) : to(i + 1)()) };
    stay(() => (words ? line : box.querySelector('.option.on') || box.querySelector('.option')));
    const count = () => { const left = until - Date.now(); time.textContent = clock(left); time.classList.toggle('soon', left < 60e3); };
    if (x.left !== null) count(), tick(count);
    onkey = (e) => {
      if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowRight' && !last && !e.target?.closest?.('.options')) return to(i + 1)(), true;
      if (e.key === 'ArrowLeft' && i > 0 && !e.target?.closest?.('.options')) return to(i - 1)(), true;
      const k = words ? -1 : pick(e, item.way === 'choice' ? item.options.length : 2);
      return k >= 0 && (choose(k), true);
    };
  }

  /** The result of an exam: the score, the topics, and every question with the right answer. */
  async function examined(id) {
    if (result?.id !== id) (result = await attempt(() => call('result', id))), (only = !!result?.missed?.length);
    if (!result) return void show(() => call('shut'));
    lay(review);
    stay(() => box.querySelector('h1'));
  }
  function review() {
    const r = result, deck = r.decks?.length === 1 ? r.decks[0] : undefined, weak = r.topics.filter((t) => t.part < 0.8).map((t) => t.topic);
    step = `result ${r.id}`;
    const items = r.items.map((x, i) => ({ ...x, i })).filter((x) => !only || x.mark !== 'right');
    const settle = (x, mark) => async () => ((result = (await attempt(() => call('settle', { id: r.id, i: x.i, mark }))) || r), Object.assign(result, { items: result.items.map((y, k) => ({ ...y, why: r.items[k].why, there: r.items[k].there })) }), review());
    const make = can().sheet && r.missed.length > 0 && button('Make a worksheet of it', () => busy(make, () => attempt(async () => (toast(await call('sheet', { id: deck, topics: weak, ids: r.missed })), true))));
    fill(h('section', { class: 'st-over st-exam', 'aria-label': 'How the exam went' }, dial(r.part, [h('b', {}, percent(r.part)), h('span', {}, 'of all')], `${percent(r.part)} of all points`),
      h('div', { class: 'grow' }, h('h1', { tabindex: '-1' }, r.late ? 'Time is up' : r.part >= 0.9 ? 'That went very well' : r.part >= 0.7 ? 'That went well' : 'There is some way to go'), h('p', {}, `${r.name}, ${r.items.length} questions in ${clock(r.ms)}${r.minutes ? ` of ${r.minutes}:00` : ''}.`),
        stats(stat(r.right, 'right', 'good'), r.almost > 0 && stat(r.almost, 'almost'), r.wrong > 0 && stat(r.wrong, 'not yet', 'bad'), r.none > 0 && stat(r.none, 'left open'), r.unsure > 0 && stat(r.unsure, 'for you to judge')))),
    h('section', { class: 'group' }, h('h2', {}, 'By topic'), h('div', { class: 'card st-topics' }, ...r.topics.map((t) => h('div', { class: t.part < 0.5 ? 'low' : t.part >= 0.8 ? 'good' : '' }, h('span', {}, t.topic), meter(t.topic, t.part), h('b', {}, `${t.right} of ${t.all}`))))),
    h('div', { class: 'sy-foot st-next' }, button('Done', () => ((result = null), show(() => call('shut'))), 'quiet'), h('span', { class: 'grow' }), make, r.missed.length > 0 && button('Practice what I missed', () => ((result = null), show(async () => (await call('shut'), call('start', { ids: r.missed, way: 'learn' })))), 'flow')),
    h('section', { class: 'group' }, h('h2', {}, 'Every question', r.missed.length > 0 && r.missed.length < r.items.length && seg('Which questions', [[true, 'What I missed'], [false, 'All']], only, (v) => ((only = v), lay(review)))),
      h('div', { class: 'st-review' }, ...items.map((x) => h('article', { class: `sy-card done ${x.mark}` }, h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, `Question ${x.i + 1}`), h('span', { class: 'tag' }, x.topic)), h('h3', {}, ...rich(x.q)), h('div', { class: 'st-given' }, given(x)), verdict(x),
        x.there !== false && h('div', { class: 'sy-foot' }, ...(x.mark === 'unsure' ? [h('span', { class: 'grow' }, 'I can’t tell. Did you have it?'), button('No', settle(x, 'wrong')), button('Almost', settle(x, 'almost')), button('Yes', settle(x, 'right'))] : [...whyOf(x), mayBeRight(x) && button('I was right', settle(x, 'right'), 'quiet')])))))));
  }

  // --- all of it -----------------------------------------------------------------------------------
  /** The next picture of the table goes on from the last: the card stays and grows, what is on both keeps its place, and words that
   *  are others fade. It is built anew each time, so that what belongs together is told by its kind, its place, and by the question. */
  function fill(...kids) {
    for (const el of kids) if (el && /\b(?:sy-card|st-over|st-last)\b/.test(el.className)) el.classList.add('ground');
    box.replaceChildren(...kids.filter(Boolean));
    const to = far.firstElementChild?.style.scale; // put in anew, it would not go there by itself
    if (filled && to !== filled && far.isConnected && !calm()) play(far.firstElementChild, [{ scale: filled }, { scale: to }]);
    filled = to;
  }
  /** @param fn builds what comes. The bar and the line one writes in are taken over by it, so that it all begins in here. */
  const lay = (fn) => flow(box, fn, { rows: parts, key: named, many: 40 });
  const THIN = '.sy-ask, .st-given'; // these only hold what is in them
  const DEEP = '.st-top, .options, .st-help, .st-two, .st-judge, .st-answer, .sy-foot, .st-pairs, .st-pairs > div, .st-tags';
  const parts = () => {
    const all = [];
    const into = (el) => { for (const kid of el.children) (kid.matches(THIN) || all.push(kid)) && kid.matches(`.sy-card, ${THIN}, ${DEEP}`) && into(kid); };
    into(box);
    return all.length > 90 ? [...box.children] : all; // the whole of an exam is a page to read
  };
  const named = (el) => {
    if (el === answer || el === line || el === far) return el;
    if (el.dataset.spot) return el.dataset.spot + el.textContent; // one of the pairs
    const kind = el.tagName + (el.classList[0] === 'btn' ? el.textContent : /^[A-Z]*$/.test(el.classList[0] || '') ? '' : `.${el.classList[0]}`);
    const up = el.parentElement.matches(THIN) ? el.parentElement.parentElement : el.parentElement, mine = up === box ? '' : named(up);
    if (el.matches('.st-top, .sy-card, .st-tags, .st-top *')) return mine + kind + (up === box ? '' : el.matches('.tag, b:not([role]), .btn') ? el.textContent : ''); // these stay, whatever is asked
    const asked = el.closest('.sy-card')?.querySelector('h2')?.textContent || '';
    return `${mine}${kind}${el.matches('.option, .st-truthy, .st-judge *') ? el.textContent : ''}${asked}`;
  };
  /** The keyboard goes to where one answers, unless it is somewhere already. A dialog that closes takes it along: then once more. */
  const stay = (where) => {
    const go = () => box.contains(document.activeElement) || where()?.focus?.({ preventScroll: true });
    setTimeout(go);
    setTimeout(() => (document.activeElement === document.body ? go() : 0), 260);
  };
  function tick(fn) {
    clearInterval(ticking);
    ticking = setInterval(fn, 500);
  }
  /** The keys that the card on the table listens to. */
  const heard = (e) => {
    if (e.defaultPrevented || !box.isConnected || document.querySelector('dialog[open]')) return;
    if (onkey?.(e)) e.preventDefault();
  };
  document.addEventListener('keydown', heard);

  /** @returns what is on now, or null when there is nothing; what has not changed is not drawn anew */
  function draw(state) {
    const { quiz: q, pairs: p, exam: x } = state, id = !q && !p && !x && state.examined;
    if (!q && !p && !x && !id) return (was = step = ''), (onkey = null), quiet(), clearInterval(ticking), (result = null), null;
    const now = JSON.stringify([q, p && { ...p, ms: 0 }, x && { ...x, left: 0 }, id], (k, v) => (k === 'why' ? undefined : v));
    if (now === was) return box;
    was = now;
    if (x && !x.marking && step === `exam ${x.id} ${x.i}` && document.activeElement === line) return box; // not while they write
    clearInterval(ticking);
    onkey = null;
    if (q) lay(() => quiz(q));
    else if (p) lay(() => pairs(p));
    else if (x) lay(() => exam(x));
    else examined(id);
    return box;
  }
  const leave = () => (quiet(), clearInterval(ticking), document.removeEventListener('keydown', heard));
  return { draw, over, paired, whyOf, leave };
}
