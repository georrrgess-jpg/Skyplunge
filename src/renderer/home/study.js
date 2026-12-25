// The study coach: notes go in, decks with what is due today, and the quiz itself with one big card.
import { ICONS } from '../icons.js';

if (!document.querySelector('link[href="home/study.css"]')) {
  await new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
    link.setAttribute('href', 'home/study.css');
    document.head.append(link);
  });
}
const LARGEST = 40e6; // bytes of a dropped file
const MOST = 40; // cards of a deck, until more are asked for
const cards = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MARK = { right: 'Right', almost: 'Almost', wrong: 'Not yet' };

export async function mount(el, { call, on, ui }) {
  const { h, row, button } = ui, sign = (name) => ui.icon(...ICONS[name]);
  let state = await call('view'), open = null, list = [], editing = null, adding = false, back = null, sure = null, timer = null, every = false;
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const show = async (fn) => {
    const next = await attempt(fn);
    if (next?.decks) (state = next), draw();
    return next;
  };

  // --- notes in -----------------------------------------------------------------------------------
  const name = h('input', { class: 'input', type: 'text', maxlength: '80', placeholder: 'Name, such as Biology chapter 3', 'aria-label': 'Name of the deck' });
  const text = h('textarea', { class: 'input', rows: '4', placeholder: 'Paste your notes here, or drop a file', 'aria-label': 'Your notes', oninput: () => ready() });
  const makeIt = button('Make cards', () => add(), 'main'), pick = button('Choose a file', () => attempt(() => call('file', { into: open })));
  const ready = () => (makeIt.disabled = !text.value.trim() || !!state.making || !state.hasKey);
  async function add() {
    const data = { text: text.value, name: name.value.trim(), into: open };
    makeIt.disabled = true;
    if (await attempt(() => call('text', data))) text.value = name.value = '';
    ready();
  }
  pick.prepend(sign('folder'));
  const intake = h('section', { class: 'st-in' }, name, text, h('div', { class: 'st-in-foot' }, h('span', {}, sign('lock'), 'The text goes to OpenAI once. Your notes and cards stay on this PC.'), pick, makeIt));
  const over = (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    intake.classList.toggle('over', e.type !== 'drop');
  };
  async function dropped(e) {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    over(e);
    if (state.making) return ui.toast('I’m still making the cards before these.');
    if (file.size > LARGEST) return ui.toast('That file is too large for me.');
    await attempt(async () => call('drop', { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), into: open }));
  }
  el.addEventListener('dragover', over);
  el.addEventListener('dragleave', (e) => !el.contains(e.relatedTarget) && intake.classList.remove('over'));
  el.addEventListener('drop', dropped);

  // --- the quiz -----------------------------------------------------------------------------------
  const answer = h('input', { class: 'input', type: 'text', maxlength: '600', placeholder: 'Say it or type it', 'aria-label': 'Your answer', autocomplete: 'off', spellcheck: 'false' });
  const send = async () => {
    const said = answer.value.trim();
    if (!said) return answer.focus();
    answer.disabled = true;
    await show(() => call('answer', said));
    answer.disabled = false;
    answer.value = '';
    answer.focus();
  };
  answer.addEventListener('keydown', (e) => {
    const act = e.key === 'Enter' ? (e.ctrlKey ? 'blank' : 'send') : e.ctrlKey && e.key.toLowerCase() === 'h' ? 'hint' : e.ctrlKey && e.key === 'ArrowRight' && !answer.value ? 'skip' : '';
    if (!act) return;
    e.preventDefault();
    if (act === 'send') send();
    else show(() => call('act', act));
  });
  const quizBox = h('div', { class: 'st-quiz' });
  let shownCard = '';

  function last(l) {
    return h('div', { class: `st-last ${l.mark}`, role: 'status' },
      h('div', { class: 'grow' }, h('b', {}, MARK[l.mark]), h('p', {}, h('span', {}, l.q), ' ', h('strong', {}, l.a)),
        l.from && h('details', {}, h('summary', {}, 'What your notes say'), h('q', {}, l.from))),
      l.mark !== 'right' && l.said ? button('I was right', () => show(() => call('act', 'mine')), 'quiet') : null);
  }
  function quiz(q) {
    const all = q.done + q.left, fill = h('i', {}), act = (what) => () => show(() => call('act', what)).then(() => answer.focus());
    fill.style.width = `${(q.done / Math.max(1, all)) * 100}%`;
    const fresh = shownCard !== q.id + q.done, had = answer.value, focused = document.activeElement === answer || fresh;
    shownCard = q.id + q.done;
    quizBox.replaceChildren(
      h('div', { class: 'st-top' }, h('b', {}, q.name), h('span', { class: 'st-far', role: 'img', 'aria-label': `${q.done} done, ${q.left} to go` }, fill), h('span', {}, `${q.left} to go`), button('End quiz', () => show(() => call('stop')), 'quiet')),
      h('div', { class: `st-card${fresh ? ' fresh' : ''}` },
        h('div', { class: 'st-tags' }, h('span', { class: 'tag' }, q.topic), q.again && h('span', { class: 'tag' }, 'Once more')),
        h('h2', { 'aria-live': 'polite' }, q.q),
        q.unsure
          ? h('div', { class: 'st-own' }, h('p', {}, 'The card says ', h('strong', {}, q.unsure.a), '. You said “', q.unsure.said, '”. Did you have it?'),
            h('div', {}, button('Yes', () => show(() => call('mark', true)), 'main'), button('Almost', () => show(() => call('mark', 'almost'))), button('No', () => show(() => call('mark', false)))))
          : [q.hint && h('p', { class: 'st-hint' }, sign('spark'), q.hint),
            h('div', { class: 'st-answer' }, answer, button(q.checking ? 'Checking' : 'Check', send, 'main')),
            h('div', { class: 'st-help' }, button('Hint', act('hint'), 'quiet'), button('Skip', act('skip'), 'quiet'), button('Show the answer', act('blank'), 'quiet'), h('span', {}, ...[['Enter', 'check'], ['Ctrl+H', 'hint'], ['Ctrl+Enter', 'answer']].map(([k, what]) => h('span', {}, ui.keys(k), ` ${what}`))))]),
      q.last ? last(q.last) : '');
    for (const b of quizBox.querySelectorAll('.st-card .btn')) b.disabled = q.checking;
    answer.value = fresh ? '' : had;
    if (focused && !q.unsure) setTimeout(() => answer.focus({ preventScroll: true }));
  }
  const result = (r) => h('section', { class: 'st-over' }, h('div', { class: 'grow' }, h('b', {}, `${r.right} of ${r.done} right`), h('p', {}, r.text.replace(/^That’s it: [^.]*\. ?/, '') || r.name)), r.wrong + r.almost > 0 && button('Ask me those again', () => show(() => call('start', { pick: 'hard' })), 'main'), button('Done', () => show(() => call('dismiss'))));

  // --- the decks ----------------------------------------------------------------------------------
  function start(d, kind = '') {
    const due = d.all > 0;
    return button(due ? 'Quiz me' : 'Practise', () => show(() => call('start', { id: d.id, all: !due })), kind);
  }
  const facts = (d) => [d.all ? `${d.all} today` : 'Nothing due today', cards(d.count), d.exam && `exam ${d.exam.text}`].filter(Boolean).join(' · ');
  const topicBars = (d) => h('div', { class: 'st-topics' }, ...d.topics.map((t) => {
    const fill = h('i', { class: t.strength === null ? 'none' : t.weak ? 'weak' : '' }), how = t.strength === null ? 'Not asked yet' : `${Math.round(t.strength * 100)}%`;
    fill.style.width = `${Math.max(3, (t.strength || 0) * 100)}%`;
    return h('div', {}, h('span', {}, t.topic), h('span', { class: 'st-track', 'aria-hidden': 'true' }, fill), h('b', {}, how, t.weak && h('small', {}, ' comes up more')));
  }));

  async function enter(id) {
    open = id;
    editing = sure = null;
    adding = every = false;
    list = id ? (await attempt(() => call('cards', id))) || [] : [];
    draw();
    document.getElementById('page')?.scrollTo?.(0, 0);
  }
  const refresh = async () => open && ((list = (await attempt(() => call('cards', open))) || []), draw());
  function offerBack(what) {
    back = what;
    clearTimeout(timer);
    timer = setTimeout(() => ((back = null), draw()), 12000);
    draw();
  }
  const undo = () => back && ui.group('', row({ title: back, acts: [button('Undo', async () => ((back = null), await attempt(() => call('undo')), await refresh(), draw()))] }));

  /** A card being written, new or not. */
  function editor(c = {}) {
    const box = (label, value, placeholder = '') => {
      const i = h('input', { class: 'input', type: 'text', maxlength: '400', placeholder, 'aria-label': label });
      i.value = value || '';
      return i;
    };
    const q = box('Question', c.q, 'Question'), a = box('Answer', c.a, 'Answer'), also = box('Also right', (c.also || []).join('; '), 'Also right, with ; between them'), hint = box('Hint', c.hint, 'Hint'), topic = box('Topic', c.topic, 'Topic');
    const close = () => ((editing = null), (adding = false), draw());
    const save = async () => (await attempt(() => call('put', { deck: open, id: c.id, q: q.value, a: a.value, also: also.value.split(';').map((x) => x.trim()).filter(Boolean), hint: hint.value, topic: topic.value }))) && ((editing = null), (adding = false), refresh());
    const form = h('div', { class: 'st-edit', onkeydown: (e) => (e.key === 'Escape' ? close() : e.key === 'Enter' && e.target.matches('input') && save()) }, q, a, also, h('div', {}, hint, topic), h('div', { class: 'acts' }, button('Cancel', close, 'quiet'), button('Save', save, 'main')));
    setTimeout(() => q.focus());
    return form;
  }

  function deckView(d) {
    const title = h('input', { class: 'input', type: 'text', maxlength: '80', 'aria-label': 'Name of the deck', onchange: () => attempt(() => call('edit', { id: d.id, name: title.value })) });
    title.value = d.name;
    const day = h('input', { class: 'input', type: 'date', 'aria-label': 'Day of the exam', onchange: () => attempt(() => call('edit', { id: d.id, exam: day.value || null })) });
    day.value = d.exam?.day || '';
    return [
      h('div', { class: 'st-back' }, button('All decks', () => enter(null), 'quiet'), h('span', {}), start(d, d.all > 0 ? 'flow' : '')),
      undo(),
      ui.group('How it sits', topicBars(d)),
      ui.group('This deck',
        row({ mark: sign('text'), title: 'Name', sub: d.source && `From ${d.source}`, acts: [title] }),
        row({ mark: sign('calendar'), title: 'Exam', sub: d.exam ? `${upper(d.exam.text)}. You’ll have seen every card before then.` : 'Set a day, and I spread the cards so you’ve seen them all before.', acts: [day, d.exam && button('Clear', () => attempt(() => call('edit', { id: d.id, exam: null })), 'quiet')].filter(Boolean) }),
        d.left && row({ mark: sign('page'), title: 'Not everything is in here', sub: `${d.left}.` }),
        row({ mark: sign('bin'), title: 'Delete this deck', sub: sure ? 'The cards go, and what I know about them.' : 'Your own notes stay where they are.', acts: sure
          ? [button('Keep it', () => ((sure = null), draw())), button('Yes, delete', async () => (await attempt(() => call('remove', d.id))) && ((open = sure = null), offerBack(`${d.name} is deleted.`)), 'danger')]
          : [button('Delete', () => ((sure = true), draw()), 'danger')] })),
      h('section', { class: 'group' }, h('h2', {}, 'Cards', button('Add a card', () => ((adding = true), (editing = null), draw()), 'quiet')),
        h('div', { class: 'card' }, adding && editor(), ...(every ? list : list.slice(0, MOST)).map((c) => (editing === c.id ? editor(c) : row({
          title: c.q, sub: `${c.a} · ${c.topic} · ${c.due}`,
          acts: [button('Edit', () => ((editing = c.id), (adding = false), draw()), 'quiet'), button('Delete', async () => (await attempt(() => call('remove', c.id))) && (await refresh(), offerBack('The card is deleted.')), 'quiet')],
        }))), !every && list.length > MOST && h('div', { class: 'st-more' }, button(`${list.length - MOST} more`, () => ((every = true), draw()), 'quiet')))),
      ui.group('More notes for this deck', intake),
    ];
  }

  function overview() {
    const { decks } = state, due = decks.reduce((n, d) => n + d.all, 0), many = decks.filter((d) => d.all).length;
    return [
      decks.length > 0 && h('section', { class: 'st-today' },
        h('div', { class: 'grow' }, h('strong', {}, due ? cards(due) : 'All done'), h('p', {}, due ? `for today${many > 1 ? `, from ${many} decks` : ''}` : state.next || 'Nothing is due today.')),
        h('div', { class: 'st-days', role: 'img', 'aria-label': `${state.streak} days in a row` }, h('b', {}, state.streak ? `${state.streak} ${state.streak === 1 ? 'day' : 'days'} in a row` : 'No streak yet'), h('span', {}, ...state.days.map((n) => h('i', { class: n ? 'on' : '' })))),
        due > 0 && button('Quiz me', () => show(() => call('start', {})), 'flow big')),
      undo(),
      decks.length ? ui.group('Decks', ...decks.map((d) => {
        const it = row({ mark: sign('page'), title: d.name, sub: facts(d), acts: [button('Open', () => enter(d.id), 'quiet'), start(d)] }), weak = d.topics.filter((t) => t.weak).slice(0, 3);
        if (weak.length) it.querySelector('.grow').append(h('div', { class: 'st-weak' }, 'Weak: ', weak.map((t) => t.topic).join(', ')));
        return it;
      })) : ui.group('', ui.empty('No cards yet', 'Give me your notes and I’ll ask you about them aloud. What you miss comes back tomorrow, what you know comes back later and later.', { mark: sign('page') })),
      ui.group(decks.length ? 'New deck' : 'Your notes', intake),
      decks.length > 0 && ui.group('Options', row({ mark: sign('bell'), title: 'Remind me', sub: 'Once a day, when you’re at the PC and cards are due.', acts: [ui.toggle(state.remind, 'Remind me', async (next) => ((state.remind = next), call('remind', next)))] })),
      ui.notes('Good to know', [
        [sign('mic'), 'Just say it', '“Quiz me on my biology notes”, “I have a biology exam on Friday”, “what am I weak at?”'],
        [sign('check'), 'During a quiz', '“Hint”, “skip”, “I don’t know”, “I was right”, “explain that”, “only the hard ones”, “stop the quiz”. Other requests work as always.'],
        [sign('lock'), 'What goes out', 'An answer I can’t judge by myself goes to OpenAI with its card. Clear ones are checked here.'],
      ]),
    ];
  }

  // --- all of it ----------------------------------------------------------------------------------
  const body = h('div', {});
  let top = null, headed = '';
  /** The head tells which deck it is, and stays as it is while nothing in it changes. */
  function heading(deck) {
    const words = deck ? [deck.name, facts(deck)] : ['Study coach', 'I ask, you answer, and each card comes back just before you’d forget it.'];
    if (headed === (headed = words.join('\n'))) return;
    const next = ui.head(...words);
    top?.replaceWith(next);
    top = next;
  }
  heading(null);
  function making(m) {
    const b = button('Cancel', () => attempt(() => call('cancel')), 'quiet');
    return h('section', { class: 'st-making', role: 'status' }, h('i', {}), h('span', { class: 'grow' }, `Making cards from ${m.name}`, m.all > 1 && h('small', {}, `Part ${m.done + 1} of ${m.all}`)), b);
  }
  function draw() {
    const deck = open && state.decks.find((d) => d.id === open), { quiz: q } = state;
    if (open && !deck) open = null;
    heading(open ? deck : null);
    top.hidden = !!q;
    if (q) {
      quiz(q);
      if (quizBox.parentNode !== body || body.children.length !== 1) body.replaceChildren(quizBox);
      return;
    }
    shownCard = '';
    ready();
    name.hidden = !!deck;
    makeIt.textContent = deck ? 'Add cards' : 'Make cards';
    pick.disabled = !!state.making || !state.hasKey;
    const at = document.activeElement, r = state.result;
    body.replaceChildren(...[
      state.trouble && ui.group('', row({ mark: sign('bell'), title: 'Not saved just now', sub: state.trouble })),
      r && r.done > 0 && result(r),
      state.making && making(state.making),
      !state.hasKey && ui.group('', row({ mark: sign('key'), title: 'I need your OpenAI key to make cards', sub: 'Add it in the settings. Cards you write yourself work without it.' })),
      ...(deck ? deckView(deck) : overview()),
    ].flat().filter(Boolean));
    if (body.contains(at)) at.focus({ preventScroll: true }); // the box they were typing in
  }

  on(async (next) => {
    const before = state;
    state = next;
    if (editing || adding) return; // not while they are typing in it
    if (open && !next.quiz && (before.quiz || before.decks.find((d) => d.id === open)?.count !== next.decks.find((d) => d.id === open)?.count)) list = (await attempt(() => call('cards', open))) || [];
    draw();
  });
  el.replaceChildren(top, body);
  draw();
  return () => clearTimeout(timer);
}
