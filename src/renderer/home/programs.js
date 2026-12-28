// The programs that Bob knows from the inside, the third side of Memory: how much he knows of each, and what exactly.
import { ICONS } from '../icons.js';

const NAMES = 'Names of buttons can go to OpenAI when you ask for something. For anything else I ask first.';
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "I know 214 buttons and 12 shortcuts" */
const sum = (p) => `I know ${count(p.buttons, 'button')}${p.keys ? ` and ${count(p.keys, 'shortcut')}` : ''}`;

export async function mount(el, { call, on, ui }) {
  const { h, row, button, icon, keyed, letter } = ui;
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const sign = (p) => (p.icon ? h('img', { class: 'pr-icon', src: p.icon, alt: '' }) : letter(p.title));

  /** Everything he knows of one program, with a way to leave out what is wrong or nobody's business. */
  async function open(id) {
    const p = await attempt(() => call('show', id));
    if (!p) return;
    const list = h('div', { class: 'pr-list', tabindex: '0', role: 'region', 'aria-label': `What I know of ${p.title}` }), find = h('input', { class: 'input', type: 'search', placeholder: 'Find a button', 'aria-label': 'Find a button', oninput: () => fill() });
    const line = (r) => {
      const out = button(r.hidden ? 'Use again' : 'Leave out', async () => {
        if (!(await attempt(() => call('hide', { id, row: r.id, on: !r.hidden })))) return;
        r.hidden = !r.hidden;
        const next = line(r);
        el2.replaceWith(next);
        next.querySelector('button').focus();
      }, 'quiet'), el2 = row({ title: h('span', { class: r.hidden ? 'pr-off' : '' }, r.name, r.keys && ui.keys(r.keys)), sub: r.hidden ? 'Left out. I don’t use it.' : r.hint, acts: [out] });
      return el2;
    };
    function fill() {
      const wanted = find.value.trim().toLowerCase(), rows = p.rows.filter((r) => `${r.name} ${r.keys} ${r.way}`.toLowerCase().includes(wanted)), ways = [...new Set(rows.map((r) => r.way))];
      list.replaceChildren(...(rows.length ? ways.flatMap((way) => [h('h3', {}, way ? `Under ${way}` : 'In the window'), ...rows.filter((r) => r.way === way).map(line)]) : [h('p', { class: 'note' }, 'I know no button like that here.')]));
    }
    fill();
    const choice = (title, sub, on, name) => ui.switchRow({ title, sub, on, change: (v) => call(name, { id, on: v }) });
    ui.dialog({
      title: p.title, text: `${sum(p)}${p.version ? ` in version ${p.version}` : ''}.`, wide: true,
      body: [h('div', { class: 'pr-know' }, p.rows.length > 8 && find, list), ui.card(
        choice('Use this when I work in it', 'I find buttons faster and guess less.', p.use, 'use'),
        choice('Names that only this program has', 'Switched off, only everyday names such as “Zoom in” go to OpenAI with a request.', p.names, 'names'))],
      acts: (close) => ui.acts({ away: button('Look into its menus', () => (close(), menus(p)), 'quiet'), main: button('Done', () => close(), 'main') }),
    });
  }
  /** The one thing that touches the program, so it is asked every time. */
  function menus(p) {
    ui.dialog({
      title: `Shall I open the menus of ${p.title}?`,
      text: 'I open one after the other, read what is in it and close it again. I choose nothing. Save your work first, and leave the mouse and the keys alone for half a minute.',
      acts: (close) => ui.acts({ quiet: button('Not now', () => close(), 'quiet'), main: button('Open the menus', () => (close(), look('menus', { id: p.id, confirm: true })), 'main') }),
    });
  }
  async function look(name, data) {
    const done = await attempt(() => call(name, data));
    if (done?.text) ui.toast(done.text);
  }
  function line(p) {
    const r = row({
      mark: sign(p), title: p.title, sub: `${sum(p)}${p.use ? '' : '. Switched off'} · ${ui.ago(p.at)}`,
      acts: [keyed('Enter', button('Show', () => open(p.id), 'quiet')), keyed('Delete', button('Forget', async () => {
        const way = ui.undone(r, `Forgotten: ${p.title}`, () => attempt(() => call('back')));
        if (!(await attempt(() => call('forget', p.id)))) way.replaceWith(r);
      }, 'quiet'))],
    });
    return r;
  }

  const sheet = h('div', { class: 'card' }), options = h('div', { class: 'card' });
  const learn = button('Learn a program', () => look('learn'), 'flow'), stop = button('Stop', () => attempt(() => call('stop')));
  const busy = h('p', { class: 'note', role: 'status' });
  let shown = '';
  async function draw() {
    const s = await call('list'), now = JSON.stringify({ ...s, programs: s.programs.map((p) => [p.id, p.at, p.use, p.buttons]) });
    if (now === shown) return; // whoever has the focus in it keeps it
    shown = now;
    learn.hidden = !!s.busy;
    learn.disabled = !!s.why;
    stop.hidden = !s.busy;
    busy.textContent = s.busy ? s.message : s.why;
    busy.hidden = !busy.textContent;
    ui.list(sheet, s.programs, (p) => p.id, line, () => ui.empty('No program yet', 'When I work in a program that is new to me, I ask whether I may look around. After that I find its buttons at once.', {
      ghost: [[icon(...ICONS.programs), 'I know 214 buttons and 12 shortcuts'], [icon(...ICONS.programs), 'I know 88 buttons and 31 shortcuts']],
    }));
    options.replaceChildren(ui.switchRow({ mark: icon(...ICONS.programs), title: 'Get to know new programs by myself', on: s.on, sub: `I only look and press nothing, and only in a program that I work in for you.${s.asked ? '' : ' I ask you once before I begin.'}`, change: (v) => call('auto', v) }));
  }
  el.replaceChildren(
    ui.head('Programs I know', 'Where the buttons are, so that I don’t have to search for them each time.', ui.acts({ main: [stop, learn] })), busy, h('section', { class: 'group' }, sheet),
    ui.section('Options', {}, options),
    ui.notes('Good to know', [
      [icon(...ICONS.lock), 'Where it is kept', `Locked on this PC, for your Windows account. ${NAMES}`],
      [icon(...ICONS.shield), 'What I leave alone', 'Browsers, mail, banking, sign-in windows and programs that run as administrator. I keep no text from inside a program and no names of files.'],
      [icon(...ICONS.skill), 'Jobs in a program', 'Those live under Skills. Say “watch me” and show me once.'],
    ]),
  );
  on(draw);
  await draw();
}
