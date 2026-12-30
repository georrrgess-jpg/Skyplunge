// The page about what Bob was taught: each job as a card that opens into its recipe (skills-recipe.js), with
// what changes from time to time (skills-values.js), the editor of its steps, and the questions about a new one.
import { ICONS } from '../icons.js';
import { recipe, upper } from './skills-recipe.js';
import { follows, valueRow } from './skills-values.js';

if (!document.querySelector('link[href="home/skills.css"]')) {
  await new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
    link.setAttribute('href', 'home/skills.css');
    document.head.append(link);
  });
}

const PATHS = {
  eye: ['M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z', 'M12 9.500a2.500 2.500 0 1 0 .01 0'],
  file: ['M7 4h7l4 4v12H7z', 'M14 4v4h4'],
  up: ['M12 18V6.500', 'M7 11l5-5 5 5'], down: ['M12 6v11.500', 'M7 13l5 5 5-5'],
};
const SIGNS = { 'email draft': 'mail', 'calendar entry': 'calendar', 'way there': 'globe', 'shop around': 'search', 'meeting notes': 'page', 'expense sheet': 'chart' };
const when = (ms) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });
const lower = (s) => (/^.\p{Lu}/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const times = (n) => (n === 1 ? 'done once' : `done ${n} times`);

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, notes, row, button, empty, toast, keyed } = ui;
  const made = recipe(ui);
  const open = new Set(), editing = new Set(), folds = new Set(), whole = new Set(), rounds = new Map(), filled = new Map(); // what the user has unfolded and typed stays as it is when the list changes
  let state = await call('list');

  const attempt = async (fn, done) => {
    try {
      const r = await fn();
      if (done && r !== false) toast(typeof done === 'function' ? done(r) : done);
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  };
  const field = (value, label, props = {}) => h('input', { class: 'input', 'aria-label': label, value, maxlength: '600', spellcheck: false, ...props });
  const setOnEnter = (input, fn) => {
    let sent = input.value;
    const go = () => input.value !== sent && ((sent = input.value), fn(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && (input.tagName !== 'TEXTAREA' || e.ctrlKey)) input.blur();
      if (e.key === 'Escape') ((input.value = sent), input.blur());
    });
    input.addEventListener('blur', go);
    return input;
  };

  const TAG = { yours: 'Your turn', eye: 'By picture', checkpoint: 'Checkpoint' };
  const tags = (s) => [
    s.risky && h('span', { class: 'tag bad' }, 'Review'),
    s.duplicate && h('span', { class: 'tag bad' }, 'Repeated step'),
    TAG[s.kind] && h('span', { class: `tag${s.kind === 'checkpoint' ? ' good' : ''}` }, TAG[s.kind]),
  ].filter(Boolean);
  // Waiting and checks count too. Keep the same step numbers in the editor, rehearsal and error messages.
  const stepList = (steps) => ui.steps(steps.map((s) => [h('span', { class: `sk-line sk-${s.kind}` }, s.text), ...tags(s)]));
  /** Only what is not the same in both. */
  const change = (from, to) => {
    const texts = (list) => list.map((x) => x.text), a = texts(from), b = texts(to);
    const [less, more] = [a.filter((x) => !b.includes(x)), b.filter((x) => !a.includes(x))];
    return [less.length && `Until now: ${less.join(', then ')}.`, more.length && `New: ${more.join(', then ')}.`].filter(Boolean).join(' ') || b.join(', then ');
  };

  // --- one that was just shown, and one from a file --------------------------------------
  function draftCard(d) {
    const name = setOnEnter(field(d.name, 'Name of the skill', { placeholder: 'For example: weekly invoice' }), (v) => attempt(() => call('call', v)));
    const master = d.master, ask = (x) => h('div', { class: 'row', role: 'group', 'aria-label': x.text }, h('div', { class: 'grow' }, h('div', { class: 'title' }, x.text)), ui.seg(x.text, x.choices.map((c) => [c.id, c.text]), x.answer, (choice) => attempt(() => call('answer', { key: x.key, choice }))));
    return group('What I just learned',
      master && h('div', { class: 'sk-recipe' }, made.understood(master)),
      ui.labelled('What shall I call it?', name, 'You say this name when you want it done.'),
      d.questions.map(ask),
      master?.stages?.length ? h('div', { class: 'sk-recipe' },
        d.params?.length > 0 && made.part('What it needs', null, h('dl', { class: 'sk-known' }, ...d.params.map((p) => h('div', {}, h('dt', {}, p.label), h('dd', {}, follows(p) ? `Follows from “${d.params.find((x) => x.key === p.of)?.label || p.of}”` : p.ask ? 'I ask you each time' : p.value || 'I ask you each time'))))),
        made.part('How I’ll do it', null, made.stages(d, master.stages, folded('draft', d))),
        master.left?.length > 0 && made.part('What I left out', null, made.leftOut(master.left), h('p', { class: 'note' }, 'I took this for a detour. If it belongs to the job, discard this and show me again.'))) : stepList(d.steps),
      h('div', { class: 'row' }, ui.acts({
        quiet: button('Discard', () => attempt(() => call('cancel'), 'Nothing was kept.'), 'quiet'),
        main: button('Save the skill', async () => {
          if (name.value !== d.name && !(await attempt(() => call('call', name.value)))) return;
          await attempt(() => call('save'), (n) => `Saved. Say “do my ${lower(n)}”.`);
        }, 'main'),
      })));
  }

  /** From somebody else: marked as such all along, and every step stands there before it can be added. */
  const incomingCard = (s) => h('section', { class: 'group sk-foreign' }, h('h2', {}, `“${s.name}” from a file`, h('span', { class: 'tag signed' }, icon(...PATHS.file), 'Not made by you')), h('div', { class: 'card' },
    row({ mark: icon(...ICONS.warn), title: 'Read what it does before you add it', sub: 'Only add it if you trust where it came from. It does nothing until you add it and ask for it.' }),
    h('div', { class: 'sk-recipe' },
      s.about && made.part('What the file says about itself', null, h('blockquote', {}, s.about)),
      s.asks?.length > 0 && made.part('Know this first', null, h('ul', { class: 'sk-asks' }, ...s.asks.map((x) => h('li', {}, made.sign('warn'), h('span', {}, x))))),
      s.stages?.length > 0 && made.part('In short', null, h('ol', { class: 'sk-short' }, ...s.stages.map((x) => h('li', {}, made.plainName(x.name, s.params), x.risky && made.careful())))),
      made.part(s.steps.length === 1 ? 'Its one step' : `All ${s.steps.length} steps`, null, stepList(s.steps))),
    h('div', { class: 'row' }, ui.acts({ quiet: button('Don’t add it', () => attempt(() => call('decline')), 'quiet'), main: button('Add it', () => attempt(() => call('approve'), 'Added to your skills.'), 'main') }))));

  // --- a skill ------------------------------------------------------------------------------
  const valueOf = (s, p) => filled.get(`${s.id} ${p.key}`) ?? (p.ask || follows(p) ? '' : p.value);
  /** The single steps of a part, folded below it, with the numbers that they have in the editor. */
  const folded = (id, s) => ({
    steps: (from, to) => stepList(s.steps.slice(from, to)),
    isOpen: (part) => folds.has(`${id} ${part}`),
    fold: (part, on) => folds[on ? 'add' : 'delete'](`${id} ${part}`),
  });
  function paramRow(s, p, edit) {
    const id = `${s.id} ${p.key}`;
    if (!edit) {
      const input = field(valueOf(s, p), p.label, { placeholder: p.value ? `Last time: ${p.value}` : '', 'data-answer': id });
      input.addEventListener('input', () => filled.set(id, input.value));
      input.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && start(s, 'rehearse'));
      return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, p.ask ? 'Different each time' : p.today && p.today !== p.value ? `Today that is ${p.today}` : 'Filled in by itself')), h('div', { class: 'grow' }, input));
    }
    const input = setOnEnter(field(p.value, `${p.label}, usual value`), (value) => attempt(() => call('param', { id: s.id, key: p.key, value })));
    return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, 'Ask me each time')), ui.toggle(p.ask, `Ask for ${p.label} each time`, async (ask) => { if (!(await attempt(() => call('param', { id: s.id, key: p.key, ask })))) throw new Error('no'); }), h('div', { class: 'grow' }, input));
  }
  /** The answer comes when the job is over. Here it only counts that it began: what is refused is refused at once, and what goes wrong later is told then. */
  function begun(job) {
    let waiting = true;
    const soon = new Promise((done) => setTimeout(done, 500)).then(() => { waiting = false; });
    job.catch((e) => waiting || toast(e.message));
    return Promise.race([job, soon]);
  }
  /** @param how 'rehearse' reads it through, 'trial' does it on a copy, anything else does it */
  async function start(s, how) {
    const missing = s.params.find((p) => (p.ask || !p.value) && !follows(p) && !valueOf(s, p).trim());
    if (missing) {
      open.add(s.id);
      draw();
      [...el.querySelectorAll('[data-answer]')].find((x) => x.dataset.answer === `${s.id} ${missing.key}`)?.focus();
      return toast(`Fill in “${missing.label}” first.`);
    }
    // What follows from another value is only sent when the user wrote something else there.
    const data = { id: s.id, values: Object.fromEntries(s.params.filter((p) => !follows(p) || valueOf(s, p).trim()).map((p) => [p.key, valueOf(s, p)])) };
    const run = async (version) => {
      await begun(call('run', { ...data, version }));
      for (const p of s.params) filled.delete(`${s.id} ${p.key}`);
      if (s.master) (rounds.set(s.id, (rounds.get(s.id) || 0) + 1), draw());
      for (const input of el.querySelectorAll('[data-answer]')) {
        const p = s.params.find((p) => input.dataset.answer === `${s.id} ${p.key}`);
        if (p) input.value = valueOf(s, p);
      }
      toast(`Doing “${s.name}”.`);
    };
    await attempt(async () => {
      if (how === 'trial') return await begun(call('trial', data)), toast('Trying it out on a copy. I stop before anything is sent, bought, deleted or written over.');
      if (how !== 'rehearse') return run();
      const review = await call('rehearse', data);
      if (el.isConnected) walkthrough(s, review, run);
    });
  }

  /** The entire walkthrough stays local, even for a step that would normally need the model. */
  function walkthrough(s, { steps, version, strict }, run) {
    const detail = h('div', { class: 'sk-detail', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const problem = h('p', { class: 'sk-problem', role: 'alert' });
    const progress = h('progress', { max: steps.length, 'aria-label': 'Step in the rehearsal' });
    const previous = button('Previous', () => select(at - 1), 'quiet'), next = button('Next step', () => select(at + 1));
    const list = h('ol', { class: 'sk-index', 'aria-label': 'Choose a step' });
    const choices = steps.map((step, i) => h('button', { onclick: () => select(i), 'aria-label': `Step ${i + 1}. ${step.text}` },
      h('span', {}, String(i + 1)), h('span', {}, step.text), (step.risky || step.duplicate) && h('span', { class: 'tag bad' }, 'Review')));
    list.append(...choices.map((b) => h('li', {}, b)));
    let at = 0;
    function select(i) {
      at = i;
      const step = steps[i];
      progress.value = i + 1;
      previous.disabled = i === 0;
      next.disabled = i === steps.length - 1;
      choices.forEach((item, j) => item.setAttribute('aria-current', i === j ? 'step' : 'false'));
      choices[i].scrollIntoView?.({ block: 'nearest' });
      detail.replaceChildren(h('div', { class: 'sk-count' }, `Step ${i + 1} of ${steps.length}`, ...tags(step)),
        h('strong', {}, step.text),
        ...(step.value && !step.text.includes(step.value) ? [h('div', { class: 'sk-value' }, step.value)] : []),
        h('p', {}, step.hint));
    }
    select(0);
    const count = steps.filter((x) => x.kind === 'checkpoint').length;
    const info = strict ? `${count} checkpoint${count === 1 ? '' : 's'}. I stop if a step fails.` : 'Use checkpoints to stop if a required label is missing.';
    const body = h('div', { class: 'sk-practice', 'data-area': 'skills' },
      h('div', { class: 'sk-guide' }, progress, detail, ui.acts({ away: previous, other: next })),
      list, h('p', { class: 'note' }, info), problem);
    ui.dialog({
      title: `Rehearse “${s.name}”`, text: 'Preview only. I won’t open apps, click or type until you choose Run skill.',
      body, wide: true, first: choices[0],
      acts: (close) => {
        const launch = button('Run skill', async () => {
          if (launch.disabled) return;
          launch.disabled = true;
          try {
            await run(version);
            close();
          } catch (e) {
            problem.textContent = e.message;
            launch.disabled = false;
          }
        }, 'main');
        return ui.acts({ away: button('Edit steps', () => close('edit'), 'quiet'), other: button('Close rehearsal', () => close()), main: launch });
      },
      onclose: (value) => {
        if (value === 'edit') edit(s, at);
      },
    });
  }
  /** Opens the editor of the steps at one of them. */
  function edit(s, at = 0) {
    open.add(s.id);
    editing.add(s.id);
    draw();
    [...el.querySelectorAll('[data-edit]')].find((x) => x.dataset.edit === `${s.id} ${at}`)?.focus();
  }

  function editRows(s) {
    const name = setOnEnter(field(s.name, 'Name'), (v) => attempt(() => call('update', { id: s.id, name: v })));
    const other = setOnEnter(field(s.wordings.join(', '), 'Other names for it', { placeholder: 'Other names, with commas between them' }), (v) => attempt(() => call('update', { id: s.id, wordings: v.split(',').map((w) => w.trim()).filter(Boolean) })));
    return [
      h('div', { class: 'row' }, ui.labelled('Name', name), ui.labelled('You can also call it', other)),
      ...s.params.map((p) => paramRow(s, p, true)),
      h('p', { class: 'note about' }, 'Use [Customer] for a value that changes. For a button or check, separate alternate labels with |. Keep passwords out of the steps and use “Leave it to me” instead.'),
      ...s.steps.map((x, at) => {
        const no = at + 1, name = `${no}. ${x.text}`;
        const step = (more) => () => attempt(() => call('step', { id: s.id, at, ...more }));
        const move = (by, label, off) => h('button', { class: 'btn quiet', onclick: step({ by, single: true }), 'aria-label': `Step ${no} ${label}`, title: `Move ${label}`, disabled: off }, icon(...(by < 0 ? PATHS.up : PATHS.down)));
        const remove = h('button', { class: 'btn quiet', 'aria-label': `Remove step ${no}`, disabled: s.steps.length === 1, onclick: step({ remove: true }) }, 'Remove');
        const acts = [move(-1, 'up', at === 0), move(1, 'down', no === s.steps.length), remove];
        const props = { maxlength: '2000', 'data-edit': `${s.id} ${at}` };
        const input = x.value === null ? null : /[\n\t]/.test(x.value) ? h('textarea', { class: 'input', 'aria-label': name, ...props }, x.value) : field(x.value, name, props);
        return h('div', { class: `row sk-edit sk-${x.kind}` },
          input ? ui.labelled(name, setOnEnter(input, (value) => step({ value })())) : h('div', { class: 'grow title', 'data-edit': props['data-edit'], tabindex: '-1' }, name),
          h('div', { class: 'acts low' }, acts));
      }),
      addRow(s),
    ];
  }

  function kinds(label, value, change) {
    return h('select', { class: 'input', 'aria-label': label, onchange: (e) => change(e.target.value) },
      ...state.kinds.map((k) => h('option', { value: k.id, selected: k.id === value }, k.name)));
  }
  const hint = (kind) => state.kinds.find((k) => k.id === kind)?.hint || '';

  function createSkill() {
    const name = field('', 'Skill name', { placeholder: 'Weekly report', maxlength: '60' });
    const box = field('', 'First step details', { placeholder: hint('open'), maxlength: '2000' });
    const kind = kinds('First step', 'open', (value) => { box.placeholder = hint(value); });
    const problem = h('p', { class: 'sk-problem', role: 'alert' });
    ui.dialog({
      title: 'Build a skill', text: 'Name it and add the first step. You can add more steps and checkpoints, then rehearse before running.',
      body: [ui.labelled('Skill name', name), ui.labelled('First step', kind), ui.labelled('What exactly', box, 'Use [Topic] for something I should ask for. Never enter passwords here.'), problem],
      first: name,
      acts: (close) => {
        const save = button('Create skill', async () => {
          if (save.disabled) return;
          save.disabled = true;
          try {
            const id = await call('create', { name: name.value, kind: kind.value, text: box.value });
            close(id);
          } catch (e) {
            problem.textContent = e.message;
            save.disabled = false;
          }
        }, 'main');
        return ui.acts({ other: button('Cancel', () => close(), 'quiet'), main: save });
      },
      onclose: async (id) => {
        if (!id || !el.isConnected) return;
        open.add(id);
        editing.add(id);
        await attempt(async () => {
          state = await call('list');
          draw();
          [...el.querySelectorAll('[data-add]')].find((x) => x.dataset.add === id)?.focus();
        });
      },
    });
  }

  /** Add at the end, the beginning or between two existing steps. */
  const adding = new Map(); // what is being written goes on where it was when the list changes
  function addRow(s) {
    const now = adding.get(s.id) || { kind: 'press', text: '', after: '' };
    const keep = (patch) => adding.set(s.id, Object.assign(now, patch));
    const box = field(now.text, `New step for ${s.name}`, { placeholder: hint(now.kind), maxlength: '2000', oninput: (e) => keep({ text: e.target.value }), onkeydown: (e) => e.key === 'Enter' && !e.isComposing && add() });
    const add = () => attempt(async () => {
      if (save.disabled) return;
      save.disabled = true;
      try {
        await call('add_step', { id: s.id, kind: now.kind, text: now.text, after: where.value === '' ? undefined : Number(where.value) });
        keep({ text: '', after: '' });
        box.value = '';
        where.value = '';
        box.focus();
      } finally {
        save.disabled = false;
      }
    });
    const kind = kinds(`Kind of the new step for ${s.name}`, now.kind, (value) => {
      keep({ kind: value });
      box.placeholder = hint(value);
      help.hidden = value !== 'checkpoint';
    });
    kind.setAttribute('data-add', s.id);
    const options = [['', 'At the end'], ['-1', 'At the start'], ...s.steps.slice(0, -1).map((x, i) => [String(i), `After ${i + 1}. ${x.text}`])];
    const where = h('select', { class: 'input', 'aria-label': 'Insert step', onchange: (e) => keep({ after: e.target.value }) },
      ...options.map(([value, label]) => h('option', { value, selected: now.after === value }, label)));
    const save = button('Add step', add);
    const help = h('p', { class: 'note', hidden: now.kind !== 'checkpoint' }, 'Use an exact visible label or full window title. A skill with checkpoints stops if any step fails. I won’t ask the model for a workaround.');
    return h('div', { class: 'sk-add' }, ui.labelled('Add a step', kind), ui.labelled('Position', where), help,
      ui.labelled('What exactly', box), save);
  }

  /** The open card of a job that he has a recipe for. */
  function recipeView(s) {
    const m = s.master, stages = m.stages || [], runs = m.runs || [], left = m.left || [], must = s.params.filter((p) => p.ask);
    const param = (p) => valueRow(ui, s, p, {
      value: filled.get(`${s.id} ${p.key}`),
      type: (value) => filled.set(`${s.id} ${p.key}`, value),
      set: (value) => attempt(() => call('param', { id: s.id, key: p.key, value })),
      ask: async (ask) => {
        const typed = !ask && !p.of && filled.get(`${s.id} ${p.key}`)?.trim(); // what stands there is what it shall be from now on
        if (!(await attempt(() => call('param', { id: s.id, key: p.key, ask, ...(typed ? { value: typed } : {}) })))) throw new Error('');
      },
    });
    const change = async (stage, what, name) => {
      if (what.remove && !(await really(`Remove “${name}”?`, 'I won’t do this part any more. To keep it for later, leave it out instead.', 'Remove it'))) return;
      await attempt(() => call('stage', { id: s.id, stage: stage.id, ...what }), what.remove ? 'Removed.' : what.skip ? 'I’ll leave that part out.' : what.ask ? 'I’ll ask you first.' : null);
    };
    const pictures = m.pictures > 0 && h('div', { class: 'sk-kept' }, h('p', {}, m.pictures === 1 ? 'I keep one picture of your screen for this, on this PC.' : `I keep ${m.pictures} pictures of your screen for this, on this PC.`),
      ui.sure('Delete pictures', 'I can still do the job, but find things less surely.', 'Delete them', () => attempt(() => call('forget_pictures', s.id), 'The pictures are gone.'), { kind: 'quiet' }));
    return h('div', { class: 'sk-recipe' },
      made.lead(m, s.params, h('ul', { class: 'sk-facts' },
        h('li', {}, made.sign('speak'), h('span', {}, `Say “do my ${lower(s.name)}${must.length ? ' for …' : ''}”`)),
        m.beside && h('li', {}, made.sign('window'), h('span', {}, 'You can go on working while I do this')))),
      s.params.length > 0 && made.part('What it needs', null, h('div', { class: 'sk-values' }, ...s.params.map(param))),
      h('div', { class: 'sk-go' }, h('p', { class: 'note' }, 'A try-out works on a copy and stops before it sends, buys, deletes or writes over anything.'), ui.acts({ other: button('Try it out', () => start(s, 'trial')), main: button('Do it', () => start(s), 'main') })),
      made.part('How I do it', ui.acts({ quiet: button('Rehearse', () => start(s, 'rehearse'), 'quiet'), other: button('Edit steps', () => edit(s), 'quiet') }),
        stages.length ? made.stages(s, stages, { ...folded(s.id, s), stage: change, edit: (at) => edit(s, at) }) : stepList(s.steps)),
      runs.length > 0 && made.part('How it went', ui.sure('Delete history', 'What I got better at stays.', 'Delete it', () => attempt(() => call('forget_history', s.id), 'The history is gone.'), { kind: 'quiet' }),
        ...made.history(runs, whole.has(s.id), () => (whole.add(s.id), draw()))),
      left.length > 0 && made.part('What I left out', null, h('p', { class: 'note' }, 'You did this too when you showed me. I took it for a detour.'), made.leftOut(left)),
      pictures);
  }
  /** Asks before something goes for good. */
  const really = (title, text, yes) => new Promise((done) => ui.dialog({ title, text, onclose: (value) => done(value === true), acts: (close) => ui.acts({ other: button('Keep it', () => close()), main: button(yes, () => close(true), 'danger') }) }));

  function skillCard(s) {
    const isOpen = open.has(s.id), edit = isOpen && editing.has(s.id), n = s.steps.length;
    const flip = (set) => () => (set.has(s.id) ? set.delete(s.id) : set.add(s.id), set === editing && open.add(s.id), draw());
    const must = s.params.filter((p) => p.ask);
    const checks = s.steps.filter((x) => x.kind === 'checkpoint').length;
    const sub = [`Say “do my ${lower(s.name)}${must.length ? ' for …' : ''}”`, n === 1 ? '1 step' : `${n} steps`,
      checks && `${checks} checkpoint${checks === 1 ? '' : 's'}`, s.runs ? `${times(s.runs)}, last on ${when(s.last)}` : s.from === 'file' ? 'from a file' : 'not used yet'].filter(Boolean).join(' · ');
    const view = Object.assign(keyed('Enter', button(isOpen ? 'Close' : 'View', () => { editing.delete(s.id); flip(open)(); }, 'quiet')), { ariaExpanded: String(isOpen) });
    const actions = edit ? [button('Done editing', flip(editing), 'main')] : [view, button('Rehearse', () => start(s, 'rehearse')), button('Do it', () => start(s), 'main')];
    const m = s.master;
    if (m && !edit) actions.splice(1, 2, ...(isOpen ? [] : [button('Do it', () => start(s), 'main')]));
    const top = row({ mark: icon(...ICONS[checks ? 'shield' : 'skill']), title: upper(s.name), sub: !m ? sub : isOpen && (s.about || m.said?.[0]) === m.said?.[0] ? '' : s.about || m.said?.[0] || sub, acts: actions });
    if (m) top.querySelector('.grow').append(h('div', { class: 'sk-state' }, !isOpen && made.grade(m), s.from === 'file' && h('span', { class: 'tag' }, 'From a file'), made.last(m.runs?.[0])));
    const card = h('section', { class: `group sk-card${isOpen ? ' sk-open' : ''}` }, h('div', { class: 'card' },
      !isOpen && made.cover(s),
      top,
      s.better && h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Part of it went another way last time. Do it like that from now on?'), h('div', { class: 'sub' }, change(s.steps, s.better))), h('div', { class: 'acts' }, button('Leave it', () => attempt(() => call('better', { id: s.id, yes: false })), 'quiet'), button('Yes, like that', () => attempt(() => call('better', { id: s.id, yes: true }), 'It will go like that from now on.'), 'main'))),
      isOpen && !edit && m && recipeView(s),
      isOpen && !edit && !m && [s.about && h('p', { class: 'note about' }, s.about), ...s.params.map((p) => paramRow(s, p, false)), stepList(s.steps)].filter(Boolean),
      isOpen && edit && editRows(s),
      isOpen && h('div', { class: 'row' }, ui.acts({
        away: keyed('Delete', button('Delete', async () => {
          const way = ui.undone(card, `Deleted: ${upper(s.name)}`, () => attempt(() => call('undo')));
          if (!(await attempt(() => call('remove', s.id), true))) way.replaceWith(card);
        }, 'quiet')),
        quiet: [
          edit && s.changed && button('Undo the last change', () => attempt(() => call('step_back', s.id), 'As it was before the last change.'), 'quiet'),
          button('Save as a file', () => attempt(() => call('export', s.id), 'Saved. What you filled in last time is not in it.'), 'quiet'),
        ],
        other: m && !edit ? button('Show me again', () => attempt(() => call('again', s.id))) : button(edit ? 'Done' : 'Edit', flip(editing)),
      }))));
    return card;
  }

  const mine = h('div', { class: 'ones sk-shelf' }); // stays, and with it the way back after one went
  function draw() {
    const at = document.activeElement?.getAttribute?.('aria-label'); // typing goes on where it was
    const parts = [head('Skills', 'Show me once or build a skill step by step. Rehearse it here without opening apps or changing anything.')];
    parts.push(h('div', { class: 'bar' },
      button(state.watching ? 'Stop watching' : 'Teach me something', () => attempt(() => call(state.watching ? 'stop' : 'teach', '')), state.watching ? 'main' : 'flow'),
      !state.watching && button('Build a skill', createSkill),
      button('Add from a file', () => attempt(() => call('import')))));
    if (state.watching) parts.push(group('', row({ mark: icon(...PATHS.eye), title: 'I’m watching', sub: 'Say “Add a checkpoint for Save” to require a label at this point. Press Stop in the small window or say “that’s it” when done.' })));
    if (state.missed) parts.push(group('', row({ mark: icon(...PATHS.eye), title: 'I didn’t see anything there that I could do again', sub: 'Press Teach me something and do it once more. I need to see clicks or typing.' })));
    if (state.incoming) parts.push(incomingCard(state.incoming));
    if (state.draft) parts.push(draftCard(state.draft));
    ui.list(mine, state.skills.map((s) => ({ ...s, isOpen: open.has(s.id), edit: editing.has(s.id), whole: whole.has(s.id), round: rounds.get(s.id) })), (s) => s.id, skillCard);
    if (mine.children.length) parts.push(h('h2', { class: 'h2' }, 'What I can do for you'), mine);
    else if (!state.draft && !state.incoming && !state.watching) parts.push(group('', empty('You haven’t taught me anything yet', 'Show me something once, and I do it by myself from then on.', { ghost: [[icon(...ICONS.skill), 'Weekly invoice'], [icon(...ICONS.skill), 'Monday report']] })));
    if (state.ready.length) parts.push(group('Ready to use', state.ready.map((r) => row({ mark: icon(...ICONS[SIGNS[r.name.toLowerCase()] || 'spark']), title: r.name, sub: r.about, acts: [button('Add', () => attempt(() => call('add', r.name), `Added. Say “${lower(r.name)}”.`))] }))));
    parts.push(notes('Good to know', [
      [icon(...ICONS.lock), 'Local rehearsal', 'I check your steps and fill in the blanks on this PC. I can only check the real screen during a run.'],
      [icon(...ICONS.cloud), 'Checkpoints', 'Add “Check before continuing” to make me stop if a step fails. Otherwise I may ask OpenAI to help using the steps and a screen picture.'],
      [icon(...ICONS.shield), 'I still ask first', 'Before sending, buying and deleting, unless you switched that off in the settings.']]));
    el.replaceChildren(...parts);
    if (at) [...el.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === at)?.focus();
  }
  // A field that is left with a press on a button changes the list; the button has to be there still when the mouse comes up.
  let pressed = false, late = false;
  el.addEventListener('pointerdown', () => {
    if (pressed) return;
    pressed = true;
    const up = () => {
      for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, up, true);
      setTimeout(() => ((pressed = false), late && el.isConnected && draw(), (late = false)), 0); // after the click
    };
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, up, true);
  });
  on((s) => {
    state = s;
    for (const x of s.skills) for (const p of x.params) if (!p.ask && filled.get(`${x.id} ${p.key}`) === p.value && x.master) filled.delete(`${x.id} ${p.key}`);
    if (pressed) late = true;
    else draw();
  });
  draw();
}
