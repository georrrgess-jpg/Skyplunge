// What the jobs of the Workshop have brought, laid out by what it is: things to choose from side by side, files with
// their old names, a form with what stands in it, a letter on paper, a report with its pages. Jobs of one wish lie together under its words.
// What each holds is worked out in main/crew/outcome.js.
import { ICONS } from '../icons.js';
import { keep } from './keep.js';
import { host, words } from './words.js';
import { SIGNS, score } from './score.js';

const FEW = 4; // so many rows still stand side by side
const ROWS = 6, FILES = 6; // before "Show all"
const LONG = 900, REPORT = 1700; // letters of a text before it is folded
const KINDS = { web: ['globe', 'Web'], pc: ['window', 'Behind'], think: ['text', 'Writing'], hands: ['hand', 'Mouse'], craft: ['studio', 'Studio'] };
const SIGN = { files: 'folder', form: 'tasks', letter: 'mail', table: 'chart', report: 'page' };

export const cents = (usd) => (usd < 0.0005 ? 'under 0.1¢' : usd < 1 ? `${(usd * 100).toFixed(1)}¢` : `$${usd.toFixed(2)}`);
export const time = (ms) => (ms < 60e3 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.floor(ms / 60e3)} min${ms % 60e3 < 1000 ? '' : ` ${Math.floor((ms % 60e3) / 1000)} s`}`);
const ago = (at) => {
  const min = Math.round((Date.now() - at) / 60e3), d = new Date(at);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  return new Date().toDateString() === d.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

/** @param act { call, draw, tried } from crew.js  @returns { el, draw(past, hidden) } */
export function results(ui, { call, draw: redraw, tried, studio = async () => null, go = () => {}, title = 'Results' }) {
  const { h, icon, toast, button } = ui, el = h('div', { class: 'rs' });
  const whole = new Set(), made = new Map(); // shown to the end; job id -> its card
  let laid = '', first = true, last = [];

  const small = (sign, title, fn) => h('button', { class: 'icon-btn', title, 'aria-label': title, onclick: fn }, icon(...ICONS[sign]));
  const more = (p, text, less) => button(whole.has(p.id) ? less : text, () => {
    whole.has(p.id) ? whole.delete(p.id) : whole.add(p.id);
    made.delete(p.id);
    laid = '';
    ui.flow(el, () => draw(last), { rows: () => [...el.querySelectorAll('.rs-group, .rs-card')], key: (x) => x.dataset.id });
  }, 'quiet rs-more');

  // --- by kind --------------------------------------------------------------------------
  /** Up to four things to choose from: each on a tile, the figure that matters large. */
  function picks(p, { table: { head, rows }, best }, { link }) {
    const main = best?.col ?? head.findIndex((c, n) => n && /\b(?:price|cost|total|rating|score|date|time)\b/i.test(c));
    return h('div', { class: `rs-picks n${rows.length}` }, ...rows.map((r, i) => h('div', { class: `rs-pick${best?.row === i ? ' best' : ''}` },
      best?.row === i && h('span', { class: 'badge' }, best.word),
      h('b', {}, r.href ? link(r.href, r.cells[0] || host(r.href)) : r.cells[0]),
      main > 0 && h('div', { class: 'rs-big' }, h('strong', {}, r.cells[main] || '–'), h('small', {}, head[main])),
      best && h('i', { class: 'share', style: `--part: ${best.shares[i]}`, 'aria-hidden': 'true' }),
      h('dl', {}, ...r.cells.flatMap((c, n) => (!n || n === main || !c ? [] : [h('dt', {}, head[n] || ''), h('dd', {}, c)]))))));
  }

  function rows(p, show, w) {
    const { head, rows: list } = show.table, few = whole.has(p.id) ? list : list.slice(0, ROWS);
    return [h('div', { class: 'rs-wide' }, w.grid(head, few.map((r) => r.cells.map((c, n) => ({ text: c, href: n ? '' : r.href }))), show.best && show.best.row < few.length ? show.best : null)), list.length > ROWS && more(p, `Show all ${show.rows > list.length ? `${list.length} of ${show.rows}` : list.length}`, 'Show fewer')];
  }

  function files(p, show) {
    const list = show.files.filter((f) => f.how !== 'New folder'), few = whole.has(p.id) ? list : list.slice(0, FILES), open = (n, how) => tried(() => call('open', { id: p.id, n, how }));
    return [
      h('div', { class: 'rs-sum' }, h('strong', {}, String(show.count)), h('span', {}, `${show.count === 1 ? 'file' : 'files'} ${({ Renamed: 'renamed', Moved: 'moved', Copied: 'copied', Made: 'made', Zipped: 'zipped', 'In the Recycle Bin': 'in the Recycle Bin' })[list[0]?.how] && list.every((f) => f.how === list[0].how) ? list[0].how.replace(/^./, (c) => c.toLowerCase()) : 'changed'}`), ...show.folders.slice(0, 4).map((f) => h('span', { class: 'rs-chip' }, icon(...ICONS.folder), f))),
      h('ul', { class: 'rs-files' }, ...few.map((f) => h('li', {}, h('span', { class: 'rs-leaf', 'aria-hidden': 'true' }, /\.(\w{1,4})$/.exec(f.name)?.[1] || ''),
        h('span', { class: 'rs-names' }, f.was && h('s', {}, f.was), f.was && icon('M5 12h13', 'M13 7l5 5-5 5'), f.file && !p.undone ? h('button', { class: 'inline-link', title: 'Open it', onclick: open(show.files.indexOf(f), 'open') }, f.name) : h('b', {}, f.name)),
        h('small', {}, f.was ? '' : f.folder || f.how), f.file && !p.undone && small('folder', `Show ${f.name} in its folder`, open(show.files.indexOf(f), 'folder'))))),
      list.length > FILES && more(p, `Show all ${list.length}`, 'Show fewer')];
  }

  const form = (p, show) => h('dl', { class: 'rs-form' }, ...show.fields.flatMap((f) => [h('dt', {}, f.name), h('dd', {}, /^(?:Yes|No)$/.test(f.value) && f.value === 'Yes' ? icon(...ICONS.check) : null, f.value || '–')]));

  function long(p, text, box, most = LONG) {
    const fold = text.length > most && !whole.has(p.id);
    box.classList.toggle('folded', fold);
    return [box, text.length > most && more(p, 'Show all of it', 'Show less')];
  }

  /** The pages that it came from. A report has them all, with their names and dates; elsewhere the sites are enough. */
  function from(p, show, w) {
    const sites = [...new Map(show.sources.map((s) => [host(s.url), s])).values()];
    if (!sites.length) return null;
    if (show.type !== 'report') return h('div', { class: 'rs-from' }, 'From', ...sites.slice(0, 8).map((s) => w.link(s.url, host(s.url))));
    return h('section', { class: 'rs-pages' }, h('h4', {}, `${show.sources.length} ${show.sources.length === 1 ? 'source' : 'sources'}`), h('ol', {}, ...show.sources.map((s) => h('li', {}, w.link(s.url, s.title || host(s.url)), h('small', {}, [host(s.url), s.date].filter(Boolean).join('  ·  '))))));
  }

  /** Something from the Studio: its picture, how good it is, and the two things one wants to do with it. What it is, the Studio knows. */
  function crafted(p) {
    const box = h('div', { class: 'rs-made' });
    studio('job', p.id).then(async (got) => {
      const made = got?.made;
      if (!made) return box.replaceChildren(ui.acts({ other: button('See it in the Studio', () => go('studio')) }));
      const look = h('button', { class: 'rs-look', 'aria-label': `See ${made.title} in the Studio`, onclick: () => go('studio', made.id) }), row = h('div', {});
      const field = ui.input({ maxlength: 1000, placeholder: 'What should be different?', 'aria-label': `What should be different about ${made.title}?` });
      const send = button('Change it', tried(async () => {
        const text = field.value.trim();
        if (!text) return field.focus();
        await ui.busy(send, () => studio('begin', { text, project: made.id }));
        field.value = '';
        row.replaceChildren(keys);
        toast('I’m changing it. The files you have now are kept.');
      }), 'main');
      field.addEventListener('keydown', (e) => (e.key === 'Enter' && !e.isComposing ? (e.preventDefault(), send.click()) : e.key === 'Escape' && (row.replaceChildren(keys), change.focus())));
      const change = button('Change something', () => (row.replaceChildren(h('div', { class: 'rs-tell' }, field, send)), field.focus()));
      const keys = ui.acts({ other: [change, button('Open', tried(() => studio('open', { id: made.id })))] });
      row.append(keys);
      look.replaceChildren(h('span', { class: 'st-waits' }, icon(...(SIGNS[made.kind] || SIGNS.thing))));
      look.classList.toggle('bare', !made.pictured);
      box.replaceChildren(look, row);
      if (!made.pictured) return;
      const src = await studio('picture', { id: made.id, size: 'middle' });
      if (!/^data:image\/(?:png|jpeg);base64,/.test(src || '')) return look.classList.add('bare');
      const img = h('img', { alt: '' });
      img.addEventListener('load', () => look.classList.toggle('whole', img.naturalWidth < img.naturalHeight * 1.45)); // a poster is seen whole
      img.src = src;
      look.replaceChildren(img, score(h, made.score) || '');
    }).catch(() => {});
    return box;
  }

  function body(p) {
    if (p.kind === 'craft' && p.state === 'done') return [crafted(p)];
    const { show } = p, w = words(h, tried((url) => call('open', { id: p.id, url })));
    if (!show) return p.state === 'done' && p.result && p.result !== p.line ? long(p, p.result, h('div', { class: 'words' }, ...w.text(p.result))) : [];
    const text = show.text && show.text !== p.line ? show.text : '';
    const rest = text ? long(p, text, h('div', { class: show.type === 'letter' ? 'rs-paper' : show.type === 'report' ? 'words rs-report' : 'words' }, ...w.text(text)), show.type === 'report' ? REPORT : LONG) : [];
    const docs = show.documents.length > 0 && h('div', { class: 'rs-docs' }, ...show.documents.map((d, n) => h('button', { class: `rs-doc ${d.app || ''}`, disabled: !d.file, onclick: tried(() => call('open', { id: p.id, doc: n })) }, h('span', {}, icon(...ICONS[{ excel: 'chart', slides: 'layout', powerpoint: 'layout', outlook: 'mail' }[d.app] || 'page'])), h('b', {}, d.name), h('small', {}, d.file ? 'Open it' : 'In its program'))));
    const main = show.type === 'table' ? (show.table.rows.length <= FEW && show.table.head.length > 1 && show.table.head.some(Boolean) ? [picks(p, show, w)] : rows(p, show, w)) : show.type === 'files' ? files(p, show) : show.type === 'form' ? [form(p, show)] : [];
    return [...main, docs, ...rest, from(p, show, w)];
  }

  // --- a card -----------------------------------------------------------------------------
  const fields = (p) => [p.id, p.state, p.undone, p.undo, p.line, p.title, p.noReplay, p.retryBlocked, p.ready, p.partial, p.web];
  function card(p) {
    const face = JSON.stringify(fields(p)), old = made.get(p.id);
    if (old?.dataset.face === face) return old;
    const [sign, tag] = KINDS[p.kind] || KINDS.pc, failed = p.state !== 'done', { show } = p;
    const status = failed ? 'Couldn’t finish' : p.ready ? 'Needs you' : p.partial ? 'Partial result' : '';
    const wide = show && (['table', 'letter', 'report'].includes(show.type) || (show.text || '').length > 500);
    const rich = ['report', 'letter'].includes(show?.type), kept = !failed && p.kind !== 'craft' && (show?.table || show?.text) ? keep(ui, { table: show.table, report: rich }, (as, open) => call('save', { id: p.id, as, show: open })) : null;
    const quiet = [
      !failed && p.kind !== 'craft' && (p.result || show) && button('Copy', tried(async () => (await call('copy', p.id), toast(rich ? 'Copied with its headings and links.' : show?.table ? 'Table copied. Paste it anywhere.' : 'Copied.'))), 'quiet'),
      kept?.more,
      p.undo && button('Undo', tried(async () => {
        const state = await call('undo', p.id);
        toast(state.past.find((x) => x.id === p.id)?.undone || 'Taken back.');
        redraw(state);
      }), 'quiet'),
    ].filter(Boolean), other = [kept?.open, p.ready && button('View', tried(() => call('show', p.web || p.id))), failed && !p.noReplay && !p.retryBlocked && button('Try again', tried(async () => redraw(await call('again', p.id))))].filter(Boolean);
    const c = h('article', { class: `rs-card ground ${show?.type || 'words'}${failed ? ' failed' : ''}${wide ? ' wide' : ''}${p.undone ? ' undone' : ''}` },
      h('header', {}, h('span', { class: 'rs-sign' }, icon(...ICONS[failed ? 'warn' : (p.kind !== 'craft' && SIGN[show?.type]) || sign])), h('div', {}, h('h3', {}, p.title), h('p', {}, [status, show?.type === 'report' ? 'Research' : tag, time(p.ms), p.usd && cents(p.usd)].filter(Boolean).join('  ·  '))), small('close', `Remove ${p.title}`, tried(async () => redraw(await call('remove', p.id))))),
      p.line && h('p', { class: 'rs-line' }, failed && !p.noReplay && !p.retryBlocked && !/work out|couldn’t|could not/i.test(p.line) ? `That didn’t work. ${p.line}` : p.line),
      p.undone && h('p', { class: 'rs-undone' }, icon(...ICONS.undo), p.undone),
      ...body(p),
      quiet.length + other.length > 0 && ui.acts({ quiet, other }), kept?.kinds);
    c.dataset.face = face;
    c.dataset.id = p.id;
    c.dataset.status = status || 'Ready';
    made.set(p.id, c);
    return c;
  }

  /** What one wish came to: how many jobs, how long they took together, and how long one after the other. */
  function wishOf(list) {
    const [p] = list, done = list.filter((x) => x.state === 'done' && !x.ready && !x.partial).length, took = Math.max(...list.map((x) => x.over)) - (p.wishAt || Math.min(...list.map((x) => x.over - x.ms))), sum = list.reduce((n, x) => n + x.ms, 0), usd = list.reduce((n, x) => n + (x.usd || 0), 0);
    const stat = (big, words_) => h('span', { class: 'rs-stat' }, h('strong', {}, big), words_);
    return h('header', { class: `rs-wish${done === list.length ? ' all' : ''}` },
      h('span', { class: 'rs-seal' }, icon(...ICONS[done === list.length ? 'check' : 'warn'])),
      h('div', {}, h('h2', {}, done === list.length ? (list.length === 2 ? 'Both done' : `All ${list.length} done`) : `${done} of ${list.length} done`), h('p', {}, `“${p.wish}”`)),
      h('div', { class: 'rs-stats' }, stat(time(took), sum > took * 1.25 ? `instead of ${time(sum)} one by one` : 'in all'), usd > 0 && stat(cents(usd), 'spent')));
  }

  /** A fresh result is said aloud where a screen reader listens. The page it stands on lets it come in. */
  function come(c, i) {
    if (!i) ui.tell(`${c.dataset.status}. ${c.querySelector('h3').textContent}`);
  }

  /** @param past the latest first  @param busy groups of which something still goes on: those are told when all is done */
  function draw(past, busy = new Set()) {
    last = past;
    const list = past.filter((p) => !busy.has(p.group)), face = JSON.stringify(list.map(fields));
    if (laid === face) return;
    laid = face;
    const old = new Set(made.keys()), groups = [];
    for (const p of list) {
      const there = p.group && groups.find((g) => g[0].group === p.group);
      there ? there.push(p) : groups.push([p]);
    }
    for (const id of made.keys()) if (!past.some((p) => p.id === id)) made.delete(id);
    // Single ones that follow each other share a row.
    const blocks = [];
    for (const g of groups) {
      if (g.length > 1) blocks.push(h('section', { class: 'rs-group' }, wishOf(g), h('div', { class: 'rs-cards' }, ...g.reverse().map(card))));
      else if (blocks.at(-1)?.dataset.single) blocks.at(-1).lastElementChild.append(card(g[0]));
      else blocks.push(h('section', { class: 'rs-group' }, h('h2', { class: 'h2' }, blocks.length ? 'Earlier' : title, h('small', {}, ago(g[0].over))), h('div', { class: 'rs-cards' }, card(g[0])))), (blocks.at(-1).dataset.single = '1');
    }
    // Half a row with nothing beside it is a hole: such a one takes the whole of it.
    for (const cards of blocks.map((b) => [...b.lastElementChild.children])) {
      for (let i = 0, beside = false; i < cards.length; i++) {
        const wide = cards[i].classList.contains('wide'), next = cards[i + 1];
        cards[i].classList.toggle('alone', !wide && !beside && (!next || next.classList.contains('wide')));
        beside = !wide && !beside;
      }
    }
    el.replaceChildren(...blocks);
    if (!first) [...el.querySelectorAll('.rs-card')].filter((c) => !old.has(c.dataset.id)).slice(0, 6).forEach(come);
    first = false;
  }
  return { el, draw };
}
