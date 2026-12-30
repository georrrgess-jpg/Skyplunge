// A taught job as a recipe: how well he can do it, what he understood, its parts with the way he takes and how he knows
// that it worked, how it went, and what he left out. Only draws; what a press does comes from skills.js.
import { ICONS } from '../icons.js';

const WAYS = { disk: 'folder', kit: 'bolt', office: 'page', menu: 'menu', keys: 'keyboard', settings: 'settings', shown: 'hand' };
const DOTS = { learned: 1, practised: 2, mastered: 3 }, WORDS = { learned: 'Learned', practised: 'Practised', mastered: 'Mastered' };
const PICTURE = /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/=\s]+$/i; // a skill may come from somebody else, and nothing is fetched for it
const FEW = 5, FULL = 5; // good runs in a row, see ../../main/master/grade.js
const DAY = 864e5;

export const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ended = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "today at 2:05 PM", "yesterday at …", "on 3 May" */
export function day(at, now = Date.now()) {
  const start = new Date(now).setHours(0, 0, 0, 0), before = new Date(start - DAY / 2).setHours(0, 0, 0, 0); // half a day, since a day may have 23 hours
  if (at >= before) return `${at >= start ? 'today' : 'yesterday'} at ${clock(at)}`;
  return `on ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
export function seconds(ms) {
  if (!(ms > 0)) return '';
  if (ms < 1000) return 'under a second';
  const s = Math.round(ms / 1000), min = Math.floor(s / 60);
  if (s < 90) return s === 1 ? '1 second' : `${s} seconds`;
  return s % 60 ? `${min} min ${s % 60} s` : `${min} minutes`;
}
/** What he needed help with, said by himself. */
export const helped = (s) => (!s ? '' : /^asked the model/i.test(s) ? 'I had to ask OpenAI what to do' : `I ${s.replace(/^I\s+/, '')}`);

export function recipe(ui) {
  const { h, icon, button } = ui;
  const sign = (name) => icon(...(ICONS[name] || ICONS.hand));
  const hearing = (text) => h('span', { class: 'only-read' }, text);

  const careful = () => h('span', { class: 'tag signed bad' }, sign('warn'), 'Careful');

  /** "Export as {Name}": what changes from time to time is lit. */
  function named(text, params = []) {
    return String(text || '').split(/(\{[^{}]{1,60}\})/).filter(Boolean).map((bit) => {
      const key = /^\{(.+)\}$/.exec(bit)?.[1].toLowerCase();
      if (!key) return bit;
      const p = params.find((x) => x.key?.toLowerCase() === key || x.label?.toLowerCase() === key);
      return h('span', { class: 'sk-gap' }, p?.label || upper(key.replaceAll('_', ' ')));
    });
  }
  const plainName = (text, params) => named(text, params).map((x) => (typeof x === 'string' ? x : x.textContent)).join('');

  function grade(m) {
    const n = DOTS[m.grade] || 1;
    return h('span', { class: `sk-grade sk-${m.grade}` }, h('span', { class: 'sk-dots', 'aria-hidden': 'true' }, ...[1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' }))), h('span', {}, m.gradeText || WORDS[m.grade] || WORDS.learned));
  }

  /** How sure he is, as the good runs in a row out of the five that make a master. The words beside it say the same. */
  const sure = (m) => (m.runs?.[0] && !m.runs[0].ok ? 'bad' : DOTS[m.grade] === 3 ? 'good' : m.streak ? 'half' : 'new');
  const row = (m) => Math.min(FULL, m.streak || 0);
  const ring = (m) => { const el = h('div', { class: `sk-ring sk-is-${sure(m)}`, 'aria-hidden': 'true' }, h('b', {}, String(row(m))), h('small', {}, `of ${FULL}`)); el.style.setProperty('--part', String((row(m) / FULL) * 100)); return el; };
  /** The parts with a picture, the last one first: that is what comes of it. */
  const shots = (m) => (m?.stages || []).filter((x) => PICTURE.test(x.pic || '') && !x.skip).reverse();
  /** What stands over a closed job: the last screen of it, or its sign. */
  function cover(s) {
    const m = s.master, pics = shots(m).map((x) => x.pic), img = pics.length > 0 && h('img', { src: pics.shift(), alt: '' });
    if (img) img.addEventListener('error', () => (pics.length ? (img.src = pics.shift()) : img.replaceWith(sign('skill')))); // one that is torn: the one before it
    return h('div', { class: 'sk-cover', 'aria-hidden': 'true' }, img || sign('skill'), m && h('span', { class: `sk-pill sk-is-${sure(m)}` }, `${row(m)} of ${FULL}`));
  }
  /** The head of an opened job: its screen, how sure he is, and what he understood. */
  function lead(m, params, more) {
    const all = shots(m), shot = all.length > 0 && h('div', { class: 'sk-shot' }), next = () => {
      const stage = all.shift(), key = stage && picture(stage, plainName(stage.name, params));
      key?.querySelector('img').addEventListener('error', next);
      key ? shot.replaceChildren(key) : shot.remove();
    };
    if (shot) next();
    return h('div', { class: 'sk-lead' }, shot,
      h('div', { class: 'sk-verdict' },
        h('div', { class: 'sk-sum' }, ring(m), h('div', {}, h('strong', {}, m.gradeText || WORDS[m.grade] || WORDS.learned), m.next && h('p', {}, ended(m.next)))),
        understood(m), more));
  }

  const part = (title, act, ...body) => h('section', { class: 'sk-part' }, h('header', {}, h('h3', {}, title), act), ...body);
  const understood = (m) => (m.said?.length ? h('div', { class: 'sk-said' }, ...m.said.map((t) => h('p', {}, t))) : null);

  function picture(stage, name) {
    if (!PICTURE.test(stage.pic || '')) return null;
    const small = h('img', { src: stage.pic, alt: '' }), key = h('button', { class: 'sk-pic', type: 'button', 'aria-label': `See the picture larger: ${name}`, onclick: large }, small);
    small.addEventListener('error', () => key.remove()); // rather none than a torn one
    function large() {
      ui.dialog({ title: name, wide: true, body: h('img', { class: 'sk-large', src: stage.pic, alt: `The screen when you showed me “${name}”` }), acts: (close) => ui.acts({ main: button('Close', () => close(), 'main') }) });
    }
    return key;
  }

  /** The numbers go on from the part before, as in the editor. */
  const counted = (list, from) => ((list.style.counterReset = `step ${from}`), list);

  /**
   * The parts of the job, one below the other.
   * @param skill { steps, params }  @param on { stage(stage, change), steps: (from, to) => the single steps, edit(at), isOpen(id), fold(id, open) }; without stage() there is nothing to change
   */
  function stages(skill, list, on) {
    return h('ol', { class: 'sk-stages' }, ...list.map((stage, i) => {
      const name = plainName(stage.name, skill.params), from = Math.max(0, stage.from || 0), to = Math.min(skill.steps.length, stage.to ?? 0), n = to - from;
      const more = on.stage && h('button', { class: 'btn quiet sk-more', type: 'button', 'aria-haspopup': 'menu', 'aria-label': `Change part ${i + 1}: ${name}`, title: 'Change this part', onclick: () => ui.menu(more, [
        { text: stage.skip ? 'Do this part again' : 'Leave this part out', icon: sign(stage.skip ? 'undo' : 'minus'), run: () => on.stage(stage, { skip: !stage.skip }) },
        { text: stage.ask ? 'Don’t ask me each time' : 'Always ask me first', icon: sign('speak'), run: () => on.stage(stage, { ask: !stage.ask }) },
        on.edit && n > 0 && { text: 'Change its steps', icon: sign('writing'), run: () => on.edit(from) },
        null,
        { text: 'Remove this part', icon: sign('bin'), danger: true, off: list.length === 1, run: () => on.stage(stage, { remove: true }, name) },
      ].filter((x) => x !== false)) }, icon(...ICONS.more));
      const proof = (stage.proof || []).filter(Boolean);
      const fold = n > 0 && h('details', { class: 'sk-fold', open: !!on.isOpen?.(stage.id), ontoggle: (e) => on.fold?.(stage.id, e.currentTarget.open) }, h('summary', {}, h('span', {}, n === 1 ? 'The one step' : `The ${n} steps`), hearing(` of: ${name}`), icon(...ICONS.chevron)), counted(on.steps(from, to), from));
      return h('li', { class: stage.skip ? 'sk-skipped' : null },
        h('div', { class: 'sk-body' },
          h('div', { class: 'sk-name' }, h('strong', {}, ...named(stage.name, skill.params)),
            stage.risky && careful(),
            stage.skip && h('span', { class: 'tag' }, 'Left out'),
            stage.ask && !stage.skip && h('span', { class: 'tag' }, 'Asks you first')),
          stage.way?.text && h('p', { class: 'sk-way' }, sign(WAYS[stage.way.by]), h('span', {}, hearing('How: '), upper(stage.way.text))),
          ...proof.map((p) => h('p', { class: 'sk-proof' }, sign('check'), h('span', {}, 'I check: ', p))),
          fold),
        picture(stage, name), more);
    }));
  }

  /** How it went, newest first. */
  function history(runs, all, showAll) {
    const line = (r) => {
      const facts = [r.trial && 'try-out', r.count > 1 && `${r.count} in one go`, seconds(r.ms)].filter(Boolean).join(' · ');
      return h('li', { class: r.ok ? null : 'sk-failed' }, sign(r.ok ? 'check' : 'warn'),
        h('div', {},
          h('div', { class: 'sk-what' }, h('strong', {}, r.what || (r.ok ? 'Done' : 'Not done')), h('span', {}, [upper(day(r.at)), facts].filter(Boolean).join(' · '))),
          !r.ok && h('p', { class: 'sk-why' }, `It didn’t work. ${r.why ? ended(upper(r.why)) : 'I don’t know why.'}`),
          r.helped && h('p', {}, ended(helped(r.helped)))));
    };
    return [h('ul', { class: 'sk-runs' }, ...(all ? runs : runs.slice(0, FEW)).map(line)), !all && runs.length > FEW && button(`Show all ${runs.length}`, showAll, 'quiet')].filter(Boolean);
  }

  const leftOut = (list) => h('ul', { class: 'sk-left' }, ...list.map((t) => h('li', {}, t)));

  /** The last run in a few words, for the closed card. */
  const last = (r) => (r ? h('span', { class: `sk-last${r.ok ? '' : ' bad'}` }, r.ok ? `Last done ${day(r.at)}` : `Didn’t work ${day(r.at)}`) : null);

  return { grade, cover, lead, understood, part, stages, history, leftOut, last, sign, careful, plainName };
}
