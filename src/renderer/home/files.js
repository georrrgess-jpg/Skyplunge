// The user's own documents: search in all of them at once, and say which ones Bob may read.
import { ICONS } from '../icons.js';

const day = (at) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const many = (n, one, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`;
const SHEET = 'M5 4h14v16H5zM5 9h14M5 14.5h14M11 9v11', PAGE = 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6', SLIDE = 'M4 5h16v11H4zM12 16v4M9 20h6', MAIL = 'M4 6h16v12H4zM4 7l8 6 8-6', FOLDER = 'M4 6.5h6l2 2h8v9.5H4z';
const drawing = (name) => (/\.(?:xls\w|csv|tsv)$/i.test(name) ? SHEET : /\.ppt\w$/i.test(name) ? SLIDE : /\.eml$/i.test(name) ? MAIL : PAGE);

/** "C:\\Users\\ana\\Documents\\Flat" as one would say it: Documents › Flat. Nothing for a folder that says it all with its name. */
export function whereabouts(dir, name = '') {
  const own = dir.replace(/^(?:[a-z]:\\Users\\[^\\]+|\/(?:home|Users)\/[^/]+)[\\/]/i, ''), text = own.split(/[\\/]/).filter(Boolean).join(' › ');
  return text === name ? '' : text;
}

export async function mount(el, { call, on, ui }) {
  const { h, row, button, icon, keyed } = ui;
  let state = await call('view'), asked = 0, timer = null;
  const sign = (name) => icon(...ICONS[name]);
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };

  // --- searching ---
  const search = h('input', { class: 'input', type: 'search', maxlength: '300', placeholder: 'Search in everything you have written or saved', 'aria-label': 'Search your files', oninput: () => soon(), onkeydown: (e) => (e.key === 'Enter' ? look() : e.key === 'ArrowDown' && found.isConnected && (e.preventDefault(), found.querySelector('.row')?.focus())) });
  const found = h('div', { class: 'card' }), results = h('div', {}), progress = h('div', {}), controls = h('div', {});
  const soon = () => (clearTimeout(timer), (timer = setTimeout(look, 140)));

  async function look() {
    clearTimeout(timer);
    const text = search.value.trim(), mine = ++asked;
    if (text.length < 2 || !state.on) return void results.replaceChildren();
    const bones = setTimeout(() => mine === asked && !found.isConnected && results.replaceChildren(ui.group('', ui.bones(3))), 200); // only where it takes a while
    let hits, wrong;
    try {
      hits = await call('search', text);
    } catch (e) {
      wrong = e.message;
    }
    clearTimeout(bones);
    if (mine !== asked) return; // they have typed on
    if (!Array.isArray(hits)) return results.replaceChildren(ui.trouble({ what: 'I couldn’t search just now', means: 'Your files are untouched.', again: look, details: wrong }));
    if (!hits.length) return ui.tell('Nothing found'), results.replaceChildren(ui.group('', ui.empty('Nothing like that', state.status.state === 'idle' ? 'Try another word, or add the folder it is in below.' : 'I’m still reading, so it may turn up in a moment.', { mark: sign('search') })));
    if (!found.isConnected) results.replaceChildren(h('section', { class: 'group' }, h('h2', {}, 'Best matches'), found));
    found.replaceChildren(...hits.map(hit));
    ui.rows(found);
    ui.tell(many(hits.length, 'match', 'matches'));
  }

  const hit = (p) => row({
    mark: ui.kind(p.name, icon(drawing(p.name))),
    title: p.name,
    sub: [
      h('div', {}, [p.place, `in ${p.folder}`, day(p.mtime)].filter(Boolean).join(' · ')),
      h('div', {}, ...p.parts.map((x) => (x.hit ? h('mark', {}, x.text) : x.text))),
    ],
    acts: [button('Show in folder', () => attempt(() => call('reveal', p.id)), 'quiet'), keyed('Enter', button('Open', () => attempt(() => call('open', p.id))))],
  });

  // --- what is read ---
  function drawProgress() {
    const { state: doing, done, total } = state.status;
    const going = state.on && (doing === 'looking' || (doing === 'reading' && total > 0));
    progress.replaceChildren(...(going ? [ui.group('', row({
      title: doing === 'looking' ? 'Checking for new documents' : `Reading ${done.toLocaleString()} of ${many(total, 'document')}`,
      mark: sign('page'), sub: 'It happens quietly in the background. What has been read can be found already.',
      acts: doing === 'reading' && total - done > 50 ? [button('Go faster', () => attempt(() => call('hurry')).then(() => ui.toast('For a minute, I read as fast as I can.')))] : [],
    }))] : []));
  }

  function drawControls() {
    const { status: s, folders } = state;
    // "Three have no text in them": each part names a number and what is the matter.
    const n = (count, one, more) => count > 0 && `${count.toLocaleString()} ${count === 1 ? one : more}`;
    const scans = state.reader && s.scans > 0, left = [!state.reader && n(s.unread, 'is a scan, which Windows cannot read without a language with text recognition', 'are scans, which Windows cannot read without a language with text recognition'), n(s.empty, 'has no text in it', 'have no text in them'), n(s.locked, 'needs a password', 'need a password'), n(s.cloud, 'is only in the cloud', 'are only in the cloud'), n(s.failed, 'is too large or damaged', 'are too large or damaged'), n(s.more, 'older one did not fit', 'older ones did not fit')].filter(Boolean);
    controls.replaceChildren(
      ui.group('Where I look',
        ...folders.map((f) => row({
          mark: icon(FOLDER), title: f.name, sub: [f.on && state.on ? many(f.count, 'document') : '', whereabouts(f.dir, f.name)].filter(Boolean).join(' · '),
          acts: [f.own && button('Remove', () => attempt(() => call('drop', f.dir)), 'quiet'), ui.toggle(f.on, `Look in ${f.name}`, (next) => call('include', { dir: f.dir, on: next }))].filter(Boolean),
        })),
        row({ mark: sign('plus'), title: 'Another folder', sub: 'With everything in it.', acts: [button('Add a folder', () => attempt(() => call('add')))] }),
      ),
      ui.group('Options',
        row({ mark: sign('search'), title: 'Search in my files', sub: state.on ? `Ask me things like “What does my lease say about pets?” ${s.files ? `I have read ${many(s.files, 'document')} so far.` : 'I haven’t read any yet.'}` : 'Switched off. I read none of your documents, and what I had read is wiped.', acts: [ui.toggle(state.on, 'Search in my files', (next) => call('switch', next))] }),
        scans && state.on ? row({ mark: sign('eye'), title: `${many(s.scans, 'scan or picture', 'scans and pictures')} still to read`, sub: 'I do that on this PC, without the internet, while you are away from it and it is plugged in.' }) : null,
        left.length && state.on ? row({ mark: sign('eye'), title: 'What I couldn’t read', sub: `${left.join(', ')}.` }) : null,
        state.on ? row({ mark: sign('page'), title: 'Start over', sub: 'If something is missing or out of date.', acts: [ui.sure('Read everything again', 'I forget what I have read and start again, which takes a while. Your documents are not touched.', 'Start over', () => attempt(() => call('rebuild')), { kind: '', no: 'Leave it' })] }) : null),
      ui.notes('Good to know', [
        [sign('lock'), 'Where it is kept', 'In a file on this PC, for your Windows account. Searching here sends nothing. When you ask me a question about your documents, up to five short passages that fit it go to OpenAI with your question. The documents themselves stay here.'],
        [sign('page'), 'What I can read', `Word, PDF, Excel, PowerPoint, text, notes, saved web pages and saved mails${state.reader ? ', and the text in scans and pictures' : ''}. Files that seem to hold passwords are left out.`],
      ]),
    );
  }

  function draw() {
    search.disabled = !state.on;
    if (!state.on) (search.value = ''), results.replaceChildren();
    drawProgress();
    drawControls();
  }

  el.replaceChildren(ui.head('Your files', 'Search in all your documents at once, by what is in them.'), h('div', { class: 'bar' }, search), progress, results, controls);
  const ask = (text) => ((search.value = text), look());
  let drawn = '';
  on((next) => {
    if (next.query) return ask(next.query);
    state = { ...state, ...next };
    drawProgress();
    // While he reads there is news twice a second; the rest is only drawn again when it says something else.
    const now = JSON.stringify([state.on, state.folders, state.status.state, state.status.files >> 5, Math.ceil((state.status.scans || 0) / 8), state.reader]);
    if (now === drawn) return;
    drawn = now;
    draw();
  });
  draw();
  if (state.query) ask(state.query);
  else search.focus();
}
