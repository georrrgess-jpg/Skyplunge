// What Bob has made for a goal: a tile for each result, and the whole of it in a sheet over the page. Results come from the web
// and from a model, so they go in as text, and an address in them is only ever opened by name. Files have no paths here: they
// are named by their place in the list.
import { ICONS } from '../icons.js';
import { host, words } from './words.js';
import { many, plain } from './goals-words.js';

export const SIGN = { picture: 'photos', document: 'page', sheet: 'table', slides: 'layout', pdf: 'pdf', sound: 'sound', film: 'clapper', model: 'studio', page: 'globe', file: 'page' };
const rowsOf = (table) => (table?.rows || []).map((r) => ({ cells: r.cells || r, href: r.href }));
const KIND = { picture: 'Picture', document: 'Document', sheet: 'Workbook', slides: 'Slides', pdf: 'PDF', sound: 'Sound', film: 'Film', model: 'Model', page: 'Page', file: 'File' };

/** @param call the handlers of the page  @returns { tile(id, m), read(id, m) } id: of the goal, m: one of its `made` */
export function made(ui, call) {
  const { h, icon, button } = ui, sign = (name) => icon(...ICONS[name]), pictures = new Map(); // what they look like, once fetched

  /** The picture of a file, or its sign until it is there and when there is none. */
  function picture(id, m, n, old = false) {
    const file = (old ? m.old : m).files[n], k = [id, m.id, n, m.at, old].join('/'), box = h('span', { class: 'gl-pic' }, sign(SIGN[file.kind] || 'page'));
    const show = (src) => {
      if (!/^data:image\/(?:png|jpeg|webp);base64,/.test(src || '')) return;
      const img = h('img', { alt: '', src });
      img.addEventListener('load', () => box.classList.toggle('gl-tall', img.naturalWidth < img.naturalHeight * 1.2)); // a poster is seen whole
      box.replaceChildren(img);
      box.classList.add('gl-shown');
    };
    if (typeof pictures.get(k) === 'string') show(pictures.get(k));
    else {
      if (!pictures.has(k)) pictures.set(k, call('picture', { id, step: m.id, n, ...(old && { old }) }).then((src) => (pictures.set(k, src || ''), src), () => (pictures.set(k, ''), '')));
      pictures.get(k).then(show);
    }
    return box;
  }
  const seen = (f) => ['picture', 'pdf', 'slides'].includes(f.kind);

  /** The first rows, so that one knows it again. Not to be read out: the line above says what it is. */
  function glance(table) {
    const all = rowsOf(table).slice(0, 3), n = Math.min(3, Math.max(0, ...all.map((r) => r.cells.length)));
    if (!n) return null;
    // The last column is mostly the one that counts.
    const cols = (table.head.length || n) > n ? [0, 1, table.head.length - 1] : [...Array(n).keys()], right = cols.map((c) => c > 0 && all.every((r) => /^[^\p{L}]{0,3}\d.{0,13}$/u.test(r.cells[c] || '1')));
    return h('span', { class: 'gl-glance', 'aria-hidden': 'true', style: `--n: ${n}` }, ...all.flatMap((r) => cols.map((c, i) => h('span', { class: right[i] ? 'gl-num' : null }, r.cells[c] || '–'))));
  }
  const marks = (m) => [m.missing && h('span', { class: 'gl-flagged' }, sign('warn'), 'Not all there'), !m.missing && m.state === 'stale' && h('span', { class: 'gl-flagged' }, sign('clock'), 'Out of date'), m.checked === false && !m.missing && h('span', { class: 'gl-flagged' }, sign('eye'), 'Not checked')].filter(Boolean);

  function tile(id, m) {
    const at = m.files.findIndex(seen), look = at >= 0 ? picture(id, m, at) : m.table ? glance(m.table) : m.text ? h('span', { class: 'gl-lines', 'aria-hidden': 'true' }, plain(m.text)) : m.files.length ? h('span', { class: 'gl-pic' }, sign(SIGN[m.files[0].kind] || 'page')) : null;
    const foot = [...marks(m), m.files.length > 0 && h('span', {}, m.files.length === 1 ? KIND[m.files[0].kind] || 'File' : many(m.files.length, 'file')), m.sources.length > 0 && h('span', {}, many(m.sources.length, 'source'))].filter(Boolean);
    return h('button', { class: 'gl-tile', 'data-k': `made/${m.id}`, 'data-row': `made/${m.id}`, 'aria-haspopup': 'dialog', onclick: () => read(id, m) },
      look, h('span', { class: 'gl-about' }, h('b', { dir: 'auto' }, m.title), m.line && h('span', { dir: 'auto' }, m.line)), foot.length > 0 && h('small', {}, ...foot));
  }

  /** All of a result. */
  function read(id, m) {
    const step = m.id, tried = (fn) => async (e) => { try { await ui.busy(e.currentTarget, fn); } catch (x) { ui.toast(x.message); } };
    const go = (old) => (url) => call('open', { id, step, url, ...(old && { old }) }).catch((e) => ui.toast(e.message));
    const whole = (r, old = false) => {
      const w = words(h, go(old)), files = r.files.map((f, n) => {
        const open = button('Open', tried(() => call('open', { id, step, n, how: 'open', ...(old && { old }) })));
        const folder = button('Show in folder', tried(() => call('open', { id, step, n, how: 'folder', ...(old && { old }) })), 'quiet');
        return ui.row({ mark: sign(SIGN[f.kind] || 'page'), title: f.name, acts: [folder, open] });
      });
      return [r.files.map((f, n) => [f, n]).filter(([f]) => seen(f)).slice(0, 1).map(([, n]) => picture(id, m, n, old)),
        r.table && h('div', { class: 'gl-wide', tabindex: '0', role: 'region', 'aria-label': `Table: ${m.title}` }, w.grid(r.table.head, rowsOf(r.table).map((x) => x.cells.map((c, n) => ({ text: c, href: n ? '' : x.href }))))),
        r.text && h('div', { class: 'words' }, ...w.text(r.text)), files.length > 0 && ui.card(...files),
        r.sources.length > 0 && h('p', { class: 'from' }, 'From', ...r.sources.map((s) => w.link(s.url, s.title || host(s.url))))].flat().filter(Boolean);
    };
    const save = (as, text, kind) => (m.text || m.table) && button(text, tried(async () => {
      const name = await call('paper', { id, step, as });
      ui.toast(`${String(name || 'It').split(/[\\/]/).pop()} is in Documents, folder Bob.`);
    }), kind);
    const then = m.old && ui.fold('What was there before', m.old.line && h('p', { class: 'gl-lead' }, m.old.line), ...whole(m.old, true));
    ui.dialog({ title: m.title, wide: true, first: 'heading',
      body: h('div', { class: 'gl-read' }, m.line && h('p', { class: 'gl-lead', dir: 'auto' }, m.line),
        m.missing && ui.note(`Not all there: ${m.missing}.`, 'wait'), !m.missing && m.state === 'stale' && ui.note('Something has changed since I made this.', 'wait'), m.checked === false && !m.missing && ui.note('I couldn’t check this. Look it over before you rely on it.', 'tip'), ...whole(m), then),
      acts: (close) => ui.acts({ away: [save('pdf', 'Save as PDF', 'quiet')], other: [save(m.table && !m.text ? 'xlsx' : 'docx', m.table && !m.text ? 'Open in Excel' : 'Open in Word'), m.table && m.text && save('xlsx', 'Open in Excel')], main: button('Close', () => close(), 'main') }) });
  }
  return { tile, read };
}
