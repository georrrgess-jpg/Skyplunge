// This view owns no paths. Both panes share a scroll surface and each pair
// shares a grid row, so long insertions cannot push the originals out of sync.
const stamp = (time) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const shorten = (s, width = 60) => s.length > width ? s.slice(0, width - 1) + '…' : s;
const icons = {
  folder: 'M3 7V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z M3 10h18',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  swap: 'M3 8h17l-4-4 M21 16H4l4 4',
  file: 'M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  link: 'M9 15l6-6M7.5 10.5l-3 3a4.25 4.25 0 0 0 6 6l3-3M10.5 7.5l3-3a4.25 4.25 0 0 1 6 6l-3 3',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  plus: 'M5 12h14M12 5v14',
  sparkle: 'M10 4c0 6-2 8-8 8 6 0 8 2 8 8 0-6 2-8 8-8-6 0-8-2-8-8ZM19 2v6m-3-3h6',
};

export async function mount(el, { call, on, ui }) {
  const { h, icon } = ui;
  const id = await call('enter');
  const ask = (name, data) => call(name, { id, data });
  const box = (cls, ...items) => h('div', { class: 'ch-' + cls }, ...items);
  const sign = (name) => icon(icons[name]);
  const btn = (name, onclick, cls = '', glyph) => h('button', { type: 'button', class: 'btn ' + cls, onclick }, glyph && sign(glyph), name);
  const p = (s) => h('p', {}, s);
  const strong = (s) => h('strong', {}, s);
  const option = (value, text) => h('option', { value }, text);
  const field = (label, control) => h('label', { class: 'ch-field' }, label, control);
  const pane = box('pane'), notice = h('span', { role: 'status' });
  const stop = btn('Stop', () => ask('stop').catch(() => {}), 'quiet');
  const status = box('status', notice, stop);
  stop.hidden = true;
  const badge = box('private', sign('lock'), 'Private view');
  const title = h('h1', { tabindex: '-1' }, 'What did they change?');
  const head = box('head', title, badge);
  el.classList.add('changes-page');
  el.append(head, status, pane);
  let state, report, closed = false, busy = false, dialog, active = 1, mode = 'all', omit = new Set();
  let openReview, direction, list, stage, rows, meter, explain, copyFormat, updateDecisions, jump;
  let explanations = new Map();
  function message(text, error = false) {
    notice.textContent = text;
    status.classList.toggle('problem', error);
  }
  function leave() {
    if (closed) return;
    closed = true;
    dialog?.close();
    el.replaceChildren();
    call('leave', id).catch(() => {});
  }
  async function work(label, run) {
    if (closed || busy) return;
    busy = true;
    pane.inert = true;
    stop.hidden = false;
    message(label);
    try {
      await run();
      if (busy && !closed && !stop.hidden) message('');
    } catch (err) {
      if (!closed) message(err.message || 'Please try that again.', true);
    } finally {
      pane.inert = false;
      busy = false;
      stop.hidden = true;
    }
  }
  function done(text) {
    stop.hidden = true;
    message(text);
  }
  function modal(heading, description, body, actions = []) {
    dialog?.close();
    const win = dialog = h('dialog', { class: 'ch-dialog', 'aria-labelledby': 'ch-heading' },
      h('h2', { id: 'ch-heading' }, heading), p(description), body,
      box('actions', btn('Close', () => win.close(), 'quiet'), actions));
    el.append(win);
    win.addEventListener('close', () => {
      if (dialog === win) dialog = null;
      win.remove();
    }, { once: true });
    win.showModal();
  }

  function choose(side) {
    work('Choosing files…', async () => {
      const next = await ask('choose', { side });
      if (!next || closed) return;
      state = next;
      setup();
      if (side === 'both') done('The older file is on the left. Swap the versions if needed.');
    });
  }
  function lookup(action, id) {
    const local = action === 'folders', mail = action === 'threads';
    dialog?.close();
    work(mail ? 'Checking conversations already open in Bob…' : local ? 'Looking in Your files…' : 'Checking this conversation…', async () => {
      const matches = await ask(action, { id });
      if (closed) return;
      if (!matches.length) return done(mail ? 'Open the conversation in Bob’s mail first, then return here.' :
        local ? 'No older local file with that exact name was found in Your files.' : 'No supported older attachment was found in this conversation.');
      const options = box('options', matches.map((item) => h('button', { type: 'button', onclick() {
        if (mail) return lookup('attachments', item.id);
        dialog.close();
        work('Selecting the earlier version…', async () => {
          state = await ask('select', { id: item.id });
          if (!closed) setup();
        });
      } }, sign(mail ? 'mail' : 'file'), box('meta', strong(item.name), p([item.folder, mail && 'Mail ' + item.number, stamp(item.time)].filter(Boolean).join(' · '))))));
      modal(mail ? 'Which conversation?' : 'Choose the earlier version', mail ?
        'These messages were already listed in Bob. Choosing one checks its conversation with your mail provider.' :
        local ? 'Exact filename matches in your indexed folders, newest first.' :
          'Newest first. Only the selected attachment is opened for comparison. For IMAP, earlier replies must have been listed in Bob.', options);
    });
  }

  function setup() {
    report = null;
    const ready = state.files.every(Boolean), newer = !!state.files[1];
    const tile = (i) => {
      const file = state.files[i];
      return h('button', { type: 'button', class: 'ch-file ' + (i ? 'new' : 'old'), onclick: () => choose(i) },
        box('filetop', box('eyebrow', i ? 'Newer' : 'Earlier'), sign(file ? 'file' : 'plus')),
        strong(file?.name || (i ? 'Choose newer file' : 'Choose earlier file')),
        p(file ? [file.folder, stamp(file.time)].filter(Boolean).join(' · ') : i ? 'The version you received' : 'The version you started with'));
    };
    const swap = btn('Swap versions', () => work('Swapping…', async () => {
      state = await ask('swap');
      if (!closed) setup();
    }), 'quiet', 'swap');
    swap.disabled = !state.files.some(Boolean);
    const find = btn('Search my folders', () => lookup('folders'), '', 'folder');
    const mail = btn('Find in mail thread', () => lookup('threads'), '', 'mail');
    find.disabled = mail.disabled = !newer;
    const compare = btn('Compare versions', () => compareFiles(), 'main ch-compare');
    compare.disabled = !ready;
    const graphic = box('sample', box('paper old', h('i'), h('i'), h('mark', {}, 'may'), h('i'), h('i')),
      box('paper new', h('i'), h('i'), h('mark', {}, 'must'), h('i'), h('i')));
    graphic.setAttribute('aria-hidden', 'true');
    const hero = box('hero', box('lead', box('eyebrow', 'Version review'), h('h2', {}, 'See the changes side by side'),
      p('Compare words, figures and dates on this PC. Even when a paragraph moves or the format changes.'),
      btn('Choose two files', () => choose('both'), 'main ch-both', 'folder')), graphic);
    pane.replaceChildren(hero, box('line', h('h2', {}, 'Your versions'), swap), box('pair', tile(0), tile(1)),
      box('find', box('meta', strong('Only have the newer file?'), p(newer ? 'Look for an older copy with the same name or choose a conversation.' : 'Choose the newer file first to look for the earlier one.')),
        box('actions', find, mail)), box('start', box('meta', p('PDF, Word, text, Markdown and scans · CSV, TSV and Excel'),
        p('Review on this PC. Sharing excerpts for explanations is optional.')), compare));
  }
  function compareFiles(key) {
    work('Reading both versions…', async () => {
      const result = await ask('compare', { key, id: report?.id });
      if (closed) return;
      report = result;
      mode = 'all';
      active = 1;
      omit = new Set();
      explanations = new Map();
      review();
    });
  }
  function reviewData() { return { id: report.id, omit: [...omit] }; }
  function save() {
    const data = { ...reviewData(), tracked: copyFormat.value === 'tracked' };
    work('Preparing a new Word copy…', async () => {
      const saved = await ask('save', data);
      if (!closed && saved) done((saved.reused ? 'Identical copy already saved as ' : 'Saved a new copy as ') + saved.name + '. Both originals are unchanged.');
    });
  }
  function draft() {
    work('Drafting on this PC…', async () => {
      const text = await ask('draft', reviewData());
      if (closed) return;
      const editor = h('textarea', { class: 'input', 'aria-label': 'Editable draft', spellcheck: false, rows: 13, autocomplete: 'off' });
      editor.value = text;
      const caption = h('span', { role: 'status' });
      modal('A note to the sender', 'A local draft about ' + (omit.size ? 'the points you kept from the earlier version' : 'the highest-priority changes') +
        '. Nothing is sent. Closing this draft discards your edits.', editor,
      [caption, btn('Copy draft', async () => {
        try { await navigator.clipboard.writeText(editor.value); caption.textContent = 'Copied'; }
        catch { editor.select(); caption.textContent = 'Press Ctrl+C to copy.'; }
      }, 'main')]);
    });
  }
  function preview() {
    work('Preparing short excerpts…', async () => {
      const packet = await ask('preview', { id: report.id });
      if (closed) return;
      modal('Review what goes to OpenAI', 'One request for ' + packet.shown.length + ' of the first ' + Math.min(report.changes.length, 10) +
        ' changes. Usage costs apply. Budget allowance $' + packet.budget.toFixed(4) + '. Names and paths of the two files are omitted.',
      box('options', packet.shown.map((c) => box('excerpt', strong(c.n + ' · ' + c.label + (c.doubt ? ' · Check scan' : '')),
        p(c.a || '—'), p(c.b || '—')))), [btn('Share and explain', () => {
        dialog.close();
        explain.disabled = true;
        work('Asking for explanations…', async () => {
          const result = await ask('explain', { token: packet.token, id: report.id });
          if (closed) return;
          explanations = new Map(result.map((p) => [p.n, p.text]));
          explain.textContent = 'Explanations added';
          openReview();
          done('OpenAI explanations appear under the changes. Check them against the originals.');
        });
      }, 'main')]);
    });
  }
  function review() {
    const { changes, warnings, keys, key } = report;
    const hasChanges = !!changes.length;
    const count = changes.length + (changes.length === 1 ? ' change' : ' changes');
    const kinds = new Map(changes.map((c) => [c.kind, c.label]));
    const doubts = report.rows.filter((r) => r.a?.doubt || r.b?.doubt).length;
    const changeFiles = () => { message(''); setup(); };
    const restart = () => work('Clearing…', async () => { state = await ask('reset'); if (!closed) setup(); });
    const rowKey = h('select', { onchange: () => compareFiles(rowKey.value) }, (keys || []).map((s) => option(s, s)));
    if (key) rowKey.value = key;
    const toolbar = box('tools', btn('Change files', changeFiles, 'quiet', 'folder'),
      keys && field('Row key', rowKey), box('sync', sign('link'), 'Scroll together'), btn('Clear', restart, 'quiet'));
    const notices = [...warnings];
    if (doubts) notices.push('Check the scan in ' + doubts + (doubts === 1 ? ' passage.' : ' passages.'));
    const names = box('names', state.files.map((file, i) => box('document ' + (i ? 'new' : 'old'),
      box('eyebrow', i ? 'Newer' : 'Earlier'), h('strong', { title: file.name }, file.name))));
    const page = h('section', { class: 'ch-pages', 'aria-label': 'Earlier and newer text', tabindex: 0 });
    const filter = h('select', { 'aria-label': 'Filter changes', onchange: () => {
      mode = filter.value;
      active = filtered()[0]?.n || 0;
      openReview();
      if (active) jump(active);
    } }, option('all', 'All changes'), [...kinds].map(([value, label]) => option(value, label)), doubts && option('doubt', 'Check scan'));
    const filtered = () => changes.filter((c) => mode === 'all' || (mode === 'doubt' ? c.doubt : c.kind === mode));
    list = box('list');
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', 'Prioritized changes');
    direction = box('direction');
    meter = box('meter');
    const earlier = btn('‹', () => next(-1));
    const later = btn('›', () => next(1));
    earlier.setAttribute('aria-label', 'Previous change');
    later.setAttribute('aria-label', 'Next change');
    function next(delta) {
      const shown = filtered();
      const index = shown.findIndex((c) => c.n === active);
      if (shown.length) jump(shown[(index + delta + shown.length) % shown.length].n);
    }
    const side = box('side', box('line', h('h2', {}, count), box('arrows', earlier, later)), filter, list, direction);
    stage = box('stage' + (hasChanges ? '' : ' identical'), box('spread', names, page), hasChanges && side);
    rows = [];
    function face(row, side) {
      const original = row[side];
      const label = side === 'a' ? 'Earlier' : 'Newer';
      if (!original) return box('cell empty', h('span', {}, side === 'a' ? 'Added →' : '← Removed'));
      const location = box('where', original.where,
        original.scan && h('span', { class: original.doubt ? 'ch-doubt' : '', title: original.hints?.join(', ') }, original.doubt ? 'Check scan' : 'Scan'));
      const content = h(original.head ? 'strong' : 'div', { class: 'ch-text', dir: 'auto' });
      for (const part of row.parts) {
        const value = part[side];
        if (!part.n) { content.append(value); continue; }
        const tip = report.changes[part.n - 1];
        const text = value.trim() || (part.kind === 'layout' ? '↵' : '∅');
        const mark = h('mark', { 'data-change': part.n, title: 'Change ' + part.n + ' · ' + tip.label }, text);
        content.append(value.match(/^\s*/)[0], mark, value.trim() ? value.match(/\s*$/)[0] : '');
      }
      const cell = box('cell ' + (side === 'a' ? 'old' : 'new'), location, content);
      cell.setAttribute('aria-label', label + ' · ' + original.where);
      if (row.move) {
        cell.dataset.change = row.move.n;
        location.append(h('span', { class: 'ch-moved' }, '↔ Moved · ' + row.move.n));
      }
      return cell;
    }
    // A long report can contain thousands of rows. Render an aligned window
    // of the document, with direct jumps from any item in the change list.
    const batch = 220;
    let start = -1;
    function showRows(index, reset = false) {
      const from = Math.floor(index / batch) * batch;
      if (start === from) return;
      start = from;
      const end = Math.min(report.rows.length, start + batch), items = [];
      if (start > 0) items.push(btn('Previous passages', () => { showRows(start - 1); page.scrollTop = page.scrollHeight; }, 'quiet'));
      rows = [];
      for (let i = from; i < end; i++) {
        const row = report.rows[i];
        const item = rows[i] = box('row', face(row, 'a'), face(row, 'b'));
        items.push(item);
      }
      if (end < report.rows.length) items.push(btn('Next passages', () => showRows(end, true), 'quiet'));
      page.replaceChildren(...items);
      if (reset) page.scrollTop = 0;
      updateDecisions();
    }
    const shown = (n) => list.querySelector('[data-number="' + n + '"]');
    function highlight() {
      for (const el of page.querySelectorAll('.current')) el.classList.remove('current');
      for (const el of page.querySelectorAll('[data-change="' + active + '"]')) el.classList.add('current');
      for (const card of list.children) {
        if (+card.dataset.number === active) card.setAttribute('aria-current', 'true');
        else card.removeAttribute('aria-current');
      }
      rows[changes[active - 1]?.row]?.classList.add('current');
    }
    jump = (n, fromPage = false) => {
      const c = changes[n - 1];
      if (!c) return;
      active = n;
      if (!shown(n)) {
        if (!filtered().some((c) => c.n === n)) mode = filter.value = 'all';
        openReview();
      }
      showRows(c.row);
      highlight();
      if (!fromPage) {
        const target = rows[c.row].querySelector('mark.current') || rows[c.row];
        const bounds = target.getBoundingClientRect(), frame = page.getBoundingClientRect();
        if (bounds.top < frame.top + 5 || bounds.bottom > frame.bottom - 5) {
          page.scrollTop += bounds.top - frame.top - page.clientHeight * 0.33;
        }
      }
      const selected = shown(n);
      if (selected) list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight * 0.25;
      direction.textContent = 'Change ' + n + ' of ' + changes.length + ' · Priority order';
    };
    page.addEventListener('click', (event) => {
      const n = event.target.closest('[data-change]')?.dataset.change;
      if (n) jump(+n, true);
    });
    updateDecisions = () => {
      meter.textContent = (changes.length - omit.size) + ' accepted · ' + omit.size + ' kept earlier';
      const tracked = copyFormat.querySelector('[value="tracked"]');
      if (tracked) {
        tracked.disabled = omit.size === changes.length;
        if (tracked.disabled && tracked.selected) {
          copyFormat.value = 'marked';
          copyFormat.onchange();
        }
      }
      for (const item of page.querySelectorAll('[data-change]')) item.classList.toggle('declined', omit.has(+item.dataset.change));
      for (const card of list.children) {
        const check = card.querySelector('input');
        if (check) check.checked = !omit.has(+card.dataset.number);
      }
    };
    function card(c) {
      const ok = h('input', { type: 'checkbox', checked: !omit.has(c.n), 'aria-label': 'Accept change ' + c.n, onchange() {
        if (ok.checked) omit.delete(c.n);
        else omit.add(c.n);
        updateDecisions();
      } });
      const text = c.kind === 'layout' ? 'Spacing, heading or page break' :
        (c.a ? shorten(c.a, 54) : '∅') + ' → ' + (c.b ? shorten(c.b, 54) : '∅');
      return h('div', { role: 'listitem', class: 'ch-card', 'data-number': c.n },
        h('button', { type: 'button', onclick: () => jump(c.n) },
          box('kind', h('b', {}, String(c.n)), c.label, c.doubt && h('span', { class: 'ch-doubt' }, 'Check scan')),
          box('change', text), p([c.column, c.where].filter(Boolean).join(' · ')),
          explanations.has(c.n) && box('meaning', explanations.get(c.n))),
        h('label', { title: 'Use the newer version' }, ok, 'Accept'));
    }
    openReview = () => {
      const group = filtered(), at = Math.max(0, group.findIndex((c) => c.n === active));
      const begin = Math.floor(at / 80) * 80;
      const cards = group.slice(begin, begin + 80).map(card);
      if (begin) cards.unshift(btn('Previous changes', () => jump(group[begin - 1].n), 'quiet'));
      if (begin + 80 < group.length) cards.push(btn('More changes', () => jump(group[begin + 80].n), 'quiet'));
      list.replaceChildren(...cards);
      if (!group.length) list.append(p('No differences in this filter.'));
      updateDecisions();
      highlight();
    };
    copyFormat = h('select', { 'aria-label': 'Copy format' }, report.tracked && option('tracked', 'Word tracked changes'), option('marked', 'Marked reading copy'));
    const formatNote = p('');
    copyFormat.onchange = () => {
      formatNote.textContent = copyFormat.value === 'tracked' ? 'Changes are tracked against the earlier file. Protected text stays untouched.' :
        'A new Word document with highlighted text and numbered decisions. Original layout and formulas are omitted.';
    };
    copyFormat.onchange();
    explain = btn('Explain top ' + Math.min(10, changes.length), preview, '', 'sparkle');
    if (!state.cloud) explain.title = 'Add your OpenAI key in Settings to use this option.';
    const actions = box('actions', explain, btn('Draft a note', draft, '', 'mail'), btn('Save marked copy', save, 'main ch-save', 'save'));
    const undo = btn('Accept all', () => { omit.clear(); updateDecisions(); }, 'quiet');
    pane.replaceChildren(toolbar, ...(notices.length ? [box('notice', notices.join(' '))] : []),
      ...(!hasChanges ? [box('notice', strong('No differences found in the readable text.'))] : []),
      stage, ...(hasChanges ? [box('decisions', box('actions', meter, undo), actions),
        box('format', copyFormat, formatNote), box('hint', 'Try “Accept all but the third” or “Write to them about it”.')] : []));
    openReview();
    showRows(changes[0]?.row ?? 0);
    if (hasChanges) jump(1);
    el.closest('#page')?.scrollTo(0, 0);
  }

  on((event) => {
    if (closed) return;
    if (event.expired) {
      leave();
      el.append(p('Reopen Compare files for this account.'));
      return;
    }
    if (event.progress && busy) message(event.progress);
    const action = event.intent?.action;
    if (!action || busy || dialog?.open) return;
    if (!report && ['folders', 'threads'].includes(action)) return lookup(action);
    if (!report || event.id !== report.id) return;
    if (action === 'draft') draft();
    if (action === 'save' && report.changes[event.intent.n - 1]) {
      omit = new Set([event.intent.n]);
      jump(event.intent.n);
      updateDecisions();
      save();
    }
  });
  try { state = await ask('view'); if (!closed) setup(); }
  catch (err) { leave(); throw err; }
  return leave;
}
