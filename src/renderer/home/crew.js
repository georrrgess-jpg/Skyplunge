// The page "Workshop": every job that is going on, as it goes on. Above, the large job as a line of stages with what was asked
// meanwhile (crew-flow.js), as in the full view; each job has its own colour there and here. On the stage is the window that one of them works in, with
// Bob at the very place where he presses and types; below it all of them, each with a small view of its own window, tied
// together where one waits for another; and below those what they have brought (results.js), folded away, except for what waits for a last step of theirs.
// Everything from windows and pages goes in as text or as a picture.
import { ICONS } from '../icons.js';
import { Bob } from '../bob.js';
import { CURVE, flows, place, renew, swapText } from '../motion.js';
import { hueOf } from '../deck-logic.js';
import { flow } from './crew-flow.js';
import { cents, results, time } from './results.js';
import { points } from './score.js';

// How each kind of work is called, its sign, and what he is seen doing at it. One that is new here counts as work behind the windows.
const KIND = {
  web: { name: 'On the web', tag: 'Web', icon: 'globe', act: 'search' },
  pc: { name: 'Behind your windows', tag: 'Behind', icon: 'window', act: 'windows' },
  think: { name: 'Writing and thinking', tag: 'Writing', icon: 'text', act: 'write' },
  hands: { name: 'With the mouse', tag: 'Mouse', icon: 'hand', act: '' },
  craft: { name: 'In the Studio', tag: 'Studio', icon: 'studio', act: 'build' }, // what it shows is the newest version of what it makes, and no window
};
const PROGRAM = { files: 'files', word: 'write', excel: 'maths', slides: 'chart', outlook: 'mail' };
const SAYS = { working: 'Working', waiting: 'Waiting for a turn', after: 'Waiting for another job', polite: 'Waiting for the mouse', paused: 'Paused', asking: 'Needs your approval', yours: 'Your turn', answer: 'Waiting for your answer', resume: 'Ready to resume', done: 'Done', failed: 'Didn’t finish' };
const LAMP = { working: 'lit', asking: 'ask', yours: 'ask', answer: 'ask', done: 'ready', failed: 'bad' };
const BUSY = new Set(['working', 'asking', 'yours']);
const NEEDS_YOU = new Set(['asking', 'yours', 'answer']);
const FIRST = 'Find three hotels in Rome under 150, put them in a sheet, and tidy my downloads';
const CHANGE = 'Change this job';
const FRESH_MS = 1600; // so long a press still shows

const CLOSER = 1.35; // how much nearer the small views are than the whole window
const isPicture = (src) => typeof src === 'string' && /^data:image\/(?:jpeg|png);base64,/.test(src);

/** The colour that Bob himself has just now. */
const bobsOwn = () => globalThis.getComputedStyle?.(document.documentElement).getPropertyValue('--bob').trim() || '#FFB020';

export async function mount(el, { call, on, ui, go: leadTo, open, ask: other }) {
  const { h, icon, head, button, toast, empty, calm } = ui;
  let gone = false;
  const tried = (fn) => async (...a) => {
    try {
      return await fn(...a);
    } catch (e) {
      if (!gone) toast(e.message);
    }
  };
  const ask = (name, data) => tried(async () => draw(await call(name, data)))();
  const flowing = flow({ call: async (...a) => { const got = await call(...a); if (got?.jobs) draw(got); }, tried });
  const OWN = bobsOwn(), hue = (job) => (job.id === now?.main || job.kind === 'hands' ? OWN : hueOf(job.id));
  const small = (sign, title, onclick, kind = '') => h('button', { class: `icon-btn ${kind}`.trim(), title, 'aria-label': title, onclick }, icon(...sign));
  const PAUSE = ['M9 6.5v11', 'M15 6.5v11'], PLAY = ['M8.500 6l9 6-9 6z'];

  let now = null, chosen = open || '', followed = ''; // the job on the stage: picked by hand, or else the liveliest
  const shots = new Map(), minis = new Map(); // pictures, and the small Bobs on the cards

  // --- telling him ---------------------------------------------------------------------
  const wish = h('textarea', { class: 'input', rows: '2', maxlength: '4000', autocomplete: 'off', 'aria-label': 'What should I get done?', placeholder: FIRST });
  // Keep the field editable while sending. Even retyping the same words counts as a new draft.
  function sendButton(input, id) {
    const start = input === wish;
    let edits = 0;
    input.addEventListener('input', () => {
      edits++;
      if (!start && input.placeholder !== CHANGE) input.placeholder = CHANGE;
    });
    const submit = tried(async () => {
      if (gone || !input.isConnected || send.getAttribute('aria-busy')) return;
      if (!start) {
        const job = onStage();
        if (!job?.can.tell || job.id !== id) return;
      }
      const text = input.value, sent = edits, before = now;
      if (!text.trim()) return input.focus();
      const state = await ui.busy(send, () => start ? call('start', { text: text.trim() }) : call('tell', { id, text }));
      if (gone) return;
      if (sent === edits && input.value === text) input.value = '';
      if (now === before) draw(state); // a live update may have retired this job or changed the question
      if (!start && input.isConnected) {
        // Keep Pause and Stop reachable even at high zoom. A late receipt
        // must not change a new edit or another job's message field.
        if (sent === edits && !input.value) input.placeholder = 'Update sent';
        ui.tell('Update sent. I’ll read it before the next step.');
      }
    });
    const send = start ? button('Get it done', submit, 'flow') : button('Tell it', submit);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.keyCode === 229 || (start && e.shiftKey)) return;
      e.preventDefault();
      if (!e.repeat) submit();
    });
    return send;
  }
  const go = sendButton(wish);
  const desk = h('div', { class: 'cw-ask' }, wish, h('div', { class: 'cw-ask-foot' }, h('span', {}, icon(...ICONS.flow), 'Ask for several things in one go. I do them side by side.'), go));

  // --- the stage ---------------------------------------------------------------------------
  const picture = h('img', { alt: '', class: 'cw-shot' }), paper = h('div', { class: 'cw-paper' }), sheet = h('div', { class: 'cw-sheet', 'aria-hidden': 'true' }), trail = h('i', { class: 'cw-ring' });
  const bubble = h('span', { class: 'cw-bubble' }), face = h('canvas', {}), him = h('div', { class: 'cw-him' }, face, bubble);
  const glass = h('div', { class: 'cw-glass' }, picture, paper, sheet, trail, him), plate = h('div', { class: 'cw-plate' }), side = h('div', { class: 'cw-side' });
  const stage = h('section', { class: 'cw-stage ground', 'aria-label': 'What I’m doing now' }, h('div', { class: 'cw-screen' }, plate, glass), side);
  const bob = new Bob(face, { size: 92, body: 0.62 });
  let spotAt = 0, resting = null;

  /** Where the picture lies on the glass, as it keeps its shape. */
  function box() {
    const W = glass.clientWidth, H = glass.clientHeight, w = picture.naturalWidth, hh = picture.naturalHeight;
    if (!w || picture.hidden) return { x: 0, y: 0, w: W, h: H };
    const k = Math.min(W / w, H / hh);
    return { x: (W - w * k) / 2, y: 0, w: w * k, h: hh * k };
  }
  function move(x, y) {
    him.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }
  /** He goes to where the work is, stops a little beside it, and shows what he does there. */
  function at(job) {
    const { spot } = job, b = box();
    if (!spot || !isPicture(shots.get(job.id))) {
      const writing = !paper.hidden && paper.querySelector('span');
      if (writing) {
        const r = [...writing.getClientRects()].at(-1), g = glass.getBoundingClientRect();
        move(Math.min(glass.clientWidth - 70, r.right - g.left + 40), Math.min(glass.clientHeight - 60, r.bottom - g.top + 26));
      } else move(glass.clientWidth * 0.84, glass.clientHeight * 0.76);
      bubble.hidden = true;
      return;
    }
    const x = b.x + Math.min(1, Math.max(0, spot.x)) * b.w, y = b.y + Math.min(1, Math.max(0, spot.y)) * b.h;
    const right = x < b.x + b.w * 0.72;
    move(Math.min(glass.clientWidth - 40, Math.max(40, x + (right ? 44 : -44))), Math.min(glass.clientHeight - 40, Math.max(34, y + 16)));
    bob.lookAt(right ? -0.9 : 0.9, -0.3);
    if (spot.at === spotAt) return;
    spotAt = spot.at;
    trail.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
    if (spot.act && Date.now() - spot.at < FRESH_MS + 1500 && !calm()) {
      trail.getAnimations().forEach((a) => a.cancel());
      trail.animate([{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 0.7, offset: 0.35 }, { opacity: 0, scale: 1.9 }], { duration: 900, delay: 320, easing: CURVE.out });
    }
    bubble.textContent = spot.act === 'type' ? spot.text : '';
    bubble.hidden = !bubble.textContent;
    him.classList.toggle('left', !right);
    clearTimeout(resting);
    resting = setTimeout(() => (bubble.hidden = true), 4200);
  }

  const doing = (job) => ({ name: PROGRAM[job.program] || (job.state === 'polite' ? 'wait' : KIND[job.kind].act) });
  const moodOf = (state) => ({ working: 'acting', asking: 'asking', yours: 'asking', done: 'done', failed: 'error', paused: 'muted' })[state] || 'ready';

  function acts(job, large = false) {
    const { can, id } = job, out = [];
    const put = (text, sign, fn, kind) => out.push(large ? button(text, fn, kind) : small(sign, text, fn, kind === 'danger' ? 'danger' : ''));
    if (can.on) put('Carry on', ICONS.next, () => ask('on', id));
    if (can.move) put('Finish it behind my windows', ICONS.window, () => ask('move', id));
    if (can.now) put('Do it now', PLAY, () => ask('now', id));
    if (can.pause) job.state === 'paused' ? put('Resume', PLAY, () => ask('resume', id)) : put('Pause', PAUSE, () => ask('pause', id));
    if (can.first && !can.now) put('Do this first', ICONS.up, () => ask('first', id));
    if (large && can.show) put('Show the window', ICONS.open, () => tried(() => call('show', id))());
    if (job.kind !== 'hands' || job.can.pause || large) large ? out.unshift(button('Stop', () => ask('drop', id), 'quiet danger')) : put('Stop', ICONS.close, () => ask('drop', id));
    return out;
  }

  const tell = h('div', { class: 'cw-tell' }), drafts = new Map();
  const timeline = h('ol', { class: 'cw-steps', 'aria-label': 'Steps so far' }), about = h('div', { class: 'cw-about' }), keys = h('div', { class: 'cw-keys' });
  /** What leaves takes its words along: they are gone as soon as that has been seen to. */
  const emptied = (box) => queueMicrotask(() => box.hidden && box.replaceChildren());
  const question = h('div', { class: 'cw-question', hidden: true, role: 'group', 'aria-labelledby': 'cw-prompt' });
  const links = h('div', { class: 'cw-links', hidden: true });
  side.append(about, question, links, timeline, tell, keys);

  // Each editable job owns its input, undo history and pending send. Switching jobs detaches it.
  function drawTell(job) {
    tell.hidden = !job?.can.tell;
    if (tell.hidden) return emptied(tell);
    let draft = drafts.get(job.id);
    if (!draft) {
      const input = h('input', { class: 'input', maxlength: '1000', autocomplete: 'off', 'aria-label': 'Change something about this job', 'aria-describedby': 'cw-job' });
      draft = { input, send: sendButton(input, job.id) };
      drafts.set(job.id, draft);
    }
    if (tell.firstElementChild !== draft.input) {
      draft.input.placeholder = CHANGE;
      tell.replaceChildren(draft.input, draft.send);
    }
  }

  // The usual question takes precedence. Its id and a helper's id can be the same.
  let promptKey = null;
  function drawQuestion(job) {
    const up = job && (!now.ask?.job || now.ask.job === job.id) && now.ask, q = up || (job?.question ? { id: job.question, question: job.step } : null);
    const to = up ? 'answer' : 'reply', key = q && JSON.stringify([to, job.id, q.id, q.question]);
    if (key === promptKey) return;
    promptKey = key;
    question.hidden = !q;
    if (!q) return emptied(question);
    const since = performance.now();
    const respond = (yes) => tried((e) => {
      // What lay under the pointer a moment ago was another button: nobody has read this question yet.
      if (e?.detail && performance.now() - since < 250) return;
      if (gone || !question.contains(choices) || choices.getAttribute('aria-busy')) return;
      return ui.busy(choices, () => call(to, { id: q.id, yes }));
    });
    const choices = ui.acts({ other: button('No', respond(false)), main: button('Yes', respond(true), 'main') });
    question.replaceChildren(h('b', { id: 'cw-prompt' }, q.question), choices);
  }

  const onStage = () => now?.jobs.find((j) => j.id === chosen) || now?.jobs.find((j) => j.id === followed) || null;
  const attention = (j) => NEEDS_YOU.has(j.state) || now.ask?.job === j.id;
  function pickJob(id, focus = false) {
    if (gone || !now.jobs.some((j) => j.id === id)) return;
    chosen = id;
    draw(now);
    if (focus) {
      const heading = about.querySelector('h2');
      heading?.focus({ preventScroll: true });
      about.scrollIntoView({ block: 'nearest' });
    }
    if (!document.hidden) call('look', id).catch(() => {});
  }
  /** Of those that work, the one that has just done something; but it does not jump about. */
  function follow() {
    const { jobs } = now, there = jobs.find((j) => j.id === followed);
    if (there && (BUSY.has(there.state) || attention(there) || side.contains(document.activeElement))) return;
    const next = jobs.find(attention) || jobs.filter((j) => j.state === 'working').sort((a, b) => (b.spot?.at || 0) - (a.spot?.at || 0))[0] || jobs[0];
    followed = next?.id || '';
  }

  /** How far something in the Studio has come: its newest version, and how good it is. The picture comes by itself with each new one. */
  const making = new Map();
  function drawMaking(job) {
    const m = making.get(job.id), key = `${job.state}|${job.step}|${job.steps.length}`;
    if (m?.key === key) return;
    making.set(job.id, { ...m, key });
    other('studio', 'job', job.id).then((got) => {
      if (gone || !got || got.made) return;
      making.set(job.id, { key, ...got });
      if (isPicture(got.src)) shots.set(job.id, got.src);
      if (onStage()?.id === job.id) drawStage();
      look(job.id);
    }, () => {});
  }
  /** Where it is being done: the window or page by name, or the program and which version it is at. */
  function placeOf(job) {
    if (job.kind !== 'craft') return job.place || KIND[job.kind].name;
    const m = making.get(job.id);
    return [m?.toolName || KIND.craft.name, m?.version > 0 && `version ${m.version}`, Number.isFinite(m?.score) && `${points(m.score)} out of 10`].filter(Boolean).join('  ·  ');
  }
  /** What there is to see of a job that has no window. */
  function scenery(job) {
    const src = shots.get(job.id), pictured = isPicture(src) && !['files'].includes(job.program);
    picture.hidden = !pictured;
    if (!pictured) picture.removeAttribute('src');
    if (pictured && picture.src !== src) picture.src = src;
    const text = !pictured && job.written;
    paper.hidden = !text;
    if (text) {
      const lines = text.replace(/[*_`#]+/g, '').split('\n').filter((l) => l.trim()).slice(-9);
      paper.replaceChildren(...lines.map((l, i) => h('p', {}, i === lines.length - 1 ? h('span', {}, l.slice(-260)) : l.slice(-260))));
    }
    sheet.hidden = pictured || !!text;
    if (!sheet.hidden && sheet.dataset.of !== shapeOf(job)) sheet.replaceChildren(...shape((sheet.dataset.of = shapeOf(job)), 7));
  }
  /** What a window of this kind looks like from afar, for as long as there is no picture of it: a page, or a list of files. */
  const shapeOf = (job) => (job.kind === 'pc' && (!job.program || job.program === 'files') ? 'files' : 'page');
  const shape = (what, n) => Array.from({ length: n }, () => (what === 'files' ? h('p', {}, icon(...ICONS.page), h('i', {})) : h('i', {})));

  /** Show every blocker by name. Sharing a resource makes a job wait but never cancels it. */
  function drawLinks(job) {
    const before = now.jobs.filter((j) => job.after.includes(j.id) || job.sharedWith === j.id);
    const affected = new Set([job.id]);
    for (const id of affected) for (const j of now.jobs) if (j.after.includes(id)) affected.add(j.id);
    const count = affected.size - 1, key = JSON.stringify([job.id, before.map((j) => [j.id, j.title]), count]);
    if (links.dataset.of === key) return;
    links.dataset.of = key;
    links.hidden = !before.length && !count;
    links.replaceChildren(...[
      before.length && h('div', {}, h('span', {}, 'Waiting for'), ...before.map((j) =>
        h('button', { 'aria-label': `Watch “${j.title}”`, onclick: () => pickJob(j.id, true) }, j.title))),
      count && h('p', {}, `Stopping this also stops ${count} dependent job${count === 1 ? '' : 's'}.`),
    ].filter(Boolean));
  }

  function drawStage() {
    const job = onStage();
    stage.hidden = !job;
    if (!job) return queueMicrotask(() => { // likewise
      if (!stage.hidden) return;
      drawTell(job);
      drawQuestion(job);
      picture.removeAttribute('src');
      paper.replaceChildren();
      bubble.textContent = '';
      links.replaceChildren();
      delete links.dataset.of;
    });
    drawTell(job);
    drawQuestion(job);
    const kind = KIND[job.kind];
    renew(plate, [icon(...ICONS[kind.icon]), h('span', { class: job.kind === 'web' ? 'cw-address' : '' }, placeOf(job))]);
    if (job.kind === 'craft') drawMaking(job);
    scenery(job);
    stage.style.setProperty('--hue', (bob.accent = hue(job)));
    bob.setState(moodOf(job.state));
    bob.setDoing(BUSY.has(job.state) ? doing(job) : null);
    timeline.hidden = job.id === now.main && !!now.plan; // the line above says it
    const heading = JSON.stringify([job.id, job.state, job.title]);
    if (about.dataset.of !== heading) {
      about.dataset.of = heading;
      about.replaceChildren(h('p', {}, h('i', { class: `lamp ${LAMP[job.state] || 'hollow'}` }), SAYS[job.state]), h('h2', { id: 'cw-job', tabindex: '-1' }, job.title));
    }
    drawLinks(job);
    // The step he is at closes the list of those before it, and is said nowhere else.
    const steps = (job.step && !job.question && job.steps.at(-1) !== job.step ? [...job.steps, job.step] : job.steps).slice(-6), of = `${job.id}|${job.state}|${steps.join('|')}`;
    if (timeline.dataset.of !== of) {
      const there = timeline.dataset.of?.startsWith(`${job.id}|`) ? [...timeline.children] : []; // the same step of the same job stays the line it was
      timeline.dataset.of = of;
      place(timeline, steps.map((s, i) => {
        const at = there.findIndex((x) => x.textContent === s), li = at < 0 ? h('li', {}, s) : there.splice(at, 1)[0];
        li.className = i === steps.length - 1 && BUSY.has(job.state) ? 'now' : '';
        return li;
      }));
    }
    if (keys.dataset.of !== JSON.stringify([job.id, job.can, job.state])) {
      const same = keys.dataset.of?.startsWith(JSON.stringify([job.id]).slice(0, -1) + ',');
      keys.dataset.of = JSON.stringify([job.id, job.can, job.state]);
      if (same) renew(keys, acts(job, true));
      else keys.replaceChildren(...acts(job, true)); // “Stop” of another job looks the same, and is another button
    }
    requestAnimationFrame(() => { if (!gone && job === onStage()) at(job); });
  }
  picture.addEventListener('load', () => onStage() && at(onStage()));

  // --- all of them, tied together -----------------------------------------------------------------
  const board = h('div', { class: 'cw-board' }), wires = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), columns = h('div', { class: 'cw-columns' }), free = h('div', { class: 'cw-free' });
  wires.setAttribute('aria-hidden', 'true');
  wires.classList.add('cw-wires');
  board.append(wires, columns, free);
  const cards = new Map(); // job id -> its card

  /** What it waits for, by name: in a narrow window there are no lines to follow. */
  function waits(job) {
    const first = job.state === 'after' && now.jobs.find((j) => job.after.includes(j.id) || job.sharedWith === j.id);
    if (job.state === 'waiting' && job.step) return job.step;
    if (job.state === 'waiting' && job.kind !== 'hands') return 'Waits for a free place';
    return first ? `Waits for “${first.title}”` : SAYS[job.state];
  }

  function mini(job) {
    let m = minis.get(job.id);
    if (!m) {
      const canvas = h('canvas', {});
      m = { canvas, bob: new Bob(canvas, { size: 46, body: 0.66, accent: hue(job) }), him: h('span', { class: 'cw-small' }, canvas), img: h('img', { alt: '' }), scene: h('div', { class: 'cw-scene', 'aria-hidden': 'true' }) };
      m.view = h('div', { class: 'cw-view' }, m.scene, m.img, m.him);
      m.img.addEventListener('load', () => look(job.id));
      minis.set(job.id, m);
    }
    m.bob.setState(moodOf(job.state));
    m.bob.setDoing(BUSY.has(job.state) ? doing(job) : null);
    return m;
  }

  /** The small view of one job: a piece of its window, near enough to read, that goes along with him. */
  function look(id) {
    const m = minis.get(id), job = now?.jobs.find((j) => j.id === id);
    if (!m || !job || !m.view.isConnected) return;
    const src = shots.get(id), seen = isPicture(src) && job.program !== 'files', W = m.view.clientWidth, H = m.view.clientHeight;
    m.img.hidden = !seen;
    m.scene.hidden = seen;
    if (!seen) {
      m.img.removeAttribute('src');
      const text = (job.written || '').replace(/[*_`#]+/g, '').split('\n').filter((l) => l.trim()).slice(-4), of = text.join('|') || shapeOf(job);
      m.scene.className = `cw-scene ${text.length ? 'cw-paper' : 'cw-sheet'}`;
      if (m.scene.dataset.of !== of) m.scene.replaceChildren(...(text.length ? text.map((l) => h('p', {}, l.slice(-120))) : shape(of, 4)));
      m.scene.dataset.of = of;
      return void (m.him.style.translate = `${Math.round(W * 0.86)}px ${Math.round(H * 0.62)}px`);
    }
    if (m.img.src !== src) m.img.src = src;
    const w = m.img.naturalWidth, hh = m.img.naturalHeight;
    if (!w) return;
    // Of a window one sees the piece he is at, of something that is made the whole.
    const whole = job.kind === 'craft', fits = whole && w < hh * 1.45, k = fits ? Math.min(W / w, H / hh) : Math.max(W / w, H / hh) * (whole ? 1 : CLOSER), x = Math.min(1, Math.max(0, job.spot?.x ?? (whole ? 0.5 : 0.3))) * w * k, y = Math.min(1, Math.max(0, job.spot?.y ?? (whole ? 0.5 : 0.2))) * hh * k;
    const left = fits ? (W - w * k) / 2 : Math.min(0, Math.max(W - w * k, W * 0.42 - x)), over = Math.min(0, Math.max(H - hh * k, H * 0.5 - y));
    Object.assign(m.img.style, { width: `${w * k}px`, height: `${hh * k}px`, translate: `${left}px ${over}px` });
    if (whole) return void (m.him.style.translate = `${Math.round(W * 0.88)}px ${Math.round(H * 0.72)}px`);
    m.him.style.translate = `${Math.round(Math.min(W - 24, Math.max(24, left + x + 26)))}px ${Math.round(Math.min(H - 22, Math.max(22, over + y + 8)))}px`;
    m.bob.lookAt(-0.9, -0.3);
  }

  function card(job) {
    const kind = KIND[job.kind], over = job.state === 'done' || job.state === 'failed', above = onStage()?.id === job.id, m = mini(job), watch = !above && (BUSY.has(job.state) || (job.state === 'paused' && shots.has(job.id)));
    // Steps and costs change often. Keep the same controls and their native
    // keyboard/pointer state while only the description or amount changes.
    const face = JSON.stringify([job.state, job.title, job.kind, job.can, watch, above, over && !!job.result, over && job.ms]);
    const hint = over ? job.line || SAYS[job.state] : above ? 'You see it above' : job.state === 'working' ? job.step || 'Starting'
      : job.needs && job.state === 'polite' ? `Needs the mouse: ${job.needs}` : job.step && BUSY.has(job.state) ? job.step : waits(job);
    const price = job.usd > 0 ? cents(job.usd) : '';
    let c = cards.get(job.id);
    if (!c) cards.set(job.id, (c = h('article', { class: 'cw-card ground' })));
    if (c.dataset.face === face) {
      const line = c.querySelector('.cw-words small'), cost = c.querySelector('.cw-cost');
      swapText(line, hint);
      if (cost.textContent !== price) (cost.hidden = !price), swapText(cost, price);
      requestAnimationFrame(() => look(job.id));
      return c;
    }
    const was = c.dataset.state;
    c.dataset.state = job.state;
    c.dataset.face = face;
    c.dataset.id = job.id;
    c.style.setProperty('--hue', hue(job));
    c.className = `cw-card ground ${job.state}${above ? ' on' : ''}`;
    const pick = over ? null : () => pickJob(job.id, true);
    renew(c, [
      watch && (m.frame ||= h('div', { class: 'cw-frame', onclick: () => pickJob(job.id, true) }, m.view)),
      h('button', { class: `cw-pick${watch ? ' with' : ''}`, onclick: pick || (() => {}), disabled: over, 'aria-pressed': over ? null : String(above), 'aria-label': over ? job.title : `Watch “${job.title}”` },
        !watch && !above && m.canvas, h('span', { class: 'cw-words' }, h('b', {}, job.title), h('small', {}, hint))),
      h('div', { class: 'cw-foot' }, h('i', { class: `lamp ${LAMP[job.state] || 'hollow'}`, title: SAYS[job.state] }), h('span', { class: 'cw-lane' }, icon(...ICONS[kind.icon]), h('span', {}, kind.tag)), h('span', { class: 'cw-cost', hidden: !price }, price), over && h('span', {}, time(job.ms)), h('span', { class: 'cw-acts' }, ...(over ? [job.result && small(ICONS.copy, 'Copy the result', tried(async () => (await call('copy', job.id), toast('Copied.'))))].filter(Boolean) : acts(job)))),
    ].filter(Boolean));
    if (watch && m.canvas.parentNode !== m.him) m.him.append(m.canvas);
    if (job.state === 'done' && was && was !== 'done') ui.play(c.querySelector('.lamp'), [{ scale: 0.3 }, { scale: 1 }], { time: 300 });
    requestAnimationFrame(() => look(job.id));
    return c;
  }

  /** Jobs of which one waits for another stand to its right; those that have to do with no other stand below, side by side. */
  function drawBoard() {
    const active = document.activeElement, cardBefore = board.contains(active) && active.closest('.cw-card');
    const { jobs, past } = now, ids = new Set(jobs.map((j) => j.id)), groups = new Set(jobs.map((j) => j.group).filter(Boolean));
    // What is over stays on the board as long as others of the same wish go on.
    const with_ = past.filter((p) => !ids.has(p.id) && groups.has(p.group)), all = [...with_.reverse(), ...jobs], by = new Map(all.map((j) => [j.id, j]));
    const depth = (j, seen = new Set()) => (seen.has(j.id) ? 0 : (seen.add(j.id), Math.max(0, ...j.after.filter((id) => by.has(id)).map((id) => 1 + depth(by.get(id), seen)))));
    const cols = [], alone = [], tied = new Set(all.flatMap((j) => j.after.filter((id) => by.has(id)).flatMap((id) => [id, j.id])));
    for (const j of all) if (tied.has(j.id)) (cols[Math.min(3, depth(j))] ||= []).push(j); else alone.push(j);
    const next = [...cols].map((c) => (c || []).map(card)), loose = alone.map(card), order = JSON.stringify([next, [loose]].map((g) => g.map((c) => c.map((x) => x.dataset.id))));
    if (order !== columns.dataset.of) {
      columns.dataset.of = order;
      columns.replaceChildren(...next.map((c) => h('div', { class: 'cw-column' }, ...c)));
      free.replaceChildren(...loose);
    }
    for (const [id, c] of cards) if (!by.has(id)) c.remove(), cards.delete(id);
    // A new dependency can move the whole card between columns. Restore
    // only that job's unchanged action, never another job or an approval.
    if (cardBefore?.isConnected && active.ariaLabel && document.activeElement === document.body) {
      const same = [...cardBefore.querySelectorAll('button:enabled')].find((b) => b.ariaLabel === active.ariaLabel);
      same?.focus({ preventScroll: true });
    }
    for (const [id, m] of minis) if (!by.has(id) && !past.slice(0, 6).some((p) => p.id === id)) m.bob.stop(), minis.delete(id);
    requestAnimationFrame(() => tie(all, by));
    return with_.length;
  }

  function tie(all, by) {
    const NS = 'http://www.w3.org/2000/svg', lines = [];
    /** Where it stands on the board, and not where it is seen just now: it may be on its way there. */
    const spotOf = (el) => {
      if (!el?.offsetWidth) return null;
      let x = 0, y = 0;
      for (let e = el; e && e !== board; e = e.offsetParent) (x += e.offsetLeft), (y += e.offsetTop);
      return { left: x, right: x + el.offsetWidth, top: y, height: el.offsetHeight };
    };
    const narrow = columns.firstElementChild && getComputedStyle(columns).flexDirection === 'column';
    for (const j of narrow ? [] : all) for (const id of j.after) { // one below the other, a line would run through those between
      const a = spotOf(cards.get(id)), b = spotOf(cards.get(j.id));
      if (!a || !b) continue;
      const x1 = a.right, y1 = a.top + a.height / 2, x2 = b.left, y2 = b.top + b.height / 2;
      const d = `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
      lines.push({ d, live: by.get(id)?.state === 'working', done: by.get(id)?.state === 'done' });
    }
    const face = JSON.stringify(lines);
    if (wires.dataset.of === face) return;
    wires.dataset.of = face;
    wires.setAttribute('viewBox', `0 0 ${board.offsetWidth} ${board.offsetHeight}`);
    if (lines.length) ui.arrive(wires, { y: 0, delay: 120 }); // once the cards are nearly where they go
    wires.replaceChildren(...lines.map(({ d, live, done }) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', live ? 'live' : done ? 'done' : '');
      return p;
    }));
  }

  // --- putting it together --------------------------------------------------------------------------
  const resultsBox = (title) => results(ui, { title, call, draw: (s) => draw(s), tried, studio: (name, data) => other('studio', name, data), go: leadTo });
  const calmLine = h('div', { class: 'cw-line' }), wanting = resultsBox('Needs you'), brought = resultsBox(), clear = h('div', { class: 'cw-clear' }, ui.sure('Clear finished jobs', 'The files I made stay where they are.', 'Clear them', () => ask('clear'), { kind: 'quiet' })), none = h('div', {}), title = h('h2', { class: 'h2' });
  const boardBox = h('section', { class: 'cw-all' }, title, board);
  // What is over is only drawn once somebody opens it.
  const overBox = ui.fold('Finished jobs', brought.el, clear), overSum = overBox.querySelector('summary');
  overBox.classList.add('cw-over');
  overBox.addEventListener('toggle', () => now && drawOver());
  overSum.addEventListener('click', () => now && !overBox.open && drawOver(true)); // it opens with all that is in it, and is not filled afterwards
  let ledTo = open || '';
  function drawOver(opens = overBox.open) {
    const busy = new Set(now.jobs.map((j) => j.group).filter(Boolean)), list = now.past.filter((p) => !busy.has(p.group)), asks = list.filter((p) => p.ready), rest = list.filter((p) => !p.ready);
    if (ledTo && rest.some((p) => p.id === ledTo)) opens = overBox.open = true;
    const bad = rest.filter((p) => p.state !== 'done').length;
    wanting.draw(asks);
    overBox.hidden = !rest.length;
    renew(overSum, [h('b', {}, `${rest.length} finished job${rest.length === 1 ? '' : 's'}`), h('small', {}, bad ? `${bad === rest.length ? 'None' : bad} of them ${bad === rest.length ? 'worked' : 'didn’t work'}` : '')]);
    if (!opens) return;
    brought.draw(rest);
    const one = ledTo && brought.el.querySelector(`[data-id="${CSS.escape(ledTo)}"]`);
    if (one) one.scrollIntoView({ block: 'center' });
    ledTo = '';
  }

  function top() {
    const { jobs, lanes, saved = 0 } = now;
    const withMouse = jobs.find((j) => j.kind === 'hands' && j.state === 'working');
    const needs = jobs.filter(attention), target = needs.find((j) => j.id !== onStage()?.id);
    const running = jobs.filter((j) => j.state === 'working' && !attention(j)).length;
    const paused = jobs.filter((j) => j.state === 'paused' && !attention(j)).length;
    const waiting = jobs.length - needs.length - running - paused;
    const others = jobs.filter((j) => j.can.pause), held = others.filter((j) => j.state === 'paused').length;
    const summary = [needs.length && `${needs.length} need${needs.length === 1 ? 's' : ''} you`, running && `${running} working`, waiting && `${waiting} waiting`, paused && `${paused} paused`].filter(Boolean).join(' · ');
    const face = JSON.stringify([summary, lanes, jobs.length ? 0 : saved, withMouse?.title, others.length, held, target?.id]);
    if (calmLine.dataset.of === face) return;
    calmLine.dataset.of = face; // a part that looks the same stays the one it was, so what its buttons do is found out when they are pressed
    const fewer = small(['M6 12h12'], 'Fewer at once', () => ask('lanes', now.lanes - 1));
    const more = small(ICONS.plus, 'More at once', () => ask('lanes', now.lanes + 1));
    fewer.disabled = lanes <= 1;
    more.disabled = lanes >= 6;
    renew(calmLine, [
      h('i', { class: `lamp ${withMouse || needs.length ? 'ask' : 'ready'}` }),
      h('span', { class: 'grow' }, h('b', {}, withMouse ? (withMouse.id === now.main ? 'I have the mouse just now' : `I have the mouse for “${withMouse.title}”`) : 'The mouse and keyboard are yours'),
        h('small', { role: 'status' }, summary || (saved > 0 ? `No jobs running. I spent ${time(saved)} working in the background.` : 'No jobs running.'))),
      ...(target ? [button('Needs you', () => pickJob(now.jobs.filter(attention).find((j) => j.id !== onStage()?.id)?.id, true), 'cw-attention')] : []),
      h('span', { class: 'cw-lanes' }, h('small', {}, 'At once'), fewer, h('b', {}, String(lanes)), more),
      ...(others.length > 1 && held < others.length ? [button('Pause all', () => ask('pauseAll', true))] : []),
      ...(others.length > 1 && held ? [button('Resume all', () => ask('pauseAll', false))] : [])]);
  }

  // --- how long it takes: a line while they have asked for it, and a list for whoever opens it -------
  const left = h('div', { class: 'cw-left', role: 'group', 'aria-label': 'How long it will take', hidden: '' });
  function drawLeft(ring) {
    left.hidden = !ring;
    const face = JSON.stringify(ring);
    if (!ring || left.dataset.of === face) return;
    left.dataset.of = face;
    const { title, far, text, n, of, why } = ring;
    left.replaceChildren(
      h('span', { class: 'cw-far', style: `--far: ${far === null ? 0 : Math.round(far * 100)}%`, 'aria-hidden': 'true' }, h('i', {})),
      h('b', {}, text === 'waits' ? 'Waits for your answer' : text === 'soon' ? 'Done soon' : text ? `${text} left` : 'I can’t tell yet how long'),
      h('small', {}, [title, of && `${n} of ${of} done`, why].filter(Boolean).join(' · ')));
  }
  const pace = h('div', { class: 'cw-pace' }), length = (ms) => (ms < 55e3 ? `${Math.max(1, Math.round(ms / 5000) * 5)} s` : `${Math.max(1, Math.round(ms / 60e3))} min`);
  function drawPace(kinds) {
    if (gone || !Array.isArray(kinds)) return;
    const most = Math.max(1, ...kinds.map((k) => k.ms));
    pace.replaceChildren(...(kinds.length ? [
      h('ul', {}, ...kinds.map((k) => h('li', {}, h('b', {}, k.name), h('i', { style: `--long: ${Math.max(2, Math.round((k.ms / most) * 100))}%`, 'aria-hidden': 'true' }), h('span', {}, length(k.ms)), h('small', {}, `${k.n} jobs${k.cents === null ? '' : `, ${k.cents < 0.1 ? 'no cost' : k.cents < 1 ? 'under a cent each' : `about ${Math.round(k.cents)} ${Math.round(k.cents) === 1 ? 'cent' : 'cents'} each`}`}`)))),
      ui.sure('Forget these times', 'I start counting again.', 'Forget them', async () => drawPace(await call('timesForget'))),
    ] : [h('p', { class: 'cw-dim' }, 'Nothing here yet. I need three jobs of a kind.')]));
  }
  const slow = ui.fold('How long my jobs take', h('p', { class: 'cw-dim' }, 'What jobs like these usually take, the slowest first. I only keep numbers, on this PC, never what a job was about.'), pace);
  slow.addEventListener('toggle', () => slow.open && call('times').then((kinds) => ui.flow(slow, () => drawPace(kinds)), () => {}));

  /** What can move on this page, the outer ones first. The same words in the same place are the same thing, however it was drawn. */
  const seen = () => [desk, wish, ...desk.lastChild.children, calmLine, left, flowing.el, stage, stage.firstElementChild, ...side.children, ...about.children, ...links.children, ...timeline.children, ...tell.children, ...keys.children,
    boardBox, title, ...board.querySelectorAll('.cw-card, .cw-card > *'), ...[wanting.el, none, overBox].flatMap((x) => [x, ...x.children]), ...[wanting, brought].flatMap((x) => [...x.el.querySelectorAll('.rs-card, .rs-card > header > :not(:first-child, div), .rs-card > .acts, .rs-wish, .rs-group > .h2')]), slow];
  const nameOf = (x) => {
    const card = x.closest('.cw-card'), done = x.closest('.rs-card');
    if (card) return `job ${card.dataset.id} ${x === card ? '' : x.classList[0]}`;
    if (done) return `result ${done.dataset.id} ${x === done ? '' : x.className}`; // what stands at the right edge of a card travels with that edge
    if (x.closest('.rs-group')) return x.textContent; // of the headings
    return [about, links, timeline, keys].includes(x.parentElement) ? `${x.parentElement.className} ${x.localName} ${x.textContent}` : x;
  };
  const moves = flows(el, { rows: seen, key: nameOf, many: 24 });
  /** Whatever is another one now goes over from where it stood. */
  function draw(state) {
    if (gone || !state || state.shot || !now || !el.isConnected) return show(state);
    moves.begin();
    try { show(state); } finally { moves.go(); }
  }
  function show(state) {
    if (gone || !state) return;
    if (state.shot) {
      if (isPicture(state.shot.src)) shots.set(state.shot.id, state.shot.src);
      else if (state.shot.src === '') shots.delete(state.shot.id);
      const job = onStage();
      if (job?.id === state.shot.id) scenery(job), at(job);
      look(state.shot.id);
      return;
    }
    // A delayed IPC response must never put back an old approval, editor or stopped job.
    if (state.revision < now?.revision) return;
    for (const [id, src] of Object.entries(state.shots || {})) shots.set(id, src);
    now = state;
    const editable = new Set(state.jobs.filter((j) => j.can.tell).map((j) => j.id));
    for (const [id, draft] of drafts) if (!editable.has(id)) {
      draft.input.value = '';
      drafts.delete(id);
    }
    if (chosen && !state.jobs.some((j) => j.id === chosen)) chosen = '';
    follow();
    const ids = new Set(state.jobs.map((j) => j.id));
    for (const id of shots.keys()) if (!ids.has(id)) shots.delete(id);
    for (const id of making.keys()) if (!ids.has(id)) making.delete(id);
    for (const j of state.jobs) if (j.kind === 'craft') drawMaking(j);
    top();
    drawLeft(state.ring || null);
    flowing.draw(state);
    desk.classList.toggle('slim', !!state.jobs.length);
    wish.rows = state.jobs.length ? 1 : 2;
    wish.placeholder = state.jobs.length ? 'Add another job' : FIRST;
    const previous = drawBoard(), total = previous + state.jobs.length;
    boardBox.hidden = total < 2;
    title.textContent = previous ? `${total} jobs · ${state.jobs.length} still open` : `${total} jobs`;
    drawStage();
    none.replaceChildren(...(state.jobs.length || state.past.some((p) => p.ready) ? [] : [h('div', { class: 'cw-none' }, ...examples())]));
    drawOver();
  }

  const examples = () => [
    empty('Give me a few things at once', 'I do them in my own browser, in files and Office documents, and in windows behind yours. Your mouse and keyboard stay with you.', { ghost: [[icon(...ICONS.globe), 'Reading about headphones'], [icon(...ICONS.folder), 'Sorting your downloads'], [icon(...ICONS.text), 'Writing to Sam']] }),
    ...[
      ['globe', 'Compare the price of three noise-cancelling headphones, write a short note to Sam about the best one, and sort my Downloads by kind'],
      ['page', 'Rename my screenshots by date and make a list of them in a new Excel sheet'],
      ['text', 'Draft a thank-you letter to my landlord while you find three moving companies near me'],
    ].map(([sign, text]) => ui.say(icon(...ICONS[sign]), text, () => {
      wish.value = text;
      wish.focus();
    }))];

  el.append(head('Workshop', 'Every job I am on, side by side, while you get on with your own work.'), desk, calmLine, left, flowing.el, stage, boardBox, wanting.el, none, overBox, slow);
  on(draw);
  const resize = new ResizeObserver(() => now && (drawStage(), (wires.dataset.of = ''), drawBoard()));
  resize.observe(board);
  resize.observe(glass);
  // Stop requesting pictures when the Workshop is minimized or there is nothing to watch.
  const watch = () => {
    const job = onStage();
    if (!document.hidden && job) call('look', job.id).catch(() => {});
    else if (document.hidden || shots.size) call('look', null).catch(() => {});
  };
  draw(await call('state'));
  watch();
  document.addEventListener('visibilitychange', watch);
  const beat = setInterval(watch, 2500);
  return () => {
    gone = true;
    wish.value = '';
    for (const draft of drafts.values()) draft.input.value = '';
    drafts.clear();
    clearInterval(beat);
    call('look', null).catch(() => {});
    document.removeEventListener('visibilitychange', watch);
    clearTimeout(resting);
    resize.disconnect();
    bob.stop();
    flowing.stop();
    minis.forEach((m) => m.bob.stop());
  };
}
