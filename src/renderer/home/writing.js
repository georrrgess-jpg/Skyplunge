// A preview never starts a session. Even with preferences saved the main
// process requires a direct request before opening a real suggestion window.
const apps = [['word','Word','Documents','W'],['gmail','Gmail','Browser compose','M'],['notepad','Notepad','Plain text','N']];
const split = (s) => [...new Set(s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
const cash = (s) => !s ? '$0.00' : s < 0.0001 ? '< $0.0001' : '$' + s.toFixed(s < 0.01 ? 4 : 2);
export async function mount(el, { call, on, ui }) {
  const { h, icon } = ui, id = await call('enter');
  const ask = (key, data) => call(key, { id, data });
  const tag = (cls, ...children) => h('div', { class: 'wr-' + cls }, ...children);
  const p = (s) => h('p', {}, s);
  const button = (text, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, onclick }, text);
  const info = (title, detail) => tag('copy', h('strong', {}, title), p(detail));
  const key = (s) => h('kbd', {}, s);
  const caption = h('div', { class: 'wr-caption', role: 'status' });
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); save(); }, autocomplete: 'off' });
  const headings = ['Suggestions', 'Dictation & style', 'My phrases', 'Activity'];
  const sections = headings.map(() => h('section', { class: 'wr-section' }));
  const [suggest, dictate, phrases, activity] = sections;
  let state = await ask('view'), closed = false, dirty = false, saving = false, tab = 0;
  el.classList.add('writing-page');
  function message(s) { if (!closed) caption.textContent = s; }
  const fail = (e) => message(e.message || 'Couldn’t save your changes. Try again.');
  const pill = tag('state'), status = tag('session');
  const stop = button('Stop suggestions', async () => {
    try { state = await ask('stop'); update(); message('Writing suggestions are off.'); } catch (e) { fail(e); }
  }, 'btn');
  const saveBtn = h('button', { type: 'submit', class: 'btn main' });
  const cancel = button('Undo changes', () => { fill(); message('Changes discarded.'); }, 'btn quiet');
  const nav = h('div', { role: 'group', 'aria-label': 'Writing settings', class: 'wr-nav' });
  const tabs = headings.map((title, i) => button(title, () => select(i), 'wr-tab'));
  nav.append(...tabs);
  function select(i) {
    tab = i;
    sections.forEach((s, k) => { s.hidden = k !== tab; tabs[k].setAttribute('aria-pressed', String(k === tab)); });
  }
  function toggle(name, title, detail) {
    const input = h('input', { type: 'checkbox', name });
    return h('label', { class: 'wr-toggle' }, info(title, detail), input);
  }
  function area(name, title, detail, placeholder, max, rows) {
    return h('label', { class: 'wr-area' }, info(title, detail),
      h('textarea', { name, class: 'input', placeholder, maxLength: max, rows, spellcheck: false, autocomplete: 'off' }));
  }
  const selects = apps.map(([name, title, sub, badge]) => h('label', { class: 'wr-app', 'data-app': name },
    h('span', { class: 'wr-badge', 'aria-hidden': 'true' }, badge),
    info(title, sub), h('input', { name, type: 'checkbox' })));
  const cloud = toggle('cloud', 'Use OpenAI when local matches run out', 'After four words and 400 ms of quiet, your paragraph and style are sent to OpenAI for up to twelve words. Usage costs apply.');
  const files = toggle('files', 'Include matching passages', 'Send up to three matching passages from files already in your library with the paragraph.');
  const blocked = area('blocked', 'Always skip these programs', 'One program per line. This takes priority over the apps above.', 'chrome.exe', 9600, 2);
  const shortcuts = tag('keys', key('Tab'), 'Take all', key('Ctrl + →'), 'One word', key('Esc'), 'Dismiss');
  suggest.append(tag('intro', h('h2', {}, 'Where can Bob help?'), p('Choose the apps you trust. Password and payment fields, private windows and uncertain targets are skipped.')),
    tag('apps', selects), tag('box', cloud, files), h('details', { class: 'wr-blocked' }, h('summary', {}, 'Program block list'), blocked));
  const hold = toggle('hold', 'Hold Ctrl + Shift + F8', 'Hold all three keys while you speak. Release to insert. You can also say “Write this” and speak your next thought.');
  const keyStatus = p('');
  const style = area('style', 'Your writing style', 'Describe tone and punctuation. Bob uses the program and field to adapt to chat, mail, documents, code comments and search.', 'Short, direct sentences. Warm and casual in chat.', 500, 3);
  const presets = tag('presets', ...['Casual, no final period','Professional, full sentences','Warm and concise'].map((choice) =>
    button(choice, () => { form.elements.style.value = choice; changed(); }, 'wr-choice')));
  dictate.append(tag('box', hold, keyStatus), style, presets,
    tag('footnote', h('strong', {}, 'Your words, with a second chance'),
      p('Fillers and false starts are cleaned on this PC. Speech recognition uses your listening settings. For a correction, list or more than two sentences, Bob can send cleaned words, app, field type and style to OpenAI once.'),
      p('For 90 seconds, say “No, word for word”, “Make that a list” or “More friendly” with the cursor still there. Bob uses inline bullets where Enter might send a message.')));
  const snippets = area('snippets', 'Saved phrases', 'One per line, up to 100. Start typing a phrase to see the rest. Bob also checks saved names and addresses locally.', 'Thanks for taking the time to look into this.', 60100, 5);
  const learn = toggle('learn', 'Remember repeated sentences', 'Save up to 40 short sentences you finish more than once in the same writing session. Turn this off and save to forget them.');
  const frequent = tag('frequent');
  const erase = button('Forget repeated sentences', async () => {
    try { state = await ask('clear', { revision: state.revision }); update(); message('Repeated sentences cleared.'); }
    catch (e) { fail(e); }
  }, 'btn quiet');
  phrases.append(snippets, tag('box', learn), frequent, erase);
  const metrics = tag('metrics');
  activity.append(h('h2', {}, 'Today’s writing'), metrics, tag('footnote', h('strong', {}, 'How to read these numbers'),
    p('Pause to words measures your last input to a displayed suggestion. The median uses up to 100 offers today. Taking one word counts as one acceptance.'),
    p('Cost is estimated for OpenAI writing suggestions only. Local matches are free. Dictation and voice costs appear in overall usage.')));
  const example = tag('example', h('span', { class: 'wr-pencil', 'aria-hidden': 'true' },
    icon('M3 21l1-5L17 3a2.8 2.8 0 0 1 4 4L8 20zM14 6l4 4M4 16l4 4', 'M13 20h8')),
    tag('sample', h('span', { class: 'wr-eyebrow' }, 'Preview'), tag('line', 'Thanks for', h('i'), h('span', {}, ' taking a look.'))), key('Tab'));
  const intro = tag('hero', tag('lead', tag('title', h('h1', {}, 'Writing'), pill), status), example);
  const footer = tag('actions', caption, cancel, saveBtn);
  form.append(nav, ...sections, footer);
  el.append(intro, shortcuts, form);
  const fields = form.elements;
  function update() {
    if (closed) return;
    const active = state.active;
    pill.classList.toggle('on', active);
    pill.textContent = active ? 'Helping now' : 'Suggestions off';
    status.replaceChildren(active ? stop : state.pending ? 'Choose an app, then save and start.' : 'Say “Help me while I write” to start a session.');
    fields.files.disabled = !fields.cloud.checked;
    if (!fields.cloud.checked) fields.files.checked = false;
    keyStatus.textContent = state.prefs.hold && !state.shortcut ? 'Shortcut unavailable. Check for a conflict or say “Write this”.' : '';
    keyStatus.hidden = !keyStatus.textContent;
    saveBtn.textContent = state.pending ? 'Save and start' : active && dirty ? 'Save and stop' : 'Save settings';
    saveBtn.disabled = state.broken || saving || (!dirty && !state.pending);
    cancel.hidden = !dirty;
    erase.hidden = !state.frequent.length;
    frequent.replaceChildren(...state.frequent.map((s) => p(s)));
    const stats = state.stats, delays = stats.latency.slice().sort((a,b) => a - b);
    const median = delays.length ? Math.round((delays[(delays.length - 1) >> 1] + delays[delays.length >> 1]) / 2) + ' ms' : '—';
    metrics.replaceChildren(...[['Accepted', stats.taken],['Shown', stats.shown],['Local matches', stats.local],['Pause to words', median],['Cost today',cash(stats.usd)]]
      .map(([title, value]) => tag('metric', p(title), h('strong', {}, value))));
    if (state.broken) message('Writing settings could not be unlocked. Changes are disabled.');
    else if (!state.windows) message('Suggestions and the hold shortcut require Windows.');
  }
  function fill() {
    const prefs = state.prefs;
    for (const [name] of apps) fields[name].checked = prefs.allowed.includes(name);
    for (const name of ['cloud','files','learn','hold']) fields[name].checked = prefs[name];
    for (const name of ['blocked','snippets']) fields[name].value = prefs[name].join('\n');
    fields.style.value = prefs.style;
    dirty = false;
    delete el.dataset.writingDirty;
    update();
  }
  function changed() {
    dirty = true;
    el.dataset.writingDirty = 'true';
    message('Unsaved changes');
    update();
  }
  form.addEventListener('input', changed);
  async function save() {
    if (saving || saveBtn.disabled) return;
    const prefs = { allowed: apps.filter(([name]) => fields[name].checked).map(([name]) => name),
      blocked: split(fields.blocked.value), snippets: split(fields.snippets.value), style: fields.style.value };
    for (const name of ['cloud','files','learn','hold']) prefs[name] = fields[name].checked;
    saving = true;
    update();
    try {
      state = await ask('save', { revision: state.revision, prefs, start: state.pending });
      if (closed) return;
      fill();
      message(state.active ? 'Writing help is on.' : 'Saved on this PC.');
    } catch (e) { fail(e); }
    finally { saving = false; update(); }
  }
  const leave = () => {
    if (closed) return;
    closed = true;
    el.replaceChildren();
    call('leave', id).catch(() => {});
  };
  on(async (event) => {
    if (event.expired) { leave(); el.append(p('Reopen Writing for this account.')); return; }
    if (!event.refresh || closed || saving) return;
    try {
      const next = await ask('view');
      if (closed || saving || next.revision < state.revision) return;
      state = next;
      update();
    } catch (e) { fail(e); }
  });
  select(0);
  fill();
  return leave;
}
