// "Check a spreadsheet": the sheet as a map with what I found glowing in it and lines to the cells that build on it, and
// beside it the findings, what the sheet does, where a number comes from, or one repair after another.
import { ICONS } from '../icons.js';
import { bubble, desk, door, paper, plural, price, short, shut } from './desk.js';

const ACCEPT = ['.xlsx', '.xlsm', '.csv', '.tsv'], SVG = 'http://www.w3.org/2000/svg';

export async function mount(el, { call, on, ui, ask: other, open, detail }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data) => call(name, { id, data });
  const page = desk(el, ui, { title: 'Check a spreadsheet', text: 'Mistakes that are easy to miss in formulas, sums and entries. The largest first.', steps: ['Choose the workbook', 'Look at what I found', 'Repair a copy'], stop: () => ask('stop') });
  let gone = false, state, report, told = new Map(), at = 0, sheetAt = 0, side = { kind: 'list' }, done = new Set(), skipped = new Set(), sheet, panel, tabs, foot, map = null, saved = false, marked = '';
  const work = async (label, fn) => { const got = await page.work(label, fn); return gone ? undefined : got; };
  const arrow = (label, d, fn) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, onclick: fn }, icon(d));
  const finding = (n) => report.findings.find((f) => f.id === n);

  // --- choosing -------------------------------------------------------------------------------------------------------
  const taken = (got) => {
    if (!got) return false;
    state = got;
    if (!state.report) { setup(); return false; }
    report = state.report;
    told = new Map(); done = new Set(); skipped = new Set(); saved = false; marked = '';
    side = { kind: 'list' };
    at = report.findings[0]?.id || 0;
    sheetAt = report.findings[0]?.n ?? Math.max(0, report.sheets.findIndex((s) => !s.hidden && !s.chart));
    return true;
  };
  async function read(label, name, wish) { if (taken(await work(label, () => ask(name)))) { await review(); if (wish) follow(wish); } }
  const drops = () => read('Opening the workbook…', 'given');
  function setup() {
    report = null;
    shut();
    detail?.(null);
    const drop = door(ui, 'doctor', { ask: other, done: drops, accept: ACCEPT, over: el, title: 'Drop a workbook here', text: 'Excel (.xlsx, .xlsm) or a list as CSV. It stays as it is; I only ever change a copy.', choose: 'Choose a workbook' });
    drop.classList.add('dk-wide');
    page.show({ at: 1 }, drop,
      state.excel && ui.card(ui.row({ mark: h('span', { class: 'mark' }, icon(...ICONS.doctor)), title: 'The one that is open in Excel', sub: 'With everything on the screen, also what is not saved yet.', acts: [button('Take that one', () => read('Taking the sheet from Excel…', 'live'))] })),
      note('I look through it on this PC. Nothing is sent, and it costs nothing.', 'safe'),
      ui.example({ art: h('div', { class: 'dk-mini dc-mini' }, ...[0, 0, 1, 0, 0, 0, 0, 2, 0].map((k) => h('i', { class: k === 1 ? 'see' : k === 2 ? 'off' : '' }))), title: 'Which mistakes hide in these orders?', text: 'A small shop, one quarter, five things that went wrong.', open: () => read('Opening the example…', 'sample') }));
  }

  // --- the page with everything --------------------------------------------------------------------------------------
  async function review() {
    const { findings, rest, canFix } = report, n = findings.length + rest, top = findings.find((f) => f.change?.words), file = state.file;
    const gist = !n ? 'I found none of the mistakes that I look for.' : `${n === 1 ? 'One thing' : `${n.toLocaleString('en-US')} things`} to look at.${top && top.level !== 'low' ? ` The first one makes ${top.change.words} of difference.` : ''}`;
    sheet = paper(ui, { title: '', label: 'The sheet as a map' });
    sheet.classList.add('dc-paper');
    panel = h('aside', { class: 'dk-side dc-side' });
    foot = h('div', { class: 'dk-foot' });
    tabs = h('div', { class: 'dc-tabs' });
    detail?.({ title: file?.name || 'The workbook', key: 'result', close: again, open: () => (report ? review() : setup()) });
    page.show({ at: 2, text: `${file.name}: ${[plural(report.counts.sheets, 'sheet'), plural(report.counts.formulas, 'formula'), plural(report.counts.cells, 'filled cell')].join(', ')}.`, act: button('Another workbook', again, 'quiet') },
      h('p', { class: 'dk-gist' }, gist), tabs, h('div', { class: 'dk-stage dc-stage' }, sheet, panel), foot,
      ui.fold('What I checked, and what I did not', h('ul', { class: 'dc-checked' }, ...report.checked.map((c) => h('li', {}, h('span', {}, c.name), h('b', {}, c.found ? String(c.found) : 'none found')))), ...report.not.map((t) => note(t, 'tip')), !canFix && note('I can check a list as text, but there is no place in it for marks. Save it as .xlsx to repair a copy.', 'tip')));
    draw();
    await show();
  }
  const again = async () => { state = await ask('reset'); setup(); };

  function draw() {
    const all = report.sheets.filter((s) => s.rows && !s.chart), name = (s) => `${short(s.name, 22)}${s.hidden ? ' (hidden)' : ''}${s.findings ? ` · ${s.findings}` : ''}`, go = (v) => { sheetAt = Number(v); show(true); };
    tabs.replaceChildren(all.length < 2 ? '' : all.length < 5 ? ui.seg('Which sheet', all.map((s) => [String(s.n), name(s)]), String(sheetAt), go) : ui.select('Which sheet', all.map((s) => [String(s.n), name(s)]), String(sheetAt), go));
    ({ list, step, story, why }[side.kind])();
    const count = done.size, open = report.findings.filter((f) => !done.has(f.id) && f.options.length).length;
    foot.replaceChildren(ui.acts({
      quiet: side.kind === 'story' ? null : button('Explain this sheet', () => tellStory()),
      other: [report.findings.length && state.cloud && !told.size && button('Say it in plain words', plainly)].filter(Boolean),
      main: count ? button(`Save the copy with ${plural(count, 'change')}`, save, 'flow') : report.canFix && open && side.kind !== 'step' ? button('Repair step by step', () => repair(), 'flow') : null,
    }));
  }
  const bar = (title, ...keys) => h('header', {}, h('h2', {}, title), ...keys);
  const back = () => arrow('Back to the findings', 'M14.5 6l-6 6 6 6', () => { side = { kind: 'list' }; draw(); show(); });
  const scroll = (label, ...rows) => h('div', { class: 'dk-scroll', role: 'region', 'aria-label': label, tabindex: '-1' }, ...rows);

  function list() {
    const { findings, rest } = report;
    panel.replaceChildren(bar(findings.length ? 'What I found' : 'Nothing found'), scroll('What I found', findings.length ? h('div', { role: 'list' }, ...findings.map((f) => h('div', { role: 'listitem' }, h('button', { class: `dk-item dc-item ${f.level}`, 'aria-current': f.id === at && 'true', 'data-id': f.id, onclick: () => pick(f.id) },
      h('b', {}, f.title), done.has(f.id) ? h('i', { class: 'dk-tag yours' }, 'In the copy') : f.change?.words ? h('i', { class: 'dk-tag' }, f.change.words) : '',
      h('small', {}, [report.sheets.length > 1 && f.sheet, f.where, f.label].filter(Boolean).join(' · ')), h('span', {}, f.what),
      (f.effect || f.hangs) && h('small', { class: 'dc-sub' }, [f.effect, f.hangs && `${f.hangs}.`].filter(Boolean).join(' ')), told.has(f.id) && h('span', { class: 'dk-told' }, told.get(f.id)))))) : note('Whether the numbers that were typed in are right, only you can tell.', 'tip'),
    rest ? note(`There are ${rest} more of the smaller kind. Repair these first, then check the copy again.`, 'tip') : ''));
  }
  async function pick(n) {
    at = n;
    sheetAt = finding(n).n;
    draw();
    await show();
    panel.querySelector(`[data-id="${n}"]`)?.focus({ preventScroll: true });
  }

  // --- the map ------------------------------------------------------------------------------------------------------------
  let asked = 0;
  async function show(plain) {
    const turn = ++asked, f = report.findings.length && !plain && side.kind !== 'why' && finding(at)?.n === sheetAt ? at : null;
    let got;
    try { got = await ask('map', { n: sheetAt, id: f }); } catch (e) { if (!gone) page.say(e.message, 'bad'); return; }
    if (gone || turn !== asked) return;
    map = got;
    if (plain) draw();
    table();
  }
  function table() {
    const by = new Map(map.cells.map((c) => [`${c.r}:${c.c}`, c])), cut = new Map(map.foldRows.map((f) => [f.after, f.count])), cutCol = new Map(map.foldCols.map((f) => [f.after, f.count])), lead = map.cols[0]?.c - 1 || 0;
    const wide = map.cols.length + 1 + map.foldCols.length;
    const gap = (n) => h('tr', { class: 'dc-gap' }, h('td', { colspan: wide }, `${plural(n, 'row')} left out here`)), slit = (tag, n) => (cutCol.has(n) ? h(tag, { class: 'dc-slit', title: tag === 'th' ? `${plural(cutCol.get(n), 'column')} left out here` : null }, tag === 'th' ? '…' : '') : '');
    const cell = (r, c) => {
      const x = by.get(`${r}:${c}`);
      if (!x) return h('td', {});
      const f = x.id && finding(x.id), kinds = ['dc-cell', x.num && 'num', x.f && 'calc', x.bad && 'bad', x.hidden && 'veiled', f && 'hit', f && x.id === map.focus && 'at', x.role, marked === `${map.n}:${r}:${c}` && 'here'].filter(Boolean).join(' '), place = map.cols.find((k) => k.c === c).name + r;
      const td = h('td', { class: kinds, tabindex: '-1', 'data-at': `${r}:${c}`, title: x.f ? short(x.f, 200) : null, 'aria-label': `${place}, ${x.t || 'empty'}${x.f ? ', calculated' : ''}${f ? `, ${f.title}` : x.role === 'after' ? ', builds on the finding' : ''}`, onclick: () => about(x, td, place) }, x.t);
      return td;
    };
    const rows = [];
    if (cut.has(0)) rows.push(gap(cut.get(0)));
    for (const { r, hidden } of map.rows) {
      rows.push(h('tr', { class: hidden ? 'veiled' : null }, h('th', { scope: 'row' }, String(r)), slit('td', lead && 0), ...map.cols.flatMap(({ c }) => [cell(r, c), slit('td', c)])));
      if (cut.has(r)) rows.push(gap(cut.get(r)));
    }
    const lines = document.createElementNS(SVG, 'svg'), grid = h('table', { class: 'dc-map' }, h('thead', {}, h('tr', {}, h('th', {}), slit('th', lead && 0), ...map.cols.flatMap(({ c, name, hidden }) => [h('th', { scope: 'col', class: hidden ? 'veiled' : null }, name), slit('th', c)]))), h('tbody', {}, ...rows));
    lines.setAttribute('class', 'dc-lines');
    lines.setAttribute('aria-hidden', 'true');
    const f = map.focus && finding(map.focus);
    sheet.head(`${map.name}${map.hidden ? ' (hidden)' : ''}`, f ? `${f.title}, ${f.where}` : 'Click a number to see where it comes from.', report.findings.length > 1 ? [arrow('Previous finding', 'M14.5 6l-6 6 6 6', () => hop(-1)), arrow('Next finding', 'M9.5 6l6 6-6 6', () => hop(1))] : []);
    sheet.leaf.className = 'dc-leaf';
    sheet.put(grid, lines);
    sheet.querySelector('.dc-else')?.remove();
    if (map.other.length) sheet.append(h('p', { class: 'dc-else' }, h('b', {}, 'On other sheets: '), ...map.other.map((o, i) => [i ? ', ' : '', `${o.name || o.at} (${o.sheet}!${o.at}) ${o.value}`]).flat()));
    const first = grid.querySelector('.at') || grid.querySelector('.here') || grid.querySelector('.dc-cell');
    if (first) first.tabIndex = 0;
    grid.addEventListener('keydown', walk);
    sheet.room.scrollLeft = 0;
    const seen = grid.querySelector('.here') || grid.querySelector('.at');
    if (seen) sheet.see(seen, false), sheet.room.scrollLeft = Math.max(0, seen.offsetLeft + seen.offsetWidth + 24 - sheet.room.clientWidth);
    square(grid);
    connect(grid, lines);
    watch.disconnect();
    watch.observe(grid);
  }
  /** Rows and columns stop at an edge, so that no number stands half under the letters or the row numbers. */
  function square(grid) {
    const { room } = sheet, head = grid.tHead.offsetHeight, side = grid.querySelector('tbody th')?.offsetWidth || 0;
    const stop = (now, most, all) => all.find((v) => v >= now - 1 && v <= most) ?? all.filter((v) => v <= most).at(-1) ?? 0;
    if (room.scrollTop) room.scrollTop = stop(room.scrollTop, room.scrollHeight - room.clientHeight, [...grid.tBodies[0].rows].map((r) => r.offsetTop - head));
    if (room.scrollLeft) room.scrollLeft = stop(room.scrollLeft, room.scrollWidth - room.clientWidth, [...grid.tHead.rows[0].cells].slice(1).map((c) => c.offsetLeft - side));
  }
  const watch = new ResizeObserver(() => { const g = sheet?.leaf.querySelector('.dc-map'), l = sheet?.leaf.querySelector('.dc-lines'); if (g && l) connect(g, l); });
  /** Soft lines from a finding to the formulas that read it. */
  function connect(grid, lines) {
    const box = grid.getBoundingClientRect(), spot = ([r, c]) => { const t = grid.querySelector(`[data-at="${r}:${c}"]`)?.getBoundingClientRect(); return t && { x: t.left - box.left, y: t.top - box.top, w: t.width, h: t.height }; };
    lines.setAttribute('width', grid.offsetWidth);
    lines.setAttribute('height', grid.offsetHeight);
    lines.replaceChildren(...(map.lines || []).flatMap(([a, b]) => {
      const p = spot(a), q = spot(b);
      if (!p || !q) return [];
      const down = Math.abs(q.y - p.y) > p.h * 0.6, x1 = p.x + (down ? p.w - 4 : q.x > p.x ? p.w : 0), y1 = p.y + (down ? (q.y > p.y ? p.h : 0) : p.h / 2), x2 = q.x + (down ? q.w - 4 : q.x > p.x ? 0 : q.w), y2 = q.y + (down ? (q.y > p.y ? 0 : q.h) : q.h / 2), bend = Math.min(60, Math.abs(y2 - y1) / 2 + 8);
      const line = document.createElementNS(SVG, 'path'), dot = document.createElementNS(SVG, 'circle');
      line.setAttribute('d', down ? `M${x1} ${y1}C${x1} ${y1 + Math.sign(y2 - y1) * bend} ${x2} ${y2 - Math.sign(y2 - y1) * bend} ${x2} ${y2}` : `M${x1} ${y1 - 7}C${x1 + (x2 - x1) * 0.3} ${y1 - 22} ${x1 + (x2 - x1) * 0.7} ${y2 - 22} ${x2} ${y2 - 7}`);
      dot.setAttribute('cx', x2); dot.setAttribute('cy', down ? y2 : y2 - 7); dot.setAttribute('r', 2.2);
      return [line, dot];
    }));
  }
  function walk(e) {
    const td = e.target.closest?.('.dc-cell');
    if (!td) return;
    if (['Enter', ' '].includes(e.key)) { e.preventDefault(); td.click(); return; }
    const way = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
    if (!way) return;
    e.preventDefault();
    let line = td.parentElement, i = [...line.children].indexOf(td), to = null;
    for (let k = 0; k < 80 && line && !to?.matches?.('.dc-cell'); k++) { if (way[0]) line = way[0] > 0 ? line.nextElementSibling : line.previousElementSibling; else i += way[1]; to = line?.children[i]; if (way[1] && !to) break; }
    if (!to?.matches('.dc-cell')) return;
    td.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
  }
  function hop(d) {
    const all = report.findings, i = all.findIndex((f) => f.id === at), next = all[(i + d + all.length) % all.length];
    side.kind === 'step' ? repair(next.id) : pick(next.id);
  }
  /** The card at a cell. */
  function about(x, td, place) {
    const f = x.id && finding(x.id), keys = [f && button('Show the finding', () => { close(); side = { kind: 'list' }; pick(x.id); }), x.num && button('Why this number?', () => { close(); reason({ n: map.n, at: place }); }, f ? '' : 'main')].filter(Boolean);
    const close = bubble(ui, td, place, h('header', {}, h('b', {}, `${place}${x.f ? ', calculated' : x.num ? ', typed in' : ''}`)), h('p', {}, x.t || 'Empty'), x.f && h('p', { class: 'dc-code' }, x.f), f && h('p', { class: 'dk-small' }, f.what), keys.length ? h('div', { class: 'dk-choice' }, ...keys) : null);
  }

  // --- what it does, and why a number is what it is ------------------------------------------------------------------------
  async function tellStory(aloud) {
    const got = await work('Going through the sheet…', () => ask('explain', { aloud }));
    if (!got) return;
    side = { kind: 'story', got };
    draw();
    panel.scrollIntoView({ block: 'nearest' });
  }
  function story() {
    const part = (title, p) => [h('h3', { class: 'dk-cap' }, title), h('p', { class: 'dc-words' }, p.words), ...p.cells.map((c) => h('div', { class: 'dc-pair' }, h('span', {}, c.name), h('b', {}, c.value || c.where)))];
    const { sheets, main } = side.got, here = sheets.find((s) => s.n === sheetAt) || sheets.find((s) => s.n === main) || sheets[0];
    panel.replaceChildren(bar('What this sheet does', back()), scroll('What this sheet does', ...(here ? [report.sheets.length > 1 && h('p', { class: 'dc-words' }, h('b', {}, here.name)), ...part('What goes in', here.in), ...part('What is calculated', here.calc), ...part('What comes out', here.out)] : [note('This sheet is empty.')])));
  }
  async function reason(what) {
    const got = await work('Following the number back…', () => ask('why', what));
    if (!got) return;
    side = { kind: 'why', got };
    marked = '';
    await mark(got.tree);
    draw();
    panel.scrollIntoView({ block: 'nearest' });
  }
  async function mark(t) { marked = `${t.n}:${t.r}:${t.c}`; sheetAt = t.n; await show(); }
  function why() {
    const { got } = side;
    const branch = (t, deep) => h('li', {}, h('button', { class: 'dk-item dc-way', disabled: !t.at, onclick: () => mark(t) }, h('b', {}, t.name), h('i', { class: 'dk-tag' }, `${t.minus ? 'less ' : ''}${t.value}`),
      h('small', {}, [t.at && `${t.n === got.n ? '' : `${t.sheet} · `}${t.at}`, t.typed ? 'typed in' : t.how, t.share !== undefined && `${t.share}%`, t.hidden && 'hidden'].filter(Boolean).join(' · ')), t.finding && h('small', { class: 'dc-flag' }, t.finding.title), t.share !== undefined && h('i', { class: 'dc-part', style: `--part:${t.share}%`, 'aria-hidden': 'true' })),
    t.from?.length && h('ul', {}, ...t.from.map((x) => branch(x, deep + 1)), t.rest && h('li', { class: 'dc-rest' }, `and ${t.rest.n} more${t.rest.value ? `, ${t.rest.value} together` : ''}`)));
    panel.replaceChildren(bar(`Why ${got.at} is what it is`, back()), scroll('Where the number comes from', h('p', { class: 'dc-words' }, got.words), h('ul', { class: 'dc-tree' }, branch(got.tree, 0)),
      ...got.found.slice(0, 3).map((f) => button(`Look at ${f.at}: ${f.title}`, () => { side = { kind: 'list' }; marked = ''; pick(f.id); }, 'quiet dk-more'))));
  }

  // --- repairing a copy, one after another -----------------------------------------------------------------------------------
  async function repair(n, option, own) {
    const open = report.findings.filter((f) => !done.has(f.id) && !skipped.has(f.id));
    const next = n || (open.find((f) => f.options.length) || open[0])?.id;
    if (!report.canFix) return page.say('I can only repair a copy of an Excel workbook. Save this list as .xlsx first.', 'bad');
    if (!next) { side = { kind: 'list' }; draw(); return page.say(done.size ? `That was the last one. ${plural(done.size, 'change')} ${done.size === 1 ? 'is' : 'are'} ready for the copy.` : 'There is nothing that I could repair for you.', done.size ? 'good' : 'bad'); }
    const got = await work('Working out before and after…', () => ask('step', { id: next, option, own }));
    if (!got) return;
    at = next;
    marked = '';
    sheetAt = got.finding.n;
    side = { kind: 'step', got, own };
    draw();
    await show();
    panel.scrollIntoView({ block: 'nearest' });
    panel.querySelector('.dc-do .btn')?.focus({ preventScroll: true });
  }
  function step() {
    const { got, own } = side, f = got.finding, i = report.findings.findIndex((x) => x.id === f.id) + 1, changed = got.totals.filter((t) => !t.same), same = got.totals.filter((t) => t.same);
    const box = ui.input({ value: own?.v || '', placeholder: `A value or a formula for ${f.where.split(/[:,]/)[0]}`, 'aria-label': 'Your own value', onkeydown: (e) => e.key === 'Enter' && box.value.trim() && repair(f.id, null, { v: box.value }) });
    const line = (t) => h('tr', { class: t.same ? 'same' : null }, h('th', { scope: 'row' }, t.name, h('small', {}, t.at)), h('td', {}, t.before), h('td', {}, t.same ? 'the same' : t.after));
    panel.replaceChildren(bar(`Finding ${i} of ${report.findings.length}`, back()), scroll('One repair',
      h('h3', { class: 'dc-title' }, f.title), h('p', { class: 'dc-words' }, f.what), told.has(f.id) && h('p', { class: 'dc-words dk-told' }, told.get(f.id)),
      got.options.length > 1 || (got.options.length && own) ? h('div', { class: 'dk-ways' }, ...got.options.map((o) => h('label', { class: 'dk-way dc-choice' }, h('input', { type: 'radio', name: 'fix', checked: !own && o.id === got.option, onchange: () => repair(f.id, o.id) }), h('b', {}, o.label)))) : got.options.length ? h('p', { class: 'dc-words' }, h('b', {}, `${got.options[0].label}.`)) : h('p', { class: 'dc-words' }, f.why || 'This one needs your own value.'),
      got.cells.length ? h('div', { class: 'dc-cells' }, ...got.cells.slice(0, 4).map((c) => h('div', {}, h('small', {}, c.at), h('del', {}, c.before), h('ins', {}, c.after))), got.cells.length + got.rest > 4 && h('small', {}, `and ${plural(got.cells.length + got.rest - 4, 'cell')} more in the same way`)) : '',
      got.totals.length ? h('table', { class: 'dc-totals' }, h('thead', {}, h('tr', {}, h('th', {}, 'Totals'), h('th', {}, 'Before'), h('th', {}, 'After'))), h('tbody', {}, ...changed.map(line), ...same.slice(0, changed.length ? 2 : 4).map(line))) : '',
      got.unknown ? note(`I can’t work out ${plural(got.unknown, 'result')} myself. Excel does that when you open the copy.`, 'tip') : '', got.clash && note('Another change already touches this cell. Save the copy first, then check the copy again.', 'tip'),
      !/[:,]/.test(f.where) && f.kind !== 'hidden' && h('details', { class: 'k-fold', open: !got.options.length || !!own }, h('summary', {}, h('span', {}, 'My own value')), h('div', { class: 'dc-own' }, box, button('Try it', () => box.value.trim() && repair(f.id, null, { v: box.value }))),
        got.readings && h('div', { class: 'dk-ways', role: 'radiogroup', 'aria-label': 'What you mean' }, ...got.readings.map((r, as) => h('label', { class: 'dk-way dc-choice' }, h('input', { type: 'radio', name: 'reading', checked: as === got.as, onchange: () => repair(f.id, null, { v: own.v, as }) }), h('b', {}, r)))))),
    h('div', { class: 'dc-do' }, done.has(f.id) ? button('Take it back', async () => { if (await work('Taking it back…', () => ask('undo', { id: f.id }))) { done.delete(f.id); draw(); } }) : (got.option && !got.clash) && button('Put it in the copy', () => accept(f, got.option, own), 'main'), button('Skip', () => { skipped.add(f.id); repair(); })));
  }
  async function accept(f, option, own) {
    const got = await work('Changing the copy…', () => ask('accept', { id: f.id, option, own }));
    if (!got) return;
    done.add(f.id);
    saved = false;
    repair();
  }
  async function save() {
    shut();
    const got = await work('Writing the copy and reading it again…', () => ask('save'));
    if (!got) return;
    saved = true;
    side = { kind: 'list' };
    draw();
    page.say(`Saved as ${got.name}. ${plural(got.cells, 'changed cell')} ${got.cells === 1 ? 'is' : 'are'} yellow, and the sheet “${got.title}” lists what was there before.${got.left ? ` ${plural(got.left, 'finding')} ${got.left === 1 ? 'is' : 'are'} still open.` : ''}`, 'good');
    ui.toast('The copy is ready.', ['Show it', () => ask('show').catch(() => {})]);
  }

  async function plainly() {
    shut();
    const got = await work('Getting the cells ready…', () => ask('preview', {}));
    if (!got) return;
    ui.dialog({ title: 'Say it in plain words?', wide: true, text: `For ${got.items.length === 1 ? 'this finding' : `these ${got.items.length} findings`} the headings and the cells right around go to OpenAI, not the rest of the sheet and not the file’s name. It costs a cent or two.`,
      body: h('div', { class: 'dk-scroll' }, got.held?.length ? ui.note(`Not sent: what stands under ${got.held.map((x) => `“${x.name}” (${x.why})`).join(', ')}. Only ${got.held.length === 1 ? 'that heading goes' : 'those headings go'} along.`, 'safe') : null, ...got.items.map((x) => h('div', { class: 'dk-item' }, h('b', {}, `${x.sheet}, ${x.cells}`), h('span', {}, x.finding), h('span', {}, x.around.map(([a, v]) => `${a}: ${v}`).join('  ·  '))))),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Send and explain', async () => {
        close();
        const back1 = await work('Asking for plain words…', () => ask('plain', {}));
        if (!back1) return;
        told = new Map(back1.lines.map((l) => [l.id, l.text]));
        draw();
        page.say(`Each sentence stands with its finding. That cost ${price(back1.cost)}.`, 'good');
      }, 'main') }) });
  }

  // --- what was said ------------------------------------------------------------------------------------------------------------
  function follow(w) {
    if (w.action === 'explain') tellStory(w.aloud);
    else if (w.action === 'why') reason({ words: w.what, aloud: w.aloud });
    else if (w.action === 'fix') repair();
    else if (w.action === 'next') hop(1);
    else if (w.action === 'skip' && side.kind === 'step') { skipped.add(at); repair(); } else if (w.action === 'save' && done.size) save();
  }
  /** Something was asked for before a workbook was there. */
  async function begin() {
    if (!state.wish) return false;
    const w = state.wish;
    if (w.live) await read('Taking the sheet from Excel…', 'live');
    const got = await ask('wish', { done: !!report && w.action === 'check' }).catch(() => null);
    if (report && got) follow(got);
    return w.live;
  }
  on(async (event) => {
    if (gone) return;
    if (event.expired) {
      shut();
      report = null;
      return void page.show({ text: '' }, ui.empty('Your account was changed', 'Open this page again to go on.', { mark: icon(...ICONS.doctor) }));
    }
    if (event.progress) page.tell(event.progress);
    if (page.busy || document.querySelector('dialog[open]')) return;
    if (event.wish) { state = await ask('view'); begin(); } else if (event.intent && report) follow({ ...event.intent, aloud: true });
  });
  const leave = () => {
    if (gone) return;
    gone = true;
    watch.disconnect();
    shut();
    document.querySelector('dialog[open]')?.remove(); // nothing private stays on the screen
    el.replaceChildren();
    call('leave', id).catch(() => {});
  };
  try {
    state = await ask('view');
    setup();
    if (state.given) drops();
    else if (state.wish) begin();
    else if (open === 'sample') read('Opening the example…', 'sample');
  } catch (e) { leave(); throw e; }
  return leave;
}
