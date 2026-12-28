// Templates: a text becomes one with a paste or "Make this a template", what changes in it is shown as gaps that can be pressed,
// and below lie those that are there, each with its short mark. The gaps come from main/templates; this page only corrects them.
import { ICONS } from '../icons.js';

const KINDS = [['text', 'Any text'], ['person', 'A person'], ['date', 'A date'], ['amount', 'An amount'], ['choice', 'A choice from a list']];
const OF = { text: 'text', person: 'person', date: 'date', amount: 'amount', choice: 'choice' };
const NOUN = { text: 'Text', mail: 'Mail', word: 'Word file', excel: 'Excel file' };
const list = (s) => [...new Set(s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];
const some = (n, one, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function mount(el, { call, on, ui }) {
  const { h, icon, section, card, switchRow, note, link, field, area, input, select, button, sure, row, busy, menu, empty, undone, toast, list: rows, letter } = ui, id = await call('enter');
  const ask = (name, data) => call(name, { id, data });
  let state = await ask('view'), draft = null, seen = 0, closed = false, bubble = null;
  el.classList.add('templates-page');

  // --- a new one ----------------------------------------------------------------------------------------------------
  const paste = area({ rows: 4, maxLength: 60000, placeholder: 'Paste a mail or a text you write again and again', 'aria-label': 'A text for a new template' });
  const go = button('Find what changes', () => busy(go, async () => { if (!paste.value.trim()) return paste.focus(); await ask('start', { text: paste.value }); }), 'main');
  const said = h('div', { class: 'tp-said', role: 'status' });
  const complain = (e) => { said.replaceChildren(note(e.message, 'bad')); };
  const start = h('div', { class: 'card tp-new' }, paste,
    h('div', { class: 'acts' }, button('Word or Excel file', (e) => busy(e.currentTarget, () => ask('pick')).catch(complain)), button('From another tool', (e) => busy(e.currentTarget, bring).catch(complain)), go), said,
    note('Or select a text anywhere and say “Make this a template”.', 'tip'));
  async function bring() {
    const r = await ask('import');
    if (!r) return;
    state = r.view;
    draw();
    const why = new Map();
    for (const s of r.skipped) why.set(s.why, [...(why.get(s.why) || []), s.mark || 'one without a mark']);
    said.replaceChildren(note(`${some(r.made, 'template')} came in.${r.unmarked ? ` ${r.unmarked === 1 ? 'One mark was' : `${r.unmarked} marks were`} taken already or too short, so I changed or left ${r.unmarked === 1 ? 'it' : 'them'} out.` : ''}`, r.made ? 'good' : 'wait'),
      ...[...why].map(([w, m]) => note(`Left out: ${m.slice(0, 6).join(', ')}${m.length > 6 ? ` and ${m.length - 6} more` : ''}. ${w}`, 'wait')));
  }

  // --- the text with its gaps -----------------------------------------------------------------------------------------
  const stage = h('div', { class: 'tp-stage' });
  let paper, name, mark, subject, nameField, markField, plain = null, saying, pick = null;
  const token = (g) => draft.text[g.from] === '‹';
  const words = (g) => (token(g) ? g.was || '' : draft.text.slice(g.from, g.to));
  const group = (g) => draft.gaps.filter((x) => x.name && same(x.name, g.name));
  function chip(g) {
    if (typeof g.words === 'string') return g.words;
    const w = words(g), b = h('button', { type: 'button', class: `tp-gap ${g.kind}`, 'aria-haspopup': 'dialog', 'aria-label': `Gap ${g.name}, ${OF[g.kind]}${w ? `, now “${w.slice(0, 60)}”` : ''}. Change it`, onclick: () => edit(g, b) }, h('b', {}, g.name), w && h('span', {}, w.length > 40 ? `${w.slice(0, 38)}…` : w));
    g.el = b;
    return b;
  }
  function pieces() {
    const out = [];
    let at = 0;
    const text = (from, to) => { if (to > from) out.push(h('span', { 'data-from': from }, draft.text.slice(from, to))); };
    for (const g of draft.gaps.sort((a, b) => a.from - b.from)) { text(at, g.from); out.push(chip(g)); at = g.to; }
    text(at, draft.text.length);
    return out;
  }
  /** A sheet is shown cell by cell, with the name of each cell in front. */
  function cells() {
    const out = [];
    let at = 0;
    draft.text.split('\n').forEach((line, i) => {
      const from = at, to = at + line.length, kids = [];
      let p = from;
      for (const g of draft.gaps.filter((x) => x.from >= from && x.to <= to).sort((a, b) => a.from - b.from)) { if (g.from > p) kids.push(h('span', { 'data-from': p }, draft.text.slice(p, g.from))); kids.push(chip(g)); p = g.to; }
      if (to > p) kids.push(h('span', { 'data-from': p }, draft.text.slice(p, to)));
      if (line.trim()) out.push(h('div', { class: 'tp-cell' }, h('small', {}, draft.places[i]), h('div', {}, ...kids)));
      at = to + 1;
    });
    return out;
  }
  function paint(focus) {
    paper.replaceChildren(...(draft.kind === 'excel' && draft.places ? cells() : pieces()));
    const n = new Set(draft.gaps.filter((g) => g.name).map((g) => g.name.toLowerCase())).size;
    saying.replaceChildren(note(n ? `${some(n, 'gap')}. Press one to change it, or select words to add one.` : 'No gaps yet. Select the words that change.'));
    focus?.el?.focus();
  }
  /** Words they have selected in the paper become a gap; the same words elsewhere belong to it. */
  function add(from, to) {
    const raw = draft.text.slice(from, to), cut = raw.trim();
    from += raw.indexOf(cut);
    to = from + cut.length;
    if (!cut || draft.gaps.some((g) => from < g.to && to > g.from)) return false;
    let title = 'text', n = 1;
    while (draft.gaps.some((g) => same(g.name || '', title))) title = `text ${++n}`;
    const g = { from, to, name: title, kind: 'text', options: [], as: cut, when: '' };
    draft.gaps.push(g);
    if (cut.length > 3) for (let i = draft.text.indexOf(cut); i >= 0; i = draft.text.indexOf(cut, i + cut.length)) if (!draft.gaps.some((x) => i < x.to && i + cut.length > x.from)) draft.gaps.push({ ...g, from: i, to: i + cut.length });
    paint();
    edit(g, g.el, true);
    return true;
  }
  const spot = h('button', { type: 'button', class: 'tp-spot', hidden: true, onclick: () => { const p = pick; spot.hidden = true; if (p) add(p[0], p[1]); } }, icon('M12 5v14M5 12h14'), 'Make a gap');
  spot.addEventListener('pointerdown', (e) => e.preventDefault()); // or the selection is gone before the press counts
  function chosen() {
    const s = getSelection(), at = (node, offset) => { const e = (node.nodeType === 3 ? node.parentElement : node)?.closest?.('[data-from]'); return e && paper?.contains(e) ? Number(e.dataset.from) + (node.nodeType === 3 ? offset : offset ? e.textContent.length : 0) : null; };
    const a = s?.rangeCount && !s.isCollapsed ? at(s.anchorNode, s.anchorOffset) : null, b = a == null ? null : at(s.focusNode, s.focusOffset);
    pick = a != null && b != null && draft.text.slice(Math.min(a, b), Math.max(a, b)).trim() && !(draft.kind !== 'text' && draft.kind !== 'mail' && draft.text.slice(Math.min(a, b), Math.max(a, b)).includes('\n')) ? [Math.min(a, b), Math.max(a, b)] : null;
    spot.hidden = !pick;
    if (!pick) return;
    const r = s.getRangeAt(0).getBoundingClientRect(), p = stage.getBoundingClientRect();
    spot.style.left = `${Math.max(0, Math.min(p.width - spot.offsetWidth, r.left - p.left))}px`;
    spot.style.top = `${r.bottom - p.top + 6}px`;
  }
  document.addEventListener('selectionchange', chosen);

  /** The card at a gap: what it is called, what kind it is, and what belongs to that kind. */
  function edit(g, at, fresh = false) {
    bubble?.remove();
    const all = group(g), title = input({ value: g.name, maxLength: 60, spellcheck: false }), more = h('div', { class: 'tp-more' });
    const set = (patch) => { for (const x of all) Object.assign(x, patch); };
    const kind = select('Kind', KINDS, g.kind, (k) => { set({ kind: k, as: ['date', 'amount'].includes(k) ? g.as || words(g) : g.as }); draw2(); });
    title.addEventListener('input', () => title.value.trim() && set({ name: title.value.replace(/[‹›:|]/g, '') }));
    function draw2() {
      const parts = [];
      if (g.kind === 'choice') { const b = area({ rows: 3, value: g.options.join('\n'), placeholder: 'small\nlarge' }); b.addEventListener('input', () => set({ options: [...new Set(b.value.split('\n').map((s) => s.replace(/[‹›|]/g, '').trim()).filter(Boolean))] })); parts.push(field('One choice on each line', b)); }
      if (g.kind === 'date') { const b = input({ value: g.when, placeholder: 'in two weeks', maxLength: 60 }); b.addEventListener('input', () => set({ when: b.value.trim() })); parts.push(field('Usually (if you like)', b, 'Then I fill it in by myself.')); }
      if (['date', 'amount'].includes(g.kind)) { const b = input({ value: g.as, placeholder: g.kind === 'date' ? 'October 13, 2026' : '$1,250.00', maxLength: 40 }); b.addEventListener('input', () => set({ as: b.value.trim() })); parts.push(field('Written like this', b)); }
      if (g.kind === 'text') parts.push(switchRow({ title: 'Several lines', on: !!g.long, change: (v) => set({ long: v }) }));
      more.replaceChildren(...parts);
      place();
    }
    const off = () => { for (const x of all) { if (token(x)) Object.assign(x, { words: x.name, name: '' }); else draft.gaps.splice(draft.gaps.indexOf(x), 1); } };
    const box = (bubble = h('div', { class: 'tp-bubble', popover: 'auto', role: 'dialog', 'aria-label': `The gap ${g.name}` }, field('Called', title), field('Kind', kind), more,
      all.length > 1 && note(`It stands in ${all.length} places.`),
      h('div', { class: 'acts' }, button('No gap', () => { off(); box.hidePopover(); }, 'quiet'), button('Done', () => box.hidePopover(), 'main'))));
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); box.hidePopover(); } });
    box.addEventListener('toggle', (e) => { if (e.newState !== 'closed' || bubble !== box) return; bubble = null; box.remove(); if (!closed && draft) paint(draft.gaps.includes(g) && !g.words ? g : null); });
    /** Below the gap, or above it where there is no room; again when another kind makes the card higher. */
    function place() {
      if (!box.isConnected) return;
      const r = at.getBoundingClientRect(), s = box.getBoundingClientRect(), below = r.bottom + 8 + s.height <= innerHeight - 8 || r.top < s.height;
      Object.assign(box.style, { left: `${Math.max(8, Math.min(innerWidth - s.width - 8, r.left))}px`, top: `${Math.max(8, Math.min(innerHeight - s.height - 8, below ? r.bottom + 8 : r.top - s.height - 8))}px` });
    }
    document.body.append(box);
    box.showPopover();
    draw2();
    title.focus();
    if (fresh) title.select();
  }

  function editor() {
    if (!draft) { stage.replaceChildren(); return; }
    if (draft.waits) return void stage.replaceChildren(h('div', { class: 'card tp-wait' }, h('span', { class: 'tp-dots', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), h('p', { role: 'status' }, 'I look for earlier texts like it in your files and the mail you sent.'), button('Stop', leave)));
    if (draft.error) return void stage.replaceChildren(h('div', { class: 'card' }, note(draft.error, 'bad'), h('div', { class: 'acts' }, button('Back', leave))));
    const book = ['word', 'excel'].includes(draft.kind), src = draft.found || [];
    name = input({ value: draft.name, maxLength: 80 });
    mark = input({ value: draft.mark, maxLength: 24, spellcheck: false, autocomplete: 'off', placeholder: ';offer' });
    subject = input({ value: draft.subject, maxLength: 200, placeholder: 'Offer for ‹company›' });
    nameField = field('Name', name);
    markField = field('Mark (if you like)', mark, 'Type it anywhere, and the text takes its place.');
    const subjectField = field('Subject', subject);
    paper = h('div', { class: `tp-paper${draft.kind === 'excel' ? ' sheet' : ''}`, tabindex: '-1' });
    saying = h('div', {});
    plain = null;
    const how = draft.id ? null : note(src.length ? `I compared it with ${src.length === 1 ? 'one earlier text' : `${src.length} earlier texts`}: ${src.slice(0, 3).map((f) => f.name).join(', ')}${src.length > 3 ? ` and ${src.length - 3} more` : ''}. What differs became a gap.` : `I found no earlier text like it, so I marked only what nearly always changes.${draft.failed?.length ? ` ${draft.failed.join(' ')}` : ''}`, src.length ? 'good' : 'wait');
    const kind = book ? null : ui.seg('What it is', [['text', 'Text'], ['mail', 'Mail']], draft.kind, (k) => { draft.kind = k; subjectField.hidden = k !== 'mail'; });
    subjectField.hidden = draft.kind !== 'mail';
    const typed = area({ rows: 8, maxLength: 60000, 'aria-label': 'The text, with each gap between ‹ and ›', spellcheck: false });
    const swap = book ? null : button('Edit the text', () => busy(swap, async () => {
      if (plain) { const r = await ask('parse', { text: typed.value }); Object.assign(draft, r); plain = null; typed.replaceWith(paper); swap.textContent = 'Edit the text'; paint(); return; }
      typed.value = await ask('compose', { text: draft.text, gaps: bared() });
      plain = typed;
      paper.replaceWith(typed);
      saying.replaceChildren(note('Gaps stand between ‹ and ›, such as ‹receiver: person› or ‹size: small | large›.'));
      swap.textContent = 'Show the gaps';
      typed.focus();
    }).catch(wrong), 'quiet');
    const fault = h('div', { role: 'status' }), wrong = (e) => { if (/\bmark\b/i.test(e.message)) return markField.wrong(e.message); if (/name\.$/.test(e.message) && !name.value.trim()) return nameField.wrong(e.message); fault.replaceChildren(note(e.message, 'bad')); };
    const save = button('Save', () => busy(save, async () => {
      nameField.wrong('');
      markField.wrong('');
      fault.replaceChildren();
      if (plain) Object.assign(draft, await ask('parse', { text: typed.value }));
      state = await ask('save', { id: draft.id, name: name.value, mark: mark.value, kind: draft.kind, subject: draft.kind === 'mail' ? subject.value : '', text: draft.text, gaps: bared() });
      const it = state.items.find((t) => t.id === state.saved);
      draft = null;
      paste.value = '';
      draw();
      toast(it?.mark ? `Saved. Type ${it.mark} anywhere.` : `Saved. Say “insert the ${it?.name || ''} template”.`);
      there.querySelector(`[data-id="${state.saved}"]`)?.scrollIntoView({ block: 'nearest' });
    }).catch(wrong), 'main');
    stage.replaceChildren(h('div', { class: 'card tp-edit' }, h('div', { class: 'tp-head' }, h('h2', { tabindex: '-1' }, draft.id ? 'Change this template' : 'Here is what changes'), kind || h('span', { class: 'tag' }, NOUN[draft.kind])), how, paper, h('div', { class: 'tp-under' }, saying, swap), h('div', { class: 'tp-two' }, nameField, markField), subjectField, fault, h('div', { class: 'acts' }, button('Cancel', leave, 'quiet'), save)), spot);
    spot.hidden = true;
    paint();
  }
  const bared = () => draft.gaps.map(({ el: _, ...g }) => g);
  async function leave() { draft = null; state = await ask('leaveDraft'); draw(); paste.focus(); }

  // --- those that are there ---------------------------------------------------------------------------------------------
  const there = h('div', { class: 'tp-list card' }), search = input({ type: 'search', placeholder: 'Search your templates', 'aria-label': 'Search your templates', class: 'tp-search' });
  search.addEventListener('input', () => fill());
  const firstLine = (t) => t.text.split('\n').map((l) => l.trim()).filter((l) => l.length > 12)[0] || t.text.trim().split('\n')[0] || '';
  function line(t) {
    const act = async (what, data) => { const v = await ask(what, { id: t.id, ...data }); if (v?.items) { state = v; draw(); } return v; };
    const facts = [NOUN[t.kind], t.gaps ? some(t.gaps, 'gap') : '', t.used ? `used ${t.used === 1 ? 'once' : `${t.used} times`}` : ''].filter(Boolean).join(' · ');
    const el = row({ mark: t.mark ? h('kbd', {}, t.mark) : letter(t.name), title: t.name, sub: t.missing ? `Its ${NOUN[t.kind]} isn’t in the folder any more.` : h('span', {}, h('span', { class: 'tp-line' }, ['word', 'excel'].includes(t.kind) ? '' : firstLine(t)), h('span', { class: 'tp-facts' }, facts)),
      acts: [!t.missing && button('Change', (e) => busy(e.currentTarget, async () => { state = await ask('edit', { id: t.id }); adopt(); draw(); stage.querySelector('h2')?.focus(); stage.scrollIntoView({ block: 'start' }); })),
        h('button', { type: 'button', class: 'icon-btn', title: 'More', 'aria-label': `More for ${t.name}`, onclick: (e) => menu(e.currentTarget, [
          !t.missing && state.windows && { text: ['word', 'excel'].includes(t.kind) ? 'Make a file from it' : 'Fill it in', run: () => act('try').catch((x) => toast(x.message)) },
          !['word', 'excel'].includes(t.kind) && { text: 'Copy the text', run: () => act('copy').then((s) => toast(s), (x) => toast(x.message)) },
          { text: 'Show the file', run: () => act('show') }, null,
          { text: 'Delete', danger: true, run: async () => { const v = await ask('drop', { id: t.id }); state = v; undone(el, `“${t.name}” is deleted.`, async () => { state = await ask('restore'); draw(); }); count(); } },
        ].filter((x) => x !== false)) }, icon(...ICONS.more))].filter(Boolean) });
    el.dataset.id = t.id;
    return el;
  }
  const none = () => empty('No templates yet', 'Paste a mail you write often. After that, a few letters bring it, or you say “the offer mail for Miller”.', { mark: icon(...ICONS.templates) });
  function fill() {
    const q = search.value.trim().toLowerCase(), all = state.items.filter((t) => !q || `${t.name} ${t.mark} ${t.text}`.toLowerCase().includes(q));
    rows(there, all, (t) => t.id, line, () => (q ? empty('Nothing found', `No template has “${q.slice(0, 40)}” in it.`) : none()));
  }
  const count = () => { search.hidden = state.items.length < 7; };

  // --- how marks work -----------------------------------------------------------------------------------------------------
  const marks = switchRow({ title: 'Marks while I type', sub: 'Never in password boxes.', on: false, change: async (v) => { state = await ask('turn', { on: v }); draw(); } });
  const often = switchRow({ title: 'Suggest a template', sub: 'When you have written nearly the same text three times. For that I read the field you write in when you pause, and keep only numbers made from its words, for 30 days.', on: false, change: async (v) => { state = await ask('prefs', { notice: v }); draw(); } });
  const answer = (v) => button(v ? 'Yes, notice them' : 'No, thanks', async () => { state = await ask('prefs', { notice: v }); draw(); });
  const offer = h('div', { class: 'card', hidden: true }, row({ title: 'Shall I notice texts you write again and again?', sub: 'I’d read the field you write in when you pause, and suggest a template the third time.', acts: [answer(false), answer(true)] }));
  const off = input({ placeholder: 'putty, notion', maxLength: 4000, spellcheck: false, autocomplete: 'off' }), offField = field('Not in these programs', off, 'Marks are off there, and I don’t read what you write. With commas between them.');
  off.addEventListener('change', () => ask('prefs', { blocked: list(off.value) }).then((v) => { state = v; offField.wrong(''); }, (e) => !closed && offField.wrong(e.message)));
  const where = row({ mark: icon(...ICONS.folder), title: 'They are simple files', sub: 'In your Documents.', acts: [button('Open the folder', () => ask('show', {}).catch(complain))] });

  function draw() {
    if (closed) return;
    start.hidden = !!draft;
    editor();
    fill();
    count();
    marks.knob.setAttribute('aria-checked', String(state.on));
    marks.querySelector('.sub').textContent = !state.windows ? 'This works on Windows only.' : state.trouble === 'ears' ? 'I can’t follow the keys just now. Turn it off and on again.' : 'The last few letters are compared on this PC and forgotten at once. Never in password boxes.';
    offer.hidden = !state.offer;
    often.knob.setAttribute('aria-checked', String(state.notice));
    where.querySelector('.sub').textContent = `${state.folder}. Give one to somebody, or put one in, and it is there.`;
    if (off !== document.activeElement) off.value = state.blocked.join(', ');
  }
  /** What the PC has found goes into the paper once; what they change there after that stays theirs. */
  function adopt() {
    const d = state.draft;
    if (!d) { if (draft?.waits) draft = null; return; }
    if (d.serial === seen) return;
    seen = d.serial;
    draft = { ...d, gaps: (d.gaps || []).map((g) => ({ ...g })) };
  }

  el.append(ui.head('Templates', 'Texts you use again and again. A few letters bring them, and I fill in what changes.'), start, stage, section('Your templates', {}, offer, search, there),
    section('How', {}, card(marks, often, where), h('div', { class: 'tp-off' }, offField), note('The texts of your templates stay on this PC. If you ask OpenAI for something a template is good for, it may see the names of your templates and gaps. Scripts in files from other tools are never run.', 'safe')));
  adopt();
  draw();
  on(async (event) => {
    if (!event.refresh || closed) return;
    try { const next = await ask('view'); if (closed) return; const had = seen; state = next; adopt(); if (seen !== had || !draft) draw(); if (seen !== had) stage.querySelector('h2')?.focus(); } catch {} // what stands there stays
  });
  return () => { closed = true; document.removeEventListener('selectionchange', chosen); bubble?.remove(); el.replaceChildren(); call('leave', id).catch(() => {}); };
}
