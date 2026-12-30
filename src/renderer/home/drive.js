// Google files stay in this protected visit. Search only goes out on a deliberate
// request. Users see the original and the exact proposed text before approval.
export async function mount(el, { call, on, go, ui }) {
  const { h, button, row, group, note } = ui;
  const id = await call('enter'), ask = (what, data) => call(what, { id, data });
  let state = await ask('view'), gone = false, busy = false;
  const bar = (...kids) => h('div', { class: 'gd-bar' }, ...kids);
  const field = (label, ...children) => h('label', { class: 'gd-field' }, h('span', {}, label), ...children);
  const status = h('div', { role: 'status', class: 'gd-status' });
  const say = (s, kind = 'tip') => status.replaceChildren(...(s ? [note(s, kind)] : []));
  const list = h('div', {}), panel = h('section', { class: 'gd-panel', 'aria-label': 'File preview' });
  const area = h('section', { class: 'gd-area' });
  const registration = () => go('connections');
  const search = h('input', { class: 'input', type: 'search', maxlength: 260, autocomplete: 'off', placeholder: 'File name or beginning of title', 'aria-label': 'Search Google Drive', onkeydown: (e) => {
    if (e.key === 'Enter' && !e.isComposing) run(() => find(false));
  } });
  const accounts = h('select', { class: 'input', 'aria-label': 'Google account', onchange: () => {
    list.replaceChildren();
    panel.replaceChildren();
    say('');
    ask('clear').catch(() => {});
  } });
  const run = async (fn, label = 'Checking Google Drive…') => {
    if (busy || gone) return;
    busy = true;
    area.setAttribute('aria-busy', 'true');
    const controls = [...area.querySelectorAll('button, input, select, textarea')].filter((c) => !c.disabled);
    for (const c of controls) c.disabled = true;
    say(label);
    try {
      const text = await fn();
      if (!gone) say(text || '', 'good');
    } catch (e) { if (!gone) say(e.message, 'bad'); }
    finally {
      busy = false;
      area.removeAttribute('aria-busy');
      for (const c of controls) c.disabled = false;
    }
  };
  const action = (label, fn, kind = '', wait) => button(label, () => run(fn, wait), kind);
  function results(files) {
    panel.replaceChildren();
    if (!files.length) return list.replaceChildren(note('No matches here. Try a shorter title, choose a file or search all Drive.', 'tip'));
    list.replaceChildren(group('Files', ...files.map((f) => row({
      title: f.name, sub: [f.kind, f.shared ? 'Shared or team file' : 'Private', f.at && new Date(f.at).toLocaleDateString()].filter(Boolean).join(' · '),
      acts: [action('Open', async () => { await ask('open', { key: f.key }); }, 'quiet'),
        f.kind !== 'File' && f.picked && action('Read & edit', () => read(f)),
        !f.picked && state.picker && action('Choose in Picker', pick)].filter(Boolean),
    }))));
  }
  async function find(all, intent) {
    if (!accounts.value) throw Error('Choose a Google account first.');
    list.replaceChildren();
    panel.replaceChildren();
    const r = await ask('search', { id: accounts.value, text: search.value, all });
    results(r.files);
    const f = r.files[0];
    if (r.files.length === 1 && !r.more && f.name.toLowerCase() === search.value.trim().toLowerCase()) {
      if (intent === 'open') await ask('open', { key: f.key });
      if (['edit', 'read'].includes(intent) && f.picked && f.kind !== 'File') await read(f);
    }
    return r.more ? 'Showing recent matches. Use a longer title to narrow the list.' : '';
  }
  async function pick() {
    if (!accounts.value) throw Error('Choose a Google account first.');
    const f = await ask('pick', { id: accounts.value });
    if (f) results([f]);
    return f ? 'Google granted access to this file.' : 'No file chosen.';
  }
  async function read(f, place = {}) {
    const doc = await ask('read', { key: f.key, ...place });
    const head = h('h2', { tabindex: -1 }, doc.name);
    const sheet = !!doc.names;
    const browse = h('select', { class: 'input', 'aria-label': 'Sheet' }, ...(doc.names || []).map((name) => h('option', { selected: name === doc.tab }, name)));
    const where = h('input', { class: 'input gd-cell', 'aria-label': 'Cell', maxlength: 10, value: doc.cell });
    const paragraphs = h('select', { class: 'input', 'aria-label': 'Paragraph', onchange: () => edit(paragraphs.selectedIndex) },
      ...doc.rows.map((r, i) => h('option', {}, (i + 1) + ' · ' + r.title + ' · ' + r.text.slice(0, 68))));
    const editor = h('div', { class: 'gd-editor' });
    function edit(index) {
      const entry = doc.rows[index];
      if (!entry) return editor.replaceChildren(note('There are no text paragraphs here. Open the file in Google to see the full layout.', 'tip'));
      const original = h('div', { class: 'gd-original', tabindex: 0 }, entry.text || 'Empty cell');
      const before = field(sheet ? 'Original · ' + entry.title : 'Original', original);
      if (!entry.writable) return editor.replaceChildren(before, note('This selection is read-only here. Try another paragraph or open the file in Google.', 'tip'));
      const draft = h('textarea', { class: 'input gd-draft', maxlength: 8000, rows: 6, 'aria-label': 'Draft', spellcheck: true }, entry.text);
      const data = () => ({ key: f.key, version: doc.version, index, draft: draft.value });
      const help = action('Writing help', async () => {
        const suggestion = await ask('help', data());
        if (suggestion) draft.value = suggestion;
        return suggestion ? 'Review the draft below. Nothing has been sent to the file.' : 'Draft unchanged.';
      }, 'quiet', 'Waiting for your approval…');
      const save = action(doc.shared ? (sheet ? 'Suggest in a comment' : 'Send suggestion') : (sheet ? (entry.number ? 'Save' : 'Save as text') : 'Update paragraph'), async () => {
        const answer = await ask('write', data());
        if (answer) editor.replaceChildren(note(answer, 'good'), action('Read again', () => read(f, { tab: doc.tab, cell: doc.cell })));
        return answer || 'No changes made.';
      }, 'flow', 'Waiting for your approval…');
      editor.replaceChildren(before, field('Draft', draft), bar(help, button('Reset', () => { draft.value = entry.text; }, 'quiet'), save));
    }
    panel.replaceChildren(head, note(doc.shared ? (sheet ? 'Your proposal goes into a file comment. The cell stays unchanged.' : 'Google will show this as a suggestion for review.') :
      (sheet ? (doc.rows[0]?.number ? 'A number is saved as a number, anything else as plain text.' : 'Saving replaces the cell, including any formula, with plain text.') : 'Saving replaces the selected paragraph. Mixed formatting may change.'), 'tip'),
    sheet ? bar(browse, where, action('Read cell', () => read(f, { tab: browse.value, cell: where.value.trim() }))) : paragraphs, editor);
    if (sheet) {
      const changed = () => {
        const dirty = browse.value !== doc.tab || where.value.trim().toUpperCase() !== doc.cell;
        editor.hidden = dirty;
        say(dirty ? 'Choose Read cell to see the new selection. Your previous draft stays here until you load another cell.' : '');
      };
      where.addEventListener('input', changed);
      browse.addEventListener('change', changed);
    }
    edit(0);
    head.focus();
  }
  function draw() {
    accounts.replaceChildren(...[state.accounts.length > 1 && h('option', { value: '' }, 'Choose an account'),
      ...state.accounts.map((a) => h('option', { value: a.id }, a.label))].filter(Boolean));
    search.value = state.pending?.text || '';
    area.replaceChildren(ui.head('Google Drive', 'Choose files in Google, then read or edit a selection here.', button('Connections', registration, 'quiet')));
    if (!state.accounts.length) {
      area.append(ui.empty('Connect Google Drive', 'Choose Sign in with Google Drive in Connections to pick files. Your local index stays on this PC.', { act: button('Open Connections', registration, 'flow') }));
      return;
    }
    area.append(h('div', { class: 'card gd-search' }, field('Google account', accounts), field('Find a file', search),
      bar(action('Search chosen files', () => find(false), 'flow'), action('Search all Drive', () => find(true)),
        state.picker ? action('Choose a file', pick, '', 'Choose a file in your browser, then return here.') : button('Set up Picker', registration, 'quiet')),
      h('p', {}, 'Search sends this title to Google. Searching all Drive needs access to file names and details. Writing help asks separately before sharing text with OpenAI.')),
    status, list, panel);
    if (state.pending?.action && accounts.value && search.value) requestAnimationFrame(() => run(() => find(false, state.pending.action)));
  }
  on(async (event) => {
    if (event.expired) { gone = true; el.replaceChildren(note('Your account changed. Open Google Drive again.', 'tip')); }
    else if (event.refresh && !busy) { state = await ask('view'); list.replaceChildren(); panel.replaceChildren(); say(''); draw(); }
  });
  el.replaceChildren(area);
  draw();
  return () => { gone = true; call('leave', id).catch(() => {}); };
}
