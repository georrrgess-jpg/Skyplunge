// "Mark what matters": what is marked right now, sentence by sentence, with less, more and one kind alone; a PDF or Word file
// to mark; and the texts whose marks are kept. The marks themselves lie where somebody reads, see main/parts/marks.js.
import { ICONS } from '../icons.js';
import { sign } from '../marks-light.js';

const KINDS = { main: 'Main point', number: 'Number or date', answer: 'Answer', against: 'Speaks against it' };
const ORDER = Object.keys(KINDS), STEPS = [['less', 'Less'], ['normal', 'Normal'], ['more', 'More']];
const many = (n, one, more = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const cents = (usd) => (usd <= 0 ? 'free' : usd < 0.01 ? 'less than 1 cent' : usd < 1 ? `about ${many(Math.round(usd * 100), 'cent')}` : `about $${usd.toFixed(2)}`);
const FROM = { page: 'Web page', file: 'File', window: 'Window' };

export async function mount(el, { call, on, ui, ask: other }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data) => call(name, { id, data });
  let state = await ask('view'), gone = false, purpose = '', line = null, going = false;
  const top = h('div', {}), body = h('div', { class: 'mw-body' });
  el.classList.add('mw');
  el.append(top, body);

  const mark = (kind) => { const s = sign(ORDER.indexOf(kind)); s.classList.add(kind === 'against' ? 'mw-against' : 'mw-main'); s.setAttribute('aria-hidden', 'true'); return s; };
  const say = (text, bad = false) => { if (!line) return; line.replaceChildren(text ? note(text, bad ? 'bad' : 'good') : ''); };
  async function work(name, data, button_) {
    if (going) return;
    going = true;
    say('');
    try {
      const run = () => ask(name, data), got = await (button_ ? ui.busy(button_, run) : run());
      if (gone || !got) return;
      const had = state.now && got.now && state.now.title === got.now.title;
      state = got;
      draw(!had);
      if (got.said) say(got.said), ui.tell(got.said);
    } catch (e) { if (!gone) say(e.message, true); } finally { going = false; }
  }

  // --- what is marked now ----------------------------------------------------------------------------------
  function marked(now) {
    const { counts, view } = now, one = ORDER.includes(view);
    const about = [`${many(now.marks.length, 'sentence')}, ${now.share < 0.01 ? 'less than 1' : Math.round(now.share * 100)}% of ${many(now.words, 'word')}`, now.by === 'pc' ? 'chosen on this PC' : now.free ? 'from last time, free' : `chosen for ${cents(now.cost)}`];
    const steps = ui.seg('How many marks', STEPS, one ? '' : view, (v) => work('act', { op: v }));
    if (one) steps.firstChild.tabIndex = 0;
    const kinds = h('div', { class: 'mw-kinds', role: 'group', 'aria-label': 'Only one kind' }, ...ORDER.filter((k) => counts[k]).map((k) =>
      h('button', { class: 'mw-kind', 'aria-pressed': String(view === k), onclick: () => work('act', { op: view === k ? 'normal' : k }) }, mark(k), h('span', {}, KINDS[k]), h('small', {}, String(counts[k])))));
    const list = h('ol', { class: 'mw-list' }, ...now.marks.map((m) => h('li', { class: m.kind }, mark(m.kind), h('div', {}, h('p', { dir: 'auto' }, m.text), h('small', {}, KINDS[m.kind])))));
    const copy = button('Copy with link', () => work('act', { op: 'copy' }, copy));
    if (!now.link) copy.textContent = 'Copy';
    const saves = now.file && (now.copy ? button('Open the copy', () => ask('open').catch((e) => say(e.message, true)), 'flow') : button('Save a marked copy', (e) => work('act', { op: 'save' }, e.currentTarget), 'flow'));
    return h('section', { class: 'card mw-now', 'aria-label': 'Marked now' },
      h('header', {}, h('div', {}, h('h2', { dir: 'auto' }, now.title), h('p', {}, about.join(' · ')), now.purpose && h('p', { class: 'mw-why' }, 'For: ' + now.purpose)), steps),
      kinds.childElementCount > 1 && kinds,
      now.marks.length ? list : note('Nothing of this kind stands out here.', 'tip'),
      now.gone && note('These marks are no longer on the page. Mark it again: if the text is the same, that is free.', 'tip'),
      now.why && note('I couldn’t ask the model just now, so I chose these on this PC. That is rougher.', 'wait'),
      !now.why && now.by === 'pc' && !state.cloud && note('With your OpenAI key in Settings I choose better. Without it I go by the words alone.', 'tip'),
      now.partly && note('This text is very long, so I only went through the first part of it.', 'wait'),
      ui.acts({ away: button('Take the marks away', () => work('act', { op: 'clear' }), 'quiet'), other: [button('Read them to me', () => work('act', { op: 'read' })), copy], main: saves || undefined }));
  }

  // --- something new to mark ---------------------------------------------------------------------------------
  function fresh(small) {
    const why = ui.input({ value: small ? (purpose = '') : purpose, maxLength: 300, placeholder: small ? '' : 'Can I end this contract early?', oninput: (e) => { purpose = e.target.value; }, onkeydown: (e) => e.key === 'Enter' && !small && state.screen && front.click() });
    const front = button('Mark what I was reading', () => work('front', { purpose }, front), small ? '' : 'flow');
    const area = ui.drop({ small, over: el, accept: ['.pdf', '.docx'], title: small ? 'Or mark another PDF or Word file' : 'Or drop a PDF or Word file here', text: 'The file stays as it is. Real highlights go into a copy.', choose: 'Choose a file', async take(files) {
      const paths = globalThis.bobApi?.paths?.(files) || [];
      if (!paths.length) throw Error('I can’t see where that file is. Save it on this PC first, then drop it here.');
      await other('marksfile', 'take', { files: paths });
      await work('given', { purpose });
    } });
    // Windows' own dialog, so that the page never sees a path.
    area.addEventListener('click', (e) => {
      const press = e.target.closest('.acts .btn');
      if (press) e.stopPropagation(), work('file', { purpose }, press);
    }, true);
    return h('div', { class: 'mw-new' }, ui.field(small ? 'Another text' : 'What do you want to know?', why, small ? 'What do you want to know from it? You can leave this empty.' : 'You can leave this empty. With a question I also mark what answers it.'), state.screen && ui.acts({ main: front }), area);
  }
  const legend = () => h('section', { class: 'group' }, h('h2', {}, 'What the signs mean'), h('ul', { class: 'mw-legend' }, ...[['main', 'What the text comes to, or what you have to do'], ['number', 'An amount, a date or a limit that counts'], ['answer', 'Answers the question you gave me'], ['against', 'A risk, an exception or an argument against it']].map(([k, text]) => h('li', {}, mark(k), h('div', {}, h('b', {}, KINDS[k]), h('span', {}, text))))));
  function kept() {
    if (!state.kept.length) return null;
    const rows = h('div', { class: 'card' }, ...state.kept.slice(0, 40).map((k) => ui.row({ mark: icon(...(ICONS[k.sort === 'page' ? 'globe' : 'page'])), title: k.name, sub: `${FROM[k.sort] || 'Text'} · ${many(k.count, 'mark')} · ${ui.ago(k.at)}`, acts: [button('Forget', () => work('forget', { id: k.id }), 'quiet')] })));
    return ui.section('Marked before', { text: 'Come back to one of these and the marks are there at once, free of charge, until its text changes.', act: ui.sure('Forget all', 'Forget the marks of all these texts?', 'Forget all', () => work('forgetAll'), { kind: 'quiet' }) }, rows,
      note('I keep the name and the numbers of the sentences, encrypted on this PC. The text itself is not kept.', 'safe'));
  }

  function draw(moved = true) {
    const { now } = state, held = !moved && document.activeElement?.closest('.mw') && document.activeElement.textContent;
    line = h('div', { class: 'mw-line', role: 'status' });
    top.replaceChildren(ui.head('Mark what matters', 'I mark the few sentences that count in what you are reading. Never more than a tenth of the words.'));
    body.replaceChildren(...[line, now ? marked(now) : fresh(false), !now && note(state.cloud ? 'The text goes to OpenAI once, with your question. Only the numbers of the sentences come back.' : 'Without a key I choose the sentences on this PC, and nothing is sent.', 'safe'),
      !now && legend(), now && fresh(true), kept(), !now && note('It also works while you read: “Mark the sentences that matter”, then “less”, “only the risks” or “read me the marks”.', 'tip')].filter(Boolean));
    if (held) [...body.querySelectorAll('button')].find((b) => b.textContent === held)?.focus({ preventScroll: true });
  }
  on(async (event) => {
    if (gone || going || !event.changed) return;
    const next = await ask('view').catch(() => null);
    if (gone || going || !next || JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    draw(false);
  });
  draw();
  return () => { gone = true; call('leave', id).catch(() => {}); };
}
