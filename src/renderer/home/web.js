// The page "Background browser": what Bob is doing on the web right now, what
// he has brought back, and where he is signed in. Everything from the web goes
// in as text.
import { ICONS } from '../icons.js';

const GLOBE = ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M4 12h16', 'M12 4c2.200 2.300 3.200 5 3.200 8s-1 5.700-3.200 8c-2.200-2.300-3.200-5-3.200-8s1-5.700 3.200-8z'];
const PERSON = ['M12 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', 'M5 19.500c.600-3.300 3.300-5 7-5s6.400 1.700 7 5'];
const DONE = ['M5 12.500l4.500 4.500L19 7.500'];
const EYE = ['M3.500 12S6.500 6.500 12 6.500 20.500 12 20.500 12 17.500 17.500 12 17.500 3.500 12 3.500 12z', 'M12 14.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z'];
const FEW = 8; // rows of a table before "Show all"

const host = (url) => (URL.canParse(url) ? new URL(url).host.replace(/^www\./, '') : url);
const cents = (usd) => (usd < 0.001 ? 'less than 0.1 cents' : `${(usd * 100).toFixed(1)} cents`);
const steps = (n) => `${n} ${n === 1 ? 'step' : 'steps'}`;
function ago(at) {
  const min = Math.round((Date.now() - at) / 60e3);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, notes, row, button, empty, toggle, toast } = ui;
  const tried = (fn) => async (...a) => {
    try {
      return await fn(...a);
    } catch (e) {
      toast(e.message);
    }
  };
  const link = (id, url, text) => h('button', { class: 'inline-link', title: `Open ${url} in your browser`, onclick: tried(() => call('open', { id, url })) }, text);

  // --- a little Markdown, as elements ---------------------------------------------------
  function inline(id, text) {
    const out = [];
    for (const part of text.split(/(\[[^\]]*\]\(https?:[^)\s]+\)|\*\*[^*]+\*\*)/)) {
      const l = /^\[([^\]]*)\]\((https?:[^)\s]+)\)$/.exec(part), b = /^\*\*([^*]+)\*\*$/.exec(part);
      if (l) out.push(link(id, l[2], l[1] === 'link' ? host(l[2]) : l[1]));
      else if (b) out.push(h('b', {}, b[1]));
      else if (part) out.push(part);
    }
    return out;
  }
  const cells = (line) => line.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
  function grid(id, names, rows) {
    const numeric = rows[0]?.map((_, n) => n > 0 && rows.every((r) => !r[n]?.text || /^[^\p{L}]{0,3}-?[\d.,\s]*\d(?:[^\p{L}\d]{0,2}| ?\p{L}{1,3})$/u.test(r[n].text)));
    const cell = (tag, n, ...kids) => h(tag, { class: numeric?.[n] && 'num' }, ...kids);
    return h('table', { class: 'table' },
      names.some(Boolean) && h('thead', {}, h('tr', {}, ...names.map((c, n) => cell('th', n, c)))),
      h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c, n) => cell('td', n, ...(c.href ? [link(id, c.href, c.text || host(c.href))] : inline(id, c.text))))))));
  }
  function text(id, md) {
    const out = [], lines = md.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (/^\|.*\|$/.test(line)) {
        const block = [];
        for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) block.push(cells(lines[i].trim()));
        i--;
        const body = block.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
        if (body.length > 1) out.push(grid(id, body[0], body.slice(1).map((r) => r.map((c) => ({ text: c })))));
        continue;
      }
      const top = /^#+\s+(.+)$/.exec(line), item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(line);
      if (top) out.push(h('h3', {}, ...inline(id, top[1])));
      else if (item) {
        const tag = item[1] ? 'OL' : 'UL';
        if (out.at(-1)?.tagName !== tag) out.push(h(tag.toLowerCase(), item[1] ? { start: item[1] } : {}));
        out.at(-1).append(h('li', {}, ...inline(id, item[2])));
      } else out.push(h('p', {}, ...inline(id, line)));
    }
    return out;
  }

  // --- what is going on ------------------------------------------------------------------
  function running(j) {
    const acts = [
      j.waiting ? button('Carry on', tried(() => call('on', j.id)), 'main') : null,
      j.steps || j.waiting ? button(j.shown ? 'Hide' : 'Watch', tried(() => call(j.shown ? 'hide' : 'show', j.id))) : null,
      button('Stop', tried(() => call('drop', j.id)), 'danger'),
    ].filter(Boolean);
    return h('div', {},
      row({ mark: icon(...GLOBE), title: j.title, sub: `${j.waiting ? `Your turn: ${j.waiting}` : j.step}${j.steps ? `  ·  ${steps(j.steps)}, ${cents(j.usd)}` : ''}`, acts }),
      j.picture.startsWith('data:image/jpeg;base64,') && h('img', { src: j.picture, alt: `The page that ${j.title} is on`, class: 'pic' }));
  }

  const whole = new Set(); // results whose rows are all shown
  function result(r) {
    const { table } = r, all = whole.has(r.id), rows = table ? (all ? table.rows : table.rows.slice(0, FEW)) : [];
    const shown = table && grid(r.id, table.head, rows.map((x) => x.cells.map((c, n) => ({ text: c, href: n === 0 ? x.href : '' }))));
    const body = text(r.id, r.result);
    const sources = r.sources.length > 0 && h('div', { class: 'from' }, 'From', ...r.sources.map((s) => link(r.id, s.url, host(s.url) + (r.sources.filter((x) => host(x.url) === host(s.url)).length > 1 ? `: ${s.title.slice(0, 32)}` : ''))));
    return h('div', { class: 'card' },
      row({ mark: icon(...(r.kind === 'ready' ? EYE : DONE)), title: r.title, sub: `${ago(r.at)}  ·  ${steps(r.steps)}, ${cents(r.usd)}`, acts: [
        r.ready ? button('Have a look', tried(() => call('show', r.id)), 'main') : r.open ? button('Show me the browser', tried(() => call('show', r.id))) : null,
        button('Copy', tried(async () => (await call('copy', r.id), toast(table ? 'Table copied. Paste it anywhere.' : 'Copied.')))),
        button('Save', tried(async () => toast(`Saved to ${await call('save', r.id)}`))),
        h('button', { class: 'icon-btn', 'aria-label': `Remove ${r.title}`, title: 'Remove', onclick: tried(async () => draw(await call('remove', r.id))) }, icon('M7 7l10 10', 'M17 7L7 17')),
      ].filter(Boolean) }),
      h('div', { class: 'words' }, h('p', { class: 'said' }, r.spoken), ...body), shown,
      table && table.rows.length > FEW && button(all ? 'Show fewer' : `Show all ${table.rows.length}`, () => {
        all ? whole.delete(r.id) : whole.add(r.id);
        drawn = '';
        draw(now);
      }),
      sources);
  }

  // --- putting it together -------------------------------------------------------------------
  const asked = h('input', { class: 'input', placeholder: 'What should I look for?', 'aria-label': 'What should I look for?', maxlength: '2000' });
  const begin = tried(async () => {
    if (!asked.value.trim()) return asked.focus();
    const state = await call('start', asked.value);
    asked.value = '';
    draw(state);
  });
  asked.addEventListener('keydown', (e) => e.key === 'Enter' && begin());
  const live = h('div', {}), results = h('div', {}), below = h('div', {});
  let now = null, drawn = '';

  function draw(state) {
    if (!state) return;
    now = state;
    live.replaceChildren(...(state.live.length ? [group('Right now', ...state.live.map(running))] : []));
    // The rest only when it has changed, so that nothing moves under the pointer.
    const { live: _, ...rest } = state, key = JSON.stringify(rest);
    if (key === drawn) return;
    drawn = key;
    results.replaceChildren(...(state.results.length
      ? [h('section', { class: 'group' }, h('h2', {}, 'Results'), ...state.results.map(result))]
      : state.live.length ? [] : [h('section', { class: 'group' }, h('div', { class: 'card' }, empty('Nothing looked up yet', 'Say “in the background, find me a quiet dishwasher under 600 dollars” and carry on with your work.', { mark: icon(...GLOBE) })))]));
    below.replaceChildren(
      group('Signed in',
        ...state.accounts.map((a) => row({ mark: icon(...PERSON), title: a, sub: 'Only in my browser, not in yours', acts: [button('Sign out', tried(async () => (draw(await call('signOut', a)), toast(`Signed out of ${a}.`))))] })),
        row({ mark: icon(...ICONS.key), title: 'Stay signed in', sub: state.accounts.length ? 'Switched off, I forget every site as soon as a job is over.' : 'When a site wants a sign-in, I show you its page and you do it. Switched off, I forget it as soon as the job is over.', acts: [toggle(state.keep, 'Stay signed in', (v) => call('keep', v))] })),
      group('Start afresh', row({ mark: icon(...ICONS.bin), title: 'Clear everything', sub: 'Stops what is running, and removes results, cookies and sign-ins.', acts: [button('Clear', tried(async () => (draw(await call('clear')), toast('Cleared.'))), 'danger')] })),
      notes('Good to know', [
        [icon(...ICONS.lock), 'What stays on this PC', 'Results and sign-ins are kept only here, and I stay out of your home network.'],
        [icon(...ICONS.cloud), 'What goes to OpenAI', 'The text of the pages I read while I work, now and then with a small picture of one.'],
        [icon(...ICONS.shield), 'What I never do here', 'Type passwords or card numbers, or send, buy, book or post anything.'],
      ]));
  }

  el.append(
    head('Background browser', 'I look things up, compare and fill in forms in a browser of my own, while you keep your mouse and your windows.'),
    h('div', { class: 'bar' }, asked, button('Look it up', begin, 'main')),
    live, results, below);
  on(draw);
  draw(await call('state'));
}
