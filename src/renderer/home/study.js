// The Study page: what is for today, how it all stands, the decks, and one place to put in whatever is to be learned. What one
// does once it has begun is in study-play.js, the drawings are in study-charts.js.
import { ICONS } from '../icons.js';
import { swap } from '../motion.js';
import { cover, dial, rich, styled } from './learn.js';
import { player } from './study-play.js';
import { curve, heat, planned, stageBar, stageWords } from './study-charts.js';

await styled('home/study.css');
const LARGEST = 40e6; // bytes of a dropped file
const MOST = 40; // cards of a deck, until more are asked for
const cards = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const NONE = { decks: [], days: [], history: [], weak: [], exams: [], tests: [], can: {}, minutes: 0, up: false };
const TOPICS = ['The French Revolution, high school', 'Photosynthesis', 'Irregular verbs in Spanish', 'Newton’s laws'];
const WAYS = [
  ['learn', 'Learn', 'spark', 'Pick first, then from memory. It adapts to you.'], ['flip', 'Flashcards', 'cards', 'Turn the card and say how it was.'], ['choice', 'Multiple choice', 'menu', 'Four answers, one is right.'], ['type', 'Type it', 'keyboard', 'From memory, in your own words.'],
  ['truefalse', 'True or false', 'check', 'Quick, for in between.'], ['gap', 'Fill the gap', 'text', 'The missing word of a sentence.'], ['pairs', 'Match pairs', 'link', 'Questions to answers, with a clock.'], ['exam', 'Trial exam', 'clock', 'So many questions, no help, a score.'],
];

export async function mount(el, { call: ask, on, ui, go, open: at = null, detail }) {
  const { h, row, button, keyed } = ui, sign = (name) => ui.icon(...ICONS[name]);
  const signed = (name, b) => (b.prepend(sign(name)), b);
  const call = async (what, data) => { const got = await ask(what, data); return got?.decks ? { ...NONE, ...got } : got; };
  let state = await call('view'), covers = {}, open = null, more = null, list = [], editing = null, adding = false, every = false, find = '';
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
  const play = player({ call, show, attempt, can: () => state.can });
  const begin = (how) => show(() => call('start', { way: 'learn', ...how }));

  // --- something to learn goes in ------------------------------------------------------------------
  const name = h('input', { class: 'input', type: 'text', maxlength: '80', placeholder: 'Name of the deck, if you like', 'aria-label': 'Name of the deck' });
  const text = h('textarea', { class: 'input', rows: '3', placeholder: 'Paste your notes, drop a file, or just name a topic', 'aria-label': 'What do you want to learn? Notes, a list or a topic', oninput: () => look() });
  const what = h('p', { class: 'st-what', role: 'status' }), makeIt = button('Make cards', () => add(), 'main'), pick = signed('folder', button('Choose a file', () => attempt(() => call('file', { into: open }))));
  const paste = signed('copy', button('Paste', async () => { const got = await attempt(() => call('copied')); if (typeof got === 'string') (text.value = got), text.focus(), look(); }));
  let kind = '', looking = null;
  const SAY = {
    '': () => ['lock', 'Notes go to OpenAI once. The cards stay on this PC.'],
    topic: () => ['globe', 'A topic: I write the cards from general knowledge, not from your notes. Check what has to be exact.'],
    notes: () => ['page', 'Your notes: the text goes to OpenAI once, and each card shows the passage it is from.'],
    cards: (n) => ['cards', `${cards(n)} are in there ready made. I take them word for word, and nothing leaves this PC.`],
  };
  function ready(n = 0) {
    const [mark, words] = SAY[kind](n), lacks = !state.hasKey && kind !== 'cards';
    what.replaceChildren(sign(lacks ? 'key' : mark), h('span', {}, lacks ? 'Notes and topics need your OpenAI key. A list of “word - meaning” works without it.' : words));
    makeIt.disabled = !text.value.trim() || !!state.making || lacks;
    pick.disabled = !!state.making;
    makeIt.textContent = open ? 'Add cards' : kind === 'cards' ? 'Take them' : 'Make cards';
    name.hidden = !!open || !/notes|cards/.test(kind);
  }
  function look() {
    clearTimeout(looking);
    looking = setTimeout(async () => {
      const got = await call('peek', text.value).catch(() => null);
      kind = SAY[got?.kind] ? got.kind : '';
      ready(got?.n);
    }, 160);
    makeIt.disabled = !text.value.trim() || !!state.making;
  }
  async function add() {
    const data = { text: text.value, name: name.value.trim(), into: open }, into = open;
    makeIt.disabled = true;
    const id = await attempt(() => call('text', data));
    if (id) (text.value = name.value = ''), (kind = '');
    ready();
    if (typeof id === 'string' && !into) enter(id);
  }
  text.addEventListener('keydown', (e) => e.key === 'Enter' && (e.ctrlKey || kind === 'topic') && !makeIt.disabled && (e.preventDefault(), add()));
  const topics = h('div', { class: 'st-chips' }, ...TOPICS.map((t) => h('button', { class: 'sy-chip', onclick: () => ((text.value = t), text.focus(), look()) }, t)));
  const intake = h('section', { class: 'st-in' }, text, topics, name, h('div', { class: 'st-in-foot' }, paste, pick, makeIt), what);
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

  // --- the page of all decks ------------------------------------------------------------------------
  const start = (d) => button(d.all ? `Learn ${d.all}` : 'Practice', () => begin({ id: d.id, all: !d.all }), d.all ? 'main' : '');
  const facts = (d) => [d.all ? `${d.all} for today` : 'Nothing for today', cards(d.count), d.exam && `exam ${d.exam.text}`].filter(Boolean).join(' · ');
  const stages = (d) => d.stages || [d.count - (d.seen || 0), d.seen || 0, 0, 0];
  const tryIt = () => attempt(async () => begin({ id: await call('example'), way: 'learn' }));

  function today() {
    const { decks } = state, due = decks.reduce((n, d) => n + d.all, 0), back = decks.reduce((n, d) => n + d.back, 0), many = decks.filter((d) => d.all).length, did = state.days.at(-1) || 0;
    const words = due ? [back && `${back} ${back === 1 ? 'comes' : 'come'} back${due > back ? `, ${due - back} ${due - back === 1 ? 'is' : 'are'} new` : ''}`, !back && `${due === 1 ? 'It is' : 'All of them are'} new`, many > 1 && `from ${many} decks`].filter(Boolean).join(', ') : state.next || 'Nothing comes back before tomorrow.';
    const goes = due ? button('Start', () => begin({}), 'flow big') : button('Practice anyway', () => begin({ all: true }), 'big'), other = signed('chevron', button(due ? 'In another way' : 'Choose a way', () => ui.menu(other, WAYS.filter(([w]) => w !== 'learn').map(([way, title, icon]) => ({ icon: sign(icon), text: title, run: () => (way === 'exam' ? examine(null) : begin({ way, all: !due })) }))), 'quiet'));
    return h('section', { class: `st-hero${due ? '' : ' free'}`, 'aria-label': 'Today' },
      h('div', { class: 'grow' }, h('small', {}, 'Today'), h('strong', {}, due ? cards(due) : 'All done'), h('p', {}, due ? `About ${Math.max(1, state.minutes)} ${state.minutes > 1 ? 'minutes' : 'minute'}. ${words}.` : words),
        h('div', { class: 'st-go' }, goes, other)),
      state.days.length > 0 && ringed(did, due));
  }
  function ringed(did, due) {
    const all = did + due;
    return h('div', { class: 'sy-ring' }, dial(all ? did / all : 1, [h('b', {}, String(did)), h('span', {}, all ? `of ${all} done` : 'today')], `${did} of ${all} cards done today`));
  }
  const streak = (n) => (n ? `${n} ${n === 1 ? 'day' : 'days'} in a row` : 'No streak yet');
  function numbers() {
    if (state.days.length < 28 || !state.days.some(Boolean)) return null; // a new one has nothing to show yet
    const on = state.days.filter(Boolean).length;
    return h('div', { class: 'st-two-up' },
      h('section', { class: 'st-panel' }, h('h2', {}, 'Your days'), h('p', {}, streak(state.streak)), heat(state.days, state.today, `You studied on ${on} of the last ${state.days.length} days. ${streak(state.streak)}.`)),
      h('section', { class: 'st-panel' }, h('h2', {}, 'How well you know it'), curve(state.history, state.today)));
  }
  const weak = () => state.weak.length > 0 && h('section', { class: 'group' }, h('h2', {}, 'Worth another look'), h('div', { class: 'st-weak' }, ...state.weak.map((t) => {
    const b = h('button', { onclick: () => begin({ id: t.deck, topic: t.topic }), 'aria-label': `Practice ${t.topic === 'General' ? t.name : t.topic}, ${Math.round(t.strength * 100)} percent, ${cards(t.cards)}` }, ui.ring(t.strength, 'How well you know it'), h('span', {}, h('b', {}, t.topic === 'General' ? t.name : t.topic), h('small', {}, `${t.topic === 'General' ? '' : `${t.name}, `}${cards(t.cards).replace(' ', '\u00a0')}`)), sign('forward'));
    return b;
  })));
  const exams = () => state.exams.map((x) => h('section', { class: 'group' }, h('h2', {}, `${x.name} exam ${x.text}`, button('The whole plan', () => enter(x.deck, 'plan'), 'quiet')), planned(x.plan, state.today)));
  function deckCard(d) {
    const tile = h('article', { class: 'st-deck', onclick: (e) => !e.target.closest('button') && enter(d.id) }, cover(covers[d.id]), h('div', { class: 'grow' }, h('div', { class: 'title' }, d.name), h('p', {}, [cards(d.count), d.exam && `exam ${d.exam.days === undefined ? d.exam.text : d.exam.days === 0 ? 'today' : `in ${d.exam.days} ${d.exam.days === 1 ? 'day' : 'days'}`}`].filter(Boolean).join(' · ')), stageBar(stages(d)), h('small', {}, stageWords(stages(d)))),
      h('div', { class: 'acts' }, keyed('Enter', button('Open', () => enter(d.id), 'quiet')), start(d)));
    for (const b of tile.querySelectorAll('button')) b.setAttribute('aria-label', `${b.textContent}: ${d.name}`);
    return tile;
  }
  function shelf(decks) {
    const box = h('div', { class: 'st-shelf' }, ...decks.map(deckCard));
    ui.rows(box);
    return h('section', { class: 'group' }, h('h2', {}, 'Your decks'), box);
  }
  /** Nothing there yet. What there could be can be tried at once. */
  function welcome() {
    return [
      h('section', { class: 'st-first' }, h('h2', {}, 'What do you want to learn?'), h('p', {}, 'Give me your notes, a file or only a topic. I make cards of it, ask you about them, and bring back what you miss until you know it.'), intake),
      h('section', { class: 'st-try' }, cover(covers.example, 'large'), h('div', { class: 'grow' }, h('h2', {}, 'Or try it with an example'), h('p', {}, 'The solar system, 12 cards. It takes four minutes, and you need no key for it.')), button('Try the example', tryIt, 'flow')),
      ui.notes('What you get', [
        [sign('spark'), 'Seven ways to practice', 'Turn cards, pick, type, fill gaps, match pairs. “Learn” mixes them and gets harder as you get better.'],
        [sign('calendar'), 'On the right day', 'Each card comes back just before you would forget it. With an exam in sight I plan the days for you.'],
        [sign('mic'), 'With your voice', 'Say “quiz me on biology” and answer aloud, while you cook or walk around.'],
      ]),
    ];
  }
  function overview() {
    const { decks } = state;
    if (!decks.length) return welcome();
    return [
      today(), ...exams(), weak(), shelf(decks), numbers(),
      h('section', { class: 'group', id: 'st-new' }, h('h2', {}, 'Something new'), intake),
      ui.group('Options', row({ mark: sign('bell'), title: 'Remind me', sub: 'Once a day, when you’re at the PC and cards are due.', acts: [ui.toggle(state.remind, 'Remind me', async (next) => ((state.remind = next), call('remind', next)))] })),
      ui.notes('Just say it', [
        [sign('mic'), 'To begin', '“Quiz me on biology”, “multiple choice please”, “make cards about the French Revolution”, “test me like an exam, 20 questions”'],
        [sign('check'), 'While I ask', '“B” or the answer itself, “hint”, “skip”, “I don’t know”, “why?”, “show me on the board”, “stop the quiz”'],
        [sign('chart'), 'How it goes', '“How am I doing in biology?”, “what’s my plan for the exam?”, “I have a biology exam on Friday”, “what am I weak at?”'],
      ]),
    ];
  }

  // --- one deck --------------------------------------------------------------------------------------
  const load = async (id) => {
    list = (await attempt(() => call('cards', id))) || [];
    more = await call('more', id).catch(() => null);
  };
  async function enter(id, part = '') {
    open = id;
    editing = null;
    adding = every = false;
    find = '';
    if (id) await load(id);
    kind = '';
    const d = state.decks.find((x) => x.id === id);
    draw();
    if (d) detail?.({ title: d.name, key: d.id, close: () => enter(null), open: () => enter(d.id) });
    if (part) return document.getElementById(`st-${part}`)?.scrollIntoView?.({ block: 'start' });
    document.getElementById('page')?.scrollTo?.(0, 0);
    top.querySelector('h1')?.focus?.({ preventScroll: true });
  }
  const refresh = async () => open && (await load(open), draw());
  const back = async () => (await attempt(() => call('undo'))) && (await refresh(), draw(), true);

  /** A trial exam: how many, how long, and of what. @param d a deck, or null for all of them */
  function examine(d) {
    const all = d ? d.count : state.decks.reduce((n, x) => n + x.count, 0), few = [10, 15, 20, 30, 50].filter((n) => n < all).slice(0, 4), names = d ? d.topics.map((t) => t.topic) : [], off = new Set();
    let n = few.includes(15) ? 15 : few.at(-1) || all, minutes = null;
    const chips = names.length > 1 && h('div', { class: 'st-chips' }, ...names.map((t) => {
      const b = h('button', { class: 'sy-chip', 'aria-pressed': 'true', onclick: () => (off.delete(t) || (off.size < names.length - 1 && off.add(t)), b.setAttribute('aria-pressed', String(!off.has(t)))) }, t);
      return b;
    }));
    ui.dialog({
      title: `Trial exam: ${d ? d.name : 'all decks'}`, text: 'No hints and no word from me until you hand it in. Then we go through every question.',
      body: [h('div', { class: 'st-set' }, h('span', {}, 'Questions'), ui.seg('Questions', [...few.map((x) => [x, String(x)]), [all, few.length ? `All ${all}` : String(all)]], n, (v) => (n = v))), h('div', { class: 'st-set' }, h('span', {}, 'Time'), ui.seg('Time', [[null, 'A minute each'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [0, 'No limit']], minutes, (v) => (minutes = v))), chips && h('div', { class: 'st-set' }, h('span', {}, 'Topics'), chips)].filter(Boolean),
      acts: (close) => ui.acts({ quiet: button('Cancel', () => close(), 'quiet'), main: button('Begin', () => (close(), show(() => call('examine', { id: d?.id, n, minutes, topics: off.size ? names.filter((t) => !off.has(t)) : null }))), 'flow') }),
    });
  }
  function ways(d) {
    const can = more?.ways || {}, due = d.all > 0;
    return h('section', { class: 'group' }, h('h2', {}, due ? `${cards(d.all)} for today` : 'Nothing is due, but you can practice'), h('div', { class: 'st-ways' }, ...WAYS.map(([way, title, mark, words], i) => {
      const n = way === 'exam' ? d.count : can[way] ?? d.count, b = h('button', { class: i ? '' : 'first', onclick: () => (way === 'exam' ? examine(d) : begin({ id: d.id, way, all: !due })) }, sign(mark), h('b', {}, title), h('small', {}, n ? words : way === 'pairs' ? 'Needs three cards with short answers.' : 'No card here is fit for it.'));
      b.disabled = !n;
      return b;
    })));
  }
  const topicBars = (d) => h('div', { class: 'card st-topics' }, ...d.topics.map((t) => {
    const how = t.strength === null ? 'Not asked yet' : `${Math.round(t.strength * 100)}%`, bar = ui.meter(t.topic, t.strength || 0);
    bar.setAttribute('aria-valuetext', how);
    return h('div', { class: t.strength === null ? 'none' : t.weak ? 'weak' : '' }, h('span', {}, t.topic), bar, h('b', {}, how), h('button', { class: 'btn quiet', 'aria-label': `Practice ${t.topic}`, onclick: () => begin({ id: d.id, topic: t.topic }) }, 'Practice'));
  }));
  function plan(d) {
    const day = h('input', { class: 'input', type: 'date', 'aria-label': 'Day of the exam', onchange: () => attempt(() => call('edit', { id: d.id, exam: day.value || null })).then(refresh) }), days = more?.plan || [], all = days.findLast((x) => x.fresh > 0);
    day.value = d.exam?.day || '';
    const pace = ui.seg('New cards a day', [...new Set([5, 10, 20, 30, d.pace || 10])].sort((a, b) => a - b).map((n) => [n, String(n)]), d.pace || 10, (v) => attempt(() => call('edit', { id: d.id, pace: v })).then(refresh));
    return h('section', { class: 'group', id: 'st-plan' }, h('h2', {}, d.exam ? 'Your way to the exam' : 'The next days'), h('div', { class: 'card st-way' },
      h('div', { class: 'st-set' }, h('span', {}, 'Exam'), day, d.exam && button('Clear', () => attempt(() => call('edit', { id: d.id, exam: null })).then(refresh), 'quiet'), h('div', { class: 'st-set end' }, h('span', {}, 'New cards a day'), pace)),
      days.length > 0 && planned(days, state.today, { weeks: true }),
      h('p', { class: 'st-note' }, d.exam ? `${all && all.day > state.today ? `You’ll have seen every card by ${new Date(all.day * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })}. ` : ''}If you miss a day, I spread the rest anew.` : 'Set the day of your exam, and I plan the way there: every card in time, trial exams, and a last look at the end.')));
  }
  const tests = () => more?.tests?.length > 0 && ui.group('Trial exams', ...more.tests.slice(0, 5).map((t) => row({ mark: ui.ring(t.part, 'Score'), title: `${Math.round(t.part * 100)} percent`, sub: `${t.all} questions · ${ui.ago(t.at)}`, acts: [button('Go through it', () => show(async () => ({ ...(await call('view')), examined: t.id })), 'quiet')] })));

  /** A card being written, new or not. */
  function editor(c = {}) {
    const box = (label, value, wide) => {
      const i = h(wide ? 'textarea' : 'input', { class: 'input', ...(wide ? { rows: '2' } : { type: 'text' }), maxlength: '400' });
      i.value = value || '';
      return i;
    };
    const q = box('Question', c.q, true), a = box('Answer', c.a, true), also = box('Also right', (c.also || []).join('; ')), hint = box('Hint', c.hint), topic = box('Topic', c.topic), seen = h('p', { class: 'st-math', hidden: true });
    const maths = () => { const both = `${q.value}  ${a.value}`; seen.hidden = !/\$[^$]+\$/.test(both); seen.replaceChildren(...rich(both)); };
    q.addEventListener('input', maths), a.addEventListener('input', maths), maths();
    const close = () => ((editing = null), (adding = false), draw());
    const save = async () => (await attempt(() => call('put', { deck: open, id: c.id, q: q.value, a: a.value, also: also.value.split(';').map((x) => x.trim()).filter(Boolean), hint: hint.value, topic: topic.value }))) && ((editing = null), (adding = false), refresh());
    const form = h('div', { class: 'st-edit', onkeydown: (e) => (e.key === 'Escape' ? (e.stopPropagation(), close()) : e.key === 'Enter' && !e.shiftKey && e.target.matches('input, textarea') && (e.preventDefault(), save())) },
      h('div', {}, ui.labelled('Question', q), ui.labelled('Answer', a)), seen, h('div', {}, ui.labelled('Also right', also, 'With ; between them'), ui.labelled('Hint', hint), ui.labelled('Topic', topic)), ui.acts({ away: h('small', {}, 'Formulas stand between two $, such as $x^2$.'), quiet: button('Cancel', close, 'quiet'), main: button('Save', save, 'main') }));
    setTimeout(() => q.focus());
    return form;
  }
  function cardRow(c) {
    if (c.edit) return editor(c);
    const [why, place] = play.whyOf(c), r = row({
      mark: h('span', { class: `st-dot s${c.stage ?? 0}`, role: 'img', 'aria-label': ['New', 'Learning', 'Nearly there', 'Known'][c.stage ?? 0] }), title: h('span', {}, ...rich(c.q)), sub: [h('span', { class: 'st-ans' }, ...rich(c.a)), h('span', {}, [c.topic, c.due].filter(Boolean).join(' · ')), place],
      acts: [why, keyed('Enter F2', button('Edit', () => ((editing = c.id), (adding = false), draw()), 'quiet')), keyed('Delete', button('Delete', async () => {
        const way = ui.undone(r, `Deleted: ${c.q}`, back);
        if (!(await attempt(() => call('remove', c.id)))) return way.replaceWith(r);
        list = list.filter((x) => x.id !== c.id);
      }, 'quiet'))],
    });
    return r;
  }
  const sheet = h('div', { class: 'card st-cards' }), first = h('div', {}), rest = h('div', { class: 'sy-more' });
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search in these cards', 'aria-label': 'Search in these cards', oninput: () => ((find = search.value.trim().toLowerCase()), rows()) });
  function rows() {
    const hits = find ? list.filter((c) => [c.q, c.a, c.topic, ...(c.also || [])].some((x) => String(x).toLowerCase().includes(find))) : list, here = every ? hits : hits.slice(0, MOST);
    first.replaceChildren(...(adding ? [editor()] : []));
    ui.list(sheet, here.map((c) => ({ ...c, edit: editing === c.id })), (c) => c.id, cardRow, () => ui.empty(find ? 'No card has that in it' : 'No cards in this deck', find ? 'Try fewer letters.' : 'Add one, or give me more notes below.'));
    rest.replaceChildren(...(hits.length > here.length ? [button(`Show ${hits.length - here.length} more`, () => ((every = true), draw()), 'quiet')] : []));
  }
  function deckView(d) {
    const title = h('input', { class: 'input', type: 'text', maxlength: '80', 'aria-label': 'Name of the deck', onchange: () => attempt(() => call('edit', { id: d.id, name: title.value })) });
    title.value = d.name;
    rows();
    return [
      ways(d), plan(d),
      d.topics.length > 0 && h('section', { class: 'group' }, h('h2', {}, 'How well you know it'), topicBars(d)), tests(),
      h('section', { class: 'group' }, h('h2', {}, `Cards`, h('div', { class: 'acts' }, list.length > 8 && search, signed('plus', button('Add a card', () => ((adding = true), (editing = null), draw()), 'quiet')), list.length > 0 && button('Save as a table', async () => { const file = await attempt(() => call('out', d.id)); if (typeof file === 'string') ui.toast(`Saved as ${file}.`); }, 'quiet'))), first, sheet, rest),
      h('section', { class: 'group' }, h('h2', {}, 'More for this deck'), intake),
      ui.group('This deck',
        row({ mark: sign('text'), title: 'Name', sub: d.source && `From: ${d.source}`, acts: [title] }),
        d.left && row({ mark: sign('page'), title: 'Not everything is in here', sub: `${d.left}.`, acts: [d.rest && button('Go on', () => attempt(() => call('goOn', d.id)))].filter(Boolean) }),
        row({ mark: sign('bin'), title: 'Delete this deck', sub: 'Your own notes stay where they are.', acts: [ui.sure('Delete', 'The cards go, and what I know about how well you know them.', 'Delete the deck', async () => (await attempt(() => call('remove', d.id))) && (detail?.(null), (open = null), draw(), ui.toast(`${d.name} is deleted.`, ['Undo', back])))] })),
    ];
  }

  // --- all of it ----------------------------------------------------------------------------------
  const body = h('div', {});
  let top = null, headed = '';
  const anew = () => {
    const b = signed('plus', button('New', () => ui.menu(b, [{ icon: sign('cards'), text: 'Cards from notes or a topic', run: () => (document.getElementById('st-new')?.scrollIntoView?.({ block: 'center' }), text.focus()) }, state.can.sheets && { icon: sign('text'), text: 'New worksheet', run: () => go('sheets') }, state.can.guides && { icon: sign('book'), text: 'New study guide', run: () => go('guides') }].filter(Boolean))));
    return b;
  };
  /** The head tells which deck it is, and stays as it is while nothing in it changes. */
  function heading(deck) {
    const words = deck ? [deck.name, [facts(deck), deck.general && 'from general knowledge'].filter(Boolean).join(' · ')] : ['Study', 'I ask, you answer, and each card comes back just before you’d forget it.'];
    if (headed === (headed = [...words, state.decks.length > 0, !!covers[deck?.id]].join('\n'))) return;
    const next = ui.head(...words), act = deck ? signed('back', button('All decks', () => (detail?.(null), enter(null)))) : state.decks.length > 0 && anew();
    if (deck) next.querySelector?.('.leaves')?.remove(); // inside one, the way is back and not to the side
    if (act) next.append(h('div', { class: 'acts' }, act));
    if (deck && covers[deck.id]) next.classList.add('st-headed'), next.prepend(cover(covers[deck.id], 'large'));
    top?.replaceWith(next);
    top = next;
  }
  function making(m) {
    return h('section', { class: 'st-making', role: 'status' }, h('i', {}), h('span', { class: 'grow' }, `Making cards: ${m.name}`, h('small', {}, m.all > 1 ? `Part ${m.done + 1} of ${m.all}` : 'This takes about half a minute. You can go on meanwhile.'), m.all > 1 && ui.meter('How far I am', m.done / m.all)), button('Cancel', () => attempt(() => call('cancel')), 'quiet'));
  }
  /** Covers do not change while a deck has its name, so they are only fetched when there is another. */
  let covered = '';
  async function dress() {
    const all = state.decks.map((d) => d.id + d.name).join('\n') || 'none';
    if (covered === (covered = all)) return;
    covers = (await ask('covers').catch(() => null)) || {};
    if (state.decks.length || covers.example) draw();
  }
  /** What there is to learn and the card on the table are two places: one fades and the other comes, they are not cut. */
  function draw() {
    const { quiz, pairs, exam, examined } = state, begins = !!(quiz || pairs || exam || examined) !== !!body.querySelector('.sy-play');
    if (begins && body.children.length) swap(el, table, { y: 8 });
    else table();
  }
  function table() {
    const deck = open && state.decks.find((d) => d.id === open), on = play.draw(state);
    if (open && !deck) open = null;
    top.hidden = !!on;
    if (on) {
      if (on.parentNode !== body || body.children.length !== 1) body.replaceChildren(on), document.getElementById('page')?.scrollTo?.(0, 0);
      return;
    }
    heading(open ? deck : null);
    top.hidden = false;
    ready();
    topics.hidden = !!open || !!text.value;
    const here = document.activeElement, { result: r, paired: p } = state;
    body.replaceChildren(...[
      state.trouble && ui.notice({ what: 'I couldn’t save your cards', means: state.trouble, acts: [/disk is full/.test(state.trouble) && button('Free up space', () => attempt(() => call('room'))), button('Try again', () => attempt(() => call('save')), 'main')].filter(Boolean) }),
      r && r.done > 0 && play.over(r), p && play.paired(p),
      state.making && making(state.making),
      !state.hasKey && state.decks.length > 0 && !open && ui.group('', row({ mark: sign('key'), title: 'New cards from notes need your OpenAI key', sub: 'Lists of “word - meaning”, cards you write yourself and all the practicing work without it.', acts: [button('Settings', () => go('settings'), 'quiet')] })),
      ...(deck ? deckView(deck) : overview()),
    ].flat().filter(Boolean));
    if (body.contains(here)) here.focus({ preventScroll: true }); // the box they were typing in
    dress();
  }

  on(async (got) => {
    const before = state, next = (state = { ...NONE, ...got }), busy = (s) => s.quiz || s.pairs || s.exam || s.examined;
    if ((editing || adding) && !busy(next)) return; // not while they are typing in it
    if (open && !busy(next) && (busy(before) || JSON.stringify(before.decks.find((d) => d.id === open)) !== JSON.stringify(next.decks.find((d) => d.id === open)))) await load(open).catch(() => {});
    draw();
  });
  heading(null);
  el.replaceChildren(top, body);
  if (at && state.decks.some((d) => d.id === at)) (open = at), await load(at);
  draw();
  // A quiz listens as long as they are at it. Once they work in something else, what they say is about that.
  const there = () => void ask('seen', document.hasFocus()).catch(() => {});
  addEventListener('focus', there);
  addEventListener('blur', there);
  there();
  return () => (play.leave(), clearTimeout(looking), removeEventListener('focus', there), removeEventListener('blur', there), void ask('seen', false).catch(() => {}));
}
