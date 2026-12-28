// "Table from a website": one entry of the page and the columns that he suggests, then the table while it fills, what he
// noticed, what is new since last time, and the lists that are kept. The work is done in main/parts/webtable.js.
import { ICONS } from '../icons.js';

const many = (n, one) => `${n.toLocaleString('en-US')} ${n === 1 ? one : one.endsWith('y') ? one.slice(0, -1) + 'ies' : one + 's'}`;
const cents = (usd) => (usd < 0.01 ? 'less than 1 cent' : `about ${Math.round(usd * 100)} ${Math.round(usd * 100) === 1 ? 'cent' : 'cents'}`);
const KINDS = { new: 'New', changed: 'Changed', gone: 'Gone' };
const PLANS = [['Every Monday morning', 'every Monday at 9 am'], ['Every morning', 'every day at 8 am'], ['Once, next Monday', 'next Monday at 9 am'], ['Every first of the month', 'every month on the 1st at 9 am']];
const web = (s) => /^https?:\/\//.test(s);
/** An address, short enough for a cell. */
const brief = (s) => { try { const u = new URL(s); return (u.pathname.split('/').filter(Boolean).at(-1) || u.hostname.replace(/^www\./, '')) + u.search; } catch { return s; } };
const days = (at) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

export async function mount(el, { call, on, ui }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data = {}) => call(name, { id, data });
  let state = await ask('view'), rows = state.rows || [], gone = state.gone || [], left = false, only = '', url = '', table = null, going = null;
  const line = h('div', { class: 'wt-line', role: 'status' }), front = h('div', { class: 'wt-now' }), below = h('div', { class: 'wt-below' });
  el.classList.add('wt');

  const say = (text, tone = 'good') => line.replaceChildren(text ? note(text, tone) : '');
  function take(next) {
    if (left || !next) return;
    state = next;
    if (next.rows) rows = next.rows, gone = next.gone || [];
    draw();
    if (next.said) say(next.said), ui.tell(next.said);
  }
  async function work(name, data, press) {
    // What was asked for is often on the page before its answer is back. A column pressed in that moment waits its turn, and
    // what ends or holds a job never waits. Anything else pressed twice counts once.
    const now = ['clear', 'stop', 'pause'].includes(name), before = now ? null : going;
    if (before && (before.name === name ? name !== 'change' : !['change', 'start'].includes(name))) return;
    const turn = (async () => {
      await before;
      if (left) return;
      say('');
      try { take(await (press ? ui.busy(press, () => ask(name, data)) : ask(name, data))); } catch (e) { if (!left) say(e.message, 'bad'), ui.tell(e.message, true); }
    })();
    if (now) return turn;
    going = Object.assign(turn, { name });
    await turn;
    if (going === turn) going = null;
  }
  const open = (to) => ask('open', { url: to }).catch((e) => say(e.message, 'bad'));

  // --- a new page ------------------------------------------------------------------------------------------------
  function begin(small) {
    const box = ui.input({ value: url, type: 'url', inputMode: 'url', maxLength: 2000, spellcheck: 'false', placeholder: 'www.example.com/shops', oninput: (e) => { url = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') go.click(); } });
    const go = button('Look at the page', () => (box.value.trim() ? work('begin', { url: box.value }, go).then(() => { url = ''; }) : field.wrong('Paste the address of a page with a list on it.')), small ? '' : 'flow'), here = button('Use the page I have open', () => work('begin', {}, here), small ? 'quiet' : ''), field = ui.field(small ? 'Another page' : 'The page with the list', box, small ? '' : 'A shop, a club directory, results, job offers, a timetable: any page on which one entry follows the other.');
    return h('div', { class: 'wt-begin' }, field, ui.acts({ other: [here], main: go }));
  }

  // --- the columns ---------------------------------------------------------------------------------------------------
  function columns(now) {
    const list = h('ul', { class: 'wt-columns', 'aria-label': 'Columns' }, ...now.columns.map((c) => {
      const box = ui.input({ value: c.name, maxLength: 40, 'aria-label': `Name of the column ${c.name}`, onkeydown: (e) => e.key === 'Enter' && e.target.blur(), onchange: (e) => (e.target.value.trim() ? work('change', { act: 'rename', name: c.name, to: e.target.value }) : (e.target.value = c.name)) });
      const what = c.link && web(c.sample) ? 'The link to the entry' : c.sample || (c.detail ? '' : 'Empty in the first entry');
      return h('li', {}, h('div', {}, box, h('small', { dir: 'auto' }, c.detail ? `On the entry’s own page: ${what}` : c.fill < 0.95 ? `${what} · in ${Math.round(c.fill * 100)}% of them` : what)),
        now.columns.length > 1 && h('button', { class: 'icon-btn', 'aria-label': `Leave out ${c.name}`, title: 'Leave out', onclick: () => work('change', { act: 'drop', name: c.name }) }, icon('M7 7l10 10', 'M17 7L7 17')));
    }));
    const extra = now.extra.length > 0 && h('div', { class: 'wt-extra' }, h('h3', {}, 'Also on the page'), h('div', { class: 'wt-chips', role: 'group', 'aria-label': 'Add a column' }, ...now.extra.map((c) => h('button', { class: 'wt-chip', title: c.sample, 'aria-label': `Add ${c.name}${c.detail ? ', from the page of each entry' : ''}`, onclick: () => work('change', { act: 'add', name: c.id }) }, icon('M12 6v12', 'M6 12h12'), h('span', {}, c.name), c.detail && h('small', {}, 'opens each entry')))));
    const total = now.claim?.n > now.count ? `${many(now.count, 'entry')} on this page, ${now.claim.n.toLocaleString('en-US')} in all` : many(now.count, 'entry');
    const go = button('Collect them', () => work('start', {}, go), 'flow');
    return h('section', { class: 'card wt-choose', 'aria-label': 'Columns of the table' },
      title(now, `${total} · ${now.host}`),
      h('div', { class: 'wt-pair' },
        h('figure', { class: `wt-shot${now.picture ? '' : ' wt-none'}` }, now.picture ? h('img', { src: now.picture, alt: 'The page, with the first entry outlined' }) : icon(...ICONS.webtable), h('figcaption', {}, 'This is one entry')),
        h('div', { class: 'wt-cols' }, h('h3', {}, 'Columns'), list, extra)),
      now.terms && note(now.terms.read ? 'Its robots file and its terms allow it.' : 'Its robots file allows it. I could not find or read its terms, so have a look at them yourself.', now.terms.read ? 'safe' : 'tip'),
      now.claim?.n > now.most && note(`I take ${now.most.toLocaleString('en-US')} entries at most.`, 'tip'),
      ui.acts({ away: button('Never mind', () => work('clear'), 'quiet'), quiet: h('span', { class: 'wt-time' }, `${now.time[0].toUpperCase()}${now.time.slice(1)}${now.cost > 0 ? ` · ${cents(now.cost)} so far` : ''}`), other: [now.lists > 1 && button('Another list', () => work('change', { act: 'other' }))].filter(Boolean), main: go }));
  }
  const title = (now, sub, act) => h('header', { class: 'wt-title' }, h('div', {}, h('h2', { dir: 'auto' }, now.title || now.host), h('p', {}, sub)), act);

  // --- while it runs, and what came of it ------------------------------------------------------------------------------
  function running(now) {
    const held = now.phase === 'paused', all = Math.min(now.most, now.claim?.n || 0);
    const bar = all ? ui.meter('How much is there already', Math.min(1, now.total / all)) : null;
    return h('section', { class: 'card wt-run', 'aria-label': 'Collecting' },
      title(now, h('span', { class: 'wt-step' }, held ? 'Paused' : now.step || 'Starting')), bar,
      now.question && note(`${now.question} I am asking you beside the dot.`, 'wait'),
      ui.acts({ away: button('Stop', () => work('stop'), 'quiet danger'), main: now.phase !== 'asking' && button(held ? 'Carry on' : 'Pause', () => work('pause', { on: !held })) || undefined }));
  }
  function done(now) {
    const { diff } = now, sum = [many(now.total, 'entry'), now.host, now.stopped ? 'not complete' : ''].filter(Boolean).join(' · ');
    const excel = button(now.file ? 'Save for Excel again' : 'Open in Excel', () => work('take', { as: 'xlsx' }, excel), 'flow'), sheets = button('Google Sheets', () => work('take', { as: 'sheets' }, sheets)), csv = button('CSV file', () => work('take', { as: 'csv' }, csv));
    return h('section', { class: 'card wt-done', 'aria-label': 'The finished table' }, title(now, sum),
      diff && h('div', { class: 'wt-news' }, ...[['new', diff.fresh], ['changed', diff.changed], ['gone', diff.gone]].map(([k, n]) => h('button', { class: 'wt-new', 'data-kind': k, 'aria-pressed': String(only === k), disabled: !n, onclick: () => { only = only === k ? '' : k; draw(); } }, h('b', {}, n === null ? '?' : n.toLocaleString('en-US')), h('span', {}, KINDS[k])))),
      diff && diff.gone === null && note('I can’t say what is gone, since one of the two rounds was not complete.', 'tip'),
      ...now.report.map((r) => note(r.text, { good: 'good', odd: 'bad' }[r.kind] || 'tip')),
      ui.acts({ away: button('Close', () => work('clear'), 'quiet'), other: [csv, sheets], main: excel }));
  }
  function refused(now) {
    const offers = now.offers.length > 0 && h('div', { class: 'wt-offers' }, h('h3', {}, 'What the site offers instead'), ...now.offers.map((o) => h('button', { class: 'wt-offer', onclick: () => open(o.url) }, icon(...ICONS.globe), h('span', {}, o.name), h('small', {}, new URL(o.url).hostname))));
    return h('section', { class: 'card wt-refused', 'aria-label': 'Not collected' }, title(now, 'Nothing was collected'), note(now.why, 'wait'), offers, ui.acts({ main: button('All right', () => work('clear')) }));
  }

  // --- the table itself ---------------------------------------------------------------------------------------------------
  const cell = (text, name) => h('td', { 'data-name': name, 'data-short': text && text.length < 26 ? '' : null, dir: 'auto' }, web(text) ? h('button', { class: 'inline-link', type: 'button', title: text, onclick: () => open(text) }, brief(text)) : text || h('span', { class: 'wt-empty', 'aria-label': 'empty' }, '–'));
  function drawn(r) {
    const old = new Map((r.was || []).map((w) => [w.name, w.was]));
    return h('tr', { 'data-kind': r.kind || null }, state.now.diff ? h('td', { class: 'wt-kind' }, r.kind && h('span', {}, KINDS[r.kind])) : null,
      ...state.now.columns.map((c, i) => { const td = cell(r.cells[i], c.name); if (old.has(c.name)) td.append(h('del', { title: 'Last time' }, old.get(c.name) || 'empty')); return td; }),
      h('td', { class: 'wt-from' }, r.from && h('button', { class: 'inline-link', type: 'button', title: r.from, onclick: () => open(r.from) }, brief(r.from))), h('td', { class: 'wt-from' }, r.at ? days(r.at) : ''));
  }
  function grid(now) {
    if (!rows.length && !gone.length) return null;
    const shown = only === 'gone' ? gone.map((cells) => ({ cells, kind: 'gone' })) : only ? rows.filter((r) => r.kind === only) : rows;
    const body = h('tbody', {}, ...shown.map(drawn)), head = [now.diff && '', ...now.columns.map((c) => c.name), 'Source', 'Read on'].filter((x) => x !== undefined && x !== null && x !== false);
    const box = h('div', { class: 'wt-grid', tabindex: '0', role: 'region', 'aria-label': `The table, ${many(shown.length, 'row')}` }, h('table', {}, h('thead', {}, h('tr', {}, ...head.map((n) => h('th', { scope: 'col' }, n || h('span', { class: 'sr' }, 'What is new'))))), body));
    return { box, body, width: head.join('|') };
  }

  // --- what is kept --------------------------------------------------------------------------------------------------------
  function saved() {
    if (!state.saved.length) return null;
    const list = h('div', { class: 'card' }, ...state.saved.map((l) => {
      const again = button('Get it again', () => work('again', { id: l.id }, again)), plan = state.tasks && button('Plan', () => ui.menu(plan, PLANS.map(([text, when]) => ({ text, run: () => work('plan', { id: l.id, when }) }))), 'quiet');
      if (plan) plan.setAttribute('aria-label', `Plan ${l.name}`);
      const line_ = ui.row({ mark: icon(...ICONS.webtable), title: l.name, sub: `${l.host} · ${many(l.count, 'entry')}${l.full ? '' : ', not complete'} · ${ui.ago(l.at)}`, acts: [plan, again, h('button', { class: 'icon-btn', 'aria-label': `Delete ${l.name}`, title: 'Delete', onclick: async () => {
        const next = await ask('forget', { id: l.id }).catch((e) => void say(e.message, 'bad'));
        if (!next) return;
        state = next; // what is told of it next is no news then, and the way back stays
        ui.undone(line_, `Deleted: ${l.name}`, async () => take(await ask('restore')));
      } }, icon(...ICONS.bin))].filter(Boolean) });
      return line_;
    }));
    return ui.section('Saved lists', { text: 'Get one again, and I mark what is new, changed or gone since the last time.' }, list);
  }
  const rules = () => ui.notes('How I go about it', [
    [icon(...ICONS.shield), 'I ask the site first', 'I read its robots file and its terms, and leave it alone when they say no. I don’t go round a login, a paywall or a check for robots.'],
    [icon(...ICONS.clock), 'I take my time', `A few seconds between two pages, and ${state.now?.most?.toLocaleString('en-US') || '2,000'} entries at most.`],
    [icon(...ICONS.person || ICONS.lock), 'No private people', 'I don’t collect people, their profiles, addresses or photos.'],
    state.cloud && [icon(...ICONS.cloud), 'What goes to OpenAI', 'Once for each new list: the names of the columns and a few examples. The rows stay on this PC.'],
  ]);

  function draw() {
    const { now } = state, was = document.activeElement?.closest('.wt') && (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent), typed = document.activeElement?.matches('.wt input') && document.activeElement.value, scroll = table?.box.scrollTop || 0, side = table?.box.scrollLeft || 0;
    if (!now?.diff) only = '';
    const phase = now?.phase || '', part = !now ? begin(false) : phase === 'looking' ? h('section', { class: 'card wt-run', 'aria-label': 'Looking' }, title(now, h('span', { class: 'wt-step' }, now.step)), h('div', { class: 'wt-wait' }, ui.bones(3)), ui.acts({ away: button('Stop', () => work('clear'), 'quiet danger') })) : phase === 'columns' ? columns(now) : phase === 'refused' ? refused(now) : phase === 'done' ? done(now) : running(now);
    table = now && !['looking', 'columns', 'refused'].includes(phase) ? grid(now) : null;
    front.replaceChildren(part, table?.box || '');
    if (table) table.box.scrollTop = scroll, table.box.scrollLeft = side;
    below.replaceChildren(...[now && ['done', 'refused'].includes(phase) && begin(true), saved(), !now && rules(), !now && note('It also works by voice: open a page and say “Turn this website into a table”. Then “add the phone number”, “drop the price” or “start”.', 'tip')].filter(Boolean));
    if (!was || el.contains(document.activeElement)) return;
    const same = [...el.querySelectorAll('button, input, .wt-grid')].find((b) => (b.getAttribute('aria-label') || b.textContent) === was);
    if (typed && same?.matches('input')) same.value = typed; // half a word that is being written stays
    same?.focus({ preventScroll: true });
  }
  /** Rows that come in are put below the others; nothing that one is reading moves. */
  function grow(next) {
    const same = state.now?.phase === next.now?.phase && table && next.now?.columns.length === state.now.columns.length && !next.now.question;
    state = { ...next, rows, gone };
    rows.push(...next.more.slice(Math.max(0, rows.length - next.from)));
    for (const [i, r] of next.edit) rows[i] = r;
    if (!same) return draw();
    front.querySelector('.wt-step').textContent = next.now.phase === 'paused' ? 'Paused' : next.now.step;
    const all = Math.min(next.now.most, next.now.claim?.n || 0), bar = front.querySelector('.fill');
    if (bar && all) bar.set(Math.min(1, next.now.total / all));
    table.body.append(...next.more.map(drawn));
    for (const [i, r] of next.edit) table.body.children[i]?.replaceWith(drawn(r));
    table.box.setAttribute('aria-label', `The table, ${many(rows.length, 'row')}`);
  }
  on((event) => {
    if (left || !event) return;
    if (event.more) return grow(event);
    // Told twice, as the answer to a press and as news: nothing is drawn anew under somebody's hands.
    if (event.rows && JSON.stringify([event.now, event.saved, event.rows.length]) !== JSON.stringify([state.now, state.saved, rows.length])) state = event, rows = event.rows, gone = event.gone || [], draw();
  });
  el.append(ui.head('Table from a website', 'A list on a page becomes a table. I find the entries, you choose the columns, and I collect them calmly in my own browser.'), line, front, below);
  draw();
  return () => { left = true; call('leave', id).catch(() => {}); };
}
