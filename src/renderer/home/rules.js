// "When this, do that": each rule as a sentence and as a picture of what starts it and what follows, what it would
// do with files that are there, its switch, and below them all that the rules have done, with a way back.
// Names of files and what stands in them are somebody else's words, so they only ever go in as text.
import { ICONS } from '../icons.js';

if (!document.querySelector('link[href="home/rules.css"]')) {
  await new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
    link.setAttribute('href', 'home/rules.css');
    document.head.append(link);
  });
}
const IDEAS = [
  ['page', 'When an invoice lands in Downloads, rename it, file it by year and add it to my sheet'],
  ['camera', 'When a screenshot lands on my Desktop, move it to a folder for this month in Pictures'],
  ['bell', 'When I open Zoom, pause the music'],
];
const SIGN = { file: 'folder', app: 'window', mail: 'mail', rename: 'text', move: 'folder', copy: 'copy', row: 'layout', open: 'open', tell: 'bell', do: 'spark' };
const STATE = { going: 'Under way', done: 'Done', waiting: 'Waits until it is free', asking: 'Waits for your yes', held: 'Held back', failed: 'Did not work', undone: 'Taken back', partly: 'Partly taken back', skipped: 'Left alone' };
const FEW = 12; // runs, until more are asked for
const PLACES = { dir: 'Folder to watch', named: 'Only when the name contains', about: 'Only when it is about', from: 'From', app: 'Program' };
const HINT = { rename: 'New name', move: 'Move to', copy: 'Copy to', row: 'Row in a sheet', open: 'Open', tell: 'Tell me', do: 'Then do' };

function when(at) {
  const d = new Date(at), today = new Date().toDateString() === d.toDateString(), time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return today ? `Today, ${time}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}
/** A step the way it can be changed in one box */
const written = (s) => (s.act === 'row' ? `${s.file}: ${s.cells.map((c) => (c.head ? `${c.head}=${c.value}` : c.value)).join(' | ')}` : s.act === 'open' ? s.what : s.to ?? s.text);

export async function mount(el, { call, on, ui }) {
  const { h, head, group, row, button, toggle, labelled, say } = ui, sign = (name) => ui.icon(...(ICONS[name] || ICONS.link));
  let state = await call('view'), editing = null, sure = null, all = false;
  const attempt = async (fn, done) => {
    try {
      const got = await fn();
      if (done) ui.toast(typeof got === 'string' ? got : done);
      return true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };

  // --- telling him ----------------------------------------------------------------------------------
  const wish = h('input', { class: 'input', type: 'text', maxlength: '600', placeholder: 'When … lands in …, do …', 'aria-label': 'Your new rule in your own words' });
  const tell = async (text) => {
    if (!text.trim()) return wish.focus();
    if (await attempt(() => call('say', text.trim()), 'I’m working it out. The test run will show up here.')) wish.value = '';
  };
  wish.addEventListener('keydown', (e) => e.key === 'Enter' && tell(wish.value));
  const ask = h('div', { class: 'ru-ask' }, h('div', { class: 'bar' }, wish, button('Make a rule', () => tell(wish.value), 'flow')), h('p', { class: 'note' }, 'I show you a test run first. Nothing happens until you switch it on.'));

  // --- one rule -------------------------------------------------------------------------------------
  const flow = (r) => h('div', { class: 'ru-flow' }, h('small', {}, 'When this'), h('div', { class: 'ru-when' }, sign(SIGN[r.type]), h('span', {}, r.when)),
    h('div', { class: 'ru-tie', 'aria-hidden': 'true' }), h('small', {}, 'Do that'),
    h('ol', { class: 'ru-steps' }, ...r.steps.map((s) => h('li', { class: 'ru-step' }, sign(SIGN[s.act]), h('span', {}, s.text)))));

  function shown(x) {
    if (x.problem) return h('div', { class: 'ru-case' }, h('p', {}, x.name), h('p', { class: 'note bad' }, `${x.problem.charAt(0).toUpperCase()}${x.problem.slice(1)}.`));
    const renamed = x.to && x.to !== x.name;
    return h('div', { class: 'ru-case' },
      h('p', { class: 'ru-names' }, h(renamed ? 's' : 'b', {}, x.name), renamed && sign('next'), renamed && h('b', {}, x.to)),
      x.folder && h('p', { class: 'ru-into' }, 'Moves to ', h('b', {}, x.folder)),
      ...x.copies.map((c) => h('p', { class: 'ru-into' }, 'Copy in ', h('b', {}, c))),
      ...x.rows.map((r) => h('div', { class: 'ru-sheet' }, h('p', { class: 'ru-into' }, 'Row in ', h('b', {}, r.sheet), r.there ? '' : ', a new sheet'), h('table', {},
        r.cells.some((c) => c.head) && h('tr', {}, ...r.cells.map((c) => h('th', {}, c.head))), h('tr', {}, ...r.cells.map((c) => h('td', {}, c.value)))))),
      ...x.others.map((o) => h('p', { class: 'ru-into' }, o)));
  }
  function tried(r) {
    const t = r.test;
    if (!t) return null;
    if (t.busy) return h('section', { class: 'ru-test', 'aria-busy': 'true' }, h('header', {}, h('b', {}, 'Test run'), 'Looking at what is there already'));
    const n = t.examples.length;
    return h('section', { class: 'ru-test' }, h('header', {}, h('b', {}, 'Test run'), n ? 'What would happen. Nothing was touched.' : `${t.why.replace(/\.$/, '')}. I’ll show you the first one and wait for your yes.`), ...t.examples.map(shown));
  }

  function editor(r) {
    const name = h('input', { class: 'input', maxlength: '60', value: r.name }), trigger = {}, steps = [];
    const fields = Object.keys(PLACES).filter((k) => k in r.trigger).map((k) => labelled(PLACES[k], (trigger[k] = h('input', { class: 'input', maxlength: '300', value: r.trigger[k] }))));
    if (r.type === 'file') {
      trigger.kind = h('select', { class: 'input' }, ...Object.entries(state.kinds).map(([k, word]) => h('option', { value: k }, word.replace(/^\p{Ll}/u, (x) => x.toUpperCase()))));
      trigger.kind.value = r.trigger.kind;
      fields.splice(1, 0, labelled('Kind of file', trigger.kind));
    }
    const does = r.steps.map((s, i) => labelled(HINT[s.act], (steps[i] = h('input', { class: 'input', maxlength: '300', value: written(s) }))));
    const save = async () => {
      const data = { id: r.id, name: name.value, trigger: Object.fromEntries(Object.entries(trigger).map(([k, x]) => [k, x.value])), steps: steps.map((x) => x.value) };
      if (await attempt(() => call('edit', data), 'Saved. Have a look at the test run, then switch it on.')) (editing = null), draw();
    };
    return h('div', { class: 'ru-edit' }, labelled('Name', name), ...fields, ...does,
      h('p', { class: 'note' }, 'Words in braces are filled in each time: {name}, {date}, {year}, {month}, {vendor}, {amount}, {number}.'),
      h('div', { class: 'ru-foot' }, button('Save and test', save, 'main'), button('Cancel', () => ((editing = null), draw()), 'quiet')));
  }

  function card(r) {
    const flip = toggle(r.on, `Switch ${r.name} ${r.on ? 'off' : 'on'}`, async (v) => {
      if (!(await attempt(() => call('switch', { id: r.id, on: v })))) throw new Error('not switched');
    });
    const foot = sure === r.id
      ? h('div', { class: 'ru-foot' }, h('p', { class: 'note' }, 'Delete this rule? What it has done stays as it is.'), button('Delete', () => ((sure = null), attempt(() => call('remove', r.id), 'Deleted.')), 'danger'), button('Keep it', () => ((sure = null), draw()), 'quiet'))
      : h('div', { class: 'ru-foot' }, !r.on && (r.test?.examples?.length || r.why) && button('Switch it on', () => attempt(() => call('switch', { id: r.id, on: true }), 'It’s on.'), 'main'), button('Test run', () => attempt(() => call('test', r.id))), button('Edit', () => ((editing = r.id), draw())), button('Delete', () => ((sure = r.id), draw()), 'quiet'));
    return h('article', { class: `ru${r.on ? '' : ' off'}`, 'aria-label': r.sentence },
      h('div', { class: 'ru-top' }, h('h2', {}, r.name), h('span', { class: `tag${r.on ? ' good' : r.why ? ' bad' : ''}` }, r.on ? 'On' : r.why ? 'Paused' : 'Off'), flip),
      r.why && h('p', { class: 'note bad' }, `${r.why}.`), flow(r),
      r.reads.length > 0 && h('p', { class: 'note', style: 'margin-top: 10px' }, `To find the ${r.reads.join(', ').replace(/, ([^,]+)$/, ' and $1')}, the text of a file that fits goes to OpenAI unless I can read it off here for certain.`),
      editing === r.id ? editor(r) : tried(r), editing !== r.id && foot);
  }

  // --- what they have done --------------------------------------------------------------------------
  function done(r) {
    const s = r.shown, renamed = s.to && s.to !== s.name, what = [r.name, when(r.at), s.folder && `in ${s.folder}`, ...s.rows.map((x) => `row in ${x.sheet}`), ...s.others].filter(Boolean).join(' · ');
    const acts = r.state === 'asking' ? [button('Do it', () => attempt(() => call('answer', { id: r.id, yes: true })), 'main'), button('No', () => attempt(() => call('answer', { id: r.id, yes: false })), 'quiet')]
      : [r.state === 'failed' && button('Try again', () => attempt(() => call('retry', r.id))), r.undo && button('Undo', () => attempt(() => call('undo', r.id), 'Done.'))];
    const quiet = r.state === 'failed' || r.state === 'partly' ? ' bad' : '';
    return row({ mark: sign(r.state === 'done' ? 'check' : r.state === 'undone' ? 'undo' : r.state === 'failed' ? 'bell' : 'clock'), title: renamed ? h('span', { class: 'ru-names' }, h('s', {}, s.name), sign('next'), h('b', {}, s.to)) : s.name, sub: [h('div', {}, what), r.why && h('div', { class: r.state === 'failed' ? 'ru-why' : '' }, `${r.why}.`)].filter(Boolean), acts: [r.state !== 'done' && h('span', { class: `tag${quiet}` }, STATE[r.state] || r.state), ...acts].filter(Boolean) });
  }

  function draw() {
    const { rules, runs } = state, waits = runs.filter((r) => r.state === 'asking'), past = runs.filter((r) => r.state !== 'asking');
    list.replaceChildren(...[
      waits.length > 0 && group('Waiting for you', ...waits.map(done)),
      ...rules.map(card),
      !rules.length && h('section', { class: 'group' }, h('h2', {}, 'Three to start with'), h('div', { class: 'says ru-ideas' }, ...IDEAS.map(([mark, text]) => say(sign(mark), text, () => tell(text))))),
      past.length > 0 && group('What they have done', ...(all ? past : past.slice(0, FEW)).map(done), !all && past.length > FEW && h('div', { class: 'ru-more' }, button(`${past.length - FEW} more`, () => ((all = true), draw()), 'quiet'))),
      ui.notes('Good to know', [
        [sign('mic'), 'Change it by talking', '“Make it only for PDFs”, “take the last step out”, “pause all my rules”, “what did the invoice rule do today?”'],
        [sign('undo'), 'Always a way back', 'I never write over a file, and every run can be undone here. A new rule stays off until you switch it on.'],
        [sign('lock'), 'What goes out', 'Date, sender and total of a clear invoice are read on this PC. Only when I can’t tell does the text of that file go to OpenAI.'],
      ]),
    ].filter(Boolean));
  }
  const list = h('div', {});
  el.append(head('When this, do that', 'Say once what should happen by itself: when a file lands, a program opens or a mail comes in.', ICONS.link), ask, list);
  draw();
  on((next) => {
    state = next;
    if (editing && !state.rules.some((r) => r.id === editing)) editing = null;
    if (!editing) draw(); // what is being typed stays
  });
}
