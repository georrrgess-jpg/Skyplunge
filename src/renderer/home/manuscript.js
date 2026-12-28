// "Review a long text": the text to read at the right, its chapters and what he noticed at the left, and below what he can
// do with it, each with its price and its time. What he suggests is decided with a click on the change itself. The page
// gets one chapter at a time; what he suggests and what the text says only ever become text here.
import { ICONS } from '../icons.js';
import { bubble, desk, differ, door, lasting, mark, paper, plural, price, roam, short, shut } from './desk.js';

// What he can do, as one would say it.
const JOBS = {
  consistent: ['Make spelling, words and tone the same everywhere', 'Corrects mistakes and uses one word for one thing, from the first chapter to the last.'],
  shorten: ['Make it shorter', 'Cuts repetitions and long-winded passages. Facts and sources stay.'],
  contradictions: ['Find places that contradict each other', 'Shows both places side by side. Nothing in the text is changed.'],
  fact: ['Work a new fact into every place it touches', 'You say what is new, and I find where it matters.'],
  chapter: ['Write a chapter that is missing', 'In the words and the voice of the rest.'],
  order: ['Suggest a better order of the chapters', 'You see the new order first. The chapters themselves stay whole.'],
  brief: ['Put a one-page summary at the front', 'For readers who only have two minutes.'],
};
const KINDS = { spelling: 'Spelling', terminology: 'One word for one thing', headings: 'Headings', tone: 'Tone', mixed: 'Wording', shorten: 'Shorter wording', fact: 'The new fact', order: 'New order of the chapters', chapter: 'The new chapter', brief: 'The summary' };
const LOOKUP = { terms: 'Names and abbreviations', numbers: 'Numbers that come back', references: 'Sources', figures: 'Figures and tables' };
const about = (p) => (p.usd ? `${price(p.usd)}, ${lasting(p.seconds)}` : 'Free, on this PC');

export async function mount(el, { call, on, ui, go: leaveTo, ask: other, open, detail }) {
  const { h, icon, button, note } = ui, id = await call('enter');
  let gone = false, state, costs = null, sheet = null, from = 0, side = null, lit = null, drawing = 0, late = null, asked = 0;
  const page = desk(el, ui, { title: 'Review a long text', text: 'Mistakes, repetitions and places that disagree, in anything from ten pages up. I read all of it, and you decide.', steps: ['Open the text', 'Choose what I do', 'Look at it and save'], stop: () => send('pause').then(take, () => {}) });
  const ask = (name, data) => call(name, { id, data }), send = (name, data = {}) => ask(name, { ...data, revision: state?.revision });
  const work = async (label, fn) => { const got = await page.work(label, fn); return gone ? undefined : got; };
  const reviewing = () => state.review?.stage === 'done', sign = (name) => icon(...ICONS[name]);

  /** A new state of things from his main part. */
  function take(next) {
    if (gone || !next || (state && next.revision < state.revision)) return;
    const was = state;
    state = next;
    const fresh = was?.doc?.name !== next.doc?.name || !!was?.review !== !!next.review || was?.review?.stage !== next.review?.stage || was?.review?.earlier.length !== next.review?.earlier.length;
    if (fresh) side = null, lit = null, from = 0;
    render();
    const wish = next.intent;
    if (wish && next.doc) {
      if (wish.job) begin(wish.job, wish);
      else if (wish.where != null) look('where', wish.where, next.focus);
      else if (wish.resume && next.review && next.review.stage !== 'done') resume();
    } else if (wish) page.say('Open the text first, then I do that.', 'bad');
  }
  const run = (label, name, data) => work(label, () => send(name, data)).then((got) => { got && take(got); return got; });
  const choose = () => run('Reading the text…', 'choose');

  // --- no text yet --------------------------------------------------------------------------------------------------
  function landing() {
    const drop = door(ui, 'manuscript', { ask: other, over: el, done: () => run('Reading the text…', 'given'), accept: ['.docx', '.txt'], title: 'Drop your text here', text: 'A Word or plain text file: a report, a thesis, a handbook, a book.', choose: 'Choose a file' });
    drop.classList.add('dk-wide');
    const art = h('div', { class: 'dk-mini' }, ...[['', 80], ['', 88], ['off', 34], ['', 70], ['see', 60]].map(([k, w]) => { const i = h('i', { class: k }); i.style.width = w + '%'; return i; }));
    const old = state.saved;
    page.show({ at: 1 }, old && ui.group('Where you stopped', ui.row({ mark: ui.kind(old.name, sign('manuscript')), title: old.name, sub: `${old.done ? 'Ready for you to look at' : 'Not finished yet'} · ${ui.ago(old.at)}`,
      acts: [button('Forget', forget, 'quiet'), button('Go on', () => run('Reading the text…', 'restore'), 'main')] })), drop,
    note('I read it on this PC, and that costs nothing. Before anything is sent, you see what it costs and say yes.', 'safe'),
    !old && ui.example({ art, title: 'What I notice in a handbook', text: 'Typing mistakes, two answers to one question, and a passage that stands there twice.', open: () => run('Opening the example…', 'sample') }));
  }
  function forget() {
    ui.dialog({ title: 'Forget this review?', text: 'My suggestions and your decisions are deleted from this PC. Your text and every copy you saved stay as they are.',
      acts: (close) => ui.acts({ other: button('Keep it', () => close()), main: button('Forget it', () => { close(); run('Deleting…', 'forget'); }, 'danger') }) });
  }

  // --- the text ----------------------------------------------------------------------------------------------------
  function render() {
    shut();
    if (!state.doc) return detail?.(null), sheet = null, landing();
    const { doc, review } = state, m = doc.map, on1 = drawing++;
    detail?.({ title: doc.name, key: 'text', close: () => run('Closing…', 'close') });
    const size = [plural(m.words, 'word'), m.pages > 1 && `${m.estimated ? 'about ' : ''}${plural(m.pages, 'page')}`, doc.chapters.length > 1 && plural(doc.chapters.length, 'chapter')].filter(Boolean).join(', ');
    const running = review && review.stage !== 'done', away = button('Another text', () => run('Closing…', 'close'), 'quiet');
    if (state.stale) return page.show({ at: 1, text: `${doc.name}: ${size}.`, act: away }, ui.card(note(state.message, 'wait', button('Read it again', () => run('Reading the text…', 'refresh'), 'main'))));
    const act = reviewing() ? ui.acts({ quiet: away, main: review.all > 0 && !doc.example && button('Save my copy', save, 'flow') }) : away;
    if (!sheet) {
      sheet = paper(ui, { title: '', label: 'The text' });
      let soon = 0;
      sheet.room.addEventListener('scroll', () => (soon ||= requestAnimationFrame(() => { soon = 0; gone || where(); })), { passive: true });
    }
    sheet.has = null;
    const rail = h('aside', { class: 'dk-side', 'aria-label': reviewing() ? 'What I suggest' : 'Chapters and what I noticed' });
    page.show({ at: reviewing() ? 3 : 2, text: `${doc.name}: ${size}.`, act },
      state.transient && note('I can only keep this until Bob closes: encrypted storage doesn’t work on this PC.', 'wait'), state.message && note(state.message, 'wait'),
      running && going(review), reviewing() && summary(review), h('div', { class: 'dk-stage dk-left' }, rail, sheet), !running && todo());
    fill(rail);
    page.rail = rail;
    pageOf({ from }).then(() => { if (on1 === drawing - 1 && reviewing() && lit == null && review.total) next(null); });
  }

  /** A piece of the text in the reader. @param at { from } or { i }, the number of a paragraph  @param find 'top', or 'see' to bring that place into view */
  async function pageOf(at, find) {
    const mine = ++asked;
    let got;
    try { got = at.i != null && sheet.has?.(at.i) ? null : await send('read', at); } catch (e) { if (mine === asked && !gone) page.say(e.message, 'bad'); return; }
    if (gone || mine !== asked) return;
    if (got) {
      from = got.from;
      const all = reviewing() ? state.review.total : 0, turn = (label, d, to) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, onclick: to }, icon(d));
      sheet.head(state.doc.name, all ? 'Click a change to decide.' : undefined, all ? [turn('Previous change', 'M14.5 6l-6 6 6 6', () => next(-1)), turn('Next change', 'M9.5 6l6 6-6 6', () => next(1))] : []);
      sheet.put(from > 0 && button('Show what comes before', () => pageOf({ from: Math.max(0, from - 240) }, 'top'), 'quiet'), got.before.map(fresh), got.rows.flatMap((p) => [line(p), ...p.added.map(fresh)]),
        got.next != null && button('Go on reading', () => pageOf({ from: got.next }, 'top'), 'quiet'));
      const last = got.next == null ? Infinity : got.next;
      sheet.has = (i) => i >= from && i < last;
      roam(sheet.room);
      if (find === 'top') sheet.room.scrollTop = 0;
    }
    light(find === 'see');
    where();
  }
  /** Which chapter one is in, at the left. */
  function where() {
    const top = sheet.room.getBoundingClientRect().top + 60, here = [...sheet.leaf.querySelectorAll('[data-i]')].findLast((b) => b.getBoundingClientRect().top <= top), i = here ? Number(here.dataset.i) : from;
    const at = state?.doc?.chapters.findLastIndex((c) => c.i <= i) ?? 0;
    for (const b of page.rail.querySelectorAll('[data-c]')) Number(b.dataset.c) === at ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  }
  function line(p) {
    const box = h('div', { class: 'dk-bit' + (p.level ? ' dk-head' : '') + (p.lock ? ' dk-stands' : ''), 'data-i': p.i, dir: 'auto' });
    if (p.lock === 'Private value') return box.append(h('div', {}, 'Something private stands here, so I leave it alone.')), box;
    box.append(h('div', {}, ...(p.edit ? edited(p, p.edit) : p.marks.length ? marked(p) : [p.text])));
    return box;
  }
  /** What I noticed, underlined where it stands. Two that overlap would tear the text apart, so the first one counts. */
  function marked({ text, marks }) {
    const out = [];
    let at = 0;
    for (const x of marks.toSorted((a, b) => a.from - b.from || b.to - a.to)) {
      const start = Math.max(x.from, at);
      if (x.to <= at) continue;
      // A long passage as a whole would only be a wall of waves; the first words show the place.
      const end = ['long', 'copy'].includes(x.kind) ? Math.min(x.to, start + (text.slice(start).match(/^(?:\S+\s+){0,5}\S+/)?.[0].length || 1)) : x.to;
      out.push(text.slice(at, start), Object.assign(mark(ui, 'seen ' + x.kind, text.slice(start, end), x.say, (it) => told(x, it))));
      out.at(-1).dataset.n = x.n;
      at = end;
    }
    return [...out, text.slice(at)];
  }
  function edited({ text }, edit) {
    const off = edit.mode === 'omit', parts = differ(text, edit.text), same = parts.filter((p) => !p.was).reduce((n, p) => n + p.text.length, 0);
    const all = same < Math.min(text.length, edit.text.length) * 0.45 && text.length > 60 ? [{ text, was: 'old' }, { text: ' ', was: '' }, { text: edit.text, was: 'new' }] : parts;
    return all.flatMap((p, i) => {
      if (!p.was) return p.text;
      const m = mark(ui, p.was === 'old' ? (off ? 'stays' : 'old') : off ? 'goes' : 'new', p.text, `${KINDS[edit.kind] || 'Change'}: ${short(p.text, 80)}`, (it) => decide(edit, it));
      m.dataset.k = edit.k;
      return p.was === 'new' && all[i - 1]?.was === 'old' && !/\s$/.test(all[i - 1].text) ? [' ', m] : m;
    });
  }
  const fresh = (edit) => h('div', { class: 'dk-bit', dir: 'auto' }, h('div', {}, Object.assign(mark(ui, edit.mode === 'omit' ? 'goes' : 'new', edit.text, KINDS[edit.kind] || 'New text', (it) => decide(edit, it)), { id: '' })), h('small', {}, edit.mode === 'omit' ? 'Left out' : 'New'));
  const marks = () => (lit?.n != null ? sheet.room.querySelectorAll(`[data-n="${lit.n}"]`) : lit?.k != null ? sheet.room.querySelectorAll(`[data-k="${lit.k}"]`) : []);
  function light(scroll) {
    for (const m of sheet.room.querySelectorAll('.dk-at')) m.classList.remove('dk-at');
    const have = [...marks()], line1 = lit && sheet.room.querySelector(`[data-i="${lit.i}"]`);
    have.forEach((m) => m.classList.add('dk-at'));
    if (line1 && !have.length) line1.classList.remove('dk-lit'), void line1.offsetWidth, line1.classList.add('dk-lit');
    if (scroll && (have[0] || line1)) sheet.see(have[0] || line1);
    for (const b of page.rail.querySelectorAll('[data-hit]')) b.dataset.hit === String(lit?.n ?? '') ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  }
  const goTo = (to) => { lit = to; shut(); return pageOf({ i: Math.max(0, to.i) }, 'see'); };
  async function next(by) {
    try {
      const to = await send('step', by == null ? { k: -1 } : { k: lit?.k ?? -1, by });
      if (to && !gone) await goTo({ k: to.k, i: to.i });
      if (by == null && !gone) shut(), page.body.closest('#page')?.scrollTo({ top: 0 });
    } catch (e) { if (!gone) page.say(e.message, 'bad'); }
  }

  // --- the left side -----------------------------------------------------------------------------------------------
  const cap = (text) => h('h2', { class: 'dk-cap' }, text);
  const item = (text, n, press, data = {}) => h('button', { class: 'dk-item', onclick: press, ...data }, h('b', {}, text), n != null && h('i', { class: 'dk-n' }, n.toLocaleString('en-US')));
  function fill(rail) {
    const { doc, review } = state;
    if (side) return listed(rail);
    const find = ui.input({ type: 'search', maxlength: 240, placeholder: 'Find in the text', 'aria-label': 'Find in the text', onkeydown: (e) => e.key === 'Enter' && find.value.trim() && (e.preventDefault(), look('where', find.value.trim())) });
    const chapters = doc.chapters.length > 1 || reviewing() ? [cap('Chapters'), ...doc.chapters.map((c, i) => item(c.label || 'Beginning', reviewing() ? c.n || null : null, () => { lit = { i: c.i }; pageOf({ i: c.i }, 'see'); }, { 'data-c': i }))] : [];
    const seen = !reviewing() && [cap('What I noticed'), ...(doc.noticed.length ? doc.noticed.map((k) => item(k.title, k.n, () => look(k.kind))) : [h('p', { class: 'note' }, 'Nothing that stands out: no typing mistakes, no repeated words, no numbers that disagree.')]),
      doc.plain > 0 && h('div', { class: 'dk-more' }, button(doc.plain === 1 ? 'Put the plain mistake right' : 'Put the plain mistakes right', () => run('Putting them right…', 'plain')))];
    const got = reviewing() && [cap('What I suggest'), ...review.groups.map((g) => ui.switchRow({ title: KINDS[g.kind] || g.kind, sub: g.included === g.total ? plural(g.total, 'change') : `${g.included} of ${g.total} taken`, on: g.included > 0, change: (yes) => settle(() => send('decide', { kind: g.kind, mode: yes ? 'include' : 'omit' })) })),
      review.issues > 0 && item('Look at these yourself', review.issues, () => look('issues'))];
    const up = Object.entries(LOOKUP).filter(([k]) => doc.map.counts[k] > 0);
    rail.replaceChildren(h('div', { class: 'dk-scroll' }, h('label', { class: 'dk-search' }, find), ...[got, seen, chapters, !reviewing() && up.length > 0 && [cap('Look something up'), ...up.map(([k, text]) => item(text, doc.map.counts[k], () => look(k)))]].filter(Boolean).flat().filter(Boolean)));
  }
  /** A list in place of the chapters: one kind of what I noticed, or what was looked up. */
  function look(kind, q = '', focus, index) {
    side = { kind, q, focus, index, offset: 0 };
    listed(page.rail);
  }
  async function listed(rail) {
    const mine = side, { kind, q, focus, index, offset } = mine, seen = state.doc.noticed.find((k) => k.kind === kind), issue = kind === 'issues';
    let got;
    try { got = await (issue ? send('group', { kind, offset }) : seen ? send('noticed', { kind, offset }) : send('browse', { key: kind, q, offset, focus, index })); } catch (e) { return void (gone || page.say(e.message, 'bad')); }
    if (gone || side !== mine) return;
    const title = issue ? 'Look at these yourself' : seen ? seen.title : kind === 'where' ? (q ? `“${short(q, 40)}”` : 'About the same thing') : LOOKUP[kind], size = issue ? 12 : seen ? 40 : 24;
    const back = h('button', { class: 'icon-btn', 'aria-label': 'Back to the chapters', title: 'Back to the chapters', onclick: () => { side = null; fill(rail); where(); } }, icon('M14.5 6l-6 6 6 6'));
    const place = (at) => [at.chapter, state.doc.map.pages > 1 && `page ${at.page}`].filter(Boolean).join(', ');
    const row = (small, text, to, data) => h('button', { class: 'dk-item', onclick: () => goTo(to), ...data }, h('small', {}, small), h('span', {}, text));
    const lines = got.rows.flatMap((r) => (seen ? [row(place(r.at), [h('b', {}, short(r.word, 70)), r.fix && ` → ${r.fix}`, r.other && ` and ${short(r.other, 70)}`], { n: r.n, i: r.i }, { 'data-hit': r.n })]
      : issue ? [h('p', { class: 'dk-cap' }, r.reason), ...[r.at, r.other].filter(Boolean).map((at) => row(place(at), short(at.excerpt, 110), { i: at.i }))]
        : r.other ? [row(place(r.at), short(r.left, 110), { i: r.at.i }), row(place(r.other), short(r.right, 110), { i: r.other.i })]
          : r.count > 1 ? [h('button', { class: 'dk-item', onclick: () => look(kind, '', undefined, r.index) }, h('b', {}, r.label), h('i', { class: 'dk-n' }, r.count), r.meaning && h('span', {}, r.meaning))]
            : [row(place(r.at), kind === 'where' || index != null ? short(r.at.excerpt, 110) : [h('b', {}, r.label), r.meaning && `: ${r.meaning}`], { i: r.at.i })]));
    rail.replaceChildren(h('header', {}, back, h('h2', {}, title)), h('div', { class: 'dk-scroll' }, ...(lines.length ? lines : [h('p', { class: 'note' }, 'Nothing in the text fits that. Try another word.')]),
      offset > 0 && button('Earlier ones', () => { side = { ...mine, offset: Math.max(0, offset - size) }; listed(rail); }, 'quiet dk-more'), offset + size < got.total && button('More of them', () => { side = { ...mine, offset: offset + size }; listed(rail); }, 'quiet dk-more')));
    if (kind === 'differ' || lit == null) lines.find((b) => b.matches('.dk-item'))?.focus({ preventScroll: true });
    if (seen && got.rows[0] && lit?.n == null) goTo({ n: got.rows[0].n, i: got.rows[0].i });
  }
  /** The card at something I noticed. */
  function told(x, it) {
    lit = { n: x.n, i: it.closest('[data-i]') && Number(it.closest('[data-i]').dataset.i) };
    light();
    const close = bubble(ui, it, 'What I noticed', h('header', {}, h('b', {}, state.doc.noticed.find((k) => k.kind === x.kind)?.title || 'I noticed this')), h('p', {}, x.say), x.other && h('p', { class: 'dk-small' }, `The other place: “${short(x.other, 160)}”`),
      x.fix && state.doc.plain > 0 && h('p', { class: 'dk-small' }, 'I can put all plain mistakes right at once, for free. You can still refuse each one.'),
      ui.acts({ away: button('Close', () => close(), 'quiet'), main: x.j != null ? button('Go to the other place', () => { close(false); goTo({ i: x.j }); }) : x.fix && state.doc.plain > 0 && button('Put them right', () => { close(false); run('Putting them right…', 'plain'); }, 'main') }));
  }

  // --- what he suggests --------------------------------------------------------------------------------------------
  function summary(r) {
    const left = [r.earlier.length > 0 && `Goes on from ${plural(r.earlier.length, 'earlier round')}.`, r.target && `The copy has ${plural(state.doc.map.words, 'word')} now; you asked for ${r.target.toLocaleString('en-US')}.`, r.skipped > 0 && `I left out ${plural(r.skipped, 'suggestion')} that did not pass my check.`,
      state.doc.example && 'This is only an example, so there is nothing to save.'].filter(Boolean).join(' ');
    const order = h('div', {});
    if (r.groups.some((g) => g.kind === 'order')) send('group', { kind: 'order' }).then(({ rows }) => !gone && rows[0] && order.replaceChildren(ui.section('The new order', {}, h('div', { class: 'card k-free' }, h('ol', { class: 'dk-order' }, ...rows[0].text.split('\n').map((x) => h('li', {}, x))), h('p', { class: 'note' }, rows[0].reason)))), () => {});
    return [h('div', {}, h('p', { class: 'dk-gist' }, r.summary || (r.total ? plural(r.total, 'suggestion') + '.' : 'I found nothing to change.')), left && h('p', { class: 'note' }, left)), r.groups.some((g) => g.kind === 'order') && order];
  }
  /** A decision keeps the place where one is reading. */
  async function settle(fn) {
    const top = sheet.room.scrollTop, page1 = el.closest('#page'), was = page1?.scrollTop, got = await work('Working that in…', fn);
    if (!got) return;
    take(got);
    await pageOf({ from });
    sheet.room.scrollTop = top;
    if (page1) page1.scrollTop = was;
    [...marks()][0]?.focus({ preventScroll: true });
  }
  function decide(edit, it) {
    lit = { k: edit.k, i: Number(it.closest('[data-i]')?.dataset.i ?? -1) };
    light();
    const off = edit.mode === 'omit', whole = edit.kind === 'chapter' || edit.kind === 'brief';
    const way = (text, out) => h('button', { class: 'btn', 'aria-pressed': String(off === out), autofocus: off === out, onclick: () => { close(false); if (off !== out) settle(() => send('decide', { kind: edit.kind, mode: out ? 'omit' : 'include', k: edit.k })); } }, text);
    const close = bubble(ui, it, 'A suggestion', h('header', {}, h('b', {}, KINDS[edit.kind] || 'Change'), h('button', { class: 'icon-btn', 'aria-label': 'Previous change', onclick: () => next(-1) }, icon('M14.5 6l-6 6 6 6')), h('button', { class: 'icon-btn', 'aria-label': 'Next change', onclick: () => next(1) }, icon('M9.5 6l6 6-6 6'))),
      h('p', {}, short(edit.reason || 'No reason given.', 420)), h('div', { class: 'dk-choice' }, way(whole ? 'Leave it out' : 'Keep mine', true), way('Take this', false)));
  }
  function save() {
    let way = 'track';
    const choice = (value, title, text) => h('label', { class: 'dk-way' }, h('input', { type: 'radio', name: 'way', value, checked: way === value, onchange: () => (way = value) }), h('b', {}, title), h('span', {}, text));
    ui.dialog({ title: 'Which kind of copy?', text: 'A new Word file. Your own text stays as it is.', body: h('div', { class: 'dk-ways' }, choice('track', 'With tracked changes', 'Every change can still be taken or refused in Word, with my reason beside it.'), choice('accept', 'With the changes worked in', 'A clean text. What you refused stays as you had it.')),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Choose where to save', async () => {
        close();
        const got = await work('Writing the copy…', () => send('save', { way }));
        if (got?.name) page.say(`Saved as ${got.name}. ${got.tracked ? plural(got.tracked, 'change') + ' can be taken or refused in Word.' : 'The changes are worked in.'}`, 'good');
      }, 'main') }) });
  }

  // --- what he can do ----------------------------------------------------------------------------------------------
  function going(r) {
    const done = r.completed + r.checked + Number(r.stage === 'seams'), all = r.parts + 1 + r.seams, paused = !state.busy, bar = ui.meter('How far I am', Math.min(1, done / all));
    const text = paused ? 'Not finished yet. What is done stays done.' : r.stage === 'seams' ? 'Checking that the chapters still fit together…' : r.stage === 'review' ? 'Looking at the whole…' : `Reading part ${Math.min(r.parts, r.completed + 1)} of ${r.parts}…`;
    return Object.assign(ui.section(JOBS[r.job]?.[0] || 'At work', {}, h('div', { class: 'card k-free' }, bar, h('p', { class: 'note', role: 'status' }, text, r.usd > 0 && ` So far ${price(r.usd)}.`),
      ui.acts(paused ? { away: button('Forget it', forget, 'quiet'), main: button('Go on', resume, 'main') } : { main: button('Stop', () => send('pause').then(take, (e) => page.say(e.message, 'bad'))) }))), { id: 'dk-going' });
  }
  function todo() {
    const list = h('div', { class: 'card' }), had = state.review?.all > 0, draw = () => list.replaceChildren(...Object.entries(JOBS).map(([job, [title, text]]) => {
      const p = costs?.prices[job], can = p && !p.no;
      return ui.row({ title, sub: p?.no || text, acts: p?.no ? [] : [h('span', { class: 'dk-price' }, can ? about(p) : '…'), button('Choose', () => begin(job))] });
    }));
    draw();
    const rev = state.revision;
    send('prices').then((got) => { if (!gone && rev === state.revision) costs = got, draw(); }, () => {});
    return ui.section(reviewing() ? 'And then?' : 'What shall I do with it?', { text: reviewing() ? (had ? 'The next round goes on from what you keep here.' : 'The next round starts from your text.') : 'I suggest, and you decide on every change. Your file stays as it is.',
      act: reviewing() && button(state.review.earlier.length ? 'Undo this round' : 'Undo all of this', () => run('Taking it back…', 'undo'), 'quiet') }, list);
  }
  /** One job: what it still needs to know, what it costs, and the yes. */
  function begin(job, wish = {}) {
    if (!JOBS[job] && job !== 'consistent') return;
    if (state.doc.example) return page.say('This is only an example. Open a text of your own, and I do that with it.', 'bad');
    const [title, text] = JOBS[job], words = state.doc.map.words, body = h('div', { class: 'form' }), known = costs?.prices[job], data = { job };
    const cost = note(known?.usd ? `${about(known)[0].toUpperCase()}${about(known).slice(1)}.` : 'You see the price before I start.', 'cost');
    let first;
    if (job === 'shorten') {
      data.target = wish.target || Math.max(1, Math.floor(words * 0.75));
      const box = ui.input({ type: 'number', min: 1, max: words - 1, value: data.target, oninput: () => (data.target = box.valueAsNumber) });
      body.append(ui.field('How many words shall stay?', first = box, `It has ${plural(words, 'word')} now.`));
    }
    if (job === 'consistent') body.append(ui.field('What shall I look at?', ui.select('What shall I look at?', [['consistent', 'All of it'], ['spelling', 'Only the spelling'], ['terminology', 'Only one word for one thing'], ['headings', 'Only the headings'], ['tone', 'Only the tone']], 'consistent', (v) => (data.job = v))));
    if (job === 'chapter') {
      const last = state.doc.chapters.length - 1;
      data.anchor = last;
      body.append(ui.field('Where does it go?', ui.select('Where does it go?', [[-1, 'At the beginning'], ...state.doc.chapters.map((c, i) => [i, `After “${short(c.label || 'the beginning', 50)}”`])], last, (v) => (data.anchor = Number(v)))));
    }
    const say = ui.area({ rows: 3, maxlength: 1200, value: wish.request || '', placeholder: job === 'fact' ? 'The answer to a request takes 5 days now.' : job === 'chapter' ? 'Working from home: when it is possible, and whom to tell.' : 'For example names, or words you like.' });
    body.append(ui.field(job === 'fact' ? 'What is new?' : job === 'chapter' ? 'What is the chapter about?' : 'Anything I should know? You can leave this empty.', say));
    if (job === 'fact' || job === 'chapter') first = say;
    if (!['brief', 'contradictions', 'chapter'].includes(job)) body.append(h('label', { class: 'dk-tick' }, h('input', { type: 'checkbox', onchange: (e) => (data.allowProtected = e.target.checked) }), h('span', {}, 'Also change quotes, legal text, formulas and tables')));
    if (state.review?.all > 0 && reviewing()) body.append(h('label', { class: 'dk-tick' }, h('input', { type: 'checkbox', onchange: (e) => (data.original = e.target.checked) }), h('span', {}, 'Start again from my own text instead of what I kept so far')));
    pay(title, text, body, cost, () => ({ ...data, request: say.value.trim() }), 'Start', known?.usd, first);
  }
  const resume = () => { const r = state.review; pay(JOBS[r.job]?.[0] || 'Go on', 'I go on where I stopped.', h('div', {}), note('You see the price before I start.', 'cost'), () => ({ resume: true }), 'Go on'); };
  /** The price is worked out from what they chose. When it is not the one they saw, they see it before anything starts. */
  function pay(title, text, body, cost, data, start, shown = 0, first) {
    const wrong = h('p', { class: 'note bad', role: 'alert', hidden: true }), safe = note('The text goes to OpenAI part by part, without private values. Nothing is changed in your file, and you can stop whenever you like.', 'safe');
    const tellPrice = (p) => { const s = `${about(p)}.${p.usd > p.remaining && p.remaining > 0 ? ` Your spending limit leaves ${price(p.remaining)}, so I stop there.` : ''}${p.replaces ? ' It takes the place of the review I still had.' : ''}`; cost.querySelector('span')?.replaceChildren(s[0].toUpperCase() + s.slice(1)); };
    let seen = shown, key = true;
    const box = ui.dialog({ title, text, first, body: h('div', { class: 'dk-ways' }, body, cost, safe, wrong), acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button(start, async () => {
      wrong.hidden = true;
      try {
        if (!key) return close(), leaveTo('settings');
        const got = await send('estimate', data());
        tellPrice(got);
        if (!got.hasKey) { key = false; throw Error('This needs your OpenAI key. Press once more to add it in Settings.'); }
        if (!(got.remaining > 0)) throw Error('Your spending limit is reached. You can raise it under Cost.');
        if (got.usd > seen * 1.25 + 0.005) { const known = seen; seen = got.usd; throw Error(known ? 'That costs more than I said before. Press once more if that is fine.' : 'This is what it costs. Press once more to start.'); }
        close();
        side = null;
        const next1 = await work('Starting…', () => send('start', { token: got.token }));
        if (next1) take(next1);
      } catch (e) {
        wrong.textContent = e.message || 'That didn’t work. Try it again.';
        wrong.hidden = false;
      }
    }, 'flow') }) });
    // The price of what is still to do is known at once.
    if (!shown) send('estimate', data()).then((p) => { tellPrice(p); seen = p.usd; }, () => {});
    return box;
  }

  on((event) => {
    if (gone) return;
    if (event.expired) {
      shut();
      state = null;
      return page.show({ text: '' }, ui.empty('Your account was changed', 'Open this page again to go on.', { mark: sign('manuscript') }));
    }
    if (!event.refresh || !state) return;
    clearTimeout(late);
    late = setTimeout(async () => {
      try {
        const next = await ask('view');
        if (gone || document.querySelector('dialog[open]') && next.revision === state.revision) return;
        next.revision === state.revision && !next.intent ? 0 : progress(next) || take(next);
      } catch (e) { gone || page.say(e.message, 'bad'); }
    }, 65);
  });
  /** While he works only the bar moves; the page stays where one is reading. */
  function progress(next) {
    const bar = page.body.querySelector('#dk-going');
    if (!bar || !next.busy || !state.busy || next.intent || next.review?.stage === 'done' || next.doc?.name !== state.doc?.name) return false;
    state = next;
    bar.replaceWith(going(next.review));
    return true;
  }

  const leave = () => {
    if (gone) return;
    gone = true;
    clearTimeout(late);
    shut();
    document.querySelector('dialog[open]')?.remove();
    el.replaceChildren();
    call('leave', id).catch(() => {});
  };
  try {
    const first = await ask('view');
    if (first.given) state = first, landing(), run('Reading the text…', 'given');
    else take(first);
    if (open === 'sample' && !first.doc) run('Opening the example…', 'sample');
  } catch (e) { leave(); throw e; }
  return leave;
}
