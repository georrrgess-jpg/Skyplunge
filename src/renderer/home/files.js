// The user's own documents: search in all of them at once, and say which ones Bob may read.
import { ICONS } from '../icons.js';

const day = (at) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const many = (n, one, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`;
const SHEET = 'M5 4h14v16H5zM5 9h14M5 14.5h14M11 9v11', PAGE = 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6', SLIDE = 'M4 5h16v11H4zM12 16v4M9 20h6', MAIL = 'M4 6h16v12H4zM4 7l8 6 8-6';
const drawing = (name) => (/\.(?:xls\w|csv|tsv)$/i.test(name) ? SHEET : /\.ppt\w$/i.test(name) ? SLIDE : /\.eml$/i.test(name) ? MAIL : PAGE);

/** "C:\\Users\\ana\\Documents\\Flat" as one would say it: Documents › Flat. Nothing for a folder that says it all with its name. */
export function whereabouts(dir, name = '') {
  const own = dir.replace(/^(?:[a-z]:\\Users\\[^\\]+|\/(?:home|Users)\/[^/]+)[\\/]/i, ''), text = own.split(/[\\/]/).filter(Boolean).join(' › ');
  return text === name ? '' : text;
}

export async function mount(el, { call, on, ui }) {
  const { h, row, button, icon, keyed, group } = ui;
  if (!document.querySelector('link[href="home/files.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'home/files.css' }));
  let { query, ...state } = await call('view'), left = false;
  const sign = (name) => icon(...ICONS[name]);
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      if (!left) ui.toast(e.message);
      return false;
    }
  };

  // Discard the old selection on the keystroke, before the next request is due.
  const search = h('input', {
    class: 'input', type: 'search', maxlength: '300', placeholder: 'File name or words inside a file',
    'aria-label': 'Search your files', 'aria-controls': 'file-results', autocomplete: 'off', spellcheck: 'false',
    oninput: (e) => change(e.isComposing), oncompositionend: () => change(), onkeydown: fromSearch,
  });
  const results = h('div', { id: 'file-results' }), working = new Set();
  let timer, bones, version = 0, pending = false, repeat = false, choose = false, composing = false, matches, count;
  const ready = () => !left && state.on && !search.disabled && !composing && search.value.trim().length >= 2;

  function discard() {
    version++;
    clearTimeout(timer);
    clearTimeout(bones);
    pending = repeat = choose = false;
    matches = count = null;
    results.removeAttribute('aria-busy');
    results.replaceChildren();
  }

  function change(typing = false) {
    discard();
    composing = typing;
    if (!state.on) search.value = ''; // Home may have restored a search from its history.
    if (ready()) timer = setTimeout(look, 95);
  }

  // The same words can have new answers once a check of the folders has finished.
  function refreshMatches() {
    if (!ready()) return;
    if (pending) return void (repeat = true);
    clearTimeout(timer);
    timer = setTimeout(look, 95);
  }

  function fromSearch(e) {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && search.value) {
      e.preventDefault();
      search.value = '';
      discard();
    }
    if (!ready() || !['Enter', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (matches?.firstElementChild) return matches.firstElementChild.focus();
    choose = true;
    if (!pending) look();
  }

  results.addEventListener('keydown', (e) => {
    const line = e.target.closest('.row');
    if (!line || e.altKey || e.isComposing) return;
    if (e.key === 'Escape' || (e.key === 'ArrowUp' && line === matches?.firstElementChild)) {
      e.preventDefault();
      e.stopPropagation();
      search.focus();
    } else if (e.key === 'Enter' && (e.repeat || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) line.querySelector('[aria-keyshortcuts="Control+Enter"]')?.click();
    }
  }, true);

  async function look() {
    clearTimeout(timer);
    if (!ready() || pending) return;
    const text = search.value.trim(), mine = ++version;
    pending = true;
    results.setAttribute('aria-busy', 'true');
    bones = setTimeout(() => {
      if (mine === version && !matches) results.replaceChildren(group('', ui.bones(3)));
    }, 200);
    let hits, wrong;
    try {
      hits = await call('search', text);
    } catch (e) {
      wrong = e.message;
    }
    if (mine !== version) return;
    clearTimeout(bones);
    results.removeAttribute('aria-busy');
    pending = false;
    if (!ready() || text !== search.value.trim()) return;
    if (repeat) {
      repeat = false;
      return look();
    }
    const focus = choose && document.activeElement === search;
    choose = false;
    if (!Array.isArray(hits) || !hits.length) {
      if (results.contains(document.activeElement)) search.focus();
      matches = null;
      if (!Array.isArray(hits)) return results.replaceChildren(ui.trouble({
        what: 'I couldn’t search just now', means: 'Your files are untouched. Try the same search again.',
        again: () => { search.focus(); return look(); }, details: wrong,
      }));
      const checking = state.status.state !== 'idle';
      ui.tell(checking ? 'No matches yet. Still checking your folders.' : 'No files found.');
      return results.replaceChildren(group('', ui.empty(checking ? 'No matches yet' : 'No files found',
        checking ? 'I’ll update these results when I finish checking your folders.' : 'Try another word, check for new files or add the folder below.',
        { mark: sign('search'), act: !checking && button('Add a folder', addFolder) })));
    }

    // Two passages from one paper belong to one keyboard stop and one pair of actions.
    const files = new Map();
    for (const hit of hits) {
      if (!files.has(hit.id)) files.set(hit.id, { ...hit, extra: [] });
      else files.get(hit.id).extra.push(hit);
    }
    if (!matches) {
      matches = h('div', { class: 'card', id: 'file-matches', 'aria-label': 'Matching files' });
      count = h('h2', {});
      const hint = (key, what) => h('span', {}, h('kbd', {}, key), ' ', what);
      const help = h('p', { class: 'note' }, hint('↑ ↓', 'Choose'), hint('Enter', 'Open'), hint('Ctrl + Enter', 'Show in folder'));
      results.replaceChildren(h('section', { class: 'group' }, h('div', { class: 'file-heading' }, count, help), matches));
    }
    const label = many(files.size, 'matching file');
    count.textContent = label;
    const active = document.activeElement.closest('#file-matches .row');
    if (active && !files.has(Number(active.dataset.file))) search.focus();
    ui.list(matches, [...files.values()], (p) => p.id, hit);
    ui.tell(label);
    if (focus) matches.firstElementChild?.focus();
  }

  const passage = (p) => h('div', { class: 'file-snippet' }, ...p.parts.map((x) => x.hit ? h('mark', {}, x.text) : x.text));
  function filename(name) {
    const text = search.value.trim().replace(/^["“](.*)["”]$/, '$1');
    const at = name.toLowerCase().indexOf(text.toLowerCase());
    if (!text || at < 0) return name;
    return [name.slice(0, at), h('mark', {}, name.slice(at, at + text.length)), name.slice(at + text.length)];
  }
  function hit(p) {
    const act = async (b, name) => {
      if (!ready() || !b.isConnected || working.has(p.id)) return;
      working.add(p.id);
      try {
        await ui.busy(b, () => call(name, p.id));
      } catch (e) {
        if (!left && b.isConnected) ui.toast(e.message, ['Check for new files', refresh]);
      } finally {
        working.delete(p.id);
      }
    };
    const reveal = keyed('Control+Enter', button('Show in folder', () => act(reveal, 'reveal'), 'quiet'));
    const open = keyed('Enter', button('Open', () => act(open, 'open')));
    const where = [p.place, p.folder, day(p.mtime)].filter(Boolean).join(' · ');
    const line = row({
      mark: ui.kind(p.name, icon(drawing(p.name))), title: filename(p.name),
      sub: [h('div', { class: 'file-where' }, where), passage(p), ...p.extra.map((other) =>
        h('details', {}, h('summary', {}, other.place && other.place !== p.place ? `Also on ${other.place}` : 'Another match in this file'), passage(other)))],
      acts: [reveal, open],
    });
    line.dataset.file = p.id;
    line.setAttribute('aria-label', `${p.name}, ${where}`);
    for (const b of [reveal, open]) b.setAttribute('aria-label', `${b.textContent}: ${p.name}, ${p.folder}`);
    return line;
  }

  // Keep the controls in place while the counts change, including a pending confirmation.
  const check = button('Check for new files', refresh);
  async function refresh() {
    if (left || check.hasAttribute('aria-busy')) return;
    const ok = await ui.busy(check, () => attempt(() => call(state.on ? 'refresh' : 'clear')));
    if (ok && !left && state.status.state === 'idle') refreshMatches();
  }

  const speed = button('Go faster', async () => {
    if (speed.hasAttribute('aria-busy')) return;
    if (await ui.busy(speed, () => attempt(() => call('hurry'))) && !left) ui.toast('For a minute, I’ll read as fast as I can.');
  });
  const progressTitle = h('span', {}), meter = ui.meter('Documents read');
  const progress = group('', row({ mark: sign('page'), title: progressTitle, sub: [h('span', {}, 'You can already search the files I’ve read.'), meter], acts: [speed] }));
  const issue = h('div', { class: 'file-issue' });
  const folders = h('div', {}), folderRows = new Map();
  const addFolder = () => attempt(() => call('add'));
  const add = button('Add a folder', addFolder);
  const toggle = ui.toggle(state.on, 'Search in my files', async (next) => {
    if (!next) {
      search.value = '';
      search.disabled = true;
      discard();
    }
    try {
      await call('switch', next);
    } catch (e) {
      search.disabled = !state.on;
      throw e;
    }
  });
  const summary = h('span', {}), scanTitle = h('span', {}), unreadText = h('span', {});
  const scans = row({ mark: sign('eye'), title: scanTitle, sub: 'I do that on this PC, without the internet, while you are away from it and it is plugged in.' });
  const unread = row({ mark: sign('eye'), title: 'What I couldn’t read', sub: unreadText });
  const rebuild = row({
    mark: sign('page'), title: 'Start over', sub: 'If checking for new files didn’t help, rebuild the list from scratch.',
    acts: [ui.sure('Read everything again', 'I forget what I have read and start again, which takes a while. Your documents are not touched.', 'Start over',
      () => { discard(); return attempt(() => call('rebuild')); }, { kind: '', no: 'Leave it' })],
  });
  const options = group('Options', row({ mark: sign('search'), title: 'Search in my files', sub: summary, acts: [toggle] }), scans, unread, rebuild);
  const notes = ui.notes('Good to know', [
    [sign('lock'), 'Where it is kept', 'Your search index stays on this PC under your account. Searching here sends nothing. When you ask me a question about your documents, up to five short matching passages go to OpenAI with your question.'],
    [sign('page'), 'What I can read', `Word, PDF, Excel, PowerPoint, text, notes, saved web pages and saved emails${state.reader ? ', plus text in scans and pictures' : ''}. Files that appear to hold passwords are skipped.`],
    [sign('search'), 'Ask about a document', 'You can ask me “What does my lease say about pets?” or “Open the latest spreadsheet.”'],
  ]);
  let layout = '', problem = '';
  function draw() {
    const { on: enabled, status: s } = state;
    const reading = enabled && s.state === 'reading' && s.total > 0;
    search.disabled = !enabled;
    search.placeholder = enabled ? 'File name or words inside a file' : 'Turn on file search below';
    check.hidden = !enabled;
    check.disabled = enabled && s.state !== 'idle';
    toggle.setAttribute('aria-checked', String(enabled));
    progress.hidden = !reading && (!enabled || s.state !== 'looking');
    progressTitle.textContent = reading ? `Reading ${s.done.toLocaleString()} of ${many(s.total, 'document')}` : 'Checking for new files';
    speed.hidden = !reading || s.total - s.done <= 50;
    meter.hidden = !reading;
    if (reading) meter.set(s.done / s.total);
    if (problem !== (s.issue || '')) {
      problem = s.issue || '';
      issue.replaceChildren(...(problem ? [ui.notice({ what: enabled ? 'File search needs attention' : 'Search is off', means: problem, acts: [button('Try again', refresh)] })] : []));
    }

    const shape = enabled + JSON.stringify(state.folders.map((f) => [f.dir, f.own, f.name]));
    if (shape !== layout) {
      layout = shape;
      const was = folders.contains(document.activeElement);
      folderRows.clear();
      for (const f of state.folders) {
        const info = h('span', {});
        const pick = ui.toggle(f.on, `Look in ${f.name}`, (next) => call('include', { dir: f.dir, on: next }));
        const remove = f.own && button('Remove', () => attempt(() => call('drop', f.dir)), 'quiet');
        folderRows.set(f.dir, { info, pick, el: row({ title: f.name, sub: info, acts: [remove, pick].filter(Boolean) }) });
      }
      folders.replaceChildren(group(enabled ? 'Where I look' : 'Folders for next time', ...[...folderRows.values()].map((f) => f.el),
        row({ title: 'Another folder', sub: 'Includes its subfolders.', acts: [add] })));
      if (was) add.focus({ preventScroll: true });
    }
    for (const f of state.folders) {
      const { info, pick } = folderRows.get(f.dir);
      pick.setAttribute('aria-checked', String(f.on));
      info.textContent = [f.on && enabled ? many(f.count, 'document') : '', whereabouts(f.dir, f.name)].filter(Boolean).join(' · ');
    }
    summary.textContent = enabled ? (s.files ? `${many(s.files, 'document')} read so far. Switch off to clear the saved index.` : 'I haven’t read any documents yet.') : 'Switched off. Turn this on to search documents in your selected folders.';
    scans.hidden = !enabled || !state.reader || !s.scans;
    if (!scans.hidden) scanTitle.textContent = `${many(s.scans, 'scan or picture', 'scans and pictures')} still to read`;
    const n = (count, one, more) => count > 0 && `${count.toLocaleString()} ${count === 1 ? one : more}`;
    const skipped = [!state.reader && n(s.unread, 'scan needs text recognition', 'scans need text recognition'), n(s.empty, 'has no text', 'have no text'), n(s.locked, 'needs a password', 'need a password'), n(s.cloud, 'is only in the cloud', 'are only in the cloud'), n(s.failed, 'is too large or damaged', 'are too large or damaged'), n(s.more, 'older file did not fit', 'older files did not fit')].filter(Boolean);
    unread.hidden = !enabled || !skipped.length;
    unreadText.textContent = skipped.join(', ');
    rebuild.hidden = !enabled;
  }

  el.replaceChildren(ui.head('Your files', 'Search by file name or content. This search stays on your PC.', check),
    h('div', { class: 'bar' }, search), issue, progress, results,
    group('Online', row({ title: 'Google Drive', sub: 'Find in Drive sends this title to Google to search files you chose.',
      acts: [button('Find in Drive', () => attempt(() => call('drive', search.value)))] })), options, folders, notes);
  const scope = () => JSON.stringify(state.folders.map((f) => [f.dir, f.on]));
  const ask = (text) => {
    if (!state.on) return;
    discard();
    composing = false;
    search.value = text;
    look();
  };
  on(({ query: words, ...next }) => {
    if (left) return;
    const before = scope(), previous = state.status, wasOn = state.on;
    state = { ...state, ...next };
    const changed = before !== scope();
    if (changed || !state.on) discard();
    if (!state.on) search.value = '';
    draw();
    if (words && state.on) return ask(words);
    const finished = state.status.state === 'idle' && (previous.state !== 'idle' || previous.files !== state.status.files || previous.scans !== state.status.scans);
    if (changed || finished) refreshMatches();
    if (!wasOn && state.on && document.activeElement === toggle) search.focus();
  });
  draw();
  if (query) ask(query);
  // Home creates a page off-screen and attaches it after mount returns.
  requestAnimationFrame(() => {
    if (!left && el.isConnected && !document.querySelector('dialog[open]') && (document.activeElement === document.body || document.activeElement === el.querySelector('h1'))) {
      (state.on ? search : toggle).focus({ preventScroll: true });
    }
  });
  return () => { left = true; discard(); };
}
