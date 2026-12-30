// "Work on a PDF": the pages as pictures, and beside them one tool at a time: sign, black out, fill in, change words, order the
// pages, stamp, and what helps with scans and size. All of it happens on a copy in memory. This page only knows the pictures
// and the places; the file and its password stay in ../../main/parts/pdf.js.
import { ICONS } from '../icons.js';
import { desk, door, paper, plural, short, shut } from './desk.js';
import { pad } from './pdf-pad.js';

const ACCEPT = ['.pdf', '.docx', '.doc', '.rtf', '.odt'];
const quiet = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' };
const TOOLS = [['sign', 'Sign'], ['black', 'Black out'], ['fill', 'Fill in'], ['change', 'Change text'], ['pages', 'Pages'], ['stamp', 'Stamp'], ['more', 'Scan and size']];
const ASKED = [['my address', 'My address'], ['all account numbers', 'Account numbers'], ['all phone numbers', 'Phone numbers'], ['all email addresses', 'Email addresses'], ['all dates of birth', 'Dates of birth']];
const HIT = 26; // points of the screen that a finger or a shaky hand needs
const NAMES = { address: 'your address', name: 'your name', phone: 'your phone number', mail: 'your email address', birth: 'your date of birth', account: 'your account number' };
const size = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3)).toLocaleString('en-US')} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const clampTo = (v, least, most) => Math.max(least, Math.min(Math.max(least, most), v));

export async function mount(el, { call, on, ui, ask: other, detail }) {
  const { h, icon, button, note } = ui, session = await call('enter'), sign = (name) => icon(...ICONS[name]);
  const ask = (name, data = {}) => call(name, { id: session, data });
  let gone = false, now = await ask('view'), tool = 'sign', way = 'now', zoom = 1, state = {}, peek = null, doing = '';
  const page = desk(el, ui, { title: 'Work on a PDF', text: 'Sign, black out, fill in or change a copy. Your file stays as it is, and nothing leaves this PC.', stop: () => ask('stop').catch(() => {}) });
  const work = async (label, fn) => { doing = label; const got = await page.work(label, fn); return gone ? undefined : got; };
  const measure = document.createElement('canvas').getContext('2d');
  const broad = (text, pt) => { measure.font = '100px Arial, "Liberation Sans", sans-serif'; return (measure.measureText(text).width * pt) / 100; };

  // --- the start ----------------------------------------------------------------------------------------------------
  function start() {
    shut();
    detail?.(null);
    peek = null;
    const drop = door(ui, 'pdf', { ask: other, over: el, done: () => given(), accept: ACCEPT, title: 'Drop a PDF here', text: 'Or a Word document, which I turn into a PDF first.', choose: 'Choose a PDF' });
    drop.classList.add('dk-wide');
    drop.dataset.guide = 'open';
    const s = now.signature, line = (w, k = '') => { const i = h('i', { class: k }); i.style.width = w + '%'; return i; };
    page.show({}, drop,
      ui.group('', ui.row({ mark: sign('writing'), title: 'Your signature', sub: s.has ? `Drawn ${ui.ago(s.at)}. It is kept encrypted, and I ask before each document.` : s.available ? 'Draw it once with the mouse or a pen, or take it from a photo.' : 'Windows doesn’t offer encrypted storage here, so I can’t keep one.',
        acts: s.available || s.has ? [s.has && button('Look at it', mine), !s.has && button('Draw it', () => draw())].filter(Boolean) : [] })),
      note('What I black out is really gone from the copy: the words, the part of the picture and the hidden details.', 'safe'),
      ui.example({ art: h('div', { class: 'dk-mini' }, line(62), line(88), line(40, 'pd-gone'), line(76), line(30, 'on')), title: 'A garden lease', text: 'Try everything on a made-up lease.', open: () => bring(() => ask('sample'), 'Opening the example…') }));
  }
  const given = () => bring(() => ask('given'));
  async function bring(fn, label = 'Opening it…') {
    const got = await work(label, fn);
    if (got) opened(got);
  }
  function opened(got) {
    if (got.locked) return locked(got);
    if (!got.open) { now = got; start(); if (got.wish?.tool === 'hand') draw(); return; }
    now = got;
    way = 'now';
    zoom = 1;
    shown.clear();
    const { wish } = got;
    tool = wish?.tool === 'hand' ? 'sign' : wish?.tool === 'sizes' ? 'more' : wish?.tool || (now.fields ? 'fill' : now.scans.length ? 'black' : 'sign');
    frame();
    if (wish?.hidden) return void (side.querySelector('.note')?.scrollIntoView({ block: 'center' }), page.say(secrets().length ? `Hidden in it: ${list(secrets())}.` : 'I found nothing hidden in it.', 'good'));
    if (wish?.tool === 'fill') return void blanks();
    if (wish?.tool === 'sign' && now.signature.has) return void spots();
    if (wish?.tool === 'black' && wish.said) { state.said = wish.said; aside(); look(); } else if (wish?.tool === 'change' && wish.from) { Object.assign(state, { from: wish.from, to: wish.to || '' }); aside(); if (!now.proof) search(); } else if (wish?.tool === 'sizes') sizes(); else if (wish?.tool === 'hand') draw();
  }
  function locked({ name, wrong }) {
    const box = ui.input({ ...quiet, type: 'password', maxlength: 200, onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), go()) }), line = ui.field('Its password', box, 'I use it for this one visit and keep it nowhere. The copy gets the same password.');
    const go = () => (box.value ? bring(() => ask('unlock', { password: box.value }), 'Trying the password…') : line.wrong('Type the password first.'));
    page.show({ title: 'It is locked', text: `“${name}” opens only with its password.` }, h('div', { class: 'card k-free pd-lock' }, line, ui.acts({ quiet: button('Another PDF', close, 'quiet'), main: button('Open it', go, 'main') })));
    if (wrong) line.wrong('That is not the password.');
    else box.focus();
  }
  async function close() { now = await ask('close'); start(); }
  function another() {
    if (!unsaved()) return close();
    ui.dialog({ title: 'Leave this copy?', text: `What you did with “${now.name}” is not saved yet.`, acts: (shutIt) => ui.acts({ other: button('Stay here', () => shutIt()), main: button('Leave it', () => { shutIt(); close(); }, 'danger') }) });
  }
  const unsaved = () => now.open && now.done.length > 0 && saved !== now.step;
  let saved = 0;

  // --- the frame: the pages, and one tool beside them -------------------------------------------------------------------
  let sheet, side, act, tabs, stage;
  function frame() {
    state = {};
    act = h('div', {});
    tabs = ui.tabs('What to do with it', TOOLS, tool, turnTo);
    sheet = paper(ui, { title: '', label: 'The pages' });
    side = h('aside', { class: 'dk-side pd-side', 'aria-label': 'The tool' });
    stage = h('div', { class: 'dk-stage pd-stage', 'data-guide': 'review' }, sheet, side);
    page.show({ text: `${now.name}, ${plural(now.pages.length, 'page')}`, act }, tabs, stage);
    detail?.({ title: now.name, key: 'pdf', close: another });
    all();
  }
  function all() { acts(); head(); pages(); aside(); }
  function acts() {
    const save = button('Save a copy', store, 'main'), back = button('Undo', undo);
    save.disabled = !now.done.length;
    el.toggleAttribute('data-unsaved', unsaved());
    act.replaceChildren(ui.acts({ quiet: [button('Another PDF', another, 'quiet'), now.done.length > 0 && back].filter(Boolean), main: save }));
  }
  function turnTo(to) {
    tool = to;
    page.say('');
    state = {};
    peek = null;
    if (to === 'pages') way = 'now';
    head();
    pages();
    aside();
    if (to === 'fill') blanks();
    if (to === 'sign' && now.signature.has) spots();
  }
  /** After something was done: the new pages, and what there is to say about it. */
  function next(got, said) {
    if (!got) return;
    now = got;
    peek = null;
    if (!now.done.length) way = 'now';
    const keep = { sign: {}, black: { said: state.said }, stamp: state }[tool] || {};
    state = keep;
    all();
    page.say(said, 'good');
    el.querySelector('.page-head p').textContent = `${now.name}, ${plural(now.pages.length, 'page')}`;
    if (tool === 'fill') blanks().then(() => page.say(said, 'good'));
  }
  async function undo() {
    const got = await work('Taking it back…', () => ask('undo'));
    if (got) next(got, 'Taken back.');
  }
  async function store() {
    const got = await work('Saving the copy…', () => ask('save'));
    if (!got) return;
    saved = now.step;
    acts();
    page.say(`${got.reused ? 'It was already saved as' : 'Saved as'} “${got.name}” in ${got.folder}. Your file is as it was.`, 'good');
  }

  // --- the pages as pictures --------------------------------------------------------------------------------------------
  let leaves = [], eye = null, line = [], loading = false;
  const shown = new Map(); // which picture a page had last, so that nothing flickers while the next one is made
  function head() {
    const grid = tool === 'pages';
    sheet.head(grid ? 'All pages' : way === 'before' ? 'As it was' : way === 'both' ? 'Before and after' : peek !== null ? 'In the smaller size' : now.done.length ? 'As it is now' : 'The pages', '', grid ? [] : [
      now.done.length > 0 && ui.seg('Which version', [['now', 'After'], ['before', 'Before'], ['both', 'Both']], way, (v) => { way = v; head(); pages(); sheet.querySelector(`header [aria-checked='true']`)?.focus(); }),
      ui.select('How large', [[1, 'Fits'], [1.5, '150%'], [2.2, '220%']], zoom, (v) => { zoom = Number(v); sheet.leaf.style.width = `${zoom * 100}%`; leaves.forEach(want); marks(); })].filter(Boolean));
  }
  /** One page. @param first whether it is shown as it was in the beginning */
  function leaf(n, first) {
    const s = (first ? now.before : now.pages)[n - 1], lay = h('div', { class: 'pd-lay' }), from = first ? n : now.map[n - 1], old = shown.get(`${first ? 'b' : 'n'}${from}`);
    const img = h('img', { alt: '', draggable: 'false' }), box = h('div', { class: 'pd-leaf', 'data-page': n, role: 'group', 'aria-label': `Page ${n}${first ? ' as it was' : ''}` }, img, first ? '' : lay);
    box.style.aspectRatio = `${s.w} / ${s.h}`;
    if (old && Math.abs(old.k - s.w / s.h) < 0.01) img.src = old.src;
    return Object.assign(box, { n, first, size: s, img, lay, from });
  }
  function pages() {
    const at = sheet.room.scrollTop;
    eye?.disconnect();
    line = [];
    eye = new IntersectionObserver((seen) => { for (const e of seen) { e.target.near = e.isIntersecting; if (e.isIntersecting) want(e.target); } }, { root: sheet.room, rootMargin: '500px 0px' });
    if (tool === 'pages') return grid();
    const pair = (n) => (now.map[n - 1] ? [leaf(now.map[n - 1], true), leaf(n)] : [leaf(n)]);
    leaves = way === 'both' ? now.pages.flatMap((_, i) => pair(i + 1)) : (way === 'before' ? now.before : now.pages).map((_, i) => leaf(i + 1, way === 'before'));
    sheet.leaf.className = `pd-pages${way === 'both' ? ' pd-two' : ''}`;
    sheet.leaf.style.width = `${zoom * 100}%`;
    sheet.leaf.replaceChildren(...leaves);
    leaves.forEach((l) => eye.observe(l));
    sheet.room.scrollTop = at;
    marks();
  }
  /** Pictures are made one after the other, those in sight first. */
  function want(l) {
    if (l.near && !line.includes(l)) line.push(l);
    if (!loading) load();
  }
  async function load() {
    loading = true;
    for (let l; (l = line.shift()) && !gone;) {
      const width = Math.round(Math.min(2200, l.clientWidth * devicePixelRatio) / 100) * 100, key = `${l.first ? now.first : peek === null ? now.step : `s${peek}`}:${l.n}`;
      if (!l.near || !l.isConnected || !width || (l.key === key && l.wide >= width)) continue;
      try {
        const got = await (peek !== null && !l.first ? ask('looks', { i: peek, page: l.n, width }) : ask('picture', { step: l.first ? now.first : now.step, page: l.n, width }));
        l.img.src = got.src;
        Object.assign(l, { key, wide: width });
        shown.set(`${l.first ? 'b' : 'n'}${l.from}`, { src: got.src, k: l.size.w / l.size.h });
        if (shown.size > 60) shown.delete(shown.keys().next().value);
      } catch { if (l.isConnected && !l.img.src) l.dataset.bad = 'I can’t draw this page'; }
    }
    loading = false;
  }
  const live = (n) => leaves.find((l) => l.n === n && !l.first);
  const put = (it, r, l) => Object.assign(it.style, { left: `${(100 * r.x) / l.size.w}%`, top: `${(100 * r.y) / l.size.h}%`, width: `${(100 * r.w) / l.size.w}%`, height: `${(100 * r.h) / l.size.h}%` });
  /** The page that is in the middle of what one sees. */
  function here() {
    const b = sheet.room.getBoundingClientRect(), y = b.top + b.height / 2;
    return leaves.filter((l) => !l.first).find((l) => { const r = l.getBoundingClientRect(); return r.bottom > y; }) || leaves.findLast((l) => !l.first);
  }
  function see(n, r) {
    const l = live(n);
    if (!l) return;
    const a = l.getBoundingClientRect(), b = sheet.room.getBoundingClientRect(), y = a.top + (a.height * (r?.y || 0)) / l.size.h;
    if (y < b.top + 40 || y > b.bottom - 90) sheet.room.scrollTop += y - b.top - b.height * 0.35;
  }

  /**
   * Something on a page that can be dragged, and moved with the arrow keys: a signature, a date, a box to black out.
   * @param it { page, x, y, w, h } in points  @param ratio keeps its shape when it is resized
   */
  function mover(it, { label, kind, inside, ratio, change, away }) {
    const frame = h('div', { class: 'pd-frame' }, inside), box = h('div', { class: `pd-move ${kind}`, tabindex: '0', role: 'button', 'aria-roledescription': 'movable box' }, frame);
    const name = () => box.setAttribute('aria-label', `${label} on page ${it.page}. The arrow keys move it${kind === 'text' ? '' : ', plus and minus resize it'}, Delete takes it away.`);
    const fit = () => {
      const l = live(it.page);
      if (!l) return;
      it.w = clampTo(it.w, 8, l.size.w);
      if (ratio) it.h = it.w / ratio;
      it.x = clampTo(it.x, 0, l.size.w - it.w);
      it.y = clampTo(it.y, 0, l.size.h - it.h);
      if (box.parentNode !== l.lay) l.lay.append(box);
      // On a small picture of the page a line of writing is hard to hit, so there is room to press round it.
      const k = l.clientWidth / l.size.w, px = Math.max(0, (HIT - it.w * k) / 2), py = Math.max(0, (HIT - it.h * k) / 2);
      Object.assign(box.style, { left: `calc(${(100 * it.x) / l.size.w}% - ${px}px)`, top: `calc(${(100 * it.y) / l.size.h}% - ${py}px)`, width: `calc(${(100 * it.w) / l.size.w}% + ${2 * px}px)`, height: `calc(${(100 * it.h) / l.size.h}% + ${2 * py}px)` });
      frame.style.inset = `${py}px ${px}px`;
      box.style.setProperty('--pd-pt', `${100 / l.size.w}cqi`);
      name();
    };
    const grow = (k) => { const w = it.w; it.w *= k; if (!ratio) it.h = clampTo(it.h * k, 6, 2000); it.x -= (it.w - w) / 2; };
    box.fit = fit;
    box.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 12 : 2, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (move) (it.x += move[0]), (it.y += move[1]);
      else if (kind !== 'text' && ['+', '=', '-'].includes(e.key)) grow(e.key === '-' ? 0.92 : 1.08);
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); sheet.room.focus(); return away(); } else return;
      e.preventDefault();
      fit();
      change?.();
    });
    box.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('.pd-x')) return;
      e.preventDefault();
      box.focus({ preventScroll: true });
      box.setPointerCapture(e.pointerId);
      const wide = e.target.closest('.pd-grip'), l = live(it.page), from = { ...it }, r = l.getBoundingClientRect(), k = l.size.w / r.width, ax = (e.clientX - r.left) * k - it.x, ay = (e.clientY - r.top) * k - it.y;
      box.classList.add('pd-held');
      const move = (m) => {
        if (wide) {
          const q = live(it.page).getBoundingClientRect();
          it.w = Math.max(8, (m.clientX - q.left) * k - it.x);
          if (!ratio) it.h = Math.max(6, (m.clientY - q.top) * k - it.y);
        } else {
          // Over another page it changes over to that one.
          const over = leaves.find((x) => { const q = x.getBoundingClientRect(); return !x.first && m.clientX >= q.left && m.clientX <= q.right && m.clientY >= q.top && m.clientY <= q.bottom; }) || live(it.page), q = over.getBoundingClientRect(), g = over.size.w / q.width;
          Object.assign(it, { page: over.n, x: (m.clientX - q.left) * g - ax, y: (m.clientY - q.top) * g - ay });
        }
        const held = box.parentNode;
        fit();
        if (held !== box.parentNode) box.setPointerCapture(e.pointerId);
      };
      const up = (u) => {
        box.removeEventListener('pointermove', move);
        box.removeEventListener('pointerup', up);
        box.removeEventListener('pointercancel', up);
        box.classList.remove('pd-held');
        if (u.type === 'pointercancel') Object.assign(it, from), fit();
        change?.();
      };
      box.addEventListener('pointermove', move);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', up);
    });
    if (kind !== 'text') frame.append(h('i', { class: 'pd-grip', 'aria-hidden': 'true' }));
    frame.append(h('span', { class: 'pd-x', 'aria-hidden': 'true', title: 'Take it away', onclick: () => away() }, sign('close')));
    fit();
    return box;
  }
  /** Draws what the tool has to show on the pages. */
  function marks() {
    for (const l of leaves) l.lay.replaceChildren(), l.classList.remove('pd-aim');
    if (way === 'before' || peek !== null) return;
    ({ sign: onSign, black: onBlack, fill: onFill, change: onChange })[tool]?.();
  }

  // --- the side ---------------------------------------------------------------------------------------------------------
  const TITLES = { sign: 'Sign it', black: 'Black out', fill: 'Fill it in', change: 'Change text', pages: 'Pages', stamp: 'Numbers and stamp', more: 'Scan and size' };
  /** @param parts what stands in it  @param foot the button that does it */
  function show(parts, foot) {
    const had = document.activeElement, id = side.contains(had) ? had.dataset.key : '', top = side.querySelector('.dk-scroll')?.scrollTop || 0;
    side.replaceChildren(h('header', {}, h('h2', {}, TITLES[tool])), h('div', { class: 'dk-scroll pd-parts' }, ...parts.flat().filter(Boolean)), ...(foot ? [h('div', { class: 'pd-foot' }, ...[foot].flat().filter(Boolean))] : []));
    side.querySelector('.dk-scroll').scrollTop = top;
    if (id) side.querySelector(`[data-key="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }
  const keyed = (key, b) => ((b.dataset.key = key), b);
  const off = (b, no) => ((b.disabled = !!no), b);
  function aside() { ({ sign: signing, black: blacking, fill: filling, change: changing, pages: paging, stamp: stamping, more: helping })[tool](); }
  const proofNote = () => note(`${now.proof}. You can still sign it, fill it in or black something out.`.replace(/\.\. /, '. '), 'wait');

  // --- sign -------------------------------------------------------------------------------------------------------------
  const written = () => [state.place, state.date].filter(Boolean).join(', ');
  async function spots() {
    const got = await work('Looking for the line to sign on…', () => ask('where'));
    if (!got || tool !== 'sign') return;
    Object.assign(state, { spots: got.spots, items: state.items || [], place: state.place ?? now.me.place, date: state.date ?? now.me.date });
    const best = got.spots.find((s) => s.sure) || (got.spots.length === 1 ? got.spots[0] : null);
    if (best && !state.items.length) seat(best);
    marks();
    aside();
    if (best) see(best.page, best);
  }
  /** Lays signature, place and date on a line that was found. */
  function seat(s) {
    const at = state.spots.indexOf(s), text = (what, r, y) => ({ kind: 'text', what, of: at, page: r.page || s.page, x: r.x + 4, y: (y ?? r.y + r.h) - 14, w: 60, h: 14, size: 11 });
    state.items.push({ kind: 'signature', of: at, ...s.seat });
    if (s.date && s.both) state.items.push(text('both', s.date));
    else {
      if (s.place) state.items.push(text('place', s.place));
      if (s.date) state.items.push(text(s.place ? 'date' : 'both', s.date));
      // No line for it: then it stands above the signature, where nothing is written as a rule.
      if (!s.date && !s.place) state.items.push(text('both', { page: s.page, x: s.seat.x - 4, y: 0, h: 0 }, s.seat.y - 2));
    }
  }
  const says = (it) => ({ both: written(), place: state.place, date: state.date })[it.what] || '';
  function onSign() {
    if (!state.items || !now.signature.has) return;
    for (const it of [...state.items]) {
      const away = () => { state.items.splice(state.items.indexOf(it), 1); marks(); aside(); };
      if (it.kind === 'signature') mover(it, { label: 'Your signature', kind: 'signature', ratio: now.signature.ratio, inside: h('img', { src: now.signature.src, alt: '', draggable: 'false' }), away });
      else if (says(it)) { it.w = broad(says(it), it.size) + 2; mover(it, { label: `“${says(it)}”`, kind: 'text', inside: h('span', {}, says(it)), away }); }
    }
  }
  function signing() {
    const s = now.signature;
    if (!s.has) return show([h('p', {}, 'Draw your signature once. After that I find the line for it in every PDF.'), h('div', { class: 'pd-pair' }, s.available && button('Draw it', () => draw(), 'main'), s.available && button('Take it from a photo', photo)), !s.available && note('Windows doesn’t offer encrypted storage here, so I can’t keep a signature.', 'bad'), note('It stays encrypted on this PC, and I ask before I put it on a document.', 'safe')]);
    const many = (state.items || []).filter((i) => i.kind === 'signature').length, write = (key, label) => ui.field(label, keyed(key, ui.input({ ...quiet, maxlength: 60, value: state[key] ?? now.me[key], oninput: (e) => { state[key] = e.target.value; state.items ||= []; marks(); } })));
    show([
      h('div', { class: 'pd-mine' }, h('img', { src: s.src, alt: 'Your signature' }), keyed('mine', button('Change', mine, 'quiet'))),
      !state.spots ? keyed('where', button('Find the line', spots)) : [state.spots.length ? h('h3', { class: 'dk-cap' }, state.spots.length === 1 ? 'I found one line' : `I found ${state.spots.length} lines`) : note('I found no line for a signature. Put it where it belongs.', 'wait'),
        ...state.spots.map((x, i) => { const on = state.items.some((t) => t.of === i && t.kind === 'signature'); return keyed(`spot${i}`, h('button', { class: 'dk-item', 'aria-pressed': String(on), onclick: () => { state.items = state.items.filter((t) => t.of !== i); if (!on) seat(x); marks(); aside(); see(x.page, x); } }, h('b', {}, short(x.label || 'A line to sign on', 70)), h('i', { class: 'dk-tag' }, `Page ${x.page}`), h('small', {}, on ? 'Signed here' : 'Press to sign here'))); }),
        keyed('free', button('Put it somewhere else', free)), write('place', 'Place'), write('date', 'Date'), h('p', { class: 'pd-small' }, 'Drag any of them on the page. Leave a field empty to leave it out.')],
      now.sealed && note('It carries a digital signature. Any change makes that one invalid in the copy.', 'wait'),
      note('This is a picture of your signature. Some contracts, such as loans or some leases and work contracts, need a qualified electronic signature from a certified service instead.', 'tip'),
    ], off(button(many > 1 ? `Sign in ${many} places` : 'Sign', put1, 'main'), !many));
  }
  function free() {
    const l = here(), w = Math.min(150, l.size.w * 0.3), hh = w / now.signature.ratio, r = l.getBoundingClientRect(), b = sheet.room.getBoundingClientRect(), y = ((Math.max(b.top, r.top) + Math.min(b.bottom, r.bottom)) / 2 - r.top) * (l.size.h / r.height);
    state.items.push({ kind: 'signature', page: l.n, x: (l.size.w - w) / 2, y: y - hh / 2, w, h: hh }, { kind: 'text', what: 'both', page: l.n, x: (l.size.w - w) / 2, y: y - hh / 2 - 16, w: 60, h: 14, size: 11 });
    marks();
    aside();
    l.lay.querySelector('.pd-move.signature:last-of-type')?.focus({ preventScroll: true });
  }
  async function put1() {
    const items = state.items.flatMap((i) => (i.kind === 'signature' ? [{ kind: 'signature', page: i.page, x: i.x, y: i.y, w: i.w, h: i.h }] : says(i) ? [{ kind: 'text', text: says(i), page: i.page, x: i.x, y: i.y + i.size, size: i.size }] : []));
    const got = await work('I ask you first. Look for my question…', () => ask('sign', { items }));
    if (got?.refused) return page.say('Not signed. Nothing was changed.', 'good');
    next(got, 'Signed. Look it over, then save a copy.');
  }
  function kept(s) {
    now.signature = s;
    if (!now.open) return start();
    if (tool !== 'sign') return;
    state.items = null;
    aside();
    marks();
    if (s.has) spots();
  }
  const draw = () => pad(ui, { ask, photo, done: (s) => { kept(s); page.say('Kept, encrypted on this PC.', 'good'); } });
  async function photo() {
    const got = await work('Lifting it off the paper…', () => ask('photo'));
    if (!got) return;
    ui.dialog({ title: 'Is this right?', text: 'I took the ink off the paper. The paper itself is left out.', body: h('div', { class: 'pd-pad pd-look' }, h('img', { src: got.src, alt: 'The signature from your photo' })), acts: (shutIt) => ui.acts({ other: button('Another photo', () => { shutIt(); photo(); }), main: button('Keep it', async () => { const s = await ask('keepphoto'); shutIt(); kept(s); page.say('Kept, encrypted on this PC.', 'good'); }, 'main') }) });
  }
  function mine() {
    const s = now.signature;
    ui.dialog({ title: 'Your signature', text: 'Kept encrypted for your Windows account. I ask before each document.', body: h('div', { class: 'pd-pad pd-look' }, h('img', { src: s.src, alt: 'Your signature' })), acts: (shutIt) => ui.acts({ away: button('Delete it', async () => { const g = await ask('forget'); shutIt(); kept(g); page.say('Your signature is deleted.', 'good'); }, 'danger'), other: [button('Use a photo', () => { shutIt(); photo(); }), button('Draw it anew', () => { shutIt(); draw(); })], main: button('Done', () => shutIt(), 'main') }) });
  }

  // --- black out --------------------------------------------------------------------------------------------------------
  function secrets() {
    const { author, title, program, versions, attachments, scripts, previews, layers, writers, data } = now.hidden, n = (k, one, many) => k > 0 && plural(k, one, many);
    return [author && `the author “${short(author, 40)}”`, title && `the title “${short(title, 40)}”`, program && `the program “${short(program, 40)}”`, n(versions, 'older version'), n(attachments, 'attached file'), n(scripts, 'script'), n(layers, 'hidden layer'), previews > 0 && 'small previews', (writers > 0 || data > 0) && 'notes that programs left in it'].filter(Boolean);
  }
  async function look() {
    if (!state.said?.trim()) return side.querySelector('[data-key=said]')?.focus();
    const got = await work('Looking on every page…', () => ask('find', { said: state.said }));
    if (!got || tool !== 'black') return;
    Object.assign(state, { places: got.places, on: new Set(got.places.map((p) => p.id)), missing: got.missing, unread: got.unread, none: got.nothing, result: null });
    marks();
    aside();
    if (got.places[0]) see(got.places[0].page, got.places[0].seen[0]);
  }
  function onBlack() {
    for (const p of state.places || []) {
      const l = live(p.page);
      for (const r of p.seen || []) {
        const box = h('div', { class: 'pd-spot', 'data-on': state.on.has(p.id) ? '' : null, title: p.text, onclick: () => flip(p) });
        if (l) put(box, r, l), l.lay.append(box);
      }
    }
    for (const d of state.drawn || []) mover(d, { label: 'A box to black out', kind: 'box', away: () => { state.drawn.splice(state.drawn.indexOf(d), 1); marks(); aside(); } });
    if (!state.hand) return;
    for (const l of leaves.filter((x) => !x.first)) l.classList.add('pd-aim');
  }
  const flip = (p) => { if (state.hand) return; state.on.has(p.id) ? state.on.delete(p.id) : state.on.add(p.id); marks(); aside(); };
  /** Drawing a box with the mouse, a pen or a finger. */
  el.addEventListener('pointerdown', (e) => {
    const l = e.target.closest?.('.pd-aim');
    if (!l || e.button || e.target.closest('.pd-move')) return;
    e.preventDefault();
    const r = l.getBoundingClientRect(), k = l.size.w / r.width, x0 = (e.clientX - r.left) * k, y0 = (e.clientY - r.top) * k, box = h('div', { class: 'pd-move box pd-held' }, h('div', { class: 'pd-frame' })), it = { page: l.n, x: x0, y: y0, w: 0, h: 0 };
    l.lay.append(box);
    l.setPointerCapture(e.pointerId);
    const move = (m) => {
      const x = clampTo((m.clientX - r.left) * k, 0, l.size.w), y = clampTo((m.clientY - r.top) * k, 0, l.size.h);
      Object.assign(it, { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) });
      put(box, it, l);
    }, up = (u) => {
      for (const n of ['pointermove', 'pointerup', 'pointercancel']) l.removeEventListener(n, n === 'pointermove' ? move : up);
      if (u.type === 'pointerup' && it.w > 4 && it.h > 3) (state.drawn ||= []).push(it);
      marks();
      aside();
    };
    l.addEventListener('pointermove', move);
    l.addEventListener('pointerup', up);
    l.addEventListener('pointercancel', up);
  });
  function blacking() {
    const box = keyed('said', ui.input({ ...quiet, maxlength: 300, value: state.said || '', placeholder: 'my address and all account numbers', oninput: (e) => (state.said = e.target.value), onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), look()) }));
    const add = (w) => { const has = (state.said || '').toLowerCase().includes(w); if (!has) state.said = [state.said?.trim(), w].filter(Boolean).join(', '); box.value = state.said; look(); };
    const { places, on, missing = [], unread = [], drawn = [] } = state, many = (on?.size || 0) + drawn.length, hidden = secrets();
    const add1 = () => { const l = here(); (state.drawn ||= []).push({ page: l.n, x: l.size.w * 0.3, y: l.size.h * 0.4, w: l.size.w * 0.4, h: 24 }); marks(); aside(); live(l.n).lay.querySelector('.pd-move.box:last-child')?.focus(); };
    show([
      ui.field('What should go?', box, 'Words, a name, or a kind of thing.'), h('div', { class: 'pd-chips' }, ...ASKED.map(([w, t]) => keyed(w, button(t, () => add(w), 'small')))),
      keyed('look', button('Look for it', look)),
      state.same && note(`The same words also stand on page ${list(state.same.pages.map(String))}.`, 'wait', keyed('same', ui.link('Look for them', () => { state.said = state.same.words.map((w) => `"${w.replace(/["“”]/g, '')}"`).join(', ').slice(0, 300); state.same = null; look(); }))),
      places && [h('h3', { class: 'dk-cap' }, places.length ? `${plural(places.length, 'place')} on ${plural(new Set(places.map((p) => p.page)).size, 'page')}` : 'I found none of it'),
        ...places.map((p) => h('label', { class: 'dk-tick pd-tick' }, keyed(`p${p.id}`, h('input', { type: 'checkbox', checked: on.has(p.id), onfocus: () => see(p.page, p.seen?.[0]), onchange: () => flip(p) })), h('span', {}, short(p.text, 90), h('small', {}, `Page ${p.page}${p.where && p.where !== 'page' ? `, ${p.where}` : ''}`))))],
      missing.length > 0 && note(`I don’t know ${list([...new Set(missing)].map((m) => NAMES[m] || `your ${m}`))} yet${places?.length ? ', so I marked whatever looks like one' : ''}. Type it above to be sure.`, 'wait'),
      unread.length > 0 && note(`I could not read everything on page ${list(unread.map(String))}. Look there yourself and mark it by hand.`, 'wait'),
      h('h3', { class: 'dk-cap' }, 'By hand'), h('div', { class: 'pd-chips' }, keyed('hand', h('button', { class: 'btn small', 'aria-pressed': String(!!state.hand), onclick: () => { state.hand = !state.hand; marks(); aside(); } }, state.hand ? 'Drawing: drag on a page' : 'Draw boxes')), keyed('box', button('Add a box', add1, 'small'))),
      drawn.length > 0 && h('p', { class: 'pd-small' }, `${plural(drawn.length, 'box', 'boxes')} drawn.`),
      hidden.length > 0 && note(`Hidden in the file: ${list(hidden)}. That goes too.`, 'tip', ui.link('Take out only this', only)),
    ], off(button(many ? `Black out ${plural(many, 'place')}` : 'Black out', erase, 'main'), !many));
  }
  async function only() { next(await work('Taking out what is hidden…', () => ask('clean')), 'The hidden details are gone. The pages look as before.'); }
  async function erase() {
    const got = await work('Taking it out and reading it again…', () => ask('erase', { ids: [...(state.on || [])], drawn: (state.drawn || []).map(({ page: p, x, y, w, h: t }) => ({ page: p, x, y, w, h: t })) }));
    if (!got) return;
    const { places, pictures, words = [], same = [], blind = [] } = got.erased, flat = pictures.map((p) => String(p.page));
    next(got, `${places === 1 ? 'It is' : `All ${places} places are`} gone. I read the copy again and found nothing left.${flat.length ? ` Page ${list(flat)} ${flat.length === 1 ? 'is' : 'are'} a picture now, because only that was sure.` : ''}${blind.length ? ` I could not read what lay under your box on page ${list(blind.map(String))}, so look yourself whether it also stands somewhere else.` : ''}`);
    // What they marked by hand can stand elsewhere as well. That is theirs to decide.
    if (same.length) { state.same = { words, pages: same }; aside(); }
  }

  // --- fill in ----------------------------------------------------------------------------------------------------------
  async function blanks() {
    const got = await work('Looking for fields and lines…', () => ask('blanks'));
    if (!got || tool !== 'fill') return;
    Object.assign(state, { fields: got.fields, unread: got.unread, values: new Map(), free: [] });
    marks();
    aside();
  }
  const isSign = (f) => f.kind === 'text' && /\bsign(?:ed|ature)?\b|unterschrift/i.test(f.label || '') && !/date/i.test(f.label);
  const value = (f) => (state.values.has(f.id) ? state.values.get(f.id) : f.value);
  function onFill() {
    for (const f of state.fields || []) {
      const l = live(f.page), v = value(f);
      if (!l) continue;
      const mineToo = state.values.has(f.id), box = h('div', { class: 'pd-blank', 'data-on': mineToo && v ? '' : null, title: f.label || 'A field', onclick: () => { const r = side.querySelector(`[data-key="f${CSS.escape(String(f.id))}"]`); r?.focus(); r?.scrollIntoView({ block: 'nearest' }); } }, mineToo ? (v === true ? '✓' : v === false ? '' : f.kind === 'text' ? v : (f.options?.find((o) => o.value === v)?.label || '')) : '');
      put(box, f, l);
      box.style.setProperty('--pd-pt', `${100 / l.size.w}cqi`);
      box.style.setProperty('--pd-size', clampTo(f.h * 0.72, 6, 11));
      l.lay.append(box);
    }
    for (const t of state.free || []) {
      t.w = Math.max(20, broad(t.text || 'Your text', t.size) + 2);
      mover(t, { label: `“${t.text || 'Your text'}”`, kind: 'text', inside: h('span', {}, t.text || 'Your text'), away: () => { state.free.splice(state.free.indexOf(t), 1); marks(); aside(); } });
    }
  }
  function filling() {
    const { fields, free: own = [], unread = [] } = state;
    if (!fields) return show([h('p', {}, 'I look for fields, and for lines and boxes that are only printed.')], button('Look for them', blanks, 'main'));
    const set = (f, v) => { state.values.set(f.id, v); marks(); count(); }, ideas = fields.filter((f) => f.idea && !state.values.has(f.id));
    const row = (f) => {
      const key = `f${f.id}`, label = f.label || 'A field without a name', at = () => see(f.page, f), v = value(f);
      if (f.kind === 'check') return h('label', { class: 'dk-tick' }, keyed(key, h('input', { type: 'checkbox', checked: !!v, onfocus: at, onchange: (e) => set(f, e.target.checked) })), h('span', {}, label));
      if (f.options?.length) return ui.field(label, keyed(key, ui.select(label, [['', 'Leave it empty'], ...f.options.map((o) => (typeof o === 'string' ? [o, o] : [o.value, o.label || o.value]))], Array.isArray(v) ? v[0] : v ?? '', (x) => set(f, x), { onfocus: at })));
      return ui.field(label, keyed(key, ui.input({ ...quiet, maxlength: 1000, value: v || '', onfocus: at, oninput: (e) => set(f, e.target.value) })));
    };
    const main = button('Put it in', fill, 'main'), count = () => { const n = [...state.values.values()].filter((v) => v !== '').length + own.filter((t) => t.text.trim()).length; main.disabled = !state.values.size && !n; main.textContent = n > 1 ? `Put ${n} answers in` : 'Put it in'; };
    const all = fields.filter((f) => !isSign(f)), signs = fields.length - all.length, several = now.pages.length > 1;
    let last = 0;
    count();
    show([
      !fields.length && note('I found no fields and no lines. Add your text where it belongs.', 'wait'),
      ideas.length > 0 && note(`I know ${plural(ideas.length, 'answer')} from About me.`, 'tip', ui.link('Put them in', () => { for (const f of ideas) state.values.set(f.id, f.idea); marks(); aside(); })),
      unread.length > 0 && note(`I could not read the picture on page ${list(unread.map(String))}, so its lines have no names.`, 'wait'),
      ...all.flatMap((f) => [several && f.page !== last && ((last = f.page), h('h3', { class: 'dk-cap' }, `Page ${f.page}`)), row(f)]),
      own.length > 0 && h('h3', { class: 'dk-cap' }, 'Your own text'),
      ...own.map((t, i) => ui.field(`Text on page ${t.page}`, keyed(`own${i}`, ui.input({ ...quiet, maxlength: 200, value: t.text, oninput: (e) => { t.text = e.target.value; marks(); count(); } })))),
      !now.proof && keyed('text', button('Add text anywhere', () => { const l = here(); own.push({ page: l.n, x: l.size.w * 0.35, y: l.size.h * 0.4, w: 60, h: 14, size: 11, text: '' }); marks(); aside(); side.querySelector(`[data-key=own${own.length - 1}]`)?.focus(); })),
      signs > 0 && note(`${signs === 1 ? 'One line is' : `${signs} lines are`} for a signature.`, 'tip', ui.link('Sign it', () => { tabs.set('sign'); turnTo('sign'); })),
    ], main);
  }
  async function fill() {
    const got = await work('Writing your answers…', () => ask('fill', { answers: [...state.values].map(([id, v]) => ({ id, value: v })), free: state.free.filter((t) => t.text.trim()).map((t) => ({ page: t.page, x: t.x, y: t.y + t.size, w: 1, h: 1, size: t.size, text: t.text })) }));
    next(got, 'Your answers are in. Look it over, then save a copy.');
  }

  // --- change words -----------------------------------------------------------------------------------------------------
  async function search() {
    if (!state.from?.trim()) return side.querySelector('[data-key=from]')?.focus();
    const got = await work('Looking for it…', () => ask('spots', { from: state.from }));
    if (!got || tool !== 'change') return;
    Object.assign(state, { spots: got.spots, choose: got.choose, on: new Set(got.spots.map((s) => s.i)) });
    marks();
    aside();
    if (got.spots[0]) see(got.spots[0].page, got.spots[0].seen[0]);
  }
  function onChange() {
    for (const s of state.spots || []) for (const r of s.seen) { const l = live(s.page), box = h('div', { class: 'pd-spot pd-word', 'data-on': state.on.has(s.i) ? '' : null, onclick: () => pick(s) }); if (l) put(box, r, l), l.lay.append(box); }
  }
  const pick = (s) => { state.on.has(s.i) ? state.on.delete(s.i) : state.on.add(s.i); marks(); aside(); };
  function changing() {
    if (now.proof) return show([proofNote()]);
    const box = (key, label, hint) => ui.field(label, keyed(key, ui.input({ ...quiet, maxlength: 200, value: state[key] || '', placeholder: hint, oninput: (e) => { state[key] = e.target.value; if (key === 'from' && state.spots) { state.spots = null; marks(); aside(); } else ready(); }, onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), key === 'from' || !state.spots ? search() : swap()) })));
    const { spots, on, choose } = state, many = on?.size || 0, main = spots?.length ? button(many === 1 ? 'Change it' : `Change ${plural(many, 'place')}`, swap, 'main') : button('Find it', search, 'main'), ready = () => { main.disabled = spots?.length ? !many || !state.to?.trim() : !state.from?.trim(); };
    ready();
    show([
      box('from', 'This word, date or amount', 'Monday, March 2'), box('to', 'becomes', 'Friday, March 6'),
      choose && (choose.length ? [h('h3', { class: 'dk-cap' }, 'Which one?'), h('div', { class: 'pd-chips' }, ...choose.map((c) => button(short(c, 40), () => { state.from = c; state.choose = null; search(); }, 'small')))] : note('I found none in it.', 'wait')),
      spots && !choose && [h('h3', { class: 'dk-cap' }, spots.length ? `${plural(spots.length, 'place')}` : 'It does not stand in it like that'),
        ...spots.map((s) => h('label', { class: 'dk-tick pd-tick' }, keyed(`s${s.i}`, h('input', { type: 'checkbox', checked: on.has(s.i), onfocus: () => see(s.page, s.seen[0]), onchange: () => pick(s) })), h('span', {}, s.line, h('small', {}, `Page ${s.page}`))))],
      now.sealed && note('It carries a digital signature. Any change makes that one invalid in the copy.', 'wait'),
      note('I write in the same type when the file holds its letters, and tell you when it is only a similar one. Receipts, certificates, IDs and bank papers stay as they are.', 'tip'),
    ], main);
  }
  async function swap() {
    if (!state.to?.trim() || !state.on?.size) return;
    const got = await work('Changing it and reading it again…', () => ask('change', { from: state.from, to: state.to, only: [...state.on] }));
    if (!got) return;
    const near = [...new Set(got.changed.filter((c) => !c.same).map((c) => c.type))], n = got.changed.length;
    next(got, `Changed in ${plural(n, 'place')}, ${near.length ? `but the file does not hold all of its letters, so I used the nearest type${near[0] ? `, ${near[0]}` : ''}` : 'in the same type'}.`);
    see(got.changed[0].page, got.changed[0].seen);
  }

  // --- the order of the pages -------------------------------------------------------------------------------------------
  function grid() {
    state.order ||= now.pages.map((_, i) => ({ page: i + 1, turn: 0 }));
    state.at ??= 0;
    leaves = state.order.map((o) => leaf(o.page));
    const cells = leaves.map((l, i) => {
      const o = state.order[i], cell = h('button', { class: 'pd-thumb', role: 'option', 'aria-selected': String(i === state.at), tabindex: i === state.at ? '0' : '-1', 'aria-label': `Page ${o.page}, now ${i + 1} of ${state.order.length}${o.turn ? `, turned by ${o.turn} degrees` : ''}` }, l, h('span', {}, String(i + 1), i + 1 !== o.page && h('small', {}, `was ${o.page}`)));
      l.lay.remove();
      l.removeAttribute('role');
      l.removeAttribute('aria-label');
      l.img.style.rotate = `${o.turn}deg`;
      if (o.turn % 180) l.img.style.scale = String(Math.min(l.size.w / l.size.h, l.size.h / l.size.w));
      cell.addEventListener('click', () => choose(i));
      cell.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (step && (e.ctrlKey || e.altKey)) move(i, i + step);
        else if (step) choose(clampTo(i + step, 0, state.order.length - 1));
        else if (e.key === 'Delete') out();
        else return;
        e.preventDefault();
      });
      drag(cell, i);
      return cell;
    });
    sheet.leaf.className = 'pd-grid';
    sheet.leaf.style.width = '';
    sheet.leaf.setAttribute('role', 'listbox');
    sheet.leaf.setAttribute('aria-label', 'The pages in their order');
    sheet.leaf.replaceChildren(...cells);
    leaves.forEach((l) => eye.observe(l));
  }
  const again = (focus = true) => { const top = sheet.room.scrollTop; pages(); aside(); sheet.room.scrollTop = top; if (focus) sheet.leaf.children[state.at]?.focus({ preventScroll: true }); sheet.leaf.children[state.at]?.scrollIntoView({ block: 'nearest' }); };
  function choose(i) { state.at = i; [...sheet.leaf.children].forEach((c, k) => { c.setAttribute('aria-selected', String(k === i)); c.tabIndex = k === i ? 0 : -1; }); sheet.leaf.children[i].focus({ preventScroll: true }); sheet.leaf.children[i].scrollIntoView({ block: 'nearest' }); aside(); }
  function move(i, to, focus) {
    to = clampTo(to, 0, state.order.length - 1);
    if (to !== i) state.order.splice(to, 0, ...state.order.splice(i, 1));
    state.at = to;
    again(focus);
  }
  const turnIt = (by) => { const o = state.order[state.at]; o.turn = (o.turn + by + 360) % 360; again(false); };
  function out() { if (state.order.length < 2) return; state.order.splice(state.at, 1); state.at = Math.min(state.at, state.order.length - 1); again(false); }
  function drag(cell, i) {
    cell.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const x0 = e.clientX, y0 = e.clientY, all = [...sheet.leaf.children];
      let held = false, to = i;
      const move1 = (m) => {
        if (!held && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
        if (!held) { held = true; cell.setPointerCapture(e.pointerId); cell.classList.add('pd-held'); }
        cell.style.translate = `${m.clientX - x0}px ${m.clientY - y0 + (sheet.room.scrollTop - top0)}px`;
        const b = sheet.room.getBoundingClientRect();
        if (m.clientY > b.bottom - 40) sheet.room.scrollTop += 12;
        if (m.clientY < b.top + 40) sheet.room.scrollTop -= 12;
        // Before the page whose middle lies behind the pointer, in the row that it is over.
        to = all.length - 1;
        for (const [k, c] of all.entries()) {
          if (c === cell) continue;
          const r = c.getBoundingClientRect();
          if (m.clientY < r.bottom && (m.clientX < r.left + r.width / 2 || m.clientY < r.top)) { to = k > i ? k - 1 : k; break; }
        }
        all.forEach((c, k) => c.classList.toggle('pd-before', c !== cell && k === (to >= i ? to + 1 : to)));
      }, top0 = sheet.room.scrollTop, up = (u) => {
        for (const [n, f] of [['pointermove', move1], ['pointerup', up], ['pointercancel', up]]) cell.removeEventListener(n, f);
        if (!held) return;
        cell.addEventListener('click', (c) => c.stopImmediatePropagation(), { capture: true, once: true });
        move(i, u.type === 'pointerup' ? to : i);
      };
      for (const [n, f] of [['pointermove', move1], ['pointerup', up], ['pointercancel', up]]) cell.addEventListener(n, f);
    });
  }
  function paging() {
    const o = state.order[state.at], fresh = state.order.length !== now.pages.length || state.order.some((x, i) => x.page !== i + 1 || x.turn), n = state.order.length;
    show([
      h('p', {}, 'Drag a page to its new place. With the keyboard, Ctrl and an arrow key moves it.'),
      h('h3', { class: 'dk-cap' }, `Page ${o.page}`),
      h('div', { class: 'pd-pair' }, off(keyed('up', button('Earlier', () => move(state.at, state.at - 1, false))), state.at === 0), off(keyed('down', button('Later', () => move(state.at, state.at + 1, false))), state.at === n - 1), keyed('left', button('Turn left', () => turnIt(-90))), keyed('right', button('Turn right', () => turnIt(90)))),
      off(keyed('out', button('Take it out', out)), n < 2),
      now.pages.length - n > 0 && h('p', { class: 'pd-small' }, `${plural(now.pages.length - n, 'page')} taken out.`),
      fresh && keyed('reset', button('Start over', () => { state = {}; pages(); aside(); }, 'quiet')),
    ], off(button('Use this order', async () => next(await work('Putting the pages in order…', () => ask('arrange', { list: state.order })), 'The pages are in your order.'), 'main'), !fresh));
  }

  // --- page numbers and a stamp -----------------------------------------------------------------------------------------
  function stamping() {
    Object.assign(state, { form: 'n', foot: 'bottom center', text: 'COPY', at: 'top right', color: 'red', dated: true, ...state });
    const set = (key) => (v) => (state[key] = v), tick = (key, label) => h('label', { class: 'dk-tick' }, h('input', { type: 'checkbox', checked: !!state[key], onchange: (e) => (state[key] = e.target.checked) }), h('span', {}, label));
    const corner = (v) => [['top left', 'Top left'], ['top center', 'Top middle'], ['top right', 'Top right'], ['bottom left', 'Bottom left'], ['bottom center', 'Bottom middle'], ['bottom right', 'Bottom right']].concat(v ? [['across', 'Across the page']] : []);
    show([
      h('h3', { class: 'dk-cap' }, 'Page numbers'),
      ui.field('How', ui.select('How', [['n', '1'], ['page n', 'Page 1'], ['n of m', '1 of 9'], ['page n of m', 'Page 1 of 9']], state.form, set('form'))), ui.field('Where', ui.select('Where', corner(), state.foot, set('foot'))), now.pages.length > 1 && tick('skip', 'Leave out the first page'),
      button('Add page numbers', async () => next(await work('Numbering the pages…', () => ask('numbers', { form: state.form, at: state.foot, skip: state.skip, from: 1 })), 'Every page has its number.')),
      h('h3', { class: 'dk-cap' }, 'A stamp'),
      ui.field('What it says', ui.input({ ...quiet, maxlength: 40, value: state.text, oninput: (e) => (state.text = e.target.value) })), ui.field('Where', ui.select('Where the stamp stands', corner(true), state.at, set('at'))),
      ui.field('Color', ui.select('Color', [['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['gray', 'Gray'], ['black', 'Black']], state.color, set('color'))), tick('dated', 'With today’s date'), now.pages.length > 1 && tick('first', 'Only on the first page'),
      button('Stamp it', async () => next(await work('Stamping…', () => ask('stamp', { text: state.text, at: state.at, color: state.color, date: state.dated, first: state.first })), 'Stamped.')),
    ]);
  }

  // --- scans, Word, size ------------------------------------------------------------------------------------------------
  async function sizes() {
    const got = await work('Making it smaller in three ways…', () => ask('sizes'));
    if (!got || tool !== 'more') return;
    state.sizes = got;
    if (got.sizes.at(-1) < got.was) { const best = got.sizes.findIndex((s) => s < got.was); peek = best; }
    head();
    pages();
    aside();
    side.querySelector('.dk-ways')?.scrollIntoView({ block: 'nearest' });
  }
  function helping() {
    const scan = now.scans.length, blind = now.scans.filter((s) => !s.words).length, z = state.sizes, WAYS = ['Hardly smaller, looks the same', 'Good on a screen and on paper', 'Smallest, for sending'];
    const block = (title, text, b) => h('div', { class: 'pd-block' }, h('h3', {}, title), h('p', {}, text), b);
    show([
      block('Lay scans straight', scan ? `${plural(scan, 'scanned page')}. I turn what lies crooked or on its side.` : 'There is no scanned page in it.', off(keyed('straight', button('Straighten', async () => { const g = await work('Laying the pages straight…', () => ask('straighten')); next(g, g && `${plural(g.straight, 'page')} laid straight.`); })), !scan)),
      block('Make scans searchable', blind ? `I read ${plural(blind, 'page')} and put the words behind the picture.` : scan ? 'The words in it can be searched already.' : 'Its words can be searched already.', off(keyed('words', button('Read the pages', async () => { const g = await work('Reading the pages…', () => ask('searchable')); next(g, g && `${plural(g.words, 'word')} can be searched now. A word that is hard to read may be wrong.`); })), !blind)),
      block('As a Word document', 'With its headings, tables and pictures. Lines and columns can differ a little.', keyed('word', button('Save as Word', async () => { const g = await work('Making the Word document…', () => ask('word')); if (g) page.say(`Saved as “${g.name}”.${g.scans ? ` ${plural(g.scans, 'page')} could not be read and ${g.scans === 1 ? 'is a picture' : 'are pictures'} there.` : ''}`, 'good'); }))),
      block('Make it smaller', z ? z.sizes.some((s) => s < z.was * 0.99) ? `Now it has ${size(z.was)}. Press one to see its pages.` : `It has ${size(z.was)}. It can’t get smaller without losing something.` : `It has ${size(now.size)}. Compare three sizes before you choose.`, z ? z.sizes.some((s) => s < z.was * 0.99) && h('div', { class: 'dk-ways', role: 'radiogroup', 'aria-label': 'Sizes' }, ...z.sizes.map((s, i) => { const less = s < z.was * 0.99; return h('label', { class: 'dk-way' }, keyed(`size${i}`, h('input', { type: 'radio', name: 'pd-size', checked: peek === i, disabled: !less, onchange: () => { peek = i; head(); pages(); aside(); } })), h('b', {}, less ? `${size(s)}, ${Math.round((1 - s / z.was) * 100)}% less` : 'Not smaller'), h('span', {}, WAYS[i])); })) : keyed('sizes', button('Compare sizes', sizes))),
    ], z && peek !== null ? button(`Use ${size(z.sizes[peek])}`, async () => { const i = peek; next(await work('Taking that size…', () => ask('size', { i })), `Now it has ${size(z.sizes[i])} instead of ${size(z.was)}.`); }, 'main') : null);
  }

  // --------------------------------------------------------------------------------------------------------------------------
  on((e) => {
    if (gone) return;
    if (e.progress && page.busy) page.tell(`${doing} ${e.progress}`);
    if (e.given) given();
  });
  function leave() {
    if (gone) return;
    gone = true;
    shut();
    eye?.disconnect();
    shown.clear();
    document.querySelector('dialog[open]')?.remove();
    el.replaceChildren();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  start();
  if (now.given) given();
  return leave;
}
