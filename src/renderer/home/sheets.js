// Worksheets: a shelf of them with one line that makes a new one; the sheet that is open, one question at a time with Bob
// beside it; the whole of it as it is on paper; and what came of it at the end.
import { ICONS } from '../icons.js';
import { coach, cover, dial, dots, figure, options, pick, prose, rich, stat, stats, styled } from './learn.js';
import { paper } from './sheets-paper.js';

await Promise.all([styled('home/sheets.css'), styled('home/sheets-paper.css')]);

const LARGEST = 40e6; // bytes of a dropped file
const PURPOSES = [['practice', 'Practice'], ['print', 'Homework to print'], ['test', 'Test with time']];
const STYLES = [['', 'A mix of all kinds'], ['problems', 'Problems with working'], ['essay', 'Essays']];
const LEVELS = [['mixed', 'Easy to hard'], ['easy', 'Easier'], ['middle', 'Middle'], ['hard', 'Harder']];
const IDEAS = ['Fractions for grade 5', 'Photosynthesis', 'French past tense', 'Newton’s laws, hard', 'Percentages in daily life', 'The French Revolution'];
const SIGNS = ['²', '³', '√(', '·', '/', '±', '≤', '≥', 'π'];
const many = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const half = (n) => (n % 1 ? n.toFixed(1) : String(n));
const minutes = (ms) => Math.max(1, Math.round(ms / 60e3));

export async function mount(el, { call, on, ui, go, open: wanted, detail = () => {} }) {
  const { h, button } = ui, sign = (name) => ui.icon(...ICONS[name]), signed = (name, b) => (b.prepend(sign(name)), b);
  let state = await call('view');
  let mode = ''; // of the open sheet: 'one' question at a time, all of it as 'paper', or the 'result'
  let busyWith = '';
  const looks = new Map(), figures = new Map(), typed = new Map(); // covers by sheet, drawings by question, answers by question as they are typed
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  /** Whatever the main process answers with as a whole is what is shown. */
  const show = async (fn) => {
    const got = await attempt(fn);
    if (got?.sheets) take(got);
    return got;
  };
  const page = h('div', { class: 'sh' });
  el.append(page);
  const icon = (name, label, fn) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick: fn }, sign(name));

  // ------------------------------------------------------------------------------- a new one ---
  const wish = { level: 'mixed', count: 0, minutes: 0 };
  let purpose = 'practice', style = '', toPrint = false; // what it is for, what is in it, and whether the next one opens as it is on paper
  let feed = ''; // where it comes from: '' a topic, 'notes', 'theirs'
  const line = h('input', { class: 'input', type: 'text', maxlength: '400', 'aria-label': 'What do you want to practice?', placeholder: `${IDEAS[new Date().getDate() % IDEAS.length]} …`, autocomplete: 'off', oninput: () => ready(), onkeydown: (e) => e.key === 'Enter' && !make.disabled && create() });
  const notes = h('textarea', { class: 'input', rows: '5', 'aria-label': 'Your text', oninput: () => ready() });
  const make = signed('spark', button('Make it', () => create(), 'main'));
  const kindOf = () => (purpose === 'test' ? 'quiz' : style || (purpose === 'print' ? 'worksheet' : 'practice'));
  const wished = () => ({ ...wish, kind: kindOf(), timed: purpose === 'test' });
  const what = ui.seg('What for?', PURPOSES, purpose, (v) => ((purpose = v), usual()));
  const says = h('p', { class: 'sh-says', role: 'status' });
  const level = ui.field('How hard', ui.select('How hard', LEVELS, 'mixed', (v) => (wish.level = v)));
  const count = ui.select('How many', [[0, 'As many as fit'], ...[3, 5, 8, 10, 15, 20, 25].map((n) => [n, `${n} questions`])], 0, (v) => ((wish.count = v), usual()));
  const time = ui.select('How long', [[0, 'As long as it takes'], ...[10, 15, 20, 30, 45, 60, 90].map((n) => [n, `${n} minutes`])], 0, (v) => ((wish.minutes = v), usual()));
  const styles = ui.field('What kind', ui.select('What kind', STYLES, '', (v) => ((style = v), usual())));
  /** Says what comes of it as it is set now. */
  function usual() {
    const n = state.usual?.[kindOf()] || 8, long = wish.minutes || Math.max(5, Math.round((wish.count || n) * 2.5));
    count.children[0].textContent = `As usual: ${n}`;
    time.children[0].textContent = purpose === 'test' ? 'As the questions need' : 'As long as it takes';
    styles.hidden = purpose === 'test';
    says.textContent = {
      practice: 'I help in small steps while you work, and mark it at the end.',
      print: 'It opens as it looks on paper. The answers get a page of their own.',
      test: `You have ${long} minutes. I keep quiet until you hand it in.`,
    }[purpose];
  }
  const ready = () => (make.disabled = !!state.making || !state.hasKey || !(feed ? notes.value.trim() : line.value.trim()));
  async function create() {
    const data = { ...wished(), topic: line.value.trim() };
    if (!state.hasKey || make.disabled) return;
    make.disabled = true;
    toPrint = purpose === 'print' && feed !== 'theirs';
    const done = await attempt(() => (feed === 'theirs' ? call('theirs', { text: notes.value }) : call('make', { ...data, notes: feed ? notes.value : '' })));
    if (done) line.value = notes.value = '', from('');
    ready();
  }
  const quick = (what, data = {}) => ((toPrint = purpose === 'print' && feed !== 'theirs'), attempt(() => call(what, { ...wished(), ...data, theirs: feed === 'theirs' })));
  const feeds = h('div', { class: 'sh-from', role: 'group', 'aria-label': 'What it is made from' });
  const room = h('div', { class: 'sh-notes' });
  function from(what) {
    feed = feed === what ? '' : what;
    drawFeeds();
    if (feed) notes.focus();
  }
  function drawFeeds() {
    const chip = (name, text, fn, on = false) => signed(name, h('button', { class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: fn }, text));
    const decks = chip('cards', 'My cards', () => ui.menu(decks, state.decks.flatMap((d) => [{ text: d.name, icon: sign('cards'), run: () => quick('deck', { id: d.id }) }, ...(d.weak.length ? [{ text: `What I find hard: ${d.weak.slice(0, 2).join(', ')}`, icon: sign('bulb'), run: () => quick('deck', { id: d.id, weak: true }) }] : [])])));
    feeds.replaceChildren(h('span', {}, 'Make it from'), chip('text', 'My notes', () => from('notes'), feed === 'notes'), chip('copy', 'What I copied', () => quick('copied')), ...(state.decks?.length ? [decks] : []), chip('page', 'A worksheet I have', () => from('theirs'), feed === 'theirs'));
    notes.placeholder = feed === 'theirs' ? 'Paste the questions of your worksheet or assignment, or drop the file here' : 'Paste your notes here, or drop a file';
    room.replaceChildren(...(feed ? [notes, h('div', { class: 'sh-notes-foot' }, h('span', {}, sign('lock'), feed === 'theirs' ? 'I take your questions as they are and work out the answers myself. The text goes to OpenAI once.' : 'Every question rests on your notes. The text goes to OpenAI once.'), ui.acts({ quiet: signed('folder', button('Choose a file', () => quick('file'))), main: make }))] : []));
    if (!feed) asking.append(make);
    asking.hidden = purposes.hidden = feed === 'theirs';
    ready();
  }
  const purposes = h('div', { class: 'sh-what' }, h('b', { 'aria-hidden': 'true' }, 'What for?'), what, says), asking = h('div', { class: 'sh-line' }, line, make);
  const more = ui.fold('More', ui.fields(level, ui.field('How many', count), ui.field('How long', time), styles), feeds, room);
  const maker = h('section', { class: 'sh-make' }, h('h2', { class: 'sr' }, 'A new worksheet'), purposes, asking, more);
  const over = (e) => {
    if (state.open || ![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    maker.classList.toggle('over', e.type !== 'drop');
  };
  async function dropped(e) {
    const file = e.dataTransfer?.files?.[0];
    if (!file || state.open) return;
    over(e);
    toPrint = purpose === 'print' && feed !== 'theirs';
    if (state.making) return ui.toast('I’m still making the worksheet before this one.');
    if (file.size > LARGEST) return ui.toast('That file is too large for me.');
    await attempt(async () => call('drop', { ...wished(), name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), theirs: feed === 'theirs' }));
  }
  el.addEventListener('dragover', over);
  el.addEventListener('dragleave', (e) => !el.contains(e.relatedTarget) && maker.classList.remove('over'));
  el.addEventListener('drop', dropped);

  // ------------------------------------------------------------------------------- the shelf ---
  const find = h('input', { class: 'input', type: 'search', placeholder: 'Find a worksheet', 'aria-label': 'Find a worksheet', oninput: () => shelf() });
  const shelfBox = h('div', { class: 'sh-shelf' }), going = h('div', {}), shelfHead = h('h2', { class: 'h2' }, 'Your worksheets', find), meter = ui.meter('How far the new worksheet is');
  async function dress(box, id) {
    if (!looks.has(id)) looks.set(id, call('look', id).catch(() => null));
    const look = await looks.get(id);
    if (look && !box.firstElementChild) box.replaceWith(cover(look, 'large'));
  }
  function card(s) {
    const art = h('span', { class: `cover hue-${s.hue} large`, 'aria-hidden': 'true' }), far = s.done ? null : s.answered / Math.max(1, s.count);
    dress(art, s.id);
    const more = icon('more', `More for ${s.title}`, (e) => (e.stopPropagation(), menuOf(s, more)));
    const box = h('article', { class: `sh-card hue-${s.hue}` },
      h('button', { class: 'sh-open', 'aria-label': `Open ${s.title}`, onclick: () => openSheet(s.id) }),
      h('div', { class: 'sh-art' }, art, s.done && h('b', { class: 'sh-score' }, `${Math.round(s.part * 100)}%`)),
      h('div', { class: 'sh-about' }, h('h3', {}, ...rich(s.title)), h('p', {}, [s.subject, s.kind, many(s.count, 'question')].filter(Boolean).join(' · ')),
        h('div', { class: 'sh-far' }, s.done ? h('span', {}, `Done, ${half(s.got)} of ${half(s.of)} points`) : s.answered ? [ui.meter(`${s.title}: how far you are`, far), h('span', {}, `${s.answered} of ${s.count}`)] : h('span', {}, s.minutes ? `About ${s.minutes} minutes` : 'Not begun'))), more);
    box.dataset.id = s.id;
    return box;
  }
  function menuOf(s, at) {
    ui.menu(at, [
      { text: 'Print', icon: sign('page'), run: () => attempt(() => call('print', { id: s.id })) }, { text: 'Save as PDF', icon: sign('open'), run: () => save(s.id, 'pdf') }, { text: 'Save for Word', icon: sign('text'), run: () => save(s.id, 'docx') }, null,
      { text: 'Another one like it', icon: sign('spark'), off: !state.hasKey || !!state.making, run: () => attempt(() => call('more', { id: s.id, how: 'like' })) }, { text: 'Rename', icon: sign('brush'), run: () => rename(s) }, { text: 'Duplicate', icon: sign('copy'), run: () => attempt(() => call('copy', s.id)) }, null,
      { text: 'Delete', icon: sign('bin'), danger: true, run: () => remove(s) },
    ]);
  }
  function rename(s) {
    const box = h('input', { class: 'input', type: 'text', maxlength: '80', value: s.title, 'aria-label': 'Name' });
    box.value = s.title;
    ui.dialog({ title: 'Rename this worksheet', body: [box], first: box, acts: (close) => { const ok = button('Rename', async () => (await attempt(() => call('rename', { id: s.id, title: box.value }))) && close(), 'main'); box.addEventListener('keydown', (e) => e.key === 'Enter' && ok.click()); return ui.acts({ quiet: button('Cancel', () => close(), 'quiet'), main: ok }); } });
  }
  /** The one they are in the middle of, so that going on is one press. */
  function onward(s) {
    const art = h('span', { class: `cover hue-${s.hue} large`, 'aria-hidden': 'true' });
    dress(art, s.id);
    return h('section', { class: `onward hue-${s.hue}` }, art, h('div', { class: 'grow' }, h('h2', {}, ...rich(s.title)), h('p', {}, [s.subject, s.kind].filter(Boolean).join(' · ')), h('div', { class: 'far' }, ui.meter('How much you have answered', s.answered / Math.max(1, s.count)), h('span', {}, `${s.answered} of ${s.count} answered`))),
      button('Go on', () => openSheet(s.id), 'flow big'));
  }
  let hidden = ''; // the one whose place is taken by the line with the way back
  async function remove(s) {
    const box = [...shelfBox.children].find((c) => c.dataset?.id === s.id);
    hidden = s.id;
    if (!(await attempt(() => call('remove', s.id)))) return void (hidden = '');
    if (box) ui.undone(box, `Deleted: ${s.title}`, () => attempt(async () => (await call('undo'), (hidden = ''), shelf())));
  }
  const save = (id, as, key) => attempt(async () => {
    const file = await call('saveAs', { id, as, key });
    ui.toast('It is in Documents, in the folder Bob.', ['Show it', () => call('show', file)]);
  });
  function first() {
    const ideas = IDEAS.slice(0, 4).map((t) => h('button', { class: 'chip', onclick: () => ((line.value = t), ready(), line.focus()) }, t));
    return h('section', { class: 'sh-first' }, h('div', { class: 'sh-sample', 'aria-hidden': 'true' }, h('div', {}, h('b', {}), h('i', {}), h('i', {}), h('span', {}, 'A'), h('span', {}, 'B'), h('span', {}, 'C'))),
      h('div', {}, h('h2', {}, 'Practice with me beside you'), h('p', {}, 'I make the questions, help in small steps when you are stuck, look at your own working, and mark it all at the end. You can also print it.'),
        ui.acts({ main: signed('play', button('Try one now', () => show(() => call('example')), 'flow')) }), state.hasKey ? h('div', { class: 'sh-ideas' }, h('span', {}, 'Or begin with'), ...ideas) : null));
  }
  function shelf() {
    const q = find.value.trim().toLowerCase(), list = state.sheets.filter((s) => s.id !== hidden && s.id !== state.making?.id && `${s.title} ${s.subject} ${s.kind}`.toLowerCase().includes(q));
    find.hidden = state.sheets.length < 6;
    shelfHead.hidden = !state.sheets.length;
    const undone = shelfBox.querySelector?.('.undone');
    shelfBox.replaceChildren(...list.map(card), ...(!list.length && q ? [h('p', { class: 'note' }, 'No worksheet has that in its name.')] : []));
    if (undone && hidden) shelfBox.prepend(undone);
  }
  function drawMaking() {
    const m = state.making;
    if (!m) return void going.replaceChildren();
    meter.set(m.all ? m.done / m.all : 0);
    going.replaceChildren(h('section', { class: 'sh-making', 'aria-live': 'polite' }, h('span', { class: 'cover small hue-amber', 'aria-hidden': 'true' }, sign('spark')),
      h('div', { class: 'grow' }, h('b', {}, m.kind === 'theirs' ? 'I’m reading your worksheet' : `I’m writing ${m.name || 'your worksheet'}`), h('small', {}, m.done ? `${m.done}${m.all ? ` of ${m.all}` : ''} ${m.done === 1 && !m.all ? 'question' : 'questions'} checked and ready` : 'The first question is there in a moment'), m.all ? meter : null),
      ui.acts({ quiet: button('Cancel', () => call('cancel'), 'quiet'), main: m.id && button('Begin', () => openSheet(m.id), 'main') })));
  }
  function drawShelf() {
    const none = !state.sheets.filter((s) => s.id !== hidden).length && !state.making;
    if (!page.contains(maker)) {
      page.className = 'sh';
      page.replaceChildren(ui.head('Worksheets', 'Practice made for you, with me beside you. Print it, or work on it here.'), h('div', {}), h('div', {}), maker, going, h('div', {}), shelfHead, shelfBox);
      drawFeeds();
    }
    page.children[1].replaceChildren(...[state.trouble && ui.notice({ what: 'I couldn’t save your worksheets', means: state.trouble, acts: [button('Try again', () => call('save'))] }), !state.hasKey && ui.notice({ what: 'New worksheets need your OpenAI key', means: 'The one to try works without it, and so does all you have already.', acts: [button('Add the key', () => go('settings', 's-key'))] })].filter(Boolean));
    const begun = state.sheets.filter((s) => !s.done && s.answered && s.id !== hidden && s.id !== state.making?.id).sort((a, b) => b.used - a.used)[0];
    page.children[2].replaceChildren(...(begun ? [onward(begun)] : []));
    page.children[5].replaceChildren(...(none ? [first()] : []));
    drawMaking();
    shelf();
    usual();
    ready();
  }

  // ------------------------------------------------------------------------------ the open one ---
  const openSheet = (id) => show(() => call('open', id));
  async function close() {
    await flush();
    await show(() => call('close'));
  }
  const now = () => state.open.questions[state.open.at];
  let timer = null, waiting = null;
  /** What they type is kept at once here, and a moment later on the disk. */
  function answered(q, a, soon = false) {
    typed.set(q.id, a);
    clearTimeout(timer);
    waiting = q.id;
    if (soon) return void flush();
    timer = setTimeout(flush, 350);
  }
  async function flush() {
    clearTimeout(timer);
    const id = waiting;
    waiting = null;
    if (id && state.open) await attempt(() => call('answer', { id, a: typed.get(id) }));
  }
  /** Of the question as it is now: what a field was drawn from may be older. */
  const answerOf = (q) => (typed.has(q.id) ? typed.get(q.id) : (state.open?.questions.find((x) => x.id === q.id) || q).work.a);
  const empty = (q, a = answerOf(q)) => (Array.isArray(a) ? !a.length || (q.type !== 'many' && q.type !== 'order' && a.every((x) => x === null || x === '')) : a && typeof a === 'object' ? !(a.final || a.work || typeof a.v === 'boolean') : a === null || a === undefined || a === '');
  async function act(name, data = {}) {
    if (busyWith) return;
    await flush();
    const q = now();
    busyWith = name;
    drawCoach();
    const got = await show(() => call('act', { name, id: q.id, a: answerOf(q), ...data }));
    busyWith = '';
    if (state.open) drawCoach();
    if (got && name === 'similar') ui.tell('Here is one like it.');
  }
  async function step(by) {
    await flush();
    const to = state.open.at + by;
    if (to < 0 || to >= state.open.questions.length) return;
    await show(() => call('go', to));
    page.querySelector('.sh-q input, .sh-q textarea')?.focus({ preventScroll: true });
  }

  // --- places to answer in, one for each kind of question ---
  /** Formulas are shown as they will be read, while they type. */
  const mirror = (box) => {
    const out = h('p', { class: 'sh-mirror', 'aria-hidden': 'true' }), put = () => {
      const v = box.value.trim(), last = v.split('\n').at(-1);
      out.replaceChildren(...(/[\^√/_²³]|sqrt|\d[a-z]/i.test(last) && last.length < 80 && !/[$\\]/.test(last) ? rich(`$${last}$`) : []));
    };
    box.addEventListener('input', put);
    put();
    return out;
  };
  const type = (box, sign) => {
    const at = box.selectionStart ?? box.value.length, to = box.selectionEnd ?? at;
    box.value = box.value.slice(0, at) + sign + box.value.slice(to);
    box.focus();
    box.setSelectionRange?.(at + sign.length, at + sign.length);
    box.dispatchEvent(new Event('input'));
  };
  const signsFor = (box) => h('div', { class: 'sh-signs', role: 'group', 'aria-label': 'Signs' }, ...SIGNS.map((s) => h('button', { 'aria-label': s, onmousedown: (e) => e.preventDefault(), onclick: () => type(box(), s) }, s.replace('(', ''))));
  function text(value, label, onchange, { lines = 0, wide = '', off = false, enter = true, hint = '' } = {}) {
    const box = h(lines ? 'textarea' : 'input', { class: `input ${wide}`.trim(), 'aria-label': label, placeholder: hint, spellcheck: lines ? 'true' : 'false', autocomplete: 'off', ...(lines ? { rows: String(lines) } : { type: 'text' }), oninput: () => onchange(box.value) });
    box.value = value || '';
    box.readOnly = off;
    if (!lines && enter) box.addEventListener('keydown', (e) => e.key === 'Enter' && !e.ctrlKey && (e.preventDefault(), state.open.help || state.open.done ? act('check') : step(1)));
    return box;
  }
  const verdict = (part) => (part === true ? ' right' : part === false ? ' wrong' : '');
  /** Chips to fill gaps from. */
  const bank = (q, boxes, off) => (q.bank?.length && !off ? h('div', { class: 'sh-bank' }, ...q.bank.map((w) => {
    const b = h('button', { class: 'chip', onmousedown: (e) => e.preventDefault(), onclick: () => {
      const free = boxes.find((x) => x === document.activeElement) || boxes.find((x) => !x.value.trim());
      if (free) (free.value = w), free.dispatchEvent(new Event('input')), (boxes.find((x) => !x.value.trim()) || free).focus();
    } }, ...rich(w));
    return b;
  })) : null);

  function field(q, off) {
    const m = q.work.mark, a = answerOf(q), parts = m?.parts;
    const again = (v) => (answered(q, v, true), drawQuestion(true)); // a choice shows at once
    switch (q.type) {
      case 'choice': return [options(q.choices, { chosen: Number.isInteger(a) ? [a] : [], right: off ? q.right : null, onpick: again })];
      case 'many': return [options(q.choices, { many: true, chosen: a || [], right: off ? q.right : null, onpick: (i) => again((a || []).includes(i) ? a.filter((x) => x !== i) : [...(a || []), i].sort((x, y) => x - y)) })];
      case 'true': {
        const v = a?.v, why = text(a?.why, 'Why', (w) => answered(q, { ...(answerOf(q) || {}), why: w }), { lines: 3, off, hint: 'Because …' });
        return [h('div', { class: 'sh-two' }, options(['True', 'False'], { chosen: typeof v === 'boolean' ? [v ? 0 : 1] : [], right: off && q.key ? [q.key === 'True' ? 0 : 1] : null, onpick: (i) => again({ why: '', ...(answerOf(q) || {}), v: i === 0 }) })), why];
      }
      case 'label': case 'table': {
        const boxes = gaps(q, off);
        if (q.type === 'label') return [bank(q, boxes, off), h('ol', { class: 'sh-names' }, ...boxes.map((b, i) => h('li', {}, h('b', {}, String(i + 1)), b)))].filter(Boolean);
        let n = 0;
        return [h('div', { class: 'sh-table' }, h('table', {}, q.head.length ? h('thead', {}, h('tr', {}, ...q.head.map((c) => h('th', {}, ...rich(c))))) : null, h('tbody', {}, ...q.rows.map((r) => h('tr', {}, ...r.map((c) => (c === null ? h('td', { class: 'open' }, boxes[n++]) : h('td', {}, ...rich(c)))))))))];
      }
      case 'match': {
        const had = q.left.map((_, i) => a?.[i] ?? null), at = had.indexOf(null);
        let here = slot >= 0 && slot < had.length ? slot : at;
        const put = (n) => { const to = here >= 0 ? here : had.indexOf(null); if (to < 0) return; had.forEach((v, i) => v === n && (had[i] = null)); had[to] = n; slot = -1; again([...had]); };
        return [h('div', { class: 'sh-match' }, h('div', { role: 'list' }, ...q.left.map((l, i) => h('div', { class: 'sh-pair', role: 'listitem' }, h('span', {}, ...rich(l)), h('button', { class: `sh-slot${i === here && !off ? ' here' : ''}${off ? verdict(parts?.[i]) : ''}${had[i] === null ? '' : ' full'}`, disabled: off, 'aria-label': `${l}: ${had[i] === null ? 'nothing yet' : q.pairs[had[i]]}`, onclick: () => ((slot = i), had[i] !== null && ((had[i] = null), answered(q, [...had], true)), drawQuestion(true)) }, ...(had[i] === null ? [off ? '' : 'Choose'] : rich(q.pairs[had[i]])))))),
          off ? null : h('div', { class: 'sh-picks', role: 'group', 'aria-label': 'What belongs there' }, ...q.mix.map((n) => h('button', { class: `chip${had.includes(n) ? ' used' : ''}`, onclick: () => put(n) }, ...rich(q.pairs[n])))))];
      }
      case 'order': {
        const list = Array.isArray(a) && a.length === q.items.length ? [...a] : [...q.mix], move = (i, by) => { const to = i + by; if (to < 0 || to >= list.length) return; [list[i], list[to]] = [list[to], list[i]]; again(list); setTimeout(() => page.querySelectorAll('.sh-sort li')[to]?.querySelectorAll('button')[by < 0 ? 0 : 1]?.focus()); };
        const box = h('ol', { class: 'sh-sort' }, ...list.map((n, i) => {
          const li = h('li', { class: off ? verdict(parts?.[i]).trim() : '', draggable: off ? null : 'true' }, h('b', {}, String(i + 1)), h('span', {}, ...rich(q.items[n])), off ? null : h('div', {}, icon('up', `Move up: ${q.items[n]}`, () => move(i, -1)), icon('up', `Move down: ${q.items[n]}`, () => move(i, 1))));
          li.addEventListener('dragstart', (e) => (e.dataTransfer.setData('text/plain', String(i)), (e.dataTransfer.effectAllowed = 'move'), li.classList.add('held')));
          li.addEventListener('dragend', () => li.classList.remove('held'));
          li.addEventListener('dragover', (e) => (e.preventDefault(), li.classList.add('into')));
          li.addEventListener('dragleave', () => li.classList.remove('into'));
          li.addEventListener('drop', (e) => { const had = e.dataTransfer.getData('text/plain'); e.preventDefault(); li.classList.remove('into'); if (/^\d$/.test(had) && Number(had) !== i) list.splice(i, 0, ...list.splice(Number(had), 1)), again(list); });
          return li;
        }));
        return [box, Array.isArray(a) || off ? null : signed('check', button('It is right as it stands', () => again(list), 'quiet'))].filter(Boolean);
      }
      case 'number': {
        const box = text(a, 'Your answer', (v) => answered(q, v), { off, hint: 'A number' });
        return [h('div', { class: 'sh-number' }, box, q.unit ? h('span', {}, ...rich(q.unit)) : null)];
      }
      case 'solve': {
        const work = text(a?.work, 'Your working', (v) => answered(q, { final: '', ...(answerOf(q) || {}), work: v }), { lines: 5, off, hint: 'Your working, one step a line', wide: 'sh-work' }), final = text(a?.final, 'Your answer', (v) => answered(q, { work: '', ...(answerOf(q) || {}), final: v }), { off });
        let last = work;
        for (const b of [work, final]) b.addEventListener('focus', () => (last = b));
        return [h('div', { class: 'sh-pad' }, off ? null : signsFor(() => last), work, mirror(work)), h('label', { class: 'sh-final' }, h('span', {}, 'Answer'), final), mirror(final)];
      }
      case 'write': {
        const words = (v) => v.trim().split(/\s+/).filter(Boolean).length, n = h('small', {}, ''), tellN = (v) => (n.textContent = many(words(v), 'word')), box = text(a, 'Your text', (v) => (answered(q, v), tellN(v)), { lines: 9, off, wide: 'sh-write', hint: 'Write here' });
        tellN(box.value);
        return [q.rubric && h('ul', { class: 'sh-rubric' }, ...q.rubric.map((r) => h('li', {}, sign('check'), h('span', {}, r.what), h('small', {}, half(r.points))))), box, n].filter(Boolean);
      }
      default: { // short
        const box = text(a, 'Your answer', (v) => answered(q, v), { off, hint: 'Your answer' }), maths = /\$/.test(q.q);
        return [maths && !off ? signsFor(() => box) : null, box, maths ? mirror(box) : null].filter(Boolean);
      }
    }
  }
  let slot = -1;

  // --- the question ---
  const left = h('div', { class: 'sh-left' }), right = h('aside', { class: 'sh-coach', 'aria-label': 'My help beside you' }), row = h('div', { class: 'sh-row' });
  let drawn = '', beside = '', shownFor = '';
  const locked = (q) => !!state.open.done || (q.work.mark?.state === 'right' && q.right !== undefined);
  async function draw_(q, box) {
    if (!figures.has(q.id)) figures.set(q.id, call('figure', q.id).catch(() => null));
    try {
      const f = figure(await figures.get(q.id));
      if (f) box.replaceChildren(f);
    } catch { /* the question stands there without it */ }
  }
  function drawQuestion(force = false) {
    const s = state.open, q = now(), i = s.at, key = JSON.stringify([s.id, q.id, q.work.mark, q.work.seen, s.done, s.questions.length, s.help, state.making?.id]);
    if (!force && key === drawn) return;
    const fresh = !drawn.startsWith(JSON.stringify([s.id, q.id]).slice(0, -1)), off = locked(q), m = q.work.mark, active = document.activeElement?.closest?.('.sh-q') && document.activeElement.getAttribute('aria-label');
    drawn = key;
    const reading = q.text && s.texts[q.text - 1], drawing = q.figure && h('div', { class: 'sh-figure' });
    if (drawing) draw_(q, drawing);
    const head = h('div', { class: 'sh-tags' }, h('b', {}, `Question ${q.number || i + 1}`), h('span', {}, [q.topic !== 'General' && q.topic, many(q.points, 'point').replace(/^(\S+)/, half(q.points))].filter(Boolean).join(' · ')), h('span', { class: 'sh-level', role: 'img', 'aria-label': ['Easy', 'Middle', 'Hard'][q.level - 1] }, ...[1, 2, 3].map((n) => h('i', { class: n <= q.level ? 'on' : '' }))),
      q.extra && h('span', { class: 'tag' }, 'Extra'), q.beyond && h('span', { class: 'tag' }, 'Beyond your notes'), h('button', { class: 'icon-btn', title: 'Read it to me', 'aria-label': 'Read it to me', onclick: () => act('read') }, sign('speak')));
    const mark = m && h('div', { class: `sh-mark ${m.state}`, role: 'status' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, sign({ right: 'check', almost: 'forward', open: 'eye', blank: 'more' }[m.state] || 'close')), h('div', {}, h('b', {}, { right: 'Right', almost: 'Almost', wrong: 'Not yet', blank: 'Left empty', open: 'Your call' }[m.state], h('small', {}, `${half(m.got)} of ${half(m.of)}`)), m.remark && (s.done || m.state === 'open') && h('p', {}, ...rich(m.remark)), m.where && s.done && h('p', {}, 'Here: ', h('q', {}, m.where))),
      m.state === 'open' ? ui.acts({ other: [button('No', () => claim(q, 'no')), button('Half', () => claim(q, 'half')), button('Yes', () => claim(q, 'yes'))] }) : m.state !== 'right' && m.state !== 'blank' && button('I was right', () => claim(q, 'yes'), 'quiet'));
    const solved = q.key && (s.done || q.work.seen || m?.state === 'right') && m?.state !== 'open' && !['choice', 'many', 'order'].includes(q.type) && h('div', { class: 'sh-key' }, h('b', {}, q.unsure ? 'What I worked out' : 'The answer'), ...(q.type === 'match' ? [h('ul', {}, ...q.left.map((l, n) => h('li', {}, ...rich(`${l}: **${q.pairs[n]}**`))))] : prose(q.key)), q.because && h('p', {}, ...rich(q.because)), q.unsure && h('small', {}, 'I could not check this one, so compare it with your class.'));
    const last = i === s.questions.length - 1, nav = h('div', { class: 'sh-nav' }, signed('back', button('Back', () => step(-1), 'quiet')), h('span', {}), s.help && !s.done && !off && m?.state !== 'right' ? button('Check', () => act('check'), m ? '' : 'main') : null,
      s.done ? (last ? button('Results', () => ((mode = 'result'), draw()), 'main') : button('Next', () => step(1), 'main')) : last ? button(state.making?.id === s.id ? 'More is coming' : 'Hand it in', () => finish(), off || !s.help || m ? 'main' : '') : button('Next', () => step(1), off || !s.help || m ? 'main' : ''));
    nav.children[0].disabled = i === 0;
    if (last && state.making?.id === s.id) [...nav.children].at(-1).disabled = true;
    left.replaceChildren(...[reading && h('details', { class: 'sh-reading', open: 'open' }, h('summary', {}, sign('chevron'), reading.title || 'Read this first'), h('div', {}, ...prose(reading.text))),
      h('section', { class: `sh-q${fresh ? ' fresh' : ''}`, 'aria-label': `Question ${i + 1} of ${s.questions.length}` }, head, q.type === 'gaps' ? h('h2', {}, 'Fill the gaps') : h('h2', { class: String(q.q).length > 220 ? 'long' : '' }, ...prose(q.q)), q.note && h('p', { class: 'note' }, q.note), q.unseen && h('p', { class: 'note' }, 'There was a drawing with it that I could not see. Keep your sheet beside you.'), drawing, h('div', { class: 'sh-field' }, ...(q.type === 'gaps' ? gapped(q, off) : field(q, off))), mark, solved, s.done && q.mistake && h('p', { class: 'sh-mistake' }, h('b', {}, 'Common mistake: '), ...rich(q.mistake))), nav].filter(Boolean));
    if (active && !fresh) [...left.querySelectorAll('input, textarea')].find((x) => x.getAttribute('aria-label') === active)?.focus({ preventScroll: true });
    if (fresh) ui.tell(`Question ${i + 1} of ${s.questions.length}`);
  }
  /** Places for a word or a number, as they stand in a text, a table or beside a drawing. */
  function gaps(q, off) {
    const a = answerOf(q), had = q.sizes.map((_, i) => a?.[i] || ''), last = q.sizes.length - 1;
    const boxes = q.sizes.map((_, i) => {
      const box = text(had[i], `Gap ${i + 1}`, (v) => { had[i] = v; answered(q, [...had]); }, { off, enter: i === last, wide: `sh-gap${verdict(q.work.mark?.parts?.[i])}` });
      if (i < last) box.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), boxes[i + 1].focus()));
      return box;
    });
    return boxes;
  }
  /** A text whose gaps are filled in where they stand. */
  function gapped(q, off) {
    const boxes = gaps(q, off), size = Math.max(7, Math.min(22, Math.max(...q.sizes) + 4));
    let n = 0;
    for (const b of boxes) b.style.width = `${size}ch`;
    return [h('div', { class: 'sh-gapped' }, ...String(q.q).split(/\n\s*\n/).map((p) => h('p', {}, ...rich(p, { gap: () => boxes[n++] || '' })))), bank(q, boxes, off)].filter(Boolean);
  }
  const claim = (q, how) => show(() => call('claim', { id: q.id, how }));

  // --- Bob beside it ---
  const asks = h('input', { class: 'input', type: 'text', maxlength: '600', placeholder: 'Ask me about it', 'aria-label': 'Ask me about this question', autocomplete: 'off', onkeydown: (e) => e.key === 'Enter' && ask() });
  async function ask() {
    const words = asks.value.trim();
    if (!words || busyWith) return;
    await flush();
    busyWith = 'ask';
    asks.value = '';
    drawCoach();
    await show(() => call('ask', { id: now().id, text: words }));
    busyWith = '';
    if (state.open) drawCoach();
  }
  function drawCoach() {
    const s = state.open, q = now(), w = q.work, asking = busyWith || s.asking?.what || '';
    const key = JSON.stringify([q.id, w.said, w.hints, w.steps, w.mark?.state, asking, s.help, s.done, state.hasKey]);
    if (key === beside) return;
    beside = key;
    const quiet = !s.help && !s.done, newer = w.said.length && shownFor !== `${q.id}${w.said.length}`;
    shownFor = `${q.id}${w.said.length}`;
    const tool = (name, text, what, off = false, why = '') => { const b = signed(name, h('button', { class: 'sh-tool', onclick: () => act(what), title: why || null }, h('span', {}, text))); b.disabled = off || !!asking; return b; };
    const solved = w.mark?.state === 'right', left = q.hints - w.hints, seen = w.steps > q.steps, typedIn = !empty(q);
    const tools = quiet ? [] : [
      !s.done && !solved && left > 0 && tool('bulb', w.hints ? 'Another hint' : 'Give me a hint', 'hint'), !seen && tool('next', w.steps ? 'Show me the next step' : 'Show me the first step', 'step'), !s.done && !solved && tool('hand', 'I’m stuck', 'stuck', false, typedIn ? 'I look at what you have so far' : ''),
      tool('brush', 'Explain it on the board', 'board', !state.hasKey), tool('copy', 'A similar one', 'similar', !state.hasKey || !s.more),
    ].filter(Boolean);
    const words = w.said.slice(-6).map((x, i, all) => {
      const c = coach(x.title === 'Almost' || (x.kind === 'bad' && w.mark?.state === 'almost') ? 'almost' : x.kind, x.text, { ...(x.title && { title: x.title }), more: [x.where && h('p', { class: 'sh-where' }, h('q', {}, x.where))] });
      if (x.you) c.querySelector?.('b')?.replaceChildren(x.you);
      if (newer && i === all.length - 1) c.classList.add('fresh');
      return c;
    });
    const wait = { check: 'I’m reading your answer', stuck: 'I’m looking at your working', similar: 'I’m making one like it', ask: 'I’m thinking about it', harder: 'I’m making a harder one', finish: 'I’m marking your answers' }[asking];
    right.replaceChildren(
      quiet ? h('div', { class: 'sh-quiet' }, sign('clock'), h('b', {}, s.until ? 'This is a test with time' : 'This is a test'), h('p', {}, 'I keep quiet until you hand it in, and then we go through all of it.'), button('Help me anyway', () => show(() => call('help', true)), 'quiet'))
        : words.length || wait ? h('div', { class: 'sh-said' }, ...words, wait && h('div', { class: 'sh-wait', role: 'status' }, h('i', {}), h('span', {}, wait), button('Stop', () => call('halt'), 'quiet')))
          : h('div', { class: 'sh-intro' }, h('b', {}, s.done ? 'What was hard about it?' : 'I’m right here'), h('p', {}, s.done ? 'Go through the solution step by step, or ask me why.' : 'Try it first. If you need me, take one small step at a time, or just say “hint” or “I’m stuck”.')),
      ...(quiet ? [] : [h('div', { class: 'sh-tools' }, ...tools), state.hasKey ? h('div', { class: 'sh-ask' }, asks, icon('send', 'Ask', ask)) : null]).filter(Boolean));
    if (newer) {
      ui.tell(w.said.at(-1).text);
      const last = right.querySelector('.sh-said')?.lastElementChild, seen = () => last?.scrollIntoView?.({ block: 'nearest' });
      setTimeout(seen, last?.isConnected ? 0 : 300); // the page may not have its place yet
    }
  }

  // --- the head of an open sheet, and all of it ---
  /** Built anew only when it is another one, so that whoever goes through it with the keyboard keeps their place. */
  const keepers = new Map();
  function kept(box, key, make) {
    if (keepers.get(box) === key) return;
    const can = () => [...box.querySelectorAll('button')], at = box.contains(document.activeElement) ? can().indexOf(document.activeElement) : -1;
    keepers.set(box, key);
    box.replaceChildren(...make().filter(Boolean));
    if (at >= 0) can()[at]?.focus({ preventScroll: true });
  }
  let asked = ''; // the end of a test that was spoken of already
  const clock = h('span', { class: 'sh-clock', role: 'timer' });
  const title = h('div', { class: 'grow' }), viewsBox = h('div', {}), dotsBox = h('div', {}), topNotes = h('div', {}), paperBtn = signed('page', button('Print or save', () => ui.menu(paperBtn, papers(state.open)), ''));
  const top = h('div', {}, h('header', { class: 'sh-head' }, title, clock, viewsBox, paperBtn), dotsBox, topNotes);
  const views = () => JSON.stringify([state.open.id, !!state.open.done, mode]);
  /** Of a test with time: what is left, and what to do when nothing is. */
  function tick() {
    const s = state.open;
    clock.hidden = !s?.until || !!s.done;
    if (clock.hidden) return;
    const left = Math.max(0, Math.ceil((s.until - Date.now()) / 1000)), text = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Time is up';
    if (clock.lastChild?.textContent !== text) clock.replaceChildren(sign('clock'), h('span', {}, text));
    clock.classList.toggle('short', left <= 60);
    if (left || asked === `${s.id}${s.until}` || busyWith || state.making?.id === s.id || document.querySelector('dialog[open]')) return;
    asked = `${s.id}${s.until}`;
    ui.dialog({ title: 'Time is up', text: 'I can mark it as it stands, or you take a little longer.', acts: (close) => ui.acts({ quiet: button('5 more minutes', () => (close(), show(() => call('longer')))), main: button('Hand it in', () => (close(), finish(true)), 'main') }) });
  }
  function drawTop() {
    const s = state.open, far = s.questions.filter((q) => !empty(q)).length, writing = state.making?.id === s.id && state.making;
    const about = [s.kindName, s.done ? `done in ${many(minutes(s.spent), 'minute')}` : `${far} of ${s.questions.length} answered`, !s.done && s.minutes && !s.until ? `about ${s.minutes} minutes${s.spent > 60e3 ? `, ${minutes(s.spent)} so far` : ''}` : ''].filter(Boolean).join(' · ');
    kept(title, JSON.stringify([s.title, about]), () => [h('h1', { tabindex: '-1' }, ...rich(s.title)), h('p', {}, about)]);
    tick();
    kept(viewsBox, views(), () => [ui.seg('View', [...(s.done ? [['result', 'Results']] : []), ['one', 'One by one'], ['paper', 'Whole sheet']], mode, (v) => ((mode = v), keepers.set(viewsBox, views()), flush().then(draw)))]);
    const list = s.questions.map((q, i) => ({ state: q.work.mark && ['right', 'almost', 'wrong'].includes(q.work.mark.state) ? q.work.mark.state : empty(q) ? '' : 'done', label: `Question ${q.number || i + 1}`, number: q.number }));
    kept(dotsBox, JSON.stringify([s.id, list, mode === 'one' ? s.at : -1, writing && [writing.done, writing.all]]), () => {
      const row = dots(list, mode === 'one' ? s.at : -1, async (i) => { mode = 'one'; await flush(); await show(() => call('go', i)); });
      list.forEach((q, i) => q.number && (row.children[i].textContent = q.number));
      if (writing) row.append(h('span', { class: 'sh-coming', role: 'status' }, h('i', {}), `${writing.all ? `${writing.done} of ${writing.all} are` : 'More is'} written`));
      return [row];
    });
    kept(topNotes, JSON.stringify([state.trouble, s.kind, s.left, mode]), () => [state.trouble && ui.notice({ what: 'Your answers are not saved yet', means: state.trouble, acts: [button('Try again', () => call('save'))] }), s.kind === 'theirs' && mode !== 'result' && h('p', { class: 'sh-note' }, sign('eye'), 'Your own questions. I worked out the answers, not your teacher, so check them.'), s.left && mode !== 'one' && h('p', { class: 'sh-note' }, sign('eye'), `${s.left}.`)]);
  }
  const papers = (s) => [
    { text: 'Print', icon: sign('page'), run: () => attempt(() => call('print', { id: s.id })) }, { text: 'Print with the answers', icon: sign('page'), run: () => attempt(() => call('print', { id: s.id, key: true })) }, null,
    { text: 'Save as PDF', icon: sign('open'), run: () => save(s.id, 'pdf') }, { text: 'Save for Word', icon: sign('text'), run: () => save(s.id, 'docx') }, { text: 'Save the answers as PDF', icon: sign('check'), run: () => save(s.id, 'pdf', 'only') },
  ];
  let withKey = false;
  const deskNote = h('p', {}), which = h('div', { class: 'sh-out' }), sheetBox = h('div', {}), desk = h('div', { class: 'on-desk' }, h('div', { class: 'sh-bar' }, deskNote, which), sheetBox);
  /** A drawing that came as text; what could run in it is not taken along. */
  function drawnFor(f) {
    if (!globalThis.DOMParser) return null;
    const doc = new DOMParser().parseFromString(String(f.light), 'image/svg+xml'), svg = doc.documentElement;
    return svg?.localName === 'svg' && !doc.querySelector('parsererror, script, foreignObject, iframe') ? h('div', { class: 'drawn' }, document.importNode(svg, true)) : null;
  }
  async function drawPaper() {
    const s = state.open, got = await attempt(() => call('paper', { id: s.id, key: withKey }));
    if (!got?.sheet || state.open?.id !== s.id || mode !== 'paper') return;
    const may = s.done || s.help;
    deskNote.textContent = withKey ? 'The answers with their working, on pages of their own.' : 'This is how it looks on paper. What you have written stands in blue; on paper the places are empty.';
    const key = JSON.stringify([s.id, may, state.making?.id]);
    kept(which, key, () => [may && ui.seg('Page', [[false, 'Questions'], [true, 'Answer key']], withKey, (v) => ((withKey = v), drawPaper())), state.making?.id === s.id ? h('span', { class: 'sh-coming', role: 'status' }, h('i', {}), 'I’m still writing') : signed('page', button('Print', () => attempt(() => call('print', { id: s.id, key: withKey })), 'main'))]);
    sheetBox.replaceChildren(paper(got.sheet, { key: got.key, draw: drawnFor, work: got.work }));
  }

  // --- handing it in, and what came of it ---
  async function finish(asIs = false) {
    await flush();
    const none = asIs ? [] : await attempt(() => call('empty'));
    const go = async () => {
      busyWith = 'finish';
      drawCoach();
      const veil = h('div', { class: 'sh-marking', role: 'status' }, h('i', {}), h('b', {}, 'I’m going through your answers'));
      left.append(veil);
      await show(() => call('finish'));
      busyWith = '';
      veil.remove();
      if (state.open?.done) (mode = 'result'), draw();
      else if (state.open) drawCoach();
    };
    if (!none?.length) return go();
    ui.dialog({ title: `${none.length === 1 ? `Question ${none[0]} is` : `${none.length} questions are`} still empty`, text: 'I can mark it as it is, or you go back to what is missing.', acts: (close) => ui.acts({ other: button('Hand it in', () => (close(), go())), main: button('Go back to it', async () => (close(), await show(() => call('go', state.open.questions.findIndex((q, i) => (q.number || i + 1) === none[0])))), 'main') }) });
  }
  const praise = (p) => (p >= 0.95 ? 'You’ve got this.' : p >= 0.8 ? 'Nearly all of it is right.' : p >= 0.55 ? 'You know a good part of it.' : 'This is where you learn the most.');
  function result() {
    const s = state.open, { sum } = s, wrong = s.questions.filter((q) => q.work.mark?.state !== 'right').length, tries = s.scores.length, before = tries > 1 ? s.scores.at(-2).part : null, weak = sum.topics.filter((t) => t.part < 0.75);
    const next = weak[0]?.topic, off = !state.hasKey || !!state.making;
    const could = (b, no) => ((b.disabled = no), b);
    return h('div', { class: 'sh-result' },
      h('section', { class: `sh-over hue-${s.hue}` }, dial(sum.part, h('b', {}, sum.of ? `${Math.round(sum.part * 100)}%` : '?'), `${Math.round(sum.part * 100)} percent`),
        h('div', { class: 'grow' }, h('h2', {}, sum.of ? praise(sum.part) : 'Say how it was.'), h('p', {}, s.open ? `${many(s.open, 'answer')} I could not judge. Look at ${s.open === 1 ? 'it' : 'them'} below and say how it was.` : next && next !== 'General' ? `Practice “${next}” next. ${wrong > 1 ? `${wrong} questions are worth another look.` : ''}` : wrong ? `${many(wrong, 'question')} ${wrong === 1 ? 'is' : 'are'} worth another look.` : 'Every answer is right. A harder one would be the next step.'),
          stats(stat(`${half(sum.got)} / ${half(sum.of)}`, 'points'), stat(minutes(s.spent), minutes(s.spent) === 1 ? 'minute' : 'minutes'), before !== null && stat(`${sum.part >= before ? '+' : ''}${Math.round((sum.part - before) * 100)}`, 'since last time', sum.part >= before ? 'good' : '')))),
      h('div', { class: 'sh-next' }, wrong ? could(signed('spark', button('A new sheet of what I missed', () => attempt(() => call('more', { id: s.id, how: 'missed' })), 'main')), off) : could(signed('spark', button('A harder one', () => attempt(() => call('more', { id: s.id, how: 'harder' })), 'main')), off),
        s.cards ? signed('cards', button(`Make ${many(s.cards, 'card')} of it`, () => attempt(async () => { const { n, name } = await call('cards'); ui.toast(n ? `${many(n, 'card')} in “${name}”.` : 'They are in your cards already.', ['Open', () => go('study')]); }))) : null, signed('undo', button('Try it again', () => ((mode = 'one'), typed.clear(), show(() => call('again', s.id)))))),
      sum.topics.length > 1 ? h('section', { class: 'sh-topics' }, h('h2', { class: 'h2' }, 'By topic'), h('div', { class: 'card sh-bars' }, ...sum.topics.map((t) => { const bar = ui.meter(t.topic, t.part); return h('div', { class: t.part < 0.5 ? 'weak' : t.part >= 0.8 ? 'good' : '' }, h('span', {}, t.topic), bar, h('b', {}, `${half(t.got)} of ${half(t.of)}`)); }))) : null,
      h('section', {}, h('h2', { class: 'h2' }, 'Question by question'), h('div', { class: 'sh-list' }, ...s.questions.map((q, i) => {
        const m = q.work.mark, said = h('button', { class: `sh-line-of ${m?.state || ''}`, onclick: async () => { mode = 'one'; await show(() => call('go', i)); } }, h('span', { class: 'mark', 'aria-hidden': 'true' }, sign({ right: 'check', almost: 'forward', open: 'eye', blank: 'more' }[m?.state] || 'close')),
          h('div', {}, h('b', {}, ...rich(short(q.q))), m?.state !== 'right' && h('p', {}, ...rich(m?.state === 'blank' ? 'Left empty.' : m?.remark || (q.key && String(q.key).length < 90 ? `The answer: ${q.key}` : 'Have a look at the solution.')))), h('small', {}, `${half(m?.got || 0)} of ${half(q.points)}`), sign('next'));
        return h('div', { class: 'sh-item' }, said, m?.state === 'open' ? ui.acts({ other: [button('No', () => claim(q, 'no')), button('Half', () => claim(q, 'half')), button('Yes', () => claim(q, 'yes'))] }) : null);
      }))));
  }
  const short = (t) => { const s = String(t).split(/\n\s*\n/)[0]; return s.length > 110 && !/\$/.test(s) ? `${s.slice(0, 105).replace(/\s+\S*$/, '')} …` : s; };

  const resultBox = h('div', {});
  function drawOpen() {
    const s = state.open;
    if (page.dataset.open !== s.id) {
      page.dataset.open = s.id;
      page.className = 'sh open';
      mode = s.done ? 'result' : toPrint && state.making?.id === s.id ? 'paper' : 'one';
      toPrint = false;
      drawn = beside = '';
      withKey = false;
      typed.clear();
      figures.clear();
      keepers.clear();
      detail({ title: s.title, key: s.id, close, open: () => openSheet(s.id) });
    }
    if (mode === 'result' && !s.done) mode = 'one';
    const want = mode === 'one' ? row : mode === 'paper' ? desk : null;
    drawTop();
    if (mode === 'one') {
      if (!page.contains(row)) page.replaceChildren(top, row), row.replaceChildren(left, right), (drawn = beside = '');
      drawQuestion();
      drawCoach();
    } else if (want === desk) {
      if (!page.contains(desk)) page.replaceChildren(top, desk);
      drawPaper();
    } else {
      if (!page.contains(resultBox)) page.replaceChildren(top, going, resultBox);
      kept(resultBox, JSON.stringify([s.id, s.questions.map((q) => q.work.mark), s.scores.length, s.cards, state.hasKey, !!state.making]), () => [result()]);
      drawMaking();
    }
  }
  function draw() {
    if (state.open) return drawOpen();
    if (page.dataset.open) delete page.dataset.open, page.replaceChildren(), detail(null);
    drawShelf();
  }
  function take(next) {
    const was = state.open;
    state = { ...state, ...next };
    if (next.sheets) for (const id of looks.keys()) if (!next.sheets.some((s) => s.id === id)) looks.delete(id);
    // An answer that came by voice shows, unless they are writing just now.
    if (state.open && was) for (const q of state.open.questions) {
      const old = was.questions.find((x) => x.id === q.id);
      if (typed.has(q.id) && waiting !== q.id && old && JSON.stringify(old.work.a) !== JSON.stringify(q.work.a)) {
        if (JSON.stringify(typed.get(q.id)) === JSON.stringify(q.work.a)) continue; // their own, come back
        const other = !(document.activeElement?.closest?.('.sh-q') && now()?.id === q.id);
        typed.delete(q.id);
        if (other && now().id === q.id) drawn = '';
      } else if (!typed.has(q.id) && old && JSON.stringify(old.work.a) !== JSON.stringify(q.work.a) && now()?.id === q.id) drawn = '';
    }
    if (next.show === 'paper') mode = 'paper';
    draw();
  }
  const keys = (e) => {
    if (!state.open || mode !== 'one' || document.querySelector('dialog[open]') || !el.isConnected) return;
    const q = now(), writes = e.target?.matches?.('input, textarea, select');
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) return e.preventDefault(), void (locked(q) || !state.open.help ? step(1) : act('check'));
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') return e.preventDefault(), void act('hint');
    if (writes || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'ArrowRight' && !e.target?.closest?.('.options, .seg')) return step(1);
    if (e.key === 'ArrowLeft' && !e.target?.closest?.('.options, .seg')) return step(-1);
    if (!locked(q) && ['choice', 'many', 'true'].includes(q.type)) {
      const i = q.type === 'true' ? { t: 0, f: 1 }[e.key.toLowerCase()] ?? -1 : pick(e, q.choices.length);
      if (i >= 0) left.querySelectorAll('.option')[i]?.click();
    }
  };
  document.addEventListener('keydown', keys);
  on((data) => take(data));
  call('here', true).catch(() => {});
  let beats = 0;
  const beat = setInterval(() => state.open && !state.open.done && (++beats % 60 ? tick() : drawTop()), 1000);
  if (wanted && !state.open) await openSheet(wanted);
  draw();
  return () => {
    clearInterval(beat);
    document.removeEventListener('keydown', keys);
    flush();
    call('here', false).catch(() => {});
  };
}
