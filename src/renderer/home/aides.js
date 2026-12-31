// Small projects that the user, Bob and AI programs do together: a list of them, and the one that is open with its steps.
// Titles, answers and questions come from AIs, so they are only ever shown as text. While something runs the main process
// tells of every change; a part is drawn again only when it has changed, and what was typed and folded out stays.
import { ICONS } from '../icons.js';

const SAYS = ['Help me plan and build a snake game with Claude and ChatGPT', 'Plan a short video about our garden, with pictures from Midjourney', 'Help me write a guide for new volunteers with Claude'];
const PLACE = 'aides';
const over = (s) => s.state === 'done' || s.state === 'skipped';
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (p) => { const all = p.steps.filter((s) => s.state !== 'skipped'), done = all.filter((s) => s.state === 'done').length; return { all: all.length, done, text: `${done} of ${all.length} ${all.length === 1 ? 'step' : 'steps'} done` }; };
const base = (file) => String(file).split(/[\\/]/).filter(Boolean).pop() || String(file);
const site = (url) => String(url || '').replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');

export async function mount(el, { call, on, ui, detail, open: first }) {
  const { h, icon, button, note, row } = ui, sign = (name) => icon(...ICONS[name]);
  let view = await call('view'), at = '', gone = false, asked = 0, composing = false, later = false;
  const typed = new Map(), folds = new Set(), words = new Map(), running = new Set(); // what redrawing must not lose
  const page = h('div', { class: 'ad' });
  const the = (id = at) => view.projects.find((p) => p.id === id);

  // --- keeping still what has not changed ---
  const key = (k, box) => {
    box.dataset.k = k;
    if (/^(?:INPUT|TEXTAREA)$/i.test(box.tagName || '')) {
      if (typed.has(k)) box.value = typed.get(k);
      box.addEventListener('input', () => typed.set(k, box.value));
    }
    return box;
  };
  const find = (k) => [...page.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k);
  let blocks = new Map();
  /** @param parts [[name, what it shows, () => element]], from top to bottom */
  function put(parts) {
    const was = document.activeElement, held = page.contains(was) ? { k: was.dataset?.k, from: was.selectionStart, to: was.selectionEnd, block: was.closest('[data-block]')?.dataset.block } : null, next = new Map();
    for (const [name, about, draw] of parts) {
      const sig = JSON.stringify(about), old = blocks.get(name);
      const mine = old?.sig === sig ? old : { sig, el: draw() };
      mine.el.dataset.block = name;
      next.set(name, mine);
      if (old && old !== mine) old.el.replaceWith(mine.el);
    }
    for (const [name, b] of blocks) if (!next.has(name)) b.el.remove();
    let before = null;
    for (const { el: b } of next.values()) {
      if (before ? before.nextElementSibling !== b : page.firstElementChild !== b) page.insertBefore(b, before ? before.nextElementSibling : page.firstElementChild);
      before = b;
    }
    blocks = next;
    if (!held || page.contains(document.activeElement)) return;
    // What had the keyboard is gone with its row: it goes on with the step that is next.
    const to = (held.k && find(held.k)) || (held.block === 'steps' && page.querySelector('.k-now')) || page.querySelector('h1');
    to?.focus({ preventScroll: true });
    if (to?.dataset.k === held.k && typeof held.from === 'number') try { to.setSelectionRange(held.from, held.to); } catch {}
  }
  const fold = (k, title, ...body) => {
    const box = ui.fold(title, ...body);
    key(k, box.querySelector('summary'));
    if (folds.has(k)) box.open = true;
    box.addEventListener('toggle', () => (box.open ? folds.add(k) : folds.delete(k)));
    return box;
  };

  async function load() {
    const mine = ++asked, fresh = await call('view').catch(() => null);
    if (gone || !fresh || mine !== asked) return;
    view = fresh;
    draw();
  }
  function draw() {
    if (composing) return void (later = true); // a letter that is being put together would be lost
    if (at && !the()) { at = ''; blank(); project(); return detail(null); }
    project();
  }
  const blank = () => { blocks = new Map(); page.replaceChildren(); };
  const project = () => put(at ? opened(the()) : shelf());

  /** Asks the main process for something and draws what came of it. @returns what it said, or undefined when it could not */
  async function act(name, data, press) {
    try {
      const said = await (press ? ui.busy(press, () => call(name, data)) : call(name, data));
      if (!gone) await load();
      return said ?? true;
    } catch (e) {
      if (!gone) ui.toast(e.message), load();
    }
  }
  /** The same for a step: what comes of it is said at the step, where it can be read as long as one likes. */
  async function onStep(name, s, more = {}) {
    const id = at, k = `${id}/${s.id}`;
    if (running.has(k)) return;
    running.add(k);
    words.delete(k);
    draw();
    let said;
    try {
      said = await call(name, { id, step: s.id, ...more });
      if (name !== 'doStep') typed.delete(`result/${k}`);
      if (said?.answer) words.set(k, { text: String(said.answer) });
    } catch (e) {
      words.set(k, { text: e.message, bad: true });
    }
    running.delete(k);
    if (gone) return;
    await load();
    const now = the(id)?.steps.find((x) => x.id === s.id), about = words.get(k), next = the(id)?.steps.find((x) => x.id === the(id).next);
    if (about) about.state = now?.state; // it speaks of this state, and is out of date with the next
    if (at !== id) return about?.bad && ui.toast(about.text);
    ui.tell(about ? about.text : now?.state === 'done' ? `Done.${next ? ` Next: ${next.title}` : ' That was the last step.'}` : now?.state === 'skipped' ? 'Skipped.' : 'Open again.', !!about?.bad);
  }

  // --- all of them ---
  function start(wish, press) {
    if (!wish.value.trim()) return wish.focus();
    return act('start', { wish: wish.value.trim() }, press).then((made) => {
      if (!made) return;
      typed.delete('wish');
      if (made.id && !gone && !at) open(made.id);
      else if (!at) blocks.delete('new'), draw();
    });
  }
  function shelf() {
    const { projects, prefer, kinds, aides, tools, privateNow } = view, going = projects.filter((p) => !p.done), done = projects.filter((p) => p.done);
    const list = (title, all) => h('section', { class: 'group' }, h('h2', {}, title), h('ul', { class: 'card ad-list' }, ...all.map((p) => h('li', {}, item(p)))));
    return [
      ['head', 0, () => ui.head('AI projects', 'What you, I and other AIs make together, step by step.')],
      ['new', 0, () => {
        const wish = key('wish', ui.input({ placeholder: 'What do you want to make?', 'aria-label': 'What do you want to make?', maxlength: '600', onkeydown: (e) => e.key === 'Enter' && !e.isComposing && start(wish, press) }));
        const press = key('plan', button('Plan it', () => start(wish, press), 'flow'));
        return h('div', { class: 'bar ad-new' }, wish, press);
      }],
      privateNow && ['private', 0, () => note('This is a private session. A project you start now is gone when the session ends.', 'safe')],
      !projects.length && ['none', 0, () => h('section', { class: 'group' }, h('div', { class: 'card' }, ui.empty('No projects yet', 'Tell me what you want to make. I split it into steps and say who does each one: you, me or another AI.', {
        mark: sign(PLACE), says: SAYS.map((text) => ui.say(sign('spark'), text, () => {
          const wish = find('wish');
          wish.value = text;
          typed.set('wish', text);
          wish.focus();
        })) })))],
      going.length && ['going', going, () => list('In progress', going)],
      done.length && ['done', done, () => list('Finished', done)],
      tools.length && ['tools', tools, () => programs(tools)],
      kinds.length && ['prefer', [prefer, kinds, aides], () => wishes(prefer, kinds, aides)],
      ['trust', 0, () => note('In ChatGPT, Claude and other AI apps I never press Send. You read the prompt and send it yourself.', 'safe')],
    ].filter(Boolean);
  }
  /** One piece for each step, so that one sees how far it is and what was left out. */
  const bar = (p) => h('span', { class: 'ad-bar', 'aria-hidden': 'true' }, ...p.steps.map((s) => h('i', { 'data-is': s.id === p.next && s.state === 'open' ? 'next' : s.state })));
  function item(p) {
    const n = p.steps.find((s) => s.id === p.next), who = n && p.whoNames[n.id], open_ = p.questions.filter((q) => !q.answer).length;
    const what = p.done ? '' : !n ? '' : n.state === 'waiting' ? `Waiting for the answer from ${who}: ${n.title}` : n.state === 'going' ? `${upper(who)} ${n.who === 'you' ? 'are' : 'is'} working on: ${n.title}` : n.who === 'you' ? `Your turn: ${n.title}` : `Next: ${n.title}, by ${who}`;
    return key(`open/${p.id}`, h('button', { class: 'ad-item', onclick: () => open(p.id) },
      h('span', { class: 'grow' }, h('b', { dir: 'auto' }, p.title), what && h('span', { class: 'ad-next' }, what), bar(p),
        h('small', {}, [count(p).text, open_ && (open_ === 1 ? 'one open question' : `${open_} open questions`), ui.ago(p.changed), p.private && 'private'].filter(Boolean).join(' · '))),
      sign('next')));
  }
  function programs(tools) {
    const about = (t) => {
      if (!t.here) return `Not on this PC.${t.get ? ` Get it at ${site(t.get)}` : ''}`;
      if (t.ready === false) return 'Not signed in yet. Open a terminal, start it once and sign in there.';
      if (t.ready === null || t.ready === undefined) return 'I can’t tell whether you’re signed in. I find out when it gets its first job.';
      const by = t.pay === 'key' ? 'Signed in with a key that is paid per use.' : 'Signed in with your plan.';
      return !t.allowed ? `${by} I prepare the job, and you start it.` : `${by} ${t.ok ? 'You said that I may start it.' : 'I ask you before I start it for the first time.'}`;
    };
    return ui.section('AI programs for the command line', { text: 'They work in the files of a project by themselves.' }, ui.card(...tools.map((t) => {
      const back = t.ok && key(`forget/${t.key}`, button('Take back my yes', () => act('forget', { key: t.key }, back).then((ok) => ok && ui.toast(`I ask again before I start ${t.name}.`)), 'quiet'));
      const copy = !t.here && t.get && key(`get/${t.key}`, button('Copy address', () => navigator.clipboard.writeText(t.get).then(() => ui.toast('Copied.'), () => ui.toast('I couldn’t copy it.')), 'quiet'));
      const line = row({ mark: sign('prompt'), title: t.name, sub: about(t), acts: [t.here && h('span', { class: `tag${t.ready ? ' good' : ''}` }, t.ready ? 'Ready' : t.ready === false ? 'Not signed in' : 'Not known'), copy, back].filter(Boolean) });
      line.classList.add('ad-tool');
      return line;
    }), ...tools.filter((t) => t.key === 'claude-code').map((t) => ui.switchRow({
      title: 'Let me start Claude Code by myself', sub: 'It uses your own sign-in, and Anthropic has terms for this. When this is off, I prepare the job and you start it.', on: !t.off,
      change: (yes) => act('byMyself', { on: yes }), acts: [key('terms', button('Read the terms', () => act('terms', {}), 'quiet'))],
    }))));
  }
  function wishes(prefer, kinds, aides) {
    const n = prefer.length;
    return fold('prefer', `Which AI for what${n ? ` (${n} chosen by you)` : ''}`, h('p', { class: 'note' }, 'Where you choose nothing, I suggest the one that fits best. You can also say “use Claude for code”.'), ui.card(...kinds.map((k) => {
      const mine = prefer.find((x) => x.kind === k.key);
      return row({ title: k.key === 'any' ? 'Everything else' : upper(k.name), acts: [key(`prefer/${k.key}`, ui.select(`AI for ${k.key === 'any' ? 'everything else' : k.name}`, [['', 'Best fit'], ...aides.map((a) => [a.key, a.name]), ...(mine && !aides.some((a) => a.key === mine.aide) ? [[mine.aide, mine.aideName]] : [])], mine?.aide || '', (aide) => act('prefer', { kind: k.key, aide })))] });
    })));
  }

  // --- the one that is open ---
  function open(id, { told = true } = {}) {
    const p = the(id);
    if (!p) return at ? close() : void ui.toast('This project is gone.');
    at = id;
    blank();
    project();
    page.querySelector('h1')?.focus({ preventScroll: true });
    // The way back is kept as long as the window is open, so the name of a private one does not go into it.
    if (told) detail({ title: p.private ? 'Private project' : p.title, key: id, close: () => close(), open: () => open(id, { told: false }) });
  }
  function close() {
    const was = at;
    at = '';
    blank();
    project();
    (find(`open/${was}`) || page.querySelector('h1'))?.focus({ preventScroll: true });
  }
  const back = () => (close(), detail(null));

  function opened(p) {
    const k = p.id, c = count(p), left = p.questions.filter((q) => !q.answer), settled = p.questions.filter((q) => q.answer), mine = p.steps.map((s) => [words.get(`${k}/${s.id}`), running.has(`${k}/${s.id}`)]);
    const heading = (text, act) => ({ text, act });
    return [
      ['head', [p.title, p.goal], () => ui.head(p.title, p.goal)],
      ['how', [p.steps.map((s) => s.state), p.next, p.private], () => h('div', { class: 'ad-how' }, bar(p), h('p', { class: 'note' }, p.done ? 'Finished. ' : '', c.text, p.steps.length > c.all ? `, ${p.steps.length - c.all} skipped` : '', '.', p.private ? ' This project is private: it is gone when the private session ends.' : ''))],
      ['steps', [p.steps, p.next, p.whoNames, mine], () => ui.section('Steps', {}, h('div', { class: 'card' }, h('ol', { class: 'steps-in k-going ad-steps' }, ...p.steps.map((s) => step(p, s)))))],
      left.length && ['questions', left, () => ui.section(left.length === 1 ? 'An open question' : 'Open questions', heading('Your answer goes along with the next steps.'), ui.card(...left.map((q) => question(p, q))))],
      ['decisions', [p.decisions, settled], () => decisions(p, settled)],
      (p.files.length || p.folder) && ['files', [p.files, p.folder], () => files(p)],
      ['notes', [words.get(`${k}/notes`)], () => handover(p)],
      ['foot', p.id, () => ui.acts({ away: key('all', button('All projects', back, 'quiet')), quiet: ui.sure('Delete project', 'The steps, decisions and answers go for good. Your files stay.', 'Delete it', () => act('drop', { id: k })) })],
    ].filter(Boolean);
  }

  function step(p, s) {
    const k = `${p.id}/${s.id}`, who = p.whoNames[s.id] || 'Bob', busy = running.has(k), word = words.get(k), said = word && (!word.state || word.state === s.state) ? word : null, now = s.id === p.next && !p.done, you = s.who === 'you';
    const going = s.state === 'going' || (busy && s.state === 'open'), waiting = s.state === 'waiting';
    const line = (name, text) => text && h('p', { class: 'ad-line' }, h('b', {}, name), ' ', h('span', { dir: 'auto' }, text));
    const press = (id, text, name, kind = '', more) => {
      const b = key(`${id}/${k}`, button(text, () => onStep(name, s, more?.()), kind));
      b.setAttribute('aria-label', `${text}: ${s.title}`);
      if (busy) b.disabled = kind !== 'main', kind === 'main' && b.setAttribute('aria-busy', 'true');
      return b;
    };
    const parts = [];
    if (now && !over(s)) {
      if (s.what && s.what !== s.title) parts.push(h('p', { class: 'ad-what', dir: 'auto' }, s.what));
      parts.push(line('Brings:', s.brings), line('Right when:', s.check));
      if (going) parts.push(note(you ? 'You are working on this.' : `${s.who === 'bob' ? 'I am' : `${who} is`} working on this.`, 'wait'));
      if (said) parts.push(note(said.text, said.bad ? 'bad' : 'tip'));
      if (waiting && !/take that answer/i.test(said?.text || '')) parts.push(note(`The prompt is with ${who}. When the answer is there, copy it and say “take that answer”.`, 'wait'));
      if (!going && (you || waiting)) {
        const box = key(`result/${k}`, waiting ? ui.area({ rows: 2, maxlength: '20000' }) : ui.input({ maxlength: '1500' }));
        parts.push(ui.field(waiting ? 'Or paste the answer here' : 'What came out (if you like)', box));
        const done = press('done', 'Done', 'done', 'main', () => ({ result: box.value.trim() }));
        if (!waiting) box.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && done.click());
        parts.push(ui.acts({ quiet: [press('skip', 'Skip', 'skip', 'quiet'), waiting && press('again', 'Start over', 'reopen', 'quiet')], main: done }));
      } else if (!going) parts.push(ui.acts({ quiet: press('skip', 'Skip', 'skip', 'quiet'), main: press('do', said?.bad ? 'Try again' : 'Do it', 'doStep', 'main') }));
      else if (!busy) parts.push(ui.acts({ quiet: press('again', 'Start over', 'reopen', 'quiet') }));
    } else if (over(s)) {
      const text = s.result || '';
      if (text.length > 180) parts.push(fold(`came/${k}`, 'What came out', h('p', { class: 'ad-what', dir: 'auto' }, text)));
      else parts.push(line('Result:', text));
      if (said?.bad) parts.push(note(said.text, 'bad'));
    } else {
      parts.push(line('Brings:', s.brings), line('Right when:', s.check));
      if (waiting) parts.push(note(`The prompt is with ${who}.`, 'wait'));
      if (going) parts.push(note(`${s.who === 'bob' ? 'I am' : `${who} is`} working on this.`, 'wait'));
      if (said) parts.push(note(said.text, said.bad ? 'bad' : 'tip'));
    }
    const side = over(s) ? press('again', 'Open again', 'reopen', 'quiet') : !now && s.state === 'open' ? press('skip', 'Skip', 'skip', 'quiet') : null;
    const state = { done: ' (done)', skipped: ' (skipped)', waiting: ' (waiting for the answer)', going: ' (in work)' }[s.state] || '';
    return h('li', { class: `${s.state === 'done' ? 'k-done' : s.state === 'skipped' ? 'ad-skipped' : now ? 'k-now' : ''}`, tabindex: now ? '-1' : null, 'aria-current': now ? 'step' : null, 'aria-label': now ? s.title : null },
      h('div', { class: 'ad-top' }, h('span', { class: 'ad-title', dir: 'auto' }, s.title, h('span', { class: s.state === 'skipped' ? 'ad-was' : 'only-read' }, state)), h('span', { class: `tag${now && you ? ' ad-you' : ''}` }, h('span', { class: 'only-read' }, 'By '), upper(who)), side),
      parts.some(Boolean) && h('div', { class: 'ad-more' }, ...parts.filter(Boolean)));
  }

  /** One line to write in, with what is done with it. */
  function writing(k, label, does, name, data, more = {}) {
    const box = key(k, ui.input({ maxlength: '240', 'aria-label': label, ...more })), press = key(`${k}/go`, button(does, send));
    press.setAttribute('aria-label', `${does}: ${label}`);
    async function send() {
      const text = box.value.trim();
      if (!text) return box.focus();
      typed.delete(k); // what is drawn meanwhile begins empty; when it fails the words come back
      if (await act(name, { ...data, text }, press) === undefined) typed.set(k, text), (find(k) || box).value = text;
      else if (find(k)) find(k).value = '';
    }
    box.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && send());
    return h('div', { class: 'ad-write' }, box, press);
  }
  const question = (p, q) => h('div', { class: 'row ad-ask' }, h('div', { class: 'grow' }, h('div', { class: 'title', dir: 'auto' }, q.text), writing(`answer/${p.id}/${q.id}`, `Your answer to: ${q.text}`, 'Answer', 'answer', { id: p.id, question: q.id }, { placeholder: 'Your answer' })));
  function decisions(p, settled) {
    const all = [...p.decisions.map((d) => row({ title: d.text })), ...settled.map((q) => row({ title: q.answer, sub: q.text }))];
    return ui.section('Decided', { text: all.length ? '' : 'What you settle here goes along with every prompt.' }, all.length ? ui.card(...all) : null,
      writing(`decide/${p.id}`, 'Something you decided', 'Add', 'decide', { id: p.id }, { placeholder: 'For example: it has to run in the browser' }));
  }
  function files(p) {
    const press = p.folder && key('folder', button('Open folder', () => act('openFolder', { id: p.id }, press), 'quiet'));
    return ui.section('Files', { text: p.folder, act: press }, p.files.length ? ui.card(...p.files.map((f) => {
      const b = key(`file/${f.path}`, button('Open', () => act('openFile', { id: p.id, path: f.path }, b), 'quiet'));
      return row({ mark: ui.kind(base(f.path), sign('page')), title: base(f.path), sub: f.what, acts: [b] });
    })) : null);
  }
  function handover(p) {
    const k = `${p.id}/notes`, said = words.get(k);
    const press = key('notes', button('Write hand-over notes', () => ui.busy(press, () => call('notes', { id: p.id })).then((r) => ({ text: r?.answer || 'The notes are written.' }), (e) => ({ text: e.message, bad: true })).then(async (r) => {
      words.set(k, r);
      if (gone) return;
      ui.tell(r.text, !!r.bad);
      await load();
    })));
    return ui.section('Hand over', { text: 'Notes with the goal, the decisions and what is left, for another AI or a new chat.', act: press }, said && note(said.text, said.bad ? 'bad' : 'good'));
  }

  page.addEventListener('compositionstart', () => (composing = true));
  page.addEventListener('compositionend', () => { composing = false; if (later) later = false, setTimeout(() => gone || draw()); });
  el.append(page);
  on(() => load());
  if (first && the(first)) open(first);
  else project();
  return () => { gone = true; };
}
